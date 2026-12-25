'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { MediumType } from '@lingyu/engine';
import type { CollectorToolId, UsageInsightsSummary } from '@lingyu/collector';
import { MEDIUM_REGISTRY } from '@/renderer/palettes';
import { PixelIcon } from '@/components/PixelIcons';

export interface DashboardHeatmapItem {
  tileIndex: number;
  revealOrder: number;
  logicalDate: string | null;
  lit: boolean;
  tokens: number;
  tierCode: string;
  tierName: string;
  medium: MediumType;
  displayTitle: string;
}

export interface UsageDashboardModalProps {
  open: boolean;
  onClose: () => void;
  planetName: string;
  todayTokens: number;
  todayTierCode: string;
  todayTierName: string;
  totalTokens: number;
  litDays: number;
  heatmapItems: DashboardHeatmapItem[];
  usageInsights: UsageInsightsSummary | null;
  isDemoMode: boolean;
  onSelectTile?: (tileIndex: number) => void;
  onSyncNow?: () => void;
  syncBusy?: boolean;
}

const ALL_TOOLS: Array<{ id: CollectorToolId; label: string; color: string }> = [
  { id: 'claude-code', label: 'Claude Code', color: '#e89b2d' },
  { id: 'codex', label: 'Codex', color: '#52d18c' },
  { id: 'antigravity', label: 'Antigravity / Kettu', color: '#2dd4bf' },
  { id: 'gemini-cli', label: 'Gemini CLI', color: '#60a5fa' },
  { id: 'opencode', label: 'OpenCode', color: '#c084fc' },
  { id: 'cline', label: 'Cline / Roo Code', color: '#f472b6' },
];

const TOOL_META: Record<CollectorToolId, { label: string; color: string }> = {
  'claude-code': { label: 'Claude Code', color: '#e89b2d' },
  codex: { label: 'Codex', color: '#52d18c' },
  antigravity: { label: 'Antigravity / Kettu', color: '#2dd4bf' },
  'gemini-cli': { label: 'Gemini CLI', color: '#60a5fa' },
  opencode: { label: 'OpenCode', color: '#c084fc' },
  cline: { label: 'Cline / Roo Code', color: '#f472b6' },
};

const MODEL_COLORS: Record<string, string> = {
  'claude-opus': '#f59e0b',
  'claude-sonnet': '#fb923c',
  'claude-haiku': '#fbbf24',
  'gpt-5': '#34d399',
  'o3/o4': '#2dd4bf',
  'gpt-4': '#10b981',
  'gemini-2.5': '#60a5fa',
  deepseek: '#818cf8',
  qwen: '#a78bfa',
  other: '#94a3b8',
};

const TIER_CELL_BG: Record<string, string> = {
  L0: '#1a2335',
  L1: '#2f6a4f',
  L2: '#3f8a62',
  L3: '#4eb378',
  L4: '#52d18c',
  L5: '#d6a43e',
  L6: '#ebb043',
  L7: '#ffcb52',
};

