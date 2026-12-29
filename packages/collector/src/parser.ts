export type CollectorToolId =
  | 'claude-code'
  | 'codex'
  | 'antigravity'
  | 'workbuddy'
  | 'gemini-cli'
  | 'opencode'
  | 'cline';

export type RawUsageSource =
  | 'claude_code'
  | 'codex'
  | 'antigravity'
  | 'workbuddy'
  | 'gemini_cli'
  | 'opencode'
  | 'cline';

export const HOURLY_HARD_CAP = 20_000_000;

export interface RawUsageEntry {
  /** ISO 时间戳 */
  timestamp: string;
  /** 来源工具（仅本地解析，绝不上传服务端） */
  source: RawUsageSource;
  /** 可选规范去重键（仅本地解析与跨来源去重使用，绝不上传服务端） */
  entryId?: string;
  /** 可选模型名（仅本地用于看板模型族归类与费用估算，绝不上传服务端） */
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheCreationTokens?: number;
  /**
   * cache read 在本地会被严格排除，不计入有效养成 Token，仅用于看板与诊断统计。
   * 注意：当宿主日志缺失该字段时必须保持 undefined（不可填 0），避免把「字段缺失」误报为「0 命中」。
   */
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
  /** 明确上报了 cacheRead 字段的条目数（含显式为 0 的条目） */
  cacheReadReportedEntries?: number;
  /** 缺失 cacheRead 字段的条目数（不可当成 0 缓存命中） */
  cacheReadMissingEntries?: number;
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
  /** 今日非缓存输入 Token */
  todayInputTokens?: number;
  /** 今日输出 Token */
  todayOutputTokens?: number;
  /** 今日缓存写入 Token */
  todayCacheCreationTokens?: number;
  /** 今日缓存命中量（不计入地皮成长） */
  todayCacheReadTokens: number;
  /** 今日等效 API 价值（USD） */
  todayEstimatedUsd: number;
  /** 今日来自缓存命中相对常规输入估算节省的费用（USD） */
  todayCacheSavedUsd?: number;
  /** 今日请求数 */
  todayRequestsCount?: number;
  /** 今日平均单次请求有效 Token */
  todayAvgTokensPerRequest?: number;
  /** 窗口内累计有效 Token */
  totalEffectiveTokens: number;
  /** 窗口内非缓存输入 Token */
  totalInputTokens?: number;
  /** 窗口内输出 Token */
  totalOutputTokens?: number;
  /** 窗口内缓存写入 Token */
  totalCacheCreationTokens?: number;
  /** 窗口内累计缓存命中量（不计入地皮成长） */
  totalCacheReadTokens: number;
  /** 窗口内累计等效 API 价值（USD） */
  totalEstimatedUsd: number;
  /** 窗口内来自缓存估算节省的费用（USD） */
  totalCacheSavedUsd?: number;
  /** 窗口内总请求数 */
  requestsCount?: number;
  /** 窗口内平均单次请求有效 Token */
  avgTokensPerRequest?: number;
  /** 窗口内明确包含 cacheRead 字段的条目数（含显式 0） */
  cacheReadReportedEntries?: number;
  /** 窗口内缺失 cacheRead 字段的条目数（诊断标记，避免把缺字段误算成 0 命中） */
  cacheReadMissingEntries?: number;
  /** 今日明确包含 cacheRead 字段的条目数 */
  todayCacheReadReportedEntries?: number;
  /** 今日缺失 cacheRead 字段的条目数 */
  todayCacheReadMissingEntries?: number;
  /** 最近 1 小时燃烧速率（有效 Token / 分钟） */
  burnRatePerMin: number;
  /** 今日估算活跃分钟数 */
  todayActiveMinutes: number;
  /** 今日按自然小时 0..23 统计的有效 Token 分布（长度 24） */
  hourlyToday?: number[];
  /** 近 30 天同小时平均有效 Token（长度 24） */
  hourlyAvg30d?: number[];
  /** 近 30 天活跃时段每小时平均基线（用于水平基线参考） */
  hourlyBaselineAvg?: number;
  /** 今日最忙小时（0..23，无数据时为 null） */
  busiestHour?: number | null;
  /** 今日活跃小时数 */
  todayActiveHours?: number;
  /** 昨日同一逻辑时刻累计有效 Token（无昨日数据时为 null） */
  yesterdaySameTimeEffectiveTokens?: number | null;
  /** 同比昨日同一时间涨跌幅百分比（无昨日基数时为 null） */
  todayVsYesterdayPct?: number | null;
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
  kimi: { inputPerM: 0.6, outputPerM: 2.5, cacheWritePerM: 0.6, cacheReadPerM: 0.15 },
  glm: { inputPerM: 0.6, outputPerM: 2.2, cacheWritePerM: 0.6, cacheReadPerM: 0.11 },
  minimax: { inputPerM: 0.3, outputPerM: 1.2, cacheWritePerM: 0.3, cacheReadPerM: 0.06 },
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
    case 'workbuddy':
      return 'workbuddy';
    case 'gemini_cli':
      return 'gemini-cli';
    case 'opencode':
      return 'opencode';
    case 'cline':
      return 'cline';
  }
}

