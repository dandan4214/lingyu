'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { MediumType } from '@lingyu/engine';
import type { CollectorToolId, UsageInsightsSummary } from '@lingyu/collector';
import { AmbientSoundControl } from '@/components/AmbientSoundControl';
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

const CORE_TOOLS: ReadonlyArray<{ id: CollectorToolId; label: string }> = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'workbuddy', label: 'WorkBuddy' },
  { id: 'gemini-cli', label: 'Gemini CLI' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'cline', label: 'Cline' },
];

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

function SectionTitle({ index, title, subtitle }: { index: string; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="font-pixel-en border border-[var(--console-ink)]/60 bg-[var(--console-btn-bg)] px-1.5 py-0.5 text-[10px] font-bold leading-none">
          {index}
        </span>
        <h2 className="font-pixel text-sm font-bold tracking-wide">{title}</h2>
      </div>
      {subtitle && <span className="text-xs opacity-70">{subtitle}</span>}
    </div>
  );
}

export interface ProfileViewProps {
  isDark: boolean;
  isDesktopApp?: boolean;
  publicDemo: boolean;
  cloud: boolean;
  cloudEmail?: string;
  cloudLogoutBusy?: boolean;
  onCloudLogout?: () => void;
  onCloudLogin?: () => void;
  onCloudRegister?: () => void;
  currentAccount?: AccountSummary;
  robotBound: boolean;
  bindingEvidence?: CloudBindingEvidence | null;
  onReplayRobotBinding: () => void;
  syncBusy: boolean;
  syncNotice: { text: string; isError?: boolean } | null;
  syncRecovery?: SyncRecoveryState | null;
  onSyncNow: () => void;
  onReauthDevice?: () => void;
  usageInsights: UsageInsightsSummary | null;
  // 偏好与关于
  activeBiome: MediumType;
  planetFrameless?: boolean;
  onTogglePlanetFrameless?: () => void;
  scanlinesOn?: boolean;
  onToggleScanlines?: () => void;
  onOpenOnboarding: () => void;
  onReplayCoach?: () => void;
  onOpenAdoption: () => void;
}

