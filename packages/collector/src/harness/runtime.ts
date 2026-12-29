import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  HOURLY_HARD_CAP,
  getLogicalDateForTime,
  isValidTimeZone,
  splitUsageBucketsByLogicalToday,
  type CollectorToolId,
  type DailyHourlySummary,
  type UsageInsightsSummary,
} from '../parser.ts';
import { computeStableMachineDeviceId, scanLocalUsage, type ScanOptions, type ScanResult } from '../scanner.ts';

export const DEFAULT_MERGE_WINDOW_MS = 30 * 60 * 1000; // 30 分钟合并窗口
export const DEFAULT_SIGNAL_DEBOUNCE_MS = 1500;
export const MAX_RETRY_BACKOFF_MS = 15 * 60 * 1000;
export const ACCESS_REFRESH_LEAD_MS = 60 * 1000; // 到期前 60s 主动续期

export interface HarnessBindingConfig {
  version: 1 | 2;
  authMode: 'device' | 'legacy_token';
  endpoint: string;
  deviceId: string;
  deviceLabel?: string | null;
  /** 兼容旧字段：在 device 模式下同步等于 accessToken */
  syncToken: string;
  accessToken?: string;
  accessExpiresAt?: string | null;
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
  /** 服务端签发的可信绑定起始逻辑日（YYYY-MM-DD） */
  bindingLogicalDate?: string | null;
  /** 账号 IANA 时区（跨时区设备统一按账号 04:00 切日） */
  accountZone?: string | null;
  scope?: 'usage:write' | 'legacy';
  boundAt: string;
  accountHint?: string | null;
}

export interface HarnessSignalRecord {
  harness: CollectorToolId;
  event: string;
  receivedAt: string;
}

export type HarnessAuthStatus = 'ok' | 'revoked' | 'reauth_required';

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
  /** 最近一次已成功提交的诊断摘要指纹（用于仅 cache 或诊断变化时触发更新） */
  committedInsightsFingerprint: string | null;
  /** 是否存在尚未提交的诊断/缓存增量 */
  pendingInsightsDirty: boolean;
  /** 凭证健康状态：严格区分正常、已撤销、需重新授权（绝不把 401/撤销当网络错误死循环重试） */
  authStatus: HarnessAuthStatus;
  authErrorCode: string | null;
  revokedAt: string | null;
  /** 最近一次被服务端终态拒绝的正式桶键（透明可诊断，绝不误标为已提交） */
  lastRejectedFormalKeys: string[];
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
  /** 可选自定义 fetch（便于单测断网、到期续期与撤销） */
  fetchImpl?: typeof fetch;
}

export interface SyncCycleResult {
  status: 'unbound' | 'revoked' | 'auth_required' | 'noop' | 'coalesced' | 'backoff' | 'uploaded' | 'retry_scheduled';
  authStatus: HarnessAuthStatus;
  todayLogicalDate: string;
  signalsConsumed: number;
  todayBucketsUploaded: number;
  historyBucketsUploaded: number;
  insightsUploaded: boolean;
  refreshedToken: boolean;
  rejectedFormalCount: number;
  pendingTodayCount: number;
  pendingHistoryCount: number;
  totalEffectiveToday: number;
  detectedTools: CollectorToolId[];
  retryCount: number;
  nextRetryAt: string | null;
  error: string | null;
}

export interface RuntimeLockInfo {
  alive: boolean;
  pid: number | null;
  owner: 'electron' | 'daemon' | 'oneshot' | null;
  startedAt: string | null;
  heartbeatAt: string | null;
}

interface ServerUploadReceipt {
  accountZone?: string;
  planetStartDate?: string | null;
  acceptedFormalKeys?: string[];
  rejectedFormalKeys?: Array<{ key: string; reason: string }>;
  acceptedHistoryKeys?: string[];
  rejectedHistoryKeys?: Array<{ key: string; reason: string }>;
  insightsUpdated?: boolean;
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

// 进程内按 harnessHome 串行化的单次续期锁，杜绝并发刷新风暴
const activeRefreshLocks = new Map<string, Promise<RefreshResult>>();

type RefreshResult =
  | { ok: true; binding: HarnessBindingConfig }
  | { ok: false; kind: 'revoked' | 'reauth_required' | 'transient'; code: string; message: string };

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
  // 脱敏可能误入报错的 Bearer/JWT/设备凭证/配对码/路径
  msg = msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
  msg = msg.replace(/ly_tok_[A-Za-z0-9_-]+/gi, 'ly_tok_***');
  msg = msg.replace(/lyd_(?:at|rt)_[A-Za-z0-9_-]+/gi, 'lyd_***');
  msg = msg.replace(/lyp_pair_[A-Za-z0-9_-]+/gi, 'lyp_pair_***');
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
    committedInsightsFingerprint: null,
    pendingInsightsDirty: false,
    authStatus: 'ok',
    authErrorCode: null,
    revokedAt: null,
    lastRejectedFormalKeys: [],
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

function validateEndpointUrl(rawEndpoint: string): string {
  const endpoint = rawEndpoint.trim().replace(/\/+$/, '');
  const url = URL.parse(endpoint);
  if (
    !url ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
  ) {
    throw new Error('同步地址需要 HTTPS 站点或本机 HTTP 站点');
  }
  return endpoint;
}

function sanitizeDeviceIdInput(raw?: string): string {
  const cleaned = (raw?.trim() || computeStableMachineDeviceId())
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 48);
  return cleaned.length >= 4 ? cleaned : computeStableMachineDeviceId();
}

