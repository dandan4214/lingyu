import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  HOURLY_HARD_CAP,
  getLogicalDateForTime,
  splitUsageBucketsByLogicalToday,
  type CollectorToolId,
  type DailyHourlySummary,
  type UsageInsightsSummary,
} from '../parser.ts';
import { scanLocalUsage, type ScanOptions, type ScanResult } from '../scanner.ts';

export const DEFAULT_MERGE_WINDOW_MS = 30 * 60 * 1000; // 30 分钟合并窗口
export const DEFAULT_SIGNAL_DEBOUNCE_MS = 1500;
export const MAX_RETRY_BACKOFF_MS = 15 * 60 * 1000;

export interface HarnessBindingConfig {
  version: 1;
  endpoint: string;
  deviceId: string;
  syncToken: string;
  boundAt: string;
  accountHint?: string | null;
}

export interface HarnessSignalRecord {
  harness: CollectorToolId;
  event: string;
  receivedAt: string;
}

export interface HarnessCursorState {
  version: 1;
  /** 最近一次首次历史分流同步是否已完成（仅历史桶标记，不点亮正式新星） */
  initialHistorySynced: boolean;
  /** 已成功写入服务端的今日/正式小时桶水位（key: YYYY-MM-DD#H -> tokens） */
  committedTodayBuckets: Record<string, number>;
  /** 尚未成功提交的今日/正式小时桶队列（写入成功前绝不丢失） */
  pendingTodayBuckets: Record<string, number>;
  /** 已成功提交的历史小时桶水位（仅用于 0 号回忆星预备池，绝不点亮第 1 颗正式新星） */
  committedHistoryBuckets: Record<string, number>;
  /** 尚未成功提交的历史小时桶队列 */
  pendingHistoryBuckets: Record<string, number>;
  /** 待上传的已脱敏统计摘要（与 pending 桶绑定，写入成功后再清空） */
  pendingInsights: UsageInsightsSummary | null;
  /** 已消费的 signals.ndjson 字节偏移量 */
  signalOffsetBytes: number;
  /** 30 分钟合并窗口起点（毫秒时间戳） */
  mergeWindowStartedAtMs: number | null;
  lastSignalAt: string | null;
  lastScannedAt: string | null;
  lastUploadedAt: string | null;
  retryCount: number;
  nextRetryAtMs: number | null;
  lastError: string | null;
  lastDetectedTools: CollectorToolId[];
  lastTodayLogicalDate: string | null;
  lastTodayEffectiveTokens: number;
}

export interface SyncCycleOptions {
  now?: Date;
  days?: number;
  /** 强制立刻冲刷合并窗口（首次绑定、手动 sync、或集成验收时使用） */
  forceFlush?: boolean;
  /** 自定义 30 分钟合并窗口时长（默认 1,800,000 ms） */
  mergeWindowMs?: number;
  /** 首次同步是否附带近 30 天历史桶（受云端 bridgePastBuckets 隔离，绝不点亮第 1 颗正式新星） */
  includeInitialHistory?: boolean;
  /** 传给底层 scanLocalUsage 的隔离目录参数 */
  scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
  /** 可选自定义 fetch（便于单测断网与重试） */
  fetchImpl?: typeof fetch;
}

export interface SyncCycleResult {
  status: 'unbound' | 'noop' | 'coalesced' | 'backoff' | 'uploaded' | 'retry_scheduled';
  todayLogicalDate: string;
  signalsConsumed: number;
  todayBucketsUploaded: number;
  historyBucketsUploaded: number;
  pendingTodayCount: number;
  pendingHistoryCount: number;
  totalEffectiveToday: number;
  detectedTools: CollectorToolId[];
  retryCount: number;
  nextRetryAt: string | null;
  error: string | null;
}

const VALID_TOOL_IDS = new Set<CollectorToolId>([
  'claude-code',
  'codex',
  'antigravity',
  'workbuddy',
  'gemini-cli',
  'opencode',
  'cline',
]);

