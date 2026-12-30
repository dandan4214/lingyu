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
  hourly?: Record<string, number>;
}

export interface UsageDashboardModalProps {
  open: boolean;
  onClose: () => void;
  embedded?: boolean;
  planetName: string;
  todayTokens: number;
  todayTierCode: string;
  todayTierName: string;
  totalTokens: number;
  litDays: number;
  heatmapItems: DashboardHeatmapItem[];
  usageInsights: UsageInsightsSummary | null;
  isDemoMode: boolean;
  /** 访客试玩脱敏示范模式：保留完整表格与图表结构，将所有具体数值替换为 *** / XXX 占位 */
  maskedDemo?: boolean;
  dialogTestId?: string;
  todayHourly?: Record<string, number> | null;
  onSelectTile?: (tileIndex: number) => void;
  onSyncNow?: () => void;
  syncBusy?: boolean;
}

const ALL_TOOLS: Array<{ id: CollectorToolId; label: string; color: string }> = [
  { id: 'claude-code', label: 'Claude Code', color: '#e89b2d' },
  { id: 'codex', label: 'Codex', color: '#52d18c' },
  { id: 'antigravity', label: 'Antigravity / Kettu', color: '#2dd4bf' },
  { id: 'workbuddy', label: 'WorkBuddy', color: '#fb7185' },
  { id: 'gemini-cli', label: 'Gemini CLI', color: '#60a5fa' },
  { id: 'opencode', label: 'OpenCode', color: '#c084fc' },
  { id: 'cline', label: 'Cline / Roo Code', color: '#f472b6' },
];

const TOOL_META: Record<CollectorToolId, { label: string; color: string }> = {
  'claude-code': { label: 'Claude Code', color: '#e89b2d' },
  codex: { label: 'Codex', color: '#52d18c' },
  antigravity: { label: 'Antigravity / Kettu', color: '#2dd4bf' },
  workbuddy: { label: 'WorkBuddy', color: '#fb7185' },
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
  kimi: '#38bdf8',
  glm: '#4ade80',
  minimax: '#f472b6',
  other: '#94a3b8',
};

