'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AmbientSoundControl } from '@/components/AmbientSoundControl';
import { GuestDemoPreviewPanel } from '@/components/GuestDemoPreviewPanel';
import { MemoryPlanetPreviewCanvas } from '@/components/MemoryPlanetPreviewCanvas';
import { SyncRecoveryBanner } from '@/components/SyncRecoveryBanner';
import {
  drawRobotPeekCling2D,
  drawRobotRocket2D,
  drawRobotSprite2D,
  type RobotAnimRow,
  type RobotPeekEdge,
} from '@/renderer/companionRobot';
import {
  computeRobotCelebrationMotion,
  drawPixelHeart,
  drawPixelSparkle,
  drawRobotCelebrationParticles,
  type RobotCelebrationBurst,
  type RobotCelebrationKind,
} from '@/renderer/robotPixelFx';
import { BINDABLE_TOOLS_CATALOG, getToolDisplayLabel, markRobotBound } from '@/lib/robotBinding';
import { trackEvent } from '@/lib/analytics';
import {
  clearGuestOnboardingState,
  getGuestStepMeta,
  loadGuestOnboardingState,
  resolveAllowedGuestStep,
  saveGuestOnboardingState,
  type GuestBindingSessionSnapshot,
  type GuestFlowStep,
} from '@/lib/guestOnboardingFlow';
import {
  buildPlanetCodeAgentPrompt,
  buildPlanetCodeCommand,
  clearPendingPlanetCodeSync,
  decodePlanetReceiptKey,
  generatePairId,
  getClientLogicalDate,
  loadPendingPlanetCodeSync,
  parsePlanetReceiptInput,
  pickMemoryPlanetForMachine,
  savePendingPlanetCodeSync,
  splitPlanetCodeBucketsByToday,
  type PlanetCodeReceiptPayload,
} from '@/lib/planetCodeBridge';
import {
  createPlanetCodeRedeemRecovery,
  type PlanetCodeRedeemFailureReason,
  type SyncRecoveryState,
} from '@/lib/syncRecovery';
import { getEmailOtpConfig, isPlausibleEmailVerificationInput } from '@/lib/emailOtpConfig';

const PIXEL_INPUT =
  'h-11 w-full border-2 border-[#39486d] bg-[#0e1424]/92 px-3.5 text-sm text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus-visible:border-[#ffdb92]';
const PIXEL_LINK =
  'min-h-9 cursor-pointer text-xs font-medium text-[#9cb0d4] underline decoration-[#9cb0d4]/45 underline-offset-4 transition-colors hover:text-[#f5efe0] disabled:cursor-default disabled:opacity-45 sm:text-sm';

type AuthAction = 'login' | 'register' | 'verify' | 'resend';

function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return String(Math.max(0, Math.round(tokens)));
}

interface RobotAnchorPoint {
  edge: RobotPeekEdge;
  edgeX: number;
  centerY: number;
}

const SHARED_ROBOT_CANVAS = 148;
const FLIGHT_DURATION_MS = 680;

const GUEST_STEP_ORDER: Record<GuestFlowStep, number> = {
  'bind-intro': 0,
  'bind-code': 1,
  'bind-preview': 2,
  register: 3,
  'confirm-email': 4,
  login: 5,
};

/**
 * 全屏唯一共享小机器人图层（严格满足同屏数量 === 1）：
 * - 在注册/引导页停靠于内容区右侧锚点，以端正站立/轻柔悬浮招手的「正式介绍陪伴形态」出场；
 * - 展开试玩导览时，从当前位置点火切换为 `paintRobotRocket` 沿柔和贝塞尔弧线飞向屏幕最右缘，落稳后切为「双手扒右窗边缘探头」；
 * - 收回试玩导览返回注册时，松手点火起飞沿弧线飞回注册区右侧锚点，落稳切回端正站立/悬浮介绍态；
 * - 每完成一步在当前停靠位置欢快跳跃并冒出纯像素小爱心与暖金星芒（兼容 prefers-reduced-motion）。
 */
