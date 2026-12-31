'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PixelIcon } from '@/components/PixelIcons';
import { MAC_INSTALL_GUIDE } from '@/lib/desktopDownload';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface MacInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
}

export function MacInstallGuideModal({
  open,
  onClose,
  restoreFocusTo,
}: MacInstallGuideModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const fallbackFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      fallbackFocusRef.current =
        restoreFocusTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      const frame = requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = restoreFocusTo ?? fallbackFocusRef.current;
      fallbackFocusRef.current = null;
      if (target && target.isConnected) {
        requestAnimationFrame(() => {
          if (target.isConnected) target.focus();
        });
      }
    }
  }, [open, restoreFocusTo]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleClose();
        return;
      }

      if (e.key === 'Tab') {
        const root = dialogRef.current;
        if (!root) return;
        const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => el.offsetParent !== null,
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !root.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !root.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, handleClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-testid="mac-install-guide-backdrop"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 sm:p-5"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="mac-install-guide-modal"
        tabIndex={-1}
        className="px-console-chassis flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--console-ink)] px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-pixel-en shrink-0 border border-[var(--console-ink)]/55 bg-[var(--console-btn-bg)] px-1.5 py-0.5 text-[9px] font-bold leading-none">
              {MAC_INSTALL_GUIDE.badge}
            </span>
            <h2 id={titleId} className="font-pixel truncate text-sm font-bold tracking-wide">
              {MAC_INSTALL_GUIDE.title}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            aria-label="关闭 macOS 安装教程"
            data-testid="mac-install-guide-close"
            className="px-console-btn flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={11} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-xs leading-relaxed sm:px-4 sm:py-3.5">
          <p className="text-[11px] opacity-80">{MAC_INSTALL_GUIDE.subtitle}</p>

          <ol className="space-y-2.5">
            {MAC_INSTALL_GUIDE.steps.map((step) => (
              <li key={step.index} className="px-deck-well px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <span className="font-pixel-en mt-0.5 shrink-0 border border-[var(--console-ink)]/55 bg-[var(--console-btn-bg)] px-1.5 py-0.5 text-[10px] font-bold leading-none">
                    {step.index}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold leading-snug">{step.title}</div>
                    <p className="mt-1 text-xs leading-relaxed opacity-90">{step.detail}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="space-y-1.5 border-2 border-[var(--console-ink)]/45 bg-[var(--console-btn-bg)]/60 px-3 py-2 text-[11px] leading-relaxed">
            <div className="flex items-start gap-1.5">
              <PixelIcon name="shield" size={12} className="mt-0.5 shrink-0" />
              <p className="min-w-0 flex-1 opacity-90">{MAC_INSTALL_GUIDE.timingNote}</p>
            </div>
            <p className="pl-[18px] opacity-80">{MAC_INSTALL_GUIDE.notarizationNote}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <a
              href={MAC_INSTALL_GUIDE.appleSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="mac-install-guide-apple-link"
              className="inline-flex items-center gap-1 text-[11px] font-bold underline decoration-[var(--console-ink)]/50 underline-offset-2 hover:opacity-80"
            >
              <span>{MAC_INSTALL_GUIDE.appleSupportLabel}</span>
              <PixelIcon name="external" size={10} className="shrink-0" />
            </a>
          </div>
        </div>

        <div className="flex shrink-0 justify-end border-t-2 border-[var(--console-ink)] px-3.5 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={handleClose}
            data-testid="mac-install-guide-done"
            className="px-console-btn cursor-pointer px-4 py-1.5 text-xs font-bold"
          >
            {MAC_INSTALL_GUIDE.closeLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface MacInstallGuideTriggerProps {
  variant?: 'inline' | 'coach';
  testId?: string;
  className?: string;
}

export function MacInstallGuideTrigger({
  variant = 'inline',
  testId = 'mac-install-guide-trigger',
  className = '',
}: MacInstallGuideTriggerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const buttonClass =
    variant === 'coach'
      ? `lingyu-no-drag inline-flex min-h-6 cursor-pointer items-center gap-1 text-[11px] font-medium text-[#b9c9e4] underline decoration-[#6d82a8] underline-offset-2 hover:text-[#ffdb92] ${className}`
      : `inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium opacity-80 underline decoration-current/45 underline-offset-2 hover:opacity-100 ${className}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={buttonClass}
      >
        <PixelIcon name="shield" size={10} className="shrink-0" />
        <span>{MAC_INSTALL_GUIDE.triggerLabel}</span>
      </button>
      <MacInstallGuideModal
        open={open}
        onClose={() => setOpen(false)}
        restoreFocusTo={triggerRef.current}
      />
    </>
  );
}