const MODEL_LABELS: Record<string, string> = {
  'claude-opus': 'Claude Opus',
  'claude-sonnet': 'Claude Sonnet',
  'claude-haiku': 'Claude Haiku',
  'gpt-5': 'GPT-5 / Codex',
  'o3/o4': 'o3 / o4',
  'gpt-4': 'GPT-4',
  'gemini-2.5': 'Gemini 2.5',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  kimi: 'Kimi',
  glm: 'GLM',
  minimax: 'MiniMax',
  other: '其他模型',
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
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

function fmtUsd(v: number, prefix = '~$'): string {
  if (!Number.isFinite(v) || v <= 0) return `${prefix}0.00`;
  if (v < 0.01) return '<$0.01';
  if (v >= 100) return `${prefix}${v.toFixed(1)}`;
  return `${prefix}${v.toFixed(2)}`;
}

function computeCacheReadCoverage(params: {
  cacheReadTokens: number;
  inputTotalTokens: number;
  outputTokens: number;
  reportedEntries?: number;
  missingEntries?: number;
}): {
  status: 'known' | 'partial' | 'unknown' | 'empty';
  missingEntries: number;
  hitRatePct: number | null;
} {
  const cacheReadTokens = Math.max(0, Math.round(params.cacheReadTokens || 0));
  const inputTotalTokens = Math.max(0, Math.round(params.inputTotalTokens || 0));
  const outputTokens = Math.max(0, Math.round(params.outputTokens || 0));
  const reportedEntries = Math.max(0, Math.round(params.reportedEntries ?? 0));
  const missingEntries = Math.max(0, Math.round(params.missingEntries ?? 0));
  const denom = cacheReadTokens + inputTotalTokens + outputTokens;

  if (reportedEntries === 0 && missingEntries > 0 && cacheReadTokens === 0) {
    return { status: 'unknown', missingEntries, hitRatePct: null };
  }
  if (denom <= 0 && reportedEntries === 0 && missingEntries === 0) {
    return { status: 'empty', missingEntries: 0, hitRatePct: null };
  }
  const hitRatePct = denom > 0 ? Math.round((cacheReadTokens / denom) * 100) : 0;
  if (missingEntries > 0) {
    return { status: 'partial', missingEntries, hitRatePct };
  }
  return { status: 'known', missingEntries: 0, hitRatePct };
}

function computeStreakDays(items: ReadonlyArray<DashboardHeatmapItem>): number {
  const ordered = [...items].sort((a, b) => a.revealOrder - b.revealOrder);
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
  const todayInput = Math.round(safeToday * 0.56);
  const todayCacheWrite = Math.round(safeToday * 0.16);
  const todayOutput = Math.max(0, safeToday - todayInput - todayCacheWrite);
  const todayCacheRead = Math.round(safeToday * 3.4);

  const totalInput = Math.round(safeTotal * 0.58);
  const totalCacheWrite = Math.round(safeTotal * 0.15);
  const totalOutput = Math.max(0, safeTotal - totalInput - totalCacheWrite);
  const totalCacheRead = Math.round(safeTotal * 3.1);

  const claudeEff = Math.round(safeTotal * 0.42);
  const codexEff = Math.round(safeTotal * 0.24);
  const antigravityEff = Math.round(safeTotal * 0.18);
  const geminiEff = Math.round(safeTotal * 0.10);
  const opencodeEff = Math.max(0, safeTotal - claudeEff - codexEff - antigravityEff - geminiEff);

  const todayUsd = Number(((safeToday / 1_000_000) * 6.8 + (todayCacheRead / 1_000_000) * 0.28).toFixed(2));
  const todayCacheSavedUsd = Number(((todayCacheRead / 1_000_000) * 2.7).toFixed(2));
  const totalUsd = Number(((safeTotal / 1_000_000) * 6.5 + (totalCacheRead / 1_000_000) * 0.26).toFixed(2));
  const totalCacheSavedUsd = Number(((totalCacheRead / 1_000_000) * 2.65).toFixed(2));

  const todayRequestsCount = Math.max(12, Math.round(safeToday / 14_500));
  const requestsCount = Math.max(todayRequestsCount, Math.round(safeTotal / 15_200));

  const burnRatePerMin = Math.max(680, Math.round((safeToday * 0.36) / 60));
  const todayActiveMinutes = Math.min(240, Math.max(18, Math.round(Math.log10(safeToday + 10) * 14)));

  // 24 小时典型开发者编码节奏分布（09-12、14-18、21-23 活跃，14 时最忙）
  const weights = [
    0.01, 0, 0, 0, 0, 0,
    0, 0, 0.02, 0.07, 0.11, 0.09,
    0.03, 0.06, 0.16, 0.13, 0.11, 0.08,
    0.03, 0.02, 0.03, 0.03, 0.02, 0,
  ];
  const hourlyToday = weights.map((w) => Math.round(safeToday * w));
  const avgDayBase = Math.max(120_000, Math.round(safeToday * 0.92));
  const hourlyAvg30d = weights.map((w, h) =>
    Math.round(avgDayBase * (w > 0 ? w * (0.85 + ((h % 3) * 0.12)) : 0)),
  );
  const hourlyBaselineAvg = Math.round(avgDayBase / 11);

  const yesterdaySameTime = Math.round(Math.max(40_000, safeToday * 0.88));
  const todayVsYesterdayPct = Math.round(((safeToday - yesterdaySameTime) / yesterdaySameTime) * 100);

  return {
    updatedAt: new Date().toISOString(),
    windowDays: 30,
    todayLogicalDate: new Date().toISOString().slice(0, 10),
    todayEffectiveTokens: safeToday,
    todayInputTokens: todayInput,
    todayOutputTokens: todayOutput,
    todayCacheCreationTokens: todayCacheWrite,
    todayCacheReadTokens: todayCacheRead,
    todayEstimatedUsd: todayUsd,
    todayCacheSavedUsd,
    todayRequestsCount,
    todayAvgTokensPerRequest: Math.round(safeToday / todayRequestsCount),
    totalEffectiveTokens: safeTotal,
    totalInputTokens: totalInput,
    totalOutputTokens: totalOutput,
    totalCacheCreationTokens: totalCacheWrite,
    totalCacheReadTokens: totalCacheRead,
    totalEstimatedUsd: totalUsd,
    totalCacheSavedUsd,
    requestsCount,
    avgTokensPerRequest: Math.round(safeTotal / requestsCount),
    burnRatePerMin,
    todayActiveMinutes,
    hourlyToday,
    hourlyAvg30d,
    hourlyBaselineAvg,
    busiestHour: 14,
    todayActiveHours: hourlyToday.filter((v) => v > 0).length,
    yesterdaySameTimeEffectiveTokens: yesterdaySameTime,
    todayVsYesterdayPct,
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
          className="block h-2.5"
          style={{
            backgroundColor: i < filled ? color : '#1d273b',
            boxShadow: i < filled ? 'inset 1px 1px 0 rgba(255,255,255,0.28)' : undefined,
          }}
        />
      ))}
    </div>
  );
}

