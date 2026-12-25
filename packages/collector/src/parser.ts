export type CollectorToolId = 'claude-code' | 'codex' | 'antigravity' | 'gemini-cli' | 'opencode' | 'cline';

export type RawUsageSource = 'claude_code' | 'codex' | 'antigravity' | 'gemini_cli' | 'opencode' | 'cline';

export interface RawUsageEntry {
  /** ISO 时间戳 */
  timestamp: string;
  /** 来源工具（仅本地解析，绝不上传服务端） */
  source: RawUsageSource;
  /** 可选模型名（仅本地用于看板模型族归类与费用估算，绝不上传服务端） */
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheCreationTokens?: number;
  /** cache read 在本地会被严格排除，不计入有效养成 Token，仅用于看板展示 */
  cacheReadTokens?: number;
}

export interface DailyHourlySummary {
  /** 本地日期 YYYY-MM-DD（按 04:00 切日规则归属） */
  logicalDate: string;
  /** 本地小时 0..23 */
  hour: number;
  /** 仅含 input + output + cacheCreation，不含 cacheRead */
  tokens: number;
}

export interface ModelPricingRate {
  /** 输入单价（USD / 1M tokens） */
  inputPerM: number;
  /** 输出单价（USD / 1M tokens） */
  outputPerM: number;
  /** 缓存写入单价（USD / 1M tokens） */
  cacheWritePerM: number;
  /** 缓存读取单价（USD / 1M tokens） */
  cacheReadPerM: number;
}

export interface ToolUsageBreakdown {
  tool: CollectorToolId;
  effectiveTokens: number;
  cacheReadTokens: number;
  estimatedUsd: number;
  entriesCount: number;
}

export interface ModelUsageBreakdown {
  modelFamily: string;
  effectiveTokens: number;
  cacheReadTokens: number;
  estimatedUsd: number;
  entriesCount: number;
}

export interface UsageInsightsSummary {
  /** 统计生成时间 ISO */
  updatedAt: string;
  /** 统计窗口天数 */
  windowDays: number;
  /** 今日逻辑日 YYYY-MM-DD（04:00 切日） */
  todayLogicalDate: string;
  /** 今日有效 Token（仅 input + output + cacheCreation，与地皮口径一致） */
  todayEffectiveTokens: number;
  /** 今日缓存命中量（不计入地皮成长） */
  todayCacheReadTokens: number;
  /** 今日等效 API 价值（USD） */
  todayEstimatedUsd: number;
  /** 窗口内累计有效 Token */
  totalEffectiveTokens: number;
  /** 窗口内累计缓存命中量（不计入地皮成长） */
  totalCacheReadTokens: number;
  /** 窗口内累计等效 API 价值（USD） */
  totalEstimatedUsd: number;
  /** 最近 1 小时燃烧速率（有效 Token / 分钟） */
  burnRatePerMin: number;
  /** 今日估算活跃分钟数 */
  todayActiveMinutes: number;
  /** 按工具拆分统计（按 effectiveTokens 降序） */
  byTool: ToolUsageBreakdown[];
  /** 按模型族拆分统计（按 effectiveTokens 降序） */
  byModel: ModelUsageBreakdown[];
  /** 本机已自动探测到目录或日志的工具列表 */
  detectedTools: CollectorToolId[];
}

export const MODEL_PRICING_PER_MILLION: Record<string, ModelPricingRate> = {
  'claude-opus': { inputPerM: 15, outputPerM: 75, cacheWritePerM: 18.75, cacheReadPerM: 1.5 },
  'claude-sonnet': { inputPerM: 3, outputPerM: 15, cacheWritePerM: 3.75, cacheReadPerM: 0.3 },
  'claude-haiku': { inputPerM: 0.8, outputPerM: 4, cacheWritePerM: 1.0, cacheReadPerM: 0.08 },
  'gpt-5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.125 },
  'o3/o4': { inputPerM: 2.0, outputPerM: 8.0, cacheWritePerM: 2.0, cacheReadPerM: 0.5 },
  'gpt-4': { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 2.5, cacheReadPerM: 1.25 },
  'gemini-2.5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.31 },
  deepseek: { inputPerM: 0.27, outputPerM: 1.1, cacheWritePerM: 0.27, cacheReadPerM: 0.07 },
  qwen: { inputPerM: 0.4, outputPerM: 1.2, cacheWritePerM: 0.4, cacheReadPerM: 0.1 },
  other: { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 3.0, cacheReadPerM: 0.25 },
};