function sanitizeCustomModelName(raw: string): string {
  // 1. 剥离任意供应商路径前缀（取最后一个 / 之后的部分）
  const lastSlash = raw.lastIndexOf('/');
  let name = lastSlash >= 0 ? raw.slice(lastSlash + 1) : raw;
  // 2. 剥离 :free / @latest 等标签后缀
  name = name.replace(/[:@].*$/, '');
  // 3. 剥离末尾常见日期后缀（-20250514 / -2026-01-01 / _20260115）
  name = name.replace(/(?:[-_]\d{4}-\d{2}-\d{2}|[-_]\d{8})+$/, '');
  // 4. 仅保留安全字符并规整首尾分隔符，限制最长 24 字符
  name = name
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, 24)
    .replace(/[-._]+$/g, '');
  return name || 'other';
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
    if (raw.includes('kimi') || raw.includes('moonshot')) return 'kimi';
    if (raw.includes('glm') || raw.includes('chatglm') || raw.includes('zhipu')) return 'glm';
    if (raw.includes('minimax') || raw.includes('abab')) return 'minimax';
    if (raw.includes('claude')) return 'claude-sonnet';
    return sanitizeCustomModelName(raw);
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
 * 估算单条记录因缓存读取命中相对常规输入节省的 API 费用（USD）
 * 仅用于「AI 用量看板」展示，绝不影响地皮成长计算。
 */
export function estimateEntryCacheSavedUsd(entry: RawUsageEntry): number {
  const family = normalizeModelFamily(entry.model, entry.source);
  const rate = MODEL_PRICING_PER_MILLION[family] ?? MODEL_PRICING_PER_MILLION.other!;
  const cr = Math.max(0, Number(entry.cacheReadTokens ?? 0) || 0);
  const diffPerM = Math.max(0, rate.inputPerM - rate.cacheReadPerM);
  return (cr * diffPerM) / 1_000_000;
}