/** 缓存读取 / 输入 / 输出 三色像素分段条（24 格） */
function TokenCompositionBar({
  cacheRead,
  inputTotal,
  output,
}: {
  cacheRead: number;
  inputTotal: number;
  output: number;
}) {
  const total = Math.max(1, cacheRead + inputTotal + output);
  const segments = 24;
  const cacheSegs = cacheRead > 0 ? Math.max(1, Math.round((cacheRead / total) * segments)) : 0;
  const outSegs = output > 0 ? Math.max(1, Math.round((output / total) * segments)) : 0;
  const inputSegs = Math.max(0, segments - cacheSegs - outSegs);

  return (
    <div
      className="grid grid-cols-24 gap-[2px] border-2 border-[#080b12] bg-[#0e1420] p-0.5"
      style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
      aria-hidden="true"
    >
      {Array.from({ length: segments }, (_, i) => {
        let color = '#1d273b';
        if (i < cacheSegs) color = '#60a5fa';
        else if (i < cacheSegs + inputSegs) color = '#ebb043';
        else if (i < cacheSegs + inputSegs + outSegs) color = '#52d18c';
        return (
          <span
            key={i}
            className="block h-2.5"
            style={{
              backgroundColor: color,
              boxShadow: color !== '#1d273b' ? 'inset 1px 1px 0 rgba(255,255,255,0.24)' : undefined,
            }}
          />
        );
      })}
    </div>
  );
}

