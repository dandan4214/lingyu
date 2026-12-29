import crypto from 'node:crypto';
import type { CollectorToolId } from '../parser.ts';

export const DIAGNOSTIC_COMPAT_VERSION = '0.2.0';
export const MAX_LOCAL_DIAG_QUEUE = 50;
export const MAX_DIAG_BATCH_SIZE = 20;

export const DIAGNOSTIC_STAGES = [
  'pairing',
  'detect_host',
  'read_parse',
  'aggregate',
  'token_refresh',
  'upload',
  'server_validate_merge',
  'watcher_fallback',
] as const;

export type DiagnosticStage = (typeof DIAGNOSTIC_STAGES)[number];

export const DIAGNOSTIC_ERROR_CODES = [
  // pairing
  'PAIR_CODE_INVALID',
  'PAIR_CODE_MISMATCH',
  'PAIR_KEY_CORRUPT',
  'PAIR_NETWORK_ERROR',
  'PAIR_HTTP_ERROR',
  // detect_host
  'NO_TOOLS_DETECTED',
  'TOOLS_NO_USAGE_LOGS',
  'HOST_DIR_UNREADABLE',
  // read_parse
  'LOG_READ_ERROR',
  'LOG_PARSE_ERROR',
  'SQLITE_READ_ERROR',
  'SQLITE_UNAVAILABLE',
  // aggregate
  'AGGREGATE_ERROR',
  // token_refresh
  'TOKEN_EXPIRED',
  'REFRESH_EXPIRED',
  'DEVICE_REVOKED',
  'AUTH_INVALID',
  'REFRESH_NETWORK_ERROR',
  'REFRESH_HTTP_ERROR',
  // upload
  'UPLOAD_NETWORK_ERROR',
  'UPLOAD_TIMEOUT',
  'UPLOAD_CONFLICT',
  'UPLOAD_RATE_LIMITED',
  'UPLOAD_SERVER_ERROR',
  'UPLOAD_CLIENT_ERROR',
  // web state read
  'WEB_STATE_READ_ERROR',
  // server_validate_merge
  'SERVER_INVALID_PAYLOAD',
  'SERVER_BUCKET_REJECTED',
  'SERVER_MERGE_CONFLICT',
  'SERVER_DB_ERROR',
  'SERVER_AUTH_REJECTED',
  // watcher_fallback
  'WATCHER_INIT_ERROR',
  'WATCHER_ASYNC_ERROR',
  // recovery
  'SYNC_RECOVERED',
  'AUTH_RECOVERED',
  'WATCHER_RECOVERED',
] as const;

export type DiagnosticErrorCode = (typeof DIAGNOSTIC_ERROR_CODES)[number];

export const DIAGNOSTIC_HOST_CATEGORIES = [
  'claude-code',
  'codex',
  'antigravity',
  'workbuddy',
  'gemini-cli',
  'opencode',
  'cline',
  'multi',
  'desktop',
  'web',
  'cli',
  'unknown',
] as const;

export type DiagnosticHostCategory = (typeof DIAGNOSTIC_HOST_CATEGORIES)[number];

export const DIAGNOSTIC_SERVER_RESPONSE_CATEGORIES = [
  'none',
  'network_error',
  'timeout',
  'http_2xx',
  'http_400',
  'http_401_expired',
  'http_401_revoked',
  'http_401_invalid',
  'http_403',
  'http_409_conflict',
  'http_429_rate_limit',
  'http_5xx',
] as const;

export type DiagnosticServerResponseCategory = (typeof DIAGNOSTIC_SERVER_RESPONSE_CATEGORIES)[number];

export const DIAGNOSTIC_RETRY_STATES = [
  'none',
  'scheduled',
  'retrying',
  'exhausted',
  'blocked_auth',
  'degraded_polling',
  'recovered',
] as const;

export type DiagnosticRetryState = (typeof DIAGNOSTIC_RETRY_STATES)[number];

export const DIAGNOSTIC_TARGET_ENDPOINTS = [
  'local_collector',
  'host_signal',
  'collector_exchange',
  'collector_refresh',
  'usage_hourly',
  'local_sync',
  'web_state_read',
  'unknown',
] as const;

export type DiagnosticTargetEndpoint = (typeof DIAGNOSTIC_TARGET_ENDPOINTS)[number];

export const DIAGNOSTIC_EVENT_KINDS = ['failure', 'degraded', 'recovered'] as const;
export type DiagnosticEventKind = (typeof DIAGNOSTIC_EVENT_KINDS)[number];

export type DiagnosticSource = 'client' | 'server';

/**
 * 第一方结构化采集诊断事件（严格白名单字段）：
 * 严禁包含命令、原始 error message、堆栈、文件路径、URL query、代码、提示词、输出、邮箱、凭证或具体 Token 用量。
 */