export function loadBindingConfig(harnessHome?: string): HarnessBindingConfig | null {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'binding.json');
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<HarnessBindingConfig>;
    const token = parsed.accessToken || parsed.syncToken;
    if (!parsed.endpoint || !token || !parsed.deviceId) return null;
    const isDevice =
      parsed.authMode === 'device' ||
      Boolean(parsed.refreshToken) ||
      token.startsWith('lyd_at_');
    return {
      version: isDevice ? 2 : 1,
      authMode: isDevice ? 'device' : 'legacy_token',
      endpoint: parsed.endpoint.replace(/\/+$/, ''),
      deviceId: parsed.deviceId,
      deviceLabel: parsed.deviceLabel ?? null,
      syncToken: token,
      accessToken: token,
      accessExpiresAt: parsed.accessExpiresAt ?? null,
      refreshToken: parsed.refreshToken ?? null,
      refreshExpiresAt: parsed.refreshExpiresAt ?? null,
      bindingLogicalDate:
        typeof parsed.bindingLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.bindingLogicalDate)
          ? parsed.bindingLogicalDate
          : null,
      accountZone: isValidTimeZone(parsed.accountZone) ? parsed.accountZone : null,
      scope: isDevice ? 'usage:write' : 'legacy',
      boundAt: parsed.boundAt ?? new Date().toISOString(),
      accountHint: parsed.accountHint ?? null,
    };
  } catch {
    return null;
  }
}

export function saveBindingConfig(config: HarnessBindingConfig, harnessHome?: string): void {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'binding.json');
  writeJsonAtomic(filePath, config, 0o600);
}

/**
 * 一次性授权/配对：
 * - 优先使用设备级 usage:write 凭证（accessToken + refreshToken + 服务端可信 bindingLogicalDate + accountZone）；
 * - 默认复用本机规范设备身份 `machine:<12hex>`，与桌面端和星球码完全幂等；
 * - 若原设备已撤销或需重新授权，允许原地重绑并保留待发桶队列不丢数据。
 */
export function bindHarnessCollector(input: {
  endpoint: string;
  syncToken?: string;
  accessToken?: string;
  accessExpiresAt?: string | null;
  refreshToken?: string | null;
  refreshExpiresAt?: string | null;
  bindingLogicalDate?: string | null;
  accountZone?: string | null;
  deviceId?: string;
  deviceLabel?: string | null;
  accountHint?: string | null;
  allowRebind?: boolean;
  harnessHome?: string;
  now?: Date;
}): HarnessBindingConfig {
  const endpoint = validateEndpointUrl(input.endpoint);
  const accessToken = (input.accessToken ?? input.syncToken ?? '').trim();
  const refreshToken = input.refreshToken?.trim() || null;
  if (!accessToken || accessToken.length < 8 || /\s/.test(accessToken)) {
    throw new Error('无效的同步凭证');
  }
  if (refreshToken && (refreshToken.length < 16 || /\s/.test(refreshToken))) {
    throw new Error('无效的设备续期凭证');
  }

  const existing = loadBindingConfig(input.harnessHome);
  const cursor = loadCursorState(input.harnessHome);
  const canRebindExisting = Boolean(
    input.allowRebind || cursor.authStatus === 'revoked' || cursor.authStatus === 'reauth_required',
  );

  const nextDeviceId = sanitizeDeviceIdInput(input.deviceId ?? existing?.deviceId);
  if (existing && !canRebindExisting) {
    const sameCredentials =
      existing.endpoint === endpoint &&
      existing.syncToken === accessToken &&
      existing.deviceId === nextDeviceId &&
      (existing.refreshToken ?? null) === refreshToken;
    if (!sameCredentials) {
      throw new Error('此采集目录已绑定，请为另一份凭证使用独立的采集目录');
    }
    return existing;
  }

  const isDevice = Boolean(refreshToken) || accessToken.startsWith('lyd_at_');
  const accountZone = isValidTimeZone(input.accountZone) ? input.accountZone : existing?.accountZone ?? null;
  const bindingLogicalDate =
    typeof input.bindingLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.bindingLogicalDate)
      ? input.bindingLogicalDate
      : existing?.bindingLogicalDate ?? null;

  const config: HarnessBindingConfig = {
    version: isDevice ? 2 : 1,
    authMode: isDevice ? 'device' : 'legacy_token',
    endpoint,
    deviceId: nextDeviceId,
    deviceLabel: input.deviceLabel?.trim().slice(0, 64) || existing?.deviceLabel || null,
    syncToken: accessToken,
    accessToken,
    accessExpiresAt: input.accessExpiresAt ?? null,
    refreshToken,
    refreshExpiresAt: input.refreshExpiresAt ?? null,
    bindingLogicalDate,
    accountZone,
    scope: isDevice ? 'usage:write' : 'legacy',
    boundAt: existing && canRebindExisting && existing.endpoint === endpoint ? existing.boundAt : (input.now ?? new Date()).toISOString(),
    accountHint: input.accountHint ?? existing?.accountHint ?? null,
  };

  saveBindingConfig(config, input.harnessHome);

  // 重新授权成功后清除撤销/认证阻塞标记，同时完整保留 pendingTodayBuckets / pendingHistoryBuckets 队列
  if (cursor.authStatus !== 'ok' || cursor.lastError) {
    cursor.authStatus = 'ok';
    cursor.authErrorCode = null;
    cursor.revokedAt = null;
    cursor.retryCount = 0;
    cursor.nextRetryAtMs = null;
    cursor.lastError = null;
    saveCursorState(cursor, input.harnessHome);
  }

  return config;
}