export function UsageDashboardModal({
  open,
  onClose,
  embedded = false,
  planetName,
  todayTokens,
  todayTierCode,
  todayTierName,
  totalTokens,
  litDays,
  heatmapItems,
  usageInsights,
  isDemoMode,
  maskedDemo = false,
  dialogTestId,
  todayHourly,
  onSelectTile,
  onSyncNow,
  syncBusy = false,
}: UsageDashboardModalProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  useEffect(() => {
    if (!open || embedded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, embedded, onClose]);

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

  // 构造 24 小时今日分布（优先 usageInsights.hourlyToday，老存档自动回退 todayHourly）
  const hourlySeries = useMemo(() => {
    const raw = effectiveInsights?.hourlyToday;
    if (Array.isArray(raw) && raw.length === 24 && raw.some((v) => v > 0)) {
      return raw.map((v) => Math.max(0, Math.round(Number(v) || 0)));
    }
    const fallback = Array.from({ length: 24 }, () => 0);
    if (todayHourly) {
      for (const [hStr, v] of Object.entries(todayHourly)) {
        const h = Number(hStr);
        if (Number.isInteger(h) && h >= 0 && h < 24 && Number.isFinite(v) && v > 0) {
          fallback[h] = Math.round(v);
        }
      }
    }
    return fallback;
  }, [effectiveInsights?.hourlyToday, todayHourly]);

  // 30 天平均水平基线（优先 usageInsights.hourlyBaselineAvg，老存档自动由已点亮地皮小时桶推算）
  const hourlyBaselineAvg = useMemo(() => {
    const direct = effectiveInsights?.hourlyBaselineAvg;
    if (typeof direct === 'number' && Number.isFinite(direct) && direct > 0) {
      return Math.round(direct);
    }
    let sum = 0;
    let activeSlots = 0;
    for (const item of orderedHeatmap) {
      if (!item.lit || !item.hourly) continue;
      for (const v of Object.values(item.hourly)) {
        if (Number.isFinite(v) && v > 0) {
          sum += v;
          activeSlots += 1;
        }
      }
    }
    return activeSlots > 0 ? Math.round(sum / activeSlots) : 0;
  }, [effectiveInsights?.hourlyBaselineAvg, orderedHeatmap]);

  const { busiestHour, todayActiveHours, hourlyPeak } = useMemo(() => {
    let maxVal = 0;
    let maxHour: number | null = null;
    let activeCount = 0;
    for (let h = 0; h < 24; h++) {
      const v = hourlySeries[h] ?? 0;
      if (v > 0) {
        activeCount += 1;
        if (v > maxVal) {
          maxVal = v;
          maxHour = h;
        }
      }
    }
    return {
      busiestHour: maxHour,
      todayActiveHours: activeCount,
      hourlyPeak: Math.max(maxVal, hourlyBaselineAvg, 1),
    };
  }, [hourlySeries, hourlyBaselineAvg]);

  const activeCell = useMemo(() => {
    if (hoveredIdx !== null) {
      return orderedHeatmap.find((item) => item.tileIndex === hoveredIdx) ?? null;
    }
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
  const todayCacheSavedUsd = effectiveInsights?.todayCacheSavedUsd ?? 0;
  const totalCacheSavedUsd = effectiveInsights?.totalCacheSavedUsd ?? 0;
  const todayRequests = effectiveInsights?.todayRequestsCount ?? 0;
  const todayAvgPerReq = effectiveInsights?.todayAvgTokensPerRequest ?? 0;
  const vsYesterdayPct =
    typeof effectiveInsights?.todayVsYesterdayPct === 'number' &&
    Number.isFinite(effectiveInsights.todayVsYesterdayPct)
      ? effectiveInsights.todayVsYesterdayPct
      : null;

  // 三色占比条优先使用今日口径；若今日尚无明细则回退近 30 天窗口
  const useWindowMix =
    (effectiveInsights?.todayInputTokens ?? 0) +
      (effectiveInsights?.todayOutputTokens ?? 0) +
      (effectiveInsights?.todayCacheCreationTokens ?? 0) +
      todayCacheRead ===
      0 &&
    (effectiveInsights?.totalEffectiveTokens ?? 0) + (effectiveInsights?.totalCacheReadTokens ?? 0) > 0;

  const mixCacheRead = useWindowMix
    ? effectiveInsights?.totalCacheReadTokens ?? 0
    : todayCacheRead;
  const mixInputTotal = useWindowMix
    ? (effectiveInsights?.totalInputTokens ?? 0) + (effectiveInsights?.totalCacheCreationTokens ?? 0)
    : (effectiveInsights?.todayInputTokens ?? 0) + (effectiveInsights?.todayCacheCreationTokens ?? 0);
  const mixOutput = useWindowMix
    ? effectiveInsights?.totalOutputTokens ?? 0
    : effectiveInsights?.todayOutputTokens ?? 0;
  const mixReportedEntries = useWindowMix
    ? effectiveInsights?.cacheReadReportedEntries
    : effectiveInsights?.todayCacheReadReportedEntries;
  const mixMissingEntries = useWindowMix
    ? effectiveInsights?.cacheReadMissingEntries
    : effectiveInsights?.todayCacheReadMissingEntries;
  const mixTotalAll = mixCacheRead + mixInputTotal + mixOutput;
  const cacheCoverage = computeCacheReadCoverage({
    cacheReadTokens: mixCacheRead,
    inputTotalTokens: mixInputTotal,
    outputTokens: mixOutput,
    reportedEntries: mixReportedEntries,
    missingEntries: mixMissingEntries,
  });
  const todayCacheCoverage = computeCacheReadCoverage({
    cacheReadTokens: todayCacheRead,
    inputTotalTokens: (effectiveInsights?.todayInputTokens ?? 0) + (effectiveInsights?.todayCacheCreationTokens ?? 0),
    outputTokens: effectiveInsights?.todayOutputTokens ?? 0,
    reportedEntries: effectiveInsights?.todayCacheReadReportedEntries,
    missingEntries: effectiveInsights?.todayCacheReadMissingEntries,
  });
  const cachePct = cacheCoverage.hitRatePct ?? 0;
  const inputPct = mixTotalAll > 0 ? Math.round((mixInputTotal / mixTotalAll) * 100) : 0;
  const outputPct = mixTotalAll > 0 ? Math.max(0, 100 - cachePct - inputPct) : 0;
  const mixSavedUsd = useWindowMix ? totalCacheSavedUsd : todayCacheSavedUsd;

  const totalToolTokens = Math.max(
    1,
    (effectiveInsights?.byTool ?? []).reduce((acc, t) => acc + t.effectiveTokens, 0),
  );
  const totalModelTokens = Math.max(
    1,
    (effectiveInsights?.byModel ?? []).reduce((acc, m) => acc + m.effectiveTokens, 0),
  );
  const detectedSet = new Set<CollectorToolId>(effectiveInsights?.detectedTools ?? []);

  const baselineBottomPct =
    hourlyBaselineAvg > 0 ? Math.min(92, Math.max(8, Math.round((hourlyBaselineAvg / hourlyPeak) * 100))) : 0;

  // 访客脱敏示范模式（maskedDemo）：保留完整专业表格/图表，所有数值统一替换为 *** / XXX 占位
  const mTok = (v: number) => (maskedDemo ? '***' : fmtTokens(v));
  const mUsd = (v: number, prefix = '~$') => (maskedDemo ? '$***' : fmtUsd(v, prefix));
  const mPct = (v: number) => (maskedDemo ? '**%' : `${v}%`);
  const mSignedPct = (v: number) => (maskedDemo ? '+**%' : v >= 0 ? `+${v}%` : `${v}%`);
  const mCount = (v: number) => (maskedDemo ? 'XXX' : String(v));
  const mSmall = (v: number) => (maskedDemo ? 'XX' : String(v));
  const mTier = (code: string) => (maskedDemo ? 'L*' : code);

  if (!open && !embedded) return null;

  const panelContent = (
    <div
      role={embedded ? undefined : 'dialog'}
      aria-modal={embedded ? undefined : 'true'}
      aria-label={maskedDemo ? '示范 Token 用量看板' : 'AI 用量看板'}
      data-testid={dialogTestId}
      data-masked-demo={maskedDemo ? 'true' : undefined}
      className={
        embedded
          ? 'px-console-chassis relative flex w-full flex-col gap-3 p-3 sm:p-4'
          : 'px-console-chassis relative flex max-h-[92dvh] w-full max-w-4xl flex-col gap-3 overflow-y-auto p-3 sm:p-4'
      }
      onClick={embedded ? undefined : (e) => e.stopPropagation()}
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
                  data-testid={maskedDemo ? 'usage-dashboard-masked-badge' : undefined}
                  className={`border border-[var(--console-ink)] px-1.5 py-0.5 text-[11px] font-bold ${
                    isDemoMode || maskedDemo
                      ? 'bg-[#ebb043] text-[#1e1610]'
                      : 'bg-[#1b2437] text-[#52d18c]'
                  }`}
                >
                  {maskedDemo ? '示范预览' : isDemoMode ? '示例数据' : '本地离线统计'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs opacity-75">
                {maskedDemo
                  ? '示范预览 · 绑定本机后解锁你的真实用量'
                  : `${planetName} · 地块成长仅计有效 Token，严格排除缓存命中`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isDemoMode && !maskedDemo && onSyncNow && (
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
            {!embedded && (
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭用量看板"
                className="px-console-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center"
              >
                <PixelIcon name="close" size={13} />
              </button>
            )}
          </div>
        </div>

        {/* 模块 1：今日实时概览（4 联 LCD 像素仪表） */}
        <section aria-label="今日实时概览" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-[var(--console-lcd-mute)]">今日有效 Token</span>
              <span className="border border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]">
                {mTier(todayTierCode)}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-xl font-bold tracking-tight text-[#f3ecda] tabular-nums sm:text-2xl">
                {mTok(displayTodayTokens)}
              </span>
              {vsYesterdayPct !== null && (
                <span
                  title="同比昨日同一逻辑时刻"
                  className={`border border-[#080b12] px-1 py-0.5 text-[10px] font-bold tabular-nums ${
                    vsYesterdayPct >= 0
                      ? 'bg-[#193b2d] text-[#52d18c]'
                      : 'bg-[#3d2125] text-[#f87171]'
                  }`}
                >
                  {mSignedPct(vsYesterdayPct)}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#52d18c]">
              {todayRequests > 0
                ? `${mCount(todayRequests)} 次请求 · 均 ${mTok(todayAvgPerReq)}`
                : `当前地块 · ${todayTierName}`}
            </div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <span className="text-[11px] text-[var(--console-lcd-mute)]">近 1 小时速率</span>
            <div className="text-xl font-bold tracking-tight text-[#ffcb70] tabular-nums sm:text-2xl">
              {mTok(burnRate)}
              <span className="ml-1 text-xs font-normal text-[var(--console-lcd-mute)]">tok/min</span>
            </div>
            <div className="text-[11px] text-[var(--console-lcd-mute)]">
              今日活跃约 {mCount(activeMins)} 分钟
            </div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <span className="text-[11px] text-[var(--console-lcd-mute)]">今日约合费用</span>
            <div className="text-xl font-bold tracking-tight text-[#52d18c] tabular-nums sm:text-2xl">
              {mUsd(todayUsd)}
            </div>
            <div className="text-[11px] text-[var(--console-lcd-mute)]">
              近 30 天累计 {mUsd(totalUsd)}
            </div>
          </div>

          <div className="px-lcd-panel flex flex-col justify-between gap-1.5 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-[var(--console-lcd-mute)]">来自缓存</span>
              {todayCacheSavedUsd > 0 && (
                <span className="border border-[#080b12] bg-[#163449] px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc] tabular-nums">
                  省 {mUsd(todayCacheSavedUsd, '$')}
                </span>
              )}
              {!maskedDemo && todayCacheCoverage.status === 'unknown' && (
                <span className="border border-[#080b12] bg-[#31261a] px-1.5 py-0.5 text-[10px] font-bold text-[#ffcb70]">
                  未上报
                </span>
              )}
            </div>
            <div className="text-xl font-bold tracking-tight text-[#93c5fd] tabular-nums sm:text-2xl">
              {!maskedDemo && todayCacheCoverage.status === 'unknown' ? '未上报' : mTok(todayCacheRead)}
            </div>
            <div className="text-[11px] text-[#ebb043]">
              {maskedDemo
                ? '缓存命中不计入地块成长'
                : todayCacheCoverage.status === 'unknown'
                  ? '日志缺少缓存字段（不按 0% 计算）'
                  : todayCacheCoverage.status === 'partial'
                    ? `含 ${todayCacheCoverage.missingEntries} 条未上报缓存 · 不计入成长`
                    : '缓存命中不计入地块成长'}
            </div>
          </div>
        </section>

        {/* 模块 1.5：Token 构成三色像素分段条（缓存读取 / 输入 / 输出） */}
        {mixTotalAll > 0 && (
          <section aria-label="Token 构成与缓存节省" className="px-lcd-panel flex flex-col gap-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-pixel text-[11px] font-bold text-[#ffcb70]">
                  {useWindowMix ? '近 30 天构成' : '今日构成'}
                </span>
                <span className="text-[#7dd3fc] tabular-nums">
                  {maskedDemo
                    ? `来自缓存 ${mPct(cachePct)} · 节省 ${mUsd(mixSavedUsd, '$')}`
                    : cacheCoverage.status === 'unknown'
                      ? `缓存命中 未上报（${cacheCoverage.missingEntries} 条缺失）`
                      : cacheCoverage.status === 'partial'
                        ? `来自缓存 ${cachePct}%（${cacheCoverage.missingEntries} 条未上报）${mixSavedUsd > 0 ? ` · 节省 ${fmtUsd(mixSavedUsd, '$')}` : ''}`
                        : `来自缓存 ${cachePct}%${mixSavedUsd > 0 ? ` · 节省 ${fmtUsd(mixSavedUsd, '$')}` : ''}`}
                </span>
              </div>
              <span className="text-[11px] text-[#ebb043]">缓存命中不计入地块成长</span>
            </div>

            <TokenCompositionBar
              cacheRead={mixCacheRead}
              inputTotal={mixInputTotal}
              output={mixOutput}
            />

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[var(--console-lcd-mute)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 border border-[#080b12] bg-[#60a5fa]" />
                {!maskedDemo && cacheCoverage.status === 'unknown'
                  ? `缓存读取 未上报（${cacheCoverage.missingEntries} 条缺失）`
                  : `缓存读取 ${mTok(mixCacheRead)} (${mPct(cachePct)})`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 border border-[#080b12] bg-[#ebb043]" />
                输入 {mTok(mixInputTotal)} ({mPct(inputPct)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 border border-[#080b12] bg-[#52d18c]" />
                输出 {mTok(mixOutput)} ({mPct(outputPct)})
              </span>
            </div>
          </section>
        )}

        {/* 模块 2：今日每小时用量像素柱状图 + 30 天平均水平基线 */}
        <section aria-label="今日每小时用量" className="px-lcd-panel flex flex-col gap-2.5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">今日每小时用量</span>
              {hoveredHour !== null && (
                <span className="border border-[#080b12] bg-[#25324b] px-1.5 py-0.5 text-[11px] font-bold text-[#f3ecda] tabular-nums">
                  {String(hoveredHour).padStart(2, '0')}:00 · {mTok(hourlySeries[hoveredHour] ?? 0)}
                </span>
              )}
            </div>
            {hourlyBaselineAvg > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--console-lcd-mute)] tabular-nums">
                <span className="inline-block w-4 border-t-2 border-dashed border-[#ffcb70]" />
                30 天同时段均线 {mTok(hourlyBaselineAvg)}/h
              </span>
            )}
          </div>

          <div className="relative h-20 border-2 border-[#080b12] bg-[#0c121e] px-1.5 pt-2 pb-1">
            {/* 30 天平均水平虚线基线 */}
            {hourlyBaselineAvg > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-1.5 left-1.5 z-10 border-t-2 border-dashed border-[#ffcb70]/75"
                style={{ bottom: `${baselineBottomPct}%` }}
              />
            )}

            <div className="relative z-20 flex h-full items-end gap-[2px] sm:gap-1">
              {hourlySeries.map((val, h) => {
                const heightPct = val <= 0 ? 0 : Math.max(6, Math.round((val / hourlyPeak) * 100));
                const isBusiest = busiestHour === h && val > 0;
                const isHovered = hoveredHour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onMouseEnter={() => setHoveredHour(h)}
                    onMouseLeave={() => setHoveredHour(null)}
                    onFocus={() => setHoveredHour(h)}
                    onBlur={() => setHoveredHour(null)}
                    aria-label={`${h} 时用量 ${mTok(val)}`}
                    title={`${String(h).padStart(2, '0')}:00 · ${mTok(val)} 有效 Token`}
                    className="group flex h-full flex-1 cursor-pointer flex-col justify-end p-0 focus:outline-none"
                  >
                    <span
                      className="block w-full transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          val <= 0
                            ? '#182236'
                            : isBusiest
                              ? '#ebb043'
                              : isHovered
                                ? '#7dd3fc'
                                : '#52d18c',
                        minHeight: val > 0 ? '4px' : '2px',
                        boxShadow: val > 0 ? 'inset 1px 1px 0 rgba(255,255,255,0.28)' : undefined,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-[var(--console-lcd-mute)] tabular-nums">
            <span>00时</span>
            <span>06时</span>
            <span>12时</span>
            <span>18时</span>
            <span>23时</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#26344f] pt-2 text-xs">
            <span className="font-semibold text-[#f3ecda] tabular-nums">
              {busiestHour !== null
                ? `最忙 ${mSmall(busiestHour)} 时 · 今日活跃 ${mSmall(todayActiveHours)} 小时`
                : '今日暂未产生小时记录'}
            </span>
            {vsYesterdayPct !== null && (
              <span className="text-[11px] text-[var(--console-lcd-mute)] tabular-nums">
                同比昨日此时 {mSignedPct(vsYesterdayPct)}
              </span>
            )}
          </div>
        </section>

        {/* 模块 3：近 30 天活跃热力图（30 格像素方阵） */}
        <section aria-label="近 30 天活跃热力图" className="px-lcd-panel flex flex-col gap-2.5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">近 30 天地块活跃热力图</span>
              <span className="border border-[#080b12] bg-[#25324b] px-2 py-0.5 text-[11px] font-bold text-[#52d18c]">
                连续活跃 {mSmall(streakDays)} 天
              </span>
            </div>
            <span className="text-[11px] text-[var(--console-lcd-mute)] tabular-nums">
              已点亮 {mSmall(litDays)} / 30 块 · 累计 {mTok(totalTokens)}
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
                  title={`第 ${idx + 1} 块 · ${item.logicalDate ?? '待点亮'} · ${item.lit ? `${mTok(item.tokens)} (${mTier(item.tierCode)})` : '未破土'}`}
                  style={{ backgroundColor: bg }}
                  className={`flex h-9 cursor-pointer flex-col items-center justify-center border-2 text-[10px] font-bold tabular-nums transition ${
                    item.lit ? 'border-[#080b12] text-[#111722]' : 'border-[#26344f] text-[#6d7f9f]'
                  } ${isActive ? 'ring-2 ring-[#ffcb70] ring-offset-1 ring-offset-[#0c121e]' : ''}`}
                >
                  <span>D{idx + 1}</span>
                  <span className="text-[9px] opacity-85">{item.lit ? mTier(item.tierCode) : '—'}</span>
                </button>
              );
            })}
          </div>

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
                  {activeCell.lit ? `${mTok(activeCell.tokens)} (${mTier(activeCell.tierCode)})` : '未破土'}
                </span>
              </div>
            ) : (
              <span className="text-[var(--console-lcd-mute)]">悬浮或点击任意方格查看当日地块详情</span>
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

        {/* 模块 4：工具 & 模型占比分格条 + 本机自动发现工具徽章 */}
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="px-lcd-panel flex flex-col gap-3 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">AI 工具分布</span>
              <span className="text-[11px] text-[var(--console-lcd-mute)]">
                近 {effectiveInsights?.windowDays ?? 30} 天
              </span>
            </div>

            {effectiveInsights && effectiveInsights.byTool.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-[#26344f] pb-1 text-[10px] text-[var(--console-lcd-mute)]">
                  <span>工具</span>
                  <span>有效 Token · 占比 · 约合费用</span>
                </div>
                {effectiveInsights.byTool.map((row) => {
                  const pct = Math.round((row.effectiveTokens / totalToolTokens) * 100);
                  const meta = TOOL_META[row.tool] ?? { label: row.tool, color: '#94a3b8' };
                  return (
                    <div key={row.tool} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#f3ecda]">{meta.label}</span>
                        <span className="tabular-nums text-[var(--console-lcd-mute)]">
                          {mTok(row.effectiveTokens)} · {mPct(pct)} · {mUsd(row.estimatedUsd)}
                        </span>
                      </div>
                      <PixelSegmentedBar pct={pct} color={meta.color} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-dashed border-[#314366] p-3 text-xs text-[var(--console-lcd-mute)]">
                还没有多工具记录，点右上角「立即扫描」即可从本机日志汇总。
              </div>
            )}

            <div className="border-t border-[#26344f] pt-2.5">
              <div className="mb-1.5 text-[11px] text-[var(--console-lcd-mute)]">
                本机已发现的工具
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

          <div className="px-lcd-panel flex flex-col gap-3 p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-xs font-bold text-[#ffcb70]">模型族占比</span>
              <span className="text-[11px] text-[var(--console-lcd-mute)]">离线价目估算</span>
            </div>

            {effectiveInsights && effectiveInsights.byModel.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between border-b border-[#26344f] pb-1 text-[10px] text-[var(--console-lcd-mute)]">
                  <span>模型族</span>
                  <span>有效 Token · 占比 · 约合费用</span>
                </div>
                {effectiveInsights.byModel.slice(0, 6).map((row) => {
                  const pct = Math.round((row.effectiveTokens / totalModelTokens) * 100);
                  const col = MODEL_COLORS[row.modelFamily] ?? '#94a3b8';
                  return (
                    <div key={row.modelFamily} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#f3ecda]">
                          {MODEL_LABELS[row.modelFamily] ?? row.modelFamily}
                        </span>
                        <span className="tabular-nums text-[var(--console-lcd-mute)]">
                          {mTok(row.effectiveTokens)} · {mPct(pct)} · {mUsd(row.estimatedUsd)}
                        </span>
                      </div>
                      <PixelSegmentedBar pct={pct} color={col} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="border border-dashed border-[#314366] p-3 text-xs text-[var(--console-lcd-mute)]">
                扫描一次本机日志后，这里会按模型显示用量与估算费用。
              </div>
            )}
          </div>
        </section>

        {/* 模块 5：底部透明规范脚注 */}
        <footer className="px-deck-well flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-2">
            <PixelIcon name="shield" size={14} className="shrink-0 text-[#52d18c]" />
            <span>费用按离线价目表估算 · 仅本机解析 · 04:00 切日</span>
          </span>
          <span className="text-[11px] opacity-75">不读取、不上传代码和对话原文</span>
        </footer>
      </div>
  );

  if (embedded) return panelContent;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4"
      onClick={onClose}
    >
      {panelContent}
    </div>
  );
}
