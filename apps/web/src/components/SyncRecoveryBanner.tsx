'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import { trackEvent, type AnalyticsSurface } from '@/lib/analytics';
import {
  buildHumanFeedbackDraft,
  type FeedbackPrefillPayload,
  type SyncRecoveryState,
} from '@/lib/syncRecovery';

export interface SyncRecoveryBannerProps {
  state: SyncRecoveryState;
  surface: AnalyticsSurface;
  busy?: boolean;
  compact?: boolean;
  onRetry?: () => void;
  onReplaceCode?: () => void;
  onReauth?: () => void;
  onOpenFeedback?: (prefill: FeedbackPrefillPayload) => void;
  onBack?: () => void;
  onLater?: () => void;
  laterLabel?: string;
}

export function SyncRecoveryBanner({
  state,
  surface,
  busy = false,
  compact = false,
  onRetry,
  onReplaceCode,
  onReauth,
  onOpenFeedback,
  onBack,
  onLater,
  laterLabel = '稍后设置',
}: SyncRecoveryBannerProps) {
  const [diagVisible, setDiagVisible] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    trackEvent('sync_error_enter', {
      stage: state.stage,
      category: state.category,
      surface,
    });
  }, [state.stage, state.category, surface]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyDiagId = async () => {
    if (!state.diagId) return;
    trackEvent('sync_recovery_action', {
      action: 'copy_diag_id',
      stage: state.stage,
      surface,
    });
    setDiagVisible(true);
    try {
      await navigator.clipboard.writeText(state.diagId);
      setCopiedDiag(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedDiag(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // 剪贴板受限时保持编号可见供手动复制
    }
  };

  const borderClass =
    state.severity === 'error'
      ? 'border-[#e05d5d] bg-[#2a151c] text-[#ffe1e6]'
      : state.severity === 'warn'
        ? 'border-[#ebb043] bg-[#2a2013] text-[#ffebc2]'
        : 'border-[#5a73a6] bg-[#141e33] text-[#dce7fa]';

  const badgeClass =
    state.severity === 'error'
      ? 'border-[#e05d5d] bg-[#441b25] text-[#ffb4be]'
      : state.severity === 'warn'
        ? 'border-[#ebb043] bg-[#3f2e15] text-[#ffdb92]'
        : 'border-[#7ef3ff]/70 bg-[#122638] text-[#8ef0ff]';

  const statusTag =
    state.kind === 'network_queued'
      ? '待补传'
      : state.kind === 'auth_revoked' || state.kind === 'auth_expired'
        ? '需重新授权'
        : state.kind === 'no_tools' || state.kind === 'tools_no_logs'
          ? '尚无记录'
          : state.kind === 'watcher_degraded'
            ? '定时检查'
            : '待恢复';

  return (
    <div
      role={state.severity === 'error' ? 'alert' : 'status'}
      data-testid="sync-recovery-banner"
      data-recovery-kind={state.kind}
      className={`w-full border-2 text-left ${borderClass} ${compact ? 'p-2.5' : 'p-3.5'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`border px-1.5 py-0.5 text-[10px] font-bold leading-none ${badgeClass}`}>
              {statusTag}
            </span>
            <span className="text-xs font-bold leading-snug sm:text-sm">{state.title}</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed opacity-90">{state.detail}</p>
        </div>
      </div>

      {state.showDiagId && state.diagId && diagVisible && (
        <div
          data-testid="sync-recovery-diag-box"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-current/25 bg-black/30 px-2.5 py-1.5 text-[11px]"
        >
          <span className="opacity-80">诊断编号：</span>
          <code data-testid="sync-recovery-diag-id" className="font-mono font-bold tracking-wider">
            {state.diagId}
          </code>
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {state.showReauth && onReauth && (
          <button
            type="button"
            data-testid="sync-recovery-reauth-btn"
            disabled={busy}
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: 'reauth',
                stage: state.stage,
                surface,
              });
              onReauth();
            }}
            className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16] transition hover:brightness-105 disabled:opacity-50"
          >
            重新授权
          </button>
        )}

        {state.showRetry && onRetry && (
          <button
            type="button"
            data-testid="sync-recovery-retry-btn"
            disabled={busy}
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: state.kind === 'no_tools' || state.kind === 'tools_no_logs' ? 'rescan' : 'retry',
                stage: state.stage,
                surface,
              });
              onRetry();
            }}
            className="inline-flex cursor-pointer items-center gap-1 border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16] transition hover:brightness-105 disabled:opacity-50"
          >
            <PixelIcon name="sync" size={11} />
            <span>{busy ? '处理中…' : state.retryLabel}</span>
          </button>
        )}

        {state.showReplaceCode && onReplaceCode && (
          <button
            type="button"
            data-testid="sync-recovery-replace-code-btn"
            disabled={busy}
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: 'retry',
                stage: state.stage,
                surface,
              });
              onReplaceCode();
            }}
            className={
              state.showRetry && onRetry
                ? 'cursor-pointer border-2 border-[#ffdb92]/75 bg-[#1b2742] px-3 py-1 text-xs font-bold text-[#ffdb92] transition hover:border-[#ffdb92] hover:bg-[#233357] disabled:opacity-50'
                : 'cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-3 py-1 text-xs font-bold text-[#1a140d] shadow-[2px_2px_0_#090d16] transition hover:brightness-105 disabled:opacity-50'
            }
          >
            {busy ? '生成中…' : (state.replaceCodeLabel || '换一个码')}
          </button>
        )}

        {state.showDiagId && state.diagId && (
          <button
            type="button"
            data-testid="sync-recovery-copy-diag-btn"
            onClick={() => void handleCopyDiagId()}
            className="cursor-pointer border border-current/40 bg-black/25 px-2.5 py-1 text-[11px] font-bold transition hover:bg-black/40"
          >
            {copiedDiag ? '已复制诊断编号' : diagVisible ? '复制诊断编号' : '查看/复制诊断编号'}
          </button>
        )}

        {state.showFeedback && onOpenFeedback && (
          <button
            type="button"
            data-testid="sync-recovery-feedback-btn"
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: 'open_feedback',
                stage: state.stage,
                surface,
              });
              onOpenFeedback(buildHumanFeedbackDraft(state, surface));
            }}
            className="cursor-pointer border border-current/40 bg-black/25 px-2.5 py-1 text-[11px] font-bold transition hover:bg-black/40"
          >
            去问题反馈
          </button>
        )}

        {onBack && (
          <button
            type="button"
            data-testid="sync-recovery-back-btn"
            disabled={busy}
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: 'back',
                stage: state.stage,
                surface,
              });
              onBack();
            }}
            className="cursor-pointer border border-current/35 bg-transparent px-2.5 py-1 text-[11px] font-medium transition hover:bg-black/25 disabled:opacity-50"
          >
            返回上一步
          </button>
        )}

        {onLater && (
          <button
            type="button"
            data-testid="sync-recovery-later-btn"
            disabled={busy}
            onClick={() => {
              trackEvent('sync_recovery_action', {
                action: 'later',
                stage: state.stage,
                surface,
              });
              onLater();
            }}
            className="cursor-pointer px-2 py-1 text-[11px] underline decoration-current/45 underline-offset-4 opacity-90 transition hover:opacity-100 disabled:opacity-50"
          >
            {laterLabel}
          </button>
        )}
      </div>
    </div>
  );
}