/**
 * 一次性配对码兑换：采集器向服务端提交短效一次性 pairCode，换取仅限 usage:write 的设备独立凭证并 0600 落盘
 */
export async function pairHarnessCollectorWithCode(input: {
  endpoint: string;
  pairCode: string;
  deviceId?: string;
  deviceLabel?: string;
  harnessHome?: string;
  allowRebind?: boolean;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<HarnessBindingConfig> {
  const endpoint = validateEndpointUrl(input.endpoint);
  const pairCode = input.pairCode.trim();
  if (!pairCode || pairCode.length < 16 || /\s/.test(pairCode)) {
    throw new Error('无效的一次性配对码');
  }
  const deviceId = sanitizeDeviceIdInput(input.deviceId);
  const deviceLabel = (input.deviceLabel?.trim() || os.hostname() || 'Local Device').slice(0, 64);
  const fetchFn = input.fetchImpl ?? globalThis.fetch;

  const res = await fetchFn(`${endpoint}/api/collector/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pairCode, deviceId, deviceLabel }),
    signal: AbortSignal.timeout(15_000),
    redirect: 'error',
  });
  const body = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    deviceId?: string;
    accessToken?: string;
    accessExpiresAt?: string;
    refreshToken?: string;
    refreshExpiresAt?: string;
    bindingLogicalDate?: string;
    accountZone?: string;
  } | null;

  if (!res.ok || !body?.accessToken || !body?.refreshToken) {
    throw new Error(sanitizeErrorMessage(body?.error || `配对失败（HTTP ${res.status}）`, [pairCode]));
  }

  return bindHarnessCollector({
    endpoint,
    deviceId: body.deviceId || deviceId,
    deviceLabel,
    accessToken: body.accessToken,
    accessExpiresAt: body.accessExpiresAt ?? null,
    refreshToken: body.refreshToken,
    refreshExpiresAt: body.refreshExpiresAt ?? null,
    bindingLogicalDate: body.bindingLogicalDate ?? null,
    accountZone: body.accountZone ?? null,
    allowRebind: input.allowRebind ?? true,
    harnessHome: input.harnessHome,
    now: input.now,
  });
}

export function loadCursorState(harnessHome?: string): HarnessCursorState {
  const filePath = path.join(resolveHarnessHomeDir(harnessHome), 'state.json');
  if (!fs.existsSync(filePath)) return createEmptyCursorState();
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<HarnessCursorState>;
    const authStatus: HarnessAuthStatus =
      parsed.authStatus === 'revoked' || parsed.authStatus === 'reauth_required' ? parsed.authStatus : 'ok';
    return {
      ...createEmptyCursorState(),
      ...parsed,
      authStatus,
      authErrorCode: typeof parsed.authErrorCode === 'string' ? parsed.authErrorCode : null,
      revokedAt: typeof parsed.revokedAt === 'string' ? parsed.revokedAt : null,
      committedInsightsFingerprint:
        typeof parsed.committedInsightsFingerprint === 'string' ? parsed.committedInsightsFingerprint : null,
      pendingInsightsDirty: Boolean(parsed.pendingInsightsDirty),
      lastRejectedFormalKeys: Array.isArray(parsed.lastRejectedFormalKeys) ? parsed.lastRejectedFormalKeys : [],
      committedTodayBuckets:
        parsed.committedTodayBuckets && typeof parsed.committedTodayBuckets === 'object' ? parsed.committedTodayBuckets : {},
      pendingTodayBuckets:
        parsed.pendingTodayBuckets && typeof parsed.pendingTodayBuckets === 'object' ? parsed.pendingTodayBuckets : {},
      committedHistoryBuckets:
        parsed.committedHistoryBuckets && typeof parsed.committedHistoryBuckets === 'object' ? parsed.committedHistoryBuckets : {},
      pendingHistoryBuckets:
        parsed.pendingHistoryBuckets && typeof parsed.pendingHistoryBuckets === 'object' ? parsed.pendingHistoryBuckets : {},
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

// ===== 单一本机采集运行时锁（Electron / daemon / one-shot 协同互斥 + 真实存活检测） =====

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException)?.code === 'EPERM';
  }
}

export function inspectRuntimeLock(harnessHome?: string): RuntimeLockInfo {
  const lockFile = path.join(resolveHarnessHomeDir(harnessHome), 'runtime.lock');
  if (!fs.existsSync(lockFile)) {
    return { alive: false, pid: null, owner: null, startedAt: null, heartbeatAt: null };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as {
      pid?: number;
      owner?: 'electron' | 'daemon' | 'oneshot';
      startedAt?: string;
      heartbeatAt?: string;
    };
    const pid = typeof parsed.pid === 'number' ? parsed.pid : null;
    const alive = pid !== null && isPidAlive(pid);
    return {
      alive,
      pid: alive ? pid : null,
      owner: alive && parsed.owner ? parsed.owner : null,
      startedAt: alive ? (parsed.startedAt ?? null) : null,
      heartbeatAt: alive ? (parsed.heartbeatAt ?? null) : null,
    };
  } catch {
    return { alive: false, pid: null, owner: null, startedAt: null, heartbeatAt: null };
  }
}

export function acquireRuntimeLock(
  owner: 'electron' | 'daemon' | 'oneshot',
  harnessHome?: string,
): { acquired: boolean; release: () => void; touch: () => void; existing: RuntimeLockInfo } {
  const home = resolveHarnessHomeDir(harnessHome);
  const lockFile = path.join(home, 'runtime.lock');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });

  const existing = inspectRuntimeLock(home);
  if (existing.alive && existing.pid !== process.pid) {
    return {
      acquired: false,
      release: () => {},
      touch: () => {},
      existing,
    };
  }

  const token = crypto.randomBytes(6).toString('hex');
  const startedAt = new Date().toISOString();
  const writeLock = () => {
    writeJsonAtomic(
      lockFile,
      { pid: process.pid, owner, token, startedAt, heartbeatAt: new Date().toISOString() },
      0o600,
    );
  };
  writeLock();

  const release = () => {
    try {
      if (!fs.existsSync(lockFile)) return;
      const cur = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as { token?: string };
      if (cur.token === token) fs.unlinkSync(lockFile);
    } catch {
      // ignore cleanup errors
    }
  };

  return {
    acquired: true,
    release,
    touch: writeLock,
    existing: { alive: true, pid: process.pid, owner, startedAt, heartbeatAt: startedAt },
  };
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
 * 计算诊断摘要的内容指纹（排除 updatedAt），使「仅 cacheRead / 请求数 / 模型 / 缺失字段标记」变化也能准确触发同步
 */
export function computeInsightsDiagnosticFingerprint(insights: UsageInsightsSummary): string {
  const payload = {
    d: insights.todayLogicalDate,
    te: insights.todayEffectiveTokens,
    ti: insights.todayInputTokens ?? 0,
    to: insights.todayOutputTokens ?? 0,
    tcc: insights.todayCacheCreationTokens ?? 0,
    tcr: insights.todayCacheReadTokens,
    tr: insights.todayRequestsCount ?? 0,
    trr: insights.todayCacheReadReportedEntries ?? 0,
    trm: insights.todayCacheReadMissingEntries ?? 0,
    we: insights.totalEffectiveTokens,
    wi: insights.totalInputTokens ?? 0,
    wo: insights.totalOutputTokens ?? 0,
    wcc: insights.totalCacheCreationTokens ?? 0,
    wcr: insights.totalCacheReadTokens,
    wr: insights.requestsCount ?? 0,
    wrr: insights.cacheReadReportedEntries ?? 0,
    wrm: insights.cacheReadMissingEntries ?? 0,
    bt: insights.byTool,
    bm: insights.byModel,
    dt: [...insights.detectedTools].sort(),
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 24);
}

function hasMeaningfulDiagnostics(insights: UsageInsightsSummary): boolean {
  return (
    insights.todayEffectiveTokens > 0 ||
    insights.todayCacheReadTokens > 0 ||
    (insights.todayRequestsCount ?? 0) > 0 ||
    insights.totalEffectiveTokens > 0 ||
    insights.totalCacheReadTokens > 0 ||
    (insights.requestsCount ?? 0) > 0 ||
    (insights.cacheReadMissingEntries ?? 0) > 0
  );
}

function isAccessTokenExpiringSoon(expiresAt: string | null | undefined, nowMs: number): boolean {
  if (!expiresAt) return false;
  const expMs = Date.parse(expiresAt);
  if (!Number.isFinite(expMs)) return false;
  return expMs - nowMs <= ACCESS_REFRESH_LEAD_MS;
}

/**
 * 统一本地采集与可靠同步引擎：
 * 1. 复用统一规则引擎 scanLocalUsage + splitUsageBucketsByLogicalToday，统一对齐账号时区 04:00 切日；
 * 2. 支持设备级 usage:write 凭证自动单飞续期，严格区分网络错误重试、设备撤销与需重新授权，绝不循环刷新；
 * 3. 首次同步将前 30 天历史桶与绑定日起正式桶严格分流，并按服务端实际回执（receipt）推进游标，断网跨 04:00 绝不丢正式桶；
 * 4. 仅 cache 或诊断字段变化时也能准确上报更新；
 * 5. 写入成功前绝不推进 committed 游标，撤销/断网完整保护待发队列。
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
  scanOnly(options: {
    days?: number;
    now?: Date;
    timeZone?: string;
    scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
  } = {}): {
    scan: ScanResult;
    split: ReturnType<typeof splitUsageBucketsByLogicalToday>;
  } {
    const now = options.now ?? new Date();
    const days = Math.max(1, Math.min(90, options.days ?? 30));
    const tz = options.timeZone ?? options.scanOptions?.timeZone ?? this.getBinding()?.accountZone ?? undefined;
    const scan = scanLocalUsage({
      ...(options.scanOptions ?? {}),
      days,
      now,
      ...(tz ? { timeZone: tz } : {}),
    });
    const split = splitUsageBucketsByLogicalToday(scan.buckets, { now, maxHistoryDays: days, timeZone: tz });
    return { scan, split };
  }

  private async refreshDeviceCredentialSingleFlight(
    binding: HarnessBindingConfig,
    fetchFn: typeof fetch,
  ): Promise<RefreshResult> {
    if (binding.authMode !== 'device' || !binding.refreshToken) {
      return {
        ok: false,
        kind: 'reauth_required',
        code: 'NO_REFRESH_TOKEN',
        message: '当前绑定缺少设备续期凭证，请在灵屿网页重新授权',
      };
    }

    const existingPromise = activeRefreshLocks.get(this.harnessHome);
    if (existingPromise) return existingPromise;

    const task = (async (): Promise<RefreshResult> => {
      const secrets = [binding.syncToken, binding.accessToken ?? '', binding.refreshToken ?? ''].filter(Boolean);
      try {
        const res = await fetchFn(`${binding.endpoint}/api/collector/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: binding.deviceId,
            refreshToken: binding.refreshToken,
          }),
          signal: AbortSignal.timeout(15_000),
          redirect: 'error',
        });

        const body = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          code?: string;
          deviceId?: string;
          accessToken?: string;
          accessExpiresAt?: string;
          refreshToken?: string;
          refreshExpiresAt?: string;
          bindingLogicalDate?: string;
          accountZone?: string;
        } | null;

        if (res.status === 401 || res.status === 403) {
          const code = body?.code || 'INVALID_TOKEN';
          if (code === 'DEVICE_REVOKED') {
            return {
              ok: false,
              kind: 'revoked',
              code,
              message: sanitizeErrorMessage(body?.error || '该设备授权已被撤销', secrets),
            };
          }
          return {
            ok: false,
            kind: 'reauth_required',
            code,
            message: sanitizeErrorMessage(body?.error || '设备授权已失效，请在灵屿网页重新授权', secrets),
          };
        }

        if (!res.ok || !body?.accessToken || !body?.refreshToken) {
          return {
            ok: false,
            kind: 'transient',
            code: `HTTP_${res.status}`,
            message: sanitizeErrorMessage(body?.error || `HTTP ${res.status}`, secrets),
          };
        }

        const updated: HarnessBindingConfig = {
          ...binding,
          version: 2,
          authMode: 'device',
          deviceId: body.deviceId || binding.deviceId,
          syncToken: body.accessToken,
          accessToken: body.accessToken,
          accessExpiresAt: body.accessExpiresAt ?? null,
          refreshToken: body.refreshToken,
          refreshExpiresAt: body.refreshExpiresAt ?? binding.refreshExpiresAt ?? null,
          bindingLogicalDate: body.bindingLogicalDate ?? binding.bindingLogicalDate ?? null,
          accountZone: isValidTimeZone(body.accountZone) ? body.accountZone : binding.accountZone ?? null,
          scope: 'usage:write',
        };
        saveBindingConfig(updated, this.harnessHome);
        return { ok: true, binding: updated };
      } catch (err) {
        return {
          ok: false,
          kind: 'transient',
          code: 'NETWORK_ERROR',
          message: sanitizeErrorMessage(err, secrets),
        };
      }
    })();

    activeRefreshLocks.set(this.harnessHome, task);
    try {
      return await task;
    } finally {
      if (activeRefreshLocks.get(this.harnessHome) === task) {
        activeRefreshLocks.delete(this.harnessHome);
      }
    }
  }

  async runSyncCycle(options: SyncCycleOptions = {}): Promise<SyncCycleResult> {
    const now = options.now ?? new Date();
    const nowMs = now.getTime();
    let binding = this.getBinding();
    const accountZone = binding?.accountZone ?? options.scanOptions?.timeZone ?? undefined;
    const todayLogicalDate = getLogicalDateForTime(now, accountZone);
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
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: 0,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: state.nextRetryAtMs ? new Date(state.nextRetryAtMs).toISOString() : null,
        error: '尚未完成一次性绑定',
      };
    }

    // 扫描近 N 天日志并严格按账号时区 04:00 切日分离「今日」与「前 N 天历史」
    const days = Math.max(1, Math.min(90, options.days ?? 30));
    const { scan, split } = this.scanOnly({
      days,
      now,
      timeZone: accountZone,
      scanOptions: options.scanOptions,
    });
    state.lastScannedAt = now.toISOString();
    state.lastDetectedTools = scan.insights.detectedTools;
    state.lastTodayLogicalDate = split.todayLogicalDate;
    state.lastTodayEffectiveTokens = split.todayBuckets.reduce((sum, b) => sum + b.tokens, 0);

    // 1. 将绑定日起的新增或增长正式桶并入待发队列（单调取最大值，断网跨日也能保留）
    let discoveredDelta = false;
    const bindingDate =
      binding.bindingLogicalDate ?? getLogicalDateForTime(new Date(binding.boundAt), accountZone);
    const lateFormalBuckets = split.historyBuckets.filter((b) => b.logicalDate >= bindingDate);
    for (const b of [...lateFormalBuckets, ...split.todayBuckets]) {
      const k = bucketKey(b);
      const committed = state.committedTodayBuckets[k] ?? 0;
      const pending = state.pendingTodayBuckets[k] ?? 0;
      if (b.tokens > committed && b.tokens > pending) {
        state.pendingTodayBuckets[k] = b.tokens;
        discoveredDelta = true;
      }
    }

    // 2. 首次同步时将早于绑定日的历史桶放入独立 pendingHistoryBuckets（绝不点亮第 1 颗正式新星）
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

    // 清理已提交且早于今日的残留键，未提交的跨日正式桶完整保留直到收到服务端回执
    for (const [k, tokens] of Object.entries(state.pendingTodayBuckets)) {
      const d = k.slice(0, 10);
      if (d < split.todayLogicalDate && (state.committedTodayBuckets[k] ?? 0) >= tokens) {
        delete state.pendingTodayBuckets[k];
      }
    }

    // 3. 诊断/仅缓存变化检测：即便有效 Token 未增加，只要 cacheRead / 模型 / 请求数等诊断变化即触发更新
    const sanitizedInsights = sanitizeInsightsPayload(scan.insights);
    const insightsFingerprint = computeInsightsDiagnosticFingerprint(sanitizedInsights);
    if (
      hasMeaningfulDiagnostics(sanitizedInsights) &&
      insightsFingerprint !== state.committedInsightsFingerprint
    ) {
      state.pendingInsightsDirty = true;
      state.pendingInsights = sanitizedInsights;
      discoveredDelta = true;
    }

    if (
      discoveredDelta ||
      Object.keys(state.pendingTodayBuckets).length > 0 ||
      Object.keys(state.pendingHistoryBuckets).length > 0 ||
      state.pendingInsightsDirty
    ) {
      state.pendingInsights = sanitizedInsights;
      if (state.mergeWindowStartedAtMs === null) {
        state.mergeWindowStartedAtMs = nowMs;
      }
    }

    // 若设备已撤销或需重新授权：立刻停止发网重试，同时完整保护所有已排队待发桶！
    if (state.authStatus === 'revoked' || state.authStatus === 'reauth_required') {
      saveCursorState(state, this.harnessHome);
      return {
        status: state.authStatus === 'revoked' ? 'revoked' : 'auth_required',
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: null,
        error: state.lastError,
      };
    }

    const pendingTodayKeys = Object.keys(state.pendingTodayBuckets);
    const pendingHistoryKeys = Object.keys(state.pendingHistoryBuckets);
    const hasPending = pendingTodayKeys.length > 0 || pendingHistoryKeys.length > 0 || state.pendingInsightsDirty;

    if (!hasPending) {
      state.mergeWindowStartedAtMs = null;
      saveCursorState(state, this.harnessHome);
      return {
        status: 'noop',
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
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
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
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
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
        pendingTodayCount: pendingTodayKeys.length,
        pendingHistoryCount: pendingHistoryKeys.length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: null,
        error: null,
      };
    }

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
    let refreshedToken = false;

    const markAuthBlocked = (kind: 'revoked' | 'reauth_required', code: string, message: string): SyncCycleResult => {
      state.authStatus = kind;
      state.authErrorCode = code;
      if (kind === 'revoked') state.revokedAt = now.toISOString();
      state.nextRetryAtMs = null;
      state.lastError = message;
      saveCursorState(state, this.harnessHome);
      return {
        status: kind === 'revoked' ? 'revoked' : 'auth_required',
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken,
        rejectedFormalCount: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: null,
        error: state.lastError,
      };
    };

    const scheduleTransientRetry = (errMsg: string): SyncCycleResult => {
      state.retryCount += 1;
      const backoffMs = Math.min(MAX_RETRY_BACKOFF_MS, 5_000 * Math.pow(2, Math.min(state.retryCount - 1, 8)));
      state.nextRetryAtMs = nowMs + backoffMs;
      state.lastError = errMsg;
      saveCursorState(state, this.harnessHome);
      return {
        status: 'retry_scheduled',
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken,
        rejectedFormalCount: 0,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: state.retryCount,
        nextRetryAt: new Date(state.nextRetryAtMs).toISOString(),
        error: state.lastError,
      };
    };

    // 主动续期：若短效 accessToken 将在 60s 内到期或已到期，先单飞续期一次
    if (
      binding.authMode === 'device' &&
      binding.refreshToken &&
      isAccessTokenExpiringSoon(binding.accessExpiresAt, nowMs)
    ) {
      const refRes = await this.refreshDeviceCredentialSingleFlight(binding, fetchFn);
      if (!refRes.ok) {
        if (refRes.kind === 'revoked' || refRes.kind === 'reauth_required') {
          return markAuthBlocked(refRes.kind, refRes.code, refRes.message);
        }
        return scheduleTransientRetry(refRes.message);
      }
      binding = refRes.binding;
      refreshedToken = true;
    }

    const postUploadOnce = async (activeBinding: HarnessBindingConfig) => {
      const url = `${activeBinding.endpoint}/api/usage/hourly`;
      const activeToken = activeBinding.accessToken || activeBinding.syncToken;
      return fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lingyu-token': activeToken,
        },
        body: JSON.stringify({
          buckets: todayToSend,
          ...(historyToSend.length > 0 ? { historyBuckets: historyToSend } : {}),
          mode: 'set',
          deviceId: activeBinding.deviceId,
          usageInsights: state.pendingInsights ?? sanitizedInsights,
        }),
        signal: AbortSignal.timeout(15_000),
        redirect: 'error',
      });
    };

    const allSecrets = () => [binding!.syncToken, binding!.accessToken ?? '', binding!.refreshToken ?? ''].filter(Boolean);

    try {
      let res = await postUploadOnce(binding);

      // 若服务端返回 401 TOKEN_EXPIRED 且本轮尚未续期过：仅允许自动续期一次并重发，杜绝循环刷新
      if (res.status === 401) {
        const errBody = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        const code = errBody?.code || 'INVALID_TOKEN';
        if (code === 'DEVICE_REVOKED') {
          return markAuthBlocked('revoked', code, sanitizeErrorMessage(errBody?.error || '该设备授权已被撤销', allSecrets()));
        }
        if (
          code === 'TOKEN_EXPIRED' &&
          !refreshedToken &&
          binding.authMode === 'device' &&
          binding.refreshToken
        ) {
          const refRes = await this.refreshDeviceCredentialSingleFlight(binding, fetchFn);
          if (!refRes.ok) {
            if (refRes.kind === 'revoked' || refRes.kind === 'reauth_required') {
              return markAuthBlocked(refRes.kind, refRes.code, refRes.message);
            }
            return scheduleTransientRetry(refRes.message);
          }
          binding = refRes.binding;
          refreshedToken = true;
          res = await postUploadOnce(binding);
        } else {
          return markAuthBlocked(
            'reauth_required',
            code,
            sanitizeErrorMessage(errBody?.error || `同步凭证无效或已过期（HTTP 401）`, allSecrets()),
          );
        }
      }

      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        const code = errBody?.code || 'INVALID_TOKEN';
        if (code === 'DEVICE_REVOKED') {
          return markAuthBlocked('revoked', code, sanitizeErrorMessage(errBody?.error || '该设备授权已被撤销', allSecrets()));
        }
        return markAuthBlocked(
          'reauth_required',
          code,
          sanitizeErrorMessage(errBody?.error || `同步凭证无效或已过期（HTTP ${res.status}）`, allSecrets()),
        );
      }

      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`HTTP ${res.status}`);
      }

      const okBody = (await res.json().catch(() => null)) as { receipt?: ServerUploadReceipt } | null;
      const receipt = okBody?.receipt;

      // 按服务端实际接收回执（receipt）推进游标；无 receipt 时兼容旧版服务端按 HTTP 2xx 推进
      let acceptedFormalCount = 0;
      let acceptedHistoryCount = 0;
      const rejectedFormalTerminal: string[] = [];

      if (receipt && Array.isArray(receipt.acceptedFormalKeys)) {
        const acceptedSet = new Set(receipt.acceptedFormalKeys);
        const rejectedMap = new Map(
          (receipt.rejectedFormalKeys ?? []).map((item) => [item.key, item.reason]),
        );

        for (const b of todayToSend) {
          const k = bucketKey(b);
          if (acceptedSet.has(k)) {
            state.committedTodayBuckets[k] = Math.max(state.committedTodayBuckets[k] ?? 0, b.tokens);
            if ((state.pendingTodayBuckets[k] ?? 0) <= b.tokens) {
              delete state.pendingTodayBuckets[k];
            }
            acceptedFormalCount += 1;
          } else if (rejectedMap.has(k)) {
            const reason = rejectedMap.get(k)!;
            if (reason === 'archived' || reason === 'before_start' || reason === 'invalid') {
              // 终态拒绝：不再死循环重发，但也绝不错误记入 committedTodayBuckets
              delete state.pendingTodayBuckets[k];
              rejectedFormalTerminal.push(`${k}:${reason}`);
            }
            // reason === 'future'：保留在 pending 等待时钟追上后再发
          }
        }

        const acceptedHistSet = new Set(receipt.acceptedHistoryKeys ?? []);
        const rejectedHistMap = new Map(
          (receipt.rejectedHistoryKeys ?? []).map((item) => [item.key, item.reason]),
        );
        for (const b of historyToSend) {
          const k = bucketKey(b);
          if (acceptedHistSet.has(k)) {
            state.committedHistoryBuckets[k] = Math.max(state.committedHistoryBuckets[k] ?? 0, b.tokens);
            if ((state.pendingHistoryBuckets[k] ?? 0) <= b.tokens) {
              delete state.pendingHistoryBuckets[k];
            }
            acceptedHistoryCount += 1;
          } else if (rejectedHistMap.has(k)) {
            const reason = rejectedHistMap.get(k)!;
            if (reason === 'archived' || reason === 'memory_closed' || reason === 'too_old' || reason === 'invalid') {
              delete state.pendingHistoryBuckets[k];
            }
          }
        }

        if (receipt.accountZone && isValidTimeZone(receipt.accountZone) && receipt.accountZone !== binding.accountZone) {
          binding = { ...binding, accountZone: receipt.accountZone };
          saveBindingConfig(binding, this.harnessHome);
        }
      } else {
        // 兼容旧版未返回 receipt 的服务端
        for (const b of todayToSend) {
          const k = bucketKey(b);
          state.committedTodayBuckets[k] = Math.max(state.committedTodayBuckets[k] ?? 0, b.tokens);
          if ((state.pendingTodayBuckets[k] ?? 0) <= b.tokens) {
            delete state.pendingTodayBuckets[k];
          }
          acceptedFormalCount += 1;
        }
        for (const b of historyToSend) {
          const k = bucketKey(b);
          state.committedHistoryBuckets[k] = Math.max(state.committedHistoryBuckets[k] ?? 0, b.tokens);
          if ((state.pendingHistoryBuckets[k] ?? 0) <= b.tokens) {
            delete state.pendingHistoryBuckets[k];
          }
          acceptedHistoryCount += 1;
        }
      }

      if (
        (historyToSend.length > 0 && Object.keys(state.pendingHistoryBuckets).length === 0) ||
        split.historyBuckets.filter((b) => b.logicalDate < bindingDate).length === 0
      ) {
        state.initialHistorySynced = true;
      }

      const insightsUploaded = Boolean(state.pendingInsightsDirty || receipt?.insightsUpdated);
      state.committedInsightsFingerprint = insightsFingerprint;
      state.pendingInsightsDirty = false;
      state.pendingInsights = null;
      state.lastRejectedFormalKeys = rejectedFormalTerminal;
      state.mergeWindowStartedAtMs =
        Object.keys(state.pendingTodayBuckets).length > 0 || Object.keys(state.pendingHistoryBuckets).length > 0
          ? nowMs
          : null;
      state.lastUploadedAt = now.toISOString();
      state.authStatus = 'ok';
      state.authErrorCode = null;
      state.retryCount = 0;
      state.nextRetryAtMs = null;
      state.lastError = null;
      saveCursorState(state, this.harnessHome);

      return {
        status: 'uploaded',
        authStatus: state.authStatus,
        todayLogicalDate,
        signalsConsumed: consumed.signals.length,
        todayBucketsUploaded: acceptedFormalCount,
        historyBucketsUploaded: acceptedHistoryCount,
        insightsUploaded,
        refreshedToken,
        rejectedFormalCount: rejectedFormalTerminal.length,
        pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
        totalEffectiveToday: state.lastTodayEffectiveTokens,
        detectedTools: state.lastDetectedTools,
        retryCount: 0,
        nextRetryAt: null,
        error: null,
      };
    } catch (err) {
      return scheduleTransientRetry(sanitizeErrorMessage(err, allSecrets()));
    }
  }
}