export interface StructuredDiagnosticEvent {
  diagId: string;
  incidentKey: string;
  eventKind: DiagnosticEventKind;
  stage: DiagnosticStage;
  targetEndpoint: DiagnosticTargetEndpoint;
  errorCode: DiagnosticErrorCode;
  compatVersion: string;
  hostCategory: DiagnosticHostCategory;
  serverResponseCategory: DiagnosticServerResponseCategory;
  retryState: DiagnosticRetryState;
  retryCount: number;
  occurredAt: string;
  resolvedDiagId?: string | null;
}

export interface StoredDiagnosticRecord extends StructuredDiagnosticEvent {
  source: DiagnosticSource;
  deviceId: string | null;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
}

const STAGE_SET = new Set<string>(DIAGNOSTIC_STAGES);
const TARGET_ENDPOINT_SET = new Set<string>(DIAGNOSTIC_TARGET_ENDPOINTS);
const ERROR_CODE_SET = new Set<string>(DIAGNOSTIC_ERROR_CODES);
const HOST_CATEGORY_SET = new Set<string>(DIAGNOSTIC_HOST_CATEGORIES);
const SERVER_RESP_SET = new Set<string>(DIAGNOSTIC_SERVER_RESPONSE_CATEGORIES);
const RETRY_STATE_SET = new Set<string>(DIAGNOSTIC_RETRY_STATES);
const EVENT_KIND_SET = new Set<string>(DIAGNOSTIC_EVENT_KINDS);

const DIAG_ID_RE = /^LYD-[A-Z0-9]{6,16}$/;
const COMPAT_VERSION_RE = /^[a-zA-Z0-9._-]{1,24}$/;
const SAFE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateDiagnosticId(): string {
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += SAFE_ALPHABET[bytes[i]! % SAFE_ALPHABET.length];
  }
  return `LYD-${suffix}`;
}

export function isValidDiagnosticId(raw: unknown): raw is string {
  return typeof raw === 'string' && DIAG_ID_RE.test(raw.trim());
}

export function inferTargetEndpointFromStage(stage: DiagnosticStage): DiagnosticTargetEndpoint {
  switch (stage) {
    case 'pairing':
      return 'collector_exchange';
    case 'detect_host':
    case 'read_parse':
    case 'aggregate':
      return 'local_collector';
    case 'token_refresh':
      return 'collector_refresh';
    case 'upload':
    case 'server_validate_merge':
      return 'usage_hourly';
    case 'watcher_fallback':
      return 'host_signal';
    default:
      return 'unknown';
  }
}

export function buildDiagnosticIncidentKey(
  stage: DiagnosticStage,
  errorCode: DiagnosticErrorCode,
  hostCategory: DiagnosticHostCategory,
  targetEndpoint?: DiagnosticTargetEndpoint,
): string {
  const endpoint = targetEndpoint ?? inferTargetEndpointFromStage(stage);
  return `${stage}:${endpoint}:${errorCode}:${hostCategory}`;
}

export function deriveHostCategoryFromTools(
  tools: ReadonlyArray<CollectorToolId> | null | undefined,
  fallback: DiagnosticHostCategory = 'unknown',
): DiagnosticHostCategory {
  const unique = [...new Set(tools ?? [])];
  if (unique.length === 1 && HOST_CATEGORY_SET.has(unique[0]!)) {
    return unique[0] as DiagnosticHostCategory;
  }
  if (unique.length > 1) return 'multi';
  return fallback;
}

export function classifyServerResponseCategory(
  status: number | null | undefined,
  code?: string | null,
  isTimeout = false,
): DiagnosticServerResponseCategory {
  if (isTimeout) return 'timeout';
  if (status === null || status === undefined || status === 0) return 'network_error';
  if (status >= 200 && status < 300) return 'http_2xx';
  if (status === 400) return 'http_400';
  if (status === 401) {
    if (code === 'DEVICE_REVOKED') return 'http_401_revoked';
    if (code === 'TOKEN_EXPIRED' || code === 'REFRESH_EXPIRED') return 'http_401_expired';
    return 'http_401_invalid';
  }
  if (status === 403) return 'http_403';
  if (status === 409) return 'http_409_conflict';
  if (status === 429) return 'http_429_rate_limit';
  if (status >= 500) return 'http_5xx';
  return 'http_400';
}

export function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  return name === 'TimeoutError' || name === 'AbortError' || code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT';
}

/**
 * 严格白名单重建诊断事件：丢弃任何额外/未知字段，拒绝任意非白名单枚举值。
 */