function SharedCompanionRobot({
  mode,
  layoutKey,
  registerAnchorRef,
  tourAnchorRef,
  mood,
  celebration,
  hovered,
  onHoverChange,
  onClickTourReturn,
  onPhaseChange,
}: {
  mode: 'register' | 'tour';
  layoutKey: string;
  registerAnchorRef: React.RefObject<HTMLDivElement | null>;
  tourAnchorRef: React.RefObject<HTMLDivElement | null>;
  mood: 'wave' | 'hover' | 'busy' | 'idle' | 'happy';
  celebration: RobotCelebrationBurst;
  hovered: boolean;
  onHoverChange: (hovered: boolean) => void;
  onClickTourReturn: () => void;
  onPhaseChange: (phase: 'docked' | 'flying') => void;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const modeRef = useRef(mode);
  modeRef.current = mode;
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const hoveredRef = useRef(hovered);
  hoveredRef.current = hovered;
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;

  const [phase, setPhase] = useState<'docked' | 'flying'>('docked');
  const [activeEdge, setActiveEdge] = useState<RobotPeekEdge>('left');

  const burstRef = useRef<{ startSec: number; kind: RobotCelebrationKind } | null>(null);
  const lastSeqRef = useRef(celebration.seq);
  const elapsedRef = useRef(0);

  const dockedAnchorRef = useRef<RobotAnchorPoint | null>(null);
  const smoothDockedYRef = useRef<number | null>(null);
  const visualCenterRef = useRef<{ x: number; y: number } | null>(null);
  const flightRef = useRef<{
    startMs: number;
    durationMs: number;
    x1: number;
    y1: number;
    ctrlX: number;
    ctrlY: number;
    x2: number;
    y2: number;
    targetAnchor: RobotAnchorPoint;
  } | null>(null);
  const prevModeRef = useRef<'register' | 'tour'>(mode);

  const measureAnchor = useCallback(
    (targetMode: 'register' | 'tour'): RobotAnchorPoint => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      if (targetMode === 'tour') {
        const rect = tourAnchorRef.current?.getBoundingClientRect();
        const centerY =
          rect && rect.height > 0 ? rect.top + rect.height / 2 : Math.round(vh * 0.62);
        return { edge: 'right', edgeX: vw, centerY };
      }
      const rect = registerAnchorRef.current?.getBoundingClientRect();
      if (vw >= 1024 && rect && rect.height > 0) {
        // 若注册内容区正在从右侧收纳位（translateX 44vw）平滑滑回居中，剥离当前水平位移得到精确落点
        let shiftX = 0;
        const flowBody = registerAnchorRef.current?.closest('[data-testid="guest-right-flow-body"]');
        if (flowBody && typeof window !== 'undefined' && typeof DOMMatrix !== 'undefined') {
          const tf = window.getComputedStyle(flowBody).transform;
          if (tf && tf !== 'none') {
            shiftX = new DOMMatrix(tf).m41 || 0;
          }
        }
        return {
          edge: 'left',
          edgeX: rect.left - shiftX + 26,
          centerY: rect.top + rect.height / 2,
        };
      }
      // 移动端/窄屏：站立在步骤标题右侧空白处，绝不遮挡表单正文
      const fallbackY = rect && rect.height > 0 ? rect.top + rect.height / 2 : 112;
      return {
        edge: 'left',
        edgeX: Math.max(vw - 44, 300),
        centerY: Math.max(82, Math.min(vh - 96, fallbackY)),
      };
    },
    [registerAnchorRef, tourAnchorRef],
  );

  // 触发步骤完成庆祝（跳动 + 像素爱心/星芒）
  useEffect(() => {
    if (celebration.seq === lastSeqRef.current) return;
    lastSeqRef.current = celebration.seq;
    burstRef.current = { startSec: elapsedRef.current, kind: celebration.kind };
  }, [celebration]);

  // 同步当前锚点坐标（窗口缩放、步骤切换或主容器滚动）
  useEffect(() => {
    const syncDocked = () => {
      const anchor = measureAnchor(modeRef.current);
      dockedAnchorRef.current = anchor;
      setActiveEdge(anchor.edge);
      if (!flightRef.current) {
        const visualX = anchor.edge === 'right' ? anchor.edgeX - 28 : anchor.edgeX + 28;
        visualCenterRef.current = { x: visualX, y: anchor.centerY };
      }
    };

    syncDocked();
    const raf = window.requestAnimationFrame(syncDocked);
    window.addEventListener('resize', syncDocked);
    window.addEventListener('scroll', syncDocked, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncDocked);
      window.removeEventListener('scroll', syncDocked, true);
    };
  }, [measureAnchor, layoutKey, mode]);

  // 监听 mode 切换：从当前真实屏幕坐标点火起飞，沿柔和贝塞尔弧线飞向新锚点
  useEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;

    const targetAnchor = measureAnchor(mode);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const endX = targetAnchor.edge === 'right' ? targetAnchor.edgeX - 28 : targetAnchor.edgeX + 28;
    const endY = targetAnchor.centerY;

    if (reducedMotion || !visualCenterRef.current) {
      flightRef.current = null;
      dockedAnchorRef.current = targetAnchor;
      visualCenterRef.current = { x: endX, y: endY };
      setActiveEdge(targetAnchor.edge);
      setPhase('docked');
      onPhaseChangeRef.current('docked');
      return;
    }

    const startX = visualCenterRef.current.x;
    const startY = visualCenterRef.current.y;
    const dx = Math.abs(endX - startX);
    const arcLift = Math.max(72, Math.min(148, dx * 0.28));

    flightRef.current = {
      startMs: performance.now(),
      durationMs: FLIGHT_DURATION_MS,
      x1: startX,
      y1: startY,
      ctrlX: (startX + endX) / 2,
      ctrlY: Math.max(64, Math.min(startY, endY) - arcLift),
      x2: endX,
      y2: endY,
      targetAnchor,
    };
    setPhase('flying');
    onPhaseChangeRef.current('flying');
  }, [mode, measureAnchor]);

  // 单一 rAF 循环驱动飞行物理、扒边探头眨眼/挥手与步骤庆祝粒子
  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapperRef.current;
    if (!cv || !wrap) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let startTs = 0;
    let disposed = false;

    const drawFrame = (now: number) => {
      if (!startTs) startTs = now;
      const elapsedSec = Math.max(0, (now - startTs) / 1000);
      elapsedRef.current = elapsedSec;

      const vw = window.innerWidth;
      const scale = vw >= 640 ? 4 : 3;
      const half = SHARED_ROBOT_CANVAS / 2;

      ctx.clearRect(0, 0, SHARED_ROBOT_CANVAS, SHARED_ROBOT_CANVAS);
      ctx.imageSmoothingEnabled = false;

      const flight = flightRef.current;
      if (flight) {
        const rawT = Math.min(1, Math.max(0, (now - flight.startMs) / flight.durationMs));
        // 平滑缓入缓出（cubic ease-in-out）
        const u = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        const inv = 1 - u;

        const rx = inv * inv * flight.x1 + 2 * inv * u * flight.ctrlX + u * u * flight.x2;
        const ry = inv * inv * flight.y1 + 2 * inv * u * flight.ctrlY + u * u * flight.y2;

        // 贝塞尔一阶导数切线方向，让火箭头部始终朝向飞行轨迹
        const tx = 2 * inv * (flight.ctrlX - flight.x1) + 2 * u * (flight.x2 - flight.ctrlX);
        const ty = 2 * inv * (flight.ctrlY - flight.y1) + 2 * u * (flight.y2 - flight.ctrlY);
        const angleRad = Math.atan2(ty, tx) + Math.PI / 2;

        visualCenterRef.current = { x: rx, y: ry };
        wrap.style.transform = `translate3d(${Math.round(rx - half)}px, ${Math.round(ry - half)}px, 0)`;

        // 尾焰星尘粒子（沿反切线散布）
        const len = Math.hypot(tx, ty) || 1;
        const bx = -tx / len;
        const by = -ty / len;
        for (let i = 0; i < 4; i++) {
          const dist = 24 + i * 9 + ((Math.floor(elapsedSec * 28) + i * 3) % 5);
          const jitter = ((i % 2 === 0 ? 1 : -1) * (2 + i));
          const px = Math.round(half + bx * dist - by * jitter);
          const py = Math.round(half + by * dist + bx * jitter);
          drawPixelSparkle(ctx, px, py, 1, i % 2 === 0 ? '#ffdf7e' : '#7ef3ff', Math.max(0.25, 0.9 - i * 0.2));
        }

        drawRobotRocket2D(ctx, half, half, Math.max(3, scale - 1), elapsedSec, {
          angleRad,
          landing: rawT > 0.78,
          outlineColor: '#090e1c',
          emissiveGlow: true,
        });

        if (rawT >= 1) {
          flightRef.current = null;
          dockedAnchorRef.current = flight.targetAnchor;
          setActiveEdge(flight.targetAnchor.edge);
          setPhase('docked');
          onPhaseChangeRef.current('docked');
        }
        return;
      }

      // 停靠态：精准锁定到当前视图锚点
      // - tour：屏幕最右缘「双手扒窗探头」姿态（peek-cling-right）
      // - register：注册区右侧「端正站立 / 轻柔悬浮招手」正式介绍陪伴形态（standing-guide）
      const anchor = dockedAnchorRef.current ?? measureAnchor(modeRef.current);
      dockedAnchorRef.current = anchor;

      const burst = !reducedMotion ? burstRef.current : null;
      let burstAge = -1;
      let extraLiftY = 0;
      let celebrating = false;
      let overrideRow: RobotAnimRow | null = null;
      let overrideFrame = 0;
      if (burst) {
        burstAge = elapsedSec - burst.startSec;
        const motion = computeRobotCelebrationMotion(burstAge, burst.kind);
        if (motion.active) {
          extraLiftY = motion.extraLiftY;
          overrideRow = motion.overrideRow;
          overrideFrame = motion.overrideFrame;
          celebrating = true;
        } else if (burstAge > 1.7) {
          burstRef.current = null;
        }
      }

      if (reducedMotion || smoothDockedYRef.current === null) {
        smoothDockedYRef.current = anchor.centerY;
      } else {
        smoothDockedYRef.current += (anchor.centerY - smoothDockedYRef.current) * 0.22;
        if (Math.abs(anchor.centerY - smoothDockedYRef.current) < 0.5) {
          smoothDockedYRef.current = anchor.centerY;
        }
      }
      const dockedY = smoothDockedYRef.current;

      if (modeRef.current === 'tour') {
        const localCenterY = 88 - extraLiftY;
        const localEdgeX = SHARED_ROBOT_CANVAS - scale;
        const leftPx = Math.round(anchor.edgeX - localEdgeX);
        const topPx = Math.round(dockedY - 88);

        wrap.style.transform = `translate3d(${leftPx}px, ${topPx}px, 0)`;
        visualCenterRef.current = { x: anchor.edgeX - 28, y: dockedY };

        drawRobotPeekCling2D(ctx, 'right', localEdgeX, localCenterY, scale, elapsedSec, {
          hovered: hoveredRef.current,
          happy: celebrating || moodRef.current === 'happy',
          reducedMotion,
          outlineColor: '#090e1c',
          emissiveGlow: true,
        });

        const headCenterX = localEdgeX - scale * 7;
        const headTopY = Math.max(16, localCenterY - scale * 12);
        if (burst && burstAge >= 0) {
          drawRobotCelebrationParticles(ctx, headCenterX, headTopY, burstAge, burst.kind, 2);
        } else if (hoveredRef.current) {
          const floatY = reducedMotion ? 0 : Math.round(Math.sin(elapsedSec * 5) * 2);
          drawPixelHeart(ctx, headCenterX, headTopY - 4 + floatY, 2, 0.95);
          if (!reducedMotion && Math.floor(elapsedSec * 4) % 2 === 0) {
            drawPixelSparkle(ctx, headCenterX - 18, headTopY + 10, 1, '#ffdf7e', 0.9);
          }
        }
        return;
      }

      // 注册 / 引导页右侧：端正站立 / 轻柔悬浮招手的正式介绍陪伴形态（不扒框）
      const cx = half;
      const groundY = SHARED_ROBOT_CANVAS - 26;
      const leftPx = Math.round(anchor.edgeX - cx);
      const topPx = Math.round(dockedY - (groundY - scale * 7));

      wrap.style.transform = `translate3d(${leftPx}px, ${topPx}px, 0)`;
      visualCenterRef.current = { x: anchor.edgeX, y: dockedY };

      const m = moodRef.current;
      let row: RobotAnimRow = 4;
      let frameIdx = 0;
      let liftY = 0;

      if (reducedMotion) {
        row = 4;
        frameIdx = 0;
      } else if (hoveredRef.current) {
        row = 4;
        frameIdx = Math.floor(elapsedSec * 5.2) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 4.4)) * 4);
      } else if (m === 'busy') {
        row = 2;
        frameIdx = Math.floor(elapsedSec * 7.5) % 4;
        liftY = Math.round(6 + Math.sin(elapsedSec * 4.5) * 3);
      } else if (m === 'hover') {
        row = 2;
        frameIdx = Math.floor(elapsedSec * 4.2) % 4;
        liftY = Math.round(4 + Math.sin(elapsedSec * 2.8) * 2.5);
      } else if (m === 'happy') {
        row = 4;
        frameIdx = Math.floor(elapsedSec * 6.0) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 4.8)) * 6);
      } else if (m === 'idle') {
        row = 0;
        frameIdx = Math.floor(elapsedSec * 3.0) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.1) * 1.5);
      } else {
        // 默认端正站立：待机眨眼与轻柔介绍挥手交替，自然活人感
        const cycle = elapsedSec % 5.2;
        if (cycle < 1.8) {
          row = 4;
          frameIdx = Math.floor(elapsedSec * 3.6) % 2;
        } else {
          row = 0;
          frameIdx = Math.floor(elapsedSec * 2.6) % 4;
        }
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 1.5);
      }

      if (overrideRow !== null) {
        row = overrideRow;
        frameIdx = overrideFrame;
      }
      liftY += extraLiftY;

      const shadowW = Math.max(24, scale * 10 - Math.min(10, Math.floor(liftY * 0.5)) * 2);
      ctx.fillStyle = 'rgba(5, 8, 18, 0.54)';
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY, shadowW, 4);

      drawRobotSprite2D(ctx, row, frameIdx, cx, groundY - 2 - liftY, scale, {
        flipX: true,
        outlineColor: '#090e1c',
        emissiveGlow: true,
      });

      const headTopY = Math.max(16, groundY - 2 - liftY - scale * 14);
      if (burst && burstAge >= 0) {
        drawRobotCelebrationParticles(ctx, cx, headTopY, burstAge, burst.kind, 2);
      } else if (hoveredRef.current) {
        const floatY = reducedMotion ? 0 : Math.round(Math.sin(elapsedSec * 5) * 2);
        drawPixelHeart(ctx, cx, headTopY - 4 + floatY, 2, 0.95);
        if (!reducedMotion && Math.floor(elapsedSec * 4) % 2 === 0) {
          drawPixelSparkle(ctx, cx + 20, headTopY + 10, 1, '#ffdf7e', 0.9);
        }
      }
    };

    drawFrame(performance.now());

    const loop = (ts: number) => {
      if (disposed) return;
      drawFrame(ts);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [measureAnchor]);

  const poseLabel =
    phase === 'flying'
      ? 'rocket'
      : mode === 'tour'
        ? 'peek-cling-right'
        : 'standing-guide';

  return (
    <div
      ref={wrapperRef}
      data-testid="shared-companion-robot"
      data-robot-phase={phase}
      data-robot-anchor={mode}
      data-robot-pose={poseLabel}
      className="pointer-events-none fixed top-0 left-0 z-50 will-change-transform"
      style={{ width: `${SHARED_ROBOT_CANVAS}px`, height: `${SHARED_ROBOT_CANVAS}px` }}
    >
      <canvas
        ref={canvasRef}
        width={SHARED_ROBOT_CANVAS}
        height={SHARED_ROBOT_CANVAS}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full [image-rendering:pixelated]"
      />
      {/* 精准命中热区：试玩导览下点击小机器人本体也可返回注册；注册页仅响应悬停挥手不阻挡表单 */}
      {phase === 'docked' && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden={mode !== 'tour'}
          aria-label={mode === 'tour' ? '逛满意了？点我回去继续注册' : undefined}
          onClick={() => {
            if (mode === 'tour') onClickTourReturn();
          }}
          onMouseEnter={() => onHoverChange(true)}
          onMouseLeave={() => onHoverChange(false)}
          className={`pointer-events-auto absolute top-[34px] h-[92px] w-[76px] bg-transparent ${
            mode === 'tour' ? 'right-0 cursor-pointer' : 'left-1/2 -translate-x-1/2 cursor-default'
          }`}
        />
      )}
    </div>
  );
}