export function normalizeToolId(source: RawUsageSource): CollectorToolId {
  switch (source) {
    case 'claude_code':
      return 'claude-code';
    case 'codex':
      return 'codex';
    case 'antigravity':
      return 'antigravity';
    case 'gemini_cli':
      return 'gemini-cli';
    case 'opencode':
      return 'opencode';
    case 'cline':
      return 'cline';
  }
}

export function normalizeModelFamily(model?: string | null, fallbackSource?: RawUsageSource): string {
  const raw = (model ?? '').trim().toLowerCase();
  if (raw) {
    if (raw.includes('opus')) return 'claude-opus';
    if (raw.includes('sonnet')) return 'claude-sonnet';
    if (raw.includes('haiku')) return 'claude-haiku';
    if (raw.includes('gpt-5') || raw.includes('gpt5') || raw.includes('codex')) return 'gpt-5';
    if (/(^|[-_/])o[134]($|[-_/.])/.test(raw)) return 'o3/o4';
    if (raw.includes('gpt-4') || raw.includes('gpt4')) return 'gpt-4';
    if (raw.includes('gemini-2.5') || raw.includes('gemini-2.0') || raw.includes('gemini-3') || raw.includes('gemini')) {
      return 'gemini-2.5';
    }
    if (raw.includes('deepseek')) return 'deepseek';
    if (raw.includes('qwen')) return 'qwen';
    if (raw.includes('claude')) return 'claude-sonnet';
    return 'other';
  }
  switch (fallbackSource) {
    case 'claude_code':
      return 'claude-sonnet';
    case 'codex':
      return 'gpt-5';
    case 'antigravity':
    case 'gemini_cli':
      return 'gemini-2.5';
    case 'opencode':
    case 'cline':
      return 'claude-sonnet';
    default:
      return 'other';
  }
}

/**
 * 纯离线静态价目表估算单条记录的等效 API 价值（USD）
 * 仅用于「AI 用量看板」展示，绝不影响地皮成长计算。
 */
export function estimateEntryUsd(entry: RawUsageEntry): number {
  const family = normalizeModelFamily(entry.model, entry.source);
  const rate = MODEL_PRICING_PER_MILLION[family] ?? MODEL_PRICING_PER_MILLION.other!;
  const inp = Math.max(0, Number(entry.inputTokens ?? 0) || 0);
  const out = Math.max(0, Number(entry.outputTokens ?? 0) || 0);
  const cc = Math.max(0, Number(entry.cacheCreationTokens ?? 0) || 0);
  const cr = Math.max(0, Number(entry.cacheReadTokens ?? 0) || 0);
  return (
    (inp * rate.inputPerM +
      out * rate.outputPerM +
      cc * rate.cacheWritePerM +
      cr * rate.cacheReadPerM) /
    1_000_000
  );
}

/**
 * 按凌晨 04:00 切日规则计算某时间戳对应的逻辑日 YYYY-MM-DD
 */