const zonedFormatterCache = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(timeZone?: string | null): timeZone is string {
  if (!timeZone || typeof timeZone !== 'string') return false;
  const trimmed = timeZone.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function getZonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = zonedFormatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    zonedFormatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function getZonedDateTimeParts(
  dt: Date,
  timeZone?: string,
): { year: number; month: number; day: number; hour: number; minute: number } {
  if (timeZone && isValidTimeZone(timeZone)) {
    const parts = getZonedFormatter(timeZone).formatToParts(dt);
    let year = 0;
    let month = 0;
    let day = 0;
    let hour = 0;
    let minute = 0;
    for (const p of parts) {
      if (p.type === 'year') year = Number(p.value);
      else if (p.type === 'month') month = Number(p.value);
      else if (p.type === 'day') day = Number(p.value);
      else if (p.type === 'hour') hour = Number(p.value) % 24;
      else if (p.type === 'minute') minute = Number(p.value);
    }
    return { year, month, day, hour, minute };
  }
  return {
    year: dt.getFullYear(),
    month: dt.getMonth() + 1,
    day: dt.getDate(),
    hour: dt.getHours(),
    minute: dt.getMinutes(),
  };
}

export function shiftCalendarDate(yyyyMmDd: string, deltaDays: number): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  const yyyy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * 按凌晨 04:00 切日规则计算某时间戳对应的逻辑日 YYYY-MM-DD（支持显式 IANA 时区，跨时区设备严格对齐账号时区）
 */
export function getLogicalDateForTime(dt: Date, timeZone?: string): string {
  const { year, month, day, hour } = getZonedDateTimeParts(dt, timeZone);
  const baseDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return hour < 4 ? shiftCalendarDate(baseDate, -1) : baseDate;
}

export function getHourForTime(dt: Date, timeZone?: string): number {
  return getZonedDateTimeParts(dt, timeZone).hour;
}

export interface CacheReadCoverageResult {
  status: 'known' | 'partial' | 'unknown' | 'empty';
  cacheReadTokens: number;
  reportedEntries: number;
  missingEntries: number;
  /** 仅在明确有上报条目（reportedEntries > 0）或旧档显式有缓存读取值时给出百分比；未知一律返回 null，绝不误报 0% */
  hitRatePct: number | null;
}

export function computeCacheReadCoverage(params: {
  cacheReadTokens: number;
  inputTotalTokens: number;
  outputTokens: number;
  reportedEntries?: number;
  missingEntries?: number;
}): CacheReadCoverageResult {
  const cacheReadTokens = Math.max(0, Math.round(params.cacheReadTokens || 0));
  const inputTotalTokens = Math.max(0, Math.round(params.inputTotalTokens || 0));
  const outputTokens = Math.max(0, Math.round(params.outputTokens || 0));
  const reportedEntries = Math.max(0, Math.round(params.reportedEntries ?? 0));
  const missingEntries = Math.max(0, Math.round(params.missingEntries ?? 0));
  const denom = cacheReadTokens + inputTotalTokens + outputTokens;

  if (reportedEntries === 0 && missingEntries > 0 && cacheReadTokens === 0) {
    return { status: 'unknown', cacheReadTokens: 0, reportedEntries: 0, missingEntries, hitRatePct: null };
  }
  if (denom <= 0 && reportedEntries === 0 && missingEntries === 0) {
    return { status: 'empty', cacheReadTokens: 0, reportedEntries: 0, missingEntries: 0, hitRatePct: null };
  }
  const hitRatePct = denom > 0 ? Math.round((cacheReadTokens / denom) * 100) : 0;
  if (missingEntries > 0) {
    return { status: 'partial', cacheReadTokens, reportedEntries, missingEntries, hitRatePct };
  }
  return { status: 'known', cacheReadTokens, reportedEntries, missingEntries: 0, hitRatePct };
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
 * 按本地或账号时区凌晨 04:00 切日规则，将一组本地记录聚合为可上传的最小匿名小时桶
 * 注意：输出中不包含模型名、项目路径、提示词内容或任何隐私字段。
 */
export function aggregateUsageEntries(
  entries: ReadonlyArray<RawUsageEntry>,
  options: { timeZone?: string } = {},
): DailyHourlySummary[] {
  const map = new Map<string, DailyHourlySummary>();
  const tz = options.timeZone;

  for (const e of entries) {
    const tokens = computeEffectiveTokens(e);
    if (tokens <= 0) continue;
    const dt = new Date(e.timestamp);
    if (Number.isNaN(dt.getTime())) continue;

    // 凌晨 00:00~03:59 归属前一个逻辑日
    const logicalDate = getLogicalDateForTime(dt, tz);
    const hour = getHourForTime(dt, tz);
    const key = `${logicalDate}#${hour}`;

    const cur = map.get(key);
    if (cur) cur.tokens = Math.min(HOURLY_HARD_CAP, cur.tokens + tokens);
    else map.set(key, { logicalDate, hour, tokens: Math.min(HOURLY_HARD_CAP, tokens) });
  }

  return [...map.values()].sort((a, b) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate),
  );
}

export interface SplitBucketsResult {
  todayLogicalDate: string;
  todayBuckets: DailyHourlySummary[];
  historyBuckets: DailyHourlySummary[];
  ignoredFutureCount: number;
}

/**
 * 统一规则引擎：严格按 04:00 切日逻辑日拆分「今日」与「前 N 天历史（默认 30 天）」。
 * 历史桶绝不能直接点亮第 1 颗正式新星，必须与今日桶严格分流。
 */
export function splitUsageBucketsByLogicalToday(
  buckets: ReadonlyArray<DailyHourlySummary>,
  options: { now?: Date; maxHistoryDays?: number; timeZone?: string } = {},
): SplitBucketsResult {
  const now = options.now ?? new Date();
  const maxHistoryDays = Math.max(1, Math.min(90, options.maxHistoryDays ?? 30));
  const todayLogicalDate = getLogicalDateForTime(now, options.timeZone);
  const oldestHistoryDate = shiftCalendarDate(todayLogicalDate, -maxHistoryDays);

  const todayBuckets: DailyHourlySummary[] = [];
  const historyBuckets: DailyHourlySummary[] = [];
  let ignoredFutureCount = 0;

  for (const raw of buckets) {
    if (!raw || typeof raw.logicalDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.logicalDate)) continue;
    if (!Number.isInteger(raw.hour) || raw.hour < 0 || raw.hour > 23) continue;
    const tokens = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(Number(raw.tokens) || 0)));
    if (tokens <= 0) continue;

    if (raw.logicalDate === todayLogicalDate) {
      todayBuckets.push({ logicalDate: raw.logicalDate, hour: raw.hour, tokens });
    } else if (raw.logicalDate < todayLogicalDate) {
      if (raw.logicalDate >= oldestHistoryDate) {
        historyBuckets.push({ logicalDate: raw.logicalDate, hour: raw.hour, tokens });
      }
    } else {
      ignoredFutureCount += 1;
    }
  }

  const sortFn = (a: DailyHourlySummary, b: DailyHourlySummary) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate);
  todayBuckets.sort(sortFn);
  historyBuckets.sort(sortFn);

  return {
    todayLogicalDate,
    todayBuckets,
    historyBuckets,
    ignoredFutureCount,
  };
}