function fmtTokens(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

function fmtUsd(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '~$0.00';
  if (v < 0.01) return '<$0.01';
  if (v >= 100) return `~$${v.toFixed(1)}`;
  return `~$${v.toFixed(2)}`;
}

function computeStreakDays(items: ReadonlyArray<DashboardHeatmapItem>): number {
  const ordered = [...items].sort((a, b) => a.revealOrder - b.revealOrder);
  // 若存在真实逻辑日，按日期连续性计算；否则按已点亮连续地皮估算
  const datedLit = ordered
    .filter((i) => i.lit && i.logicalDate)
    .map((i) => i.logicalDate!)
    .sort();

  if (datedLit.length >= 2) {
    const unique = [...new Set(datedLit)];
    let streak = 1;
    for (let i = unique.length - 1; i > 0; i--) {
      const cur = Date.parse(`${unique[i]}T12:00:00Z`);
      const prev = Date.parse(`${unique[i - 1]}T12:00:00Z`);
      if (Math.round((cur - prev) / 86_400_000) === 1) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }

  let run = 0;
  let best = 0;
  for (const item of ordered) {
    if (item.lit) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

/**
 * 公开 Demo 态下根据当前今日/累计 Token 实时生成一致的示例看板分布（联动「模拟今日暴涨 Token」）
 */
function buildDemoInsights(todayTokens: number, totalTokens: number, litDays: number): UsageInsightsSummary {
  const safeToday = Math.max(42_000, Math.round(todayTokens));
  const safeTotal = Math.max(safeToday, Math.round(totalTokens));
  const todayCacheRead = Math.round(safeToday * 3.4);
  const totalCacheRead = Math.round(safeTotal * 3.1);

  const claudeEff = Math.round(safeTotal * 0.42);
  const codexEff = Math.round(safeTotal * 0.24);
  const antigravityEff = Math.round(safeTotal * 0.18);
  const geminiEff = Math.round(safeTotal * 0.10);
  const opencodeEff = Math.max(0, safeTotal - claudeEff - codexEff - antigravityEff - geminiEff);

  const todayUsd = Number(((safeToday / 1_000_000) * 6.8 + (todayCacheRead / 1_000_000) * 0.28).toFixed(2));
  const totalUsd = Number(((safeTotal / 1_000_000) * 6.5 + (totalCacheRead / 1_000_000) * 0.26).toFixed(2));

  const burnRatePerMin = Math.max(680, Math.round((safeToday * 0.36) / 60));
  const todayActiveMinutes = Math.min(240, Math.max(18, Math.round(Math.log10(safeToday + 10) * 14)));

  return {
    updatedAt: new Date().toISOString(),
    windowDays: 30,
    todayLogicalDate: new Date().toISOString().slice(0, 10),
    todayEffectiveTokens: safeToday,
    todayCacheReadTokens: todayCacheRead,
    todayEstimatedUsd: todayUsd,
    totalEffectiveTokens: safeTotal,
    totalCacheReadTokens: totalCacheRead,
    totalEstimatedUsd: totalUsd,
    burnRatePerMin,
    todayActiveMinutes,
    byTool: [
      {
        tool: 'claude-code',
        effectiveTokens: claudeEff,
        cacheReadTokens: Math.round(totalCacheRead * 0.44),
        estimatedUsd: Number((totalUsd * 0.46).toFixed(2)),
        entriesCount: Math.max(12, litDays * 14),
      },
      {
        tool: 'codex',
        effectiveTokens: codexEff,
        cacheReadTokens: Math.round(totalCacheRead * 0.22),
        estimatedUsd: Number((totalUsd * 0.21).toFixed(2)),
        entriesCount: Math.max(6, litDays * 8),
      },
      {
        tool: 'antigravity',
        effectiveTokens: antigravityEff,
        cacheReadTokens: Math.round(totalCacheRead * 0.20),
        estimatedUsd: Number((totalUsd * 0.18).toFixed(2)),
        entriesCount: Math.max(5, litDays * 7),
      },
      {
        tool: 'gemini-cli',
        effectiveTokens: geminiEff,
        cacheReadTokens: Math.round(totalCacheRead * 0.09),
        estimatedUsd: Number((totalUsd * 0.09).toFixed(2)),
        entriesCount: Math.max(4, litDays * 4),
      },
      {
        tool: 'opencode',
        effectiveTokens: opencodeEff,
        cacheReadTokens: Math.round(totalCacheRead * 0.05),
        estimatedUsd: Number((totalUsd * 0.06).toFixed(2)),
        entriesCount: Math.max(2, litDays * 2),
      },
    ],
    byModel: [
      {
        modelFamily: 'claude-sonnet',
        effectiveTokens: Math.round(safeTotal * 0.42),
        cacheReadTokens: Math.round(totalCacheRead * 0.44),
        estimatedUsd: Number((totalUsd * 0.39).toFixed(2)),
        entriesCount: Math.max(10, litDays * 13),
      },
      {
        modelFamily: 'gpt-5',
        effectiveTokens: Math.round(safeTotal * 0.27),
        cacheReadTokens: Math.round(totalCacheRead * 0.24),
        estimatedUsd: Number((totalUsd * 0.23).toFixed(2)),
        entriesCount: Math.max(6, litDays * 8),
      },
      {
        modelFamily: 'claude-opus',
        effectiveTokens: Math.round(safeTotal * 0.18),
        cacheReadTokens: Math.round(totalCacheRead * 0.20),
        estimatedUsd: Number((totalUsd * 0.26).toFixed(2)),
        entriesCount: Math.max(3, litDays * 4),
      },
      {
        modelFamily: 'gemini-2.5',
        effectiveTokens: Math.round(safeTotal * 0.13),
        cacheReadTokens: Math.round(totalCacheRead * 0.12),
        estimatedUsd: Number((totalUsd * 0.12).toFixed(2)),
        entriesCount: Math.max(3, litDays * 5),
      },
    ],
    detectedTools: ['claude-code', 'codex', 'antigravity', 'gemini-cli', 'opencode'],
  };
}

/** 12 格像素分格计量条 */
function PixelSegmentedBar({ pct, color }: { pct: number; color: string }) {
  const segments = 12;
  const filled = pct <= 0 ? 0 : Math.max(1, Math.min(segments, Math.round((pct / 100) * segments)));
  return (
    <div className="grid grid-cols-12 gap-0.5 border-2 border-[#080b12] bg-[#0e1420] p-0.5" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className="h-2.5 block"
          style={{
            backgroundColor: i < filled ? color : '#1d273b',
            boxShadow: i < filled ? 'inset 1px 1px 0 rgba(255,255,255,0.28)' : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function UsageDashboardModal({
  open,
  onClose,
  planetName,
  todayTokens,
  todayTierCode,
  todayTierName,
  totalTokens,
  litDays,
  heatmapItems,
  usageInsights,
  isDemoMode,
  onSelectTile,
  onSyncNow,
  syncBusy = false,
}: UsageDashboardModalProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const orderedHeatmap = useMemo(
    () => [...heatmapItems].sort((a, b) => a.revealOrder - b.revealOrder),
    [heatmapItems],
  );

  const streakDays = useMemo(() => computeStreakDays(orderedHeatmap), [orderedHeatmap]);

  const effectiveInsights = useMemo<UsageInsightsSummary | null>(() => {
    if (isDemoMode) {
      return buildDemoInsights(todayTokens, totalTokens, litDays);
    }
    return usageInsights;
  }, [isDemoMode, todayTokens, totalTokens, litDays, usageInsights]);

  const activeCell = useMemo(() => {
    if (hoveredIdx !== null) {
      return orderedHeatmap.find((item) => item.tileIndex === hoveredIdx) ?? null;
    }
    // 默认聚焦最近一块已点亮地皮
    const litList = orderedHeatmap.filter((item) => item.lit);
    return litList[litList.length - 1] ?? orderedHeatmap[0] ?? null;
  }, [hoveredIdx, orderedHeatmap]);

  if (!open) return null;

  const displayTodayTokens = isDemoMode
    ? effectiveInsights?.todayEffectiveTokens ?? todayTokens
    : Math.max(todayTokens, effectiveInsights?.todayEffectiveTokens ?? 0);
  const burnRate = effectiveInsights?.burnRatePerMin ?? 0;
  const activeMins = effectiveInsights?.todayActiveMinutes ?? 0;
  const todayUsd = effectiveInsights?.todayEstimatedUsd ?? 0;
  const totalUsd = effectiveInsights?.totalEstimatedUsd ?? 0;
  const todayCacheRead = effectiveInsights?.todayCacheReadTokens ?? 0;
  const totalToolTokens = Math.max(
    1,
    (effectiveInsights?.byTool ?? []).reduce((acc, t) => acc + t.effectiveTokens, 0),
  );
  const totalModelTokens = Math.max(
    1,
    (effectiveInsights?.byModel ?? []).reduce((acc, m) => acc + m.effectiveTokens, 0),
  );
  const detectedSet = new Set<CollectorToolId>(effectiveInsights?.detectedTools ?? []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI 用量看板"
        className="px-console-chassis relative flex max-h-[92dvh] w-full max-w-4xl flex-col gap-3.5 overflow-y-auto p-3.5 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-2.5 border-b-2 border-[var(--console-ink)] pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[var(--console-ink)] bg-[#ebb043] text-[#1e1610] shadow-[2px_2px_0_var(--console-ink)]">
              <PixelIcon name="chart" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-pixel text-sm font-bold">AI 用量看板</h2>
                <span
                  className={`border border-[var(--console-ink)] px-1.5 py-0.5 text-[11px] font-bold ${
                    isDemoMode
                      ? 'bg-[#ebb043] text-[#1e1610]'
                      : 'bg-[#1b2437] text-[#52d18c]'
                  }`}
                >
                  {isDemoMode ? '示例数据' : '本地离线统计'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs opacity-75">
                {planetName} · 地皮成长仍严格排除缓存命中，按 04:00 切日
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isDemoMode && onSyncNow && (
              <button
                type="button"
                disabled={syncBusy}
                onClick={onSyncNow}
                className="px-console-btn flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold disabled:opacity-50"
              >
                <PixelIcon name="sync" size={12} />
                <span>{syncBusy ? '扫描中…' : '立即扫描'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭用量看板"
              className="px-console-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center"
            >
              <PixelIcon name="close" size={13} />
            </button>
          </div>
        </div>

        {/* 模块 1：今日实时概览（4 联 LCD 像素仪表） */}
        <section aria-label="今日实时概览" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-[var(--console-lcd-mute)]">今日有效 Token</span>
              <span className="border border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]">
                {todayTierCode}
              </span>
            </div>
            <div className="text-xl font-bold tracking-tight text-[#f3ecda] tabular-nums sm:text-2xl">
              {fmtTokens(displayTodayTokens)}
            </div>
            <div className="text-[11px] text-[#52d18c]">当前地皮 · {todayTierName}</div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <span className="text-[11px] text-[var(--console-lcd-mute)]">近 1 小时燃烧速率</span>
            <div className="text-xl font-bold tracking-tight text-[#ffcb70] tabular-nums sm:text-2xl">
              {fmtTokens(burnRate)}
              <span className="ml-1 text-xs font-normal text-[var(--console-lcd-mute)]">tok/min</span>
            </div>
            <div className="text-[11px] text-[var(--console-lcd-mute)]">
              今日活跃约 {activeMins} 分钟
            </div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <span className="text-[11px] text-[var(--console-lcd-mute)]">今日等效 API 价值</span>
            <div className="text-xl font-bold tracking-tight text-[#52d18c] tabular-nums sm:text-2xl">
              {fmtUsd(todayUsd)}
            </div>
            <div className="text-[11px] text-[var(--console-lcd-mute)]">
              近 30 天累计 {fmtUsd(totalUsd)}
            </div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <span className="text-[11px] text-[var(--console-lcd-mute)]">今日缓存命中量</span>
            <div className="text-xl font-bold tracking-tight text-[#93c5fd] tabular-nums sm:text-2xl">
              {fmtTokens(todayCacheRead)}
            </div>
            <div className="text-[11px] text-[#ebb043]">不计入地皮成长</div>
          </div>
        </section>

        {/* 模块 2：近 30 天活跃热力图（30 格像素方阵） */}
        <section aria-label="近 30 天活跃热力图" className="px-lcd-panel flex flex-col gap-2.5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">近 30 天地皮活跃热力图</span>
              <span className="border border-[#080b12] bg-[#25324b] px-2 py-0.5 text-[11px] font-bold text-[#52d18c]">
                连续活跃 {streakDays} 天
              </span>
            </div>
            <span className="text-[11px] text-[var(--console-lcd-mute)] tabular-nums">
              已点亮 {litDays} / 30 块 · 累计 {fmtTokens(totalTokens)}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
            {orderedHeatmap.map((item, idx) => {
              const bg = item.lit ? (TIER_CELL_BG[item.tierCode] ?? '#52d18c') : TIER_CELL_BG.L0;
              const isActive = activeCell?.tileIndex === item.tileIndex;
              return (
                <button
                  key={item.tileIndex}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(item.tileIndex)}
                  onFocus={() => setHoveredIdx(item.tileIndex)}
                  onClick={() => {
                    setHoveredIdx(item.tileIndex);
                    if (onSelectTile) {
                      onSelectTile(item.tileIndex);
                      onClose();
                    }
                  }}
                  title={`第 ${idx + 1} 块 · ${item.logicalDate ?? '待点亮'} · ${item.lit ? `${fmtTokens(item.tokens)} (${item.tierCode})` : '未破土'}`}
                  style={{ backgroundColor: bg }}
                  className={`flex h-9 cursor-pointer flex-col items-center justify-center border-2 text-[10px] font-bold tabular-nums transition ${
                    item.lit ? 'border-[#080b12] text-[#111722]' : 'border-[#26344f] text-[#6d7f9f]'
                  } ${isActive ? 'ring-2 ring-[#ffcb70] ring-offset-1 ring-offset-[#0c121e]' : ''}`}
                >
                  <span>D{idx + 1}</span>
                  <span className="text-[9px] opacity-85">{item.lit ? item.tierCode : '—'}</span>
                </button>
              );
            })}
          </div>

          {/* 选中/悬浮地皮详情条 + 图例 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#26344f] pt-2 text-xs">
            {activeCell ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#f3ecda]">
                <span className="font-bold text-[#ffcb70]">
                  第 {activeCell.revealOrder + 1} 块
                </span>
                <span className="text-[var(--console-lcd-mute)]">
                  {activeCell.logicalDate ?? (isDemoMode ? '示例行程' : '待点亮')}
                </span>
                <span
                  className="inline-flex items-center gap-1 border border-[#080b12] px-1.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: MEDIUM_REGISTRY[activeCell.medium].chip }}
                >
                  {MEDIUM_REGISTRY[activeCell.medium].name}
                </span>
                <span className="truncate">{activeCell.displayTitle}</span>
                <span className="font-bold tabular-nums text-[#52d18c]">
                  {activeCell.lit ? `${fmtTokens(activeCell.tokens)} (${activeCell.tierCode})` : '未破土'}
                </span>
              </div>
            ) : (
              <span className="text-[var(--console-lcd-mute)]">悬浮或点击任意方格查看当日地皮详情</span>
            )}

            <div className="flex items-center gap-1 text-[10px] text-[var(--console-lcd-mute)]">
              <span>少</span>
              {(['L0', 'L1', 'L3', 'L5', 'L7'] as const).map((lv) => (
                <span
                  key={lv}
                  className="inline-block h-2.5 w-2.5 border border-[#080b12]"
                  style={{ backgroundColor: TIER_CELL_BG[lv] }}
                />
              ))}
              <span>满</span>
            </div>
          </div>
        </section>

        {/* 模块 3：工具 & 模型占比分格条 + 本机自动发现工具徽章 */}
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* 左：AI 工具占比 + 自动发现状态 */}
          <div className="px-lcd-panel flex flex-col gap-3 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">AI 工具分布</span>
              <span className="text-[11px] text-[var(--console-lcd-mute)]">
                近 {effectiveInsights?.windowDays ?? 30} 天
              </span>
            </div>

            {effectiveInsights && effectiveInsights.byTool.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {effectiveInsights.byTool.map((row) => {
                  const pct = Math.round((row.effectiveTokens / totalToolTokens) * 100);
                  const meta = TOOL_META[row.tool] ?? { label: row.tool, color: '#94a3b8' };
                  return (
                    <div key={row.tool} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#f3ecda]">{meta.label}</span>
                        <span className="tabular-nums text-[var(--console-lcd-mute)]">
                          {fmtTokens(row.effectiveTokens)} · {pct}% · {fmtUsd(row.estimatedUsd)}
                        </span>
                      </div>
                      <PixelSegmentedBar pct={pct} color={meta.color} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-dashed border-[#314366] p-3 text-xs text-[var(--console-lcd-mute)]">
                暂未采集到多工具拆分记录。点击右上角「立即扫描」即可离线汇总本机 AI 工具日志。
              </div>
            )}

            {/* 本机自动发现工具状态徽章 */}
            <div className="border-t border-[#26344f] pt-2.5">
              <div className="mb-1.5 text-[11px] text-[var(--console-lcd-mute)]">
                本机自动发现工具（零配置）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_TOOLS.map((tool) => {
                  const found = detectedSet.has(tool.id);
                  return (
                    <span
                      key={tool.id}
                      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-semibold ${
                        found
                          ? 'border-[#080b12] bg-[#1e2d45] text-[#f3ecda]'
                          : 'border-[#25324b] bg-[#101726] text-[#697b9b]'
                      }`}
                    >
                      <span
                        className="inline-block h-2 w-2 border border-[#080b12]"
                        style={{ backgroundColor: found ? '#52d18c' : '#334155' }}
                      />
                      <span>{tool.label}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 右：模型族占比 */}
          <div className="px-lcd-panel flex flex-col gap-3 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">模型族占比</span>
              <span className="text-[11px] text-[var(--console-lcd-mute)]">离线价目估算</span>
            </div>

            {effectiveInsights && effectiveInsights.byModel.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {effectiveInsights.byModel.slice(0, 6).map((row) => {
                  const pct = Math.round((row.effectiveTokens / totalModelTokens) * 100);
                  const col = MODEL_COLORS[row.modelFamily] ?? '#94a3b8';
                  return (
                    <div key={row.modelFamily} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#f3ecda]">{row.modelFamily}</span>
                        <span className="tabular-nums text-[var(--console-lcd-mute)]">
                          {fmtTokens(row.effectiveTokens)} · {pct}% · {fmtUsd(row.estimatedUsd)}
                        </span>
                      </div>
                      <PixelSegmentedBar pct={pct} color={col} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-dashed border-[#314366] p-3 text-xs text-[var(--console-lcd-mute)]">
                完成一次本地日志扫描后，将自动按 Claude / GPT / Gemini 等模型族汇总分布与等效 API 价值。
              </div>
            )}

            <div className="mt-auto border-t border-[#26344f] pt-2 text-[11px] leading-relaxed text-[var(--console-lcd-mute)]">
              等效 API 价值按公开官方百万 Token 价目表离线估算（含输入、输出与缓存权重），仅供参考，不产生实际扣费。
            </div>
          </div>
        </section>

        {/* 模块 4：底部透明隐私声明条 */}
        <footer className="px-deck-well flex items-center gap-2 px-3 py-2 text-xs">
          <PixelIcon name="shield" size={14} className="shrink-0 text-[#52d18c]" />
          <span>仅在本地离线解析 AI 工具日志，绝不读取或上传代码与对话原文。</span>
        </footer>
      </div>
    </div>
  );
}