export function getLogicalDateForTime(dt: Date): string {
  const shifted = new Date(dt.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * 计算单条记录的有效 Token（严格排除 cacheRead）
 */
export function computeEffectiveTokens(entry: RawUsageEntry): number {
  const inp = Math.max(0, Number(entry.inputTokens ?? 0) || 0);
  const out = Math.max(0, Number(entry.outputTokens ?? 0) || 0);
  const cc = Math.max(0, Number(entry.cacheCreationTokens ?? 0) || 0);
  return Math.round(inp + out + cc);
}

/**
 * 按本地凌晨 04:00 切日规则，将一组本地记录聚合为可上传的最小匿名小时桶
 * 注意：输出中不包含模型名、项目路径、提示词内容或任何隐私字段。
 */
export function aggregateUsageEntries(entries: ReadonlyArray<RawUsageEntry>): DailyHourlySummary[] {
  const map = new Map<string, DailyHourlySummary>();

  for (const e of entries) {
    const tokens = computeEffectiveTokens(e);
    if (tokens <= 0) continue;
    const dt = new Date(e.timestamp);
    if (Number.isNaN(dt.getTime())) continue;

    // 凌晨 00:00~03:59 归属前一个逻辑日
    const logicalDate = getLogicalDateForTime(dt);
    const hour = dt.getHours();
    const key = `${logicalDate}#${hour}`;

    const cur = map.get(key);
    if (cur) cur.tokens += tokens;
    else map.set(key, { logicalDate, hour, tokens });
  }

  return [...map.values()].sort((a, b) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate),
  );
}

function roundUsd(val: number): number {
  return Math.round(val * 10_000) / 10_000;
}

/**
 * 聚合看板指标摘要（按工具/模型分布、最近 1 小时燃烧速率、缓存命中量、离线等效 API 价值）
 * 注意：缓存命中量与费用仅用于看板展示，绝不改变地皮成长口径。
 */
export function summarizeUsageInsights(
  entries: ReadonlyArray<RawUsageEntry>,
  options: {
    now?: Date;
    windowDays?: number;
    detectedTools?: ReadonlyArray<CollectorToolId>;
  } = {},
): UsageInsightsSummary {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const oneHourAgoMs = nowMs - 60 * 60 * 1000;
  const todayLogicalDate = getLogicalDateForTime(now);
  const windowDays = Math.max(1, Math.min(90, options.windowDays ?? 30));

  const toolMap = new Map<CollectorToolId, ToolUsageBreakdown>();
  const modelMap = new Map<string, ModelUsageBreakdown>();
  const detectedSet = new Set<CollectorToolId>(options.detectedTools ?? []);
  const todayActiveMinuteBuckets = new Set<number>();

  let todayEffectiveTokens = 0;
  let todayCacheReadTokens = 0;
  let todayEstimatedUsd = 0;
  let totalEffectiveTokens = 0;
  let totalCacheReadTokens = 0;
  let totalEstimatedUsd = 0;
  let lastHourEffectiveTokens = 0;

  for (const e of entries) {
    const dt = new Date(e.timestamp);
    const ms = dt.getTime();
    if (!Number.isFinite(ms)) continue;

    const eff = computeEffectiveTokens(e);
    const cacheRead = Math.max(0, Math.round(Number(e.cacheReadTokens ?? 0) || 0));
    if (eff <= 0 && cacheRead <= 0) continue;

    const usd = estimateEntryUsd(e);
    const tool = normalizeToolId(e.source);
    const modelFamily = normalizeModelFamily(e.model, e.source);
    const logicalDate = getLogicalDateForTime(dt);

    detectedSet.add(tool);
    totalEffectiveTokens += eff;
    totalCacheReadTokens += cacheRead;
    totalEstimatedUsd += usd;

    if (logicalDate === todayLogicalDate) {
      todayEffectiveTokens += eff;
      todayCacheReadTokens += cacheRead;
      todayEstimatedUsd += usd;
      todayActiveMinuteBuckets.add(Math.floor(ms / 60_000));
    }

    if (ms >= oneHourAgoMs && ms <= nowMs + 60_000) {
      lastHourEffectiveTokens += eff;
    }

    const prevTool = toolMap.get(tool);
    if (prevTool) {
      prevTool.effectiveTokens += eff;
      prevTool.cacheReadTokens += cacheRead;
      prevTool.estimatedUsd += usd;
      prevTool.entriesCount += 1;
    } else {
      toolMap.set(tool, {
        tool,
        effectiveTokens: eff,
        cacheReadTokens: cacheRead,
        estimatedUsd: usd,
        entriesCount: 1,
      });
    }

    const prevModel = modelMap.get(modelFamily);
    if (prevModel) {
      prevModel.effectiveTokens += eff;
      prevModel.cacheReadTokens += cacheRead;
      prevModel.estimatedUsd += usd;
      prevModel.entriesCount += 1;
    } else {
      modelMap.set(modelFamily, {
        modelFamily,
        effectiveTokens: eff,
        cacheReadTokens: cacheRead,
        estimatedUsd: usd,
        entriesCount: 1,
      });
    }
  }

  const byTool = [...toolMap.values()]
    .map((item) => ({ ...item, estimatedUsd: roundUsd(item.estimatedUsd) }))
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);

  const byModel = [...modelMap.values()]
    .map((item) => ({ ...item, estimatedUsd: roundUsd(item.estimatedUsd) }))
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);

  return {
    updatedAt: now.toISOString(),
    windowDays,
    todayLogicalDate,
    todayEffectiveTokens,
    todayCacheReadTokens,
    todayEstimatedUsd: roundUsd(todayEstimatedUsd),
    totalEffectiveTokens,
    totalCacheReadTokens,
    totalEstimatedUsd: roundUsd(totalEstimatedUsd),
    burnRatePerMin: Math.round(lastHourEffectiveTokens / 60),
    todayActiveMinutes: todayActiveMinuteBuckets.size,
    byTool,
    byModel,
    detectedTools: [...detectedSet],
  };
}