export function resolveHarnessHomeDir(customHome?: string): string {
  const chosen = customHome ?? process.env.LINGYU_HARNESS_HOME;
  if (chosen && chosen.trim()) {
    return path.resolve(chosen.trim());
  }
  return path.join(os.homedir(), '.lingyu-harness');
}

export function redactToken(raw: string | null | undefined): string {
  return raw ? '***' : '(none)';
}

/**
 * 清理字符串中可能泄露凭证或本机路径的信息（绝不让凭证或完整路径进入日志/状态摘要）
 */
export function sanitizeErrorMessage(err: unknown, secrets: string[] = []): string {
  let msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  for (const s of secrets) {
    if (s && s.length >= 6) {
      msg = msg.split(s).join('***');
    }
  }
  // 脱敏可能误入报错的 Bearer/JWT/路径
  msg = msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
  msg = msg.replace(/ly_tok_[a-f0-9]+/gi, 'ly_tok_***');
  msg = msg.replace(/(\/Users\/|\/home\/|[A-Za-z]:\\)[^\s"']+/g, '<local-path>');
  return msg.slice(0, 240);
}

function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode });
  fs.renameSync(tmp, filePath);
}

function createEmptyCursorState(): HarnessCursorState {
  return {
    version: 1,
    initialHistorySynced: false,
    committedTodayBuckets: {},
    pendingTodayBuckets: {},
    committedHistoryBuckets: {},
    pendingHistoryBuckets: {},
    pendingInsights: null,
    signalOffsetBytes: 0,
    mergeWindowStartedAtMs: null,
    lastSignalAt: null,
    lastScannedAt: null,
    lastUploadedAt: null,
    retryCount: 0,
    nextRetryAtMs: null,
    lastError: null,
    lastDetectedTools: [],
    lastTodayLogicalDate: null,
    lastTodayEffectiveTokens: 0,
  };
}

export function loadBindingConfig(harnessHome?: string): HarnessBindingConfig | null {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'binding.json');
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<HarnessBindingConfig>;
    if (!parsed.endpoint || !parsed.syncToken || !parsed.deviceId) return null;
    return {
      version: 1,
      endpoint: parsed.endpoint.replace(/\/+$/, ''),
      deviceId: parsed.deviceId,
      syncToken: parsed.syncToken,
      boundAt: parsed.boundAt ?? new Date().toISOString(),
      accountHint: parsed.accountHint ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * 一次性授权/配对：将 scoped syncToken 与本机设备标识写入隔离目录（0600 权限，凭证绝不打印进日志）
 */
export function bindHarnessCollector(input: {
  endpoint: string;
  syncToken: string;
  deviceId?: string;
  accountHint?: string | null;
  harnessHome?: string;
  now?: Date;
}): HarnessBindingConfig {
  const endpoint = input.endpoint.trim().replace(/\/+$/, '');
  const syncToken = input.syncToken.trim();
  const url = URL.parse(endpoint);
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('同步地址需要 HTTPS 站点或本机 HTTP 站点');
  }
  if (!syncToken || syncToken.length < 8 || /\s/.test(syncToken)) {
    throw new Error('无效的同步凭证');
  }

  const existing = loadBindingConfig(input.harnessHome);
  if (existing && (existing.endpoint !== endpoint || existing.syncToken !== syncToken ||
      (input.deviceId && input.deviceId !== existing.deviceId))) {
    throw new Error('此采集目录已绑定，请为另一份凭证使用独立的采集目录');
  }
  if (existing) return existing;
  const rawDeviceId = (input.deviceId?.trim() || `harness-${crypto.randomBytes(6).toString('hex')}`)
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 48);
  const deviceId = rawDeviceId.length >= 4 ? rawDeviceId : `harness-${crypto.randomBytes(6).toString('hex')}`;

  const config: HarnessBindingConfig = {
    version: 1,
    endpoint,
    deviceId,
    syncToken,
    boundAt: (input.now ?? new Date()).toISOString(),
    accountHint: input.accountHint ?? null,
  };

  const filePath = path.join(resolveHarnessHomeDir(input.harnessHome), 'binding.json');
  writeJsonAtomic(filePath, config, 0o600);
  return config;
}

