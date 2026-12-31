'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import { MacInstallGuideTrigger } from '@/components/MacInstallGuideModal';
import { SyncRecoveryBanner } from '@/components/SyncRecoveryBanner';
import { trackEvent } from '@/lib/analytics';
import { resolveAutoSyncPresentation } from '@/lib/autoSyncStatus';
import { DESKTOP_COMPANION_PROMISE, MAC_DESKTOP_DOWNLOAD_URL } from '@/lib/desktopDownload';
import type { FeedbackPrefillPayload, SyncRecoveryState } from '@/lib/syncRecovery';
import type { AccountSummary } from '@/server/accounts';
import type { CloudBindingEvidence } from '@/server/store';

const AUTHOR_EMAIL = '421467016@qq.com';

function createFeedbackIdempotencyKey(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `fbk_${Date.now().toString(36)}_${rand}`;
}

interface BoundCollectorDevice {
  deviceId: string;
  deviceLabel: string;
  bindingLogicalDate: string;
  accountZone: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  status: 'active' | 'revoked';
}

function fmtShortTime(iso: string | null): string {
  if (!iso) return '尚未上报';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未上报';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

function SectionHeading({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-center gap-2 pt-0.5">
      <span className="font-pixel-en border border-[var(--console-ink)]/50 bg-[var(--console-btn-bg)] px-1 py-0.5 text-[9px] leading-none opacity-80">
        {index}
      </span>
      <span className="font-pixel text-[11px] font-bold tracking-wide opacity-80">{title}</span>
      <span className="h-[2px] flex-1 bg-[var(--console-ink)]/18" aria-hidden="true" />
    </div>
  );
}

export interface AccountSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  publicDemo?: boolean;
  cloud: boolean;
  cloudEmail?: string;
  cloudLogoutBusy?: boolean;
  onCloudLogout?: () => void;
  onCloudLogin?: () => void;
  isDesktopApp: boolean;
  robotBound?: boolean;
  bindingEvidence?: CloudBindingEvidence | null;
  currentAccount?: AccountSummary;
  currentLogicalDate?: string;
  todayTokens: number;
  totalTokens: number;
  pendingOverflowDays: number;
  syncBusy: boolean;
  syncNotice: { text: string; isError?: boolean } | null;
  syncRecovery?: SyncRecoveryState | null;
  onSyncNow: () => void;
  onReauthDevice?: () => void;
  onReplayRobotBinding?: () => void;
  feedbackPrefill?: FeedbackPrefillPayload | null;
  onClearFeedbackPrefill?: () => void;
  onOpenTimeline: () => void;
  onOpenOnboarding?: () => void;
  onOpenAdoptionPreview?: () => void;
  onOpenRecap?: () => void;
  canOpenRecap: boolean;
  onCopyCollectCmd: (cmd: string) => void;
}