export interface GuestSplitShellProps {
  /** 登录/注册/邮箱验证成功后回调（由 CloudAccountGate 刷新云端会话并进入正式工作台） */
  onAuthenticated: (authenticatedEmail?: string) => Promise<void> | void;
  /** 外部请求初始落点（仅允许 login 或 bind-intro；绝不允许未绑定直进 register） */
  initialStep?: 'bind-intro' | 'login';
}

/**
 * 灵屿同路由单一访客分栏壳：
 * - 永远保持同一个注册/绑定状态机实例（不销毁组件、不丢失输入、配对会话、错误状态或进行中的异步请求）；
 * - 默认左栏裁切展示满 30/30 半颗示范星，点击星球或按钮展开整颗（仅含全览、查看地块、Token 用量三项精华），
 *   右侧平滑收纳为像素小机器人 + 气泡「随时返回这里继续注册」；
 * - 首次注册严格绑定前置，老账号可通过「已有账号，登录」直接登录。
 */
export function GuestSplitShell({
  onAuthenticated,
  initialStep = 'bind-intro',
}: GuestSplitShellProps) {
  // 预览展开/收起：纯 UI 布局态，绝不重建右栏注册实例
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [peekingHovered, setPeekingHovered] = useState(false);
  const [robotPhase, setRobotPhase] = useState<'docked' | 'flying'>('docked');
  const [robotCelebration, setRobotCelebration] = useState<RobotCelebrationBurst>({ seq: 0, kind: 'step' });
  const [planetPulseSeq, setPlanetPulseSeq] = useState(0);
  const historyPushedRef = useRef(false);
  const expandBtnRef = useRef<HTMLButtonElement | null>(null);
  const returnBtnRef = useRef<HTMLButtonElement | null>(null);
  const rightHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const registerRobotAnchorRef = useRef<HTMLDivElement | null>(null);
  const tourRobotAnchorRef = useRef<HTMLDivElement | null>(null);
  const prevExpandedRef = useRef(false);

  const triggerStepCelebration = useCallback((kind: RobotCelebrationKind) => {
    setRobotCelebration((prev) => ({ seq: prev.seq + 1, kind }));
    setPlanetPulseSeq((n) => n + 1);
  }, []);

  // 唯一主流程状态机
  const [step, setStep] = useState<GuestFlowStep>(initialStep);
  const prevStepRef = useRef<GuestFlowStep>(initialStep);
  const [stepSlideDir, setStepSlideDir] = useState<'forward' | 'backward' | 'none'>('none');
  const [bindingVerified, setBindingVerified] = useState(false);

  useEffect(() => {
    if (prevStepRef.current === step) return;
    const prevOrder = GUEST_STEP_ORDER[prevStepRef.current] ?? 0;
    const nextOrder = GUEST_STEP_ORDER[step] ?? 0;
    setStepSlideDir(nextOrder >= prevOrder ? 'forward' : 'backward');
    prevStepRef.current = step;
  }, [step]);

  // 短码绑定子状态（全部留在单一实例内，收放预览绝不丢失）
  const [sessionMode, setSessionMode] = useState<'idle' | 'loading' | 'short_code' | 'legacy_offline' | 'error'>('idle');
  const [pairId, setPairId] = useState('');
  const [uploadToken, setUploadToken] = useState<string | null>(null);
  const [redeemNonce, setRedeemNonce] = useState<string | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [sessionTtlSeconds, setSessionTtlSeconds] = useState(600);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);
  const [planetCodeRecovery, setPlanetCodeRecovery] = useState<SyncRecoveryState | null>(null);
  const [bindingBusy, setBindingBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [enrollAutoSync, setEnrollAutoSync] = useState(false);
  const [receipt, setReceipt] = useState<PlanetCodeReceiptPayload | null>(null);
  const [wantMemoryPlanet, setWantMemoryPlanet] = useState(true);
  const sessionReqSeqRef = useRef(0);
  const copyFeedbackTimerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);

  // 邮箱注册 / 验证码 / 登录子状态（密码与验证码仅留内存，绝不写存储）
  const [email, setEmail] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authAction, setAuthAction] = useState<AuthAction | null>(null);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [bindingExpiredInRegister, setBindingExpiredInRegister] = useState(false);

  const authBusy = authAction !== null;
  const otpConfig = useMemo(() => getEmailOtpConfig(), []);

  const siteOrigin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://lingyu.dandantv.site';
  }, []);

  const agentPrompt = useMemo(
    () =>
      pairId
        ? buildPlanetCodeAgentPrompt(siteOrigin, pairId, uploadToken, {
            enrollAutoSync: sessionMode === 'short_code' && enrollAutoSync,
          })
        : '',
    [siteOrigin, pairId, uploadToken, sessionMode, enrollAutoSync],
  );
  const previewCommand = useMemo(
    () =>
      pairId
        ? buildPlanetCodeCommand(siteOrigin, pairId, uploadToken, {
            enrollAutoSync: sessionMode === 'short_code' && enrollAutoSync,
          })
        : '',
    [siteOrigin, pairId, uploadToken, sessionMode, enrollAutoSync],
  );
  const curatedMemoryPlanet = useMemo(
    () => (receipt ? pickMemoryPlanetForMachine(receipt.machineHash) : null),
    [receipt],
  );
  const stepMeta = useMemo(() => getGuestStepMeta(step), [step]);

  // 挂载时从 sessionStorage 恢复非敏感节点与合法未过期短码会话
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const { state, expiredSessionNotice } = loadGuestOnboardingState(window.sessionStorage);
    if (state) {
      setStep(initialStep === 'login' ? 'login' : state.step);
      setBindingVerified(state.bindingVerified);
      setEmail(state.email);
      setRegisteredEmail(state.registeredEmail ?? null);
      setWantMemoryPlanet(state.wantMemoryPlanet);
      if (state.receipt) {
        setReceipt(state.receipt);
      }
      if (state.session) {
        setSessionMode(state.session.mode);
        setPairId(state.session.pairId);
        setUploadToken(state.session.uploadToken);
        setRedeemNonce(state.session.redeemNonce);
        setSessionExpiresAt(state.session.expiresAt);
        setSessionTtlSeconds(state.session.ttlSeconds);
      }
      if (expiredSessionNotice) {
        setKeyError(expiredSessionNotice);
        setPlanetCodeRecovery(
          createPlanetCodeRedeemRecovery({
            reason: 'expired',
            detail: expiredSessionNotice,
          }),
        );
      }
    } else {
      setStep(initialStep);
    }
    hydratedRef.current = true;
    trackEvent('binding_start', { entry: 'onboarding', mode: 'planet_code' });
    return () => {
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
        copyFeedbackTimerRef.current = null;
      }
    };
  }, [initialStep]);

  // 非敏感节点持久化（绝不写密码、验证码或本地绝对路径）
  useEffect(() => {
    if (!hydratedRef.current || typeof window === 'undefined') return;
    const sessionSnap: GuestBindingSessionSnapshot | null =
      (sessionMode === 'short_code' || sessionMode === 'legacy_offline') && pairId
        ? {
            mode: sessionMode,
            pairId,
            uploadToken,
            redeemNonce,
            expiresAt: sessionExpiresAt,
            ttlSeconds: sessionTtlSeconds,
          }
        : null;
    saveGuestOnboardingState(window.sessionStorage, {
      step,
      bindingVerified,
      session: sessionSnap,
      receipt,
      wantMemoryPlanet,
      memoryPlanetSeed: curatedMemoryPlanet?.seed ?? null,
      memoryPlanetTheme: curatedMemoryPlanet?.theme ?? null,
      email,
      registeredEmail,
    });
  }, [
    step,
    bindingVerified,
    sessionMode,
    pairId,
    uploadToken,
    redeemNonce,
    sessionExpiresAt,
    sessionTtlSeconds,
    receipt,
    wantMemoryPlanet,
    curatedMemoryPlanet,
    email,
    registeredEmail,
  ]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const openPreview = useCallback(() => {
    setPreviewExpanded((prev) => {
      if (prev) return prev;
      if (typeof window !== 'undefined' && !historyPushedRef.current) {
        try {
          window.history.pushState({ lingyuGuestPreview: true }, '');
          historyPushedRef.current = true;
        } catch {
          // ignore history restrictions
        }
      }
      return true;
    });
  }, []);

  const closePreview = useCallback((fromPopstate = false) => {
    setPreviewExpanded((prev) => {
      if (!prev) return prev;
      if (!fromPopstate && historyPushedRef.current && typeof window !== 'undefined') {
        historyPushedRef.current = false;
        try {
          window.history.back();
        } catch {
          // ignore
        }
      } else if (fromPopstate) {
        historyPushedRef.current = false;
      }
      return false;
    });
  }, []);

  // 浏览器返回键仅收起预览（不强留用户、不阻断二次返回离站）；Esc 仅收起预览（不重置流程/不跳过绑定）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (historyPushedRef.current) {
        closePreview(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && previewExpanded) {
        e.preventDefault();
        closePreview(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [previewExpanded, closePreview]);

  // 焦点归位：展开移至「随时返回这里继续注册」，收起回到当前步骤主标题
  useEffect(() => {
    if (prevExpandedRef.current === previewExpanded) return;
    prevExpandedRef.current = previewExpanded;
    if (previewExpanded) {
      returnBtnRef.current?.focus();
    } else {
      rightHeadingRef.current?.focus();
    }
  }, [previewExpanded]);

  const navigateStep = useCallback(
    (requested: GuestFlowStep) => {
      const allowed = resolveAllowedGuestStep(requested, {
        bindingVerified,
        hasReceipt: Boolean(receipt),
        hasActivePairSession: Boolean(pairId && (sessionMode === 'short_code' || sessionMode === 'legacy_offline')),
        hasEmailForConfirm: Boolean(email.trim()),
        hasRegisteredEmail: Boolean(registeredEmail),
      });
      setStep(allowed);
      setAuthError('');
      setAuthNotice('');
      if (allowed !== 'confirm-email') setOtpCode('');
    },
    [bindingVerified, receipt, pairId, sessionMode, email],
  );

  const initPlanetCodeSession = useCallback(async () => {
    const seq = ++sessionReqSeqRef.current;
    setSessionMode('loading');
    setSessionError(null);
    setKeyInput('');
    setKeyError(null);
    setPlanetCodeRecovery(null);
    setCopiedCode(false);
    setReceipt(null);
    setBindingVerified(false);
    setBindingExpiredInRegister(false);
    try {
      const res = await fetch('/api/planet-code/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        mode?: 'short_code' | 'legacy_offline';
        pairId?: string;
        uploadToken?: string;
        redeemNonce?: string;
        expiresAt?: string;
        ttlSeconds?: number;
        error?: string;
      } | null;
      if (seq !== sessionReqSeqRef.current) return;
      if (!res.ok || !data?.ok) {
        setSessionMode('error');
        setPairId('');
        setUploadToken(null);
        setRedeemNonce(null);
        setSessionExpiresAt(null);
        setSessionError(
          data?.error || '暂时无法获取星球码（网络或服务异常），请检查网络后重试。',
        );
        return;
      }
      if (data.mode === 'short_code' && data.pairId && data.uploadToken && data.redeemNonce) {
        setSessionMode('short_code');
        setPairId(data.pairId);
        setUploadToken(data.uploadToken);
        setRedeemNonce(data.redeemNonce);
        setSessionExpiresAt(data.expiresAt ?? null);
        setSessionTtlSeconds(data.ttlSeconds ?? 600);
        return;
      }
      setSessionMode('legacy_offline');
      setPairId(generatePairId());
      setUploadToken(null);
      setRedeemNonce(null);
      setSessionExpiresAt(null);
    } catch {
      if (seq !== sessionReqSeqRef.current) return;
      setSessionMode('error');
      setPairId('');
      setUploadToken(null);
      setRedeemNonce(null);
      setSessionExpiresAt(null);
      setSessionError('网络连接失败，暂时无法获取星球码。请检查网络后点「重新获取星球码」。');
    }
  }, []);

  const handleCopyPlanetCode = useCallback(async () => {
    if (!agentPrompt) return;
    try {
      await navigator.clipboard.writeText(agentPrompt);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = agentPrompt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        return;
      }
    }
    setCopiedCode(true);
    triggerStepCelebration('step');
    if (copyFeedbackTimerRef.current !== null) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setCopiedCode(false);
      copyFeedbackTimerRef.current = null;
    }, 2400);
  }, [agentPrompt, triggerStepCelebration]);

  const handleVerifyKey = async () => {
    if (bindingBusy || sessionMode === 'loading') return;
    setBindingBusy(true);
    setKeyError(null);
    setPlanetCodeRecovery(null);
    try {
      const parsedInput = parsePlanetReceiptInput(keyInput);
      if (parsedInput.kind === 'error') {
        const reason: PlanetCodeRedeemFailureReason =
          parsedInput.code === 'WRONG_DEVICE_PAIR_CODE' || parsedInput.code === 'WRONG_PAIR_ID'
            ? 'wrong_input'
            : 'invalid_format';
        setKeyError(parsedInput.error);
        setPlanetCodeRecovery(createPlanetCodeRedeemRecovery({ reason, detail: parsedInput.error }));
        return;
      }

      if (parsedInput.kind === 'short_code') {
        if (sessionMode !== 'short_code' || !pairId || !redeemNonce) {
          const detail = '当前页面的星球码会话尚未就绪或已失效，请点「换一个码」重新获取。';
          setKeyError(detail);
          setPlanetCodeRecovery(createPlanetCodeRedeemRecovery({ reason: 'session_mismatch', detail }));
          return;
        }
        try {
          const res = await fetch('/api/planet-code/redeem', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pairId,
              receiptKey: parsedInput.canonicalKey,
              redeemNonce,
            }),
            signal: AbortSignal.timeout(12_000),
          });
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            payload?: PlanetCodeReceiptPayload;
            expiresAt?: string;
            error?: string;
            code?: string;
          } | null;

          if (!res.ok || !data?.ok || !data.payload) {
            const code = data?.code ?? '';
            let reason: PlanetCodeRedeemFailureReason = 'not_found';
            if (code === 'CODE_EXPIRED' || res.status === 410) reason = 'expired';
            else if (code === 'ACCOUNT_MISMATCH') reason = 'account_mismatch';
            else if (code === 'SESSION_MISMATCH' || res.status === 403) reason = 'session_mismatch';
            else if (code === 'CODE_ALREADY_USED' || res.status === 409) reason = 'already_used';
            else if (code === 'RATE_LIMITED' || res.status === 429) reason = 'rate_limited';
            else if (res.status >= 500) reason = 'server_error';
            else if (code === 'CODE_NOT_FOUND' || res.status === 404) reason = 'not_found';
            else reason = 'invalid_format';
            const detail = data?.error || undefined;
            setKeyError(detail ?? '回执码校验未通过');
            setPlanetCodeRecovery(createPlanetCodeRedeemRecovery({ reason, detail }));
            return;
          }

          setReceipt(data.payload);
          setBindingVerified(true);
          setBindingExpiredInRegister(false);
          if (data.expiresAt) setSessionExpiresAt(data.expiresAt);
          const preset = pickMemoryPlanetForMachine(data.payload.machineHash);
          savePendingPlanetCodeSync(
            typeof window !== 'undefined' ? window.sessionStorage : null,
            {
              receipt: data.payload,
              wantMemoryPlanet: data.payload.pastActiveDays >= 1,
              memoryPlanetSeed: preset.seed,
              memoryPlanetTheme: preset.theme,
              savedAt: new Date().toISOString(),
              redeemNonce,
              intendedEmail: null,
            },
          );
          setStep('bind-preview');
          triggerStepCelebration('love');
          return;
        } catch {
          const recovery = createPlanetCodeRedeemRecovery({ reason: 'network' });
          setKeyError(recovery.detail);
          setPlanetCodeRecovery(recovery);
          return;
        }
      }

      // 兼容旧版自包含长 LY-KEY-
      const decoded = await decodePlanetReceiptKey(parsedInput.rawInput, pairId);
      if (!decoded.ok) {
        setKeyError(decoded.error);
        setPlanetCodeRecovery(
          createPlanetCodeRedeemRecovery({
            reason: decoded.error.includes('不匹配') ? 'session_mismatch' : 'invalid_format',
            detail: decoded.error,
          }),
        );
        return;
      }
      setReceipt(decoded.payload);
      setBindingVerified(true);
      setBindingExpiredInRegister(false);
      const legacyPreset = pickMemoryPlanetForMachine(decoded.payload.machineHash);
      savePendingPlanetCodeSync(
        typeof window !== 'undefined' ? window.sessionStorage : null,
        {
          receipt: decoded.payload,
          wantMemoryPlanet: decoded.payload.pastActiveDays >= 1,
          memoryPlanetSeed: legacyPreset.seed,
          memoryPlanetTheme: legacyPreset.theme,
          savedAt: new Date().toISOString(),
          redeemNonce: null,
          intendedEmail: null,
        },
      );
      setStep('bind-preview');
      triggerStepCelebration('love');
    } finally {
      setBindingBusy(false);
    }
  };

  const handleConfirmPreviewToRegister = (chosenMemoryPlanet: boolean) => {
    if (!receipt || !curatedMemoryPlanet) return;
    const includeMemory = chosenMemoryPlanet && receipt.pastActiveDays >= 1;
    setWantMemoryPlanet(includeMemory);
    setBindingVerified(true);
    savePendingPlanetCodeSync(
      typeof window !== 'undefined' ? window.sessionStorage : null,
      {
        receipt,
        wantMemoryPlanet: includeMemory,
        memoryPlanetSeed: curatedMemoryPlanet.seed,
        memoryPlanetTheme: curatedMemoryPlanet.theme,
        savedAt: new Date().toISOString(),
        redeemNonce: sessionMode === 'short_code' ? redeemNonce : null,
      },
    );
    trackEvent('binding_success', {
      mode: 'planet_code',
      has_memory_planet: includeMemory,
    });
    setAuthError('');
    setAuthNotice('');
    setStep('register');
    triggerStepCelebration('step');
  };

  const flushPendingSyncAfterAuth = useCallback(
    async (authenticatedEmail: string | undefined, authMode: AuthAction) => {
      if (typeof window === 'undefined') return;
      const pending = loadPendingPlanetCodeSync(window.sessionStorage);
      if (!pending) return;
      const normalizedAuthEmail = authenticatedEmail?.trim().toLowerCase() || '';
      const normalizedIntended = pending.intendedEmail?.trim().toLowerCase() || '';

      // 严格多账号隔离：老账号通过「已有账号，登录」直登时，绝不把当前会话未归属或属于其他邮箱的暂存绑定写入该老账号！
      if (authMode === 'login') {
        if (!normalizedIntended || normalizedIntended !== normalizedAuthEmail) {
          clearPendingPlanetCodeSync(window.sessionStorage);
          return;
        }
      } else if (normalizedIntended && normalizedAuthEmail && normalizedIntended !== normalizedAuthEmail) {
        clearPendingPlanetCodeSync(window.sessionStorage);
        return;
      }

      const todayLogicalDate =
        pending.receipt.usageInsights?.todayLogicalDate || getClientLogicalDate(new Date());
      const { todayBuckets, historyBuckets } = splitPlanetCodeBucketsByToday(
        pending.receipt.buckets,
        todayLogicalDate,
      );
      try {
        const hourlyRes = await fetch('/api/usage/hourly', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buckets: todayBuckets,
            usageInsights: pending.receipt.usageInsights ?? {
              updatedAt: pending.receipt.generatedAt,
              windowDays: 60,
              todayLogicalDate,
              todayEffectiveTokens: pending.receipt.todayTokens,
              todayCacheReadTokens: 0,
              todayEstimatedUsd: 0,
              totalEffectiveTokens: pending.receipt.todayTokens,
              totalCacheReadTokens: 0,
              totalEstimatedUsd: 0,
              burnRatePerMin: 0,
              todayActiveMinutes: 0,
              byTool: [],
              byModel: [],
              detectedTools: pending.receipt.detectedTools,
            },
            deviceId: `key:${pending.receipt.machineHash}`,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (hourlyRes.ok) {
          if (pending.wantMemoryPlanet && historyBuckets.length > 0) {
            await fetch('/api/galaxy/memory', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'forge',
                memorySeed: pending.memoryPlanetSeed,
                memoryTheme: pending.memoryPlanetTheme,
                historyBuckets,
              }),
              signal: AbortSignal.timeout(10_000),
            }).catch(() => undefined);
          } else {
            await fetch('/api/galaxy/memory', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'skip' }),
              signal: AbortSignal.timeout(10_000),
            }).catch(() => undefined);
          }
          if (pending.redeemNonce) {
            const claim = await fetch('/api/planet-code/claim', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                pairId: pending.receipt.pairId,
                redeemNonce: pending.redeemNonce,
              }),
              signal: AbortSignal.timeout(6_000),
            }).catch(() => null);
            if (pending.receipt.autoSyncPrepared) {
              const result = claim?.ok ? await claim.json().catch(() => null) : null;
              if (result?.enrollmentStatus !== 'approved' && result?.enrollmentStatus !== 'already_exchanged') {
                throw new Error('设备授权暂未确认');
              }
            }
          }
          markRobotBound(window.localStorage, normalizedAuthEmail || 'cloud');
          clearPendingPlanetCodeSync(window.sessionStorage);
        }
      } catch {
        // 网络异常时不清空暂存、也不伪造已绑定，登录后可自动重试
      }
    },
    [],
  );

  const submitAuth = async (action: AuthAction) => {
    if (authBusy) return;
    if (action === 'register' && !bindingVerified) {
      setAuthError('请先完成本机星球码绑定，再创建灵屿账号。');
      navigateStep('bind-code');
      return;
    }

    setAuthAction(action);
    setAuthError('');
    setAuthNotice('');
    setBindingExpiredInRegister(false);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (action === 'register' && receipt && curatedMemoryPlanet && typeof window !== 'undefined') {
        savePendingPlanetCodeSync(window.sessionStorage, {
          receipt,
          wantMemoryPlanet: wantMemoryPlanet && receipt.pastActiveDays >= 1,
          memoryPlanetSeed: curatedMemoryPlanet.seed,
          memoryPlanetTheme: curatedMemoryPlanet.theme,
          savedAt: new Date().toISOString(),
          redeemNonce: sessionMode === 'short_code' ? redeemNonce : null,
          intendedEmail: normalizedEmail,
        });
      }

      const payload: Record<string, unknown> = {
        action,
        email: email.trim(),
      };
      if (action === 'login' || action === 'register') {
        payload.password = password;
      }
      if (action === 'verify') {
        payload.code = otpCode;
      }
      if (action === 'register' && sessionMode === 'short_code' && pairId && redeemNonce) {
        payload.bindingProof = { pairId, redeemNonce };
      }

      const response = await fetch('/api/cloud/account', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12_000),
      });
      const result = (await response.json().catch(() => null)) as {
        next?: string;
        error?: string;
        code?: string;
      } | null;

      if (!response.ok) {
        if (
          action === 'register' &&
          (result?.code === 'BINDING_EXPIRED' ||
            result?.code === 'BINDING_REQUIRED' ||
            result?.code === 'BINDING_ALREADY_USED' ||
            response.status === 410)
        ) {
          setBindingExpiredInRegister(true);
        }
        setAuthError(result?.error || '云端请求失败，请稍后重试');
        return;
      }

      if (result?.next === 'confirm-email') {
        if (action === 'register') {
          setRegisteredEmail(normalizedEmail);
        }
        setStep('confirm-email');
        if (action === 'register') {
          triggerStepCelebration('step');
        }
        if (action === 'register' || action === 'resend') {
          setResendCooldown(60);
        }
        if (action === 'resend') {
          setAuthNotice(`已重新发送 ${otpConfig.primaryLength} 位邮箱验证码，请查收收件箱或垃圾邮件。`);
        } else if (action === 'login') {
          setAuthNotice(`该邮箱尚未完成验证，请输入 ${otpConfig.primaryLength} 位验证码或点击重新发送。`);
        }
        return;
      }

      if (result?.next === 'login') {
        setStep('login');
        setAuthNotice('邮箱验证已通过，请使用密码登录。');
        return;
      }

      // 登录 / 自动确认注册成功：先落档绑定的今日桶与零号回忆星，再清理访客暂存进入正式工作台
      triggerStepCelebration('love');
      await flushPendingSyncAfterAuth(email.trim(), action);
      if (typeof window !== 'undefined') {
        clearGuestOnboardingState(window.sessionStorage);
      }
      await onAuthenticated(email.trim());
    } catch {
      setAuthError('网络连接失败，请检查网络后重试。你当前填写的内容与绑定进度均已保留。');
    } finally {
      setAuthAction(null);
    }
  };

  const handleSubmitRegisterOrLogin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitAuth(step === 'register' ? 'register' : 'login');
  };

  const handleSubmitVerify = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitAuth('verify');
  };

  const detectedToolLabels = useMemo(
    () => (receipt?.detectedTools ?? []).map(getToolDisplayLabel),
    [receipt],
  );
  const ttlMinutes = Math.max(1, Math.round(sessionTtlSeconds / 60));
  const robotMood: 'wave' | 'hover' | 'busy' | 'idle' | 'happy' =
    bindingBusy || authBusy || sessionMode === 'loading'
      ? 'busy'
      : step === 'bind-preview'
        ? 'happy'
        : step === 'bind-code' || step === 'register'
          ? 'hover'
          : step === 'confirm-email'
            ? 'idle'
            : 'wave';

  const showTourBubble = previewExpanded && robotPhase === 'docked';

  const peekingReturnControl = (
    <div
      data-testid="guest-collapsed-register-dock"
      className="pointer-events-none fixed right-0 bottom-6 z-40 flex items-center justify-end lg:top-[62%] lg:bottom-auto lg:-translate-y-1/2"
    >
      <button
        ref={returnBtnRef}
        type="button"
        tabIndex={previewExpanded ? 0 : -1}
        data-testid="guest-return-to-register-btn"
        aria-expanded={previewExpanded}
        aria-label="逛满意了？点我回去继续注册"
        onClick={() => closePreview(false)}
        onMouseEnter={() => setPeekingHovered(true)}
        onMouseLeave={() => setPeekingHovered(false)}
        onFocus={() => setPeekingHovered(true)}
        onBlur={() => setPeekingHovered(false)}
        className={`group relative mr-1 flex cursor-pointer items-center bg-transparent transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdb92] motion-reduce:transition-none ${
          showTourBubble
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none translate-x-3 opacity-0'
        }`}
      >
        {/* 极轻盈像素小气泡（小机器人从右缘飞稳落位后亮出） */}
        <span
          data-testid="guest-return-bubble"
          role="status"
          aria-live="polite"
          className="relative border-2 border-[#ffdb92] bg-[#162038]/95 px-2.5 py-1.5 text-left text-xs font-bold leading-snug text-[#ffdb92] shadow-[3px_3px_0_#070b14] transition-transform duration-200 group-hover:-translate-x-1 group-hover:bg-[#1e2c4a] motion-reduce:transition-none"
        >
          逛满意了？点我回去继续注册
          <span
            aria-hidden="true"
            className="absolute top-1/2 -right-[6px] h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-t-2 border-r-2 border-[#ffdb92] bg-[#162038] group-hover:bg-[#1e2c4a]"
          />
        </span>
      </button>
      {/* 不可见右缘锚点：供全屏唯一共享小机器人测量坐标并双手扒边落位 */}
      <div
        ref={tourRobotAnchorRef}
        data-testid="guest-tour-robot-anchor"
        aria-hidden="true"
        className="pointer-events-none h-[84px] w-[66px] shrink-0"
      />
    </div>
  );

  return (
    <div
      data-testid="guest-split-shell"
      data-guest-step={step}
      data-preview-expanded={previewExpanded ? 'true' : 'false'}
      className="relative isolate flex h-dvh w-screen flex-col overflow-hidden bg-[#10162c] text-[#f5efe0] lg:flex-row"
    >
      <div
        aria-hidden="true"
        data-testid="guest-starfield"
        className="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center [image-rendering:pixelated]"
        style={{
          backgroundImage: 'radial-gradient(ellipse at 74% 52%, rgba(9, 14, 31, .58), rgba(9, 14, 31, .16) 78%), url(/assets/bg-planet-night.png)',
        }}
      />

      {/* 左侧（桌面）/ 顶部（390px 窄屏）半星 + 450ms 横向平滑拉入/收回的示范星球导览抽屉 */}
      <GuestDemoPreviewPanel
        expanded={previewExpanded}
        onExpand={openPreview}
        expandButtonRef={expandBtnRef}
        celebratePulseSeq={planetPulseSeq}
        drawerOverlay={peekingReturnControl}
      />

      {/* 全屏唯一共享小机器人图层：注册右侧扒边 ↔ 火箭弧线飞往右窗边缘扒边 */}
      <SharedCompanionRobot
        mode={previewExpanded ? 'tour' : 'register'}
        layoutKey={step}
        registerAnchorRef={registerRobotAnchorRef}
        tourAnchorRef={tourRobotAnchorRef}
        mood={robotMood}
        celebration={robotCelebration}
        hovered={peekingHovered}
        onHoverChange={setPeekingHovered}
        onClickTourReturn={() => closePreview(false)}
        onPhaseChange={setRobotPhase}
      />

      {/* 注册/绑定状态机主区：星球飞入时顺势向右推入收纳（translateX 44vw + opacity 0），返回时平滑挪回屏幕正中 */}
      <main
        aria-label="灵屿绑定与注册流程"
        aria-hidden={previewExpanded}
        className={`relative z-10 flex min-h-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-auto ${
          previewExpanded ? 'pointer-events-none' : ''
        }`}
      >
        <div
          data-testid="guest-right-flow-body"
          aria-hidden={previewExpanded}
          className={`mx-auto flex w-full max-w-[600px] flex-1 flex-col px-5 pt-3 pb-5 transition-[transform,opacity] duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none will-change-transform sm:px-8 sm:py-7 lg:pt-9 lg:pb-[4.5rem] ${
            previewExpanded ? 'translate-x-[44vw] opacity-0' : 'translate-x-0 opacity-100'
          }`}
        >
          {/* 顶部栏：声景开关 + 当前步骤标 + 老账号快捷分流 */}
          <header className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2.5">
              <AmbientSoundControl biome="starlight" isDark compact journey />
              <span
                data-testid="guest-step-indicator"
                className="border border-[#33446b] bg-[#0f172b] px-2 py-0.5 text-[11px] font-bold text-[#7ef3ff]"
              >
                {stepMeta.shortLabel}
              </span>
            </div>

            <div>
              {step === 'login' ? (
                <button
                  type="button"
                  data-testid="guest-back-to-onboarding-btn"
                  disabled={authBusy}
                  onClick={() => navigateStep(bindingVerified ? 'register' : pairId ? 'bind-code' : 'bind-intro')}
                  className={PIXEL_LINK}
                >
                  {bindingVerified ? '返回创建账号' : '新用户？先绑定星球码'}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="guest-switch-to-login-btn"
                  disabled={bindingBusy || authBusy}
                  onClick={() => navigateStep('login')}
                  className={PIXEL_LINK}
                >
                  已有账号，登录
                </button>
              )}
            </div>
          </header>

          {/* 右栏当前步骤主体（严格顺序锁死，不可跳过；步骤切换轻柔横向移位，小机器人顺滑跟随） */}
          <section className="relative mt-3 flex w-full flex-col py-2 lg:my-auto">
            {/* 注册区右侧不可见锚点：供全屏唯一共享小机器人端正站立/悬浮陪伴 */}
            <div
              ref={registerRobotAnchorRef}
              data-testid="guest-register-robot-anchor"
              aria-hidden="true"
              className="pointer-events-none absolute top-4 right-0 h-16 w-0.5 lg:top-8 lg:-right-6"
            />
            <div
              key={step}
              className={
                stepSlideDir === 'forward'
                  ? 'motion-safe:animate-[lyGuestStepInRight_520ms_cubic-bezier(0.22,1,0.36,1)_both]'
                  : stepSlideDir === 'backward'
                    ? 'motion-safe:animate-[lyGuestStepInLeft_520ms_cubic-bezier(0.22,1,0.36,1)_both]'
                    : ''
              }
            >
            {/* 步骤 1A：绑定引导与支持工具透明告知 */}
            {step === 'bind-intro' && (
              <div data-testid="guest-step-bind-intro" className="flex flex-col">
                <div className="mb-3 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ef3ff]">
                    STEP 01 · BIND LOCAL TOOLS
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#f5efe0] outline-none sm:text-2xl"
                  >
                    先绑定本机 AI 编程工具，再创建你的灵屿星球。
                  </h1>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-[#d9e2f3]">
                  目前支持以下 7 款本地 AI 编程工具的有效 Token 统计（严格排除 cacheReadTokens，绝不读取代码、路径、凭证或对话原文）。如果您的工具不在此列，欢迎联系作者（421467016@qq.com）。
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {BINDABLE_TOOLS_CATALOG.map((tool) => (
                    <span
                      key={tool.id}
                      className="border border-[#39486d] bg-[#101729] px-2 py-0.5 text-xs font-medium text-[#c5d4ee]"
                    >
                      {tool.label}
                    </span>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="planet-code-start-btn"
                    onClick={() => {
                      setStep('bind-code');
                      triggerStepCelebration('step');
                      void initPlanetCodeSession();
                    }}
                    className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                  >
                    获取我的星球码
                  </button>
                </div>
              </div>
            )}

            {/* 步骤 1B：领取专属星球码 & 粘贴固定 19 位短回执码 */}
            {step === 'bind-code' && (
              <div data-testid="planet-code-step-paste" className="flex flex-col">
                <div className="mb-2 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ef3ff]">
                    STEP 01 · PLANET CODE
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#f5efe0] outline-none sm:text-2xl"
                  >
                    复制星球码发给本地 Agent，再粘贴 19 位短回执码。
                  </h1>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#9cb0d4] sm:text-sm">
                  {sessionMode === 'legacy_offline'
                    ? '本命令为一次性导入：仅扫描统计本机有效 Token 数量，不会安装后台钩子或常驻进程，绝不读取代码、路径、凭证或对话原文。'
                    : enrollAutoSync
                      ? `一步完成绑定并开启自动同步：下载经 SHA-256 校验的灵屿官方本机采集组件，为本机已检测到的受支持宿主幂等安装可逆非阻塞钩子，并临时上传聚合数字换取 19 位短回执码（${ttlMinutes} 分钟有效）；待下方确认账号后自动下发仅限用量上传的受限设备凭证。`
                      : `当前为仅本次导入：仅临时上传本机有效 Token 聚合数字换取 19 位短回执码（${ttlMinutes} 分钟后自动过期），不安装采集组件也不开启自动同步。`}
                </p>

                {sessionMode !== 'legacy_offline' && (
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 border-2 border-[#2f3d5f] bg-[#0e1629] px-3 py-2.5 text-left transition hover:border-[#ffdb92]/70">
                    <input
                      type="checkbox"
                      data-testid="planet-code-auto-sync-checkbox"
                      checked={enrollAutoSync}
                      onChange={(e) => setEnrollAutoSync(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#ebb043]"
                    />
                    <span className="flex flex-col gap-0.5 text-xs">
                      <span className="font-bold text-[#ffdb92]">
                        绑定并开启自动同步（一步完成 · 推荐）
                      </span>
                      <span className="text-[11px] leading-relaxed text-[#9eb0cf]">
                        明确同意后才下载官方采集组件并安装受支持宿主（Claude Code / Codex / Antigravity / Gemini CLI 等）的可逆非阻塞钩子；可随时在网页撤销或本地卸载，绝不上传代码、路径、凭证或对话原文，也不额外调用 AI 模型。
                      </span>
                    </span>
                  </label>
                )}

                <div className="mt-4 w-full border-2 border-[#2f3d5f] bg-[#0c1222] px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7ef3ff]">
                    <span>
                      {sessionMode === 'loading'
                        ? '正在生成专属配对号…'
                        : pairId
                          ? `专属配对号：${pairId}`
                          : '配对号暂未生成'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#7e91b8]">
                        {sessionMode === 'legacy_offline'
                          ? '离线模式'
                          : `仅当前浏览器 ${ttlMinutes} 分钟有效`}
                      </span>
                      <button
                        type="button"
                        data-testid="planet-code-refresh-btn"
                        disabled={bindingBusy || sessionMode === 'loading'}
                        onClick={() => void initPlanetCodeSession()}
                        className="cursor-pointer border border-[#39486d] bg-[#141d34] px-2 py-0.5 text-[11px] font-semibold text-[#ffdb92] transition hover:border-[#ffdb92] disabled:opacity-45"
                      >
                        换一个码
                      </button>
                    </div>
                  </div>
                  {sessionMode === 'error' ? (
                    <div
                      role="alert"
                      data-testid="planet-code-session-error"
                      className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[#e05d5d]/70 bg-[#2a151c] px-2.5 py-2 text-xs text-[#ffe1e6]"
                    >
                      <span className="flex-1 leading-relaxed">{sessionError}</span>
                      <button
                        type="button"
                        data-testid="planet-code-session-retry-btn"
                        onClick={() => void initPlanetCodeSession()}
                        className="shrink-0 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16]"
                      >
                        重新获取星球码
                      </button>
                    </div>
                  ) : (
                    <code
                      data-testid="planet-code-command-preview"
                      className="mt-1.5 block overflow-x-auto whitespace-nowrap font-mono text-xs text-[#d9e2f3]"
                    >
                      {sessionMode === 'loading' ? '正在准备星球码命令…' : previewCommand || '点击「换一个码」生成命令'}
                    </code>
                  )}
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="planet-code-copy-btn"
                    disabled={sessionMode === 'loading' || sessionMode === 'error' || !agentPrompt}
                    onClick={() => void handleCopyPlanetCode()}
                    className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-45"
                  >
                    {copiedCode ? '已复制星球码' : '复制星球码'}
                  </button>
                  <button
                    type="button"
                    data-testid="planet-code-back-btn"
                    disabled={bindingBusy}
                    onClick={() => setStep('bind-intro')}
                    className="min-h-9 cursor-pointer border border-[#39486d] px-3 text-xs text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-45"
                  >
                    返回上一步
                  </button>
                </div>

                <div className="mt-5 flex flex-col gap-2">
                  <label className="text-xs font-medium text-[#b4c4e0]" htmlFor="guest-planet-code-key-input">
                    粘贴本地 Agent 返回的 19 位短回执码（LY-KEY-...）
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <textarea
                      id="guest-planet-code-key-input"
                      data-testid="planet-code-key-input"
                      rows={2}
                      value={keyInput}
                      onChange={(e) => {
                        setKeyInput(e.target.value);
                        if (keyError) setKeyError(null);
                        if (planetCodeRecovery) setPlanetCodeRecovery(null);
                      }}
                      placeholder="LY-KEY-7G9K2M4P6Q8R"
                      className="min-h-11 flex-1 resize-none border-2 border-[#39486d] bg-[#0e1424]/92 px-3 py-2 text-xs font-mono text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus-visible:border-[#ffdb92] sm:text-sm"
                    />
                    <button
                      type="button"
                      data-testid="planet-code-submit-btn"
                      disabled={bindingBusy || sessionMode === 'loading' || !keyInput.trim()}
                      onClick={() => void handleVerifyKey()}
                      className="h-11 shrink-0 cursor-pointer border-2 border-[#4a5d87] bg-[#182238] px-4 text-sm font-bold text-[#f5efe0] transition hover:border-[#ffdb92] hover:text-[#ffdb92] disabled:cursor-default disabled:opacity-45"
                    >
                      {bindingBusy ? '正在校验…' : '确认绑定并同步'}
                    </button>
                  </div>

                  {planetCodeRecovery ? (
                    <div className="mt-1">
                      <SyncRecoveryBanner
                        state={planetCodeRecovery}
                        surface="binding"
                        compact
                        busy={bindingBusy || sessionMode === 'loading'}
                        onRetry={() => void handleVerifyKey()}
                        onReplaceCode={() => void initPlanetCodeSession()}
                      />
                    </div>
                  ) : keyError ? (
                    <p role="alert" data-testid="planet-code-error" className="text-xs leading-relaxed text-[#ff9ea8]">
                      {keyError}
                    </p>
                  ) : null}

                  <p className="mt-1 text-[11px] leading-relaxed text-[#8fa3c7]">
                    必须完成本机绑定后才能进入下一步创建账号。如需协助，请联系作者（421467016@qq.com）。
                  </p>
                </div>
              </div>
            )}

            {/* 步骤 1C：校验通过 & 零号回忆星确认 */}
            {step === 'bind-preview' && receipt && curatedMemoryPlanet && (
              <div data-testid="planet-code-step-preview" className="flex flex-col">
                <div className="mb-2 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ff0a9]">
                    STEP 01 · IMPORTED
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#ffdb92] outline-none sm:text-2xl"
                  >
                    已导入本次用量
                  </h1>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    data-testid="binding-one-time-badge"
                    className="border border-[#52d18c] bg-[#10261b] px-2 py-0.5 text-[11px] font-bold text-[#8ff5b5]"
                  >
                    已导入本次用量
                  </span>
                  {receipt.autoSyncPrepared ? (
                    <span
                      data-testid="binding-autosync-pending-badge"
                      className="border border-[#7ef3ff] bg-[#102436] px-2 py-0.5 text-[11px] font-bold text-[#8ef0ff]"
                    >
                      账号确认后自动开启同步
                    </span>
                  ) : (
                    <span
                      data-testid="binding-autosync-off-badge"
                      className="border border-[#ebb043] bg-[#2a2013] px-2 py-0.5 text-[11px] font-bold text-[#ffe094]"
                    >
                      自动同步未开启
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#d9e2f3]">
                  {receipt.todayTokens > 0
                    ? detectedToolLabels.length > 0
                      ? `发现 ${detectedToolLabels.length} 款工具（${detectedToolLabels.join('、')}），本次读取到今日有效用量 ${formatCompactTokens(receipt.todayTokens)}。`
                      : `已完成本次读取，今日有效用量 ${formatCompactTokens(receipt.todayTokens)}。`
                    : detectedToolLabels.length > 0
                      ? `已发现 ${detectedToolLabels.length} 款工具（${detectedToolLabels.join('、')}），本次暂未读到今日新增用量记录（不会伪造 0 Token）。`
                      : '已完成本次校验，暂未读到今日新增用量记录（不会伪造 0 Token）。'}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9eb0cf]">
                  {receipt.autoSyncPrepared
                    ? receipt.preparedHooks && receipt.preparedHooks.length > 0
                      ? `官方本机采集组件${receipt.collectorVersion ? ` v${receipt.collectorVersion}` : ''} 已就绪，并为 ${receipt.preparedHooks.map(getToolDisplayLabel).join('、')} 安装了可逆非阻塞钩子。完成下方账号注册并确认邮箱后，本机将自动换取仅限用量上传的受限凭证并开启持续同步（无钩子工具可由灵屿桌面端或已授权采集器扫描）。`
                      : `官方本机采集组件${receipt.collectorVersion ? ` v${receipt.collectorVersion}` : ''} 已就绪，完成下方账号确认后将自动激活本机受限凭证；当前未检测到支持钩子的宿主目录，可配合灵屿桌面端或采集器定时扫描。`
                    : '星球码为一次性扫描导入，不会静默安装后台钩子；进入星球后，网页端「刷新同步」仅刷新云端数据，如需后续写代码自动更新，可在「个人信息 / 设置」连接本机采集设备或下载 macOS 桌面端。'}
                </p>

                {receipt.pastActiveDays >= 1 ? (
                  <div className="mt-4 flex flex-col items-center gap-4 border-2 border-[#39486d] bg-[#0e1527] p-4 sm:flex-row sm:text-left">
                    <MemoryPlanetPreviewCanvas
                      seed={curatedMemoryPlanet.seed}
                      theme={curatedMemoryPlanet.theme}
                      pastActiveDays={receipt.pastActiveDays}
                      buckets={receipt.buckets}
                      size={136}
                    />
                    <div className="flex flex-1 flex-col gap-1.5">
                      <div className="text-xs font-semibold tracking-wider text-[#7ef3ff]">
                        专属零号回忆星 · {curatedMemoryPlanet.label}
                      </div>
                      <p className="text-sm font-semibold leading-snug text-[#f5efe0]">
                        已读取到你过往 {receipt.pastActiveDays} 天的活跃记录，为你凝结了这颗专属回忆星。
                      </p>
                      <p className="text-xs leading-relaxed text-[#9eb0cf]">
                        收入「我的星系」后随时可旋转观赏；你的第一颗正式星球仍会从今天起重新养成。
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-[#9eb0cf]">
                    下一步创建灵屿云端账号后，本次导入的今日用量将写入你的专属星球档案。
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {receipt.pastActiveDays >= 1 ? (
                    <>
                      <button
                        type="button"
                        data-testid="planet-code-accept-memory-btn"
                        onClick={() => handleConfirmPreviewToRegister(true)}
                        className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105"
                      >
                        收入零号回忆星并去注册
                      </button>
                      <button
                        type="button"
                        data-testid="planet-code-skip-memory-btn"
                        onClick={() => handleConfirmPreviewToRegister(false)}
                        className="cursor-pointer border-2 border-[#39486d] bg-transparent px-4 py-2.5 text-sm font-medium text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0]"
                      >
                        暂不需要，去注册账号
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="planet-code-next-register-btn"
                      onClick={() => handleConfirmPreviewToRegister(false)}
                      className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105"
                    >
                      下一步 · 注册账号保存进度
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="planet-code-preview-back-btn"
                    onClick={() => setStep('bind-code')}
                    className="cursor-pointer border border-[#39486d] px-3 py-2 text-xs text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0]"
                  >
                    返回修改绑定
                  </button>
                </div>
              </div>
            )}

            {/* 步骤 2：邮箱密码创建账号（仅绑定通过后可进入） */}
            {step === 'register' && (
              <div data-testid="guest-step-register" className="flex flex-col">
                <div className="mb-2 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ef3ff]">
                    STEP 02 · CREATE ACCOUNT
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#f5efe0] outline-none sm:text-2xl"
                  >
                    创建你的灵屿云端账号
                  </h1>
                </div>

                {receipt && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[#2c5d42] bg-[#10261b] px-3 py-2 text-xs text-[#a9f5bc]">
                    <span>
                      已导入本次用量（今日 {formatCompactTokens(receipt.todayTokens)}
                      {wantMemoryPlanet && receipt.pastActiveDays >= 1
                        ? ` · 含 ${receipt.pastActiveDays} 天零号回忆星`
                        : ''}
                      ）· {receipt.autoSyncPrepared ? '账号确认后自动开启同步' : '自动同步未开启'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('bind-preview')}
                      className="cursor-pointer text-[11px] font-bold text-[#ffdb92] underline underline-offset-2"
                    >
                      查看导入摘要
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmitRegisterOrLogin} className="mt-4 flex flex-col gap-3.5">
                  <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                    邮箱
                    <input
                      name="email"
                      data-testid="guest-auth-email-input"
                      type="email"
                      autoComplete="username"
                      maxLength={254}
                      required
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      className={PIXEL_INPUT}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                    密码
                    <input
                      name="password"
                      data-testid="guest-auth-password-input"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      placeholder="至少 8 个字符"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      className={PIXEL_INPUT}
                    />
                  </label>
                  <button
                    type="submit"
                    data-testid="guest-auth-submit-btn"
                    disabled={authBusy}
                    className="mt-1 h-11 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-65"
                  >
                    {authAction === 'register' ? '正在发送确认邮件…' : '新建账号并发送确认邮件'}
                  </button>
                </form>

                {authError && (
                  <div role="alert" data-testid="guest-auth-error" className="mt-3 border border-[#e05d5d]/70 bg-[#2a151c] px-3 py-2 text-xs leading-relaxed text-[#ffe1e6]">
                    <p>{authError}</p>
                    {bindingExpiredInRegister && (
                      <button
                        type="button"
                        data-testid="guest-rebind-after-expired-btn"
                        onClick={() => {
                          setStep('bind-code');
                          void initPlanetCodeSession();
                        }}
                        className="mt-2 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16]"
                      >
                        返回绑定并换一个码
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 步骤 3：邮箱验证码 / 确认链接 */}
            {step === 'confirm-email' && (
              <div data-testid="guest-step-confirm-email" className="flex flex-col">
                <div className="mb-2 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ef3ff]">
                    STEP 03 · VERIFY EMAIL
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#f5efe0] outline-none sm:text-2xl"
                  >
                    验证邮箱完成开星
                  </h1>
                </div>
                <p className="mt-2 break-words text-sm leading-relaxed text-[#b4c4e0]">
                  确认邮件已发送到 <strong className="font-semibold text-[#ffdb92]">{email}</strong>。{otpConfig.sentHint}
                </p>

                <form onSubmit={handleSubmitVerify} className="mt-4 flex flex-col gap-3.5">
                  <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                    {otpConfig.inputLabel}
                    <input
                      name="code"
                      data-testid="guest-otp-input"
                      type="text"
                      autoComplete="one-time-code"
                      maxLength={2048}
                      required
                      placeholder={otpConfig.inputPlaceholder}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      className={PIXEL_INPUT}
                    />
                  </label>
                  <button
                    type="submit"
                    data-testid="guest-otp-submit-btn"
                    disabled={authBusy || !isPlausibleEmailVerificationInput(otpCode, otpConfig)}
                    className="h-11 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-55"
                  >
                    {authAction === 'verify' ? '正在验证…' : '验证并进入灵屿'}
                  </button>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <button
                      type="button"
                      disabled={authBusy || resendCooldown > 0}
                      className={PIXEL_LINK}
                      onClick={() => void submitAuth('resend')}
                    >
                      {authAction === 'resend'
                        ? '正在发送…'
                        : resendCooldown > 0
                          ? `${resendCooldown}s 后可重新发送`
                          : '重新发送验证码'}
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      className={PIXEL_LINK}
                      onClick={() => navigateStep('register')}
                    >
                      修改邮箱
                    </button>
                  </div>
                </form>

                {authNotice && (
                  <p role="status" className="mt-3 text-xs leading-relaxed text-[#8ef0ff]">
                    {authNotice}
                  </p>
                )}
                {authError && (
                  <p role="alert" data-testid="guest-auth-error" className="mt-3 text-xs leading-relaxed text-[#ff9ea8]">
                    {authError}
                  </p>
                )}
              </div>
            )}

            {/* 老账号独立快捷登录分流（不绕过新号注册门控） */}
            {step === 'login' && (
              <div data-testid="guest-step-login" className="flex flex-col">
                <div className="mb-2 pr-14 lg:pr-0">
                  <p className="font-pixel-en text-[10px] tracking-[0.18em] text-[#7ef3ff]">
                    EXISTING ACCOUNT · LOGIN
                  </p>
                  <h1
                    ref={rightHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-xl font-semibold leading-snug text-[#f5efe0] outline-none sm:text-2xl"
                  >
                    欢迎回来，登录你的灵屿星球
                  </h1>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-[#b4c4e0]">
                  已有云端账号可直接登录；新用户需先完成本机星球码绑定再创建账号。
                </p>

                <form onSubmit={handleSubmitRegisterOrLogin} className="mt-4 flex flex-col gap-3.5">
                  <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                    邮箱
                    <input
                      name="email"
                      data-testid="guest-auth-email-input"
                      type="email"
                      autoComplete="username"
                      maxLength={254}
                      required
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      className={PIXEL_INPUT}
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                    密码
                    <input
                      name="password"
                      data-testid="guest-auth-password-input"
                      type="password"
                      autoComplete="current-password"
                      required
                      placeholder="输入密码"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (authError) setAuthError('');
                      }}
                      className={PIXEL_INPUT}
                    />
                  </label>
                  <button
                    type="submit"
                    data-testid="guest-auth-submit-btn"
                    disabled={authBusy}
                    className="mt-1 h-11 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-65"
                  >
                    {authAction === 'login' ? '正在登录…' : '登录并进入灵屿'}
                  </button>
                </form>

                {authNotice && (
                  <p role="status" className="mt-3 text-xs leading-relaxed text-[#8ef0ff]">
                    {authNotice}
                  </p>
                )}
                {authError && (
                  <p role="alert" data-testid="guest-auth-error" className="mt-3 text-xs leading-relaxed text-[#ff9ea8]">
                    {authError}
                  </p>
                )}
              </div>
            )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