export function loadCursorState(harnessHome?: string): HarnessCursorState {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'state.json');
  if (!fs.existsSync(filePath)) return createEmptyCursorState();
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<HarnessCursorState>;
    return {
      ...createEmptyCursorState(),
      ...parsed,
      committedTodayBuckets: parsed.committedTodayBuckets && typeof parsed.committedTodayBuckets === 'object' ? parsed.committedTodayBuckets : {},
      pendingTodayBuckets: parsed.pendingTodayBuckets && typeof parsed.pendingTodayBuckets === 'object' ? parsed.pendingTodayBuckets : {},
      committedHistoryBuckets: parsed.committedHistoryBuckets && typeof parsed.committedHistoryBuckets === 'object' ? parsed.committedHistoryBuckets : {},
      pendingHistoryBuckets: parsed.pendingHistoryBuckets && typeof parsed.pendingHistoryBuckets === 'object' ? parsed.pendingHistoryBuckets : {},
      lastDetectedTools: Array.isArray(parsed.lastDetectedTools) ? parsed.lastDetectedTools : [],
    };
  } catch {
    return createEmptyCursorState();
  }
}

export function saveCursorState(state: HarnessCursorState, harnessHome?: string): void {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'state.json');
  writeJsonAtomic(filePath, state, 0o600);
}

/**
 * 轻量非阻塞 Hook 信号写入：
 * - 只记录 { harness, event, receivedAt }；
 * - 严格丢弃任何原始提示词、代码、路径或模型输出；
 * - 不做任何网络请求，毫秒级返回，保护宿主关键路径。
 */
export function recordHookSignal(input: {
  harness: string;
  event?: string;
  harnessHome?: string;
  now?: Date;
}): HarnessSignalRecord {
  const normalizedHarness = VALID_TOOL_IDS.has(input.harness as CollectorToolId)
    ? (input.harness as CollectorToolId)
    : 'claude-code';
  const cleanEvent = (input.event || 'Stop').replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, 48) || 'Stop';
  const record: HarnessSignalRecord = {
    harness: normalizedHarness,
    event: cleanEvent,
    receivedAt: (input.now ?? new Date()).toISOString(),
  };

  const home = resolveHarnessHomeDir(input.harnessHome);
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const signalFile = path.join(home, 'signals.ndjson');
  fs.appendFileSync(signalFile, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
  return record;
}

/**
 * 解析 Codex App Server JSON-RPC 通知行（仅提取是否为回合完成/用量通知信号，绝不保留对话正文）
 */
export function parseCodexAppServerSignalLine(rawLine: string): { harness: 'codex'; event: string } | null {
  const trimmed = rawLine.trim();
  if (!trimmed || !trimmed.startsWith('{')) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return null;
  }
  const method = typeof obj.method === 'string' ? obj.method : typeof obj.type === 'string' ? obj.type : '';
  if (
    method === 'turn/completed' ||
    method === 'thread/tokenUsage/updated' ||
    method === 'codex/event/token_count' ||
    method === 'token_count' ||
    method === 'task_complete'
  ) {
    return { harness: 'codex', event: method };
  }
  return null;
}