export function AccountSettingsDrawer({
  open,
  onClose,
  publicDemo = false,
  cloud,
  cloudEmail,
  cloudLogoutBusy,
  onCloudLogout,
  onCloudLogin,
  isDesktopApp,
  robotBound = false,
  bindingEvidence = null,
  currentAccount,
  currentLogicalDate,
  todayTokens,
  totalTokens,
  pendingOverflowDays,
  syncBusy,
  syncNotice,
  syncRecovery = null,
  onSyncNow,
  onReauthDevice,
  onReplayRobotBinding,
  feedbackPrefill = null,
  onClearFeedbackPrefill,
  onOpenTimeline,
  onOpenOnboarding,
  onOpenAdoptionPreview,
  onOpenRecap,
  canOpenRecap,
  onCopyCollectCmd,
}: AccountSettingsDrawerProps) {
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'missing_tool' | 'suggestion'>('bug');
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackMeta, setFeedbackMeta] = useState<Omit<FeedbackPrefillPayload, 'text'> | null>(null);
  const [feedbackIdempotencyKey, setFeedbackIdempotencyKey] = useState<string>(() => createFeedbackIdempotencyKey());
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ text: string; isError?: boolean; canRetry?: boolean } | null>(null);
  const [cliExpanded, setCliExpanded] = useState(false);
  const [sponsorExpanded, setSponsorExpanded] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [devices, setDevices] = useState<BoundCollectorDevice[]>([]);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [pairCodeInfo, setPairCodeInfo] = useState<{ pairCode: string; expiresAt: string; bindingLogicalDate: string } | null>(null);
  const [pairBusy, setPairBusy] = useState(false);
  const [pairCopied, setPairCopied] = useState(false);
  const emailCopyTimerRef = useRef<number | null>(null);
  const feedbackSectionRef = useRef<HTMLDivElement | null>(null);

  const applyFeedbackPrefill = (prefill: FeedbackPrefillPayload) => {
    setFeedbackExpanded(true);
    setFeedbackCategory('bug');
    setFeedbackMeta({
      diagId: prefill.diagId ?? null,
      diagStage: prefill.diagStage ?? null,
      targetEndpoint: prefill.targetEndpoint ?? null,
      sourceSurface: prefill.sourceSurface,
    });
    setFeedbackIdempotencyKey(createFeedbackIdempotencyKey());
    setFeedbackStatus(null);
    setFeedbackContent((prev) => {
      const trimmedPrev = prev.trim();
      if (trimmedPrev && prefill.diagId && trimmedPrev.includes(prefill.diagId)) return prev;
      return prefill.text;
    });
    window.setTimeout(() => {
      feedbackSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  useEffect(() => {
    if (!open || !feedbackPrefill) return;
    applyFeedbackPrefill(feedbackPrefill);
    onClearFeedbackPrefill?.();
  }, [open, feedbackPrefill, onClearFeedbackPrefill]);

  useEffect(() => {
    if (!open || !cloud || publicDemo) return;
    const ctrl = new AbortController();
    setDevicesLoading(true);
    setDevicesError(null);
    void fetch('/api/collector/devices', { cache: 'no-store', signal: ctrl.signal })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { devices?: BoundCollectorDevice[]; error?: string } | null;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setDevices(Array.isArray(data?.devices) ? data!.devices : []);
        setDevicesLoaded(true);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setDevicesError(err instanceof Error ? err.message : '无法加载设备列表');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setDevicesLoading(false);
      });
    return () => ctrl.abort();
  }, [open, cloud, publicDemo]);

  const handleGeneratePairCode = async () => {
    setPairBusy(true);
    setDevicesError(null);
    setPairCopied(false);
    try {
      const res = await fetch('/api/collector/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pair' }),
      });
      const data = (await res.json().catch(() => null)) as {
        pairCode?: string;
        expiresAt?: string;
        bindingLogicalDate?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.pairCode) throw new Error(data?.error || `HTTP ${res.status}`);
      setPairCodeInfo({
        pairCode: data.pairCode,
        expiresAt: data.expiresAt ?? '',
        bindingLogicalDate: data.bindingLogicalDate ?? '',
      });
    } catch (err) {
      setDevicesError(err instanceof Error ? err.message : '生成一次性配对码失败');
    } finally {
      setPairBusy(false);
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    setRevokingId(deviceId);
    setDevicesError(null);
    try {
      const res = await fetch('/api/collector/devices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; revokedAt?: string; error?: string } | null;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDevices((prev) =>
        prev.map((d) =>
          d.deviceId === deviceId ? { ...d, status: 'revoked', revokedAt: data?.revokedAt ?? new Date().toISOString() } : d,
        ),
      );
    } catch (err) {
      setDevicesError(err instanceof Error ? err.message : '撤销设备失败');
    } finally {
      setRevokingId(null);
    }
  };

  useEffect(() => {
    return () => {
      if (emailCopyTimerRef.current !== null) {
        window.clearTimeout(emailCopyTimerRef.current);
      }
    };
  }, []);

  const handleCopyAuthorEmail = async () => {
    try {
      await navigator.clipboard.writeText(AUTHOR_EMAIL);
      setEmailCopied(true);
      if (emailCopyTimerRef.current !== null) {
        window.clearTimeout(emailCopyTimerRef.current);
      }
      emailCopyTimerRef.current = window.setTimeout(() => {
        setEmailCopied(false);
        emailCopyTimerRef.current = null;
      }, 1800);
    } catch {
      // 剪贴板权限受限时静默降级，用户仍可直接点击 mailto 链接
    }
  };

  const handleSubmitFeedback = async () => {
    const trimmed = feedbackContent.trim();
    if (trimmed.length < 2) {
      setFeedbackStatus({ text: '请先写下具体问题或建议', isError: true });
      return;
    }
    setFeedbackBusy(true);
    setFeedbackStatus(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: feedbackCategory,
          content: trimmed,
          idempotencyKey: feedbackIdempotencyKey,
          ...(feedbackMeta?.diagId ? { diagId: feedbackMeta.diagId } : {}),
          ...(feedbackMeta?.diagStage ? { diagStage: feedbackMeta.diagStage } : {}),
          ...(feedbackMeta?.targetEndpoint ? { targetEndpoint: feedbackMeta.targetEndpoint } : {}),
          sourceSurface: feedbackMeta?.sourceSurface ?? 'settings',
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        id?: string;
        duplicate?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data?.id) {
        throw new Error(data?.error || '反馈暂未送达，已保留你的填写内容，请重试');
      }
      setFeedbackContent('');
      setFeedbackMeta(null);
      setFeedbackIdempotencyKey(createFeedbackIdempotencyKey());
      setFeedbackStatus({
        text: data.duplicate
          ? `该条反馈已提交（编号：${data.id}），无需重复发送。`
          : `已收到反馈（编号：${data.id}），感谢帮助我们改进！`,
      });
    } catch (err) {
      // 提交失败绝不清空填写内容，保留相同 idempotencyKey 供安全重试防重
      setFeedbackStatus({
        text: err instanceof Error ? err.message : '提交失败，已保留填写内容，请点击重试',
        isError: true,
        canRetry: true,
      });
    } finally {
      setFeedbackBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const autoSync = resolveAutoSyncPresentation({
    cloud,
    isDesktopApp,
    bindingEvidence,
    devices: cloud && devicesLoaded && !devicesError ? devices : null,
    hasImportedUsage: robotBound || todayTokens > 0 || totalTokens > 0,
  });

  if (!open) return null;

  const collectCmd =
    currentAccount && currentAccount.id !== 'default'
      ? `pnpm collect -- --token ${currentAccount.syncToken}`
      : 'pnpm collect';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 p-2 sm:p-3" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="设置"
        onClick={(e) => e.stopPropagation()}
        className="px-console-chassis flex h-full w-[min(368px,94vw)] flex-col gap-4 overflow-x-hidden overflow-y-auto p-4"
      >
        {/* 顶栏标题 */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--console-ink)] pb-3">
          <div className="min-w-0">
            <h2 className="font-pixel flex items-center gap-1.5 text-sm font-bold">
              <PixelIcon name="gear" size={14} />
              <span>设置</span>
            </h2>
            <p className="mt-0.5 text-[11px] opacity-75">账号、记录与画面偏好</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="px-console-btn flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={12} />
          </button>
        </div>

        {/* 01 账号与同步 */}
        <section className="flex flex-col gap-2.5" aria-label="账号与同步">
          <SectionHeading index="01" title="账号与同步" />

          {publicDemo ? (
            <div className="px-lcd-panel flex flex-col gap-2.5 p-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                  <PixelAvatarIcon avatar="planet" size={24} />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold">云端账号</div>
                  <div className="text-[11px] text-[var(--console-lcd-mute)]">
                    当前为公开体验模式，登录后可同步桌面端真实星球档案
                  </div>
                </div>
              </div>
              {onCloudLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCloudLogin();
                  }}
                  className="px-console-btn-amber w-full cursor-pointer py-1.5 text-xs font-bold"
                >
                  登录 / 绑定云端账号
                </button>
              )}
            </div>
          ) : (
            <>
              {/* 账号信息卡 */}
              {cloud ? (
                <div className="px-lcd-panel flex items-center justify-between gap-2 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                      <PixelAvatarIcon avatar="planet" size={24} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{cloudEmail || '云端星主'}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                        <span
                          data-testid="settings-autosync-primary-badge"
                          className={`border px-1.5 py-0.5 font-bold ${
                            autoSync.isContinuousSyncConfirmed || autoSync.mode === 'one_time_only'
                              ? 'border-[#244c36] bg-[#10261b] text-[#7ff0a9]'
                              : 'border-[#5e4520] bg-[#2a2013] text-[#ffdb92]'
                          }`}
                        >
                          {autoSync.primaryBadge}
                        </span>
                        {autoSync.secondaryBadge && (
                          <span
                            data-testid="settings-autosync-secondary-badge"
                            className={`border px-1.5 py-0.5 font-bold ${
                              autoSync.isContinuousSyncConfirmed
                                ? 'border-[#244c36] bg-[#10261b] text-[#7ff0a9]'
                                : 'border-[#5e4520] bg-[#2a2013] text-[#ffdb92]'
                            }`}
                          >
                            {autoSync.secondaryBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {onCloudLogout && (
                    <button
                      type="button"
                      disabled={cloudLogoutBusy}
                      onClick={() => {
                        onClose();
                        onCloudLogout();
                      }}
                      className="px-btn-deck shrink-0 cursor-pointer px-2.5 py-1 text-xs font-bold disabled:opacity-50"
                    >
                      {cloudLogoutBusy ? '退出中…' : '退出登录'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="px-lcd-panel flex items-center justify-between gap-2 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                      <PixelAvatarIcon avatar={currentAccount?.avatarEmoji} size={24} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{currentAccount?.displayName ?? '默认星主'}</div>
                      <div className="text-[11px] text-[var(--console-lcd-mute)]">本地独立存档</div>
                    </div>
                  </div>
                </div>
              )}

              {/* 用量同步卡（网页端区分纯拉云端与已连接本机同步） */}
              <div className="px-lcd-panel flex flex-col gap-2.5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <span
                      className={`inline-block h-2 w-2 ${
                        syncRecovery?.severity === 'error'
                          ? 'bg-[#e05d5d]'
                          : syncRecovery?.severity === 'warn'
                            ? 'bg-[#ebb043]'
                            : 'bg-[#5be37d]'
                      }`}
                    />
                    <span>{cloud && !isDesktopApp ? '云端用量同步' : '本机用量同步'}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="settings-sync-btn"
                    disabled={syncBusy}
                    onClick={onSyncNow}
                    className="px-btn-deck flex shrink-0 cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                  >
                    <PixelIcon name="sync" size={11} />
                    <span>
                      {syncBusy
                        ? cloud && !isDesktopApp
                          ? '拉取中…'
                          : '扫描中…'
                        : cloud && !isDesktopApp
                          ? '刷新云端进度'
                          : '立即同步'}
                    </span>
                  </button>
                </div>
                {syncRecovery && (
                  <SyncRecoveryBanner
                    state={syncRecovery}
                    surface="settings"
                    compact
                    busy={syncBusy || pairBusy}
                    onRetry={onSyncNow}
                    onReauth={
                      syncRecovery.showReauth
                        ? () => {
                            if (isDesktopApp && onReauthDevice) {
                              onReauthDevice();
                            } else if (cloud) {
                              void handleGeneratePairCode();
                            } else if (onReplayRobotBinding) {
                              onClose();
                              onReplayRobotBinding();
                            }
                          }
                        : undefined
                    }
                    onOpenFeedback={(prefill) => applyFeedbackPrefill(prefill)}
                  />
                )}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="min-w-0 border-2 border-[#080b12] bg-[#1a2438] px-2.5 py-1.5">
                    <div className="text-[var(--console-lcd-mute)]">今日有效 Token</div>
                    <div className="font-pixel-en text-sm font-bold text-[#ffcb70] tabular-nums">
                      {fmtTokens(todayTokens)}
                    </div>
                  </div>
                  <div className="min-w-0 border-2 border-[#080b12] bg-[#1a2438] px-2.5 py-1.5">
                    <div className="text-[var(--console-lcd-mute)]">当前星球累计</div>
                    <div className="font-pixel-en text-sm font-bold text-[#5be37d] tabular-nums">
                      {fmtTokens(totalTokens)}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-[var(--console-lcd-mute)]">
                  逻辑日：{currentLogicalDate ?? '—'}（凌晨 04:00 切日定格，仅汇总本机用量数字）
                </div>
                {pendingOverflowDays > 0 && (
                  <div className="border-2 border-[#ebb043] bg-[#2c2416] px-2.5 py-1.5 text-[11px] text-[#ffe094]">
                    当前星球已满 30 块，另有 <b>{pendingOverflowDays} 天</b> 新能量暂存，封存后自动点亮下一颗新星。
                  </div>
                )}
                {syncNotice && (
                  <div
                    className={`border-2 px-2.5 py-1.5 text-[11px] break-words ${
                      syncNotice.isError
                        ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                        : 'border-[#5be37d] bg-emerald-950/60 text-[#a9f5bc]'
                    }`}
                  >
                    {syncNotice.text}
                  </div>
                )}

                {cloud && (
                  <div
                    data-testid="collector-devices-panel"
                    className="flex flex-col gap-2 border-t border-[#293856] pt-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#ffcb70]">采集设备与本机运行状态</span>
                      <button
                        type="button"
                        disabled={pairBusy}
                        onClick={() => void handleGeneratePairCode()}
                        className="px-btn-deck shrink-0 cursor-pointer px-2 py-0.5 text-[10px] font-bold disabled:opacity-50"
                      >
                        {pairBusy ? '生成中…' : '一次性配对码'}
                      </button>
                    </div>

                    {/* 真实本地运行时状态（严格基于活跃设备凭证与最近真实上报时间，绝不伪装持续在线） */}
                    {(() => {
                      if (autoSync.mode === 'desktop_active') {
                        return (
                          <div
                            data-testid="settings-autosync-banner"
                            className="flex items-start gap-1.5 border border-[#244c36] bg-[#10261b] px-2 py-1.5 text-[11px] text-[#a9f5bc]"
                          >
                            <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#5be37d]" />
                            <span>{autoSync.summary}</span>
                          </div>
                        );
                      }
                      if (autoSync.mode === 'device_connected') {
                        return (
                          <div
                            data-testid="settings-autosync-banner"
                            className="flex items-start gap-1.5 border border-[#244c36] bg-[#10261b] px-2 py-1.5 text-[11px] text-[#a9f5bc]"
                          >
                            <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#5be37d]" />
                            <span>
                              <b>{autoSync.primaryBadge}</b>（{autoSync.secondaryBadge}）· {autoSync.summary}
                            </span>
                          </div>
                        );
                      }
                      if (autoSync.mode === 'device_authorized_pending') {
                        return (
                          <div
                            data-testid="settings-autosync-banner"
                            className="flex items-start gap-1.5 border border-[#293856] bg-[#152035] px-2 py-1.5 text-[11px] text-[#cbd5e1]"
                          >
                            <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#ebb043]" />
                            <span>
                              <b>{autoSync.primaryBadge} · {autoSync.secondaryBadge}</b> · {autoSync.summary}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div
                          data-testid="settings-autosync-banner"
                          className="flex items-start gap-1.5 border border-[#5e4520] bg-[#2a2013] px-2 py-1.5 text-[11px] text-[#ffe094]"
                        >
                          <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#ebb043]" />
                          <span>
                            <b>{autoSync.primaryBadge} · 自动同步未开启</b> · {autoSync.summary}
                          </span>
                        </div>
                      );
                    })()}

                    {pairCodeInfo && (
                      <div className="flex flex-col gap-1.5 border-2 border-[#ebb043] bg-[#141c2d] p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#ffcb70]">10 分钟一次性配对码（仅限用量上报）</span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(pairCodeInfo.pairCode).then(() => setPairCopied(true)).catch(() => {});
                            }}
                            className="cursor-pointer text-[10px] font-bold text-[#5be37d] hover:underline"
                          >
                            {pairCopied ? '已复制' : '复制配对码'}
                          </button>
                        </div>
                        <code className="block break-all border border-[#080b12] bg-[#0a0f18] px-2 py-1 font-mono text-[10px] text-[#f3ecda]">
                          {pairCodeInfo.pairCode}
                        </code>
                        <span className="text-[10px] text-[var(--console-lcd-mute)]">
                          起始日锁定 {pairCodeInfo.bindingLogicalDate} · 网页退出登录不影响已绑定设备
                        </span>
                      </div>
                    )}

                    {devicesError && (
                      <div className="border border-rose-500/70 bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200">
                        {devicesError}
                      </div>
                    )}

                    {devicesLoading ? (
                      <div className="text-[11px] text-[var(--console-lcd-mute)]">正在读取已授权设备…</div>
                    ) : devices.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {devices.map((dev) => (
                          <div
                            key={dev.deviceId}
                            className="flex items-center justify-between gap-2 border border-[#25324b] bg-[#11192a] px-2 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-block h-1.5 w-1.5 shrink-0 ${
                                    dev.status === 'active' ? 'bg-[#5be37d]' : 'bg-[#64748b]'
                                  }`}
                                />
                                <span className="truncate font-bold text-[#f3ecda]">
                                  {dev.deviceLabel || dev.deviceId}
                                </span>
                                <span
                                  className={`shrink-0 border px-1 text-[9px] font-bold ${
                                    dev.status === 'active'
                                      ? 'border-[#244c36] bg-[#10261b] text-[#5be37d]'
                                      : 'border-[#475569] bg-[#1e293b] text-[#94a3b8]'
                                  }`}
                                >
                                  {dev.status === 'active' ? '使用中' : '已撤销'}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[10px] text-[var(--console-lcd-mute)] tabular-nums">
                                起始 {dev.bindingLogicalDate} · 最近 {fmtShortTime(dev.lastUsedAt)}
                              </div>
                            </div>
                            {dev.status === 'active' && (
                              <button
                                type="button"
                                disabled={revokingId === dev.deviceId}
                                onClick={() => void handleRevokeDevice(dev.deviceId)}
                                className="shrink-0 cursor-pointer border border-rose-500/70 bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-900/70 disabled:opacity-50"
                              >
                                {revokingId === dev.deviceId ? '撤销中…' : '撤销'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}

                {!cloud && !isDesktopApp && (
                  <div className="border-t border-[#293856] pt-2">
                    <button
                      type="button"
                      onClick={() => setCliExpanded((v) => !v)}
                      className="flex w-full cursor-pointer items-center justify-between text-[11px] text-[var(--console-lcd-mute)] hover:text-white"
                    >
                      <span>命令行采集指引</span>
                      <span>{cliExpanded ? '收起 ▴' : '展开 ▾'}</span>
                    </button>
                    {cliExpanded && (
                      <div className="mt-2 flex flex-col gap-1.5">
                        <code className="block truncate border-2 border-[#080b12] bg-[#0a0f18] px-2.5 py-1.5 font-mono text-[11px] text-[#f3ecda]">
                          {collectCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => onCopyCollectCmd(collectCmd)}
                          className="self-end cursor-pointer text-[11px] font-bold text-[#ebb043] hover:underline"
                        >
                          复制采集命令
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* 02 记录与回顾 */}
        <section className="flex flex-col gap-2" aria-label="记录与回顾">
          <SectionHeading index="02" title="记录与回顾" />
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTimeline();
            }}
            className="px-console-btn flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-bold"
          >
            <span className="flex items-center gap-2">
              <PixelIcon name="card" size={13} />
              <span>30 天时间轴</span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
          {canOpenRecap && onOpenRecap && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecap();
              }}
              className="px-console-btn flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-bold"
            >
              <span className="flex items-center gap-2">
                <PixelIcon name="cassette" size={13} />
                <span>昨日回顾</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          )}
        </section>

        {/* 03 星海与引导 */}
        <section className="flex flex-col gap-2" aria-label="星海与引导">
          <SectionHeading index="03" title="星海与引导" />
          {onOpenAdoptionPreview && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdoptionPreview();
              }}
              className="px-console-btn flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-bold"
            >
              <span className="flex items-center gap-2">
                <PixelIcon name="sparkle" size={13} />
                <span>星海观测仪</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          )}
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOnboarding();
              }}
              className="px-console-btn flex cursor-pointer items-center justify-between px-3 py-2 text-xs font-bold"
            >
              <span className="flex items-center gap-2">
                <PixelIcon name="sprout" size={13} />
                <span>重看引导</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          )}
        </section>

        {/* 04 画面与反馈 */}
        <section className="flex flex-col gap-2" aria-label="画面与反馈">
          <SectionHeading index="04" title="画面与反馈" />

          {/* 问题反馈（折叠展开提交） */}
          <div ref={feedbackSectionRef} className="px-deck-well p-3">
            <button
              type="button"
              onClick={() => setFeedbackExpanded((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between text-xs font-bold opacity-90 hover:opacity-100"
            >
              <span className="flex items-center gap-1.5">
                <PixelIcon name="note" size={12} />
                <span>问题反馈</span>
              </span>
              <span>{feedbackExpanded ? '收起 ▴' : '展开 ▾'}</span>
            </button>
            {feedbackExpanded && (
              <div className="mt-2.5 flex flex-col gap-2">
                <p className="text-[11px] opacity-75">
                  {feedbackMeta
                    ? '已按当前同步状态预填说明，可自由修改；不会自动附带原始日志或凭证，点击提交后才会发送。'
                    : '遇到 Bug、未收录的 AI 工具或有想法，都可以直接发给我们。'}
                </p>
                <div className="grid grid-cols-3 gap-1 text-[11px]">
                  {([
                    ['bug', 'Bug 反馈'],
                    ['missing_tool', '未收录内容'],
                    ['suggestion', '体验建议'],
                  ] as const).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFeedbackCategory(cat)}
                      className={`cursor-pointer border-2 px-1.5 py-1 font-bold ${
                        feedbackCategory === cat
                          ? 'border-[var(--console-ink)] bg-[#ebb043] text-[#1e1610]'
                          : 'border-[var(--console-ink)]/40 bg-[var(--console-btn-bg)] opacity-80 hover:opacity-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={feedbackContent}
                  onChange={(e) => {
                    setFeedbackContent(e.target.value);
                    setFeedbackStatus(null);
                  }}
                  placeholder="描述遇到的问题、未收录的工具/模型或改进想法…"
                  className="w-full resize-none border-2 border-[var(--console-ink)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-[#ebb043]"
                />
                {feedbackStatus && (
                  <div
                    className={`border-2 px-2 py-1 text-[11px] break-words ${
                      feedbackStatus.isError
                        ? 'border-[#e05d5d] bg-[#2b141a] text-[#ffd4dc]'
                        : 'border-[#5be37d] bg-[#10261b] text-[#a9f5bc]'
                    }`}
                  >
                    {feedbackStatus.text}
                  </div>
                )}
                <button
                  type="button"
                  data-testid="settings-feedback-submit-btn"
                  disabled={feedbackBusy}
                  onClick={() => void handleSubmitFeedback()}
                  className="px-console-btn-amber w-full cursor-pointer py-1.5 text-xs font-bold disabled:opacity-50"
                >
                  {feedbackBusy ? '提交中…' : feedbackStatus?.canRetry ? '重试提交' : '提交反馈'}
                </button>
              </div>
            )}
          </div>

          {/* macOS 桌面端常驻下载入口（仅 Web 端显示，Electron 桌面端隐藏） */}
          {!isDesktopApp && (
            <div
              data-testid="settings-mac-download-row"
              className="px-deck-well flex flex-col gap-2 px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <PixelIcon name="pet" size={12} />
                  <span>macOS 桌面端</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed opacity-75">
                  下载既有 macOS 桌面内测包并登录同一账号即可开启本机自动同步与悬浮桌宠（当前公开包不含本轮网页短码改动）
                </p>
                <p className="mt-1 text-[11px] font-bold text-[#a86a1f] dark:text-[#ffdb92]">
                  {DESKTOP_COMPANION_PROMISE}
                </p>
              </div>
              <a
                href={MAC_DESKTOP_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="settings-mac-download-link"
                onClick={() => trackEvent('download_dmg_click')}
                className="px-console-btn-amber inline-flex w-full cursor-pointer items-center justify-center gap-1.5 py-1.5 text-xs font-bold no-underline"
              >
                <PixelIcon name="download" size={12} />
                <span>下载 macOS 安装包</span>
              </a>
              <div className="flex justify-center pt-0.5">
                <MacInstallGuideTrigger testId="settings-mac-install-guide-btn" />
              </div>
            </div>
          )}

          {/* 联系作者邮箱（折叠/展开问题反馈均常驻可见） */}
          <div className="px-deck-well flex items-center justify-between gap-2 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold opacity-80">
                <PixelIcon name="mail" size={12} />
                <span>联系作者</span>
              </div>
              <a
                href={`mailto:${AUTHOR_EMAIL}`}
                className="mt-0.5 block truncate font-mono text-xs font-bold underline decoration-[var(--console-ink)]/40 underline-offset-2 hover:text-[#b8681f] dark:hover:text-[#ffcb70]"
              >
                {AUTHOR_EMAIL}
              </a>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyAuthorEmail()}
              aria-label="复制联系作者邮箱"
              className={`shrink-0 cursor-pointer px-2.5 py-1 text-[11px] font-bold ${
                emailCopied ? 'px-console-btn-amber' : 'px-console-btn'
              }`}
            >
              {emailCopied ? '已复制' : '复制'}
            </button>
          </div>

          {/* 请灵屿喝杯咖啡（默认折叠、克制无打扰） */}
          <div className="px-deck-well p-3">
            <button
              type="button"
              aria-expanded={sponsorExpanded}
              onClick={() => {
                setSponsorExpanded((prev) => {
                  const next = !prev;
                  if (next) trackEvent('sponsor_expand');
                  return next;
                });
              }}
              className="flex w-full cursor-pointer items-center justify-between text-xs font-bold opacity-90 hover:opacity-100"
            >
              <span className="flex items-center gap-1.5">
                <PixelIcon name="coffee" size={12} />
                <span>请灵屿喝杯咖啡</span>
              </span>
              <span>{sponsorExpanded ? '收起 ▴' : '展开 ▾'}</span>
            </button>
            {sponsorExpanded && (
              <div className="mt-2.5 flex flex-col items-center gap-2.5">
                <div className="w-full space-y-1.5 text-[11px] leading-relaxed opacity-85">
                  <p>灵屿是我的第一个独立产品，核心功能永久免费。</p>
                  <p>
                    如果这些像素小星球陪你度过了不错的写代码时光，欢迎请我喝杯咖啡，帮灵屿早日补上 Apple 签名公证和更多新奇观。
                  </p>
                </div>
                <div className="flex justify-center py-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/wechat-sponsor-qr.jpg"
                    alt="微信赞赏码：请灵屿喝杯咖啡"
                    width={184}
                    height={184}
                    loading="lazy"
                    className="h-[184px] w-[184px] border-2 border-[var(--console-ink)] bg-white object-contain p-1.5"
                  />
                </div>
                <p className="text-center text-[10px] opacity-65">
                  纯自愿支持，不影响任何功能使用。
                </p>
              </div>
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}
