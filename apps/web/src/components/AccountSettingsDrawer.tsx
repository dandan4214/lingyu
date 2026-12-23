'use client';

import React, { useEffect, useState } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import type { AccountSummary } from '@/server/accounts';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

export interface AccountSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  cloud: boolean;
  cloudEmail?: string;
  cloudLogoutBusy?: boolean;
  onCloudLogout?: () => void;
  isDesktopApp: boolean;
  currentAccount?: AccountSummary;
  currentLogicalDate?: string;
  todayTokens: number;
  totalTokens: number;
  hasManualEntries: boolean;
  pendingOverflowDays: number;
  syncBusy: boolean;
  syncNotice: { text: string; isError?: boolean } | null;
  onSyncNow: () => void;
  onSubmitManualTokens: (amount: number) => Promise<void> | void;
  onOpenAccountSwitcher: () => void;
  onOpenTimeline: () => void;
  onOpenOnboarding: () => void;
  onOpenAdoptionPreview?: () => void;
  onOpenRecap?: () => void;
  canOpenRecap: boolean;
  onCopyCollectCmd: (cmd: string) => void;
}

export function AccountSettingsDrawer({
  open,
  onClose,
  cloud,
  cloudEmail,
  cloudLogoutBusy,
  onCloudLogout,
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
  onCopyCollectCmd,
}: AccountSettingsDrawerProps) {
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'missing_tool' | 'suggestion'>('bug');
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [cliExpanded, setCliExpanded] = useState(false);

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
        aria-label="账号与设置"
        onClick={(e) => e.stopPropagation()}
        className="px-console-chassis flex h-full w-[min(360px,94vw)] flex-col gap-3.5 overflow-y-auto p-4"
      >
        <div className="flex items-center justify-between border-b-2 border-[var(--console-ink)] pb-3">
          <div>
            <h2 className="font-pixel text-sm font-bold">系统卡带与设置</h2>
            <p className="text-[11px] opacity-75">采集连接、数据同步与成长档案</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="px-console-btn flex h-7 w-7 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={12} />
          </button>
        </div>

        {/* 账号区（本地多账号卡带 / 云端邮箱账号与退出登录） */}
        {cloud ? (
          <section className="px-lcd-panel flex items-center justify-between gap-2 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#25324b] text-lg">
                🪐
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold">{cloudEmail || '云端星主'}</div>
                <div className="text-[11px] text-[#5be37d]">云端档案已连接</div>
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
          </section>
        ) : (
          <section className="px-lcd-panel flex items-center justify-between gap-2 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#25324b] text-lg">
                {currentAccount?.avatarEmoji ?? '🪐'}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold">{currentAccount?.displayName ?? '默认星主'}</div>
                <div className="text-[11px] text-[var(--console-lcd-mute)]">本地独立存档卡带</div>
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
              切换卡带
            </button>
          </section>
        )}

        {/* 本机采集与同步状态 */}
        <section className="px-lcd-panel flex flex-col gap-2.5 p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <span className="inline-block h-2 w-2 bg-[#5be37d]" />
              <span>本机用量同步</span>
            </span>
            <button
              type="button"
              disabled={syncBusy}
              onClick={onSyncNow}
              className="px-btn-deck flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
            >
              <PixelIcon name="sync" size={11} />
              <span>{syncBusy ? '扫描中…' : '立即同步'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="border-2 border-[#080b12] bg-[#1a2438] px-2.5 py-1.5">
              <div className="text-[var(--console-lcd-mute)]">今日有效 Token</div>
              <div className="font-pixel-en text-sm font-bold text-[#ffcb70] tabular-nums">{fmtTokens(todayTokens)}</div>
            </div>
            <div className="border-2 border-[#080b12] bg-[#1a2438] px-2.5 py-1.5">
              <div className="text-[var(--console-lcd-mute)]">当前星球累计</div>
              <div className="font-pixel-en text-sm font-bold text-[#5be37d] tabular-nums">{fmtTokens(totalTokens)}</div>
            </div>
          </div>
          <div className="text-[11px] text-[var(--console-lcd-mute)]">
            逻辑日：{currentLogicalDate ?? '—'}（凌晨 04:00 定格，仅汇总本机用量数字）
          </div>
          {pendingOverflowDays > 0 && (
            <div className="border-2 border-[#ebb043] bg-[#2c2416] px-2.5 py-1.5 text-[11px] text-[#ffe094]">
              当前星球已满 30 块，另有 <b>{pendingOverflowDays} 天</b> 新能量暂存，封存后自动点亮下一颗新星。
            </div>
          )}
          {syncNotice && (
            <div
              className={`border-2 px-2.5 py-1.5 text-[11px] ${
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
        </section>

        {/* 快捷记录与引导入口 */}
        <section className="flex flex-col gap-2">
          <div className="font-pixel text-[11px] opacity-75">成长档案与引导</div>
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
              <span>30 天成长时间轴</span>
            </span>
            <span>›</span>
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
                <span>查看昨日定格回顾</span>
              </span>
              <span>›</span>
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
              <span>重看成长引导短片</span>
            </span>
            <span>›</span>
          </button>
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
                <PixelIcon name="dice" size={13} />
                <span>重看星核扭蛋仪式</span>
              </span>
              <span>›</span>
            </button>
          )}
        </section>

        {/* 问题与建议反馈（替代原手动补录） */}
        <section className="px-deck-well mt-auto p-3">
          <button
            type="button"
            onClick={() => setFeedbackExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between text-xs font-bold opacity-90 hover:opacity-100"
          >
            <span className="flex items-center gap-1.5">
              <PixelIcon name="note" size={12} />
              <span>点击反馈（Bug / 未收录内容）</span>
            </span>
            <span>{feedbackExpanded ? '收起 ▴' : '展开 ▾'}</span>
          </button>
          {feedbackExpanded && (
            <div className="mt-2.5 flex flex-col gap-2">
              <p className="text-[11px] opacity-75">
                遇到异常、未收录的 AI 工具或有体验建议，可以直接提交给开发者查验。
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
                  className={`border-2 px-2 py-1 text-[11px] ${
                    feedbackStatus.isError
                      ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                      : 'border-[#5be37d] bg-emerald-950/60 text-[#a9f5bc]'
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
        </section>
      </aside>
    </div>
  );
}