function consumeSignalQueue(harnessHome: string, prevOffset: number): {
  signals: HarnessSignalRecord[];
  nextOffset: number;
} {
  const signalFile = path.join(harnessHome, 'signals.ndjson');
  if (!fs.existsSync(signalFile)) return { signals: [], nextOffset: 0 };
  let stat: fs.Stats;
  try {
    stat = fs.statSync(signalFile);
  } catch {
    return { signals: [], nextOffset: prevOffset };
  }
  const startOffset = stat.size < prevOffset ? 0 : prevOffset;
  if (stat.size <= startOffset) {
    return { signals: [], nextOffset: stat.size };
  }

  const len = stat.size - startOffset;
  const buf = Buffer.alloc(len);
  const fd = fs.openSync(signalFile, 'r');
  try {
    fs.readSync(fd, buf, 0, len, startOffset);
  } finally {
    fs.closeSync(fd);
  }

  const text = buf.toString('utf8');
  const signals: HarnessSignalRecord[] = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      const parsed = JSON.parse(t) as Partial<HarnessSignalRecord>;
      if (parsed.harness && VALID_TOOL_IDS.has(parsed.harness)) {
        signals.push({
          harness: parsed.harness,
          event: typeof parsed.event === 'string' ? parsed.event : 'Stop',
          receivedAt: typeof parsed.receivedAt === 'string' ? parsed.receivedAt : new Date().toISOString(),
        });
      }
    } catch {
      // ignore malformed line
    }
  }

  // 防止信号文件无限增长：超过 256KB 且已全部消费时安全截断
  if (stat.size > 256 * 1024) {
    try {
      fs.truncateSync(signalFile, 0);
      return { signals, nextOffset: 0 };
    } catch {
      // fallback to keeping offset
    }
  }
  return { signals, nextOffset: stat.size };
}

function bucketKey(b: Pick<DailyHourlySummary, 'logicalDate' | 'hour'>): string {
  return `${b.logicalDate}#${b.hour}`;
}

function parseBucketKey(key: string, tokens: number): DailyHourlySummary | null {
  const [logicalDate, hourStr] = key.split('#');
  const hour = Number(hourStr);
  if (!logicalDate || !/^\d{4}-\d{2}-\d{2}$/.test(logicalDate)) return null;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const safe = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(tokens)));
  if (safe <= 0) return null;
  return { logicalDate, hour, tokens: safe };
}

/**
 * 严格脱敏上传载荷：仅保留归一化数字与统计字段，绝不含代码、提示词、日志、路径或凭证
 */