export function ProfileView({
  isDark,
  isDesktopApp = false,
  publicDemo,
  cloud,
  cloudEmail,
  cloudLogoutBusy,
  onCloudLogout,
  onCloudLogin,
  onCloudRegister,
  currentAccount,
  robotBound,
  bindingEvidence = null,
  onReplayRobotBinding,
  syncBusy,
  syncNotice,
  syncRecovery = null,
  onSyncNow,
  onReauthDevice,
  usageInsights,
  activeBiome,
  planetFrameless = true,
  onTogglePlanetFrameless,
  scanlinesOn = false,
  onToggleScanlines,
  onOpenOnboarding,
  onReplayCoach,
  onOpenAdoption,
}: ProfileViewProps) {
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'missing_tool' | 'suggestion'>('bug');
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackMeta, setFeedbackMeta] = useState<Omit<FeedbackPrefillPayload, 'text'> | null>(null);
  const [feedbackIdempotencyKey, setFeedbackIdempotencyKey] = useState<string>(() => createFeedbackIdempotencyKey());
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ text: string; isError?: boolean; canRetry?: boolean } | null>(null);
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
  const feedbackBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!cloud || publicDemo) return;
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
        setDevicesError(err instanceof Error ? err.message : '无法加载已授权设备');
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setDevicesLoading(false);
      });
    return () => ctrl.abort();
  }, [cloud, publicDemo]);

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

  const detectedSet = new Set<CollectorToolId>(usageInsights?.detectedTools ?? []);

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
      // ignore clipboard restrictions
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
          sourceSurface: feedbackMeta?.sourceSurface ?? 'profile',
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
      setFeedbackStatus({
        text: err instanceof Error ? err.message : '提交失败，已保留填写内容，请点击重试',
        isError: true,
        canRetry: true,
      });
    } finally {
      setFeedbackBusy(false);
    }
  };

  const autoSync = resolveAutoSyncPresentation({
    cloud,
    isDesktopApp,
    bindingEvidence,
    devices: cloud && devicesLoaded && !devicesError ? devices : null,
    hasImportedUsage: robotBound || Boolean(usageInsights?.updatedAt),
  });

  return (
    <div
      data-testid="profile-view"
      className="h-full w-full overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-6 sm:py-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8">
        {/* 模块 01：账号与小机器人绑定 */}
        <section className="flex flex-col gap-3" aria-label="账号与小机器人绑定">
          <SectionTitle index="01" title="账号与小机器人绑定" subtitle="本地采集 · 零代码上传" />
          <div className="px-console-chassis grid min-w-0 grid-cols-1 gap-3 p-3.5 sm:grid-cols-2 sm:p-4">
            {/* 左：当前账号与小机器人激活态 */}
            <div className="px-lcd-panel flex min-w-0 flex-col justify-between gap-3 p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                  <PixelAvatarIcon avatar={currentAccount?.avatarEmoji || 'planet'} size={26} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="min-w-0 max-w-full truncate text-sm font-bold text-[#f3ecda]">
                      {publicDemo
                        ? '示范星球访客'
                        : cloud
                          ? cloudEmail || '云端星主'
                          : currentAccount?.displayName || '本机星主'}
                    </span>
                    <span
                      data-testid="profile-robot-bound-badge"
                      className={`border px-1.5 py-0.5 text-[10px] font-bold ${
                        publicDemo
                          ? 'border-[#ebb043] bg-[#2a2112] text-[#ffdb92]'
                          : autoSync.isContinuousSyncConfirmed || autoSync.mode === 'one_time_only'
                            ? 'border-[#52d18c] bg-[#10261b] text-[#7ff0a9]'
                            : 'border-[#ebb043] bg-[#2a2112] text-[#ffdb92]'
                      }`}
                    >
                      {publicDemo ? '示范体验' : autoSync.primaryBadge}
                    </span>
                    {!publicDemo && autoSync.secondaryBadge && (
                      <span
                        data-testid="profile-autosync-status-badge"
                        className={`border px-1.5 py-0.5 text-[10px] font-bold ${
                          autoSync.isContinuousSyncConfirmed
                            ? 'border-[#52d18c] bg-[#10261b] text-[#7ff0a9]'
                            : 'border-[#ebb043] bg-[#2a2112] text-[#ffdb92]'
                        }`}
                      >
                        {autoSync.secondaryBadge}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--console-lcd-mute)]">
                    {publicDemo
                      ? '当前仅展示示范星球，绑定星球码并注册即可开启你的真实星球'
                      : autoSync.summary}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {publicDemo && onCloudRegister ? (
                  <button
                    type="button"
                    data-testid="profile-register-btn"
                    onClick={onCloudRegister}
                    className="px-console-btn-amber cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    开始注册 · 创建我的星球
                  </button>
                ) : null}
                {publicDemo && onCloudLogin ? (
                  <button
                    type="button"
                    data-testid="profile-login-btn"
                    onClick={onCloudLogin}
                    className={`${onCloudRegister ? 'px-console-btn' : 'px-console-btn-amber'} cursor-pointer px-3 py-1.5 text-xs font-bold`}
                  >
                    {onCloudRegister ? '登录同步' : '登录 / 注册开启真实星球'}
                  </button>
                ) : cloud && onCloudLogout ? (
                  <button
                    type="button"
                    disabled={cloudLogoutBusy}
                    onClick={onCloudLogout}
                    className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    {cloudLogoutBusy ? '正在退出…' : '退出登录'}
                  </button>
                ) : null}

                {(publicDemo ? Boolean(onCloudRegister || onCloudLogin) : !robotBound || (cloud && !isDesktopApp)) && (
                  <button
                    type="button"
                    data-testid="profile-replay-binding-btn"
                    onClick={onReplayRobotBinding}
                    className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    {publicDemo
                      ? '绑定本机星球码'
                      : cloud && !isDesktopApp
                        ? '绑定本机星球码'
                        : '立即绑定小机器人'}
                  </button>
                )}
              </div>
            </div>

            {/* 右：本机 AI 工具发现与一键同步（网页端明确区分纯拉云端与本机扫描） */}
            <div className="px-lcd-panel flex min-w-0 flex-col justify-between gap-3 p-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f3ecda]">
                    {cloud && !isDesktopApp ? '云端同步与已发现工具' : '本机 AI 编程工具发现'}
                  </span>
                  {!publicDemo && (
                    <button
                      type="button"
                      data-testid="profile-sync-btn"
                      disabled={syncBusy}
                      onClick={onSyncNow}
                      className="px-console-btn-amber flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                    >
                      <PixelIcon name="sync" size={11} />
                      <span>
                        {syncBusy
                          ? cloud && !isDesktopApp
                            ? '拉取中…'
                            : '同步中…'
                          : cloud && !isDesktopApp
                            ? '刷新云端进度'
                            : '立即同步'}
                      </span>
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {CORE_TOOLS.map((tool) => {
                    const active = detectedSet.has(tool.id);
                    return (
                      <span
                        key={tool.id}
                        className={`border px-2 py-0.5 text-[11px] font-medium ${
                          active
                            ? 'border-[#52d18c] bg-[#11281d] text-[#8ff5b5]'
                            : 'border-[#2f3d5c] bg-[#141c2f] text-[#7c8eb3]'
                        }`}
                      >
                        {tool.label}
                      </span>
                    );
                  })}
                </div>
              </div>
              {syncRecovery && !publicDemo && (
                <SyncRecoveryBanner
                  state={syncRecovery}
                  surface="profile"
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
                          } else {
                            onReplayRobotBinding();
                          }
                        }
                      : undefined
                  }
                  onOpenFeedback={(prefill) => {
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
                      feedbackBoxRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
                    }, 60);
                  }}
                />
              )}
              {syncNotice ? (
                <p
                  className={`text-[11px] ${
                    syncNotice.isError ? 'text-[#ff9ea8]' : 'text-[#8ff5b5]'
                  }`}
                >
                  {syncNotice.text}
                </p>
              ) : (
                <p className="text-[11px] text-[var(--console-lcd-mute)]">
                  仅统计有效 Token 数量，绝不读取或上传任何代码与对话原文。
                </p>
              )}
            </div>

            {/* 底部跨列：已授权设备管理与真实本机运行状态（仅云端真实登录态） */}
            {cloud && !publicDemo && (
              <div
                data-testid="profile-collector-devices-panel"
                className="px-lcd-panel flex min-w-0 flex-col gap-2.5 p-3 sm:col-span-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#ffcb70]">已授权采集设备与真实运行状态</span>
                  <button
                    type="button"
                    data-testid="profile-generate-pair-code-btn"
                    disabled={pairBusy}
                    onClick={() => void handleGeneratePairCode()}
                    className="px-console-btn cursor-pointer px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                  >
                    {pairBusy ? '生成中…' : '生成一次性配对码'}
                  </button>
                </div>

                {(() => {
                  if (autoSync.mode === 'desktop_active') {
                    return (
                      <div
                        data-testid="profile-autosync-banner"
                        className="flex items-start gap-2 border border-[#244c36] bg-[#10261b] px-2.5 py-1.5 text-[11px] text-[#a9f5bc]"
                      >
                        <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#5be37d]" />
                        <span>{autoSync.summary}</span>
                      </div>
                    );
                  }
                  if (autoSync.mode === 'device_connected') {
                    return (
                      <div
                        data-testid="profile-autosync-banner"
                        className="flex items-start gap-2 border border-[#244c36] bg-[#10261b] px-2.5 py-1.5 text-[11px] text-[#a9f5bc]"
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
                        data-testid="profile-autosync-banner"
                        className="flex items-start gap-2 border border-[#293856] bg-[#152035] px-2.5 py-1.5 text-[11px] text-[#cbd5e1]"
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
                      data-testid="profile-autosync-banner"
                      className="flex items-start gap-2 border border-[#5e4520] bg-[#2a2013] px-2.5 py-1.5 text-[11px] text-[#ffe094]"
                    >
                      <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 bg-[#ebb043]" />
                      <span>
                        <b>{autoSync.primaryBadge} · 自动同步未开启</b> · {autoSync.summary}
                      </span>
                    </div>
                  );
                })()}

                {pairCodeInfo && (
                  <div className="flex flex-col gap-1.5 border-2 border-[#ebb043] bg-[#12192a] p-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#ffcb70]">10 分钟一次性配对码（仅限用量上报）</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(pairCodeInfo.pairCode).then(() => setPairCopied(true)).catch(() => {});
                        }}
                        className="cursor-pointer text-[11px] font-bold text-[#5be37d] hover:underline"
                      >
                        {pairCopied ? '已复制' : '复制配对码'}
                      </button>
                    </div>
                    <code
                      data-testid="profile-pair-code-value"
                      className="block break-all border border-[#080b12] bg-[#0a0f18] px-2 py-1 font-mono text-[11px] text-[#f3ecda]"
                    >
                      {pairCodeInfo.pairCode}
                    </code>
                    <span className="text-[10px] text-[var(--console-lcd-mute)]">
                      服务端锁定起始日 {pairCodeInfo.bindingLogicalDate} · 仅消费一次 · 绝不含网页登录凭证
                    </span>
                  </div>
                )}

                {devicesError && (
                  <div className="border border-rose-500/70 bg-rose-950/60 px-2.5 py-1.5 text-[11px] text-rose-200">
                    {devicesError}
                  </div>
                )}

                {devicesLoading ? (
                  <div className="text-[11px] text-[var(--console-lcd-mute)]">正在读取已授权设备…</div>
                ) : devices.length > 0 ? (
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {devices.map((dev) => (
                      <div
                        key={dev.deviceId}
                        className="flex items-center justify-between gap-2 border border-[#25324b] bg-[#11192a] px-2.5 py-2 text-[11px]"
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
          </div>
        </section>

        {/* 模块 02：偏好与关于 */}
        <section className="flex flex-col gap-3" aria-label="偏好与关于">
          <SectionTitle index="02" title="偏好与关于" subtitle="声景 · 画面 · 反馈与作者" />
          <div className="px-console-chassis flex flex-col gap-3 p-3.5 sm:p-4">
            {/* 偏好与重看快捷操作（正式版隐藏一次性体验重放自测入口，仅公开体验版保留） */}
            <div className="flex flex-wrap items-center gap-2">
              <AmbientSoundControl biome={activeBiome} isDark={isDark} />
              {onTogglePlanetFrameless && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={planetFrameless}
                  data-testid="profile-frameless-toggle"
                  onClick={onTogglePlanetFrameless}
                  className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
                    planetFrameless ? 'px-console-btn-amber' : 'px-console-btn'
                  }`}
                >
                  <PixelIcon name="tile" size={12} />
                  <span>界面风格：{planetFrameless ? '无框宇宙' : '主机边框'}</span>
                </button>
              )}
              {onToggleScanlines && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={scanlinesOn}
                  data-testid="profile-scanlines-toggle"
                  onClick={onToggleScanlines}
                  className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
                    scanlinesOn ? 'px-console-btn-amber' : 'px-console-btn'
                  }`}
                >
                  <span>CRT 扫描线：{scanlinesOn ? '开' : '关'}</span>
                </button>
              )}
              {publicDemo && (
                <>
                  <button
                    type="button"
                    data-testid="profile-replay-onboarding-btn"
                    onClick={onOpenOnboarding}
                    className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    重看引导
                  </button>
                  {onReplayCoach && (
                    <button
                      type="button"
                      onClick={onReplayCoach}
                      className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                    >
                      重看机器人讲解
                    </button>
                  )}
                </>
              )}
            </div>

            {/* 问题反馈（可折叠） */}
            <div ref={feedbackBoxRef} className="px-deck-well p-3">
              <button
                type="button"
                aria-expanded={feedbackExpanded}
                onClick={() => setFeedbackExpanded((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between text-xs font-bold"
              >
                <span className="flex items-center gap-1.5">
                  <PixelIcon name="mail" size={12} />
                  <span>问题反馈与功能建议</span>
                </span>
                <span>{feedbackExpanded ? '收起' : '展开'}</span>
              </button>
              {feedbackExpanded && (
                <div className="mt-2.5 flex flex-col gap-2">
                  <div className="grid grid-cols-3 gap-1.5 text-xs">
                    {(
                      [
                        ['bug', 'Bug 反馈'],
                        ['missing_tool', '工具兼容'],
                        ['suggestion', '体验建议'],
                      ] as const
                    ).map(([cat, label]) => (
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
                  {feedbackMeta && (
                    <p className="text-[11px] opacity-75">
                      已按当前同步状态预填说明，可自由修改；不会自动附带原始日志或凭证，点击提交后才会发送。
                    </p>
                  )}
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
                      className={`border-2 px-2 py-1 text-[11px] ${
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
                    data-testid="profile-feedback-submit-btn"
                    disabled={feedbackBusy}
                    onClick={() => void handleSubmitFeedback()}
                    className="px-console-btn-amber cursor-pointer self-start px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    {feedbackBusy ? '提交中…' : feedbackStatus?.canRetry ? '重试提交' : '提交反馈'}
                  </button>
                </div>
              )}
            </div>

            {/* macOS 桌面端常驻下载入口（仅 Web 端显示，Electron 桌面端隐藏） */}
            {!isDesktopApp && (
              <div
                data-testid="profile-mac-download-row"
                className="px-deck-well flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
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
                <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                  <a
                    href={MAC_DESKTOP_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="profile-mac-download-link"
                    onClick={() => trackEvent('download_dmg_click')}
                    className="px-console-btn-amber inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold no-underline"
                  >
                    <PixelIcon name="download" size={12} />
                    <span>下载 macOS 安装包</span>
                  </a>
                  <MacInstallGuideTrigger testId="profile-mac-install-guide-btn" />
                </div>
              </div>
            )}

            {/* 联系作者邮箱 + 折叠赞赏码 */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="px-deck-well flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold opacity-80">
                    <PixelIcon name="mail" size={12} />
                    <span>联系作者</span>
                  </div>
                  <a
                    href={`mailto:${AUTHOR_EMAIL}`}
                    className="mt-0.5 block truncate font-mono text-xs font-bold underline decoration-[var(--console-ink)]/40 underline-offset-2"
                  >
                    {AUTHOR_EMAIL}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAuthorEmail()}
                  className={`shrink-0 cursor-pointer px-2.5 py-1 text-[11px] font-bold ${
                    emailCopied ? 'px-console-btn-amber' : 'px-console-btn'
                  }`}
                >
                  {emailCopied ? '已复制' : '复制'}
                </button>
              </div>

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
                  className="flex w-full cursor-pointer items-center justify-between text-xs font-bold"
                >
                  <span className="flex items-center gap-1.5">
                    <PixelIcon name="coffee" size={12} />
                    <span>请灵屿喝杯咖啡</span>
                  </span>
                  <span>{sponsorExpanded ? '收起' : '展开'}</span>
                </button>
                {sponsorExpanded && (
                  <div className="mt-2.5 flex flex-col items-center gap-2">
                    <p className="text-[11px] leading-relaxed opacity-80">
                      灵屿核心功能永久免费，欢迎自愿支持独立开发与新奇观创作。
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/assets/wechat-sponsor-qr.jpg"
                      alt="微信赞赏码：请灵屿喝杯咖啡"
                      width={168}
                      height={168}
                      loading="lazy"
                      className="h-[168px] w-[168px] border-2 border-[var(--console-ink)] bg-white object-contain p-1.5"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
