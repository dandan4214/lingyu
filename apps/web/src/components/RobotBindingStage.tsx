'use client';

import { AmbientSoundControl } from './AmbientSoundControl';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MemoryPlanetArchiveReceipt } from './MemoryPlanetArchiveReceipt';
import type { CollectorToolId } from '@lingyu/collector';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';
import type { ArchivedPlanetRecord, PlanetSnapshotResponse } from '@/server/store';
import {
  BINDABLE_TOOLS_CATALOG,
  getToolDisplayLabel,
  INITIAL_ROBOT_BINDING_STATE,
  reduceRobotBindingState,
  saveEnabledTools,
  type RobotBindingFlowState,
  type RobotMemoryOffer,
} from '@/lib/robotBinding';

export interface RobotBindingStageProps {
  open: boolean;
  journeySound?: boolean;
  publicDemo?: boolean;
  needsAccount?: boolean;
  onAccountAuth?: (mode: 'register' | 'login', tools: CollectorToolId[]) => void;
  accountForm?: ReactNode;
  accountBusy?: boolean;
  accountAuthenticated?: boolean;
  onContinueWithoutAccount?: () => void;
  resumedToolPreferences?: CollectorToolId[];
  onComplete: (outcome: {
    snapshot?: PlanetSnapshotResponse | null;
    forgedMemoryPlanet?: ArchivedPlanetRecord | null;
  }) => void;
  onSkip: () => void;
}

const BG_STARS = Array.from({ length: 28 }, (_, idx) => ({
  left: ((idx * 41 + 9) % 94) + 3,
  top: ((idx * 59 + 13) % 90) + 5,
  size: idx % 5 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#8ef0ff' : idx % 3 === 1 ? '#ffebaa' : '#b8c8e8',
  opacity: idx % 4 === 0 ? 0.38 : 0.2,
}));

const ROBOT_CANVAS_W = 144;
const ROBOT_CANVAS_H = 144;

