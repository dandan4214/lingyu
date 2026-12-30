'use client';

import React, { useEffect, useRef } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import { trackEvent } from '@/lib/analytics';
import {
  DESKTOP_PROMPT_COPY,
  MAC_DESKTOP_DOWNLOAD_URL,
  type DesktopPromptVariant,
} from '@/lib/desktopDownload';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';

export interface DesktopDownloadPromptProps {
  variant: DesktopPromptVariant | null;
  isDark: boolean;
  onClose: () => void;
}

const ROBOT_CANVAS_W = 64;
const ROBOT_CANVAS_H = 72;

function PromptRobotAvatar({ isDark }: { isDark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const outline = isDark ? '#090e1c' : '#2c2520';
    let raf = 0;
    let startTs = 0;
    let lastDraw = 0;

    const drawFrame = (elapsedSec: number) => {
      ctx.clearRect(0, 0, ROBOT_CANVAS_W, ROBOT_CANVAS_H);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.floor(ROBOT_CANVAS_W / 2);
      const groundY = ROBOT_CANVAS_H - 10;

      let row: RobotAnimRow = 4;
      let frameIdx = 0;
      let liftY = 0;

      if (!reducedMotion) {
        const cycle = elapsedSec % 4.6;
        if (cycle < 1.8) {
          // 开心挥手打招呼
          row = 4;
          frameIdx = Math.floor(cycle * 3.6) % 2;
          liftY = frameIdx === 0 ? 2 : 0;
        } else {
          // 轻快待机眨眼
          row = 0;
          frameIdx = Math.floor((cycle - 1.8) * 2.4) % 4;
          liftY = 0;
        }
      }

      // 脚下柔和像素影子
      const shadowW = liftY > 0 ? 24 : 28;
      ctx.fillStyle = isDark ? 'rgba(4, 7, 15, 0.5)' : 'rgba(44, 37, 32, 0.16)';
      ctx.fillRect(Math.round(cx - shadowW / 2) + 2, groundY - 2, shadowW - 4, 4);
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY - 1, shadowW, 2);

      drawRobotSprite2D(ctx, row, frameIdx, cx, groundY - 2 - liftY, 3, {
        outlineColor: outline,
        emissiveGlow: isDark,
      });

      if (!reducedMotion && row === 4 && Math.floor(elapsedSec * 4) % 2 === 0) {
        ctx.fillStyle = isDark ? '#ffe47a' : '#d89226';
        ctx.fillRect(cx + 16, groundY - 46, 2, 6);
        ctx.fillRect(cx + 14, groundY - 44, 6, 2);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return;
    }

    const tick = (ts: number) => {
      raf = window.requestAnimationFrame(tick);
      if (document.hidden) return;
      if (lastDraw && ts - lastDraw < 110) return;
      lastDraw = ts;
      if (!startTs) startTs = ts;
      drawFrame(Math.max(0, (ts - startTs) / 1000));
    };

    drawFrame(0);
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isDark]);

  return (
    <div
      className="flex h-[76px] w-[68px] shrink-0 items-center justify-center border-2 border-[var(--console-ink)] bg-[var(--console-well-bg,rgba(16,22,36,0.12))]"
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        width={ROBOT_CANVAS_W}
        height={ROBOT_CANVAS_H}
        className="block h-[72px] w-[64px] [image-rendering:pixelated]"
      />
    </div>
  );
}

export function DesktopDownloadPrompt({
  variant,
  isDark,
  onClose,
}: DesktopDownloadPromptProps) {
  useEffect(() => {
    if (!variant) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, onClose]);

  if (!variant) return null;

  const copy = DESKTOP_PROMPT_COPY[variant];

  return (
    <div className="pointer-events-none fixed right-3 bottom-3 left-3 z-40 flex justify-end sm:right-5 sm:bottom-5 sm:left-auto">
      <section
        role="dialog"
        aria-modal="false"
        aria-label={copy.badge}
        data-testid={`desktop-download-prompt-${variant}`}
        className="px-console-chassis pointer-events-auto flex w-full max-w-[420px] items-start gap-3 p-3 sm:p-3.5"
      >
        <PromptRobotAvatar isDark={isDark} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-pixel-en border border-[var(--console-ink)]/55 bg-[var(--console-btn-bg)] px-1.5 py-0.5 text-[9px] font-bold leading-none">
                MACOS
              </span>
              <span className="font-pixel text-xs font-bold tracking-wide">{copy.badge}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭桌面端提示"
              className="px-console-btn flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center"
            >
              <PixelIcon name="close" size={10} />
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed opacity-90">{copy.body}</p>

          <p
            data-testid="desktop-prompt-companion-hint"
            className={`mt-2.5 flex items-center gap-1.5 border-2 px-2.5 py-1.5 text-xs font-bold leading-snug ${
              isDark
                ? 'border-[#ebb043] bg-[#ebb043]/16 text-[#ffdb92]'
                : 'border-[#a86a1f] bg-[#f8e4b8] text-[#3a2208]'
            }`}
          >
            <PixelIcon name="planet" size={12} className="shrink-0" />
            <span>{copy.companionHint}</span>
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a
              href={MAC_DESKTOP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="desktop-prompt-download-link"
              onClick={() => {
                trackEvent('download_dmg_click');
                onClose();
              }}
              className="px-console-btn-amber inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold no-underline"
            >
              <PixelIcon name="download" size={12} />
              <span>{copy.downloadLabel}</span>
            </a>
            <button
              type="button"
              data-testid="desktop-prompt-dismiss-btn"
              onClick={onClose}
              className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
            >
              {copy.dismissLabel}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
