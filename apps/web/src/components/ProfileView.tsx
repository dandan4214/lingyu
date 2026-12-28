'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { MediumType } from '@lingyu/engine';
import type { CollectorToolId, UsageInsightsSummary } from '@lingyu/collector';
import { AmbientSoundControl } from '@/components/AmbientSoundControl';
import { PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import {
  UsageDashboardModal,
  type DashboardHeatmapItem,
} from '@/components/UsageDashboardModal';
import { trackEvent } from '@/lib/analytics';
import type { AccountSummary } from '@/server/accounts';

const AUTHOR_EMAIL = '421467016@qq.com';

const CORE_TOOLS: ReadonlyArray<{ id: CollectorToolId; label: string }> = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'gemini-cli', label: 'Gemini CLI' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'cline', label: 'Cline' },
];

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
  publicDemo: boolean;
  cloud: boolean;
  cloudEmail?: string;
  cloudLogoutBusy?: boolean;
  onCloudLogout?: () => void;
  onCloudLogin?: () => void;
  currentAccount?: AccountSummary;
  robotBound: boolean;
  onReplayRobotBinding: () => void;
  syncBusy: boolean;
  syncNotice: { text: string; isError?: boolean } | null;
  onSyncNow: () => void;
  onOpenAccountSwitcher: () => void;
  // AI 用量看板数据
  planetName: string;
  todayTokens: number;
  todayTierCode: string;
  todayTierName: string;
  totalTokens: number;
  litDays: number;
  heatmapItems: DashboardHeatmapItem[];
  usageInsights: UsageInsightsSummary | null;
  todayHourly?: Record<string, number> | null;
  onSelectTile: (tileIndex: number) => void;
  // 星系与回顾
  archivedCount: number;
  hasMemoryPlanet: boolean;
  onOpenGalaxy: () => void;
  onOpenTimeline: () => void;
  canOpenRecap: boolean;
  onOpenRecap: () => void;
  onOpenAdoption: () => void;
  // 偏好与关于
  activeBiome: MediumType;
  scanlinesOn: boolean;
  onToggleScanlines: () => void;
  onOpenOnboarding: () => void;
}