/**
 * 启动统一本地采集常驻循环（单一运行时互斥锁，仅前台/Electron 托管运行，绝不自行注册系统 launchd/cron 任务）
 */
export function startHarnessDaemon(options: {
  harnessHome?: string;
  owner?: 'electron' | 'daemon';
  pollIntervalMs?: number;
  mergeWindowMs?: number;
  debounceMs?: number;
  scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
  fetchImpl?: typeof fetch;
  watchImpl?: (
    dir: string,
    listener: (eventType: string, filename: string | Buffer | null) => void,
  ) => Pick<fs.FSWatcher, 'close'> & { on?: (event: string, cb: (err: unknown) => void) => unknown };
  onWatchError?: (err: unknown) => void;
  onCycle?: (res: SyncCycleResult) => void;
}): { stop: () => void; triggerNow: (forceFlush?: boolean) => Promise<SyncCycleResult>; lockAcquired: boolean } {
  const engine = new HarnessSyncEngine(options.harnessHome);
  const lock = acquireRuntimeLock(options.owner ?? 'daemon', engine.harnessHome);
  const pollIntervalMs = Math.max(20, options.pollIntervalMs ?? 15_000);
  const mergeWindowMs = options.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS;
  const debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_SIGNAL_DEBOUNCE_MS);
  const watchFn = options.watchImpl ?? fs.watch;
  let stopped = false;
  let running = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let watcher: (Pick<fs.FSWatcher, 'close'> & { on?: (event: string, cb: (err: unknown) => void) => unknown }) | null = null;

  const clearDebounceTimer = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const closeWatcherOnce = () => {
    if (!watcher) return;
    const target = watcher;
    watcher = null;
    try {
      target.close();
    } catch {
      // ignore close error
    }
  };

  const notifyWatchErrorSafely = (err: unknown) => {
    if (!options.onWatchError) return;
    try {
      options.onWatchError(err);
    } catch {
      // ignore observer error
    }
  };

  const run = async (forceFlush = false): Promise<SyncCycleResult> => {
    if (running) {
      const s = engine.getState();
      return {
        status: 'noop',
        authStatus: s.authStatus,
        todayLogicalDate: getLogicalDateForTime(new Date(), engine.getBinding()?.accountZone ?? undefined),
        signalsConsumed: 0,
        todayBucketsUploaded: 0,
        historyBucketsUploaded: 0,
        insightsUploaded: false,
        refreshedToken: false,
        rejectedFormalCount: 0,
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
      if (lock.acquired) lock.touch();
      const res = await engine.runSyncCycle({
        forceFlush,
        mergeWindowMs,
        scanOptions: options.scanOptions,
        fetchImpl: options.fetchImpl,
      });
      options.onCycle?.(res);
      return res;
    } finally {
      running = false;
    }
  };

  if (!lock.acquired) {
    return {
      stop: () => {
        stopped = true;
      },
      triggerNow: (forceFlush = true) => run(forceFlush),
      lockAcquired: false,
    };
  }

  fs.mkdirSync(engine.harnessHome, { recursive: true, mode: 0o700 });
  try {
    const resolvedHome = fs.realpathSync(engine.harnessHome);
    const created = watchFn(resolvedHome, (_eventType, filename) => {
      if (stopped) return;
      const name = typeof filename === 'string' ? filename : filename?.toString('utf8');
      if (name && name !== 'signals.ndjson') return;
      clearDebounceTimer();
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (!stopped) void run(false);
      }, debounceMs);
    });
    watcher = created;
    if (created && typeof created.on === 'function') {
      created.on('error', (err) => {
        // 异步监听错误（如 EMFILE）：安全关闭并清理 watcher，静默降级为下方定时轮询
        clearDebounceTimer();
        closeWatcherOnce();
        notifyWatchErrorSafely(err);
      });
    }
  } catch (err) {
    // 某些环境不支持 fs.watch 时自动退化为定时轮询
    clearDebounceTimer();
    closeWatcherOnce();
    notifyWatchErrorSafely(err);
  }

  const timer = setInterval(() => {
    if (!stopped) void run(false);
  }, pollIntervalMs);

  void run(false);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      clearDebounceTimer();
      closeWatcherOnce();
      lock.release();
    },
    triggerNow: (forceFlush = true) => run(forceFlush),
    lockAcquired: true,
  };
}
