'use client';

import React, { useEffect, useRef, useState } from 'react';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';
import type { ArchivedPlanetRecord, PlanetSnapshotResponse } from '@/server/store';
import {
  INITIAL_ROBOT_BINDING_STATE,
  reduceRobotBindingState,
  type RobotBindingFlowState,
  type RobotMemoryOffer,
} from '@/lib/robotBinding';

export interface RobotBindingStageProps {
  open: boolean;
  publicDemo?: boolean;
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
  publicDemo = false,
  onComplete,
  onSkip,
}: RobotBindingStageProps) {
  const [flow, setFlow] = useState<RobotBindingFlowState>(INITIAL_ROBOT_BINDING_STATE);
  const [actionBusy, setActionBusy] = useState(false);
  const [latestSnapshot, setLatestSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [forgedPlanet, setForgedPlanet] = useState<ArchivedPlanetRecord | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stepRef = useRef(flow.step);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  stepRef.current = flow.step;

  useEffect(() => {
    if (open) {
      setFlow(INITIAL_ROBOT_BINDING_STATE);
      setActionBusy(false);
      setLatestSnapshot(null);
      setForgedPlanet(null);
    }
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [open]);

  // 键盘 Escape 快速跳过
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionBusy) {
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actionBusy, onSkip]);

  // 左侧放大锐利像素小机器人演出（无外框，4x~5x 整数像素缩放）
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
        // 问候挥手
        row = 4;
        frameIdx = Math.floor(elapsedSec * 3.2) % 2;
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 2);
      } else if (step === 'scanning') {
        // 推进器轻浮扫描激活
        row = 2;
        frameIdx = Math.floor(elapsedSec * 7.5) % 4;
        liftY = Math.round(8 + Math.sin(elapsedSec * 4.5) * 4);
      } else if (step === 'memory-offer') {
        // 轻快待机眨眼
        row = 0;
        frameIdx = Math.floor(elapsedSec * 3.5) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.4) * 2);
      } else {
        // ready：开心跳跃激活
        row = 4;
        frameIdx = Math.floor(elapsedSec * 6.5) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 5.2)) * 10);
      }

      // 脚下柔和深空投影
      const shadowShrink = Math.min(8, Math.floor(liftY * 0.7));
      const shadowW = 54 - shadowShrink * 2;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.56)';
      ctx.fillRect(Math.round(cx - shadowW / 2) + 4, groundY - 2, Math.max(16, shadowW - 8), 8);
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY, Math.max(24, shadowW), 4);

      // 扫描/激活态的柔和像素光环粒子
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

  // Step 4 (ready)：短暂停留 950ms 展示开心带路后平滑自动进入全屏星海寻星（用户也可点击按钮立刻进入）
  useEffect(() => {
    if (!open || flow.step !== 'ready') return;
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      onComplete({
        snapshot: latestSnapshot,
        forgedMemoryPlanet: forgedPlanet,
      });
    }, 950);
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [open, flow.step, latestSnapshot, forgedPlanet, onComplete]);

  if (!open) return null;

  const handleConfirmBind = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setFlow((prev) => reduceRobotBindingState(prev, { type: 'confirm' }));

    // 公开 Demo 态不扫描本机日志，演出 700ms 激活态后直接进入寻星
    if (publicDemo) {
      await new Promise((r) => window.setTimeout(r, 700));
      setActionBusy(false);
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'scan-done', offer: null }));
      return;
    }

    try {
      const [syncRes, memRes] = await Promise.all([
        fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: 30 }),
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

      if (syncRes && typeof syncRes === 'object' && 'snapshot' in syncRes && syncRes.snapshot) {
        setLatestSnapshot(syncRes.snapshot as PlanetSnapshotResponse);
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

      setFlow((prev) => reduceRobotBindingState(prev, { type: 'scan-done', offer }));
    } catch {
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'scan-done', offer: null }));
    } finally {
      setActionBusy(false);
    }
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
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-forged' }));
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
      setFlow((prev) => reduceRobotBindingState(prev, { type: 'memory-skipped' }));
    }
  };

  return (
    <div
      data-testid="robot-binding-stage"
      data-binding-step={flow.step}
      role="dialog"
      aria-modal="true"
      aria-label="小机器人首次绑定与授权"
      className="fixed inset-0 z-[115] flex h-dvh w-screen flex-col items-center justify-between overflow-hidden bg-[#13192b] px-5 py-6 text-[#f5efe0] select-none sm:px-10 sm:py-8"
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
      <header className="relative z-10 flex w-full max-w-[880px] shrink-0 items-center justify-end">
        <button
          type="button"
          data-testid="robot-binding-skip"
          disabled={actionBusy}
          onClick={onSkip}
          className="min-h-9 cursor-pointer px-2 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
        >
          跳过
        </button>
      </header>

      {/* 主体：彻底无框的左机器人 + 右轻盈对话提示区 */}
      <main className="relative z-10 flex w-full max-w-[780px] flex-1 flex-col items-center justify-center gap-8 md:flex-row md:gap-12">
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
        <section className="flex max-w-[480px] flex-col items-center text-center md:items-start md:text-left">
          {flow.step === 'consent' && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                欢迎来到灵屿，我是你的绑定小机器人。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                请阅读以下事项，并授权我采集本机 Token 读取权限：
              </p>
              <ol className="mt-5 space-y-3 text-left text-sm leading-relaxed text-[#d9e2f3]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#ffdb92]" aria-hidden="true" />
                  <span>
                    只采集本地 AI 编程工具（Claude Code / Codex / Antigravity / Gemini CLI / OpenCode / Cline）的 Token 数量；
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
                  onClick={() => void handleConfirmBind()}
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-6 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60"
                >
                  确认并绑定
                </button>
              </div>
            </>
          )}

          {flow.step === 'scanning' && (
            <>
              <h1 className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                正在激活并核对本机记录…
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                我正在安全扫描本机 AI 编程工具的用量统计，只计有效 Token 数字，请稍候。
              </p>
            </>
          )}

          {flow.step === 'memory-offer' && flow.offer && (
            <>
              <h1 className="text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] sm:text-2xl">
                已读取到你前 {flow.offer.pastDays} 天的记录，可以生成你的「零号回忆星」供观赏和游览。
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                是否收入你的星系？零号回忆星会单独收藏在星系中，不影响今天开启你的第一颗正式星球。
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
                  {actionBusy ? '正在凝结…' : '收入零号回忆星'}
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

          {flow.step === 'ready' && (
            <>
              <h1 className="text-xl font-semibold tracking-wide text-[#ffdb92] sm:text-2xl">
                {flow.forgedMemory
                  ? '零号回忆星已收入星系，出发去寻你的第一颗星！'
                  : '绑定已完成，准备去星海寻找你的第一颗星球！'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0]">
                正在为你展开深空星海…
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  data-testid="robot-binding-proceed"
                  onClick={() =>
                    onComplete({
                      snapshot: latestSnapshot,
                      forgedMemoryPlanet: forgedPlanet,
                    })
                  }
                  className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16]"
                >
                  进入星海寻星
                </button>
              </div>
            </>
          )}
        </section>
      </main>

      {/* 底部对称留白 */}
      <div className="h-8 shrink-0" aria-hidden="true" />
    </div>
  );
}
