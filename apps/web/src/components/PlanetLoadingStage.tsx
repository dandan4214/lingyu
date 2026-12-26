'use client';

import React from 'react';
import { PixelIcon } from '@/components/PixelIcons';

export interface PlanetLoadingStageProps {
  label?: string;
  detail?: string;
  isDark?: boolean;
  compact?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  className?: string;
}

/**
 * 统一像素风加载等候与失败重试舞台：
 * - 延续灵屿暖米白 SNES / 深靛蓝观星机视觉体系；
 * - 加载态展示克制的深空像素星轨脉冲，绝不渲染任何假星球；
 * - 失败态展示清晰中文说明与硬边像素「重试」按钮。
 */
export function PlanetLoadingStage({
  label = '正在同步你的星球…',
  detail,
  isDark = false,
  compact = false,
  error = null,
  onRetry,
  retryLabel = '重试',
  retrying = false,
  className = '',
}: PlanetLoadingStageProps) {
  const isError = Boolean(error);
  const frameClass = isDark
    ? 'border-[3px] border-[#090d16] bg-[#1b2437] text-[#f3ecda] shadow-[inset_2px_2px_0_#314366,inset_-2px_-2px_0_#101624,5px_5px_0_#070a12]'
    : 'border-[3px] border-[#2c2520] bg-[#faf6ea] text-[#2c2520] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#dfd6bf,5px_5px_0_#2c2520]';

  const screenClass = isDark
    ? 'border-2 border-[#080c14] bg-[#0e1420] shadow-[inset_2px_2px_0_rgba(0,0,0,0.55)]'
    : 'border-2 border-[#2c2520] bg-[#141c2c] shadow-[inset_2px_2px_0_rgba(0,0,0,0.48)]';

  const subTextClass = isDark ? 'text-[#9eb0cf]' : 'text-[#6b5e51]';
  const badgeBg = isError
    ? 'bg-[#e05d5d] text-[#fff8f0]'
    : 'bg-[#ebb043] text-[#1e1610]';

  return (
    <div
      data-testid="planet-loading-stage"
      data-stage-status={isError ? 'error' : 'loading'}
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={`flex w-full items-center justify-center ${compact ? 'p-2' : 'p-4'} ${className}`}
    >
      <style>{`
        @keyframes lyOrbitBlink {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 1; }
        }
        @keyframes lyOrbitSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes lyBarStep {
          0% { opacity: 0.25; }
          40% { opacity: 1; }
          100% { opacity: 0.25; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-orbit-spin, .ly-orbit-blink, .ly-bar-step {
            animation: none !important;
          }
        }
      `}</style>

      <div
        className={`relative flex flex-col items-center text-center ${frameClass} ${
          compact ? 'w-full max-w-[280px] gap-2.5 p-3.5' : 'w-full max-w-[360px] gap-3.5 px-6 py-5'
        }`}
      >
        {/* 四角极简像素螺丝钉 */}
        <span
          className={`pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 ${isDark ? 'bg-[#314366]' : 'bg-[#cfc5ab]'}`}
          aria-hidden="true"
        />
        <span
          className={`pointer-events-none absolute top-1.5 right-1.5 h-1.5 w-1.5 ${isDark ? 'bg-[#314366]' : 'bg-[#cfc5ab]'}`}
          aria-hidden="true"
        />
        <span
          className={`pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 ${isDark ? 'bg-[#314366]' : 'bg-[#cfc5ab]'}`}
          aria-hidden="true"
        />
        <span
          className={`pointer-events-none absolute right-1.5 bottom-1.5 h-1.5 w-1.5 ${isDark ? 'bg-[#314366]' : 'bg-[#cfc5ab]'}`}
          aria-hidden="true"
        />

        {/* 顶部像素铭牌 */}
        <div className="flex items-center gap-2">
          <span
            className={`font-pixel-en border-2 border-[#080b12] px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${badgeBg}`}
          >
            {isError ? 'SIGNAL LOST' : 'ORBIT SYNC'}
          </span>
          <span
            className={`inline-block h-2 w-2 border border-[#080b12] ${
              isError ? 'bg-[#e05d5d]' : 'ly-orbit-blink bg-[#5be37d]'
            }`}
            style={!isError ? { animation: 'lyOrbitBlink 1.2s steps(2) infinite' } : undefined}
          />
        </div>

        {/* 深空像素观测窗：加载态显示像素星轨脉冲，失败态显示像素信号中断图标，绝不绘制假星球 */}
        <div
          className={`relative flex items-center justify-center ${screenClass} ${
            compact ? 'h-16 w-16' : 'h-24 w-24'
          }`}
        >
          <span className="pointer-events-none absolute top-1 left-1 h-2 w-2 border-t-2 border-l-2 border-[#ebb043]/60" />
          <span className="pointer-events-none absolute top-1 right-1 h-2 w-2 border-t-2 border-r-2 border-[#ebb043]/60" />
          <span className="pointer-events-none absolute bottom-1 left-1 h-2 w-2 border-b-2 border-l-2 border-[#ebb043]/60" />
          <span className="pointer-events-none absolute right-1 bottom-1 h-2 w-2 border-r-2 border-b-2 border-[#ebb043]/60" />

          {isError ? (
            <svg
              width={compact ? 36 : 48}
              height={compact ? 36 : 48}
              viewBox="0 0 24 24"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              {/* 外围断开星轨 */}
              <rect x="7" y="3" width="10" height="2" fill="#41567d" />
              <rect x="7" y="19" width="10" height="2" fill="#41567d" />
              <rect x="3" y="7" width="2" height="4" fill="#41567d" />
              <rect x="19" y="13" width="2" height="4" fill="#41567d" />
              {/* 中央像素感叹号 */}
              <rect x="11" y="6" width="2" height="7" fill="#ebb043" />
              <rect x="11" y="15" width="2" height="2" fill="#e05d5d" />
            </svg>
          ) : (
            <div className="relative flex items-center justify-center">
              <svg
                width={compact ? 42 : 58}
                height={compact ? 42 : 58}
                viewBox="0 0 24 24"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                {/* 静态等距像素星轨环 */}
                <rect x="8" y="3" width="8" height="1" fill="#314366" />
                <rect x="5" y="4" width="3" height="1" fill="#314366" />
                <rect x="16" y="4" width="3" height="1" fill="#314366" />
                <rect x="4" y="5" width="1" height="3" fill="#314366" />
                <rect x="19" y="5" width="1" height="3" fill="#314366" />
                <rect x="3" y="8" width="1" height="8" fill="#314366" />
                <rect x="20" y="8" width="1" height="8" fill="#314366" />
                <rect x="4" y="16" width="1" height="3" fill="#314366" />
                <rect x="19" y="16" width="1" height="3" fill="#314366" />
                <rect x="5" y="19" width="3" height="1" fill="#314366" />
                <rect x="16" y="19" width="3" height="1" fill="#314366" />
                <rect x="8" y="20" width="8" height="1" fill="#314366" />
                {/* 十字星标刻度 */}
                <rect x="11" y="6" width="2" height="1" fill="#5be37d" opacity="0.65" />
                <rect x="11" y="17" width="2" height="1" fill="#5be37d" opacity="0.65" />
                <rect x="6" y="11" width="1" height="2" fill="#5be37d" opacity="0.65" />
                <rect x="17" y="11" width="1" height="2" fill="#5be37d" opacity="0.65" />
                {/* 核心脉冲星点 */}
                <rect
                  x="10"
                  y="10"
                  width="4"
                  height="4"
                  fill="#ebb043"
                  className="ly-orbit-blink"
                  style={{ animation: 'lyOrbitBlink 1.1s steps(2) infinite' }}
                />
                <rect x="11" y="11" width="2" height="2" fill="#fff2c2" />
              </svg>
              {/* 像素卫星沿轨道步进旋转 */}
              <div
                className="ly-orbit-spin pointer-events-none absolute inset-0"
                style={{ animation: 'lyOrbitSpin 2.4s steps(12) infinite' }}
                aria-hidden="true"
              >
                <span className="absolute top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 border border-[#080b12] bg-[#5be37d]" />
              </div>
            </div>
          )}
        </div>

        {/* 状态文案 */}
        <div className="flex flex-col items-center gap-1">
          <p className={`font-bold ${compact ? 'text-xs' : 'text-sm'}`}>
            {isError ? error : label}
          </p>
          {!isError && detail && (
            <p className={`text-xs leading-relaxed ${subTextClass}`}>{detail}</p>
          )}
        </div>

        {/* 加载态：8 格像素步进计量条；失败态：硬边像素重试按钮 */}
        {isError ? (
          onRetry && (
            <button
              type="button"
              disabled={retrying}
              onClick={onRetry}
              className={`${
                isDark ? 'px-btn-deck-active' : 'px-btn-stamp'
              } flex cursor-pointer items-center gap-1.5 px-4 py-1.5 text-xs font-bold disabled:opacity-60`}
            >
              <PixelIcon name="sync" size={12} />
              <span>{retrying ? '正在重试…' : retryLabel}</span>
            </button>
          )
        ) : (
          <div className="grid w-full max-w-[180px] grid-cols-8 gap-1" aria-hidden="true">
            {Array.from({ length: 8 }, (_, idx) => (
              <span
                key={idx}
                className="ly-bar-step h-2 border border-[#080b12] bg-[#5be37d]"
                style={{
                  animation: `lyBarStep 1.2s steps(2) ${(idx * 0.14).toFixed(2)}s infinite`,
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
            fill="#5be37d"
            className="ly-mini-pulse"
            style={{ animation: 'lyMiniPulse 1.1s steps(2) infinite' }}
          />
        )}
      </svg>
    </div>
  );
}