export function sanitizeInsightsPayload(insights: UsageInsightsSummary): UsageInsightsSummary {
  return {
    updatedAt: insights.updatedAt,
    windowDays: insights.windowDays,
    todayLogicalDate: insights.todayLogicalDate,
    todayEffectiveTokens: Math.max(0, Math.round(insights.todayEffectiveTokens)),
    todayInputTokens: insights.todayInputTokens,
    todayOutputTokens: insights.todayOutputTokens,
    todayCacheCreationTokens: insights.todayCacheCreationTokens,
    todayCacheReadTokens: Math.max(0, Math.round(insights.todayCacheReadTokens)),
    todayEstimatedUsd: insights.todayEstimatedUsd,
    todayCacheSavedUsd: insights.todayCacheSavedUsd,
    todayRequestsCount: insights.todayRequestsCount,
    todayAvgTokensPerRequest: insights.todayAvgTokensPerRequest,
    totalEffectiveTokens: Math.max(0, Math.round(insights.totalEffectiveTokens)),
    totalInputTokens: insights.totalInputTokens,
    totalOutputTokens: insights.totalOutputTokens,
    totalCacheCreationTokens: insights.totalCacheCreationTokens,
    totalCacheReadTokens: Math.max(0, Math.round(insights.totalCacheReadTokens)),
    totalEstimatedUsd: insights.totalEstimatedUsd,
    totalCacheSavedUsd: insights.totalCacheSavedUsd,
    requestsCount: insights.requestsCount,
    avgTokensPerRequest: insights.avgTokensPerRequest,
    cacheReadReportedEntries: insights.cacheReadReportedEntries,
    cacheReadMissingEntries: insights.cacheReadMissingEntries,
    todayCacheReadReportedEntries: insights.todayCacheReadReportedEntries,
    todayCacheReadMissingEntries: insights.todayCacheReadMissingEntries,
    burnRatePerMin: insights.burnRatePerMin,
    todayActiveMinutes: insights.todayActiveMinutes,
    hourlyToday: insights.hourlyToday,
    hourlyAvg30d: insights.hourlyAvg30d,
    hourlyBaselineAvg: insights.hourlyBaselineAvg,
    busiestHour: insights.busiestHour,
    todayActiveHours: insights.todayActiveHours,
    yesterdaySameTimeEffectiveTokens: insights.yesterdaySameTimeEffectiveTokens,
    todayVsYesterdayPct: insights.todayVsYesterdayPct,
    byTool: insights.byTool.map((t) => ({
      tool: t.tool,
      effectiveTokens: Math.max(0, Math.round(t.effectiveTokens)),
      cacheReadTokens: Math.max(0, Math.round(t.cacheReadTokens)),
      estimatedUsd: t.estimatedUsd,
      entriesCount: t.entriesCount,
      cacheReadReportedEntries: t.cacheReadReportedEntries,
      cacheReadMissingEntries: t.cacheReadMissingEntries,
    })),
    byModel: insights.byModel.map((m) => ({
      modelFamily: m.modelFamily.slice(0, 32),
      effectiveTokens: Math.max(0, Math.round(m.effectiveTokens)),
      cacheReadTokens: Math.max(0, Math.round(m.cacheReadTokens)),
      estimatedUsd: m.estimatedUsd,
      entriesCount: m.entriesCount,
    })),
    detectedTools: [...new Set(insights.detectedTools)],
  };
}

/**
 * 统一本地采集与可靠同步引擎：
 * 1. 复用统一规则引擎 scanLocalUsage + splitUsageBucketsByLogicalToday；
 * 2. 首次同步将前 30 天历史桶与今日桶严格分流（历史桶仅作回忆星预备池，绝不点亮第 1 颗正式新星）；
 * 3. 支持 30 分钟合并窗口（forceFlush 可立即冲刷）；
 * 4. 写入成功前绝不推进 committed 游标；断网/5xx 保留 pending 队列并按指数退避重试；
 * 5. 重放、重复钩子信号、连击事件在本地与服务端均严格幂等不双计。
 */
export class HarnessSyncEngine {
  readonly harnessHome: string;

  constructor(harnessHome?: string) {
    this.harnessHome = resolveHarnessHomeDir(harnessHome);
  }

  getBinding(): HarnessBindingConfig | null {
    return loadBindingConfig(this.harnessHome);
  }

  getState(): HarnessCursorState {
    return loadCursorState(this.harnessHome);
  }

  /**
   * 仅本地扫描与规则归一化（不上传，供只读 MCP 与诊断使用）
   */
  scanOnly(options: { days?: number; now?: Date; scanOptions?: Omit<ScanOptions, 'days' | 'now'> } = {}): {
    scan: ScanResult;
    split: ReturnType<typeof splitUsageBucketsByLogicalToday>;
  } {
    const now = options.now ?? new Date();
    const days = Math.max(1, Math.min(90, options.days ?? 30));
    const scan = scanLocalUsage({
      ...(options.scanOptions ?? {}),
      days,
      now,
    });
    const split = splitUsageBucketsByLogicalToday(scan.buckets, { now, maxHistoryDays: days });
    return { scan, split };
  }

