'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildSharedPlanetUrl,
  buildTileBlueprint,
  generatePlanet,
  generatePlanetEpilogue,
  hashString,
  MEDIUM_TAXONOMY,
  PLANET_SHAPE_LABELS,
  PLANET_THEME_LABELS,
  resolveDirectionalNeighbors,
  resolveTileState,
  summarizeDailyNotes,
  type AmbienceType,
  type DailyNoteEntry,
  type MediumType,
  type PlanetTheme,
  type ResolvedTileState,
  type SharedPlanetPayload,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, hex, MEDIUM_REGISTRY, PALETTES, type RGB } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, getBlockThick, ISO_CY, ISO_RX, ISO_RY, resolvePlanetTileVisual, type WindMode } from '@/renderer/dioramaRenderer';
import { landmarkStore, pickLandmarkStage, selectLandmarkForTile, type LandmarkMeta } from '@/renderer/landmarkLibrary';
import { ROBOT_FORM_LABELS, type RobotAnimRow, type RobotBiomeForm } from '@/renderer/companionRobot';
import {
  computeAlignAngles,
  PLANET_H,
  PLANET_W,
  PlanetRenderer,
  type PlanetLandmarkAnchor,
  type PlanetTileRuntime,
} from '@/renderer/planetRenderer';
import { PixelLaneTransition } from '@/components/PixelLaneTransition';
import { TimelineModal } from '@/components/TimelineModal';
import { SealCeremonyModal } from '@/components/SealCeremonyModal';
import { GalaxyView } from '@/components/GalaxyView';
import { ShareCardModal } from '@/components/ShareCardModal';
import { UsageDashboardModal } from '@/components/UsageDashboardModal';
import { getAmbientEngine } from '@/audio/ambientEngine';
import { AmbientSoundControl } from '@/components/AmbientSoundControl';
import { playUiChime } from '@/audio/ambientEngine';
import { getArchivedThemeOverride } from '@/lib/archivedPlanet';
import { trackEvent } from '@/lib/analytics';
import { CosmicBackdrop } from '@/components/CosmicBackdrop';
import { PlanetAdoptionModal, type PlanetAdoptionSelection } from '@/components/PlanetAdoptionModal';
import {
  MemoryPlanetOfferModal,
  type MemoryPlanetOfferInfo,
} from '@/components/MemoryPlanetOfferModal';
import { TileGrowthMeter } from '@/components/TileGrowthMeter';
import { OnboardingModal } from '@/components/OnboardingModal';
import { projectCoachPoint, type CoachRobotPose } from '@/lib/coachRobot';
import { CoachRobot, FirstLaunchCoach, type FirstLaunchStep } from '@/components/FirstLaunchCoach';
import { resolveTileGrowthStage } from '@/lib/coachDialogue';
import { DesktopDownloadPrompt } from '@/components/DesktopDownloadPrompt';
import { RobotBindingStage } from '@/components/RobotBindingStage';
import { ProfileView } from '@/components/ProfileView';
import { isWorkspaceSessionRejected, workspacePlanetRequest } from '@/lib/cloudAccountSession';
import { resolveDesktopGrowthPrompt } from '@/lib/desktopDownload';
import type { CollectorToolId, ScanDiagnosticSummary, StoredDiagnosticRecord } from '@lingyu/collector';
import type { BindingAccountResume } from '@/components/CloudAccountGate';
import {
  isRobotBindingDeferred,
  isRobotBound,
  markRobotBindingDeferred,
  markRobotBound,
  saveEnabledTools,
} from '@/lib/robotBinding';
import {
  createNoToolsRecovery,
  createParseOrServerRecovery,
  createToolsNoLogsRecovery,
  createWatcherDegradedRecovery,
  deriveRecoveryFromDiagnosticRecord,
  deriveRecoveryFromHttpFailure,
  reportWebDiagnosticBestEffort,
  type FeedbackPrefillPayload,
  type SyncRecoveryState,
} from '@/lib/syncRecovery';
import { MEDIUM_PIXEL_ICON, PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import { PlanetLoadingStage } from '@/components/PlanetLoadingStage';
import { resolveStudioStageMode, type InitialLoadState } from '@/lib/planetStageState';
import { resolveAuthenticatedEntryRoute } from '@/lib/authenticatedEntryRoute';
import { formatAutoSyncReportTime, resolveAutoSyncPresentation } from '@/lib/autoSyncStatus';
import {
  clearPendingPlanetCodeSync,
  getClientLogicalDate,
  loadPendingPlanetCodeSync,
  splitPlanetCodeBucketsByToday,
} from '@/lib/planetCodeBridge';
import {
  buildInitialDemoTileRecords,
  DEMO_SINGLE_PLANET_LIT_DAYS,
  LAB_SANDBOX_DEFAULT_LIT_DAYS,
  pickDemoSurgeTargetIndex,
  resolveDemoCtaCapabilities,
  resolveSandboxTileEntries,
  type DemoTileRecord,
} from '@/lib/demoPlanetState';
import { YesterdayRecapModal } from '@/components/YesterdayRecapModal';
import { AccountSettingsDrawer } from '@/components/AccountSettingsDrawer';
import type { AccountSummary } from '@/server/accounts';
import type { ArchivedPlanetRecord, PlanetSnapshotResponse } from '@/server/store';

const DEMO_PLANET_PRESETS: ReadonlyArray<{ seed: string; theme: 'auto' | PlanetTheme }> = [
  { seed: 'LY-2026-A7', theme: 'auto' },
];

const DEMO_GROWTH_STEPS = [
  { delay: 120, tokens: 6_000, name: '破土' },
  { delay: 2000, tokens: 160_000, name: '萌芽' },
  { delay: 4050, tokens: 1_400_000, name: '繁荣' },
  { delay: 6150, tokens: 6_000_000, name: '奇境' },
] as const;

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const ALL_MEDIA: MediumType[] = ['water', 'coast', 'land', 'lava', 'sand', 'swamp', 'ice', 'starlight'];
const ALL_THEMES: PlanetTheme[] = ['terran', 'archipelago', 'desert_oasis', 'frost_tundra', 'volcanic', 'ice_fire', 'toxic_mire', 'astral_sea'];
const TILE_DEFAULT_ZOOM = 1.18;
const TILE_MIN_ZOOM = 0.55;
const PLANET_MAX_ZOOM = 2.2;
const CRT_PREFERENCE_KEY = 'lingyu-crt-scanlines';

let sharedNeighborRenderer: DioramaRenderer | null = null;
const NEIGHBOR_BW_CACHE = new Map<string, ImageData>();

/**
 * 全场唯一等距星空粒子波浪底网：以生态箱中心为对称原点，
 * 将静态蓝图网格升级为带轻微 3D 起伏波浪与星光呼吸闪烁的宇宙粒子海（60fps Canvas 轻渲染），
 * 自动随当前地貌切换柔和星尘色温，并向四周柔和径向虚化，与浮空像素孤岛浑然一体！
 */
function FreezeCountdownText({ nextFreezeIso }: { nextFreezeIso?: string }) {
  const [text, setText] = useState('--:--:--');
  useEffect(() => {
    if (!nextFreezeIso) {
      setText('--:--:--');
      return;
    }
    const update = () => {
      const diff = Math.max(0, Date.parse(nextFreezeIso) - Date.now());
      const hrs = Math.floor(diff / 3_600_000);
      const mins = Math.floor((diff % 3_600_000) / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setText(`${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [nextFreezeIso]);
  return <>{text}</>;
}

function StageWideIsoGrid({
  isDark,
  visible,
  paused = false,
  blockThick,
  medium,
}: {
  isDark: boolean;
  visible: boolean;
  paused?: boolean;
  blockThick: number;
  medium: MediumType;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    // 与原 SVG 340%×340% 逻辑视野严格对齐，使用适中分辨率确保 60fps 丝滑且像素粒子锐利
    const padX = DIORAMA_W * 1.2;
    const padY = DIORAMA_H * 1.2;
    const vbX = -padX;
    const vbY = -padY;
    const vbW = DIORAMA_W + padX * 2;
    const vbH = DIORAMA_H + padY * 2;
    const scale = 0.85;
    const cw = Math.round(vbW * scale);
    const ch = Math.round(vbH * scale);
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw;
      cv.height = ch;
    }

    const cx = DIORAMA_W >> 1;
    const baseCy = ISO_CY + blockThick;

    // 随地貌微调星尘高光色（低调克制，绝不抢主地皮风头）
    const biomeTint: Record<MediumType, [number, number, number]> = {
      ice: [168, 228, 255],
      lava: [255, 168, 112],
      starlight: [188, 174, 255],
      water: [122, 218, 245],
      coast: [152, 224, 232],
      sand: [244, 206, 146],
      swamp: [156, 222, 184],
      land: [176, 226, 178],
    };
    const [tr, tg, tb] = isDark ? biomeTint[medium] : [68, 96, 128];
    const [br, bg, bb] = isDark ? [136, 192, 235] : [88, 112, 138];

    // 预生成高密度对称等距粒子点阵（步长 0.075，约 3200+ 颗细腻微星点，呈现市面高端音乐声波可视化质感）
    interface WaveNode {
      baseX: number;
      baseY: number;
      rNorm: number; // 距地块中心 (u=0.5, v=0.5) 的归一化径向距离（用于由内向外的同心声波扩散）
      ang: number;   // 方位角（用于极细微的频谱起伏变化）
      fade: number;
      phase: number;
    }
    const nodes: WaveNode[] = [];
    const step = 0.11;
    const minUV = -1.65;
    const maxUV = 2.65;
    const maxR = ISO_RX * 2.75;
    for (let u = minUV; u <= maxUV + 1e-4; u += step) {
      for (let v = minUV; v <= maxUV + 1e-4; v += step) {
        const bx = cx + (u - v) * ISO_RX;
        const by = baseCy + (u + v - 1) * ISO_RY;
        // 在等距投影反演的真实平面半径上做径向距离计算，保证声波环与地皮等距视角 100% 贴合（2:1 椭圆环）
        const dist = Math.hypot((bx - cx) * 0.92, (by - baseCy) * 1.84);
        if (dist > maxR) continue;
        const rNorm = dist / maxR; // 0(中心) -> 1(最外缘)
        const tFade = Math.max(0, 1 - rNorm);
        const fade = tFade * tFade * (3 - 2 * tFade);
        nodes.push({
          baseX: bx,
          baseY: by,
          rNorm,
          ang: Math.atan2(v - 0.5, u - 0.5),
          fade,
          phase: u * 4.3 + v * 6.1,
        });
      }
    }

    let raf = 0;
    let lastDraw = 0;
    const start = performance.now();
    // 预分配 ImageData + Uint32Array，彻底告别每帧 1500+ 次 rgba() 字符串拼接与 fillRect draw call！
    const imgData = ctx.createImageData(cw, ch);
    const buf = new Uint32Array(imgData.data.buffer);
    const nodeCount = nodes.length;
    const nodeSx = new Float32Array(nodeCount);
    const nodeSy = new Float32Array(nodeCount);
    const nodeRNorm = new Float32Array(nodeCount);
    const nodeCosAng = new Float32Array(nodeCount);
    const nodeFade = new Float32Array(nodeCount);
    const nodePhase = new Float32Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const n = nodes[i]!;
      nodeSx[i] = (n.baseX - vbX) * scale;
      nodeSy[i] = (n.baseY - vbY) * scale;
      nodeRNorm[i] = n.rNorm;
      nodeCosAng[i] = Math.cos(n.ang * 4) * 0.35;
      nodeFade[i] = n.fade * (isDark ? 1 : 0.76);
      nodePhase[i] = n.phase;
    }

    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      if (paused || document.hidden) return;
      if (now - lastDraw < 66) return; // ~15fps 柔和声波节拍，极低主线程开销
      lastDraw = now;
      const t = (now - start) * 0.001;
      buf.fill(0);

      // 模拟舒缓音乐节拍包络（中心向外周期性推出细腻的声波振动环）
      const beatPulse = 0.72 + 0.28 * Math.sin(t * 2.1);
      const t31 = t * 3.1;
      const t47 = t * 4.7;
      const t26 = t * 2.6;

      for (let i = 0; i < nodeCount; i++) {
        const rNorm = nodeRNorm[i]!;
        const radial1 = Math.sin(rNorm * 17.5 - t31);
        const rPos = radial1 > 0 ? radial1 : 0;
        const ringCrest = rPos * rPos * rPos;
        const harmonic2 = Math.sin(rNorm * 31.0 - t47 + nodeCosAng[i]!);
        const fineVib = harmonic2 > 0 ? harmonic2 * 0.28 : 0;

        const env = (1 - rNorm * 0.58) * beatPulse;
        let energy = (ringCrest * 0.82 + fineVib) * env;
        if (energy > 1) energy = 1;

        const liftY = (energy * 3.8 + radial1 * 0.55 * env) * scale;
        const px = nodeSx[i]! | 0;
        const py = (nodeSy[i]! - liftY) | 0;
        if (px < 1 || px >= cw - 1 || py < 1 || py >= ch - 1) continue;

        const twinkle = 0.82 + 0.18 * Math.sin(t26 + nodePhase[i]!);
        const alpha = nodeFade[i]! * (0.12 + energy * 0.74) * twinkle;
        if (alpha < 0.025) continue;

        let mixT = energy * 1.15;
        if (mixT > 1) mixT = 1;
        const r = (br + (tr - br) * mixT) | 0;
        const g = (bg + (tg - bg) * mixT) | 0;
        const b = (bb + (tb - bb) * mixT) | 0;
        const aByte = Math.min(255, (alpha * 255) | 0);
        const packed = (aByte << 24) | (b << 16) | (g << 8) | r;
        const idx = py * cw + px;
        buf[idx] = packed;
        if (energy > 0.45) {
          buf[idx + 1] = packed;
          buf[idx + cw] = packed;
          buf[idx + cw + 1] = packed;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [isDark, visible, paused, blockThick, medium]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute -inset-[120%] z-0 h-[340%] w-[340%]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

/**
 * 真实邻地「黑白光影生态箱复制品」（带 LRU 缓存 + 错峰异步渲染，彻底消除切屏主线程卡顿）
 */
function PixelCornerNeighborBlock({
  tileState,
  label,
  shiftX,
  shiftY,
  zIndex,
  opacity,
  isDark,
  staggerIdx,
  onClick,
}: {
  tileState: ResolvedTileState;
  label: string;
  shiftX: number;
  shiftY: number;
  zIndex: number;
  opacity: number;
  isDark: boolean;
  staggerIdx: number;
  onClick: () => void;
}) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const cacheKey = `${tileState.tileSeed}:${tileState.medium}:${tileState.tokens}:${tileState.ambience}:${isDark ? 1 : 0}`;
    const cached = NEIGHBOR_BW_CACHE.get(cacheKey);
    if (cached) {
      ctx.putImageData(cached, 0, 0);
      return;
    }

    let cancelled = false;
    // 避开切屏动画前 240ms 黄金帧，错峰异步烘焙，并将边缘径向渐隐直接烘焙进像素 alpha，彻底告别运行时 CSS maskImage + drop-shadow 合成开销！
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (!sharedNeighborRenderer) {
        sharedNeighborRenderer = new DioramaRenderer({ enableLandmarks: false });
        sharedNeighborRenderer.setShowGrid(false);
        sharedNeighborRenderer.setHideRobot(true);
      }
      const img = ctx.createImageData(DIORAMA_W, DIORAMA_H);
      sharedNeighborRenderer.loadState(tileState);
      sharedNeighborRenderer.renderFrame(ctx, img, 1.2, 0, 'calm', 1);

      const d = img.data;
      const cx = DIORAMA_W * 0.5;
      const cy = DIORAMA_H * 0.54;
      const invRx = 1 / (DIORAMA_W * 0.39);
      const invRy = 1 / (DIORAMA_H * 0.38);
      for (let py = 0; py < DIORAMA_H; py++) {
        const ny = (py - cy) * invRy;
        const ny2 = ny * ny;
        const rowOff = py * DIORAMA_W * 4;
        for (let px = 0; px < DIORAMA_W; px++) {
          const i = rowOff + px * 4;
          const a = d[i + 3]!;
          if (a === 0) continue;
          const luma = d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114;
          const norm = Math.max(0, Math.min(1, (luma - 28) / 205));
          const bw = isDark ? Math.round(38 + norm * 142) : Math.round(112 + norm * 134);
          d[i] = bw;
          d[i + 1] = bw;
          d[i + 2] = Math.min(255, bw + 3);
          const nx = (px - cx) * invRx;
          const rDist = Math.sqrt(nx * nx + ny2);
          if (rDist > 0.48) {
            const fadeT = Math.min(1, (rDist - 0.48) / 0.52);
            const maskMul = 0.94 - fadeT * 0.72;
            d[i + 3] = Math.round(a * maskMul);
          }
        }
      }
      if (NEIGHBOR_BW_CACHE.size > 48) NEIGHBOR_BW_CACHE.clear();
      NEIGHBOR_BW_CACHE.set(cacheKey, img);
      if (!cancelled) ctx.putImageData(img, 0, 0);
    }, 240 + staggerIdx * 65);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tileState, isDark, staggerIdx]);

  return (
    <div
      style={{
        transform: `translate(${shiftX}%, ${shiftY}%)`,
        zIndex,
        opacity,
      }}
      className="pointer-events-none absolute inset-0 transition-opacity duration-300"
    >
      <button
        type="button"
        onClick={onClick}
        title={`点击发射小机器人飞往 ${label}`}
        style={{
          clipPath: 'polygon(50% 10%, 90% 44%, 90% 78%, 50% 96%, 10% 78%, 10% 44%)',
        }}
        className="group pointer-events-auto relative h-full w-full cursor-pointer transition-all duration-300 ease-out hover:-translate-y-2 hover:opacity-100"
      >
        <canvas
          ref={cvRef}
          width={DIORAMA_W}
          height={DIORAMA_H}
          className="pixel-canvas h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="px-hud-pill pointer-events-none absolute top-[54%] left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap px-2.5 py-1 text-[11px] font-bold opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <PixelIcon name="rocket" size={11} />
          <span>{label}</span>
        </span>
      </button>
    </div>
  );
}

const ADOPTION_INTRO_MS = 1700;
const COMPANION_PATH = '/companion';

function hasLocalCoachReplay() {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname) &&
    new URLSearchParams(window.location.search).get('coach') === '1';
}

export default function LingyuStudio({
  publicDemo = false,
  allowDemoPet = false,
  restartGuestTutorial = 0,
  cloud = false,
  cloudEmail,
  cloudLogoutBusy = false,
  onCloudLogout,
  onCloudLogin,
  onCloudRegister,
  onBindingAccountAuth,
  bindingAccountForm,
  bindingAuthBusy,
  bindingAuthenticated,
  onCloseBindingAccountAuth,
  bindingAccountResume,
  labMode = false,
  initialSnapshot = null,
  initialAccounts,
  initialActiveAccountId,
  suspended = false,
  onOpenWebPet,
}: {
  publicDemo?: boolean;
  allowDemoPet?: boolean;
  restartGuestTutorial?: number;
  cloud?: boolean;
  cloudEmail?: string;
  cloudLogoutBusy?: boolean;
  onCloudLogout?: () => void;
  onCloudLogin?: () => void;
  onCloudRegister?: () => void;
  onBindingAccountAuth?: (mode: 'register' | 'login', tools: CollectorToolId[]) => void;
  bindingAccountForm?: React.ReactNode;
  bindingAuthBusy?: boolean;
  bindingAuthenticated?: boolean;
  onCloseBindingAccountAuth?: () => void;
  bindingAccountResume?: BindingAccountResume;
  labMode?: boolean;
  initialSnapshot?: PlanetSnapshotResponse | null;
  initialAccounts?: AccountSummary[];
  initialActiveAccountId?: string;
  suspended?: boolean;
  onOpenWebPet?: (coach?: boolean, dark?: boolean) => void;
}) {
  const [dataMode, setDataMode] = useState<'real' | 'sandbox'>(publicDemo ? 'sandbox' : 'real');
  const [realSnapshot, setRealSnapshot] = useState<PlanetSnapshotResponse | null>(
    () => (publicDemo ? null : initialSnapshot),
  );
  const hasRealSnapshotRef = useRef(false);
  hasRealSnapshotRef.current = Boolean(realSnapshot);
  const [initialLoadState, setInitialLoadState] = useState<InitialLoadState>(
    publicDemo || labMode || Boolean(initialSnapshot) ? 'ready' : 'loading',
  );
  const [initialLoadError, setInitialLoadError] = useState<string | null>(null);
  const [accountSwitching, setAccountSwitching] = useState(false);
  const [pendingSyncFlushing, setPendingSyncFlushing] = useState<boolean>(() => {
    if (!cloud || publicDemo || labMode || typeof window === 'undefined') return false;
    const pending = loadPendingPlanetCodeSync(window.sessionStorage);
    const curEmail = cloudEmail?.trim().toLowerCase() || '';
    return Boolean(
      pending &&
        pending.intendedEmail &&
        curEmail &&
        pending.intendedEmail.trim().toLowerCase() === curEmail,
    );
  });
  const realLoadSeqRef = useRef(0);
  const [demoHydrated, setDemoHydrated] = useState(!publicDemo || labMode);
  const [manualInput, setManualInput] = useState('50000');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [syncRecovery, setSyncRecovery] = useState<SyncRecoveryState | null>(null);
  const [feedbackPrefill, setFeedbackPrefill] = useState<FeedbackPrefillPayload | null>(null);
  const [bindingEntrySource, setBindingEntrySource] = useState<
    'onboarding' | 'planet_code' | 'profile' | 'settings' | 'status_bar' | 'reauth'
  >('onboarding');
  const [view, setView] = useState<'planet' | 'tile' | 'profile' | 'galaxy'>('planet');
  const resumeBinding = bindingAccountResume && !bindingAccountResume.snapshot.planetNameLocked;
  const [robotBindingOpen, setRobotBindingOpen] = useState(Boolean(resumeBinding));
  const [resumeToolPreferences, setResumeToolPreferences] = useState(
    () => resumeBinding ? bindingAccountResume?.toolPreferences : undefined,
  );
  const [robotBound, setRobotBound] = useState(false);
  const [bindingDeferred, setBindingDeferred] = useState(false);
  const hadActiveRecoveryRef = useRef<SyncRecoveryState | null>(null);
  hadActiveRecoveryRef.current = syncRecovery;
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [sealOpen, setSealOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingScopeChecked, setOnboardingScopeChecked] = useState<string | null>(null);
  const [adoptionArrival, setAdoptionArrival] = useState(false);
  const [firstLaunchStep, setFirstLaunchStep] = useState<FirstLaunchStep | null>(null);
  const [coachReturning, setCoachReturning] = useState(false);
  const [coachGrowthReplayStage, setCoachGrowthReplayStage] = useState<1 | 2 | 3 | 4 | null>(null);
  const coachGrowthReplayKeyRef = useRef<string | null>(null);

  const previewCoachReplay = useRef(false);
  const autoCoachReplayStarted = useRef(false);

  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [desktopGrowthPrompt, setDesktopGrowthPrompt] = useState<string | null>(null);
  const promptedGrowthRef = useRef<string | null>(null);
  const closeDesktopPrompt = useCallback(() => setDesktopGrowthPrompt(null), []);

  // 探测原生桌面端桥接 + 监听后台静默采集器同步完成事件，自动无感刷新星球数据与恢复状态
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desk = window.lingyuDesktop;
    if (desk?.isDesktop) {
      setIsDesktopApp(true);
      void desk.getRuntimeStatus?.().then((rt) => {
        if (rt?.watcherDegraded) {
          setSyncRecovery((prev) => prev ?? createWatcherDegradedRecovery(rt.watcherDiagId ?? null));
        }
      }).catch(() => {});
      const unsub = desk.onSyncDone?.((info) => {
        if (info && !info.ok) {
          setSyncRecovery(
            deriveRecoveryFromHttpFailure({
              status: info.status ?? 0,
              code: info.code ?? null,
              diagId: info.diagId ?? null,
              isNetworkError: !info.status,
              queuedPending: Boolean(info.queuedPending),
              retryMode: 'local_scan',
              stage: info.status === 401 || info.status === 403 ? 'upload' : 'server_validate_merge',
            }),
          );
        } else if (info?.ok) {
          setSyncRecovery((prev) => {
            if (prev && prev.kind !== 'watcher_degraded') {
              trackEvent('sync_recovered', { stage: prev.stage, surface: 'studio_status' });
              return null;
            }
            return prev;
          });
        }
        if (document.hidden) return;
        void fetch('/api/planet', workspacePlanetRequest(cloudEmail))
          .then((r) => {
            if (cloudEmail && isWorkspaceSessionRejected(r.status)) {
              window.dispatchEvent(new Event('lingyu-session-rejected'));
            }
            return r.ok ? r.json() : null;
          })
          .then((data) => {
            if (data) setRealSnapshot(data as PlanetSnapshotResponse);
          })
          .catch(() => {});
      });
      return () => unsub?.();
    }
  }, []);

  // 公开体验态：恢复本次会话保存的勘探星球（sessionStorage）；恢复完成前由 demoHydrated 门控避免首帧闪 LY-2026-A7
  useEffect(() => {
    if (!publicDemo || labMode || typeof window === 'undefined') {
      setDemoHydrated(true);
      return;
    }
    try {
      const savedRaw = window.sessionStorage.getItem('lingyu_public_demo_adoption_v1');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as { name?: string; seed?: string };
        const nextSeed = parsed.seed && typeof parsed.seed === 'string' ? parsed.seed : 'LY-2026-A7';
        if (parsed.seed && typeof parsed.seed === 'string') {
          setPlanetSeed(parsed.seed);
          setThemeOverride('auto');
        }
        if (parsed.name && typeof parsed.name === 'string') {
          setDemoPlanetName(parsed.name);
          const ownInit = buildInitialDemoTileRecords(generatePlanet(nextSeed), {
            publicDemo: true,
            labMode: false,
            hasOwnDemoPlanet: true,
          });
          setTileRecords(ownInit.records);
          setLitCount(ownInit.initialLitCount);
          setSelectedIdx(ownInit.featuredIdx);
        }
      }
      if (!hasLocalCoachReplay() && (restartGuestTutorial || !window.localStorage.getItem('lingyu_public_onboarded_v1'))) {
        setOnboardingOpen(true);
      }
    } catch {
      // ignore storage restrictions
    } finally {
      setDemoHydrated(true);
    }
  }, [publicDemo, labMode, restartGuestTutorial]);

  const [viewingArchive, setViewingArchive] = useState<ArchivedPlanetRecord | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>(() => initialAccounts ?? []);
  const [activeAccountId, setActiveAccountId] = useState<string>(
    () => initialActiveAccountId ?? 'default',
  );
  const accountStorageScope = cloud ? (cloudEmail?.trim().toLowerCase() || 'cloud') : activeAccountId;

  // 读取当前账号的小机器人绑定状态与暂缓设置标记
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const bound = publicDemo
        ? !restartGuestTutorial && window.sessionStorage.getItem('lingyu-demo-robot-bound') === '1'
        : isRobotBound(window.localStorage, accountStorageScope);
      setRobotBound(bound);
      setBindingDeferred(!bound && !publicDemo && isRobotBindingDeferred(window.localStorage));
    } catch {
      setRobotBound(false);
      setBindingDeferred(false);
    }
  }, [accountStorageScope, publicDemo, restartGuestTutorial]);

  // 首次访问本地单机非云端真实模式时按账号隔离自动弹出新手引导；
  // 已登录云端账号统一由 resolveAuthenticatedEntryRoute 判定直达星球 / 选星 / 缺失绑定，绝不回弹公网访客 4 幕教学
  useEffect(() => {
    if (publicDemo || !realSnapshot || onboardingScopeChecked === accountStorageScope) return;
    if (!cloud && !labMode && !bindingAccountResume && !realSnapshot.planetNameLocked) {
      try {
        if (!window.localStorage.getItem(`lingyu_onboarded_v1:${accountStorageScope}`)) {
          setOnboardingOpen(true);
        }
      } catch {
        setOnboardingOpen(true);
      }
    }
    setOnboardingScopeChecked(accountStorageScope);
  }, [publicDemo, cloud, bindingAccountResume, realSnapshot, accountStorageScope, labMode, onboardingScopeChecked]);

  const tourStorageKey = `lingyu:first-launch-coach:${publicDemo ? 'demo' : accountStorageScope}`;
  const getTourStorage = () => publicDemo ? window.sessionStorage : window.localStorage;

  const arrivalStorageKey = `${tourStorageKey}:adoption-arrival`;
  const resumedArrival = useRef(false);
  const adoptionGuideRef = useRef<HTMLDivElement>(null);
  const arrivalOriginRef = useRef<DOMRect | undefined>(undefined);
  const finishAdoptionArrival = useCallback(() => {
    setAdoptionArrival(false);
    try { sessionStorage.removeItem(arrivalStorageKey); } catch { /* optional storage */ }
  }, [arrivalStorageKey]);

  function arriveAtPlanet(firstPlanet: boolean, fromAdoption = false) {
    if (!firstPlanet || labMode) return;
    try {
      if (getTourStorage().getItem(tourStorageKey)) {
        if (fromAdoption) finishAdoptionArrival();
        return;
      }
    } catch { /* optional storage */ }
    setAdoptionArrival(fromAdoption);
    setFirstLaunchStep('planet');
  }

  const finishCoachReturn = useCallback(() => {
    setCoachReturning(false);
    setFirstLaunchStep(null);
  }, []);

  function finishFirstLaunch() {
    if (coachReturning) return;
    rememberCoachComplete();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finishCoachReturn();
    else setCoachReturning(true);
  }

  function rememberCoachComplete() {
    if (!previewCoachReplay.current) {
      try { getTourStorage().setItem(tourStorageKey, '1'); } catch { /* optional storage */ }
    }
    previewCoachReplay.current = false;
  }

  function enterPetCoach() {
    rememberCoachComplete();
    setFirstLaunchStep(null);
    if (nativePet) {
      if (window.lingyuDesktop?.showPet) window.lingyuDesktop.showPet(true);
      else toggleNativePet();
    }
    else if (onOpenWebPet) onOpenWebPet(true, isDark);
    else window.location.assign('/companion?coach=1');
  }

  const showPet = !publicDemo || allowDemoPet;
  const nativePet = isDesktopApp && typeof window.lingyuDesktop?.togglePet === 'function';
  const coachSteps: FirstLaunchStep[] = publicDemo
    ? ['planet', 'tile', 'usage', 'share']
    : ['planet', 'tile', 'note', 'sync', 'usage', 'share'];
  if (showPet) coachSteps.push('care', ...(nativePet ? [] : ['install'] as const));
  const coachStepIdx = firstLaunchStep ? coachSteps.indexOf(firstLaunchStep) : -1;
  const nextCoachStep = coachStepIdx >= 0 ? coachSteps[coachStepIdx + 1] : undefined;

  function toggleNativePet() {
    window.lingyuDesktop?.togglePet?.();
  }

  function advanceFirstLaunch() {
    if (firstLaunchStep === 'install' || (firstLaunchStep === 'care' && !nextCoachStep)) {
      enterPetCoach();
      return;
    }
    if (nextCoachStep === 'care') {
      setSelectedIdx(coachTodayIdx);
      setView('tile');
    }
    if (nextCoachStep) setFirstLaunchStep(nextCoachStep);
    else finishFirstLaunch();
  }

  useEffect(() => {
    if (view === 'tile' && firstLaunchStep === 'planet') setFirstLaunchStep('tile');
  }, [view, firstLaunchStep]);

  const closeOnboarding = () => {
    setOnboardingOpen(false);
    try {
      window.localStorage.setItem(
        publicDemo ? 'lingyu_public_onboarded_v1' : `lingyu_onboarded_v1:${accountStorageScope}`,
        '1',
      );
    } catch {
      // ignore
    }
  };
  const finishRobotBinding = () => {
    try {
      if (publicDemo) {
        window.sessionStorage.setItem('lingyu-demo-robot-bound', '1');
      } else {
        if (resumeToolPreferences) saveEnabledTools(window.localStorage, resumeToolPreferences);
        markRobotBound(window.localStorage, accountStorageScope);
        window.localStorage.setItem(`lingyu_onboarded_v1:${accountStorageScope}`, '1');
      }
    } catch {
      // 存储禁用时仍继续本次流程。
    }
    setResumeToolPreferences(undefined);
    setRobotBound(true);
    setBindingDeferred(false);
    setRobotBindingOpen(false);
  };

  /** 用户主动选择「稍后设置／继续领养」：保留已注册/已领养进度，绝不伪造已绑定或 0 Token */
  const deferRobotBinding = () => {
    try {
      if (!publicDemo) {
        markRobotBindingDeferred(window.localStorage);
        window.localStorage.setItem(`lingyu_onboarded_v1:${accountStorageScope}`, '1');
      }
    } catch {
      // ignore storage errors
    }
    setResumeToolPreferences(undefined);
    setBindingDeferred(true);
    setRobotBindingOpen(false);
  };
  const [planetSeed, setPlanetSeed] = useState('LY-2026-A7');
  const [themeOverride, setThemeOverride] = useState<'auto' | PlanetTheme>('auto');
  const [realSeedDraft, setRealSeedDraft] = useState(
    () => initialSnapshot?.planetSeed ?? 'LY-2026-A7',
  );
  const settingsReqSeqRef = useRef(0);
  const [planetDark, setPlanetDark] = useState(false);
  const [planetFrameless, setPlanetFrameless] = useState(true);

  useLayoutEffect(() => {
    try {
      setPlanetFrameless(window.localStorage.getItem('lingyu-planet-frameless') !== '0');
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const togglePlanetFrameless = () => {
    setPlanetFrameless((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('lingyu-planet-frameless', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [litCount, setLitCount] = useState(
    publicDemo && !labMode ? DEMO_SINGLE_PLANET_LIT_DAYS : LAB_SANDBOX_DEFAULT_LIT_DAYS,
  );
  const [selectedIdx, setSelectedIdx] = useState(() => {
    if (!publicDemo && initialSnapshot) {
      if (initialSnapshot.todayTileIndex !== null) return initialSnapshot.todayTileIndex;
      const cfg = generatePlanet(
        initialSnapshot.planetSeed,
        initialSnapshot.themeOverride === 'auto'
          ? {}
          : { themeOverride: initialSnapshot.themeOverride },
      );
      return cfg.tiles.find((tile) => tile.revealOrder === 0)?.index ?? 0;
    }
    return 0;
  });
  const [surgeRunning, setSurgeRunning] = useState(false);
  const [surgeProgress, setSurgeProgress] = useState<{ tileIndex: number; stage: number } | null>(null);
  const surgeTimersRef = useRef<number[]>([]);
  const transitionTimersRef = useRef<number[]>([]);
  const [recapOpen, setRecapOpen] = useState(false);
  const [shareOrigin, setShareOrigin] = useState('https://lingyu.dandantv.site');
  const [hoverInfo, setHoverInfo] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [wind, setWind] = useState<WindMode>('breezy');
  const [windDir, setWindDir] = useState<1 | -1>(1);
  const [regrowKey, setRegrowKey] = useState(0);
  const [planetZoom, setPlanetZoom] = useState(1);
  const [tileZoom, setTileZoom] = useState(TILE_DEFAULT_ZOOM);
  const [sidebarOpen, setSidebarOpen] = useState(labMode);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [notePopoverOpen, setNotePopoverOpen] = useState(false);
  const [demoPresetIdx, setDemoPresetIdx] = useState(0);
  const [scanlinesOn, setScanlinesOn] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [laneWipe, setLaneWipe] = useState<{ runId: number; medium: MediumType }>({ runId: 0, medium: 'land' });
  const [robotPreview, setRobotPreview] = useState<RobotAnimRow | 'dive' | null>(null);
  const [landmarkOverride, setLandmarkOverride] = useState<string>('auto');
  const [landmarkTick, setLandmarkTick] = useState(0);

  useEffect(() => {
    try {
      setScanlinesOn(window.localStorage.getItem(CRT_PREFERENCE_KEY) !== '0');
    } catch {
      // 存储不可用时保留默认值，仍可在当前页面切换。
    }
  }, []);

  const toggleScanlines = () => {
    const next = !scanlinesOn;
    setScanlinesOn(next);
    try {
      window.localStorage.setItem(CRT_PREFERENCE_KEY, next ? '1' : '0');
    } catch {
      // 写入失败时仍保留本次切换。
    }
  };

  // 订阅奇观贴图加载完成事件（防抖批处理），30 块地皮奇观 PNG 解码完毕即自动刷新 3D 星球实景缩略贴图！
  useEffect(() => {
    void landmarkStore.ensureRegistry();
    let timer: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setLandmarkTick((n) => n + 1);
      }, 200);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);
  const [landmarkStageOverride, setLandmarkStageOverride] = useState<1 | 2 | 3 | 4 | null>(null);
  const [availableLandmarks, setAvailableLandmarks] = useState<LandmarkMeta[]>([]);
  const [robotForm, setRobotForm] = useState<RobotBiomeForm>('gardener');
  const [orbitHud, setOrbitHud] = useState<{ lat: string; lon: string; active: boolean }>({ lat: '12.6°N', lon: '22.9°E', active: false });
  // 过渡状态：idle | aligning(星球正向转正) | wiping(14 泳道像素错落刷屏切屏) | hopping(小机器人火箭发射切邻地)
  const [phase, setPhase] = useState<'idle' | 'aligning' | 'wiping' | 'hopping'>('idle');
  const [stagePan, setStagePan] = useState<{ x: number; y: number; scaleMul: number; opacity: number; animate: boolean }>({
    x: 0,
    y: 0,
    scaleMul: 1,
    opacity: 1,
    animate: false,
  });
  const [warpLabel, setWarpLabel] = useState<string | null>(null);
  const [tileDrawerOpen, setTileDrawerOpen] = useState(false);
  const [drawerHoverIdx, setDrawerHoverIdx] = useState<number | null>(null);
  const drawerCloseTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const zoomEdgeAccRef = useRef(0);
  const wheelActionsRef = useRef<{
    phase: 'idle' | 'aligning' | 'wiping' | 'hopping';
    selectedIdx: number;
    openTile: (idx: number) => void;
    backToPlanet: () => void;
  }>({
    phase: 'idle',
    selectedIdx: 0,
    openTile: () => {},
    backToPlanet: () => {},
  });

  // 1. 生成确定性星球配置（支持回看已封存的历史星球；真实模式与沙盒模式基因状态严格隔离）
  const realSettingsLocked = Boolean(
    realSnapshot && (realSnapshot.settingsLocked || realSnapshot.litDays > 0),
  );
  const activeSeed = viewingArchive
    ? viewingArchive.planetSeed
    : dataMode === 'real' && realSnapshot
      ? realSnapshot.planetSeed
      : planetSeed;
  const activeThemeOverride: 'auto' | PlanetTheme = viewingArchive
    ? getArchivedThemeOverride(viewingArchive)
    : dataMode === 'real' && realSnapshot
      ? realSnapshot.themeOverride
      : themeOverride;
  const planet = useMemo(
    () => generatePlanet(activeSeed, activeThemeOverride === 'auto' ? {} : { themeOverride: activeThemeOverride }),
    [activeSeed, activeThemeOverride],
  );

  const [adoptionOpen, setAdoptionOpen] = useState(false);
  const [adoptionIntroOpen, setAdoptionIntroOpen] = useState(false);
  const playedAdoptionIntros = useRef(new Set<string>());

  useEffect(() => {
    if (!adoptionIntroOpen) return;
    const timer = window.setTimeout(() => {
      setAdoptionOpen(true);
      setAdoptionIntroOpen(false);
    }, ADOPTION_INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [adoptionIntroOpen]);
  const [memoryOffer, setMemoryOffer] = useState<MemoryPlanetOfferInfo | null>(null);
  const [memoryOfferOpen, setMemoryOfferOpen] = useState(false);
  const [memoryOfferBusy, setMemoryOfferBusy] = useState(false);
  const [memoryOfferError, setMemoryOfferError] = useState<string | null>(null);
  const [forgedMemoryPlanet, setForgedMemoryPlanet] = useState<ArchivedPlanetRecord | null>(null);
  const [demoPlanetName, setDemoPlanetName] = useState<string | null>(null);
  const [demoTileNotes, setDemoTileNotes] = useState<Record<number, string>>({});
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSavedTip, setNoteSavedTip] = useState(false);

  const displayPlanetName = viewingArchive
    ? viewingArchive.planetName
    : dataMode === 'real' && realSnapshot
      ? realSnapshot.planetName
      : demoPlanetName || planet.name;
  const planetNameLocked = Boolean(
    viewingArchive ||
      (dataMode === 'real' && realSnapshot?.planetNameLocked) ||
      (dataMode !== 'real' && Boolean(demoPlanetName)),
  );

  // 2. 单一数据源：30 块地皮的真实养成记录（修改任意地皮 Token/彩蛋，星球总览实时同步！）
  const demoFeaturedTile = useRef(0);
  const [tileRecords, setTileRecords] = useState<DemoTileRecord[]>(
    () =>
      buildInitialDemoTileRecords(planet, {
        publicDemo,
        labMode,
        hasOwnDemoPlanet: false,
      }).records,
  );

  useEffect(() => {
    const { hostname, origin } = window.location;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) {
      setShareOrigin(origin);
    }
    return () => {
      for (const t of surgeTimersRef.current) window.clearTimeout(t);
      surgeTimersRef.current = [];
      for (const t of transitionTimersRef.current) window.clearTimeout(t);
      transitionTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    const init = buildInitialDemoTileRecords(planet, {
      publicDemo,
      labMode,
      hasOwnDemoPlanet: Boolean(demoPlanetName),
    });
    demoFeaturedTile.current = init.featuredIdx;
    setTileRecords(init.records);
    if (publicDemo && !labMode) {
      setLitCount(init.initialLitCount);
    }
    // 公开 Demo / 沙盒初始化时自动落到代表地皮（默认示范星 30/30 全亮，自选体验星 0/30 保持未点亮）
    if (dataMode === 'sandbox') {
      setSelectedIdx(init.featuredIdx);
    }
  }, [planet, dataMode, publicDemo, labMode, demoPlanetName]);

  /** 舒展的 4 阶互动成长演示：在当前地块原地演练 S1→S4（绝不连带点亮或改写其他 29 块） */
  const runTokenSurgeDemo = () => {
    if (publicDemo) trackEvent('demo_grow_click');
    for (const t of surgeTimersRef.current) window.clearTimeout(t);
    surgeTimersRef.current = [];

    const targetIdx = pickDemoSurgeTargetIndex(planet, selectedIdx);
    const litTileMeta = planet.tiles[targetIdx] ?? planet.tiles[0]!;

    // 提前把目标地皮的 S1–S4 全部奇观 PNG 与帧动画拉入缓存，避免切阶瞬间图片还没下载完就被跳过！
    const targetMedium = tileRecords[targetIdx]?.mediumOverride ?? litTileMeta.medium;
    const preloadTargetLandmarkStages = (reg: ReturnType<typeof landmarkStore.getRegistry>) => {
      const lm = selectLandmarkForTile(reg, targetMedium, litTileMeta.seed, 'auto', {
        persistedId: resolvedAll[targetIdx]?.landmarkId ?? null,
      });
      if (!lm) return;
      for (const stg of lm.stages) {
        landmarkStore.getBitmap(stg.src, lm.anchorX, lm.anchorY);
        if (stg.frames) {
          for (const fSrc of stg.frames) {
            landmarkStore.getBitmap(fSrc, lm.anchorX, lm.anchorY);
          }
        }
      }
    };
    const cachedReg = landmarkStore.getRegistry();
    if (cachedReg) {
      preloadTargetLandmarkStages(cachedReg);
    } else {
      void landmarkStore.ensureRegistry().then((reg) => preloadTargetLandmarkStages(reg));
    }

    if (dataMode !== 'sandbox') {
      setDataMode('sandbox');
    }
    setViewingArchive(null);
    if (view !== 'tile') {
      openTile(targetIdx);
    } else {
      setSelectedIdx(targetIdx);
    }

    setSurgeProgress({ tileIndex: targetIdx, stage: 0 });
    setSurgeRunning(true);
    for (const [index, step] of DEMO_GROWTH_STEPS.entries()) {
      const id = window.setTimeout(() => {
        setTileRecords((prev) =>
          prev.map((rec, i) => (i === targetIdx ? { ...rec, tokens: step.tokens } : rec)),
        );
        setSurgeProgress({ tileIndex: targetIdx, stage: index + 1 });
        playUiChime('grow');
        if (index === DEMO_GROWTH_STEPS.length - 1) {
          setSurgeRunning(false);
          const interactTimer = window.setTimeout(() => {
            dioramaRendererRef.current?.interactAt(DIORAMA_W / 2, DIORAMA_H / 2);
          }, 560);
          surgeTimersRef.current.push(interactTimer);
          setSyncNotice({
            text: '地块已长到 S4。点「分享」可以生成 3D 星球链接。',
          });
        }
      }, step.delay);
      surgeTimersRef.current.push(id);
    }
  };

  const refreshAccounts = async () => {
    try {
      const res = await fetch('/api/accounts', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        activeAccountId: string;
        accounts: AccountSummary[];
      };
      setActiveAccountId(data.activeAccountId);
      setAccounts(data.accounts);
    } catch {
      // ignore transient error
    }
  };

  const refreshSyncDiagnosticsQuietly = useCallback(async () => {
    if (publicDemo || labMode) return;
    try {
      const res = await fetch('/api/collector/diagnostics?limit=5', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { items?: StoredDiagnosticRecord[] } | null;
      const items = Array.isArray(data?.items) ? data!.items : [];
      const nextRec = deriveRecoveryFromDiagnosticRecord(items, {
        retryMode: cloud && !isDesktopApp ? 'cloud_pull' : 'local_scan',
      });
      setSyncRecovery((prev) => {
        if (!nextRec) {
          // 若服务端诊断已恢复，清除除纯本地瞬时态之外的旧故障提示
          return prev && prev.kind === 'watcher_degraded' ? prev : null;
        }
        return nextRec;
      });
    } catch {
      // 诊断拉取失败绝不影响主流程
    }
  }, [publicDemo, labMode, cloud, isDesktopApp]);

  // 2.5 真实模式：启动时拉取本地持久化星球档案 + 每秒更新距次日 04:00 定格倒计时
  const refreshRealPlanet = async (showToast = false) => {
    const reqSeq = ++realLoadSeqRef.current;
    setSyncBusy(true);
    if (!hasRealSnapshotRef.current) {
      setInitialLoadState('loading');
      setInitialLoadError(null);
    }
    try {
      const res = await fetch('/api/planet', workspacePlanetRequest(cloudEmail));
      if (reqSeq !== realLoadSeqRef.current) return;
      if (!res.ok) {
        if (cloud && isWorkspaceSessionRejected(res.status)) {
          window.dispatchEvent(new Event('lingyu-session-rejected'));
          return;
        }
        const errBody = (await res.json().catch(() => null)) as { code?: string; diagId?: string } | null;
        if (hasRealSnapshotRef.current) {
          const respCat =
            res.status === 429
              ? 'http_429_rate_limit'
              : res.status === 401
                ? 'http_401_invalid'
                : res.status === 403
                  ? 'http_403'
                  : res.status >= 500
                    ? 'http_5xx'
                    : 'http_400';
          const recordedDiagId =
            errBody?.diagId ??
            (showToast
              ? await reportWebDiagnosticBestEffort({
                  stage: 'upload',
                  targetEndpoint: 'web_state_read',
                  errorCode: 'WEB_STATE_READ_ERROR',
                  hostCategory: 'web',
                  serverResponseCategory: respCat,
                  retryState: hadActiveRecoveryRef.current ? 'retrying' : 'none',
                })
              : null);
          setSyncRecovery(
            deriveRecoveryFromHttpFailure({
              status: res.status,
              code: errBody?.code ?? null,
              diagId: recordedDiagId,
              queuedPending: false,
              retryAttempted: Boolean(hadActiveRecoveryRef.current),
              retryMode: 'cloud_pull',
              stage: 'cloud_pull',
              targetEndpoint: 'web_state_read',
            }),
          );
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const snap = (await res.json()) as PlanetSnapshotResponse;
      if (reqSeq !== realLoadSeqRef.current) return;
      if (!hasRealSnapshotRef.current) {
        const config = generatePlanet(snap.planetSeed, snap.themeOverride === 'auto' ? {} : { themeOverride: snap.themeOverride });
        setSelectedIdx(snap.todayTileIndex ?? config.tiles.find((tile) => tile.revealOrder === 0)?.index ?? 0);
      }
      setRealSnapshot(snap);
      setRealSeedDraft(snap.planetSeed);
      setInitialLoadState('ready');
      setInitialLoadError(null);
      if (showToast) {
        const prevRec = hadActiveRecoveryRef.current;
        if (prevRec && (prevRec.kind === 'network_unqueued' || prevRec.kind === 'server_error')) {
          trackEvent('sync_recovered', { stage: prevRec.stage, surface: 'settings' });
          setSyncRecovery(null);
        }
        if (cloud && !isDesktopApp) {
          const activeDevices = snap.bindingEvidence?.activeDeviceCount ?? 0;
          const lastRep = snap.bindingEvidence?.lastDeviceReportAt ?? null;
          if (activeDevices === 0) {
            setSyncNotice({
              text:
                snap.todayTokens > 0 || snap.totalTokens > 0
                  ? `已刷新云端数据（已亮 ${snap.litDays}/30 天 · 今日 ${fmtTokens(snap.todayTokens)}）；网页端仅刷新云端，自动同步未开启，连接真实本机采集后才会获取新增用量`
                  : '已刷新云端数据；网页端仅刷新云端，自动同步未开启，连接真实本机采集后才会获取新增用量',
            });
          } else if (lastRep) {
            setSyncNotice({
              text: `已刷新云端数据：已亮 ${snap.litDays}/30 天 · 今日 ${fmtTokens(snap.todayTokens)}（上次设备上报 ${formatAutoSyncReportTime(lastRep)}）`,
            });
          } else {
            setSyncNotice({
              text: `已刷新云端数据：已亮 ${snap.litDays}/30 天 · 今日 ${fmtTokens(snap.todayTokens)}（采集设备已授权，等待首次上报）`,
            });
          }
        } else if (snap.todayTokens > 0 || snap.totalTokens > 0) {
          trackEvent('first_valid_sync', { mode: 'cloud_pull' });
          setSyncNotice({ text: `已刷新云端进度：已亮 ${snap.litDays}/30 天 · 今日 ${fmtTokens(snap.todayTokens)}` });
        } else {
          setSyncNotice({ text: '已刷新云端进度：当前暂未收到新的同步记录' });
        }
        void refreshSyncDiagnosticsQuietly();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '网络异常';
      const isNetwork = !msg.startsWith('HTTP ');
      if (!hasRealSnapshotRef.current) {
        setInitialLoadState('error');
        setInitialLoadError('暂时无法连接星球档案，请检查网络后重试');
      } else if (showToast) {
        if (isNetwork) {
          setSyncRecovery(
            deriveRecoveryFromHttpFailure({
              isNetworkError: true,
              queuedPending: false,
              retryMode: 'cloud_pull',
              stage: 'cloud_pull',
            }),
          );
        }
        setSyncNotice({ text: '拉取云端进度失败，已保留当前星球', isError: true });
      }
    } finally {
      setSyncBusy(false);
    }
  };

  /** 点击本机同步时扫描本地 7 类工具日志并写入当前账号星球（绝不向用户堆叠内部报错文本） */
  const syncLocalLogsNow = async () => {
    setSyncBusy(true);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days: 30, intent: 'manual' }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
          code?: string;
          diagId?: string;
        } | null;
        setSyncRecovery(
          deriveRecoveryFromHttpFailure({
            status: res.status,
            code: errBody?.code ?? null,
            diagId: errBody?.diagId ?? null,
            queuedPending: false,
            retryMode: 'local_scan',
            stage: res.status === 401 || res.status === 403 ? 'upload' : 'server_validate_merge',
          }),
        );
        setSyncNotice({ text: '本机同步未完成，请查看恢复提示', isError: true });
        return;
      }
      const data = (await res.json()) as {
        cloudWeb?: boolean;
        snapshot?: PlanetSnapshotResponse;
        newlyLitCount?: number;
        skippedArchivedCount?: number;
        memoryPlanetCreated?: ArchivedPlanetRecord | null;
        claudeFilesScanned: number;
        codexFilesScanned: number;
        antigravityFilesScanned?: number;
        workbuddyFilesScanned?: number;
        geminiFilesScanned?: number;
        opencodeFilesScanned?: number;
        clineFilesScanned?: number;
        rawEntriesFound?: number;
        totalEffectiveTokens?: number;
        scanDiagnostics?: ScanDiagnosticSummary;
        diagId?: string;
        usageInsights?: { detectedTools?: CollectorToolId[] } | null;
      };
      if (data.cloudWeb) {
        await refreshRealPlanet(true);
        return;
      }
      if (data.snapshot) {
        setRealSnapshot(data.snapshot);
        setRealSeedDraft(data.snapshot.planetSeed);
        setInitialLoadState('ready');
        setInitialLoadError(null);
        if (data.snapshot.todayTileIndex !== null) {
          setSelectedIdx(data.snapshot.todayTileIndex);
        }
      }
      void refreshAccounts();

      const detectedCount = data.usageInsights?.detectedTools?.length ?? 0;
      const diag = data.scanDiagnostics;
      const hasParseErr = Boolean(diag && (diag.parseErrors > 0 || diag.readErrors > 0 || diag.sqliteErrors > 0));
      const prevRec = hadActiveRecoveryRef.current;

      if (hasParseErr) {
        setSyncRecovery(
          createParseOrServerRecovery({
            isParse: true,
            stage: 'read_parse',
            targetEndpoint: 'local_collector',
            detectedToolsCount: detectedCount,
            retryAttempted: Boolean(prevRec),
            retryMode: 'local_scan',
            diagId: data.diagId ?? null,
          }),
        );
      } else if (detectedCount === 0 && (data.rawEntriesFound ?? 0) === 0) {
        setSyncRecovery(createNoToolsRecovery('local_scan'));
      } else if (detectedCount > 0 && (data.rawEntriesFound ?? 0) === 0 && (data.totalEffectiveTokens ?? 0) === 0) {
        setSyncRecovery(createToolsNoLogsRecovery(detectedCount, 'local_scan'));
      } else {
        if (prevRec && prevRec.kind !== 'watcher_degraded') {
          trackEvent('sync_recovered', { stage: prevRec.stage, surface: 'settings' });
          if (prevRec.diagId) {
            void reportWebDiagnosticBestEffort({
              eventKind: 'recovered',
              stage: prevRec.stage === 'cloud_pull' ? 'upload' : prevRec.stage,
              errorCode: 'SYNC_RECOVERED',
              hostCategory: isDesktopApp ? 'desktop' : 'web',
              serverResponseCategory: 'http_2xx',
              retryState: 'recovered',
              resolvedDiagId: prevRec.diagId,
            });
          }
        }
        setSyncRecovery(null);
        if ((data.totalEffectiveTokens ?? 0) > 0) {
          trackEvent('first_valid_sync', { mode: 'local_scan' });
        }
      }

      if (data.memoryPlanetCreated) {
        setSyncNotice({
          text: `发现 ${data.memoryPlanetCreated.litDays} 天历史足迹，已凝结为 0 号「${data.memoryPlanetCreated.planetName}」收藏进星系！今日启程第 1 颗星球`,
        });
      } else if (data.snapshot) {
        const filesCount =
          data.claudeFilesScanned +
          data.codexFilesScanned +
          (data.antigravityFilesScanned ?? 0) +
          (data.workbuddyFilesScanned ?? 0) +
          (data.geminiFilesScanned ?? 0) +
          (data.opencodeFilesScanned ?? 0) +
          (data.clineFilesScanned ?? 0);
        setSyncNotice({
          text:
            (data.rawEntriesFound ?? 0) === 0 && data.snapshot.todayTokens === 0
              ? `已检查本机目录，暂未读到新的用量记录`
              : `已扫描 ${filesCount} 份本地日志 · 已亮 ${data.snapshot.litDays}/30 天（今日 ${fmtTokens(data.snapshot.todayTokens)}）`,
        });
      }
    } catch {
      setSyncRecovery(
        deriveRecoveryFromHttpFailure({
          isNetworkError: true,
          queuedPending: false,
          retryMode: 'local_scan',
          stage: 'upload',
        }),
      );
      setSyncNotice({ text: '暂时无法完成同步，已保留当前星球', isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  /** 统一入口：明确区分纯网页拉取云端进度 vs 已连接桌面端/本地触发扫描 */
  const handlePrimarySyncAction = async () => {
    if (isDesktopApp && typeof window !== 'undefined' && window.lingyuDesktop?.syncNow) {
      setSyncBusy(true);
      try {
        const res = await window.lingyuDesktop.syncNow();
        if (res?.ok) {
          const prevRec = hadActiveRecoveryRef.current;
          if (prevRec && prevRec.kind !== 'watcher_degraded') {
            trackEvent('sync_recovered', { stage: prevRec.stage, surface: 'settings' });
          }
          setSyncRecovery(null);
          await refreshRealPlanet(false);
          setSyncNotice({ text: res.summary || '已完成本机同步' });
        } else if (res && !res.ok) {
          setSyncRecovery(
            deriveRecoveryFromHttpFailure({
              status: res.status ?? 0,
              code: res.code ?? null,
              diagId: res.diagId ?? null,
              isNetworkError: !res.status,
              queuedPending: Boolean(res.queuedPending),
              retryMode: 'local_scan',
              stage: res.status === 401 || res.status === 403 ? 'upload' : 'server_validate_merge',
            }),
          );
          setSyncNotice({ text: '本机采集未完成，请查看恢复提示', isError: true });
        }
      } catch {
        setSyncRecovery(
          deriveRecoveryFromHttpFailure({
            isNetworkError: true,
            queuedPending: false,
            retryMode: 'local_scan',
            stage: 'upload',
          }),
        );
      } finally {
        setSyncBusy(false);
      }
      return;
    }
    if (cloud && !isDesktopApp) {
      await refreshRealPlanet(true);
      return;
    }
    await syncLocalLogsNow();
  };

  const handleReauthDesktopDevice = async () => {
    if (!isDesktopApp || typeof window === 'undefined' || !window.lingyuDesktop?.reauthorizeDevice) return;
    setSyncBusy(true);
    try {
      const res = await window.lingyuDesktop.reauthorizeDevice();
      if (res?.ok) {
        if (hadActiveRecoveryRef.current) {
          trackEvent('sync_recovered', { stage: 'token_refresh', surface: 'settings' });
        }
        setSyncRecovery(null);
        setSyncNotice({ text: '本机采集已重新授权，正在恢复同步…' });
        await handlePrimarySyncAction();
      } else {
        setSyncNotice({ text: '重新授权未完成，请确认云端登录状态后重试', isError: true });
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleOpenFeedbackWithDiag = useCallback((prefill: FeedbackPrefillPayload) => {
    setRobotBindingOpen(false);
    setFeedbackPrefill(prefill);
    setSettingsDrawerOpen(true);
    void refreshSyncDiagnosticsQuietly();
  }, [refreshSyncDiagnosticsQuietly]);

  // 若刚完成邮箱确认/登录且 sessionStorage 中仍有归属本账号的未落档绑定回执，先在加载态补刷落档再拉取最新星球快照（严禁跨账号导入）
  useEffect(() => {
    if (!cloud || publicDemo || labMode || typeof window === 'undefined') {
      setPendingSyncFlushing(false);
      return;
    }
    const pending = loadPendingPlanetCodeSync(window.sessionStorage);
    const normalizedEmail = cloudEmail?.trim().toLowerCase() || '';
    const intendedEmail = pending?.intendedEmail?.trim().toLowerCase() || '';
    if (!pending || !normalizedEmail || !intendedEmail || intendedEmail !== normalizedEmail) {
      setPendingSyncFlushing(false);
      return;
    }
    let cancelled = false;
    setPendingSyncFlushing(true);
    const todayLogicalDate =
      pending.receipt.usageInsights?.todayLogicalDate || getClientLogicalDate(new Date());
    const { todayBuckets, historyBuckets } = splitPlanetCodeBucketsByToday(
      pending.receipt.buckets,
      todayLogicalDate,
    );
    void (async () => {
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
          markRobotBound(window.localStorage, normalizedEmail);
          clearPendingPlanetCodeSync(window.sessionStorage);
        }
      } catch {
        // 失败时不伪造已绑定，保留暂存
      } finally {
        if (!cancelled) {
          setPendingSyncFlushing(false);
          void refreshRealPlanet(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cloud, cloudEmail, publicDemo, labMode]);

  useEffect(() => {
    if (!publicDemo && !pendingSyncFlushing) {
      if (!initialSnapshot) {
        void refreshRealPlanet(false);
      }
      if (!cloud && (!initialAccounts || initialAccounts.length === 0)) {
        void refreshAccounts();
      }
      void refreshSyncDiagnosticsQuietly();
    }
  }, [publicDemo, pendingSyncFlushing, cloud, initialSnapshot, initialAccounts, refreshSyncDiagnosticsQuietly]);

  const wasSuspendedRef = useRef(false);

  // 真实/云端模式：无需重新粘贴星球码，标签页回前台或定时静默拉取 /api/planet 自动感知本机采集器新用量
  useEffect(() => {
    if (!cloud || publicDemo || labMode) return;
    if (suspended) {
      wasSuspendedRef.current = true;
      return;
    }
    const controller = new AbortController();
    let disposed = false;
    let lastPullAt = 0;

    const pullLatestQuietly = () => {
      if (disposed || document.hidden) return;
      const nowMs = Date.now();
      if (nowMs - lastPullAt < 4_000) return;
      lastPullAt = nowMs;
      const sequence = realLoadSeqRef.current;
      void fetch('/api/planet', workspacePlanetRequest(cloudEmail, controller.signal))
        .then((r) => {
          if (!disposed && sequence === realLoadSeqRef.current && isWorkspaceSessionRejected(r.status)) window.dispatchEvent(new Event('lingyu-session-rejected'));
          return r.ok ? r.json() : null;
        })
        .then((data) => {
          if (disposed || sequence !== realLoadSeqRef.current || !data) return;
          const next = data as PlanetSnapshotResponse;
          setRealSnapshot((prev) => {
            if (
              prev &&
              prev.lastSyncAt === next.lastSyncAt &&
              prev.todayTokens === next.todayTokens &&
              prev.litDays === next.litDays &&
              prev.totalTokens === next.totalTokens &&
              prev.planetNameLocked === next.planetNameLocked &&
              prev.archivedPlanets.length === next.archivedPlanets.length
            ) {
              return prev;
            }
            return next;
          });
        })
        .catch(() => {});
    };

    if (wasSuspendedRef.current) {
      wasSuspendedRef.current = false;
      pullLatestQuietly();
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullLatestQuietly();
    };
    const onFocus = () => pullLatestQuietly();
    const timer = window.setInterval(pullLatestQuietly, 15_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      disposed = true;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [cloud, cloudEmail, publicDemo, labMode, suspended]);

  const submitManualTokens = async (tokens: number) => {
    if (!Number.isFinite(tokens) || tokens <= 0) return;
    setSyncBusy(true);
    try {
      const res = await fetch('/api/usage/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens, mode: 'add' }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { newlyLitCount: number; snapshot: PlanetSnapshotResponse };
      setRealSnapshot(data.snapshot);
      if (data.snapshot.todayTileIndex !== null) {
        setSelectedIdx(data.snapshot.todayTileIndex);
      }
      setSyncNotice({
        text:
          data.newlyLitCount > 0
            ? `破土成功！今日地块已点亮（+${fmtTokens(tokens)}）`
            : `已录入 +${fmtTokens(tokens)}，今日累计 ${fmtTokens(data.snapshot.todayTokens)}`,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const hint = raw.includes('fetch') || raw.includes('Network') ? '无法连接本地服务，请确认 pnpm dev:web 正在运行' : raw || '请重试';
      setSyncNotice({ text: `录入失败：${hint}`, isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  const persistRealPlanetSettings = async (patch: { planetSeed?: string; themeOverride?: PlanetTheme | 'auto' }) => {
    if (dataMode !== 'real') {
      if (patch.planetSeed !== undefined) setPlanetSeed(patch.planetSeed);
      if (patch.themeOverride !== undefined) setThemeOverride(patch.themeOverride);
      return;
    }
    if (realSettingsLocked) {
      setSyncNotice({
        text: '当前真实星球已破土，种子与母题已永久锁定（防止奇观换芯）；请切至「创意沙盒」体验其他星球。',
        isError: true,
      });
      return;
    }
    const reqSeq = ++settingsReqSeqRef.current;
    try {
      const res = await fetch('/api/planet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      // 丢弃乱序返回的旧响应，避免前端状态回退
      if (reqSeq !== settingsReqSeqRef.current) return;
      if (res.ok) {
        const snap = (await res.json()) as PlanetSnapshotResponse;
        setRealSnapshot(snap);
        setRealSeedDraft(snap.planetSeed);
        setSyncNotice({ text: `已更新开局星球基因：${snap.planetSeed}` });
      } else {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        if (realSnapshot) setRealSeedDraft(realSnapshot.planetSeed);
        setSyncNotice({ text: errBody?.error || '星球基因已锁定，无法修改', isError: true });
      }
    } catch {
      // ignore transient error
    }
  };

  // 3. 真实计算全部 30 块地皮的蓝图与状态（支持「回看封存星球」「真实养成」「创意沙盒」三源切换！）
  const resolvedAll = useMemo(() => {
    if (!viewingArchive && dataMode !== 'real') {
      return resolveSandboxTileEntries(planet, tileRecords, {
        publicDemo,
        labMode,
        litCount,
        demoTileNotes,
      });
    }
    return planet.tiles.map((meta, idx) => {
      if (viewingArchive) {
        const arcTile = viewingArchive.tiles[idx];
        const lit = Boolean(arcTile?.lit);
        const tokens = arcTile?.tokens ?? 0;
        const ambience: AmbienceType = arcTile?.ambience ?? 'noon';
        const forceEgg = Boolean(arcTile?.easterEggUnlocked);
        const bp = buildTileBlueprint(meta.seed, meta.medium);
        const st = resolveTileState(bp, lit ? tokens : 0, meta.revealOrder + 1, ambience, {
          forceEasterEgg: forceEgg,
        });
        return {
          meta,
          rec: { tokens, ambience, forceEgg },
          bp,
          st,
          lit,
          logicalDate: arcTile?.logicalDate ?? null,
          frozen: true,
          landmarkId: arcTile?.landmarkId ?? null,
          dailyNote: arcTile?.dailyNote ?? null,
          hourly: arcTile?.hourly ?? {},
        };
      }
      if (dataMode === 'real' && realSnapshot) {
        const realTile = realSnapshot.tiles[idx];
        const lit = Boolean(realTile?.lit);
        const tokens = realTile?.tokens ?? 0;
        const ambience: AmbienceType = realTile?.ambience ?? 'noon';
        const forceEgg = Boolean(realTile?.easterEggUnlocked);
        const bp = buildTileBlueprint(meta.seed, meta.medium);
        const st = resolveTileState(bp, lit ? tokens : 0, meta.revealOrder + 1, ambience, {
          forceEasterEgg: forceEgg,
        });
        return {
          meta,
          rec: { tokens, ambience, forceEgg },
          bp,
          st,
          lit,
          logicalDate: realTile?.logicalDate ?? null,
          frozen: Boolean(realTile?.frozen),
          landmarkId: realTile?.landmarkId ?? null,
          dailyNote: realTile?.dailyNote ?? null,
          hourly: realTile?.hourly ?? {},
        };
      }
      const bp = buildTileBlueprint(meta.seed, meta.medium);
      const st = resolveTileState(bp, 0, meta.revealOrder + 1, 'noon');
      return {
        meta,
        rec: { tokens: 0, ambience: 'noon' as AmbienceType, forceEgg: false },
        bp,
        st,
        lit: false,
        logicalDate: null as string | null,
        frozen: false,
        landmarkId: null as string | null,
        dailyNote: null as string | null,
        hourly: {} as Record<string, number>,
      };
    });
  }, [planet, tileRecords, litCount, dataMode, publicDemo, labMode, realSnapshot, viewingArchive, demoTileNotes]);

  const dailyNoteEntries = useMemo<DailyNoteEntry[]>(() => {
    return resolvedAll
      .filter((r) => r.lit && r.dailyNote && r.dailyNote.trim().length > 0)
      .map((r) => ({
        logicalDate: r.logicalDate ?? `地块 #${r.meta.index + 1}`,
        tileIndex: r.meta.index,
        note: r.dailyNote!.trim(),
        tokens: r.st.tokens,
      }));
  }, [resolvedAll]);

  const notesSummary = useMemo(() => summarizeDailyNotes(dailyNoteEntries), [dailyNoteEntries]);

  useEffect(() => {
    const entry = resolvedAll[selectedIdx];
    setNoteDraft(entry?.dailyNote ?? '');
    setNoteSavedTip(false);
  }, [selectedIdx, resolvedAll]);

  const entryRoute = useMemo(
    () =>
      resolveAuthenticatedEntryRoute({
        publicDemo,
        labMode,
        cloud,
        hasSnapshot: Boolean(realSnapshot),
        initialLoadState,
        accountSwitching,
        pendingSyncFlushing,
        snapshot: realSnapshot,
        localRobotBound: robotBound,
        bindingDeferred,
        hasBindingResume: Boolean(bindingAccountResume),
      }),
    [
      publicDemo,
      labMode,
      cloud,
      realSnapshot,
      initialLoadState,
      accountSwitching,
      pendingSyncFlushing,
      robotBound,
      bindingDeferred,
      bindingAccountResume,
    ],
  );

  const effectiveRobotBound = entryRoute.effectiveRobotBound;
  const autoSyncState = useMemo(
    () =>
      resolveAutoSyncPresentation({
        cloud,
        isDesktopApp,
        bindingEvidence: realSnapshot?.bindingEvidence ?? null,
        hasImportedUsage: effectiveRobotBound,
      }),
    [cloud, isDesktopApp, realSnapshot?.bindingEvidence, effectiveRobotBound],
  );

  // 一步入网刚批准后，本机 finish-enrollment 通常在 2~5 秒内完成换证并首次上报；做两次有界轻刷新让状态自然跃迁至「自动同步已连接」
  useEffect(() => {
    if (!cloud || publicDemo || labMode || isDesktopApp || suspended) return;
    if (autoSyncState.isContinuousSyncConfirmed) return;
    if (!realSnapshot?.bindingEvidence?.hasBinding) return;
    const t1 = window.setTimeout(() => { void refreshRealPlanet(false); }, 2600);
    const t2 = window.setTimeout(() => { void refreshRealPlanet(false); }, 6500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud, publicDemo, labMode, isDesktopApp, suspended, autoSyncState.isContinuousSyncConfirmed, realSnapshot?.bindingEvidence?.hasBinding]);

  // 同步服务端权威绑定态到当前账号作用域，避免新浏览器误判未绑定，也绝不跨账号写全局布尔
  useEffect(() => {
    if (publicDemo || labMode || !realSnapshot) return;
    if (effectiveRobotBound && !robotBound) {
      setRobotBound(true);
      try {
        markRobotBound(window.localStorage, accountStorageScope);
      } catch {
        // ignore storage restrictions
      }
    }
  }, [publicDemo, labMode, realSnapshot, effectiveRobotBound, robotBound, accountStorageScope]);

  // 首次领养未锁名的新星球时，同步更新弹窗态（渲染层同时用 effectiveAdoptionOpen / effectiveRobotBindingOpen 消除首帧闪屏）
  useEffect(() => {
    if (publicDemo || dataMode !== 'real' || view === 'galaxy' || viewingArchive || onboardingOpen || robotBindingOpen ||
        settingsDrawerOpen || adoptionIntroOpen || (!cloud && onboardingScopeChecked !== accountStorageScope)) return;
    if (entryRoute.destination === 'binding') {
      setBindingEntrySource('onboarding');
      setRobotBindingOpen(true);
      return;
    }
    if (entryRoute.destination === 'adoption') {
      setAdoptionOpen(true);
    }
  }, [
    publicDemo,
    cloud,
    dataMode,
    view,
    viewingArchive,
    onboardingOpen,
    robotBindingOpen,
    settingsDrawerOpen,
    adoptionIntroOpen,
    onboardingScopeChecked,
    accountStorageScope,
    entryRoute.destination,
  ]);

  const handleForgeMemoryPlanet = async () => {
    setMemoryOfferBusy(true);
    setMemoryOfferError(null);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forge' }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        memoryPlanet?: ArchivedPlanetRecord | null;
        snapshot?: PlanetSnapshotResponse;
      } | null;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      if (data?.snapshot) setRealSnapshot(data.snapshot);
      if (data?.memoryPlanet) {
        setForgedMemoryPlanet(data.memoryPlanet);
        setSyncNotice({ text: `已凝结 0 号回忆星「${data.memoryPlanet.planetName}」收入个人星系！` });
      } else {
        setMemoryOfferOpen(false);
      }
    } catch (err) {
      setMemoryOfferError(err instanceof Error ? err.message : '凝结回忆星失败，请稍后重试');
    } finally {
      setMemoryOfferBusy(false);
    }
  };

  const handleSkipMemoryPlanet = async () => {
    setMemoryOfferBusy(true);
    setMemoryOfferError(null);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'skip' }),
      });
      const data = (await res.json().catch(() => null)) as {
        snapshot?: PlanetSnapshotResponse;
      } | null;
      if (res.ok && data?.snapshot) setRealSnapshot(data.snapshot);
      setMemoryOfferOpen(false);
    } catch {
      setMemoryOfferOpen(false);
    } finally {
      setMemoryOfferBusy(false);
    }
  };

  const handleConfirmPlanetName = async (name: string, selection?: PlanetAdoptionSelection) => {
    const cleaned = name.trim().slice(0, 24);
    if (!cleaned) return;
    if (dataMode !== 'real' || publicDemo) {
      const nextSeed = selection?.candidate.seed ?? planetSeed;
      setPlanetSeed(nextSeed);
      setThemeOverride('auto');
      const chosenPlanet = selection?.candidate.planet ?? generatePlanet(nextSeed);
      const ownInit = buildInitialDemoTileRecords(chosenPlanet, {
        publicDemo,
        labMode,
        hasOwnDemoPlanet: true,
      });
      setTileRecords(ownInit.records);
      setLitCount(ownInit.initialLitCount);
      setSurgeProgress(null);
      setSelectedIdx(ownInit.featuredIdx);
      setViewingArchive(null);
      setDemoPlanetName(cleaned);
      setAdoptionOpen(false);
      setView('planet');
      arriveAtPlanet(!demoPlanetName);
      if (publicDemo && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(
            'lingyu_public_demo_adoption_v1',
            JSON.stringify({ name: cleaned, seed: nextSeed }),
          );
        } catch {
          // ignore
        }
      }
      trackEvent('adoption_complete', { mode: 'demo' });
      setSyncNotice({ text: `已落户专属星球「${cleaned}」，可继续模拟成长或生成带名分享链接` });
      return;
    }
    const startArrival = !labMode && realSnapshot?.planetNumber === 1 && Boolean(selection);
    if (startArrival && selection) {
      arrivalOriginRef.current = adoptionGuideRef.current?.getBoundingClientRect();
      try { sessionStorage.setItem(arrivalStorageKey, selection.candidate.seed); } catch { /* optional storage */ }
    }
    const res = await fetch('/api/planet/name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleaned,
        ...(selection ? {
          candidateIndex: selection.candidateIndex,
          candidateSeed: selection.candidate.seed,
          roundId: selection.roundId,
        } : {}),
      }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errBody?.error || `HTTP ${res.status}`);
    }
    const updated = (await res.json()) as PlanetSnapshotResponse;
    const adoptedPlanet = generatePlanet(
      updated.planetSeed,
      updated.themeOverride === 'auto' ? {} : { themeOverride: updated.themeOverride },
    );
    realLoadSeqRef.current++;
    setSyncBusy(false);
    setRealSnapshot(updated);
    setRealSeedDraft(updated.planetSeed);
    setSelectedIdx(updated.todayTileIndex ?? adoptedPlanet.tiles.find((tile) => tile.revealOrder === 0)?.index ?? 0);
    setViewingArchive(null);
    setAdoptionOpen(false);
    setView('planet');
    resumedArrival.current = true;
    arriveAtPlanet(updated.planetNumber === 1, startArrival);
    trackEvent('adoption_complete', { mode: 'real' });
    setSyncNotice({ text: `已正式落户并锁定专属星球「${updated.planetName}」！` });
    void refreshAccounts();
  };

  const resetPublicDemoAdoption = () => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem('lingyu_public_demo_adoption_v1');
      } catch {
        // ignore
      }
    }
    setPlanetSeed('LY-2026-A7');
    setThemeOverride('auto');
    setDemoPlanetName(null);
    setLitCount(DEMO_SINGLE_PLANET_LIT_DAYS);
    setSurgeProgress(null);
    setSyncNotice({ text: '已恢复默认公开演示星球' });
  };

  const handleSaveTileNote = async (
    target: { logicalDate?: string | null; tileIndex: number },
    note: string,
  ) => {
    const cleaned = note.trim().slice(0, 120);
    if (dataMode !== 'real' || publicDemo) {
      setDemoTileNotes((prev) => ({ ...prev, [target.tileIndex]: cleaned }));
      setSyncNotice({ text: cleaned ? '已为这块地块记下一句话，生成分享卡时会自动提炼总结！' : '已清空该地块一句话记录' });
      return;
    }
    const res = await fetch('/api/tile/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        logicalDate: target.logicalDate ?? null,
        tileIndex: target.tileIndex,
        note: cleaned,
      }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errBody?.error || `HTTP ${res.status}`);
    }
    const updated = (await res.json()) as PlanetSnapshotResponse;
    setRealSnapshot(updated);
    setSyncNotice({ text: cleaned ? '已写入每日一句话，生成分享卡与封存时将自动汇总！' : '已清空该地块一句话记录' });
  };

  // 3.1 每日「昨日 04:00 定格回顾卡」：真实模式下找到最新一块已定格地皮，每个逻辑日首次打开自动轻弹一次
  const latestFrozenRecapEntry = useMemo(() => {
    if (publicDemo || dataMode !== 'real' || viewingArchive) return null;
    const frozenList = resolvedAll.filter((r) => r.lit && r.frozen && r.logicalDate);
    if (frozenList.length === 0) return null;
    frozenList.sort((a, b) => (b.logicalDate ?? '').localeCompare(a.logicalDate ?? ''));
    return frozenList[0] ?? null;
  }, [publicDemo, dataMode, viewingArchive, resolvedAll]);

  useEffect(() => {
    if (!latestFrozenRecapEntry?.logicalDate || !realSnapshot?.currentLogicalDate) return;
    if (typeof window === 'undefined') return;
    try {
      const storageKey = `lingyu:last-recap:${accountStorageScope}`;
      const seenDate = window.localStorage.getItem(storageKey);
      // 同一逻辑日仅自动弹出一次，不打扰日常使用
      if (seenDate !== latestFrozenRecapEntry.logicalDate) {
        window.localStorage.setItem(storageKey, latestFrozenRecapEntry.logicalDate);
        setRecapOpen(true);
      }
    } catch {
      // ignore storage quota / privacy mode
    }
  }, [latestFrozenRecapEntry?.logicalDate, realSnapshot?.currentLogicalDate, accountStorageScope]);

  // 3.2 纯前端 URL 编码的 3D 只读星球分享载荷（零后端直达 /share#p=...）
  const liveSharePayload = useMemo<SharedPlanetPayload>(() => {
    const litEntries = resolvedAll.filter((r) => r.lit);
    const totalTokens = litEntries.reduce((acc, r) => acc + r.st.tokens, 0);
    const peakDayTokens = litEntries.reduce((mx, r) => (r.st.tokens > mx ? r.st.tokens : mx), 0);
    const ambWeights: Record<AmbienceType, number> = { morning: 0, noon: 0, dusk: 0, night: 0 };
    for (const r of litEntries) ambWeights[r.st.ambience] += r.st.tokens;
    const dominantAmbience =
      (Object.entries(ambWeights) as Array<[AmbienceType, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'noon';
    const curAcc = accounts.find((a) => a.id === activeAccountId);
    return {
      ownerName: publicDemo ? undefined : curAcc?.displayName,
      planetName: displayPlanetName,
      notesSummary: notesSummary?.summaryLine,
      planetNumber: viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1),
      planetSeed: activeSeed,
      themeOverride: activeThemeOverride,
      totalTokens,
      peakDayTokens,
      dominantAmbience,
      hasManualEntries: viewingArchive
        ? Boolean(viewingArchive.hasManualEntries)
        : Boolean(realSnapshot?.hasManualEntries),
      tiles: litEntries.map((r) => ({
        tileIndex: r.meta.index,
        tokens: r.st.tokens,
        ambience: r.st.ambience,
        landmarkId: r.landmarkId,
        easterEggUnlocked: r.st.hiddenDiscovery !== null,
      })),
    };
  }, [
    resolvedAll,
    accounts,
    activeAccountId,
    publicDemo,
    viewingArchive,
    realSnapshot,
    activeSeed,
    activeThemeOverride,
    displayPlanetName,
    notesSummary,
  ]);

  const liveShareUrl = useMemo(
    () => buildSharedPlanetUrl(liveSharePayload, shareOrigin),
    [liveSharePayload, shareOrigin],
  );

  const closeSeal = () => {
    setSealOpen(false);
    if (view === 'galaxy' && viewingArchive) setViewingArchive(null);
  };

  const handleConfirmSeal = async () => {
    if (viewingArchive) {
      closeSeal();
      return;
    }
    if (dataMode !== 'real') {
      setSealOpen(false);
      setSyncNotice({ text: '预览完成！切回「真实养成」点亮 30 天即可正式封存星球。' });
      return;
    }
    setSyncBusy(true);
    try {
      const res = await fetch('/api/galaxy/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { archived: ArchivedPlanetRecord; snapshot: PlanetSnapshotResponse };
      setRealSnapshot(data.snapshot);
      setRealSeedDraft(data.snapshot.planetSeed);
      setViewingArchive(null);
      setSealOpen(false);
      setView('galaxy');
      setSyncNotice({
        text: `第 ${data.archived.planetNumber} 颗星球「${data.archived.planetName}」已封存入星系，第 ${data.snapshot.planetNumber} 颗星球已启程！`,
      });
    } catch (err) {
      setSyncNotice({ text: `封存失败：${err instanceof Error ? err.message : '请重试'}`, isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  const activeOverrideIdx =
    labMode && (landmarkOverride !== 'auto' || landmarkStageOverride !== null) ? selectedIdx : -1;

  const tileVisuals = useMemo(() => {
    return resolvedAll.map(({ meta, st, landmarkId }) =>
      resolvePlanetTileVisual(st, {
        persistedLandmarkId: landmarkId ?? null,
        landmarkOverride: meta.index === activeOverrideIdx ? landmarkOverride : 'auto',
        stageOverride: meta.index === activeOverrideIdx ? landmarkStageOverride : null,
      }),
    );
  }, [resolvedAll, activeOverrideIdx, landmarkOverride, landmarkStageOverride, landmarkTick]);

  // 提供给星球总览的运行时数组：与 2.5D 地皮 100% 共享主奇观、落位、起伏、有无水坑与周边配件！
  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    const landmarkStyle = (sp: string): Omit<PlanetLandmarkAnchor, 'u' | 'v'> | null => {
      if (sp === 'volcanoMount' || sp === 'eruptionPillar' || sp === 'magmaColossus') {
        return { baseCol: hex('#3b323d'), tipCol: hex('#ff9c38'), emissiveTip: true, height: 6, radius: 2 };
      }
      if (sp === 'pyramid' || sp === 'desertPalace' || sp === 'goldenSphinx') {
        return { baseCol: PALETTES.sandB[1]!, tipCol: hex('#ffe480'), emissiveTip: true, height: 5, radius: 2 };
      }
      if (sp === 'lighthouse' || sp === 'pagoda' || sp === 'teahouse' || sp === 'windmill') {
        return { baseCol: PALETTES.wallL[2]!, tipCol: hex('#fff0a6'), emissiveTip: true, height: 6, radius: 1 };
      }
      if (sp === 'iceberg' || sp === 'glacierWall' || sp === 'igloo') {
        return { baseCol: PALETTES.iceCrys[2]!, tipCol: hex('#e8faff'), emissiveTip: sp === 'igloo', height: 5, radius: 2 };
      }
      if (sp === 'orrery' || sp === 'starCrystal' || sp === 'floatingMonolith') {
        return { baseCol: PALETTES.starLeaf[2]!, tipCol: hex('#c7dcff'), emissiveTip: true, height: 6, radius: 1 };
      }
      if (sp === 'sakura' || sp === 'ancient' || sp === 'goldenTree' || sp === 'oak' || sp === 'maple') {
        const tip: RGB = sp === 'sakura' ? PALETTES.sakura[3]! : sp === 'goldenTree' ? hex('#ffe478') : PALETTES.oak[3]!;
        return { baseCol: PALETTES.bark[1]!, tipCol: tip, emissiveTip: sp === 'goldenTree', height: 4, radius: 1 };
      }
      if (sp === 'giantShroom' || sp === 'alchemyCauldron') {
        return { baseCol: hex('#4f3668'), tipCol: hex('#cf8bf5'), emissiveTip: true, height: 4, radius: 1 };
      }
      if (sp === 'bigTreeIsland') {
        return { baseCol: PALETTES.sandB[2]!, tipCol: PALETTES.oak[3]!, emissiveTip: false, height: 4, radius: 2 };
      }
      return null;
    };

    return resolvedAll.map(({ meta, st, lit }, idx) => {
      const { thumb, miniature, miniatureAnchor, glowAnchors } = tileVisuals[idx]!;
      const landmarks: PlanetLandmarkAnchor[] = [];
      if (lit && st.isLit) {
        if (glowAnchors.length > 0) {
          landmarks.push(...glowAnchors);
        } else if (!miniature) {
          const sorted = [...st.activeSlots]
            .filter((s) => s.role !== 'tuft')
            .sort((a, b) => (b.role === 'hero' ? 3 : b.role === 'landmark' ? 2 : 1) - (a.role === 'hero' ? 3 : a.role === 'landmark' ? 2 : 1));
          for (const sl of sorted) {
            const style = landmarkStyle(sl.species);
            if (style) landmarks.push({ u: sl.u, v: sl.v, ...style });
            if (landmarks.length >= 2) break;
          }
        }
      }
      return {
        index: meta.index,
        lit: lit && st.isLit,
        tokens: st.tokens,
        heroSpecies: st.heroSpecies,
        phase: (hashString(meta.seed) % 628) / 100,
        thumb,
        miniature,
        miniatureAnchor,
        landmarks,
        isToday: dataMode === 'real' && realSnapshot?.todayTileIndex === meta.index,
      };
    });
  }, [resolvedAll, tileVisuals, dataMode, realSnapshot?.todayTileIndex]);

  const syncedPlanet = useMemo(
    () => ({
      ...planet,
      name: displayPlanetName,
      tiles: planet.tiles.map((m, i) => ({ ...m, medium: resolvedAll[i]?.st.medium ?? m.medium })),
    }),
    [planet, displayPlanetName, resolvedAll],
  );

  const curEntry = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const curState = curEntry.st;
  const curRec = curEntry.rec;
  const curTileStage = useMemo<0 | 1 | 2 | 3 | 4>(() => {
    if (!curEntry.lit) return 0;
    const reg = landmarkStore.getRegistry();
    const meta = curEntry.landmarkId
      ? reg?.landmarks.find((item) => item.id === curEntry.landmarkId)
      : undefined;
    if (meta) {
      return pickLandmarkStage(meta, curState.richness).stage;
    }
    return resolveTileGrowthStage(curEntry.lit, curState.richness);
  }, [curEntry.lit, curEntry.landmarkId, curState.richness, landmarkTick]);

  const effectiveDioramaState = useMemo(() => {
    if (coachGrowthReplayStage === null) return curState;
    const step = DEMO_GROWTH_STEPS[coachGrowthReplayStage - 1];
    if (!step) return curState;
    return resolveTileState(
      curEntry.bp,
      step.tokens,
      curEntry.meta.revealOrder + 1,
      curRec.ambience,
    );
  }, [coachGrowthReplayStage, curState, curEntry.bp, curEntry.meta.revealOrder, curRec.ambience]);

  // 按当前地皮球面中心局部切平面 (East, North) 匹配 4 方向真实邻接块，保证方向准确且 30 块全连通无死环
  const neighborTiles = useMemo(() => {
    const directional = resolveDirectionalNeighbors(planet.tiles, selectedIdx);
    if (directional.length === 0) return [];
    const stepX = ((ISO_RX * 1.76) / DIORAMA_W) * 100;
    const stepY = ((ISO_RY * 1.76) / DIORAMA_H) * 100;
    return directional.map((item) => {
      const entry = resolvedAll[item.index]!;
      // 即使邻地暂未点亮，也按其真实蓝图展示丰富黑白光影轮廓，确保四邻内容饱满立体
      const previewState = entry.lit
        ? entry.st
        : resolveTileState(entry.bp, Math.max(entry.rec.tokens, 800_000), entry.meta.revealOrder + 1, entry.rec.ambience);
      return {
        index: item.index,
        du: item.du,
        dv: item.dv,
        shiftX: (item.du - item.dv) * stepX,
        shiftY: (item.du + item.dv) * stepY,
        zIndex: item.zIndex,
        tileState: previewState,
        label: `#${item.index + 1} · ${MEDIUM_REGISTRY[entry.st.medium].name}`,
      };
    });
  }, [planet.tiles, selectedIdx, resolvedAll]);

  useEffect(() => {
    if (view !== 'tile') {
      setTileDrawerOpen(false);
      setDrawerHoverIdx(null);
    }
  }, [view]);

  useEffect(() => {
    return () => {
      if (drawerCloseTimerRef.current !== null) {
        window.clearTimeout(drawerCloseTimerRef.current);
      }
    };
  }, []);

  const updateCurrentTile = (patch: Partial<DemoTileRecord>) => {
    setTileRecords((prev) => prev.map((r, i) => (i === selectedIdx ? { ...r, ...patch } : r)));
    // 仅在 /lab 实验室显式拖动滑块/编辑当前地皮时自动解锁对应预览进度
    if (
      labMode &&
      ((patch.tokens !== undefined && patch.tokens >= 1000) || patch.forceEgg || patch.mediumOverride) &&
      !resolvedAll[selectedIdx]?.lit
    ) {
      setLitCount((c) => Math.max(c, (planet.tiles[selectedIdx]?.revealOrder ?? 0) + 1));
    }
  };

  const isUniverseTheme = !labMode && planetFrameless;
  const activeAmbience: AmbienceType =
    view === 'tile' ? curState.ambience : planetDark ? 'night' : 'noon';
  const isDark = AMBIENCE_REGISTRY[activeAmbience].isDark;
  useEffect(() => {
    if (suspended) return;
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.ambience = activeAmbience;
  }, [isDark, activeAmbience, suspended]);

  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaRendererRef = useRef<DioramaRenderer | null>(null);
  const rotRef = useRef({
    y: 0.4,
    x: 0.22,
    velY: 0,
    velX: 0,
    dragging: false,
    moved: 0,
    lastX: 0,
    lastY: 0,
    hover: -1,
    align: null as null | {
      startY: number;
      startX: number;
      targetY: number;
      targetX: number;
      startMs: number;
      durMs: number;
      onDone: () => void;
    },
  });

  useEffect(() => {
    if (!dioramaRendererRef.current) dioramaRendererRef.current = new DioramaRenderer();
    dioramaRendererRef.current.loadState(curState);
  }, [curState, regrowKey]);

  const canDiveHere = MEDIUM_TAXONOMY[curState.medium].allowSubsurfaceDive;
  useEffect(() => {
    if (robotPreview === 'dive' && !canDiveHere) {
      setRobotPreview(null);
    }
  }, [canDiveHere, robotPreview]);

  useEffect(() => {
    dioramaRendererRef.current?.setRobotActionPreview(robotPreview);
  }, [robotPreview, view]);

  useEffect(() => {
    void landmarkStore.ensureRegistry().then((reg) => {
      if (reg) setAvailableLandmarks(reg.landmarks);
    });
    return () => {
      dioramaRendererRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (landmarkOverride !== 'auto' && landmarkOverride !== 'none') {
      const lm = availableLandmarks.find((l) => l.id === landmarkOverride);
      if (lm && lm.medium !== curState.medium) {
        setLandmarkOverride('auto');
      }
    }
  }, [curState.medium, landmarkOverride, availableLandmarks]);

  useEffect(() => {
    dioramaRendererRef.current?.setLandmarkConfig(
      landmarkOverride,
      coachGrowthReplayStage ?? landmarkStageOverride,
      curEntry.landmarkId,
    );
  }, [landmarkOverride, landmarkStageOverride, coachGrowthReplayStage, curEntry.landmarkId, view]);

  // 地块首次讲解路线 B（今日已达 S2/S3/S4）：在当前真实 DioramaRenderer 原位快放 ~2.2s 真实成长演变（严格锁定同一奇观不换芯）
  useEffect(() => {
    if (firstLaunchStep !== 'tile' || view !== 'tile') {
      setCoachGrowthReplayStage(null);
      if (firstLaunchStep !== 'tile') coachGrowthReplayKeyRef.current = null;
      return;
    }
    if (!curEntry.lit || curTileStage < 2) {
      setCoachGrowthReplayStage(null);
      return;
    }
    const replayKey = `${selectedIdx}:${curTileStage}`;
    if (coachGrowthReplayKeyRef.current === replayKey) return;
    coachGrowthReplayKeyRef.current = replayKey;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setCoachGrowthReplayStage(null);
      return;
    }

    const stages: Array<1 | 2 | 3 | 4> = [];
    for (let s = 1; s <= curTileStage; s++) {
      stages.push(s as 1 | 2 | 3 | 4);
    }
    const totalMs = 2200;
    const stepMs = Math.round(totalMs / Math.max(1, stages.length));
    const timers: number[] = [];

    setCoachGrowthReplayStage(stages[0]!);
    for (let i = 1; i < stages.length; i++) {
      const stageVal = stages[i]!;
      timers.push(
        window.setTimeout(() => {
          setCoachGrowthReplayStage(stageVal);
          getAmbientEngine().playUiChime('grow');
        }, i * stepMs),
      );
    }
    timers.push(
      window.setTimeout(() => {
        setCoachGrowthReplayStage(null);
      }, totalMs + 120),
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [firstLaunchStep, view, curEntry.lit, curTileStage, selectedIdx]);

  useEffect(() => {
    dioramaRendererRef.current?.setShowGrid(showGrid);
  }, [showGrid, view]);

  // 同步帧首判定：若统一路由结果为 adoption 或 binding，在首帧即以对应全屏层接管，彻底杜绝先闪正式星球再跳转
  const autoBlockStage =
    !publicDemo &&
    !labMode &&
    dataMode === 'real' &&
    !viewingArchive &&
    view !== 'galaxy' &&
    !onboardingOpen &&
    !settingsDrawerOpen;
  const effectiveAdoptionOpen =
    (adoptionOpen || (autoBlockStage && entryRoute.destination === 'adoption')) && !adoptionIntroOpen;
  const effectiveRobotBindingOpen =
    robotBindingOpen || (autoBlockStage && entryRoute.destination === 'binding');

  // 星球渲染循环
  const anyModalOpen =
    suspended ||
    timelineOpen ||
    sealOpen ||
    shareOpen ||
    dashboardOpen ||
    onboardingOpen ||
    effectiveRobotBindingOpen ||
    recapOpen ||
    effectiveAdoptionOpen ||
    adoptionIntroOpen ||
    memoryOfferOpen ||
    settingsDrawerOpen;

  const cycleDemoPlanet = () => {
    const nextIdx = (demoPresetIdx + 1) % DEMO_PLANET_PRESETS.length;
    const preset = DEMO_PLANET_PRESETS[nextIdx]!;
    setDemoPresetIdx(nextIdx);
    setPlanetSeed(preset.seed);
    setThemeOverride(preset.theme);
    setDemoPlanetName(null);
    setSurgeProgress(null);
  };

  const stageMode = resolveStudioStageMode({
    dataMode,
    publicDemo,
    labMode,
    demoHydrated,
    viewingArchive: Boolean(viewingArchive),
    hasSnapshot: Boolean(realSnapshot) && !pendingSyncFlushing,
    initialLoadState,
    accountSwitching,
  });

  // 3D 星球主渲染循环（拖拽/对齐 30fps，静息 20fps；弹窗打开或页面不可见时自动暂停）
  useEffect(() => {
    if (stageMode !== 'ready' || view !== 'planet') return;
    const cv = planetCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!planetRendererRef.current) planetRendererRef.current = new PlanetRenderer();
    const imgData = ctx.createImageData(PLANET_W, PLANET_H);
    let raf = 0, t = 0, last = performance.now(), lastDraw = 0, paintedFirst = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (paintedFirst && (anyModalOpen || document.hidden || wheelActionsRef.current.phase === 'wiping')) {
        last = now;
        return;
      }
      const r = rotRef.current;
      const minInterval = r.dragging || r.align || Math.abs(r.velY) > 0.001 || Math.abs(r.velX) > 0.001 ? 33 : 50;
      if (paintedFirst && now - lastDraw < minInterval) return;
      lastDraw = now;
      paintedFirst = true;
      const dt = Math.max(0, Math.min(80, now - last)) / 16.67; last = now; t += dt / 60;
      if (r.align) {
        // 戴森球式正向转正插值：cubic-out 平滑将目标地皮转到镜头正中央 (0, 0, +1)
        const p = Math.min(1, (now - r.align.startMs) / r.align.durMs);
        const ease = 1 - Math.pow(1 - p, 3);
        r.y = r.align.startY + (r.align.targetY - r.align.startY) * ease;
        r.x = r.align.startX + (r.align.targetX - r.align.startX) * ease;
        if (p >= 1) {
          const cb = r.align.onDone;
          r.align = null;
          cb();
        }
      } else if (!r.dragging) {
        // 戴森球式惯性阻尼旋转 + 悬停轻微减速方便精准点选
        r.y += r.velY * dt;
        r.x = Math.max(-1.25, Math.min(1.25, r.x + r.velX * dt));
        const damp = Math.pow(0.91, dt);
        r.velY *= damp;
        r.velX *= damp;
        if (Math.abs(r.velY) < 0.0005) r.velY = 0;
        if (Math.abs(r.velX) < 0.0005) r.velX = 0;
        const autoSpeed = r.hover >= 0 ? 0.0012 : 0.0038;
        r.y += autoSpeed * dt;
      }
      planetRendererRef.current!.renderFrame(
        ctx, imgData, syncedPlanet, runtimeTiles,
        r.y, r.x, r.hover, selectedIdx, planetDark, t, true,
      );
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stageMode, view, syncedPlanet, runtimeTiles, selectedIdx, planetDark, anyModalOpen]);

  useEffect(() => {
    if (labMode || publicDemo || !demoHydrated || stageMode !== 'ready' ||
        isDesktopApp || window.lingyuDesktop?.isDesktop || !realSnapshot?.planetNameLocked ||
        viewingArchive || realSnapshot.planetNumber < 1) return;
    const secondTile = planet.tiles.find((tile) => tile.revealOrder === 1);
    const atMilestone = realSnapshot.litDays === 2 &&
      realSnapshot.tiles.some((tile) => tile.tileIndex === secondTile?.index && tile.lit);
    const key = `lingyu:desktop-second-tile:${accountStorageScope}:${realSnapshot.planetNumber}:${realSnapshot.planetSeed}`;
    if (promptedGrowthRef.current === key) return;
    const blocked = Boolean(anyModalOpen || firstLaunchStep || coachReturning || adoptionArrival || desktopGrowthPrompt);
    const connected = Boolean(realSnapshot.bindingEvidence?.activeDeviceCount);
    let saved: string | null = null;
    try { saved = localStorage.getItem(key); } catch { /* optional storage */ }
    const decision = resolveDesktopGrowthPrompt(saved, atMilestone, blocked, connected);
    if (decision === 'wait') return;
    try {
      const next = decision === 'handled' ? '1' : 'pending';
      if (saved !== next) localStorage.setItem(key, next);
    } catch { /* deduplicate for this mount below */ }
    if (decision === 'handled') promptedGrowthRef.current = key;
    if (decision === 'show') setDesktopGrowthPrompt(key);
  }, [labMode, publicDemo, demoHydrated, stageMode, isDesktopApp, realSnapshot, planet.tiles,
    viewingArchive, anyModalOpen, firstLaunchStep, coachReturning, adoptionArrival,
    desktopGrowthPrompt, accountStorageScope]);

  const showDesktopGrowthPrompt = Boolean(desktopGrowthPrompt && !anyModalOpen && !firstLaunchStep &&
    !coachReturning && !adoptionArrival && !viewingArchive);
  useEffect(() => {
    if (!desktopGrowthPrompt || !showDesktopGrowthPrompt) return;
    promptedGrowthRef.current = desktopGrowthPrompt;
    try { localStorage.setItem(desktopGrowthPrompt, '1'); } catch { /* optional storage */ }
  }, [desktopGrowthPrompt, showDesktopGrowthPrompt]);

  useEffect(() => {
    if (labMode || !demoHydrated || suspended) return;
    const audio = getAmbientEngine();
    if (onboardingOpen) audio.setJourneyStage('story');
    else if (robotBindingOpen) audio.setJourneyStage('binding');
    else if (adoptionIntroOpen || (adoptionOpen && !planetNameLocked)) audio.setJourneyStage('adoption');
    else if (adoptionArrival) audio.setJourneyStage('arrival');
    else if (firstLaunchStep) audio.setJourneyStage('coach');
    else if (stageMode === 'ready') audio.setJourneyStage('home');
  }, [labMode, demoHydrated, onboardingOpen, robotBindingOpen, adoptionIntroOpen, adoptionOpen,
    planetNameLocked, firstLaunchStep, adoptionArrival, stageMode, suspended]);

  const coachVisible = Boolean(!anyModalOpen && stageMode === 'ready' && firstLaunchStep && !viewingArchive && (view === 'planet' || view === 'tile'));
  useEffect(() => {
    if (labMode || publicDemo || resumedArrival.current || stageMode !== 'ready' || !realSnapshot?.planetNameLocked) return;
    try {
      if (sessionStorage.getItem(arrivalStorageKey) !== realSnapshot.planetSeed) return;
      resumedArrival.current = true;
      if (localStorage.getItem(tourStorageKey)) {
        finishAdoptionArrival();
        return;
      }
      setViewingArchive(null);
      setView('planet');
      setAdoptionArrival(true);
      setFirstLaunchStep('planet');
    } catch { /* optional storage */ }
  }, [labMode, publicDemo, stageMode, realSnapshot, arrivalStorageKey, tourStorageKey, finishAdoptionArrival]);

  const coachTodayIdx = dataMode === 'real'
    ? realSnapshot?.todayTileIndex ?? selectedIdx
    : surgeProgress?.tileIndex ?? demoFeaturedTile.current;
  const coachTodayTokens = dataMode === 'real'
    ? realSnapshot?.todayTokens ?? 0
    : resolvedAll[coachTodayIdx]?.st.tokens ?? 0;
  useEffect(() => {
    if (coachReturning && !coachVisible) finishCoachReturn();
  }, [coachReturning, coachVisible, finishCoachReturn]);

  function getCoachPose(position = true): CoachRobotPose | null {
    const actual = dioramaRendererRef.current?.getRobotCoachPose();
    const terrain = MEDIUM_TAXONOMY[view === 'planet' && firstLaunchStep === 'planet'
      ? resolvedAll[coachTodayIdx]?.st.medium ?? curState.medium
      : curState.medium];
    const look = {
      form: view === 'tile' ? actual?.form ?? terrain.primaryForm : terrain.primaryForm,
      facing: actual?.facing ?? 1 as const,
    };
    if (!position) return { x: 0, y: 0, ...look };
    const canvas = view === 'tile' ? tileCanvasRef.current : planetCanvasRef.current;
    if (!canvas) return null;
    const point = view === 'tile' && actual?.x ? actual
      : view === 'planet' ? planetRendererRef.current?.getVisibleTilePoint(firstLaunchStep === 'planet' ? coachTodayIdx : selectedIdx) : null;
    return { ...projectCoachPoint(canvas, point ?? { x: canvas.width / 2, y: canvas.height / 2 }), ...look };
  }

  const hideTileRobot = Boolean(
    coachVisible || coachReturning || effectiveRobotBindingOpen,
  );

  // 2.5D 深层生态箱渲染循环（24fps 像素黄金节拍；弹窗打开或后台时暂停，彻底释放主线程）
  useEffect(() => {
    if (stageMode !== 'ready' || view !== 'tile') return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!dioramaRendererRef.current) {
      dioramaRendererRef.current = new DioramaRenderer();
      dioramaRendererRef.current.loadState(effectiveDioramaState);
    } else {
      dioramaRendererRef.current.loadState(effectiveDioramaState);
    }
    const imgData = ctx.createImageData(DIORAMA_W, DIORAMA_H);
    let raf = 0, t = 0, last = performance.now(), lastDraw = 0, formTick = 0, paintedFirst = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (paintedFirst && (anyModalOpen || document.hidden || wheelActionsRef.current.phase === 'wiping')) {
        last = now;
        return;
      }
      if (paintedFirst && now - lastDraw < 41) return; // ~24fps，避免 120Hz 屏软件光栅化吃满 CPU
      lastDraw = now;
      paintedFirst = true;
      const dt = Math.max(0, Math.min(80, now - last)) / 16.67; last = now; t += dt / 60;
      dioramaRendererRef.current!.setHideRobot(hideTileRobot);
      dioramaRendererRef.current!.renderFrame(ctx, imgData, t, dt, wind, windDir);
      formTick += 1;
      if (formTick % 12 === 0) {
        const f = dioramaRendererRef.current!.getRobotForm();
        setRobotForm((prev) => (prev === f ? prev : f));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stageMode, view, wind, windDir, effectiveDioramaState, anyModalOpen, hideTileRobot]);

  // 原生非被动 wheel / gesture 监听：仅在星球与生态箱画布视图内锁死缩放（个人星系页保持正常纵向滚动）
  useEffect(() => {
    if (view === 'galaxy' || view === 'profile') return;
    const el = stageRef.current;
    if (!el) return;
    zoomEdgeAccRef.current = 0;
    const setter = view === 'planet' ? setPlanetZoom : setTileZoom;
    const minZ = view === 'planet' ? 0.65 : TILE_MIN_ZOOM;
    const maxZ = view === 'planet' ? PLANET_MAX_ZOOM : 2.3;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.ctrlKey ? -e.deltaY * 0.012 : -e.deltaY * 0.0018;
      setter((z) => {
        const next = Math.max(minZ, Math.min(maxZ, Number((z + step).toFixed(2))));
        const act = wheelActionsRef.current;
        if (act.phase === 'idle') {
          if (view === 'tile' && z <= TILE_MIN_ZOOM + 0.01 && step < 0) {
            // 生态箱缩到 55% 极值继续缩小 → 无缝升空回星球总览
            zoomEdgeAccRef.current += -step;
            if (zoomEdgeAccRef.current >= 0.08) {
              zoomEdgeAccRef.current = 0;
              window.setTimeout(() => act.backToPlanet(), 0);
            }
          } else if (view === 'planet' && z >= PLANET_MAX_ZOOM - 0.01 && step > 0) {
            // 星球总览放到 220% 极值继续放大 → 无缝俯冲进悬停/当前地皮生态箱
            zoomEdgeAccRef.current += step;
            if (zoomEdgeAccRef.current >= 0.08) {
              zoomEdgeAccRef.current = 0;
              const targetIdx = rotRef.current.hover >= 0 ? rotRef.current.hover : act.selectedIdx;
              window.setTimeout(() => act.openTile(targetIdx), 0);
            }
          } else {
            zoomEdgeAccRef.current = 0;
          }
        }
        return next;
      });
    };
    const preventGesture = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventGesture, { passive: false } as AddEventListenerOptions);
    el.addEventListener('gesturechange', preventGesture, { passive: false } as AddEventListenerOptions);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventGesture);
      el.removeEventListener('gesturechange', preventGesture);
    };
  }, [view]);

  const scheduleTransitionTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      transitionTimersRef.current = transitionTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    transitionTimersRef.current.push(id);
    return id;
  };

  const triggerPixelWipe = (medium: MediumType, onMidpoint: () => void) => {
    setPhase('wiping');
    setLaneWipe((prev) => ({ runId: prev.runId + 1, medium }));
    // 第 290ms 时全部 14 条泳道 100% 遮盖画面，在此刻静默切换视图（整体 ~580ms，节奏清晰利落！）
    scheduleTransitionTimer(() => {
      onMidpoint();
    }, 290);
    scheduleTransitionTimer(() => {
      setPhase('idle');
    }, 590);
  };

  /** 点击外缘封角黑白光影邻地：火箭直冲太空 → 镜头随火箭穿云（高空气流线 + 无感切换）→ 新板块柔滑浮现 → 火箭缓缓垂直反推降落！ */
  const hopToNeighbor = (nb: { index: number; du: number; dv: number; shiftX: number; shiftY: number; label: string }) => {
    if (phase !== 'idle') return;
    setPhase('hopping');
    setWarpLabel(nb.label);
    const dirX = Math.sign(nb.du - nb.dv);
    const dirY = Math.sign(nb.du + nb.dv);
    // 1. 立即原地变身火箭点火，垂直加速冲向太空
    dioramaRendererRef.current?.launchRobotRocket(dirX, dirY);
    // 2. 180ms 后镜头随火箭升空，旧板块柔和下沉淡出，高空气流线掠过
    scheduleTransitionTimer(() => {
      setStagePan({ x: -nb.shiftX * 0.08, y: 14, scaleMul: 0.93, opacity: 0, animate: true });
    }, 180);
    // 3. 430ms 时镜头处于高空云层（opacity: 0，完全无跳变），无感切换至新板块并由上往下柔和浮现，同时火箭从正上方缓慢垂直降落！
    scheduleTransitionTimer(() => {
      setStagePan({ x: nb.shiftX * 0.06, y: -10, scaleMul: 0.95, opacity: 0, animate: false });
      setSelectedIdx(nb.index);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setStagePan({ x: 0, y: 0, scaleMul: 1, opacity: 1, animate: true });
        });
      });
      scheduleTransitionTimer(() => {
        setWarpLabel(null);
        setPhase('idle');
      }, 420);
    }, 430);
  };

  const jumpToTileFromDrawer = (idx: number) => {
    if (drawerCloseTimerRef.current !== null) {
      window.clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    setTileDrawerOpen(false);
    setDrawerHoverIdx(null);
    if (idx === selectedIdx || phase !== 'idle') return;
    const entry = resolvedAll[idx];
    if (!entry) return;
    const du = idx > selectedIdx ? 1 : -1;
    hopToNeighbor({
      index: idx,
      du,
      dv: 0,
      shiftX: du * 24,
      shiftY: 0,
      label: `#${idx + 1} · ${MEDIUM_REGISTRY[entry.st.medium].name}`,
    });
  };

  const openTile = (idx: number) => {
    if (phase !== 'idle') return;
    setSelectedIdx(idx);
    const targetMedium = tileRecords[idx]?.mediumOverride ?? planet.tiles[idx]?.medium ?? 'land';
    if (view === 'planet') {
      const targetMeta = planet.tiles[idx];
      const launchWipe = () =>
        triggerPixelWipe(targetMedium, () => {
          setTileZoom(TILE_DEFAULT_ZOOM);
          setView('tile');
        });
      if (targetMeta) {
        // 阶段 1：先正向转正将目标地皮对准镜头，再拉起 14 泳道像素错落刷屏切入生态箱
        const { targetY, targetX } = computeAlignAngles(targetMeta.center, rotRef.current.y);
        const angDist = Math.hypot(targetY - rotRef.current.y, targetX - rotRef.current.x);
        if (angDist > 0.08) {
          setPhase('aligning');
          rotRef.current.velY = 0;
          rotRef.current.velX = 0;
          rotRef.current.align = {
            startY: rotRef.current.y,
            startX: rotRef.current.x,
            targetY,
            targetX,
            startMs: performance.now(),
            durMs: Math.round(180 + Math.min(160, angDist * 95)),
            onDone: launchWipe,
          };
          return;
        }
      }
      launchWipe();
    } else {
      setTileZoom(TILE_DEFAULT_ZOOM);
      setView('tile');
    }
  };

  const backToPlanet = () => {
    if (phase !== 'idle') return;
    triggerPixelWipe(curState.medium, () => {
      setPlanetZoom(1);
      setView('planet');
    });
  };

  wheelActionsRef.current = { phase, selectedIdx, openTile, backToPlanet };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.align = null;
    rotRef.current.dragging = true; rotRef.current.moved = 0;
    rotRef.current.velY = 0; rotRef.current.velX = 0;
    rotRef.current.lastX = e.clientX; rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    if (rotRef.current.dragging) {
      const dx = e.clientX - rotRef.current.lastX, dy = e.clientY - rotRef.current.lastY;
      rotRef.current.moved += Math.abs(dx) + Math.abs(dy);
      const stepY = dx * 0.011;
      const stepX = -dy * 0.0095;
      rotRef.current.y += stepY;
      rotRef.current.x = Math.max(-1.25, Math.min(1.25, rotRef.current.x + stepX));
      // 记录惯性角速度，松手后像《戴森球计划》一样丝滑衰减滑行
      rotRef.current.velY = stepY * 0.72;
      rotRef.current.velX = stepX * 0.72;
      rotRef.current.lastX = e.clientX; rotRef.current.lastY = e.clientY;
      // 实时刷新球面经纬度标尺
      const latDeg = (rotRef.current.x * 180) / Math.PI;
      let lonDeg = (((-rotRef.current.y * 180) / Math.PI) % 360 + 540) % 360 - 180;
      if (Math.abs(lonDeg) < 0.05) lonDeg = 0;
      setOrbitHud({
        lat: `${Math.abs(latDeg).toFixed(1)}°${latDeg >= 0 ? 'N' : 'S'}`,
        lon: `${Math.abs(lonDeg).toFixed(1)}°${lonDeg >= 0 ? 'E' : 'W'}`,
        active: true,
      });
    }
    const hit = planetRendererRef.current && px >= 0 && px < PLANET_W && py >= 0 && py < PLANET_H
      ? (planetRendererRef.current.hitMap[py * PLANET_W + px] ?? -1) : -1;
    rotRef.current.hover = hit;
    if (hit >= 0 && stageRef.current) {
      const stageRect = stageRef.current.getBoundingClientRect();
      setHoverInfo({ idx: hit, x: e.clientX - stageRect.left, y: e.clientY - stageRect.top - 12 });
    } else {
      setHoverInfo(null);
    }
  };
  const handlePlanetPointerUp = () => {
    const wasClick = rotRef.current.dragging && rotRef.current.moved < 6;
    rotRef.current.dragging = false;
    setOrbitHud((h) => ({ ...h, active: false }));
    if (wasClick && rotRef.current.hover >= 0) openTile(rotRef.current.hover);
  };

  const handleTileClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * DIORAMA_W;
    const my = ((e.clientY - rect.top) / rect.height) * DIORAMA_H;
    dioramaRendererRef.current?.interactAt(mx, my);
  };

  const medCfg = MEDIUM_REGISTRY[curState.medium];
  const curZoom = view === 'planet' ? planetZoom : tileZoom;
  const setCurZoom = view === 'planet' ? setPlanetZoom : setTileZoom;
  const litDaysNow = resolvedAll.filter((r) => r.lit).length;
  const demoCta = resolveDemoCtaCapabilities({
    publicDemo,
    labMode,
    hasCloudLogin: Boolean(onCloudLogin),
    hasCloudRegister: Boolean(onCloudRegister),
  });
  const energyLitSegments = curEntry.lit
    ? Math.max(1, Math.min(10, Math.round(curEntry.st.richness * 10)))
    : 0;
  const surgeStage = surgeProgress?.tileIndex === selectedIdx ? surgeProgress.stage : 0;
  const currentDemoStep = DEMO_GROWTH_STEPS[surgeStage - 1];

  const canReplayCoach = !labMode && demoHydrated &&
    (publicDemo || Boolean(realSnapshot?.planetNameLocked)) &&
    !onboardingOpen && !robotBindingOpen && !adoptionOpen;

  const replayCoach = useCallback(() => {
    setCoachReturning(false);
    previewCoachReplay.current = true;
    setViewingArchive(null);
    setView('planet');
    setFirstLaunchStep('planet');
  }, []);

  useEffect(() => {
    if (autoCoachReplayStarted.current || !canReplayCoach || !hasLocalCoachReplay()) return;
    autoCoachReplayStarted.current = true;
    replayCoach();
  }, [canReplayCoach, replayCoach]);

  const crtToggle = (
    <button
      type="button"
      aria-label="CRT 扫描线"
      aria-pressed={scanlinesOn}
      onClick={toggleScanlines}
      className={`flex cursor-pointer items-center px-2.5 py-1.5 text-xs font-bold ${scanlinesOn ? 'px-console-btn-amber' : 'px-console-btn'}`}
    >
      CRT {scanlinesOn ? '开' : '关'}
    </button>
  );

  return (
    <main
      data-planet-frameless={isUniverseTheme ? 'true' : 'false'}
      data-studio-theme={labMode ? undefined : isUniverseTheme ? 'universe' : 'console'}
      data-theme-night={isDark}
      data-planet-dark={planetDark ? 'true' : 'false'}
      className={
        labMode
          ? `relative flex w-screen overflow-hidden bg-[var(--bg)] text-[var(--fg)] ${publicDemo ? 'h-dvh' : 'h-screen'}`
          : isUniverseTheme
            ? `relative flex h-dvh w-screen overflow-hidden bg-[var(--universe-bg)] text-[var(--universe-fg)]`
            : `px-console-desk relative flex w-screen items-center justify-center overflow-hidden p-1.5 sm:p-3 ${publicDemo ? 'h-dvh' : 'h-screen'}`
      }
    >
      <div
        inert={adoptionArrival}
        className={
          labMode
            ? 'relative flex h-full min-w-0 flex-1 overflow-hidden'
            : isUniverseTheme
              ? 'relative flex h-full w-full flex-col'
              : 'px-console-chassis relative flex h-full w-full max-w-[1440px] flex-col gap-2 p-2 sm:gap-2.5 sm:p-3'
        }
      >
        {!labMode && !isUniverseTheme && (
          <>
            <span className="px-console-screw pointer-events-none absolute top-1.5 left-1.5" aria-hidden="true" />
            <span className="px-console-screw pointer-events-none absolute top-1.5 right-1.5" aria-hidden="true" />
            <span className="px-console-screw pointer-events-none absolute bottom-1.5 left-1.5" aria-hidden="true" />
            <span className="px-console-screw pointer-events-none absolute right-1.5 bottom-1.5" aria-hidden="true" />
          </>
        )}

        {/* 纯净用户端：主机顶栏 / 无框纯宇宙悬浮顶栏 */}
        {!labMode && (
          <header
            className={`${
              isUniverseTheme && view === 'planet'
                ? 'absolute top-3 right-3 left-3 z-30 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 sm:top-4 sm:right-5 sm:left-5'
                : 'relative z-30 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1.5 py-0.5 sm:px-2'
            } ${isDesktopApp ? 'lingyu-drag-region pl-16' : ''}`}
          >
            {/* 左侧：电源呼吸灯 + 品牌铭牌 */}
            <div className="lingyu-no-drag order-1 flex items-center gap-1.5 sm:gap-2">
              <span
                className="px-console-led shrink-0"
                title={publicDemo ? '体验模式在线' : autoSyncState.ledTitle}
              />
              <button
                type="button"
                onClick={() => openTile(selectedIdx)}
                className="px-console-plate font-pixel-en flex h-8 cursor-pointer items-center gap-1.5 px-2 text-xs sm:px-2.5"
              >
                <img
                  src="/assets/lingyu-icon.png"
                  alt="灵屿"
                  className="h-4 w-4 shrink-0"
                  style={{ imageRendering: 'pixelated' }}
                />
                <span>LINGYU-01</span>
                {publicDemo && (
                  <span className="hidden border border-[#080b12] bg-[#ebb043] px-1 text-[10px] font-bold text-[#1e1610] sm:inline">
                    DEMO
                  </span>
                )}
              </button>
              {demoCta.showNoCloudNotice && (
                <span className="text-xs text-[var(--mute)]" title="此预览未连接云端账号服务，暂不可注册或登录">
                  仅体验 · 云端未连接
                </span>
              )}
              {demoCta.showLoginSync && onCloudLogin && (
                <button
                  type="button"
                  data-testid="demo-login-sync-btn"
                  onClick={onCloudLogin}
                  title="登录已有云端账号，同步你的真实星球"
                  className="px-console-btn flex h-8 cursor-pointer items-center gap-1 px-2 text-xs font-bold sm:px-2.5"
                >
                  <PixelIcon name="planet" size={13} />
                  <span className="sm:hidden">登录</span>
                  <span className="hidden sm:inline">登录同步</span>
                </button>
              )}
            </div>

            {/* 中间：3 大核心板块主导航（严格顺序：我的星球 / 经营地皮 / 个人信息） */}
            <nav aria-label="主视图切换" className="lingyu-no-drag px-console-cartridge order-3 grid w-full grid-cols-3 items-center gap-1 p-1 text-xs font-bold md:order-2 md:inline-flex md:w-auto">
              <button
                type="button"
                data-testid="nav-tab-planet"
                onClick={() => (view === 'tile' ? backToPlanet() : setView('planet'))}
                className={`flex cursor-pointer items-center justify-center gap-1.5 px-2 py-1 sm:px-3 ${view === 'planet' || view === 'galaxy' ? 'px-console-tab-active' : 'px-console-tab'}`}
              >
                <PixelIcon name="planet" size={13} />
                <span>我的星球</span>
              </button>
              <button
                type="button"
                data-testid="nav-tab-tile"
                onClick={() => openTile(selectedIdx)}
                className={`flex cursor-pointer items-center justify-center gap-1.5 px-2 py-1 sm:px-3 ${view === 'tile' ? 'px-console-tab-active' : 'px-console-tab'}`}
              >
                <PixelIcon name="tile" size={13} />
                <span>我的地块</span>
              </button>
              <button
                type="button"
                data-testid="nav-tab-profile"
                onClick={() => {
                  if (!publicDemo && !cloud) void refreshAccounts();
                  setView('profile');
                }}
                className={`flex cursor-pointer items-center justify-center gap-1.5 px-2 py-1 sm:px-3 ${view === 'profile' ? 'px-console-tab-active' : 'px-console-tab'}`}
              >
                <PixelIcon name="chart" size={13} />
                <span>个人信息</span>
              </button>
            </nav>

            {/* 右侧：克制轻量功能按键组（看板与设置已归拢进「个人信息」） */}
            <div className="lingyu-no-drag order-2 relative flex items-center gap-1.5 md:order-3">
              {!publicDemo && !viewingArchive && litDaysNow >= 30 && (
                <button
                  type="button"
                  onClick={() => setSealOpen(true)}
                  className="px-console-btn-amber flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-bold sm:px-3"
                >
                  <PixelIcon name="sparkle" size={13} />
                  <span>封存星球</span>
                </button>
              )}
              <AmbientSoundControl biome={curState.medium} isDark={isDark} />
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                data-tour-anchor="share"
                className="px-console-btn-amber flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-bold sm:px-3"
              >
                <PixelIcon name="link" size={13} />
                <span>分享</span>
              </button>
              {showPet && (
                nativePet ? (
                  <button
                    type="button"
                    onClick={toggleNativePet}
                    data-tour-anchor="pet"
                    aria-label="桌宠"
                    title="唤出或隐藏独立透明悬浮桌宠窗口"
                    className="px-console-btn flex h-8 cursor-pointer items-center gap-1.5 px-2 text-xs font-bold sm:px-2.5"
                  >
                    <PixelIcon name="pet" size={13} />
                    <span className="hidden sm:inline">桌宠</span>
                  </button>
                ) : (
                  <Link
                    href={COMPANION_PATH}
                    onNavigate={onOpenWebPet ? (event) => { event.preventDefault(); onOpenWebPet(false, isDark); } : undefined}
                    data-tour-anchor="pet"
                    aria-label="桌宠"
                    title="打开悬浮陪伴桌宠"
                    className="px-console-btn flex h-8 items-center gap-1.5 px-2 text-xs font-bold sm:px-2.5"
                  >
                    <PixelIcon name="pet" size={13} />
                    <span className="hidden sm:inline">桌宠</span>
                  </Link>
                )
              )}
            </div>
          </header>
        )}

        {/* 中央屏幕：主机边框模式套复古电视厚框；无框纯宇宙模式铺满全屏 100vw×100dvh */}
        <div
          className={
            labMode
              ? 'relative flex h-full min-w-0 flex-1 overflow-hidden'
              : isUniverseTheme
                ? 'relative flex h-full w-full flex-1 flex-col overflow-hidden'
                : 'px-console-bezel flex min-h-0 flex-1 flex-col p-2'
          }
        >
      <section
        ref={stageRef}
        className={
          labMode
            ? 'relative flex h-full min-w-0 flex-1 touch-none flex-col items-center justify-center overflow-hidden'
            : isUniverseTheme
              ? `relative flex h-full w-full flex-1 touch-none flex-col items-center justify-center overflow-hidden ${scanlinesOn ? 'px-console-scanlines' : ''}`
              : `px-console-screen relative flex h-full min-h-0 w-full flex-1 touch-none flex-col items-center justify-center overflow-hidden ${scanlinesOn ? 'px-console-scanlines' : ''} ${adoptionArrival ? 'motion-safe:animate-[lyAdoptionDiveView_740ms_ease-out_both]' : ''}`
        }
      >
        {/* 纯净用户端：电视屏幕四角像素取景准星 + 极简 RPG 状态角标（无框宇宙与个人信息页不显示） */}
        {!labMode && !isUniverseTheme && (
          <>
            <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 h-3.5 w-3.5 border-t-[3px] border-l-[3px] border-[var(--fg)]/35" aria-hidden="true" />
            <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 h-3.5 w-3.5 border-t-[3px] border-r-[3px] border-[var(--fg)]/35" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 h-3.5 w-3.5 border-b-[3px] border-l-[3px] border-[var(--fg)]/35" aria-hidden="true" />
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-10 h-3.5 w-3.5 border-r-[3px] border-b-[3px] border-[var(--fg)]/35" aria-hidden="true" />
            {stageMode === 'ready' && view !== 'profile' && (
              <div className="pointer-events-none absolute top-2.5 right-3 left-3 z-20 flex flex-col gap-1.5 sm:top-3.5 sm:right-4 sm:left-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <div className="px-hud-pill flex min-w-0 max-w-full items-center gap-1.5 px-2 py-1 text-[11px] font-bold sm:gap-2 sm:px-2.5">
                      <span className="inline-block h-2 w-2 shrink-0 bg-[#5be37d]" />
                      <span className="truncate">
                        {view === 'tile'
                          ? `STAGE #${selectedIdx + 1} · ${medCfg.name} · ${tileVisuals[selectedIdx]?.displayTitle ?? curState.title}`
                          : view === 'planet'
                            ? `PLANET · ${displayPlanetName} · ${planet.archetype.label}`
                            : `GALAXY · 我的星系`}
                      </span>
                      {publicDemo && !labMode && (
                        <span
                          data-testid="demo-planet-badge"
                          className="hidden shrink-0 border border-[#ebb043]/70 bg-[#2a2112] px-1.5 py-0.5 text-[10px] font-semibold text-[#ffdb92] sm:inline-block"
                        >
                          示范星球 · 仅作示例
                        </span>
                      )}
                    </div>
                    {demoCta.showRegisterCta && onCloudRegister && (
                      <button
                        type="button"
                        data-testid="demo-create-planet-cta"
                        onClick={onCloudRegister}
                        aria-label="开始注册，创建我的星球"
                        title="注册云端账号，开始创建你自己的真实星球"
                        className="px-console-btn-amber pointer-events-auto hidden h-7 shrink-0 cursor-pointer items-center gap-1 px-2.5 text-[11px] font-bold sm:inline-flex"
                      >
                        <PixelIcon name="sparkle" size={12} />
                        <span>开始注册 · 创建我的星球</span>
                      </button>
                    )}
                  </div>
                  <div
                    data-testid="hud-day-counter"
                    className="px-hud-pill font-pixel-en shrink-0 flex items-center gap-1.5 px-2 py-1 text-[11px] text-[#ebb043] sm:px-2.5"
                  >
                    <span>DAY {litDaysNow}/30</span>
                  </div>
                </div>
                {publicDemo && !labMode && (
                  <div className="flex flex-wrap items-center gap-1.5 sm:hidden">
                    <span
                      data-testid="demo-planet-badge-mobile"
                      className="px-hud-pill inline-flex shrink-0 items-center border border-[#ebb043]/70 bg-[#2a2112] px-2 py-0.5 text-[10px] font-semibold text-[#ffdb92]"
                    >
                      示范星球 · 仅作示例
                    </span>
                    {demoCta.showRegisterCta && onCloudRegister && (
                      <button
                        type="button"
                        data-testid="demo-create-planet-cta-mobile"
                        onClick={onCloudRegister}
                        aria-label="开始注册，创建我的星球"
                        className="px-console-btn-amber pointer-events-auto inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 px-2.5 text-[11px] font-bold"
                      >
                        <PixelIcon name="sparkle" size={12} />
                        <span>开始注册</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Lab 内部调试台专属悬浮顶栏 */}
        {labMode && (
        <header className={`pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2 ${isDesktopApp ? 'lingyu-drag-region pl-16' : ''}`}>
          <div className="lingyu-no-drag pointer-events-auto flex items-center gap-1.5">
            <div className="flex items-center gap-2 rounded-full border border-amber-400/60 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-800 shadow-sm backdrop-blur dark:text-amber-200">
              <span>🧪 灵屿 Lab · 内部调试台</span>
            </div>
            <Link
              href="/"
              className="rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              ← 返回用户端
            </Link>
          </div>

          <div className="lingyu-no-drag pointer-events-auto inline-flex rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 p-1 text-xs font-medium shadow-sm backdrop-blur">
            <button
              onClick={() => (view === 'tile' ? backToPlanet() : setView('planet'))}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'planet' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🪐 星球总览
            </button>
            <button
              onClick={() => openTile(selectedIdx)}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'tile' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🧊 地块 #{selectedIdx + 1}
            </button>
            <button
              onClick={() => setView('galaxy')}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'galaxy' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              {publicDemo ? '我的星系' : `我的星系（${realSnapshot?.archivedPlanets.length ?? 0}）`}
            </button>
          </div>

          <div className="lingyu-no-drag pointer-events-auto flex items-center gap-1.5">
            {!publicDemo && (dataMode === 'sandbox' || resolvedAll.filter((r) => r.lit).length >= 30) && !viewingArchive && (
              <button
                onClick={() => setSealOpen(true)}
                className="cursor-pointer rounded-full bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"
              >
                {dataMode === 'sandbox' ? '✨ 预览封存展柜' : '✨ 封存星球'}
              </button>
            )}
            {!publicDemo && latestFrozenRecapEntry && !viewingArchive && (
              <button
                onClick={() => setRecapOpen(true)}
                title="查看最近一次定格地块"
                className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-700 shadow-sm backdrop-blur transition hover:bg-amber-500/25 dark:text-amber-300"
              >
                <PixelIcon name="cassette" className="mr-1" />昨日定格
              </button>
            )}
            <button
              onClick={() => setShareOpen(true)}
              className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              📤 分享
            </button>
            <button
              onClick={() => setTimelineOpen(true)}
              className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              📅 时间轴
            </button>
            <button
              onClick={() => setSidebarOpen((o) => !o)}
              className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              {sidebarOpen ? '收起调试栏 ⇥' : '⇤ 调试栏'}
            </button>
          </div>
        </header>
        )}

        {/* 回看已封存历史星球的顶部提示条（窄屏横向平铺单行，不挤压成竖排圆球） */}
        {viewingArchive && view !== 'galaxy' && (
          <div className="px-hud-pill pointer-events-auto absolute top-13 right-3 left-3 z-20 flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] sm:top-14 sm:right-auto sm:left-1/2 sm:max-w-[520px] sm:-translate-x-1/2 sm:px-3">
            <span className="flex min-w-0 items-center gap-1.5 truncate font-medium">
              <PixelIcon name="telescope" size={12} />
              <span className="truncate">回看 #{viewingArchive.planetNumber}「{viewingArchive.planetName}」</span>
            </span>
            <button
              type="button"
              onClick={() => setViewingArchive(null)}
              className="px-console-btn-amber shrink-0 cursor-pointer whitespace-nowrap px-2 py-0.5 text-[11px] font-bold"
            >
              返回当前星
            </button>
          </div>
        )}

        {/* 舞台核心画布 / 个人星系视图 / 统一像素加载与失败重试态 */}
        {stageMode !== 'ready' ? (
          <PlanetLoadingStage
            isDark={isDark}
            label={
              accountSwitching
                ? '正在切换账号…'
                : publicDemo
                  ? '正在载入星球…'
                  : '正在同步你的星球…'
            }
            detail={
              accountSwitching
                ? '正在读取对应账号的星球与进度'
                : publicDemo
                  ? '正在载入演示星球'
                  : '正在读取你的星球与 30 天进度'
            }
            error={stageMode === 'error' ? (initialLoadError || '无法同步星球档案，请重试') : null}
            retrying={syncBusy}
            onRetry={() => void refreshRealPlanet(false)}
          />
        ) : view === 'profile' ? (
          <ProfileView
            isDark={isDark}
            isDesktopApp={isDesktopApp}
            publicDemo={publicDemo}
            cloud={cloud}
            cloudEmail={cloudEmail}
            cloudLogoutBusy={cloudLogoutBusy}
            onCloudLogout={onCloudLogout}
            onCloudLogin={onCloudLogin}
            onCloudRegister={onCloudRegister}
            currentAccount={accounts.find((a) => a.id === activeAccountId)}
            robotBound={effectiveRobotBound}
            bindingEvidence={dataMode === 'real' ? (realSnapshot?.bindingEvidence ?? null) : null}
            onReplayRobotBinding={() => {
              setBindingEntrySource('profile');
              setRobotBindingOpen(true);
            }}
            syncBusy={syncBusy}
            syncNotice={syncNotice}
            syncRecovery={syncRecovery}
            onSyncNow={() => void handlePrimarySyncAction()}
            onReauthDevice={isDesktopApp ? () => void handleReauthDesktopDevice() : undefined}
            usageInsights={dataMode === 'real' ? (realSnapshot?.usageInsights ?? null) : null}
            activeBiome={curState.medium}
            planetFrameless={planetFrameless}
            onTogglePlanetFrameless={togglePlanetFrameless}
            scanlinesOn={scanlinesOn}
            onToggleScanlines={toggleScanlines}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onReplayCoach={canReplayCoach && publicDemo && demoPlanetName ? replayCoach : undefined}
            onOpenAdoption={() => setAdoptionOpen(true)}
          />
        ) : view === 'galaxy' ? (
          <GalaxyView
            currentPlanet={{
              planetNumber: realSnapshot?.planetNumber ?? 1,
              awaitingAdoption: dataMode === 'real' && realSnapshot?.planetNameLocked === false,
              planetName: dataMode === 'real' ? (realSnapshot?.planetName ?? planet.name) : (demoPlanetName ?? planet.name),
              planetSeed: realSnapshot?.planetSeed ?? planetSeed,
              theme: generatePlanet(
                realSnapshot?.planetSeed ?? planetSeed,
                (realSnapshot?.themeOverride ?? themeOverride) === 'auto'
                  ? {}
                  : { themeOverride: (realSnapshot?.themeOverride ?? themeOverride) as PlanetTheme },
              ).theme,
              litDays: dataMode === 'real' ? (realSnapshot?.litDays ?? 0) : litDaysNow,
              totalTokens:
                dataMode === 'real'
                  ? (realSnapshot?.totalTokens ?? 0)
                  : resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0),
            }}
            archivedPlanets={realSnapshot?.archivedPlanets ?? []}
            viewingArchiveId={viewingArchive?.id ?? null}
            isSandboxMode={dataMode === 'sandbox'}
            allowDemoExhibition={labMode || publicDemo}
            onContinueCurrent={() => {
              setViewingArchive(null);
              setView('planet');
            }}
            onOpenSealCeremony={() => {
              setViewingArchive(null);
              setSealOpen(true);
            }}
            onInspectArchive={(arc) => {
              setViewingArchive(arc);
              setView('planet');
            }}
            onPreviewArchiveCase={(arc) => {
              setViewingArchive(arc);
              setSealOpen(true);
            }}
          />
        ) : view === 'planet' ? (
          <>
            <CosmicBackdrop dark={planetDark} paused={anyModalOpen} />
            <canvas
              ref={planetCanvasRef}
              width={PLANET_W}
              height={PLANET_H}
              style={{
                width: isUniverseTheme ? 'min(84vh, 82vw)' : 'min(78vh, 72vw)',
                height: isUniverseTheme ? 'min(84vh, 82vw)' : 'min(78vh, 72vw)',
                transform: `scale(${planetZoom})`,
                transition: 'transform 90ms ease-out',
              }}
              className="pixel-canvas relative z-10 cursor-grab active:cursor-grabbing"
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              onPointerLeave={() => { rotRef.current.hover = -1; setHoverInfo(null); }}
            />

            {/* 无框纯宇宙沉浸模式：底部极轻盈通透悬浮控制条（自适应白昼/星夜高对比度） */}
            {isUniverseTheme && (
              <div
                data-testid="planet-frameless-controls"
                className="absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2 sm:right-6 sm:bottom-5 sm:left-6"
              >
                <div
                  className={`flex items-center gap-2 border px-3 py-1.5 text-xs ${
                    planetDark
                      ? 'border-[#3a4b73]/70 bg-[#13192b]/82 text-[#d9e4f7]'
                      : 'border-[#3c3329]/35 bg-[#fbf7ee]/90 text-[#241f1a] shadow-[2px_2px_0_rgba(36,31,26,0.12)]'
                  }`}
                >
                  <span className={`font-pixel ${planetDark ? 'text-[#ffdb92]' : 'text-[#8c4b14]'}`}>
                    {displayPlanetName}
                  </span>
                  <span className="opacity-50">·</span>
                  <span className={`font-pixel-en text-[11px] ${planetDark ? 'text-[#9be8ff]' : 'text-[#2c5282]'}`}>
                    {litDaysNow}/30
                  </span>
                  {publicDemo && !labMode && (
                    <span
                      data-testid="demo-planet-badge"
                      className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                        planetDark
                          ? 'border-[#ebb043]/70 bg-[#2a2112] text-[#ffdb92]'
                          : 'border-[#8c4b14]/50 bg-[#f6e8c8] text-[#6d390b]'
                      }`}
                    >
                      示范星球 · 仅作示例
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {demoCta.showRegisterCta && onCloudRegister && (
                    <button
                      type="button"
                      data-testid="demo-bind-cta-btn"
                      onClick={onCloudRegister}
                      className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-2.5 py-1.5 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16] transition hover:brightness-105"
                    >
                      开始注册 · 创建我的星球
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setView('galaxy')}
                    className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold transition ${
                      planetDark
                        ? 'border-[#3a4b73]/80 bg-[#13192b]/85 text-[#dbe6fa] hover:border-[#ffdb92] hover:text-[#ffdb92]'
                        : 'border-[#3c3329]/40 bg-[#fbf7ee]/90 text-[#241f1a] hover:border-[#241f1a] hover:bg-white'
                    }`}
                  >
                    <PixelIcon name="badge" size={12} />
                    <span>我的星系</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDashboardOpen(true)}
                    className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold transition ${
                      planetDark
                        ? 'border-[#3a4b73]/80 bg-[#13192b]/85 text-[#dbe6fa] hover:border-[#ffdb92] hover:text-[#ffdb92]'
                        : 'border-[#3c3329]/40 bg-[#fbf7ee]/90 text-[#241f1a] hover:border-[#241f1a] hover:bg-white'
                    }`}
                  >
                    <PixelIcon name="chart" size={12} />
                    <span>用量看板</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineOpen(true)}
                    className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold transition ${
                      planetDark
                        ? 'border-[#3a4b73]/80 bg-[#13192b]/85 text-[#dbe6fa] hover:border-[#ffdb92] hover:text-[#ffdb92]'
                        : 'border-[#3c3329]/40 bg-[#fbf7ee]/90 text-[#241f1a] hover:border-[#241f1a] hover:bg-white'
                    }`}
                  >
                    <PixelIcon name="calendar" size={12} />
                    <span>时间轴</span>
                  </button>
                  {!publicDemo && latestFrozenRecapEntry && !viewingArchive && (
                    <button
                      type="button"
                      onClick={() => setRecapOpen(true)}
                      className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold transition ${
                        planetDark
                          ? 'border-[#3a4b73]/80 bg-[#13192b]/85 text-[#dbe6fa] hover:border-[#ffdb92] hover:text-[#ffdb92]'
                          : 'border-[#3c3329]/40 bg-[#fbf7ee]/90 text-[#241f1a] hover:border-[#241f1a] hover:bg-white'
                      }`}
                    >
                      <PixelIcon name="sparkle" size={12} />
                      <span>昨日回顾</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="planet-theme-toggle"
                    onClick={() => setPlanetDark((d) => !d)}
                    className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-xs font-bold transition ${
                      planetDark
                        ? 'border-[#3a4b73]/80 bg-[#13192b]/85 text-[#dbe6fa] hover:border-[#ffdb92] hover:text-[#ffdb92]'
                        : 'border-[#3c3329]/40 bg-[#fbf7ee]/90 text-[#241f1a] hover:border-[#241f1a] hover:bg-white'
                    }`}
                  >
                    <PixelIcon name={planetDark ? 'sun' : 'moon'} size={12} />
                    <span>{planetDark ? '白昼' : '星夜'}</span>
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div
            className="relative flex items-center justify-center"
            style={{
              width: 'min(84vh, 76vw)',
              aspectRatio: `${DIORAMA_W} / ${DIORAMA_H}`,
              transform: `scale(${(tileZoom * stagePan.scaleMul).toFixed(3)}) translate(${stagePan.x}%, ${stagePan.y}%)`,
              opacity: stagePan.opacity,
              willChange: phase === 'hopping' ? 'transform, opacity' : undefined,
              transition: stagePan.animate
                ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
                : phase === 'hopping'
                  ? 'none'
                  : 'transform 90ms ease-out',
            }}
          >
            {/* 全场唯一等距蓝图底网格：10×10 均匀格距 + 实时介质厚度对齐，直铺到 4 块黑白附属生态箱脚底下 */}
            <StageWideIsoGrid isDark={isDark} visible={showGrid} paused={anyModalOpen || phase === 'hopping' || phase === 'wiping'} blockThick={getBlockThick(curState.medium)} medium={curState.medium} />

            {/* 4 块外缘「对半封角」真实邻地黑白光影复制品：带缓存与错峰异步烘焙，60fps 零卡顿 */}
            {neighborTiles.map((nb, idx) => {
              const nbOpacity = Math.min(0.92, Math.max(0.68, 0.74 + (TILE_DEFAULT_ZOOM - tileZoom) * 0.3));
              return (
                <PixelCornerNeighborBlock
                  key={nb.index}
                  tileState={nb.tileState}
                  label={nb.label}
                  shiftX={nb.shiftX}
                  shiftY={nb.shiftY}
                  zIndex={nb.zIndex}
                  isDark={isDark}
                  opacity={nbOpacity}
                  staggerIdx={idx}
                  onClick={() => hopToNeighbor(nb)}
                />
              );
            })}
            <canvas
              ref={tileCanvasRef}
              width={DIORAMA_W}
              height={DIORAMA_H}
              className="pixel-canvas relative z-10 h-full w-full cursor-pointer"
              onClick={handleTileClick}
            />
            {coachGrowthReplayStage !== null && (
              <div
                key={`coach-aura-${coachGrowthReplayStage}`}
                data-testid="coach-growth-aura"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
              >
                <span className="h-[58%] w-[58%] rounded-full border-2 border-[#ffdf8a]/75 shadow-[0_0_24px_rgba(255,223,138,0.45),inset_0_0_18px_rgba(126,243,255,0.3)] motion-safe:animate-[lyAdoptionGlimmer_620ms_ease-out_both]" />
              </div>
            )}
          </div>
        )}

        {/* 星穹铁道风格：14 条像素泳道错落右→左刷屏转场 */}
        <PixelLaneTransition runId={laneWipe.runId} medium={laneWipe.medium} />

        {/* 地皮视图右侧隐藏式 30 块地皮悬停快捷抽屉（日间暖米白 SNES × 夜间深靛蓝街机壳） */}
        {view === 'tile' && (
          <div
            className="pointer-events-auto absolute top-1/2 right-0 z-30 flex items-center transition-transform duration-200 ease-out"
            style={{
              transform: tileDrawerOpen
                ? 'translate3d(0, -50%, 0)'
                : 'translate3d(calc(100% - 34px), -50%, 0)',
            }}
            onMouseEnter={() => {
              if (drawerCloseTimerRef.current !== null) {
                window.clearTimeout(drawerCloseTimerRef.current);
                drawerCloseTimerRef.current = null;
              }
              setTileDrawerOpen(true);
            }}
            onMouseLeave={() => {
              if (drawerCloseTimerRef.current !== null) {
                window.clearTimeout(drawerCloseTimerRef.current);
              }
              drawerCloseTimerRef.current = window.setTimeout(() => {
                setTileDrawerOpen(false);
                setDrawerHoverIdx(null);
                drawerCloseTimerRef.current = null;
              }, 160);
            }}
          >
            {/* 贴边竖向复古像素拉手 */}
            <button
              type="button"
              data-testid="tile-drawer-handle"
              aria-expanded={tileDrawerOpen}
              aria-label={tileDrawerOpen ? '收起 30 块地块快捷抽屉' : '展开 30 块地块快捷抽屉'}
              onClick={(e) => {
                e.stopPropagation();
                if (drawerCloseTimerRef.current !== null) {
                  window.clearTimeout(drawerCloseTimerRef.current);
                  drawerCloseTimerRef.current = null;
                }
                setTileDrawerOpen((v) => !v);
              }}
              className={`flex w-[34px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 border-2 border-r-0 py-3 transition-colors ${
                isDark
                  ? 'border-[#080b12] bg-[#182236] text-[#f3ecda] shadow-[-3px_3px_0_rgba(0,0,0,0.55),inset_1px_1px_0_#314468] hover:bg-[#22304c]'
                  : 'border-[#2c2520] bg-[#f4efe1] text-[#2c2520] shadow-[-3px_3px_0_rgba(44,37,32,0.4),inset_1px_1px_0_#fffdf5] hover:bg-[#faf6ea]'
              }`}
            >
              <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true" className="shrink-0">
                <rect x="0" y="0" width="3" height="3" fill="currentColor" />
                <rect x="4" y="0" width="3" height="3" fill="currentColor" />
                <rect x="8" y="0" width="3" height="3" fill="currentColor" />
                <rect x="0" y="4" width="3" height="3" fill="currentColor" />
                <rect x="4" y="4" width="3" height="3" fill="#ebb043" />
                <rect x="8" y="4" width="3" height="3" fill="currentColor" />
                <rect x="0" y="8" width="3" height="3" fill="currentColor" />
                <rect x="4" y="8" width="3" height="3" fill="currentColor" />
                <rect x="8" y="8" width="3" height="3" fill="currentColor" />
              </svg>
              <span className="font-pixel-en text-[10px] leading-none font-bold">
                #{selectedIdx + 1}
              </span>
              <span className="font-pixel-en text-[8px] leading-none opacity-65">/30</span>
              <span className="text-[10px] leading-none opacity-80" aria-hidden="true">
                {tileDrawerOpen ? '▸' : '◂'}
              </span>
            </button>

            {/* 5×6 像素方阵抽屉主体 */}
            <div
              data-testid="tile-drawer-panel"
              role="region"
              aria-label="30 块地块快捷跳转"
              onClick={(e) => e.stopPropagation()}
              className={`w-[254px] max-w-[calc(100vw-46px)] border-2 border-r-0 p-2.5 sm:w-[272px] ${
                isDark
                  ? 'border-[#080b12] bg-[#141d30] text-[#f3ecda] shadow-[-4px_4px_0_rgba(0,0,0,0.6),inset_2px_2px_0_#263554]'
                  : 'border-[#2c2520] bg-[#faf6ea] text-[#2c2520] shadow-[-4px_4px_0_rgba(44,37,32,0.45),inset_2px_2px_0_#fffdf5]'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-pixel text-xs font-bold tracking-wide">30 块地块</span>
                  <span className="font-pixel-en border border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[9px] font-bold text-[#1e1610]">
                    {litDaysNow}/30
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="收起地块抽屉"
                  onClick={() => {
                    setTileDrawerOpen(false);
                    setDrawerHoverIdx(null);
                  }}
                  className={`flex h-5 w-5 cursor-pointer items-center justify-center border text-xs leading-none ${
                    isDark
                      ? 'border-[#33476c] bg-[#1e2b45] text-[#cbd5e1] hover:bg-[#2a3b5e]'
                      : 'border-[#2c2520] bg-[#ece4cf] text-[#2c2520] hover:bg-[#e2d7bc]'
                  }`}
                >
                  ×
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {resolvedAll.map(({ meta, st, lit }, i) => {
                  const isCurrent = i === selectedIdx;
                  const isToday =
                    !viewingArchive && dataMode === 'real' && realSnapshot?.todayTileIndex === i;
                  const med = MEDIUM_REGISTRY[st.medium];
                  const tileTitle = lit ? (tileVisuals[i]?.displayTitle ?? st.title) : '未点亮';
                  return (
                    <button
                      key={meta.index}
                      type="button"
                      data-testid={`tile-drawer-cell-${i + 1}`}
                      onMouseEnter={() => setDrawerHoverIdx(i)}
                      onFocus={() => setDrawerHoverIdx(i)}
                      onClick={() => jumpToTileFromDrawer(i)}
                      title={`#${i + 1} · ${med.name} · ${tileTitle}`}
                      style={lit ? { backgroundColor: med.chip } : undefined}
                      className={`relative flex h-8 cursor-pointer items-center justify-center border-2 transition-transform active:translate-y-px ${
                        lit
                          ? isDark
                            ? 'border-[#080b12] shadow-[inset_0_2px_0_rgba(255,255,255,0.28)] hover:brightness-110'
                            : 'border-[#2c2520] shadow-[inset_0_2px_0_rgba(255,255,255,0.34)] hover:brightness-105'
                          : isDark
                            ? 'border-dashed border-[#344769] bg-[#0e1524]/85 text-[#7a8eb2] hover:border-[#627dad]'
                            : 'border-dashed border-[#9b8e78] bg-[#ece4cf]/75 text-[#7a6d5a] hover:border-[#2c2520]'
                      } ${
                        isCurrent
                          ? isDark
                            ? 'ring-2 ring-[#ebb043] ring-offset-1 ring-offset-[#141d30]'
                            : 'ring-2 ring-[#d97706] ring-offset-1 ring-offset-[#faf6ea]'
                          : ''
                      }`}
                    >
                      {!lit && (
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: med.chip }}
                          className="absolute bottom-0.5 left-0.5 h-1.5 w-1.5 opacity-60"
                        />
                      )}
                      <span
                        className={`font-pixel-en text-[10px] leading-none font-bold ${
                          lit
                            ? 'rounded-[1px] bg-[#080b12]/65 px-1 py-0.5 text-[#fffdf5]'
                            : ''
                        }`}
                      >
                        {i + 1}
                      </span>
                      {isToday && (
                        <span
                          aria-label="今日地块"
                          className="absolute -top-1 -right-1 border border-[#080b12] bg-[#ebb043] px-0.5 text-[8px] leading-tight font-bold text-[#1e1610]"
                        >
                          今
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 底部悬停地皮信息条 */}
              {(() => {
                const previewIdx = drawerHoverIdx ?? selectedIdx;
                const previewEntry = resolvedAll[previewIdx] ?? curEntry;
                const previewMed = MEDIUM_REGISTRY[previewEntry.st.medium];
                const previewName = previewEntry.lit
                  ? (tileVisuals[previewIdx]?.displayTitle ?? previewEntry.st.title)
                  : '未点亮';
                return (
                  <div
                    className={`mt-2 flex items-center justify-between gap-2 border-2 px-2 py-1 text-[11px] ${
                      isDark
                        ? 'border-[#080b12] bg-[#0d1422] text-[#e2e8f0]'
                        : 'border-[#2c2520] bg-[#ece4cf] text-[#2c2520]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: previewMed.chip }}
                        className="h-2.5 w-2.5 shrink-0 border border-[#080b12]"
                      />
                      <span className="truncate font-medium">
                        #{previewIdx + 1} {previewMed.name} · {previewName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] opacity-65">
                      {previewIdx === selectedIdx ? '当前' : '直达'}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* 火箭跃迁高空气流穿梭微演出：在板块切换瞬间掠过轻盈像素气流线 + 航线胶囊，彻底消除生硬停顿 */}
        {view === 'tile' && warpLabel && (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            <style>{`@keyframes lySkyStreak{0%{transform:translateY(-15vh);opacity:0}25%{opacity:.75}100%{transform:translateY(110vh);opacity:0}}`}</style>
            {[14, 27, 41, 56, 70, 84].map((leftPct, i) => (
              <div
                key={leftPct}
                style={{
                  left: `${leftPct}%`,
                  animation: `lySkyStreak ${340 + (i % 3) * 60}ms linear ${i * 45}ms infinite`,
                }}
                className="absolute top-0 h-28 w-[2px] bg-gradient-to-b from-transparent via-sky-400/60 to-transparent"
              />
            ))}
            <div className="px-hud-pill absolute top-16 left-1/2 flex -translate-x-1/2 items-center gap-1.5 px-3 py-1 text-xs font-bold">
              <PixelIcon name="rocket" size={12} />
              <span>轨道跃迁 · {warpLabel}</span>
            </div>
          </div>
        )}

        {/* 戴森球式轨道锁定准星（正向转正阶段短暂亮起） */}
        {view === 'planet' && phase === 'aligning' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <div className="h-24 w-24 rounded-full border border-sky-300/80 shadow-[0_0_24px_rgba(125,211,252,0.45)] transition-all duration-200" />
          </div>
        )}

        {/* 戴森球式球面经纬度坐标标尺（拖拽旋转星球时柔和浮现，松手淡出） */}
        {view === 'planet' && (
          <div
            className={`pointer-events-none absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1 font-mono text-[11px] tabular-nums tracking-wider text-[var(--fg)] shadow-sm backdrop-blur transition-opacity duration-300 ${
              orbitHud.active || phase === 'aligning' ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {orbitHud.lat} · {orbitHud.lon}
          </div>
        )}

        {/* 星球悬停地皮浮签 */}
        {view === 'planet' && hoverInfo && (
          <div
            style={{ left: hoverInfo.x, top: hoverInfo.y }}
            className={
              labMode
                ? 'pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-white shadow backdrop-blur dark:bg-zinc-100/90 dark:text-zinc-900'
                : 'px-hud-pill pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap px-2.5 py-1 text-xs font-bold'
            }
          >
            <span className="inline-flex items-center gap-1">
              <span>地块 #{hoverInfo.idx + 1} ·</span>
              <PixelIcon name={MEDIUM_PIXEL_ICON[resolvedAll[hoverInfo.idx]!.st.medium]} size={12} />
              <span>
                {resolvedAll[hoverInfo.idx]!.lit
                  ? `${tileVisuals[hoverInfo.idx]?.displayTitle ?? resolvedAll[hoverInfo.idx]!.st.title} · ${fmtTokens(resolvedAll[hoverInfo.idx]!.st.tokens)}`
                  : '未点亮 · 0 Token（点击查看）'}
              </span>
            </span>
          </div>
        )}

        {/* 底部轻浮标题与缩放胶囊：仅 Lab 调试台保留在屏幕内；用户端已统一迁入下方实体控制面板 */}
        {labMode && view !== 'galaxy' && (
          <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex items-end justify-between gap-3">
          {sidebarOpen && (
          <div className="pointer-events-auto rounded-2xl border border-[var(--line)]/60 bg-[var(--card)]/85 px-3.5 py-2 shadow-sm backdrop-blur">
            {view === 'planet' ? (
              <>
                <div className="text-sm font-semibold">
                  {displayPlanetName} · {PLANET_THEME_LABELS[planet.theme]} · {PLANET_SHAPE_LABELS[planet.shape]}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  拖拽旋转 · 滚轮放大至极值俯冲入地块 · 点击任意板块直达生态箱
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold">
                  地块 #{selectedIdx + 1} · {tileVisuals[selectedIdx]?.displayTitle ?? curState.title} · {medCfg.icon} {medCfg.name}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  点击小机器人或物件互动 · 点击周边纯白空白邻地可让小机器人飞跃切换（3×3 九宫格邻域），缩至 55% 以下返回星球总览
                </div>
              </>
            )}
          </div>
          )}

          <div className="pointer-events-auto ml-auto flex items-end gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--card)]/90 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur">
            <button
              onClick={() => {
                if (view === 'tile' && tileZoom <= TILE_MIN_ZOOM + 0.01) {
                  backToPlanet();
                  return;
                }
                setCurZoom((z) => Math.max(view === 'planet' ? 0.65 : TILE_MIN_ZOOM, Number((z - 0.18).toFixed(2))));
              }}
              className="cursor-pointer px-1.5 font-semibold"
              title={view === 'tile' && tileZoom <= TILE_MIN_ZOOM + 0.01 ? '继续缩小返回星球总览' : '缩小'}
            >
              −
            </button>
            <button
              onClick={() => setCurZoom(view === 'tile' ? TILE_DEFAULT_ZOOM : 1)}
              className="cursor-pointer px-1 tabular-nums text-[var(--mute)]"
              title={view === 'tile' ? '重置为主视角 118%' : '重置为 100%'}
            >
              {Math.round(curZoom * 100)}%
            </button>
            <button
              onClick={() => {
                if (view === 'planet' && planetZoom >= PLANET_MAX_ZOOM - 0.01) {
                  openTile(selectedIdx);
                  return;
                }
                setCurZoom((z) => Math.min(view === 'planet' ? PLANET_MAX_ZOOM : 2.3, Number((z + 0.18).toFixed(2))));
              }}
              className="cursor-pointer px-1.5 font-semibold"
              title={view === 'planet' && planetZoom >= PLANET_MAX_ZOOM - 0.01 ? '继续放大进入地块生态箱' : '放大'}
            >
              +
            </button>
          </div>
          </div>
          </div>
        )}
      </section>
        </div>

        {/* 纯净用户端：底部复古游戏机实体控制面板（个人信息页与无框纯宇宙模式不显示厚底栏） */}
        {!labMode && view !== 'profile' && !isUniverseTheme && (
          <footer className="relative z-20 grid grid-cols-1 items-stretch gap-2 px-1 sm:grid-cols-[1.55fr_auto_auto] sm:gap-3">
            {/* 左区：LCD 点阵信息副屏 */}
            <div className="px-lcd-panel flex min-w-0 flex-col justify-between gap-1.5 px-3 py-2">
              {stageMode !== 'ready' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`font-pixel-en shrink-0 border-2 border-[#080b12] px-1.5 py-0.5 text-[10px] font-bold ${
                          stageMode === 'error'
                            ? 'bg-[#e05d5d] text-[#fff8f0]'
                            : 'bg-[#ebb043] text-[#1e1610]'
                        }`}
                      >
                        {stageMode === 'error' ? 'ERR' : 'SYNC'}
                      </span>
                      <span className="truncate text-xs font-bold">
                        {stageMode === 'error'
                          ? (initialLoadError || '星球同步失败，请点击重试')
                          : accountSwitching
                            ? '正在切换星主档案…'
                            : '正在同步你的星球…'}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-10 gap-1" aria-hidden="true">
                    {Array.from({ length: 10 }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 border-2 border-[#080b12] ${
                          stageMode === 'error' ? 'bg-[#3d232b]' : 'bg-[#1f2b42]'
                        }`}
                      />
                    ))}
                  </div>
                </>
              ) : publicDemo ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        data-testid="demo-lcd-tier"
                        className="font-pixel-en shrink-0 border-2 border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]"
                      >
                        {currentDemoStep ? `S${surgeStage}` : curEntry.st.tier.code}
                      </span>
                      <span data-testid="demo-lcd-title" className="truncate text-xs font-bold">
                        {currentDemoStep
                          ? `${currentDemoStep.name} · ${tileVisuals[selectedIdx]?.displayTitle ?? curState.title}`
                          : `${displayPlanetName} · ${curEntry.lit ? (tileVisuals[selectedIdx]?.displayTitle ?? curState.title) : '未点亮地块'}`}
                      </span>
                    </div>
                    <span data-testid="demo-lcd-tokens" className="font-pixel-en shrink-0 text-[11px] text-[#ffcb70]">
                      {curEntry.lit ? fmtTokens(curEntry.st.tokens) : '0'} TOK
                    </span>
                  </div>
                  {view === 'planet' ? (
                    <div
                      className="grid grid-cols-15 gap-1"
                      style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
                      role="list"
                      aria-label="30 块地块进度"
                    >
                      {resolvedAll.map(({ meta, st, lit }, i) => (
                        <button
                          key={meta.index}
                          type="button"
                          data-testid={`planet-grid-tile-${i + 1}`}
                          data-lit={lit ? 'true' : 'false'}
                          data-tokens={lit ? st.tokens : 0}
                          data-tier={st.tier.code}
                          onClick={() => openTile(i)}
                          style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                          title={`#${i + 1} · ${MEDIUM_REGISTRY[st.medium].name} · ${lit ? `${tileVisuals[i]?.displayTitle ?? st.title} · ${st.tier.code} · ${fmtTokens(st.tokens)} Token` : '未点亮 · 0 Token'}`}
                          className={`h-2.5 cursor-pointer border border-[#080b12] ${
                            lit ? '' : 'bg-[#1c273d]'
                          } ${i === selectedIdx ? 'outline-2 outline-white' : ''}`}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-10 gap-1" aria-label="地块成长能量条">
                      {Array.from({ length: 10 }, (_, idx) => {
                        const on = idx < energyLitSegments;
                        const amber = idx >= 6;
                        return (
                          <span
                            key={idx}
                            className={`h-2.5 border-2 border-[#080b12] ${
                              on
                                ? amber
                                  ? 'bg-[#ebb043] shadow-[inset_0_2px_0_#ffe094]'
                                  : 'bg-[#5be37d] shadow-[inset_0_2px_0_#a9f5bc]'
                                : 'bg-[#1f2b42]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              ) : view === 'planet' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-pixel-en shrink-0 border-2 border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]">
                        {litDaysNow}/30
                      </span>
                      <span className="truncate text-xs font-bold">
                        {displayPlanetName} · {PLANET_SHAPE_LABELS[planet.shape]}
                      </span>
                    </div>
                    {!publicDemo && !labMode && syncRecovery ? (
                      <button
                        type="button"
                        data-testid="studio-sync-status-btn"
                        onClick={() => setSettingsDrawerOpen(true)}
                        className={`shrink-0 cursor-pointer border px-1.5 py-0.5 text-[10px] font-bold leading-none transition hover:brightness-110 ${
                          syncRecovery.severity === 'error'
                            ? 'border-[#e05d5d] bg-[#3a1620] text-[#ffb8c2]'
                            : syncRecovery.severity === 'warn'
                              ? 'border-[#ebb043] bg-[#332510] text-[#ffdb92]'
                              : 'border-[#7ef3ff]/70 bg-[#122638] text-[#8ef0ff]'
                        }`}
                      >
                        {syncRecovery.kind === 'auth_revoked' || syncRecovery.kind === 'auth_expired'
                          ? '授权失效 · 去处理'
                          : syncRecovery.kind === 'network_queued'
                            ? '待补传 · 重试'
                            : syncRecovery.kind === 'no_tools' || syncRecovery.kind === 'tools_no_logs'
                              ? '尚无记录 · 检测'
                              : syncRecovery.kind === 'watcher_degraded'
                                ? '定时检查中'
                                : '同步异常 · 查看'}
                      </button>
                    ) : !publicDemo && !labMode && !effectiveRobotBound && bindingDeferred ? (
                      <button
                        type="button"
                        data-testid="studio-deferred-binding-btn"
                        onClick={() => {
                          setBindingEntrySource('status_bar');
                          setRobotBindingOpen(true);
                        }}
                        className="shrink-0 cursor-pointer border border-[#ebb043] bg-[#332510] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#ffdb92] transition hover:brightness-110"
                      >
                        待绑定采集 · 去设置
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] text-[var(--console-lcd-mute)]">点像素格看地块</span>
                    )}
                  </div>
                  <div
                    className="grid grid-cols-15 gap-1"
                    style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
                    role="list"
                    aria-label="30 块地块收集阵列"
                  >
                    {resolvedAll.map(({ meta, st, lit, logicalDate }, i) => (
                      <button
                        key={meta.index}
                        type="button"
                        onClick={() => openTile(i)}
                        style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                        title={`#${i + 1} · ${MEDIUM_REGISTRY[st.medium].name}${logicalDate ? ` · ${logicalDate}` : ''} · ${lit ? (tileVisuals[i]?.displayTitle ?? st.title) : '未点亮'}`}
                        className={`h-2.5 cursor-pointer border border-[#080b12] transition hover:brightness-110 ${
                          lit ? '' : 'bg-[#1c273d]'
                        } ${i === selectedIdx ? 'outline-2 outline-white' : ''}`}
                      />
                    ))}
                  </div>
                </>
              ) : view === 'galaxy' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-pixel-en shrink-0 border-2 border-[#080b12] bg-[#5be37d] px-1.5 py-0.5 text-[10px] font-bold text-[#0e1a12]">
                        {realSnapshot?.archivedPlanets.filter((p) => !p.isMemoryPlanet).length ?? 0} 封存
                      </span>
                      <span className="truncate text-xs font-bold">
                        当前培育：{displayPlanetName}（{litDaysNow}/30）
                      </span>
                    </div>
                    <span className="font-pixel-en shrink-0 text-[11px] text-[#ffcb70]">
                      {fmtTokens(realSnapshot?.totalTokens ?? 0)} TOK
                    </span>
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: 10 }, (_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 border-2 border-[#080b12] ${
                          idx < Math.round((litDaysNow / 30) * 10)
                            ? 'bg-[#5be37d] shadow-[inset_0_2px_0_#a9f5bc]'
                            : 'bg-[#1f2b42]'
                        }`}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-pixel-en shrink-0 border-2 border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]">
                        {curEntry.st.tier.code}
                      </span>
                      <span className="truncate text-xs font-bold">
                        {tileVisuals[selectedIdx]?.displayTitle ?? curState.title} · {fmtTokens(curEntry.lit ? curEntry.st.tokens : 0)} Token
                      </span>
                    </div>
                    <span className="font-pixel-en shrink-0 text-[11px] text-[var(--console-lcd-mute)]">
                      {!publicDemo && !labMode && syncRecovery ? (
                        <button
                          type="button"
                          data-testid="studio-tile-sync-status-btn"
                          onClick={() => setSettingsDrawerOpen(true)}
                          className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            syncRecovery.severity === 'error'
                              ? 'border-[#e05d5d] bg-[#3a1620] text-[#ffb8c2]'
                              : syncRecovery.severity === 'warn'
                                ? 'border-[#ebb043] bg-[#332510] text-[#ffdb92]'
                                : 'border-[#7ef3ff]/70 bg-[#122638] text-[#8ef0ff]'
                          }`}
                        >
                          {syncRecovery.kind === 'auth_revoked' || syncRecovery.kind === 'auth_expired'
                            ? '授权失效 · 去处理'
                            : syncRecovery.kind === 'network_queued'
                              ? '待补传 · 重试'
                              : '同步异常 · 查看'}
                        </button>
                      ) : !publicDemo && !labMode && !effectiveRobotBound && bindingDeferred ? (
                        <button
                          type="button"
                          onClick={() => {
                            setBindingEntrySource('status_bar');
                            setRobotBindingOpen(true);
                          }}
                          className="cursor-pointer border border-[#ebb043] bg-[#332510] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#ffdb92]"
                        >
                          待绑定采集
                        </button>
                      ) : syncNotice ? (
                        <span className={syncNotice.isError ? 'text-rose-400' : 'text-[#5be37d]'}>{syncNotice.text}</span>
                      ) : (
                        <>04:00 定格 <FreezeCountdownText nextFreezeIso={realSnapshot?.nextFreezeIso} /></>
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-10 gap-1" aria-label="地块成长能量条">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const on = idx < energyLitSegments;
                      const amber = idx >= 6;
                      return (
                        <span
                          key={idx}
                          className={`h-2.5 border-2 border-[#080b12] ${
                            on
                              ? amber
                                ? 'bg-[#ebb043] shadow-[inset_0_2px_0_#ffe094]'
                                : 'bg-[#5be37d] shadow-[inset_0_2px_0_#a9f5bc]'
                              : 'bg-[#1f2b42]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* 中区：实体功能按键组（无钓鱼按钮，钓鱼归小机器人滨海随机习性） */}
            <div className="px-deck-well relative flex flex-wrap items-center justify-center gap-2 px-2.5 py-1.5">
              {publicDemo ? (
                <>
                  <button
                    type="button"
                    data-testid="demo-surge-btn"
                    disabled={surgeRunning}
                    onClick={runTokenSurgeDemo}
                    title={
                      litDaysNow >= 30
                        ? '在当前地块演示 S1→S4 成长阶梯（不改变示范星 30/30 满星态）'
                        : '模拟当前地块从破土到奇境的成长过程'
                    }
                    className="px-console-btn-amber flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                  >
                    <PixelIcon name="sprout" size={13} />
                    <span>
                      {surgeRunning
                        ? '生长中…'
                        : surgeStage > 0
                          ? '再演单块成长'
                          : litDaysNow >= 30
                            ? '演示单块成长'
                            : '模拟成长'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdoptionOpen(true)}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="sparkle" size={13} />
                    <span>选我的星球</span>
                  </button>
                  {view === 'planet' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setView('galaxy')}
                        className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <PixelIcon name="badge" size={13} />
                        <span>我的星系</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDashboardOpen(true)}
                        data-tour-anchor="usage"
                        className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <PixelIcon name="chart" size={13} />
                        <span>用量看板</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanetDark((d) => !d)}
                        className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <PixelIcon name={planetDark ? 'sun' : 'moon'} size={13} />
                        <span>{planetDark ? '白昼' : '星夜'}</span>
                      </button>
                      {crtToggle}
                      <button
                        type="button"
                        data-testid="planet-frameless-toggle"
                        onClick={togglePlanetFrameless}
                        className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <PixelIcon name="sparkle" size={13} />
                        <span>无框宇宙</span>
                      </button>
                    </>
                  )}
                  {view === 'tile' && (
                    <button type="button" data-tour-anchor="usage" onClick={() => setDashboardOpen(true)}
                      className="px-console-btn flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold">
                      <PixelIcon name="chart" size={13} />
                      <span>用量看板</span>
                    </button>
                  )}
                  {demoPlanetName && (
                    <button
                      type="button"
                      onClick={resetPublicDemoAdoption}
                      className="px-console-btn flex cursor-pointer items-center gap-1 px-2.5 py-1.5 text-xs font-bold"
                    >
                      <span>恢复默认</span>
                    </button>
                  )}
                </>
              ) : view === 'tile' ? (
                <>
                  {curEntry.lit && !viewingArchive && (
                    <div className="relative">
                      {notePopoverOpen && (
                        <div className="px-deck-panel absolute bottom-11 left-1/2 z-40 flex w-72 max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2 p-3 text-[#f3ecda] sm:right-0 sm:left-auto sm:translate-x-0">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>今日一句话</span>
                            {noteSavedTip && <span className="text-[11px] text-[#5be37d]">已保存</span>}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              maxLength={120}
                              autoFocus
                              value={noteDraft}
                              onChange={(e) => {
                                setNoteDraft(e.target.value);
                                setNoteSavedTip(false);
                              }}
                              onKeyDown={async (e) => {
                                if (e.key === 'Escape') {
                                  setNotePopoverOpen(false);
                                  return;
                                }
                                if (e.key === 'Enter' && !noteSaving) {
                                  setNoteSaving(true);
                                  try {
                                    await handleSaveTileNote(
                                      { logicalDate: curEntry.logicalDate, tileIndex: curEntry.meta.index },
                                      noteDraft,
                                    );
                                    setNoteSavedTip(true);
                                    setNotePopoverOpen(false);
                                  } catch (err) {
                                    setSyncNotice({
                                      text: err instanceof Error ? err.message : '保存失败',
                                      isError: true,
                                    });
                                  } finally {
                                    setNoteSaving(false);
                                  }
                                }
                              }}
                              placeholder="记录今天干了什么…"
                              className="min-w-0 flex-1 border-2 border-[#080b12] bg-[#0e1420] px-2 py-1 text-xs text-[#f3ecda] outline-none focus:border-[#ebb043]"
                            />
                            <button
                              type="button"
                              disabled={noteSaving}
                              onClick={async () => {
                                setNoteSaving(true);
                                try {
                                  await handleSaveTileNote(
                                    { logicalDate: curEntry.logicalDate, tileIndex: curEntry.meta.index },
                                    noteDraft,
                                  );
                                  setNoteSavedTip(true);
                                  setNotePopoverOpen(false);
                                } catch (err) {
                                  setSyncNotice({
                                    text: err instanceof Error ? err.message : '保存失败',
                                    isError: true,
                                  });
                                } finally {
                                  setNoteSaving(false);
                                }
                              }}
                              className="px-btn-stamp shrink-0 cursor-pointer px-2.5 py-1 text-xs font-bold disabled:opacity-50"
                            >
                              {noteSaving ? '…' : '记下'}
                            </button>
                          </div>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotePopoverOpen((v) => !v)}
                        data-tour-anchor="note"
                        className={`${curEntry.dailyNote ? 'px-console-btn-amber' : 'px-console-btn'} flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold`}
                      >
                        <PixelIcon name="note" size={13} />
                        <span>{curEntry.dailyNote ? '已记一句' : '记一句'}</span>
                      </button>
                    </div>
                  )}
                  {firstLaunchStep === 'note' && !curEntry.lit && !viewingArchive && (
                    <button type="button" data-tour-anchor="note" disabled className="px-console-btn px-3 py-1.5 text-xs opacity-60">
                      记一句
                    </button>
                  )}
                  {!viewingArchive && (
                    <button
                      type="button"
                      data-testid="tile-sync-btn"
                      data-tour-anchor="sync"
                      disabled={syncBusy}
                      title={
                        cloud && !isDesktopApp
                          ? '网页端仅刷新云端数据；连接真实本机采集设备或桌面端后才会获取新增用量'
                          : '立即扫描本机 AI 工具日志并同步'
                      }
                      onClick={() => void handlePrimarySyncAction()}
                      className="px-console-btn flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                    >
                      <PixelIcon name="sync" size={13} />
                      <span>
                        {syncBusy
                          ? cloud && !isDesktopApp
                            ? '拉取中…'
                            : '同步中…'
                          : '刷新同步'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="tile-open-dashboard-btn"
                    data-tour-anchor="usage"
                    onClick={() => setDashboardOpen(true)}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="chart" size={13} />
                    <span>用量看板</span>
                  </button>
                </>
              ) : view === 'planet' ? (
                <>
                  <button
                    type="button"
                    data-testid="planet-open-galaxy-btn"
                    onClick={() => setView('galaxy')}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="badge" size={13} />
                    <span>我的星系</span>
                  </button>
                  <button
                    type="button"
                    data-testid="planet-open-dashboard-btn"
                    onClick={() => setDashboardOpen(true)}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="chart" size={13} />
                    <span>用量看板</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineOpen(true)}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="calendar" size={13} />
                    <span>时间轴</span>
                  </button>
                  {!publicDemo && latestFrozenRecapEntry && !viewingArchive && (
                    <button
                      type="button"
                      onClick={() => setRecapOpen(true)}
                      className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                    >
                      <PixelIcon name="sparkle" size={13} />
                      <span>昨日回顾</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPlanetDark((d) => !d)}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name={planetDark ? 'sun' : 'moon'} size={13} />
                    <span>{planetDark ? '白昼' : '星夜'}</span>
                  </button>
                  {crtToggle}
                  <button
                    type="button"
                    data-testid="planet-frameless-toggle"
                    onClick={togglePlanetFrameless}
                    className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold"
                  >
                    <PixelIcon name="sparkle" size={13} />
                    <span>无框宇宙</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setViewingArchive(null);
                    setView('planet');
                  }}
                  className="px-console-btn-amber flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
                >
                  <PixelIcon name="planet" size={13} />
                  <span>回到星球</span>
                </button>
              )}
            </div>

            {/* 右区：物理缩放拨轮 + 机身扬声器开孔 */}
            <div className="hidden items-center gap-2.5 sm:flex">
              {view !== 'galaxy' && (
                <div className="px-zoom-rocker font-pixel-en inline-flex items-center gap-0.5 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      if (view === 'tile' && tileZoom <= TILE_MIN_ZOOM + 0.01) {
                        backToPlanet();
                        return;
                      }
                      setCurZoom((z) => Math.max(view === 'planet' ? 0.65 : TILE_MIN_ZOOM, Number((z - 0.18).toFixed(2))));
                    }}
                    className="flex h-6 w-6 cursor-pointer items-center justify-center font-bold"
                    title="缩小"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurZoom(view === 'tile' ? TILE_DEFAULT_ZOOM : 1)}
                    className="cursor-pointer border-0 bg-transparent px-1.5 text-[11px] tabular-nums"
                    title="重置缩放"
                  >
                    {Math.round(curZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (view === 'planet' && planetZoom >= PLANET_MAX_ZOOM - 0.01) {
                        openTile(selectedIdx);
                        return;
                      }
                      setCurZoom((z) => Math.min(view === 'planet' ? PLANET_MAX_ZOOM : 2.3, Number((z + 0.18).toFixed(2))));
                    }}
                    className="flex h-6 w-6 cursor-pointer items-center justify-center font-bold"
                    title="放大"
                  >
                    +
                  </button>
                </div>
              )}
              <div className="hidden items-center gap-1 md:flex" aria-hidden="true">
                <span className="px-speaker-slot" />
                <span className="px-speaker-slot" />
                <span className="px-speaker-slot" />
                <span className="px-speaker-slot" />
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* 右侧内部调试控制栏：仅 /lab 内部实验室模式下渲染，彻底与用户端隔离 */}
      {labMode && sidebarOpen && (
        <aside className={`flex w-[min(320px,100vw)] shrink-0 flex-col gap-4 overflow-y-auto border-l border-[var(--line)] bg-[var(--card)] p-4 ${publicDemo ? 'absolute inset-y-0 right-0 z-10 pt-40 sm:static sm:h-full sm:pt-4' : 'h-full'}`}>
          {/* 顶部模式切换胶囊 */}
          {publicDemo ? (
            <h2 className="text-sm font-semibold">创意沙盒</h2>
          ) : (
            <div className="grid grid-cols-2 rounded-xl bg-[var(--pill)] p-1 text-xs font-medium">
              <button
                onClick={() => setDataMode('real')}
                className={`cursor-pointer rounded-lg py-1.5 transition ${dataMode === 'real' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
              >
                🌱 真实养成
              </button>
              <button
                onClick={() => setDataMode('sandbox')}
                className={`cursor-pointer rounded-lg py-1.5 transition ${dataMode === 'sandbox' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
              >
                🛠️ 创意沙盒
              </button>
            </div>
          )}

          {/* 真实养成专属控制卡：今日进度 + 04:00 定格倒计时 + 手动补录 + 本机采集器同步 */}
          {dataMode === 'real' && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--line)]/80 bg-[var(--bg)]/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  📅 {realSnapshot?.currentLogicalDate ?? '加载中…'}
                </span>
                <button
                  onClick={() => void syncLocalLogsNow()}
                  disabled={syncBusy}
                  title="立即扫描本机 Claude Code / Codex 日志并同步至当前账号"
                  className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] hover:bg-[var(--pill)] disabled:opacity-50"
                >
                  {syncBusy ? '扫描同步中…' : '↻ 刷新同步'}
                </button>
              </div>
              {realSnapshot && realSnapshot.pendingOverflowDays > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                  ✨ 当前星球已满 30 块待封存，已有 <b>{realSnapshot.pendingOverflowDays} 天</b> 新能量暂存，封存后将自动点亮下一颗新星。
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-[var(--card)] px-2.5 py-1.5">
                  <div className="text-[var(--mute)]">今日有效 Token</div>
                  <div className="font-mono text-sm font-semibold tabular-nums">
                    {fmtTokens(realSnapshot?.todayTokens ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--card)] px-2.5 py-1.5">
                  <div className="text-[var(--mute)]">距 04:00 定格</div>
                  <div className="font-mono text-sm font-semibold tabular-nums"><FreezeCountdownText nextFreezeIso={realSnapshot?.nextFreezeIso} /></div>
                </div>
              </div>

              {/* 手动补录今日 Token */}
              <div className="flex flex-col gap-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                  <span className="flex items-center gap-1.5">
                    <span>手动补录今日 Token</span>
                    {realSnapshot?.hasManualEntries && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        ✎ 含手动录入
                      </span>
                    )}
                  </span>
                  <span>累计 {fmtTokens(realSnapshot?.totalTokens ?? 0)}</span>
                </div>
                <div className="flex gap-1">
                  {[10_000, 100_000, 500_000].map((amt) => (
                    <button
                      key={amt}
                      disabled={syncBusy}
                      onClick={() => void submitManualTokens(amt)}
                      className="flex-1 cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--card)] py-1 text-[11px] font-medium hover:bg-[var(--pill)] disabled:opacity-50"
                    >
                      +{fmtTokens(amt)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="输入 Token 数量"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-xs tabular-nums"
                  />
                  <button
                    disabled={syncBusy}
                    onClick={() => void submitManualTokens(Number(manualInput))}
                    className="cursor-pointer rounded-lg bg-[var(--fg)] px-3 py-1 text-xs font-medium text-[var(--bg)] disabled:opacity-50"
                  >
                    录入
                  </button>
                </div>
              </div>

              {/* 本机采集器同步指令（支持当前账号专属令牌） */}
              {!cloud && !isDesktopApp && (() => {
                const curAcc = accounts.find((a) => a.id === activeAccountId);
                const collectCmd =
                  curAcc && curAcc.id !== 'default'
                    ? `pnpm collect -- --token ${curAcc.syncToken}`
                    : 'pnpm collect';
                return (
                  <div className="flex flex-col gap-1 border-t border-[var(--line)]/60 pt-2">
                    <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                      <span>⚡ 本机 Claude / Codex 采集</span>
                      <button
                        onClick={() => {
                          void navigator.clipboard?.writeText(collectCmd);
                          setSyncNotice({ text: `已复制采集命令：${collectCmd}` });
                        }}
                        className="cursor-pointer text-[var(--fg)] underline-offset-2 hover:underline"
                      >
                        复制命令
                      </button>
                    </div>
                    <code className="block truncate rounded-lg bg-[var(--card)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--fg)]">
                      {collectCmd}
                    </code>
                  </div>
                );
              })()}

              {syncNotice && (
                <div
                  className={`rounded-lg px-2.5 py-1 text-[11px] ${
                    syncNotice.isError
                      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {syncNotice.text}
                </div>
              )}
            </div>
          )}

          {view === 'planet' ? (
            <>
              <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--mute)]">星球档案</span>
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[11px] font-medium">
                    已亮 {dataMode === 'real' ? (realSnapshot?.litDays ?? 0) : litDaysNow} / 30
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-base font-semibold">{displayPlanetName}</div>
                  {!planetNameLocked && (
                    <button
                      type="button"
                      onClick={() => setAdoptionOpen(true)}
                      className="shrink-0 cursor-pointer rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--fg)] transition hover:bg-[var(--pill)]"
                    >
                      ✨ 给星球起名
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-[var(--mute)]">
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">{PLANET_THEME_LABELS[planet.theme]}</span>
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">{PLANET_SHAPE_LABELS[planet.shape]}</span>
                  {planet.ring === 'cloud_ribbon' && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">云朵星带</span>}
                  {planet.ring === 'asteroid_belt' && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">碎石星带</span>}
                  {(planet.ring === 'single' || planet.ring === 'double') && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">星环</span>}
                  {planet.moons.length > 0 && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">环绕物 ×{planet.moons.length}</span>}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[var(--mute)]">
                  <span>30 块地块一览</span>
                  <span>点击直达</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {resolvedAll.map(({ meta, st, lit }, i) => (
                    <button
                      key={meta.index}
                      onClick={() => openTile(i)}
                      style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                      title={`地块 #${i + 1} · ${MEDIUM_REGISTRY[st.medium].name} · ${lit ? (tileVisuals[i]?.displayTitle ?? st.title) : '未点亮'}`}
                      className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-xs transition hover:-translate-y-0.5 ${
                        lit ? 'border-transparent font-semibold text-white' : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mute)]'
                      } ${i === selectedIdx ? 'ring-2 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--card)]' : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-3">
                {dataMode === 'real' ? (
                  viewingArchive || realSettingsLocked ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/70 p-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--fg)]">🔒 星球基因已锁定</span>
                        <span className="font-mono text-[10px] text-[var(--mute)]">{activeSeed}</span>
                      </div>
                      <div className="text-[11px] text-[var(--mute)]">
                        母题：{PLANET_THEME_LABELS[planet.theme]} · 已破土的真实星球永久锁定种子与母题，防止已生长奇观换芯；如需随心换星请切换「创意沙盒」。
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs text-[var(--mute)]">新星开局种子（首块破土后自动锁定）</label>
                        <div className="flex gap-1.5">
                          <input
                            value={realSeedDraft}
                            onChange={(e) => setRealSeedDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && realSeedDraft.trim()) {
                                void persistRealPlanetSettings({ planetSeed: realSeedDraft.trim() });
                              }
                            }}
                            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                          />
                          <button
                            onClick={() => {
                              if (realSeedDraft.trim()) {
                                void persistRealPlanetSettings({ planetSeed: realSeedDraft.trim() });
                              }
                            }}
                            className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:bg-[var(--pill)]"
                          >
                            应用
                          </button>
                          <button
                            onClick={() => void persistRealPlanetSettings({ planetSeed: `LY-${Math.floor(1000 + Math.random() * 9000)}` })}
                            className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                          >
                            🎲 换一颗
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs text-[var(--mute)]">开局母题（首块破土后锁定）</label>
                        <select
                          value={activeThemeOverride}
                          onChange={(e) => void persistRealPlanetSettings({ themeOverride: e.target.value as 'auto' | PlanetTheme })}
                          className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                        >
                          <option value="auto">按种子随机</option>
                          {ALL_THEMES.map((th) => (
                            <option key={th} value={th}>{PLANET_THEME_LABELS[th]}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-[var(--mute)]">沙盒星球种子</label>
                      <div className="flex gap-1.5">
                        <input
                          value={planetSeed}
                          onChange={(e) => setPlanetSeed(e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                        />
                        <button
                          onClick={() => setPlanetSeed(`LY-${Math.floor(1000 + Math.random() * 9000)}`)}
                          className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                        >
                          🎲 换一颗
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="flex justify-between text-xs text-[var(--mute)]">
                        <span>模拟点亮天数</span>
                        <b className="text-[var(--fg)]">{litCount} / 30 天</b>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => setLitCount((c) => Math.min(30, c + 1))} className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]">+ 下一天</button>
                        <button onClick={() => setLitCount(30)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]">全亮</button>
                        <button onClick={() => setLitCount(0)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]">重置</button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-[var(--mute)]">星球母题（8 种复合生态）</label>
                      <select
                        value={themeOverride}
                        onChange={(e) => setThemeOverride(e.target.value as 'auto' | PlanetTheme)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                      >
                        <option value="auto">按种子随机</option>
                        {ALL_THEMES.map((th) => (
                          <option key={th} value={th}>{PLANET_THEME_LABELS[th]}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-[var(--mute)]">舞台底色</label>
                  <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                    <button onClick={() => setPlanetDark(false)} className={`cursor-pointer rounded-full px-3 py-1 ${!planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>浅灰底</button>
                    <button onClick={() => setPlanetDark(true)} className={`cursor-pointer rounded-full px-3 py-1 ${planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>深空底</button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2 border-b border-[var(--line)] pb-3">
                <button
                  onClick={backToPlanet}
                  className="w-full cursor-pointer rounded-xl bg-[var(--fg)] px-3 py-2 text-xs font-medium text-[var(--bg)] transition hover:opacity-90"
                >
                  ← 升空回星球总览
                </button>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-semibold">
                    地块 #{selectedIdx + 1} · {medCfg.icon} {medCfg.name}
                  </span>
                  <div className="inline-flex gap-1">
                    <button
                      onClick={() => openTile((selectedIdx + 29) % 30)}
                      className="cursor-pointer rounded-md border border-[var(--line)] px-2 py-0.5 text-xs hover:bg-[var(--pill)]"
                      title="上一块地块"
                    >
                      ‹
                    </button>
                    <button
                      onClick={() => openTile((selectedIdx + 1) % 30)}
                      className="cursor-pointer rounded-md border border-[var(--line)] px-2 py-0.5 text-xs hover:bg-[var(--pill)]"
                      title="下一块地块"
                    >
                      ›
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px]">
                    🔍 剖面：{medCfg.subsurfaceLabel}
                  </span>
                  {curState.hasOasis && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                      💧 涌出绿洲
                    </span>
                  )}
                  {curState.hiddenDiscovery && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      ✨ {curState.hiddenDiscovery}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3.5">
                {curEntry.lit && !viewingArchive && (
                  <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--fg)]">📝 今日一句话（选填）</span>
                      {noteSavedTip && <span className="text-[11px] text-emerald-600 dark:text-emerald-400">已写入卡片总结</span>}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={120}
                        value={noteDraft}
                        onChange={(e) => {
                          setNoteDraft(e.target.value);
                          setNoteSavedTip(false);
                        }}
                        placeholder="记录今天干了什么、Token 主要用在哪…"
                        className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--fg)]"
                      />
                      <button
                        type="button"
                        disabled={noteSaving}
                        onClick={async () => {
                          setNoteSaving(true);
                          try {
                            await handleSaveTileNote(
                              { logicalDate: curEntry.logicalDate, tileIndex: curEntry.meta.index },
                              noteDraft,
                            );
                            setNoteSavedTip(true);
                          } catch (err) {
                            setSyncNotice({
                              text: err instanceof Error ? err.message : '保存失败',
                              isError: true,
                            });
                          } finally {
                            setNoteSaving(false);
                          }
                        }}
                        className="shrink-0 cursor-pointer rounded-lg bg-[var(--fg)] px-2.5 py-1.5 text-xs font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50"
                      >
                        {noteSaving ? '…' : '记下'}
                      </button>
                    </div>
                  </div>
                )}
                {dataMode === 'real' ? (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--line)]/70 bg-[var(--bg)]/60 px-3 py-2 text-xs">
                    <span className="text-[var(--mute)]">
                      {curEntry.logicalDate
                        ? `📅 ${curEntry.logicalDate}（${curEntry.frozen ? '已定格' : '今日生长中'}）`
                        : '尚未破土（累计达 1k Token 自动点亮）'}
                    </span>
                    <b className="font-mono tabular-nums">{fmtTokens(curRec.tokens)}</b>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="flex justify-between text-xs text-[var(--mute)]">
                        <span>本块地块 Token（实时同步星球）</span>
                        <b className="tabular-nums text-[var(--fg)]">{fmtTokens(curRec.tokens)}</b>
                      </label>
                      <input
                        type="range"
                        min={2.7}
                        max={7.1}
                        step={0.01}
                        value={Math.max(2.7, Math.min(7.1, Math.log10(Math.max(500, curRec.tokens))))}
                        onChange={(e) => updateCurrentTile({ tokens: Math.round(Math.pow(10, Number(e.target.value))) })}
                        className="w-full accent-[var(--fg)]"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-[var(--mute)]">地块介质（调试切换，同步回星球）</label>
                      <select
                        value={curState.medium}
                        onChange={(e) => updateCurrentTile({ mediumOverride: e.target.value as MediumType })}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                      >
                        {ALL_MEDIA.map((m) => (
                          <option key={m} value={m}>
                            {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name}（{MEDIUM_REGISTRY[m].subsurfaceLabel}）
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-[var(--mute)]">时段氛围</label>
                      <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                        {(['morning', 'noon', 'dusk', 'night'] as const).map((a) => (
                          <button
                            key={a}
                            onClick={() => updateCurrentTile({ ambience: a })}
                            className={`cursor-pointer rounded-full px-3 py-1 ${curRec.ambience === a ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                          >
                            {AMBIENCE_REGISTRY[a].label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-[var(--mute)]">风力 / 风向</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                      {([['calm', '无风'], ['breezy', '微风'], ['storm', '风暴']] as const).map(([v, label]) => (
                        <button key={v} onClick={() => setWind(v)} className={`cursor-pointer rounded-full px-2.5 py-1 ${wind === v ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>{label}</button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                      <button onClick={() => setWindDir(-1)} className={`cursor-pointer rounded-full px-2 py-1 ${windDir === -1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>←</button>
                      <button onClick={() => setWindDir(1)} className={`cursor-pointer rounded-full px-2 py-1 ${windDir === 1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>→</button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-[var(--mute)]">专属彩蛋、网格与重置</label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => updateCurrentTile({ forceEgg: !curRec.forceEgg })}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ${curRec.forceEgg ? 'bg-amber-400 text-zinc-950' : 'bg-[var(--pill)] text-[var(--fg)]'}`}
                    >
                      ✨ {curRec.forceEgg ? '已亮彩蛋' : '预览彩蛋'}
                    </button>
                    <button
                      onClick={() => setShowGrid((g) => !g)}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ${showGrid ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--pill)] text-[var(--fg)]'}`}
                    >
                      📐 {showGrid ? '网格已开' : '网格已关'}
                    </button>
                    <button onClick={() => setRegrowKey((k) => k + 1)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs">重新长出</button>
                  </div>
                </div>

                {availableLandmarks.length > 0 && (() => {
                  const biomeLandmarks = availableLandmarks.filter((l) => l.medium === curState.medium);
                  const selectedLm = biomeLandmarks.find((l) => l.id === landmarkOverride) ?? null;
                  const stageLabels = selectedLm
                    ? selectedLm.stages.map((s) => `${['①', '②', '③', '④'][s.stage - 1]}${s.label}`)
                    : ['①雏形', '②成型', '③繁荣', '④奇观'];
                  const knownCats = new Set(['wonder', 'nature', 'sanctuary']);
                  const categoryGroups = [
                    { key: 'wonder', title: '🏛️ 奇观建筑', items: biomeLandmarks.filter((l) => l.category === 'wonder') },
                    { key: 'nature', title: '🌿 自然生态', items: biomeLandmarks.filter((l) => l.category === 'nature') },
                    { key: 'sanctuary', title: '🏮 聚落风光', items: biomeLandmarks.filter((l) => l.category === 'sanctuary') },
                    { key: 'other', title: '✨ 其他奇观', items: biomeLandmarks.filter((l) => !knownCats.has(l.category)) },
                  ].filter((g) => g.items.length > 0);

                  return (
                    <div className="flex flex-col gap-2.5 border-t border-[var(--line)] pt-3">
                      <div className="flex items-center justify-between text-xs text-[var(--mute)]">
                        <span className="font-medium text-[var(--fg)]">🏛️ 地块介质与奇观美术库</span>
                        <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg)]">
                          全库 {availableLandmarks.length} 套 · 当前 {biomeLandmarks.length} 套
                        </span>
                      </div>

                      {/* 1. 按 8 大地皮介质归类切换页签（沙盒模式下点击直接切介质并只展开对应奇观池） */}
                      {dataMode === 'sandbox' && (
                        <div className="grid grid-cols-4 gap-1">
                          {ALL_MEDIA.map((m) => {
                            const cnt = availableLandmarks.filter((l) => l.medium === m).length;
                            const active = curState.medium === m;
                            return (
                              <button
                                key={m}
                                onClick={() => {
                                  updateCurrentTile({ mediumOverride: m });
                                  setLandmarkOverride('auto');
                                }}
                                className={`cursor-pointer rounded-lg px-1.5 py-1 text-center text-[10px] font-medium transition-colors ${
                                  active
                                    ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm'
                                    : 'bg-[var(--pill)] text-[var(--mute)] hover:text-[var(--fg)]'
                                }`}
                                title={`${MEDIUM_REGISTRY[m].name}（已入池 ${cnt} 套奇观）`}
                              >
                                {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name}
                                <span className="ml-0.5 opacity-70">{cnt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* 2. 当前介质专属池模式切换 */}
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-medium text-[var(--mute)]">
                          {MEDIUM_REGISTRY[curState.medium].icon} {MEDIUM_REGISTRY[curState.medium].name}专属池
                        </span>
                        <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-[10px]">
                          <button
                            onClick={() => setLandmarkOverride('auto')}
                            className={`cursor-pointer rounded-full px-2 py-0.5 font-medium ${landmarkOverride === 'auto' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                          >
                            🎲 自动入池
                          </button>
                          <button
                            onClick={() => setLandmarkOverride('none')}
                            className={`cursor-pointer rounded-full px-2 py-0.5 font-medium ${landmarkOverride === 'none' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                          >
                            纯程序化
                          </button>
                        </div>
                      </div>

                      {/* 3. 按类别归类展示当前介质奇观 */}
                      <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)]/50 p-2">
                        {categoryGroups.map((grp) => (
                          <div key={grp.key} className="flex flex-col gap-1">
                            <span className="text-[10px] font-medium text-[var(--mute)]">{grp.title}</span>
                            <div className="flex flex-wrap gap-1">
                              {grp.items.map((lm) => (
                                <button
                                  key={lm.id}
                                  onClick={() => setLandmarkOverride(lm.id)}
                                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    landmarkOverride === lm.id
                                      ? 'bg-amber-400 text-zinc-950 shadow-sm'
                                      : 'bg-[var(--pill)] text-[var(--fg)] hover:opacity-85'
                                  }`}
                                  title={lm.subtitle}
                                >
                                  {lm.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 4. 四阶段形态进化预览条 */}
                      <div className="flex flex-col gap-1">
                        {selectedLm && (
                          <span className="text-[10px] text-[var(--mute)]">进化路线：{selectedLm.subtitle}</span>
                        )}
                        <div className="inline-flex w-fit flex-wrap rounded-full bg-[var(--pill)] p-0.5 text-[11px]">
                          {([
                            [null, '跟随能量'],
                            [1, stageLabels[0]!],
                            [2, stageLabels[1]!],
                            [3, stageLabels[2]!],
                            [4, stageLabels[3]!],
                          ] as const).map(([st, label]) => (
                            <button
                              key={String(st)}
                              onClick={() => setLandmarkStageOverride(st)}
                              className={`cursor-pointer rounded-full px-2 py-0.5 ${landmarkStageOverride === st ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-1.5 border-t border-[var(--line)] pt-3">
                  <label className="flex items-center justify-between text-xs text-[var(--mute)]">
                    <span>🤖 小机器人生态形态</span>
                    <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)]">
                      {ROBOT_FORM_LABELS[robotForm]}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {([
                      [null, '🤖 全域自主漫游'],
                      ['dive', '🤿 潜入海水剖面'],
                      [0, '👀 待机 (idle)'],
                      [1, '🏃 行走/滑行 (walk)'],
                      [2, '🛸 漂浮/悬浮 (hover)'],
                      [3, '🔨 施工/照料 (work)'],
                      [4, '💖 开心 (happy)'],
                      [5, '💤 休眠 (sleep)'],
                    ] as const).map(([mode, label]) => {
                      const disabled = mode === 'dive' && !canDiveHere;
                      return (
                        <button
                          key={String(mode)}
                          disabled={disabled}
                          title={disabled ? '当前地块为固态岩层/高危地壳，禁止水下潜游' : undefined}
                          onClick={() => !disabled && setRobotPreview(mode)}
                          className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                            disabled
                              ? 'cursor-not-allowed border-[var(--line)]/50 bg-[var(--bg)]/40 text-[var(--mute)]/50 line-through'
                              : robotPreview === mode
                                ? 'cursor-pointer border-[var(--fg)] bg-[var(--fg)] font-medium text-[var(--bg)]'
                                : 'cursor-pointer border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:bg-[var(--pill)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </aside>
      )}

      {/* M5：30 天成长时间轴 + 24 小时作息热力图弹窗 */}
      <TimelineModal
        open={timelineOpen}
        planetName={displayPlanetName}
        items={resolvedAll.map((r, i) => ({
          tileIndex: r.meta.index,
          revealOrder: r.meta.revealOrder,
          medium: r.st.medium,
          lit: r.lit,
          frozen: r.frozen,
          logicalDate: r.logicalDate,
          tokens: r.st.tokens,
          title: tileVisuals[i]?.displayTitle ?? r.st.title,
          ambience: r.st.ambience,
          hourly: r.hourly,
        }))}
        onClose={() => setTimelineOpen(false)}
        onSelectTile={(idx) => openTile(idx)}
      />

      {/* M5：2.5D 可旋转亚克力星球封存展柜（使用 useMemo 稳定 planet 引用，60fps 绝不卡顿） */}
      <SealCeremonyModal
        open={sealOpen}
        planetNumber={viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1)}
        planetName={displayPlanetName}
        planet={syncedPlanet}
        runtimeTiles={runtimeTiles}
        litDays={resolvedAll.filter((r) => r.lit).length}
        totalTokens={resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0)}
        peakDayTokens={resolvedAll.reduce((mx, r) => (r.lit && r.st.tokens > mx ? r.st.tokens : mx), 0)}
        dominantAmbience={(() => {
          const counts: Record<AmbienceType, number> = { morning: 0, noon: 0, dusk: 0, night: 0 };
          for (const r of resolvedAll) {
            if (r.lit) counts[r.st.ambience] += r.st.tokens;
          }
          return (Object.entries(counts) as Array<[AmbienceType, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'noon';
        })()}
        mediumCounts={(() => {
          const map: Partial<Record<MediumType, number>> = {};
          for (const r of resolvedAll) {
            if (r.lit) map[r.st.medium] = (map[r.st.medium] ?? 0) + 1;
          }
          return map;
        })()}
        busy={syncBusy}
        isSandboxPreview={dataMode !== 'real' || viewingArchive !== null}
        onClose={closeSeal}
        onConfirmSeal={() => void handleConfirmSeal()}
      />

        {/* Lab 模式下的独立钓鱼测试按钮（用户端不提供人为钓鱼按钮，钓鱼为小机器人滨海随机习性） */}
        {labMode && view === 'tile' && curEntry.lit && curState.medium === 'coast' && (
          <button type="button" className="px-btn-deck absolute bottom-[19rem] left-4 z-20 min-h-10 cursor-pointer px-3 text-xs sm:bottom-24 sm:left-auto sm:right-4" onClick={() => dioramaRendererRef.current?.startFishing()}>
            让机器人去钓鱼
          </button>
        )}

      {/* v5：高清像素星球分享名片 + GitHub README 动态徽章弹窗 */}
      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        planetNumber={viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1)}
        planetSeed={activeSeed}
        planetName={displayPlanetName}
        theme={planet.theme}
        litDays={resolvedAll.filter((r) => r.lit).length}
        todayTokens={dataMode === 'real' ? (realSnapshot?.todayTokens ?? curEntry.st.tokens) : curEntry.st.tokens}
        totalTokens={resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0)}
        peakDayTokens={resolvedAll.reduce((mx, r) => (r.lit && r.st.tokens > mx ? r.st.tokens : mx), 0)}
        tierLabel={`${curEntry.st.tier.code} ${curEntry.st.tier.backendName}`}
        landmarkName={tileVisuals[selectedIdx]?.displayTitle ?? curEntry.st.title}
        medium={curEntry.st.medium}
        ambience={curEntry.st.ambience}
        litFlags={resolvedAll.map((r) => r.lit)}
        mediumCounts={(() => {
          const map: Partial<Record<MediumType, number>> = {};
          for (const r of resolvedAll) {
            if (r.lit) map[r.st.medium] = (map[r.st.medium] ?? 0) + 1;
          }
          return map;
        })()}
        hasManualEntries={
          viewingArchive ? Boolean(viewingArchive.hasManualEntries) : Boolean(realSnapshot?.hasManualEntries)
        }
        dailyNotes={dailyNoteEntries}
        currentTileNote={curEntry.dailyNote}
        shareUrl={liveShareUrl}
        sharePayload={liveSharePayload}
        shareOrigin={shareOrigin}
        sourceCanvasRef={view === 'tile' ? tileCanvasRef : planetCanvasRef}
      />

      {/* v6.2：像素风 AI 用量看板弹窗 */}
      <UsageDashboardModal
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        planetName={displayPlanetName}
        todayTokens={dataMode === 'real' ? (realSnapshot?.todayTokens ?? curEntry.st.tokens) : curEntry.st.tokens}
        todayTierCode={curEntry.st.tier.code}
        todayTierName={curEntry.st.tier.backendName}
        totalTokens={resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0)}
        litDays={resolvedAll.filter((r) => r.lit).length}
        heatmapItems={resolvedAll.map((r, idx) => ({
          tileIndex: r.meta.index,
          revealOrder: r.meta.revealOrder,
          logicalDate: r.logicalDate,
          lit: r.lit,
          tokens: r.st.tokens,
          tierCode: r.st.tier.code,
          tierName: r.st.tier.backendName,
          medium: r.st.medium,
          displayTitle: tileVisuals[idx]?.displayTitle ?? r.st.title,
          hourly: r.hourly,
        }))}
        todayHourly={
          dataMode === 'real' && realSnapshot?.todayTileIndex !== null && realSnapshot?.todayTileIndex !== undefined
            ? realSnapshot.tiles[realSnapshot.todayTileIndex]?.hourly ?? null
            : curEntry.hourly
        }
        usageInsights={realSnapshot?.usageInsights ?? null}
        isDemoMode={dataMode !== 'real' || publicDemo}
        onSelectTile={(tileIndex) => openTile(tileIndex)}
        onSyncNow={publicDemo ? undefined : () => void syncLocalLogsNow()}
        syncBusy={syncBusy}
      />

      {latestFrozenRecapEntry && (
        <YesterdayRecapModal
          open={recapOpen}
          logicalDate={latestFrozenRecapEntry.logicalDate!}
          tileIndex={latestFrozenRecapEntry.meta.index}
          planetName={displayPlanetName}
          tileState={latestFrozenRecapEntry.st}
          displayTitle={tileVisuals[latestFrozenRecapEntry.meta.index]?.displayTitle}
          landmarkId={latestFrozenRecapEntry.landmarkId}
          dailyNote={latestFrozenRecapEntry.dailyNote}
          onSaveDailyNote={(note) =>
            handleSaveTileNote(
              {
                logicalDate: latestFrozenRecapEntry.logicalDate,
                tileIndex: latestFrozenRecapEntry.meta.index,
              },
              note,
            )
          }
          onClose={() => setRecapOpen(false)}
          onInspectTile={() => openTile(latestFrozenRecapEntry.meta.index)}
          onOpenShare={() => setShareOpen(true)}
        />
      )}

      {adoptionIntroOpen && (
        <div
          data-testid="adoption-intro"
          className="fixed inset-0 z-[115] grid place-items-center bg-[#13192b] px-5 text-center"
        >
          {!labMode && (
            <div className="absolute top-5 left-4 sm:left-8">
              <AmbientSoundControl biome="starlight" isDark compact journey />
            </div>
          )}
          <p role="status"
            className="font-pixel text-xl tracking-wide text-[#ffdb92] motion-safe:animate-[lyAdoptionIntro_var(--adoption-intro-duration)_ease-in-out_both] sm:text-2xl"
            style={{ '--adoption-intro-duration': `${ADOPTION_INTRO_MS}ms` } as React.CSSProperties}
          >
            开始选取你的星球吧
          </p>
        </div>
      )}
      <PlanetAdoptionModal
        open={effectiveAdoptionOpen && !adoptionIntroOpen}
        journeySound={!labMode && !planetNameLocked}
        planetNumber={realSnapshot?.planetNumber ?? 1}
        planet={planet}
        seenMedia={dataMode === 'real' ? realSnapshot?.seenMedia : undefined}
        isDemoMode={dataMode !== 'real' || publicDemo}
        readOnlyPreview={!labMode && planetNameLocked}
        keepCurrentPlanet={(!labMode && planetNameLocked) || (!publicDemo && dataMode === 'real' && realSettingsLocked)}
        namingGuide={cloud && !planetNameLocked && realSnapshot?.planetNumber === 1 ? (
          <div ref={adoptionGuideRef} aria-hidden="true" data-testid="adoption-guide-robot"
            className="pointer-events-none absolute bottom-full right-2 origin-bottom-right scale-150 sm:scale-[2.2]">
            <CoachRobot pose={() => null} flight={null} talking={false} />
          </div>
        ) : undefined}
        cloudOrLocalDraw={!publicDemo && dataMode === 'real' && !labMode}
        onConfirmName={async (name, selection) => {
          if (!labMode && planetNameLocked) {
            setAdoptionOpen(false);
            return;
          }
          await handleConfirmPlanetName(name, selection);
        }}
        onDismiss={planetNameLocked || labMode ? () => setAdoptionOpen(false) : undefined}
      />

      <MemoryPlanetOfferModal
        open={memoryOfferOpen}
        offer={memoryOffer}
        forgedPlanet={forgedMemoryPlanet}
        busy={memoryOfferBusy}
        error={memoryOfferError}
        onForge={() => void handleForgeMemoryPlanet()}
        onSkip={() => void handleSkipMemoryPlanet()}
        onInspectForged={(mem) => {
          setMemoryOfferOpen(false);
          setViewingArchive(mem);
          setView('planet');
        }}
        onCloseAfterForge={() => setMemoryOfferOpen(false)}
      />

      {!labMode && (
        <AccountSettingsDrawer
          open={settingsDrawerOpen}
          onClose={() => setSettingsDrawerOpen(false)}
          publicDemo={publicDemo}
          cloud={cloud}
          cloudEmail={cloudEmail}
          cloudLogoutBusy={cloudLogoutBusy}
          onCloudLogout={onCloudLogout}
          onCloudLogin={onCloudLogin}
          isDesktopApp={isDesktopApp}
          robotBound={effectiveRobotBound}
          bindingEvidence={dataMode === 'real' ? (realSnapshot?.bindingEvidence ?? null) : null}
          currentAccount={accounts.find((a) => a.id === activeAccountId)}
          currentLogicalDate={realSnapshot?.currentLogicalDate}
          todayTokens={realSnapshot?.todayTokens ?? 0}
          totalTokens={realSnapshot?.totalTokens ?? 0}
          pendingOverflowDays={realSnapshot?.pendingOverflowDays ?? 0}
          syncBusy={syncBusy}
          syncNotice={syncNotice}
          syncRecovery={syncRecovery}
          onSyncNow={() => void handlePrimarySyncAction()}
          onReauthDevice={isDesktopApp ? () => void handleReauthDesktopDevice() : undefined}
          onReplayRobotBinding={() => {
            setBindingEntrySource('settings');
            setRobotBindingOpen(true);
          }}
          feedbackPrefill={feedbackPrefill}
          onClearFeedbackPrefill={() => setFeedbackPrefill(null)}
          onOpenTimeline={() => setTimelineOpen(true)}
          onOpenOnboarding={publicDemo ? () => setOnboardingOpen(true) : undefined}
          onOpenAdoptionPreview={() => setAdoptionOpen(true)}
          canOpenRecap={Boolean(!publicDemo && latestFrozenRecapEntry && !viewingArchive)}
          onOpenRecap={() => setRecapOpen(true)}
          onCopyCollectCmd={(cmd) => {
            void navigator.clipboard?.writeText(cmd);
            setSyncNotice({ text: `已复制采集命令：${cmd}` });
          }}
        />
      )}

      {/* 全屏无框小机器人首次绑定与授权流 */}
      <RobotBindingStage
        open={effectiveRobotBindingOpen}
        journeySound={!labMode}
        publicDemo={publicDemo}
        planetCodeMode={Boolean((publicDemo || cloud) && !isDesktopApp)}
        alreadySignedIn={Boolean(cloud && !publicDemo)}
        hasAdoptedPlanet={Boolean(planetNameLocked)}
        entrySource={bindingEntrySource}
        needsAccount={!cloud}
        onAccountAuth={onBindingAccountAuth}
        accountForm={bindingAccountForm}
        accountBusy={bindingAuthBusy}
        accountAuthenticated={bindingAuthenticated}
        onContinueWithoutAccount={onCloseBindingAccountAuth}
        onOpenFeedback={handleOpenFeedbackWithDiag}
        onSwitchToLogin={
          publicDemo && onCloudLogin
            ? () => {
                deferRobotBinding();
                onCloudLogin();
              }
            : undefined
        }
        onProceedToRegister={
          publicDemo && onCloudRegister
            ? () => {
                deferRobotBinding();
                onCloudRegister();
              }
            : publicDemo && onCloudLogin
              ? () => {
                  deferRobotBinding();
                  onCloudLogin();
                }
              : undefined
        }
        onEnterDemo={
          publicDemo
            ? () => {
                deferRobotBinding();
                setView('planet');
              }
            : undefined
        }
        resumedToolPreferences={resumeToolPreferences}
        onComplete={({ snapshot, forgedMemoryPlanet }) => {
          if (adoptionIntroOpen) return;
          finishRobotBinding();
          setSyncRecovery(null);
          if (snapshot) {
            setRealSnapshot(snapshot);
            setRealSeedDraft(snapshot.planetSeed);
            setInitialLoadState('ready');
          }
          if (forgedMemoryPlanet) {
            setSyncNotice({ text: `已将「${forgedMemoryPlanet.planetName}」收入你的个人星系！` });
          }
          if (publicDemo) {
            setView('planet');
            return;
          }
          const needsAdoption = !((snapshot ?? realSnapshot)?.planetNameLocked);
          if (needsAdoption) {
            const planetNumber = (snapshot ?? realSnapshot)?.planetNumber ?? 1;
            if (planetNumber === 1 && !playedAdoptionIntros.current.has(accountStorageScope)) {
              playedAdoptionIntros.current.add(accountStorageScope);
              setAdoptionIntroOpen(true);
            } else {
              setAdoptionOpen(true);
            }
          } else {
            setView('planet');
          }
        }}
        onSkip={() => {
          deferRobotBinding();
          if (publicDemo) {
            setView('planet');
            return;
          }
          const needsAdoption = !planetNameLocked;
          if (needsAdoption) {
            setAdoptionOpen(true);
          } else {
            setView('planet');
          }
        }}
      />

      {adoptionArrival && coachVisible && (
        <div
          aria-hidden="true"
          data-testid="adoption-arrival"
          className="ly-adoption-veil pointer-events-none fixed inset-0 z-[45] overflow-hidden bg-[#10182c]"
        >
          <div className="ly-adoption-depth absolute inset-0"><CosmicBackdrop dark paused /></div>
          <div className="ly-adoption-starlanes absolute inset-0">
            {Array.from({ length: 16 }, (_, index) => (
              <span key={index} className="absolute left-1/2 top-1/2 origin-left"
                style={{ transform: `rotate(${index * 22.5}deg)` }}>
                <span className="absolute h-px w-5 bg-[#b4d6ff]" style={{ left: `${17 + index % 4 * 6}vmin` }} />
              </span>
            ))}
          </div>
        </div>
      )}
      {firstLaunchStep && coachVisible && (
          <FirstLaunchCoach
            step={firstLaunchStep}
            depthArrival={adoptionArrival}
            arrivalOrigin={arrivalOriginRef.current}
            onArrivalSettled={finishAdoptionArrival}
            sceneRef={stageRef}
            inTransit={phase !== 'idle'}
            returning={coachReturning}
            onReturned={finishCoachReturn}
            pose={getCoachPose}
            hasNext={Boolean(nextCoachStep)}
            nativePet={nativePet}
            planetName={displayPlanetName}
            planetShape={PLANET_SHAPE_LABELS[planet.shape]}
            primaryTerrain={MEDIUM_TAXONOMY[planet.archetype.primaryMedium].name}
            todayTokens={coachTodayTokens}
            tileTokens={curEntry.st.tokens}
            litDays={litDaysNow}
            growth={curEntry.st.tier.backendName}
            lit={curEntry.lit}
            tileStage={curTileStage}
            landmarkName={tileVisuals[selectedIdx]?.displayTitle ?? curState.title}
            demo={dataMode !== 'real'}
            cloudWeb={Boolean(cloud && !isDesktopApp && dataMode === 'real')}
            localSyncConnected={
              dataMode !== 'real'
                ? true
                : Boolean(
                    (realSnapshot?.totalTokens ?? 0) > 0 ||
                    (realSnapshot?.todayTokens ?? 0) > 0 ||
                    realSnapshot?.lastSyncAt ||
                    realSnapshot?.usageInsights?.updatedAt ||
                    (realSnapshot?.archivedPlanets?.length ?? 0) > 0 ||
                    (!cloud && robotBound),
                  )
            }
            onOpenTile={() => openTile(coachTodayIdx)}
            onNext={advanceFirstLaunch}
            onDownloadStart={enterPetCoach}
            onSkip={() => finishFirstLaunch()}
          />
        )}

      {!labMode && !isDesktopApp && (
        <DesktopDownloadPrompt
          open={showDesktopGrowthPrompt}
          isDark={isDark}
          onClose={closeDesktopPrompt}
        />
      )}

      <OnboardingModal
        open={onboardingOpen}
        journeySound={!labMode}
        onClose={() => {
          closeOnboarding();
          if (!labMode && !robotBound) {
            setRobotBindingOpen(true);
          } else if (!publicDemo && !labMode && !planetNameLocked) {
            setAdoptionOpen(true);
          } else {
            setView('planet');
          }
        }}
        onStart={() => {
          closeOnboarding();
          if (!labMode && !robotBound) {
            setRobotBindingOpen(true);
          } else if (!publicDemo && !labMode && !planetNameLocked) {
            setAdoptionOpen(true);
          } else {
            setView('planet');
          }
        }}
        publicDemo={publicDemo}
        desktop={isDesktopApp}
        finishLabel={publicDemo ? '绑定本机星球码' : undefined}
      />
    </main>
  );
}