export function RobotBindingStage({
  open,
  journeySound,
  publicDemo = false,
  needsAccount = false,
  onAccountAuth,
  accountForm,
  accountBusy = false,
  accountAuthenticated = false,
  onContinueWithoutAccount,
  resumedToolPreferences,
  onComplete,
  onSkip,
}: RobotBindingStageProps) {
  const initialFlow = useMemo<RobotBindingFlowState>(() => resumedToolPreferences
    ? { ...INITIAL_ROBOT_BINDING_STATE, step: 'ready', selectedTools: resumedToolPreferences }
    : INITIAL_ROBOT_BINDING_STATE, [resumedToolPreferences]);
  const [flow, setFlow] = useState(initialFlow);
  const [actionBusy, setActionBusy] = useState(false);
  const [latestSnapshot, setLatestSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [forgedPlanet, setForgedPlanet] = useState<ArchivedPlanetRecord | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stepRef = useRef(flow.step);
  stepRef.current = flow.step;

  useEffect(() => {
    if (open) {
      setFlow(initialFlow);
      setActionBusy(false);
      setLatestSnapshot(null);
      setForgedPlanet(null);
    }
  }, [open, initialFlow]);

  const handleSkip = useCallback(() => {
    if (flow.step === 'account') {
      onContinueWithoutAccount?.();
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'continue-without-account' }));
      return;
    }
    if (needsAccount && (flow.step === 'consent' || flow.step === 'tools-confirm')) {
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'skip-binding' }));
      return;
    }
    if (flow.step !== 'memory-offer') onSkip();
  }, [flow.step, needsAccount, onContinueWithoutAccount, onSkip]);

  // 账号步骤的跳过仍保留手动出发一步
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionBusy && !accountBusy && !accountAuthenticated) {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actionBusy, accountBusy, accountAuthenticated, handleSkip]);

  // 左侧放大锐利像素小机器人演出（无外框，5x 整数像素缩放）
  useEffect(() => {
    if (!open) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let startTs = 0;
    let disposed = false;

    const drawFrame = (elapsedSec: number) => {
      ctx.clearRect(0, 0, ROBOT_CANVAS_W, ROBOT_CANVAS_H);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.floor(ROBOT_CANVAS_W / 2);
      const groundY = ROBOT_CANVAS_H - 20;
      const step = stepRef.current;

      let row: RobotAnimRow = 4;
      let frameIdx = 0;
      let liftY = 0;

      if (reducedMotion) {
        row = 4;
        frameIdx = 0;
        liftY = 0;
      } else if (step === 'consent') {
        row = 4;
        frameIdx = Math.floor(elapsedSec * 3.2) % 2;
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 2);
      } else if (step === 'scanning') {
        row = 2;
        frameIdx = Math.floor(elapsedSec * 7.5) % 4;
        liftY = Math.round(8 + Math.sin(elapsedSec * 4.5) * 4);
      } else if (step === 'tools-confirm' || step === 'memory-offer' || step === 'account') {
        row = 0;
        frameIdx = Math.floor(elapsedSec * 3.5) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.4) * 2);
      } else {
        // ready：开心跳跃激活
        row = 4;
        frameIdx = Math.floor(elapsedSec * 6.5) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 5.2)) * 10);
      }

      const shadowShrink = Math.min(8, Math.floor(liftY * 0.7));
      const shadowW = 54 - shadowShrink * 2;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.56)';
      ctx.fillRect(Math.round(cx - shadowW / 2) + 4, groundY - 2, Math.max(16, shadowW - 8), 8);
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY, Math.max(24, shadowW), 4);

      if (!reducedMotion && (step === 'scanning' || step === 'ready')) {
        const ringColor = step === 'ready' ? '#ffdb92' : '#7ef3ff';
        ctx.fillStyle = ringColor;
        for (let i = 0; i < 6; i++) {
          const ang = elapsedSec * 2.6 + (i * Math.PI) / 3;
          const rx = cx + Math.round(Math.cos(ang) * 52);
          const ry = groundY - 44 - liftY + Math.round(Math.sin(ang) * 22);
          ctx.fillRect(rx, ry, 3, 3);
        }
      }

      drawRobotSprite2D(ctx, row, frameIdx, cx, groundY - 4 - liftY, 5, {
        outlineColor: '#090e1c',
        emissiveGlow: true,
      });
    };

    if (reducedMotion) {
      drawFrame(0);
      return;
    }

    const loop = (ts: number) => {
      if (disposed) return;
      if (!startTs) startTs = ts;
      const elapsedSec = Math.max(0, (ts - startTs) / 1000);
      drawFrame(elapsedSec);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const handleAuthorizeAndScan = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setFlow((prev) => reduceRobotBindingState(prev, { type: 'start-scan' }));

    // 公开 Demo 态不扫描本机日志，演示亮出代表性工具列表
    if (publicDemo) {
      await new Promise((r) => window.setTimeout(r, 650));
      setActionBusy(false);
      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'scan-done',
          detectedTools: ['claude-code', 'codex', 'antigravity'],
          offer: null,
        }),
      );
      return;
    }

    try {
      const [syncRes, memRes] = await Promise.all([
        fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: 30, intent: 'binding' }),
          signal: AbortSignal.timeout(8000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch('/api/galaxy/memory', {
          cache: 'no-store',
          signal: AbortSignal.timeout(6000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      let detectedTools: CollectorToolId[] = [];
      if (syncRes && typeof syncRes === 'object') {
        if ('snapshot' in syncRes && syncRes.snapshot) {
          const snap = syncRes.snapshot as PlanetSnapshotResponse;
          setLatestSnapshot(snap);
          if (Array.isArray(snap.usageInsights?.detectedTools)) {
            detectedTools = snap.usageInsights.detectedTools;
          }
        }
        if (
          detectedTools.length === 0 &&
          'usageInsights' in syncRes &&
          syncRes.usageInsights &&
          Array.isArray((syncRes.usageInsights as { detectedTools?: CollectorToolId[] }).detectedTools)
        ) {
          detectedTools = (syncRes.usageInsights as { detectedTools: CollectorToolId[] }).detectedTools;
        }
      }

      const offer: RobotMemoryOffer | null =
        memRes && typeof memRes === 'object' && memRes.eligible
          ? {
              eligible: true,
              pastDays: Number(memRes.pastDays) || 0,
              totalTokens: Number(memRes.totalTokens) || 0,
              earliestDate: typeof memRes.earliestDate === 'string' ? memRes.earliestDate : null,
              latestDate: typeof memRes.latestDate === 'string' ? memRes.latestDate : null,
            }
          : null;

      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'scan-done',
          detectedTools,
          offer,
        }),
      );
    } catch {
      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'scan-done',
          detectedTools: [],
          offer: null,
        }),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmTools = () => {
    if (!publicDemo && typeof window !== 'undefined') {
      saveEnabledTools(window.localStorage, flow.selectedTools);
    }
    setFlow((prev) => reduceRobotBindingState(prev, { type: 'confirm-tools', needsAccount }));
  };

  const handleForgeMemory = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forge' }),
      });
      const data = (await res.json().catch(() => null)) as {
        memoryPlanet?: ArchivedPlanetRecord | null;
        snapshot?: PlanetSnapshotResponse | null;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data?.snapshot) setLatestSnapshot(data.snapshot);
      if (data?.memoryPlanet) setForgedPlanet(data.memoryPlanet);
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-forged', needsAccount }));
    } catch (err) {
      setFlow((prev) =>
        reduceRobotBindingState(prev, {
          type: 'error',
          message: err instanceof Error ? err.message : '生成零号回忆星失败，请重试',
        }),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSkipMemory = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/galaxy/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'skip' }),
      });
      const data = (await res.json().catch(() => null)) as {
        snapshot?: PlanetSnapshotResponse | null;
      } | null;
      if (res.ok && data?.snapshot) setLatestSnapshot(data.snapshot);
    } catch {
      // ignore non-blocking skip errors
    } finally {
      setActionBusy(false);
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-skipped', needsAccount }));
    }
  };

  const detectedCatalogItems = BINDABLE_TOOLS_CATALOG.filter((item) =>
    flow.detectedTools.includes(item.id),
  );
  const selectedToolLabels = flow.selectedTools.map(getToolDisplayLabel);

  return (
    <div
      data-testid="robot-binding-stage"
      data-binding-step={flow.step}
      role="dialog"
      aria-modal="true"
      aria-label="小机器人首次绑定与授权"
      className="fixed inset-0 z-[115] flex h-dvh w-screen flex-col items-center justify-between overflow-y-auto bg-[#13192b] px-5 py-6 text-[#f5efe0] select-none sm:px-10 sm:py-8"
    >
      {/* 全屏极稀疏柔和像素星点 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {BG_STARS.map((star, idx) => (
          <span
            key={idx}
            className="absolute block"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              backgroundColor: star.color,
              opacity: star.opacity,
            }}
          />
        ))}
      </div>

      {/* 顶部：仅右上角极低调跳过 */}
      <header className="relative z-10 flex w-full max-w-[880px] shrink-0 items-center justify-between">
        <div>{journeySound && <AmbientSoundControl biome="starlight" isDark compact journey />}</div>
        <button
          type="button"
          data-testid="robot-binding-skip"
          disabled={actionBusy || accountBusy || accountAuthenticated || flow.step === 'memory-offer'}
          onClick={handleSkip}
          className="min-h-9 cursor-pointer px-2 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
        >
          跳过
        </button>
      </header>

      {/* 主体：彻底无框的左机器人 + 右轻盈对话提示区 */}
      <main className="relative z-10 flex w-full max-w-[820px] flex-1 flex-col items-center justify-center gap-8 py-4 md:flex-row md:gap-12">
        {/* 左侧：放大锐利的灵屿像素小机器人 */}
        <div className="flex shrink-0 flex-col items-center">
          <canvas
            ref={canvasRef}
            width={ROBOT_CANVAS_W}
            height={ROBOT_CANVAS_H}
            aria-hidden="true"
            className="block [image-rendering:pixelated]"
            style={{ width: '144px', height: '144px' }}
          />
        </div>

        {/* 右侧：干净无外框的像素对话区 */}
        <section className="flex w-full max-w-[500px] flex-col items-center text-center md:items-start md:text-left">
          {forgedPlanet && (flow.step === 'account' || flow.step === 'ready') && (
            <div className="mb-4 w-full">
              <MemoryPlanetArchiveReceipt planetName={forgedPlanet.planetName} />
            </div>
          )}
          {flow.step === 'consent' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                欢迎来到灵屿，我是你的小机器人管家。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                {publicDemo ? '你也可以体验工具绑定，演示不会扫描本机。' : '请阅读以下事项，并授权我采集本机 Token 读取权限：'}
              </p>
              <ol className="mt-5 space-y-3 text-left text-sm leading-relaxed text-[#d9e2f3]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#ffdb92]" aria-hidden="true" />
                  <span>
                    只采集本地 AI 编程工具（Claude Code / Codex / Antigravity / WorkBuddy / Gemini CLI / OpenCode / Cline）的 Token 数量；
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#7ef3ff]" aria-hidden="true" />
                  <span>绝不读取、绝不上传任何代码文件与对话原文。</span>
                </li>
              </ol>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="robot-binding-confirm"
                  disabled={actionBusy}
                  onClick={() => void handleAuthorizeAndScan()}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60"
                >
                  {publicDemo ? '体验工具绑定' : '授权并扫描本机工具'}
                </button>
              </div>
            </>
          )}

          {flow.step === 'scanning' && (
            <>
              <h1 className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                {publicDemo ? '正在准备工具绑定演示…' : '正在扫描本机 AI 编程工具…'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                {publicDemo ? '本次体验使用示例工具，未读取本机。' : '正在读取本机工具的用量统计，请稍候。'}
              </p>
            </>
          )}

          {flow.step === 'tools-confirm' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                {publicDemo ? '选择你关注的 AI 编程工具' : detectedCatalogItems.length > 0
                  ? `已在本机发现 ${detectedCatalogItems.length} 个 AI 编程工具`
                  : '暂未检测到已安装的 AI 编程工具'}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#b4c4e0]">
                {publicDemo ? '以下是示例工具，未扫描本机。勾选仅记录工具偏好。' : detectedCatalogItems.length > 0
                  ? '名单来自当前设备的工具目录。勾选你希望统计有效 Token 用量的工具。'
                  : '后续你安装并开始使用 Claude Code、Codex、Antigravity、Gemini CLI、OpenCode 或 Cline 后，我会自动发现并统计。'}
              </p>

              {detectedCatalogItems.length > 0 && (
                <div
                  data-testid="robot-detected-tools-list"
                  className="mt-5 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2"
                >
                  {detectedCatalogItems.map((tool) => {
                    const checked = flow.selectedTools.includes(tool.id);
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        data-testid={`robot-tool-item-${tool.id}`}
                        onClick={() =>
                          setFlow((prev) =>
                            reduceRobotBindingState(prev, { type: 'toggle-tool', tool: tool.id }),
                          )
                        }
                        className={`flex cursor-pointer items-center justify-between gap-2 border-2 px-3 py-2.5 text-left transition ${
                          checked
                            ? 'border-[#ffdb92] bg-[#1a2540] text-[#f5efe0]'
                            : 'border-[#2f3d5f] bg-[#12192c] text-[#8fa3c7] hover:border-[#4b5f8c]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={`flex h-4 w-4 shrink-0 items-center justify-center border text-[10px] font-bold ${
                              checked
                                ? 'border-[#ffdb92] bg-[#ffdb92] text-[#13192b]'
                                : 'border-[#5a6d96] bg-transparent text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold sm:text-sm">{tool.label}</div>
                            <div className="truncate text-[11px] text-[#8fa3c7]">{tool.hint}</div>
                          </div>
                        </div>
                        <span className="shrink-0 border border-[#52d18c]/65 bg-[#10261b] px-1.5 py-0.5 text-[10px] font-semibold text-[#7ff0a9]">
                          {publicDemo ? '演示' : '已发现'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="robot-tools-confirm-btn"
                  onClick={handleConfirmTools}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                >
                  确认绑定
                </button>
              </div>
            </>
          )}

          {flow.step === 'memory-offer' && flow.offer && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                已读取到你前 {flow.offer.pastDays} 天的记录，可以生成你的「零号回忆星」供观赏和游览。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                可将零号回忆星存入「我的星系」。你的第一颗正式星球仍会从今天开始养成。
              </p>
              {flow.error && (
                <p role="alert" className="mt-3 text-xs text-[#ff9ea8]">
                  {flow.error}
                </p>
              )}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <button
                  type="button"
                  data-testid="robot-memory-forge"
                  disabled={actionBusy}
                  onClick={() => void handleForgeMemory()}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-60"
                >
                  {actionBusy ? '正在整理回忆星…' : '将零号回忆星入库'}
                </button>
                <button
                  type="button"
                  data-testid="robot-memory-skip"
                  disabled={actionBusy}
                  onClick={() => void handleSkipMemory()}
                  className="cursor-pointer border-2 border-[#39486d] bg-transparent px-4 py-2.5 text-sm font-medium text-[#b4c4e0] transition hover:border-[#8fa3c7] hover:text-[#f5efe0] disabled:opacity-60"
                >
                  暂不使用，从今天开始
                </button>
              </div>
            </>
          )}

          {flow.step === 'account' && (
            <section aria-labelledby="robot-account-title" className="w-full">
              <h1 id="robot-account-title" className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                新建账号
              </h1>
              {accountForm ? (
                <div className="mt-3 text-left">{accountForm}</div>
              ) : (
                <p role={onAccountAuth ? undefined : 'status'} className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                  {onAccountAuth
                    ? '用邮箱新建灵屿账号，即可保存你的星球。已有账号也可以直接登录。'
                    : '此环境未连接云端账号服务，暂不可新建账号或登录。你可以继续前往寻星。'}
                </p>
              )}
              {!accountForm && onAccountAuth && (
                <div className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
                  <button type="button" data-testid="robot-account-register" onClick={() => onAccountAuth('register', flow.selectedTools)} className="min-h-11 cursor-pointer border border-[#ffdb92] bg-[#ffdb92] px-4 text-sm font-bold text-[#1a140d] hover:brightness-105">
                    新建账号
                  </button>
                  <button type="button" data-testid="robot-account-login" onClick={() => onAccountAuth('login', flow.selectedTools)} className="min-h-11 cursor-pointer border border-[#4a5d87] px-4 text-sm font-bold text-[#d9e2f3] hover:border-[#ffdb92]">
                    登录已有账号
                  </button>
                </div>
              )}
              {!accountAuthenticated && (
                <button type="button" data-testid="robot-account-continue" disabled={accountBusy} onClick={handleSkip} className="mt-3 min-h-11 cursor-pointer px-2 text-sm text-[#b4c4e0] underline underline-offset-4 hover:text-[#f5efe0] disabled:opacity-45">
                  {publicDemo ? '继续体验' : '稍后再建账号'}
                </button>
              )}
            </section>
          )}

          {flow.step === 'ready' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#ffdb92] sm:text-2xl">
                {resumedToolPreferences
                  ? '账号已连接，准备出发'
                  : publicDemo ? '工具绑定体验已完成' : '小机器人已绑定成功！'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                {resumedToolPreferences
                  ? '你的工具选择已保留。准备好了，就去挑选第一颗星球。'
                  : publicDemo ? '准备好了，就去挑选第一颗星球。' : selectedToolLabels.length > 0
                  ? `已为你绑定 ${selectedToolLabels.join('、')}。准备好了，带你去星海挑选你的第一颗星球。`
                  : '后续写代码时我会自动为你发现工具并统计有效 Token 数字。准备好了，带你去星海挑选你的第一颗星球。'}
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  data-testid="robot-binding-proceed"
                  onClick={() =>
                    onComplete({
                      snapshot: latestSnapshot,
                      forgedMemoryPlanet: forgedPlanet,
                    })
                  }
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px]"
                >
                  出发去寻星
                </button>
              </div>
            </>
          )}
        </section>
      </main>

      {/* 底部对称留白 */}
      <div className="h-6 shrink-0" aria-hidden="true" />
    </div>
  );
}