  async runSyncCycle(options: SyncCycleOptions = {}): Promise<SyncCycleResult> {
    const now = options.now ?? new Date();
    const nowMs = now.getTime();
    const todayLogicalDate = getLogicalDateForTime(now);
    const binding = this.getBinding();
    const state = this.getState();

    // 消费已到达的轻量钩子信号（连击信号一次性折叠）
    const consumed = consumeSignalQueue(this.harnessHome, state.signalOffsetBytes);
    state.signalOffsetBytes = consumed.nextOffset;
    if (consumed.signals.length > 0) {
      state.lastSignalAt = consumed.signals[consumed.signals.length - 1]!.receivedAt;
    }

    if (!binding) {
      saveCursorState(state, this.harnessHome);
      return {
        status: 'unbound',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: 0,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: state.nextRetryAtMs ? new Date(state.nextRetryAtMs).toISOString() : null,
        error: '尚未完成一次性绑定',
      };
    }

    // 扫描 30 天日志并按 04:00 切日严格分离「今日」与「前 30 天历史」
    const days = Math.max(1, Math.min(90, options.days ?? 30));
    const { scan, split } = this.scanOnly({ days, now, scanOptions: options.scanOptions });
    state.lastScannedAt = now.toISOString();
    state.lastDetectedTools = scan.insights.detectedTools;
    state.lastTodayLogicalDate = split.todayLogicalDate;
    state.lastTodayEffectiveTokens = split.todayBuckets.reduce((sum, b) => sum + b.tokens, 0);

    // 1. 将新增或增长的今日桶并入待发队列（单调取最大值，避免旧值回退）
    let discoveredDelta = false;
    const bindingDate = getLogicalDateForTime(new Date(binding.boundAt));
    const lateBuckets = split.historyBuckets.filter((b) => b.logicalDate >= bindingDate);
    for (const b of [...lateBuckets, ...split.todayBuckets]) {
      const k = bucketKey(b);
      const committed = state.committedTodayBuckets[k] ?? 0;
      const pending = state.pendingTodayBuckets[k] ?? 0;
      if (b.tokens > committed && b.tokens > pending) {
        state.pendingTodayBuckets[k] = b.tokens;
        discoveredDelta = true;
      }
    }

    // 2. 首次同步时将前 30 天历史桶放进独立 pendingHistoryBuckets（绝不与今日桶混为一谈，绝不点亮第 1 颗正式新星）
    const shouldIncludeHistory = options.includeInitialHistory !== false && !state.initialHistorySynced;
    if (shouldIncludeHistory) {
      for (const b of split.historyBuckets) {
        if (b.logicalDate >= bindingDate) continue;
        const k = bucketKey(b);
        const committed = state.committedHistoryBuckets[k] ?? 0;
        const pending = state.pendingHistoryBuckets[k] ?? 0;
        if (b.tokens > committed && b.tokens > pending) {
          state.pendingHistoryBuckets[k] = b.tokens;
          discoveredDelta = true;
        }
      }
    }

    // 清理跨日遗留（早于今天的 pendingTodayBuckets 自动归入历史队列，防止跨 04:00 切日后旧日未发数据污染或丢失）
    for (const [k, tokens] of Object.entries(state.pendingTodayBuckets)) {
      const d = k.slice(0, 10);
      if (d < split.todayLogicalDate) {
        if ((state.committedTodayBuckets[k] ?? 0) < tokens) {
          // 保留在待发今日队列直到服务端确认，服务端会按 planetStartDate / archivedDates 准确落档当日 04:00 定格数据
          continue;
        }
        delete state.pendingTodayBuckets[k];
      }
    }

    const sanitizedInsights = sanitizeInsightsPayload(scan.insights);
    if (discoveredDelta || Object.keys(state.pendingTodayBuckets).length > 0 || Object.keys(state.pendingHistoryBuckets).length > 0) {
      state.pendingInsights = sanitizedInsights;
      if (state.mergeWindowStartedAtMs === null) {
        state.mergeWindowStartedAtMs = nowMs;
      }
    }

    const pendingTodayKeys = Object.keys(state.pendingTodayBuckets);
    const pendingHistoryKeys = Object.keys(state.pendingHistoryBuckets);
    const hasPending = pendingTodayKeys.length > 0 || pendingHistoryKeys.length > 0;

    if (!hasPending) {
      state.mergeWindowStartedAtMs = null;
      saveCursorState(state, this.harnessHome);
      return {
        status: 'noop',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: 0,
        pendingHistoryCount: 0,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: null,
        error: null,
      };
    }

    // 断网重试退避门控（forceFlush 可立即重试）
    if (!options.forceFlush && state.nextRetryAtMs !== null && nowMs < state.nextRetryAtMs) {
      saveCursorState(state, this.harnessHome);
      return {
        status: 'backoff',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: pendingTodayKeys.length,
        pendingHistoryCount: pendingHistoryKeys.length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
        error: state.lastError,
      };
    }

    // 30 分钟合并窗口门控（首次绑定未上传过时或 forceFlush 时立即发送；常规增量按 30 分钟窗口合并）
    const mergeWindowMs = Math.max(0, options.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS);
    const isFirstEverUpload = !state.lastUploadedAt;
    const windowElapsed =
      state.mergeWindowStartedAtMs !== null && nowMs - state.mergeWindowStartedAtMs >= mergeWindowMs;

    if (!options.forceFlush && !isFirstEverUpload && mergeWindowMs > 0 && !windowElapsed) {
      saveCursorState(state, this.harnessHome);
      return {
        status: 'coalesced',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: pendingTodayKeys.length,
        pendingHistoryCount: pendingHistoryKeys.length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: null,
        error: null,
      };
    }

    // 构造上传批次：
    // - pendingTodayBuckets 为正式成长桶
    // - pendingHistoryBuckets 仅在云端首次同步作为回忆星预备池（服务端强制 planetStartDate=today 不会点亮正式新星）；
    //   若目标为本地单机模式，历史桶不写入 /api/usage/hourly，保持与今日桶严格分离！
    const todayToSend: DailyHourlySummary[] = [];
    for (const [k, tokens] of Object.entries(state.pendingTodayBuckets)) {
      const parsed = parseBucketKey(k, tokens);
      if (parsed) todayToSend.push(parsed);
    }
    const historyToSend: DailyHourlySummary[] = [];
    for (const [k, tokens] of Object.entries(state.pendingHistoryBuckets)) {
      const parsed = parseBucketKey(k, tokens);
      if (parsed) historyToSend.push(parsed);
    }

    // 写入前先持久化 pending 队列，保证崩溃/断网时游标与待发数据绝不丢失
    saveCursorState(state, this.harnessHome);

    const fetchFn = options.fetchImpl ?? globalThis.fetch;
    const url = `${binding.endpoint}/api/usage/hourly`;

    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lingyu-token': binding.syncToken,
        },
        body: JSON.stringify({
          // 严格分流：buckets 仅含今日/正式新星桶；前 30 天历史桶走独立 historyBuckets，绝不点亮第 1 颗正式新星
          buckets: todayToSend,
          ...(historyToSend.length > 0 ? { historyBuckets: historyToSend } : {}),
          mode: 'set',
          deviceId: binding.deviceId,
          usageInsights: state.pendingInsights ?? sanitizedInsights,
        }),
        signal: AbortSignal.timeout(15_000),
        redirect: 'error',
      });

      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`HTTP ${res.status}`);
      }

      await res.body?.cancel();

      // 仅在 HTTP 2xx 成功后推进 committed 游标并清空 pending 队列
      for (const b of todayToSend) {
        const k = bucketKey(b);
        state.committedTodayBuckets[k] = Math.max(state.committedTodayBuckets[k] ?? 0, b.tokens);
        if ((state.pendingTodayBuckets[k] ?? 0) <= b.tokens) {
          delete state.pendingTodayBuckets[k];
        }
      }
      for (const b of historyToSend) {
        const k = bucketKey(b);
        state.committedHistoryBuckets[k] = Math.max(state.committedHistoryBuckets[k] ?? 0, b.tokens);
        if ((state.pendingHistoryBuckets[k] ?? 0) <= b.tokens) {
          delete state.pendingHistoryBuckets[k];
        }
      }
      if (historyToSend.length > 0 || split.historyBuckets.length === 0) {
        state.initialHistorySynced = true;
      }
      state.pendingInsights = null;
      state.mergeWindowStartedAtMs = null;
      state.lastUploadedAt = now.toISOString();
      state.retryCount = 0;
      state.nextRetryAtMs = null;
      state.lastError = null;
      saveCursorState(state, this.harnessHome);

      return {
        status: 'uploaded',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: todayToSend.length,
        historyBucketsUploaded: historyToSend.length,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: 0,
        nextRetryAt: null,
        error: null,
      };
    } catch (err) {
      // 写入失败：绝不推进 committed 游标，保留 pending 队列并安排退避重试
      state.retryCount += 1;
      const backoffMs = Math.min(MAX_RETRY_BACKOFF_MS, 5_000 * Math.pow(2, Math.min(state.retryCount - 1, 8)));
      state.nextRetryAtMs = nowMs + backoffMs;
      state.lastError = sanitizeErrorMessage(err, [binding.syncToken]);
      saveCursorState(state, this.harnessHome);

      return {
        status: 'retry_scheduled',
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
        error: state.lastError,
      };
    }
  }
}

