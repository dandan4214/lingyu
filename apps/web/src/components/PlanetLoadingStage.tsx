'use client';

import React, { useEffect, useRef } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';

export interface PlanetLoadingStageProps {
  label?: string;
  detail?: string;
  isDark?: boolean;
  compact?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  secondaryActions?: React.ReactNode;
  className?: string;
}

/**
 * 轻盈通透的像素小机器人加载与失败重试舞台：
 * - 无厚重套娃方框，自然融入当前日/夜主题背景；
 * - 中央展示灵屿同源 16×16 像素小机器人多帧演出（欢快小跑 / 轻浮推进 / 开心挥手）+ 脚下柔和像素影子；
 * - 下方柔和中文提示 + 6 颗像素点正弦波浪轻盈起伏；
 * - 卸载时严格清理 requestAnimationFrame。
 */
export function PlanetLoadingStage({
  label = '正在同步你的星球',
  detail,
  isDark = false,
  compact = false,
  error = null,
  onRetry,
  retryLabel = '重新加载',
  retrying = false,
  secondaryActions,
  className = '',
}: PlanetLoadingStageProps) {
  const isError = Boolean(error);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const spriteScale = compact ? 3 : 4; // compact: 48px, normal: 64px
  const canvasW = compact ? 76 : 108;
  const canvasH = compact ? 68 : 92;

  useEffect(() => {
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
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.floor(canvasW / 2);
      const groundY = canvasH - (compact ? 10 : 12);
      const outline = isDark ? '#090e1c' : '#2c2520';

      let row: RobotAnimRow = 1;
      let frameIdx = 0;
      let liftY = 0;
      let driftX = 0;
      let flipX = false;

      if (isError) {
        // 失败态：小机器人停下来待机眨眼，头顶飘一枚柔和像素提示泡
        row = 0;
        frameIdx = Math.floor(elapsedSec * 2) % 4;
        liftY = 0;
      } else if (reducedMotion) {
        row = 4;
        frameIdx = 0;
      } else {
        // 6.4 秒轻快循环：欢快小跑 (3.0s) → 开心挥手 (1.4s) → 推进器轻浮 (2.0s)
        const cycle = elapsedSec % 6.4;
        if (cycle < 3.0) {
          row = 1;
          frameIdx = Math.floor(cycle * 6.5) % 4;
          driftX = Math.round(Math.sin((cycle / 3.0) * Math.PI * 2) * (compact ? 4 : 6));
          flipX = Math.cos((cycle / 3.0) * Math.PI * 2) < 0;
          liftY = frameIdx % 2 === 1 ? 2 : 0;
        } else if (cycle < 4.4) {
          row = 4;
          frameIdx = Math.floor((cycle - 3.0) * 4.2) % 2;
          liftY = frameIdx === 0 ? 4 : 0;
        } else {
          row = 2;
          const t = cycle - 4.4;
          frameIdx = Math.floor(t * 6) % 4;
          liftY = Math.round(4 + Math.sin(t * Math.PI * 2.5) * 3);
        }
      }

      // 脚下柔和像素椭圆影子（随腾空高度微妙收缩）
      const shadowShrink = Math.min(4, Math.floor(liftY * 0.6));
      const shadowW = (compact ? 26 : 36) - shadowShrink * 2;
      const shadowH = compact ? 5 : 6;
      const sx = cx + driftX;
      ctx.fillStyle = isDark ? 'rgba(4, 7, 15, 0.52)' : 'rgba(44, 37, 32, 0.16)';
      ctx.fillRect(Math.round(sx - shadowW / 2) + 3, groundY - 2, Math.max(8, shadowW - 6), shadowH);
      ctx.fillRect(Math.round(sx - shadowW / 2), groundY - 1, Math.max(12, shadowW), shadowH - 2);

      // 绘制灵屿同源 16×16 像素小机器人
      drawRobotSprite2D(
        ctx,
        row,
        frameIdx,
        sx,
        groundY - 2 - liftY,
        spriteScale,
        {
          flipX,
          outlineColor: outline,
          emissiveGlow: isDark && !isError,
        },
      );

      // 失败态在天线右上绘制极简像素「!」气泡
      if (isError) {
        const bx = sx + (compact ? 14 : 20);
        const by = groundY - (compact ? 48 : 66) + Math.round(Math.sin(elapsedSec * 3.5) * 1.5);
        const px = compact ? 2 : 3;
        ctx.fillStyle = outline;
        ctx.fillRect(bx - px, by - px, px * 5, px * 7);
        ctx.fillStyle = '#e05d5d';
        ctx.fillRect(bx, by, px * 3, px * 5);
        ctx.fillStyle = '#fff8ee';
        ctx.fillRect(bx + px, by + px * 0.5, px, px * 2.5);
        ctx.fillRect(bx + px, by + px * 3.8, px, px);
      } else if (!reducedMotion && row === 4) {
        // 开心挥手时偶尔闪两颗极小像素星芒
        const sparkleOn = Math.floor(elapsedSec * 5) % 2 === 0;
        if (sparkleOn) {
          const sp = compact ? 2 : 3;
          ctx.fillStyle = isDark ? '#ffe47a' : '#e09b2d';
          const lx = sx - (compact ? 24 : 34);
          const ly = groundY - (compact ? 38 : 52);
          ctx.fillRect(lx, ly - sp, sp, sp * 3);
          ctx.fillRect(lx - sp, ly, sp * 3, sp);
        }
      }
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
  }, [canvasW, canvasH, compact, isDark, isError, spriteScale]);

  const titleColor = isDark ? 'text-[#f3ecda]' : 'text-[#2c2520]';
  const subTextColor = isDark ? 'text-[#9eb0cf]' : 'text-[#6b5e51]';
  const dotColor = isDark ? '#7ef3ff' : '#d98a2b';
  const dotAltColor = isDark ? '#ffe47a' : '#2c2520';

  const cleanLabel = label.replace(/[…\.]+$/u, '');

  return (
    <div
      data-testid="planet-loading-stage"
      data-stage-status={isError ? 'error' : 'loading'}
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={`flex w-full items-center justify-center ${compact ? 'px-2 py-3' : 'px-4 py-6'} ${className}`}
    >
      <style>{`
        @keyframes lyWaveDot {
          0%, 100% {
            transform: translateY(0px);
            opacity: 0.45;
          }
          35% {
            transform: translateY(-6px);
            opacity: 1;
          }
          65% {
            transform: translateY(1px);
            opacity: 0.65;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-wave-dot {
            animation: none !important;
            opacity: 0.85 !important;
          }
        }
      `}</style>

      <div
        className={`flex flex-col items-center text-center ${
          compact ? 'max-w-[260px] gap-2' : 'max-w-[340px] gap-3'
        }`}
      >
        {/* 灵屿同源像素小机器人演出舞台（透明融入当前日/夜主题） */}
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          aria-hidden="true"
          className="block select-none"
          style={{
            width: `${canvasW}px`,
            height: `${canvasH}px`,
            imageRendering: 'pixelated',
          }}
        />

        {/* 清晰柔和的中文提示 */}
        <div className="flex flex-col items-center gap-1">
          <p className={`font-semibold tracking-wide ${titleColor} ${compact ? 'text-xs' : 'text-[15px]'}`}>
            {isError ? error : cleanLabel}
          </p>
          {!isError && detail && (
            <p className={`text-xs leading-relaxed ${subTextColor}`}>{detail}</p>
          )}
        </div>

        {/* 加载态：6 颗像素点依次正弦波浪轻盈起伏；失败态：硬边像素重新加载按钮 + 退路操作 */}
        {isError ? (
          <div className="mt-1 flex flex-col items-center gap-2.5">
            {onRetry && (
              <button
                type="button"
                disabled={retrying}
                onClick={onRetry}
                className={`${
                  isDark ? 'px-btn-deck-active' : 'px-btn-stamp'
                } flex cursor-pointer items-center gap-1.5 px-4 py-1.5 text-xs font-bold disabled:opacity-60`}
              >
                <PixelIcon name="sync" size={12} />
                <span>{retrying ? '正在加载…' : retryLabel}</span>
              </button>
            )}
            {secondaryActions && (
              <div className="flex flex-wrap items-center justify-center gap-3">{secondaryActions}</div>
            )}
          </div>
        ) : (
          <div
            data-testid="planet-loading-dots"
            className="flex items-center justify-center gap-2 pt-1"
            aria-hidden="true"
          >
            {Array.from({ length: 6 }, (_, idx) => (
              <span
                key={idx}
                className="ly-wave-dot inline-block"
                style={{
                  width: compact ? '5px' : '6px',
                  height: compact ? '5px' : '6px',
                  backgroundColor: idx % 2 === 0 ? dotColor : dotAltColor,
                  boxShadow: isDark
                    ? '1px 1px 0 rgba(5, 8, 16, 0.75)'
                    : '1px 1px 0 rgba(44, 37, 32, 0.28)',
                  animation: `lyWaveDot 1.35s ease-in-out ${(idx * 0.13).toFixed(2)}s infinite`,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 桌宠微缩自转星球态（mini）专用的 56px 极简像素加载/错误脉冲圆环，绝不渲染假星球。
 */
export function MiniOrbitLoadingRing({
  error = false,
  onRetry,
}: {
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div
      data-testid="mini-orbit-loading-ring"
      data-stage-status={error ? 'error' : 'loading'}
      onClick={error ? onRetry : undefined}
      className={`relative flex h-[56px] w-[56px] items-center justify-center border-2 border-[#080b12] bg-[#0e1420] shadow-[3px_3px_0_rgba(0,0,0,0.45)] ${
        error && onRetry ? 'cursor-pointer hover:brightness-110' : ''
      }`}
    >
      <style>{`
        @keyframes lyMiniPulse {
          0%, 100% { opacity: 0.4; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-mini-pulse { animation: none !important; }
        }
      `}</style>
      <svg width="36" height="36" viewBox="0 0 18 18" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="6" y="2" width="6" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="4" y="3" width="2" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="12" y="3" width="2" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="2" y="6" width="1" height="6" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="15" y="6" width="1" height="6" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="4" y="14" width="2" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="12" y="14" width="2" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        <rect x="6" y="15" width="6" height="1" fill={error ? '#e05d5d' : '#41567d'} />
        {error ? (
          <>
            <rect x="8" y="5" width="2" height="5" fill="#ebb043" />
            <rect x="8" y="11" width="2" height="2" fill="#e05d5d" />
          </>
        ) : (
          <rect
            x="7"
            y="7"
            width="4"
            height="4"
            fill="#7ef3ff"
            className="ly-mini-pulse"
            style={{ animation: 'lyMiniPulse 1.1s steps(2) infinite' }}
          />
        )}
      </svg>
    </div>
  );
}
