'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import { trackEvent } from '@/lib/analytics';
import type { AccountSummary } from '@/server/accounts';

const AUTHOR_EMAIL = '421467016@qq.com';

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
  currentAccount?: AccountSummary;
  currentLogicalDate?: string;
  todayTokens: number;
  totalTokens: number;
  pendingOverflowDays: number;
  syncBusy: boolean;
  syncNotice: { text: string; isError?: boolean } | null;
  onSyncNow: () => void;
  onOpenAccountSwitcher: () => void;
  onOpenTimeline: () => void;
  onOpenOnboarding: () => void;
  onOpenAdoptionPreview?: () => void;
  onOpenRecap?: () => void;
  canOpenRecap: boolean;
  scanlinesOn: boolean;
  onToggleScanlines: () => void;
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
  currentAccount,
  currentLogicalDate,
  todayTokens,
  totalTokens,
  pendingOverflowDays,
  syncBusy,
  syncNotice,
  onSyncNow,
  onOpenAccountSwitcher,
  onOpenTimeline,
  onOpenOnboarding,
  onOpenAdoptionPreview,
  onOpenRecap,
  canOpenRecap,
  scanlinesOn,
  onToggleScanlines,
  onCopyCollectCmd,
}: AccountSettingsDrawerProps) {
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'missing_tool' | 'suggestion'>('bug');
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [cliExpanded, setCliExpanded] = useState(false);
  const [sponsorExpanded, setSponsorExpanded] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const emailCopyTimerRef = useRef<number | null>(null);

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
        body: JSON.stringify({ category: feedbackCategory, content: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setFeedbackContent('');
      setFeedbackStatus({ text: '已提交反馈，感谢帮助我们改进！' });
    } catch (err) {
      setFeedbackStatus({
        text: err instanceof Error ? err.message : '提交失败，请稍后重试',
        isError: true,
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
                      <div className="flex items-center gap-1 text-[11px] text-[#5be37d]">
                        <span className="inline-block h-1.5 w-1.5 bg-[#5be37d]" />
                        <span>云端档案已连接</span>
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
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccountSwitcher();
                    }}
                    className="px-btn-deck shrink-0 cursor-pointer px-2.5 py-1 text-xs font-bold"
                  >
                    切换存档
                  </button>
                </div>
              )}

              {/* 本机用量同步卡 */}
              <div className="px-lcd-panel flex flex-col gap-2.5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <span className="inline-block h-2 w-2 bg-[#5be37d]" />
                    <span>本机用量同步</span>
                  </span>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={onSyncNow}
                    className="px-btn-deck flex shrink-0 cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                  >
                    <PixelIcon name="sync" size={11} />
                    <span>{syncBusy ? '扫描中…' : '立即同步'}</span>
                  </button>
                </div>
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
        </section>

        {/* 04 画面与反馈 */}
        <section className="flex flex-col gap-2" aria-label="画面与反馈">
          <SectionHeading index="04" title="画面与反馈" />

          {/* CRT 扫描线像素拨片开关 */}
          <div className="px-console-btn flex items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-bold">CRT 扫描线</div>
              <div className="text-[10px] opacity-70">复古显像管微扫描纹理</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={scanlinesOn}
              aria-label="切换 CRT 扫描线"
              onClick={onToggleScanlines}
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 border-2 border-[var(--console-ink)] px-2 py-1 text-[10px] font-bold transition-colors ${
                scanlinesOn
                  ? 'bg-[#ebb043] text-[#1e1610]'
                  : 'bg-[var(--console-well)] text-[var(--fg)] opacity-85'
              }`}
            >
              <span
                className={`inline-block h-2 w-2 border border-[#080b12] ${
                  scanlinesOn ? 'bg-[#5be37d]' : 'bg-[#64748b]'
                }`}
                aria-hidden="true"
              />
              <span className="font-pixel-en leading-none">{scanlinesOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* 问题反馈（折叠展开提交） */}
          <div className="px-deck-well p-3">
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
                  遇到 Bug、未收录的 AI 工具或有想法，都可以直接发给我们。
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
                  disabled={feedbackBusy}
                  onClick={() => void handleSubmitFeedback()}
                  className="px-console-btn-amber w-full cursor-pointer py-1.5 text-xs font-bold disabled:opacity-50"
                >
                  {feedbackBusy ? '提交中…' : '提交反馈'}
                </button>
              </div>
            )}
          </div>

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