/**
 * 启动统一本地采集常驻循环（仅前台/显式运行，绝不自行注册系统 launchd/cron 任务）
 */
export function startHarnessDaemon(options: {
  harnessHome?: string;
  pollIntervalMs?: number;
  mergeWindowMs?: number;
  scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
  onCycle?: (res: SyncCycleResult) => void;
}): { stop: () => void; triggerNow: (forceFlush?: boolean) => Promise<SyncCycleResult> } {
  const engine = new HarnessSyncEngine(options.harnessHome);
  const pollIntervalMs = Math.max(1000, options.pollIntervalMs ?? 15_000);
  const mergeWindowMs = options.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS;
  let stopped = false;
  let running = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let watcher: fs.FSWatcher | null = null;

  const run = async (forceFlush = false): Promise<SyncCycleResult> => {
    if (running) {
      const s = engine.getState();
      return {
        status: 'noop',
        todayLogicalDate: getLogicalDateForTime(new Date()),
        signalsConsumed: 0,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        pendingTodayCount: Object.keys(s.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(s.pendingHistoryBuckets).length,
        totalEffectiveToday: s.lastTodayEffectiveTokens,
        detectedTools: s.lastDetectedTools,
        retryCount: s.retryCount,
        nextRetryAt: s.nextRetryAtMs ? new Date(s.nextRetryAtMs).toISOString() : null,
        error: s.lastError,
      };
    }
    running = true;
    try {
      const res = await engine.runSyncCycle({
        forceFlush,
        mergeWindowMs,
        scanOptions: options.scanOptions,
      });
      options.onCycle?.(res);
      return res;
    } finally {
      running = false;
    }
  };

  // 监听隔离目录内 signals.ndjson 变化，防抖折叠连击钩子信号
  fs.mkdirSync(engine.harnessHome, { recursive: true, mode: 0o700 });
  try {
    watcher = fs.watch(engine.harnessHome, (_eventType, filename) => {
      if (stopped) return;
      if (filename && filename !== 'signals.ndjson') return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (!stopped) void run(false);
      }, DEFAULT_SIGNAL_DEBOUNCE_MS);
    });
  } catch {
    // 某些环境不支持 fs.watch 时自动退化为定时轮询
  }

  const timer = setInterval(() => {
    if (!stopped) void run(false);
  }, pollIntervalMs);

  void run(false);

  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
      if (debounceTimer) clearTimeout(debounceTimer);
      watcher?.close();
    },
    triggerNow: (forceFlush = true) => run(forceFlush),
  };
}