function roundUsd(val: number): number {
  return Math.round(val * 10_000) / 10_000;
}

function getLogicalMinuteOfDay(dt: Date, timeZone?: string): number {
  const { hour, minute } = getZonedDateTimeParts(dt, timeZone);
  return ((hour - 4 + 24) % 24) * 60 + minute;
}

/**
 * 聚合看板指标摘要（按工具/模型分布、最近 1 小时燃烧速率、缓存命中节省、每小时分布、昨日同比与离线等效 API 价值）
 * 注意：缓存命中量与费用仅用于看板展示，绝不改变地皮成长口径。
 */
export function summarizeUsageInsights(
  entries: ReadonlyArray<RawUsageEntry>,
  options: {
    now?: Date;
    windowDays?: number;
    detectedTools?: ReadonlyArray<CollectorToolId>;
    timeZone?: string;
  } = {},
): UsageInsightsSummary {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const tz = options.timeZone;
  const oneHourAgoMs = nowMs - 60 * 60 * 1000;
  const todayLogicalDate = getLogicalDateForTime(now, tz);
  const yesterdayLogicalDate = shiftCalendarDate(todayLogicalDate, -1);
  const nowLogicalMinute = getLogicalMinuteOfDay(now, tz);
  const windowDays = Math.max(1, Math.min(90, options.windowDays ?? 30));

  const toolMap = new Map<CollectorToolId, ToolUsageBreakdown>();
  const modelMap = new Map<string, ModelUsageBreakdown>();
  const detectedSet = new Set<CollectorToolId>(options.detectedTools ?? []);
  const todayActiveMinuteBuckets = new Set<number>();
  const activeLogicalDates = new Set<string>();

  const hourlyToday = Array.from({ length: 24 }, () => 0);
  const hourlyWindowSum = Array.from({ length: 24 }, () => 0);
  const hourlyWindowActiveDays = Array.from({ length: 24 }, () => new Set<string>());

  let todayEffectiveTokens = 0;
  let todayInputTokens = 0;
  let todayOutputTokens = 0;
  let todayCacheCreationTokens = 0;
  let todayCacheReadTokens = 0;
  let todayCacheReadReportedEntries = 0;
  let todayCacheReadMissingEntries = 0;
  let todayEstimatedUsd = 0;
  let todayCacheSavedUsd = 0;
  let todayRequestsCount = 0;

  let totalEffectiveTokens = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheCreationTokens = 0;
  let totalCacheReadTokens = 0;
  let cacheReadReportedEntries = 0;
  let cacheReadMissingEntries = 0;
  let totalEstimatedUsd = 0;
  let totalCacheSavedUsd = 0;
  let requestsCount = 0;

  let lastHourEffectiveTokens = 0;
  let hasYesterdayData = false;
  let yesterdaySameTimeEffectiveTokens = 0;

  for (const e of entries) {
    const dt = new Date(e.timestamp);
    const ms = dt.getTime();
    if (!Number.isFinite(ms)) continue;

    const inp = Math.max(0, Math.round(Number(e.inputTokens ?? 0) || 0));
    const out = Math.max(0, Math.round(Number(e.outputTokens ?? 0) || 0));
    const cc = Math.max(0, Math.round(Number(e.cacheCreationTokens ?? 0) || 0));
    const eff = inp + out + cc;
    const hasCacheReadField = typeof e.cacheReadTokens === 'number' && Number.isFinite(e.cacheReadTokens);
    const cacheRead = hasCacheReadField ? Math.max(0, Math.round(e.cacheReadTokens!)) : 0;
    if (eff <= 0 && cacheRead <= 0) continue;

    const usd = estimateEntryUsd(e);
    const savedUsd = estimateEntryCacheSavedUsd(e);
    const tool = normalizeToolId(e.source);
    const modelFamily = normalizeModelFamily(e.model, e.source);
    const logicalDate = getLogicalDateForTime(dt, tz);
    const hour = getHourForTime(dt, tz);

    detectedSet.add(tool);
    activeLogicalDates.add(logicalDate);
    requestsCount += 1;
    totalEffectiveTokens += eff;
    totalInputTokens += inp;
    totalOutputTokens += out;
    totalCacheCreationTokens += cc;
    totalCacheReadTokens += cacheRead;
    if (hasCacheReadField) cacheReadReportedEntries += 1;
    else cacheReadMissingEntries += 1;
    totalEstimatedUsd += usd;
    totalCacheSavedUsd += savedUsd;

    if (eff > 0 && hour >= 0 && hour < 24) {
      hourlyWindowSum[hour] += eff;
      hourlyWindowActiveDays[hour]!.add(logicalDate);
    }

    if (logicalDate === todayLogicalDate) {
      todayRequestsCount += 1;
      todayEffectiveTokens += eff;
      todayInputTokens += inp;
      todayOutputTokens += out;
      todayCacheCreationTokens += cc;
      todayCacheReadTokens += cacheRead;
      if (hasCacheReadField) todayCacheReadReportedEntries += 1;
      else todayCacheReadMissingEntries += 1;
      todayEstimatedUsd += usd;
      todayCacheSavedUsd += savedUsd;
      todayActiveMinuteBuckets.add(Math.floor(ms / 60_000));
      if (eff > 0 && hour >= 0 && hour < 24) {
        hourlyToday[hour] += eff;
      }
    } else if (logicalDate === yesterdayLogicalDate) {
      hasYesterdayData = true;
      if (getLogicalMinuteOfDay(dt, tz) <= nowLogicalMinute) {
        yesterdaySameTimeEffectiveTokens += eff;
      }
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
      prevTool.cacheReadReportedEntries = (prevTool.cacheReadReportedEntries ?? 0) + (hasCacheReadField ? 1 : 0);
      prevTool.cacheReadMissingEntries = (prevTool.cacheReadMissingEntries ?? 0) + (hasCacheReadField ? 0 : 1);
    } else {
      toolMap.set(tool, {
        tool,
        effectiveTokens: eff,
        cacheReadTokens: cacheRead,
        estimatedUsd: usd,
        entriesCount: 1,
        cacheReadReportedEntries: hasCacheReadField ? 1 : 0,
        cacheReadMissingEntries: hasCacheReadField ? 0 : 1,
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

  const activeDayDenom = Math.max(1, activeLogicalDates.size);
  const hourlyAvg30d = hourlyWindowSum.map((sum) => Math.round(sum / activeDayDenom));

  // 水平平均基线：取窗口内所有有活跃记录的小时桶平均值（反映典型活跃小时的水平参考线）
  let totalActiveHourSlots = 0;
  for (let h = 0; h < 24; h++) {
    totalActiveHourSlots += hourlyWindowActiveDays[h]!.size;
  }
  const hourlyBaselineAvg =
    totalActiveHourSlots > 0 ? Math.round(totalEffectiveTokens / totalActiveHourSlots) : 0;

  let busiestHour: number | null = null;
  let busiestTokens = 0;
  let todayActiveHours = 0;
  for (let h = 0; h < 24; h++) {
    const v = hourlyToday[h]!;
    if (v > 0) {
      todayActiveHours += 1;
      if (v > busiestTokens) {
        busiestTokens = v;
        busiestHour = h;
      }
    }
  }

  const todayVsYesterdayPct =
    hasYesterdayData && yesterdaySameTimeEffectiveTokens > 0
      ? Math.round(
          ((todayEffectiveTokens - yesterdaySameTimeEffectiveTokens) / yesterdaySameTimeEffectiveTokens) * 100,
        )
      : null;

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
    todayInputTokens,
    todayOutputTokens,
    todayCacheCreationTokens,
    todayCacheReadTokens,
    todayEstimatedUsd: roundUsd(todayEstimatedUsd),
    todayCacheSavedUsd: roundUsd(todayCacheSavedUsd),
    todayRequestsCount,
    todayAvgTokensPerRequest:
      todayRequestsCount > 0 ? Math.round(todayEffectiveTokens / todayRequestsCount) : 0,
    totalEffectiveTokens,
    totalInputTokens,
    totalOutputTokens,
    totalCacheCreationTokens,
    totalCacheReadTokens,
    totalEstimatedUsd: roundUsd(totalEstimatedUsd),
    totalCacheSavedUsd: roundUsd(totalCacheSavedUsd),
    requestsCount,
    avgTokensPerRequest: requestsCount > 0 ? Math.round(totalEffectiveTokens / requestsCount) : 0,
    cacheReadReportedEntries,
    cacheReadMissingEntries,
    todayCacheReadReportedEntries,
    todayCacheReadMissingEntries,
    burnRatePerMin: Math.round(lastHourEffectiveTokens / 60),
    todayActiveMinutes: todayActiveMinuteBuckets.size,
    hourlyToday,
    hourlyAvg30d,
    hourlyBaselineAvg,
    busiestHour,
    todayActiveHours,
    yesterdaySameTimeEffectiveTokens: hasYesterdayData ? yesterdaySameTimeEffectiveTokens : null,
    todayVsYesterdayPct,
    byTool,
    byModel,
    detectedTools: [...detectedSet],
  };
}