export function sanitizeDiagnosticEvent(
  raw: unknown,
  fallbackNow: Date = new Date(),
): StructuredDiagnosticEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;

  const stage = typeof rec.stage === 'string' && STAGE_SET.has(rec.stage) ? (rec.stage as DiagnosticStage) : null;
  const errorCode =
    typeof rec.errorCode === 'string' && ERROR_CODE_SET.has(rec.errorCode)
      ? (rec.errorCode as DiagnosticErrorCode)
      : null;
  if (!stage || !errorCode) return null;

  const eventKind: DiagnosticEventKind =
    typeof rec.eventKind === 'string' && EVENT_KIND_SET.has(rec.eventKind)
      ? (rec.eventKind as DiagnosticEventKind)
      : errorCode === 'SYNC_RECOVERED' || errorCode === 'AUTH_RECOVERED' || errorCode === 'WATCHER_RECOVERED'
        ? 'recovered'
        : stage === 'watcher_fallback'
          ? 'degraded'
          : 'failure';

  const hostCategory: DiagnosticHostCategory =
    typeof rec.hostCategory === 'string' && HOST_CATEGORY_SET.has(rec.hostCategory)
      ? (rec.hostCategory as DiagnosticHostCategory)
      : 'unknown';

  const targetEndpoint: DiagnosticTargetEndpoint =
    typeof rec.targetEndpoint === 'string' && TARGET_ENDPOINT_SET.has(rec.targetEndpoint)
      ? (rec.targetEndpoint as DiagnosticTargetEndpoint)
      : inferTargetEndpointFromStage(stage);

  const serverResponseCategory: DiagnosticServerResponseCategory =
    typeof rec.serverResponseCategory === 'string' && SERVER_RESP_SET.has(rec.serverResponseCategory)
      ? (rec.serverResponseCategory as DiagnosticServerResponseCategory)
      : 'none';

  const retryState: DiagnosticRetryState =
    typeof rec.retryState === 'string' && RETRY_STATE_SET.has(rec.retryState)
      ? (rec.retryState as DiagnosticRetryState)
      : eventKind === 'recovered'
        ? 'recovered'
        : 'none';

  const rawRetry = Number(rec.retryCount ?? 0);
  const retryCount = Number.isFinite(rawRetry) ? Math.max(0, Math.min(9999, Math.round(rawRetry))) : 0;

  const compatVersion =
    typeof rec.compatVersion === 'string' && COMPAT_VERSION_RE.test(rec.compatVersion.trim())
      ? rec.compatVersion.trim()
      : DIAGNOSTIC_COMPAT_VERSION;

  const diagId = isValidDiagnosticId(rec.diagId) ? rec.diagId.trim() : generateDiagnosticId();
  const resolvedDiagId = isValidDiagnosticId(rec.resolvedDiagId) ? rec.resolvedDiagId.trim() : null;

  const occurredMs = typeof rec.occurredAt === 'string' ? Date.parse(rec.occurredAt) : Number.NaN;
  const nowMs = fallbackNow.getTime();
  // 防止未来或过于陈旧的时间戳污染排序（允许前后偏差最多 30 天 / 5 分钟）
  const safeMs =
    Number.isFinite(occurredMs) && occurredMs <= nowMs + 5 * 60_000 && occurredMs >= nowMs - 30 * 86_400_000
      ? occurredMs
      : nowMs;

  return {
    diagId,
    incidentKey: buildDiagnosticIncidentKey(stage, errorCode, hostCategory, targetEndpoint),
    eventKind,
    stage,
    targetEndpoint,
    errorCode,
    compatVersion,
    hostCategory,
    serverResponseCategory,
    retryState,
    retryCount,
    occurredAt: new Date(safeMs).toISOString(),
    ...(resolvedDiagId ? { resolvedDiagId } : {}),
  };
}

/**
 * 合并一条新的本地待报诊断事件到有限队列（重复合并 + 上限裁剪 + 保持原 diagId 稳定可关联）
 */
export function mergeDiagnosticEventIntoQueue(
  queue: ReadonlyArray<StructuredDiagnosticEvent>,
  incoming: StructuredDiagnosticEvent,
  maxSize = MAX_LOCAL_DIAG_QUEUE,
): StructuredDiagnosticEvent[] {
  const next = queue.map((item) => ({ ...item }));
  const existingIdx = next.findIndex(
    (item) =>
      item.incidentKey === incoming.incidentKey &&
      item.eventKind === incoming.eventKind &&
      (item.resolvedDiagId ?? null) === (incoming.resolvedDiagId ?? null),
  );
  if (existingIdx >= 0) {
    const prev = next[existingIdx]!;
    next[existingIdx] = {
      ...incoming,
      // 保留首次生成的 diagId，使前后端与用户看到的诊断编号稳定一致
      diagId: prev.diagId,
      retryCount: Math.max(prev.retryCount, incoming.retryCount),
    };
    return next;
  }

  next.push(incoming);
  if (next.length > maxSize) {
    return next.slice(next.length - maxSize);
  }
  return next;
}
