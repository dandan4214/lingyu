'use client';

import React, { useEffect } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import { MacInstallGuideTrigger } from '@/components/MacInstallGuideModal';
import { trackEvent } from '@/lib/analytics';
import {
  DESKTOP_GROWTH_PROMPT_COPY,
  MAC_DESKTOP_DOWNLOAD_URL,
} from '@/lib/desktopDownload';

export interface DesktopDownloadPromptProps {
  open: boolean;
  isDark: boolean;
  onClose: () => void;
}

export function DesktopDownloadPrompt({
  open,
  isDark,
  onClose,
}: DesktopDownloadPromptProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copy = DESKTOP_GROWTH_PROMPT_COPY;

  return (
    <div className="pointer-events-none fixed right-3 bottom-3 left-3 z-40 flex justify-end sm:right-5 sm:bottom-5 sm:left-auto">
      <section
        role="dialog"
        aria-modal="false"
        aria-label={copy.badge}
        data-testid="desktop-download-prompt-second"
        className="px-console-chassis pointer-events-auto flex w-full max-w-[420px] items-start gap-3 p-3 sm:p-3.5"
      >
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

          <div className="mt-1.5 flex items-center">
            <MacInstallGuideTrigger testId="desktop-prompt-install-guide-btn" />
          </div>
        </div>
      </section>
    </div>
  );
}