export function ProfileView({
  isDark,
  publicDemo,
  cloud,
  cloudEmail,
  cloudLogoutBusy,
  onCloudLogout,
  onCloudLogin,
  currentAccount,
  robotBound,
  onReplayRobotBinding,
  syncBusy,
  syncNotice,
  onSyncNow,
  onOpenAccountSwitcher,
  planetName,
  todayTokens,
  todayTierCode,
  todayTierName,
  totalTokens,
  litDays,
  heatmapItems,
  usageInsights,
  todayHourly,
  onSelectTile,
  archivedCount,
  hasMemoryPlanet,
  onOpenGalaxy,
  onOpenTimeline,
  canOpenRecap,
  onOpenRecap,
  onOpenAdoption,
  activeBiome,
  scanlinesOn,
  onToggleScanlines,
  onOpenOnboarding,
}: ProfileViewProps) {
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'missing_tool' | 'suggestion'>('bug');
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<{ text: string; isError?: boolean } | null>(null);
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

  return (
    <div
      data-testid="profile-view"
      className="h-full w-full overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-6 sm:py-6"
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-8">
        {/* 模块 01：账号与绑定状态 */}
        <section className="flex flex-col gap-3" aria-label="账号与绑定状态">
          <SectionTitle index="01" title="账号与绑定状态" subtitle="本地采集 · 零代码上传" />
          <div className="px-console-chassis grid gap-3 p-3.5 sm:grid-cols-2 sm:p-4">
            {/* 左：当前账号与小机器人绑定态 */}
            <div className="px-lcd-panel flex flex-col justify-between gap-3 p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                  <PixelAvatarIcon avatar={currentAccount?.avatarEmoji || 'planet'} size={26} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[#f3ecda]">
                      {publicDemo
                        ? '公开体验访客'
                        : cloud
                          ? cloudEmail || '云端星主'
                          : currentAccount?.displayName || '本机星主'}
                    </span>
                    <span
                      data-testid="profile-robot-bound-badge"
                      className={`border px-1.5 py-0.5 text-[10px] font-bold ${
                        robotBound
                          ? 'border-[#52d18c] bg-[#10261b] text-[#7ff0a9]'
                          : 'border-[#ebb043] bg-[#2a2112] text-[#ffdb92]'
                      }`}
                    >
                      {robotBound ? '小机器人已绑定' : '未绑定小机器人'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--console-lcd-mute)]">
                    {publicDemo
                      ? '当前为公网演示态，登录可同步本机真实星球'
                      : cloud
                        ? '云端账号已连接 · 多端进度实时同步'
                        : '本地独立档案 · 数据保存在本机'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {publicDemo && onCloudLogin ? (
                  <button
                    type="button"
                    onClick={onCloudLogin}
                    className="px-console-btn-amber cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    登录 / 注册云端账号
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
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAccountSwitcher}
                    className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    切换 / 新建本地账号
                  </button>
                )}

                <button
                  type="button"
                  data-testid="profile-replay-binding-btn"
                  onClick={onReplayRobotBinding}
                  className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  {robotBound ? '重新体验绑定' : '立即绑定小机器人'}
                </button>
              </div>
            </div>

            {/* 右：6 大本机 AI 工具发现与一键同步 */}
            <div className="px-lcd-panel flex flex-col justify-between gap-3 p-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f3ecda]">本机 AI 编程工具发现</span>
                  {!publicDemo && (
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={onSyncNow}
                      className="px-console-btn-amber flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                    >
                      <PixelIcon name="sync" size={11} />
                      <span>{syncBusy ? '同步中…' : '立即同步'}</span>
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
          </div>
        </section>

        {/* 模块 02：AI 用量看板（直接内嵌复用） */}
        <section className="flex flex-col gap-3" aria-label="AI 用量看板">
          <SectionTitle index="02" title="AI 用量看板" subtitle="今日速率 · 24h 曲线 · 30 天热力" />
          <UsageDashboardModal
            open
            embedded
            onClose={() => {}}
            planetName={planetName}
            todayTokens={todayTokens}
            todayTierCode={todayTierCode}
            todayTierName={todayTierName}
            totalTokens={totalTokens}
            litDays={litDays}
            heatmapItems={heatmapItems}
            usageInsights={usageInsights}
            isDemoMode={publicDemo}
            todayHourly={todayHourly}
            onSelectTile={onSelectTile}
            onSyncNow={!publicDemo ? onSyncNow : undefined}
            syncBusy={syncBusy}
          />
        </section>

        {/* 模块 03：个人星系与回顾 */}
        <section className="flex flex-col gap-3" aria-label="个人星系与回顾">
          <SectionTitle index="03" title="个人星系与回顾" subtitle="星系收藏 · 历史时间轴 · 全屏寻星" />
          <div className="px-console-chassis grid gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-4 sm:p-4">
            <button
              type="button"
              data-testid="profile-open-galaxy-btn"
              onClick={onOpenGalaxy}
              className="px-deck-well flex cursor-pointer flex-col items-start gap-1.5 p-3 text-left transition hover:brightness-105"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <PixelIcon name="badge" size={13} />
                <span>个人星系</span>
              </span>
              <span className="text-[11px] opacity-75">
                已封存 {archivedCount} 颗{hasMemoryPlanet ? ' · 含零号回忆星' : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTimeline}
              className="px-deck-well flex cursor-pointer flex-col items-start gap-1.5 p-3 text-left transition hover:brightness-105"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <PixelIcon name="calendar" size={13} />
                <span>30 天时间轴</span>
              </span>
              <span className="text-[11px] opacity-75">回看每天地皮与一句话日记</span>
            </button>

            <button
              type="button"
              disabled={!canOpenRecap}
              onClick={onOpenRecap}
              className="px-deck-well flex cursor-pointer flex-col items-start gap-1.5 p-3 text-left transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <PixelIcon name="sparkle" size={13} />
                <span>昨日定格回顾</span>
              </span>
              <span className="text-[11px] opacity-75">
                {canOpenRecap ? '查看昨日 04:00 拍立得定格' : '完成首个逻辑日后解锁'}
              </span>
            </button>

            <button
              type="button"
              data-testid="profile-open-adoption-btn"
              onClick={onOpenAdoption}
              className="px-deck-well flex cursor-pointer flex-col items-start gap-1.5 p-3 text-left transition hover:brightness-105"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <PixelIcon name="planet" size={13} />
                <span>全屏星海寻星</span>
              </span>
              <span className="text-[11px] opacity-75">进入星海浏览候选星球</span>
            </button>
          </div>
        </section>

        {/* 模块 04：偏好与关于 */}
        <section className="flex flex-col gap-3" aria-label="偏好与关于">
          <SectionTitle index="04" title="偏好与关于" subtitle="声景 · 画面 · 反馈与作者" />
          <div className="px-console-chassis flex flex-col gap-3 p-3.5 sm:p-4">
            {/* 偏好一行操作 */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <AmbientSoundControl biome={activeBiome} isDark={isDark} />
                <button
                  type="button"
                  onClick={onToggleScanlines}
                  className={`cursor-pointer px-3 py-1.5 text-xs font-bold ${
                    scanlinesOn ? 'px-console-btn-amber' : 'px-console-btn'
                  }`}
                >
                  CRT 扫描线：{scanlinesOn ? '开' : '关'}
                </button>
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="px-console-btn cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  重看新手引导
                </button>
              </div>
            </div>

            {/* 问题反馈（可折叠） */}
            <div className="px-deck-well p-3">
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
                    disabled={feedbackBusy}
                    onClick={() => void handleSubmitFeedback()}
                    className="px-console-btn-amber cursor-pointer self-start px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    {feedbackBusy ? '提交中…' : '提交反馈'}
                  </button>
                </div>
              )}
            </div>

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
