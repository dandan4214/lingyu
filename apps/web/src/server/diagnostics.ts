import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  DIAGNOSTIC_COMPAT_VERSION,
  DIAGNOSTIC_STAGES,
  DIAGNOSTIC_TARGET_ENDPOINTS,
  MAX_DIAG_BATCH_SIZE,
  buildDiagnosticIncidentKey,
  generateDiagnosticId,
  inferTargetEndpointFromStage,
  isValidDiagnosticId,
  sanitizeDiagnosticEvent,
  type DiagnosticErrorCode,
  type DiagnosticEventKind,
  type DiagnosticHostCategory,
  type DiagnosticRetryState,
  type DiagnosticServerResponseCategory,
  type DiagnosticSource,
  type DiagnosticStage,
  type DiagnosticTargetEndpoint,
  type StoredDiagnosticRecord,
  type StructuredDiagnosticEvent,
} from '@lingyu/collector';
import {
  CloudError,
  canonicalizeCloudDeviceId,
  cloudEnabled,
  createCloudAnonClient,
  createCloudClient,
  isDeviceAccessToken,
  requireCloudAccount,
} from './cloud.ts';
import { resolveDataRootDir } from './store.ts';

const LOCAL_DIAG_FILE = 'collector-diagnostics.json';
const LOCAL_MAX_RECORDS = 200;
const LOCAL_RETENTION_MS = 30 * 86_400_000;
const DEDUP_WINDOW_MS = 6 * 3_600_000;

const localRateBuckets = new Map<string, { windowStartMs: number; count: number }>();

function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function checkLocalRateLimit(bucketKey: string, windowMs = 300_000, maxRequests = 30, nowMs = Date.now()): boolean {
  const cur = localRateBuckets.get(bucketKey);
  if (!cur || nowMs - cur.windowStartMs >= windowMs) {
    localRateBuckets.set(bucketKey, { windowStartMs: nowMs, count: 1 });
    return true;
  }
  if (cur.count >= maxRequests) return false;
  cur.count += 1;
  return true;
}

export function resetLocalDiagnosticRateLimitForTests(): void {
  localRateBuckets.clear();
}

function getLocalDiagPath(dataDir?: string): string {
  return path.join(dataDir ?? resolveDataRootDir(), LOCAL_DIAG_FILE);
}

function readLocalDiagRecords(dataDir?: string): StoredDiagnosticRecord[] {
  const filePath = getLocalDiagPath(dataDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is StoredDiagnosticRecord => Boolean(item && typeof item === 'object'));
  } catch {
    return [];
  }
}

function writeLocalDiagRecords(records: StoredDiagnosticRecord[], dataDir?: string): void {
  if (process.env.VERCEL === '1') return;
  const filePath = getLocalDiagPath(dataDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

export function upsertLocalDiagnosticEvents(
  events: ReadonlyArray<StructuredDiagnosticEvent>,
  options: {
    source: DiagnosticSource;
    deviceId?: string | null;
    now?: Date;
    dataDir?: string;
    rateBucketKey?: string;
    enforceRateLimit?: boolean;
  },
): { ok: true; accepted: number; diagIds: string[] } | { ok: false; status: 429; code: 'RATE_LIMITED' } {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  if (options.enforceRateLimit !== false) {
    const bucket = options.rateBucketKey ?? `local:${options.deviceId || 'default'}`;
    if (!checkLocalRateLimit(bucket, 300_000, 30, nowMs)) {
      return { ok: false, status: 429, code: 'RATE_LIMITED' };
    }
  }

  const deviceId = options.deviceId ? canonicalizeCloudDeviceId(options.deviceId) : null;
  const existing = readLocalDiagRecords(options.dataDir);
  const diagIds: string[] = [];
  let accepted = 0;

  for (const evt of events.slice(0, MAX_DIAG_BATCH_SIZE)) {
    const clean = sanitizeDiagnosticEvent(evt, now);
    if (!clean) continue;

    // 恢复关联：回填原故障的 resolvedAt
    if (clean.eventKind === 'recovered' && clean.resolvedDiagId) {
      for (const rec of existing) {
        if (rec.diagId === clean.resolvedDiagId && (!deviceId || !rec.deviceId || rec.deviceId === deviceId)) {
          rec.resolvedAt = rec.resolvedAt ?? clean.occurredAt;
          rec.retryState = 'recovered';
          if (Date.parse(clean.occurredAt) > Date.parse(rec.lastSeenAt)) {
            rec.lastSeenAt = clean.occurredAt;
          }
        }
      }
    }

    const match = existing.find(
      (rec) =>
        (rec.deviceId ?? null) === deviceId &&
        rec.incidentKey === clean.incidentKey &&
        rec.eventKind === clean.eventKind &&
        (rec.resolvedDiagId ?? null) === (clean.resolvedDiagId ?? null) &&
        nowMs - Date.parse(rec.lastSeenAt) <= DEDUP_WINDOW_MS &&
        (clean.eventKind === 'recovered' || rec.resolvedAt === null),
    );

    if (match) {
      match.occurrenceCount = Math.min(100_000, (match.occurrenceCount ?? 1) + 1);
      if (Date.parse(clean.occurredAt) > Date.parse(match.lastSeenAt)) {
        match.lastSeenAt = clean.occurredAt;
      }
      match.retryState = clean.retryState;
      match.retryCount = Math.max(match.retryCount, clean.retryCount);
      match.serverResponseCategory = clean.serverResponseCategory;
      match.compatVersion = clean.compatVersion;
      diagIds.push(match.diagId);
      accepted += 1;
      continue;
    }

    existing.push({
      ...clean,
      source: options.source,
      deviceId,
      occurrenceCount: 1,
      firstSeenAt: clean.occurredAt,
      lastSeenAt: clean.occurredAt,
      resolvedAt: clean.eventKind === 'recovered' ? clean.occurredAt : null,
    });
    diagIds.push(clean.diagId);
    accepted += 1;
  }

  // 有限保留：30 天 + 最多 200 条，按 lastSeenAt 倒序
  const filtered = existing
    .filter((rec) => {
      const ts = Date.parse(rec.lastSeenAt);
      return Number.isFinite(ts) && nowMs - ts <= LOCAL_RETENTION_MS;
    })
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, LOCAL_MAX_RECORDS);

  writeLocalDiagRecords(filtered, options.dataDir);
  return { ok: true, accepted, diagIds };
}

export interface DiagnosticQueryFilter {
  diagId?: string | null;
  stage?: DiagnosticStage | null;
  targetEndpoint?: DiagnosticTargetEndpoint | null;
  errorCode?: DiagnosticErrorCode | null;
  eventKind?: DiagnosticEventKind | null;
  since?: string | null;
  until?: string | null;
  limit?: number;
}

export interface StoredUserFeedbackRecord {
  feedbackId: string;
  category: 'bug' | 'missing_tool' | 'suggestion';
  content: string;
  contact?: string | null;
  diagId?: string | null;
  diagStage?: DiagnosticStage | null;
  targetEndpoint?: DiagnosticTargetEndpoint | null;
  sourceSurface: 'binding' | 'studio_status' | 'settings' | 'profile' | 'web';
  compatVersion: string;
  hasUser?: boolean;
  createdAt: string;
}

export interface FeedbackQueryFilter {
  feedbackId?: string | null;
  diagId?: string | null;
  stage?: DiagnosticStage | null;
  targetEndpoint?: DiagnosticTargetEndpoint | null;
  category?: 'bug' | 'missing_tool' | 'suggestion' | null;
  since?: string | null;
  until?: string | null;
  limit?: number;
}

export interface DiagnosticsSummaryBucket {
  utcDate: string;
  stage: DiagnosticStage;
  targetEndpoint: DiagnosticTargetEndpoint;
  totalIncidents: number;
  totalOccurrences: number;
  recoveredIncidents: number;
  openIncidents: number;
  recoveryRate: number;
  http401Count: number;
  http429Count: number;
  http5xxCount: number;
  networkErrorCount: number;
}

export interface DiagnosticsSummaryResult {
  since: string;
  until: string;
  totals: {
    totalIncidents: number;
    totalOccurrences: number;
    recoveredIncidents: number;
    openIncidents: number;
    recoveryRate: number;
    feedbackCount: number;
  };
  byDateStageEndpoint: DiagnosticsSummaryBucket[];
}

export function queryLocalDiagnosticRecords(
  filter: DiagnosticQueryFilter = {},
  dataDir?: string,
): StoredDiagnosticRecord[] {
  const records = readLocalDiagRecords(dataDir);
  const sinceMs = filter.since ? Date.parse(filter.since) : Number.NaN;
  const untilMs = filter.until ? Date.parse(filter.until) : Number.NaN;
  const limit = Math.max(1, Math.min(200, filter.limit ?? 50));

  return records
    .filter((rec) => {
      if (filter.diagId && rec.diagId !== filter.diagId && rec.resolvedDiagId !== filter.diagId) return false;
      if (filter.stage && rec.stage !== filter.stage) return false;
      if (filter.targetEndpoint && (rec.targetEndpoint ?? inferTargetEndpointFromStage(rec.stage)) !== filter.targetEndpoint) return false;
      if (filter.errorCode && rec.errorCode !== filter.errorCode) return false;
      if (filter.eventKind && rec.eventKind !== filter.eventKind) return false;
      const lastMs = Date.parse(rec.lastSeenAt);
      if (Number.isFinite(sinceMs) && lastMs < sinceMs) return false;
      if (Number.isFinite(untilMs) && lastMs > untilMs) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, limit);
}

const LOCAL_FEEDBACK_FILE = 'feedback.jsonl';
const VALID_FEEDBACK_CATEGORIES = new Set(['bug', 'missing_tool', 'suggestion']);
const VALID_FEEDBACK_SURFACES = new Set(['binding', 'studio_status', 'settings', 'profile', 'web']);
const VALID_STAGE_SET = new Set<string>(DIAGNOSTIC_STAGES);
const VALID_ENDPOINT_SET = new Set<string>(DIAGNOSTIC_TARGET_ENDPOINTS);

export function readLocalFeedbackRecords(dataDir?: string): Array<StoredUserFeedbackRecord & { idempotencyKey?: string }> {
  const filePath = path.join(dataDir ?? resolveDataRootDir(), LOCAL_FEEDBACK_FILE);
  if (!fs.existsSync(filePath)) return [];
  try {
    const lines = fs.readFileSync(filePath, 'utf8').split('\n');
    const out: Array<StoredUserFeedbackRecord & { idempotencyKey?: string }> = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const rec = JSON.parse(trimmed) as Record<string, unknown>;
        const feedbackId = typeof rec.feedbackId === 'string' ? rec.feedbackId : typeof rec.id === 'string' ? rec.id : null;
        const content = typeof rec.content === 'string' ? rec.content : null;
        if (!feedbackId || !content) continue;
        out.push({
          feedbackId,
          category: VALID_FEEDBACK_CATEGORIES.has(String(rec.category))
            ? (rec.category as 'bug' | 'missing_tool' | 'suggestion')
            : 'suggestion',
          content,
          contact: typeof rec.contact === 'string' ? rec.contact : null,
          diagId: isValidDiagnosticId(rec.diagId) ? rec.diagId : null,
          diagStage: typeof rec.diagStage === 'string' && VALID_STAGE_SET.has(rec.diagStage)
            ? (rec.diagStage as DiagnosticStage)
            : null,
          targetEndpoint:
            typeof rec.targetEndpoint === 'string' && VALID_ENDPOINT_SET.has(rec.targetEndpoint)
              ? (rec.targetEndpoint as DiagnosticTargetEndpoint)
              : null,
          sourceSurface: VALID_FEEDBACK_SURFACES.has(String(rec.sourceSurface))
            ? (rec.sourceSurface as StoredUserFeedbackRecord['sourceSurface'])
            : 'web',
          compatVersion: typeof rec.compatVersion === 'string' ? rec.compatVersion : DIAGNOSTIC_COMPAT_VERSION,
          hasUser: Boolean(rec.hasUser),
          createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date(0).toISOString(),
          ...(typeof rec.idempotencyKey === 'string' ? { idempotencyKey: rec.idempotencyKey } : {}),
        });
      } catch {
        // ignore malformed line
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function queryLocalFeedbackRecords(
  filter: FeedbackQueryFilter = {},
  dataDir?: string,
): StoredUserFeedbackRecord[] {
  const rows = readLocalFeedbackRecords(dataDir);
  const sinceMs = filter.since ? Date.parse(filter.since) : Number.NaN;
  const untilMs = filter.until ? Date.parse(filter.until) : Number.NaN;
  const limit = Math.max(1, Math.min(200, filter.limit ?? 50));

  return rows
    .filter((rec) => {
      if (filter.feedbackId && rec.feedbackId !== filter.feedbackId) return false;
      if (filter.diagId && rec.diagId !== filter.diagId) return false;
      if (filter.stage && rec.diagStage !== filter.stage) return false;
      if (filter.targetEndpoint && rec.targetEndpoint !== filter.targetEndpoint) return false;
      if (filter.category && rec.category !== filter.category) return false;
      const t = Date.parse(rec.createdAt);
      if (Number.isFinite(sinceMs) && t < sinceMs) return false;
      if (Number.isFinite(untilMs) && t > untilMs) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit)
    .map(({ idempotencyKey: _drop, ...safe }) => safe);
}

export function summarizeLocalDiagnostics(
  options: { since?: string | null; until?: string | null; dataDir?: string } = {},
): DiagnosticsSummaryResult {
  const now = new Date();
  const until = options.until && Number.isFinite(Date.parse(options.until)) ? new Date(options.until) : now;
  const since =
    options.since && Number.isFinite(Date.parse(options.since))
      ? new Date(options.since)
      : new Date(until.getTime() - 7 * 86_400_000);
  const sinceMs = since.getTime();
  const untilMs = until.getTime();

  const records = readLocalDiagRecords(options.dataDir).filter((rec) => {
    if (rec.eventKind === 'recovered') return false;
    const t = Date.parse(rec.lastSeenAt);
    return Number.isFinite(t) && t >= sinceMs && t <= untilMs;
  });

  const feedbackCount = readLocalFeedbackRecords(options.dataDir).filter((rec) => {
    const t = Date.parse(rec.createdAt);
    return Number.isFinite(t) && t >= sinceMs && t <= untilMs;
  }).length;

  const grouped = new Map<string, DiagnosticsSummaryBucket>();
  let totalIncidents = 0;
  let totalOccurrences = 0;
  let recoveredIncidents = 0;

  for (const rec of records) {
    const utcDate = new Date(Date.parse(rec.lastSeenAt)).toISOString().slice(0, 10);
    const targetEndpoint = rec.targetEndpoint ?? inferTargetEndpointFromStage(rec.stage);
    const key = `${utcDate}|${rec.stage}|${targetEndpoint}`;
    const occ = Math.max(1, rec.occurrenceCount ?? 1);
    const isRecovered = Boolean(rec.resolvedAt);
    totalIncidents += 1;
    totalOccurrences += occ;
    if (isRecovered) recoveredIncidents += 1;

    let bucket = grouped.get(key);
    if (!bucket) {
      bucket = {
        utcDate,
        stage: rec.stage,
        targetEndpoint,
        totalIncidents: 0,
        totalOccurrences: 0,
        recoveredIncidents: 0,
        openIncidents: 0,
        recoveryRate: 0,
        http401Count: 0,
        http429Count: 0,
        http5xxCount: 0,
        networkErrorCount: 0,
      };
      grouped.set(key, bucket);
    }
    bucket.totalIncidents += 1;
    bucket.totalOccurrences += occ;
    if (isRecovered) bucket.recoveredIncidents += 1;
    else bucket.openIncidents += 1;
    if (
      rec.serverResponseCategory === 'http_401_expired' ||
      rec.serverResponseCategory === 'http_401_revoked' ||
      rec.serverResponseCategory === 'http_401_invalid'
    ) {
      bucket.http401Count += 1;
    } else if (rec.serverResponseCategory === 'http_429_rate_limit') {
      bucket.http429Count += 1;
    } else if (rec.serverResponseCategory === 'http_5xx') {
      bucket.http5xxCount += 1;
    } else if (rec.serverResponseCategory === 'network_error' || rec.serverResponseCategory === 'timeout') {
      bucket.networkErrorCount += 1;
    }
  }

  const byDateStageEndpoint = [...grouped.values()]
    .map((b) => ({
      ...b,
      recoveryRate: b.totalIncidents > 0 ? Math.round((b.recoveredIncidents / b.totalIncidents) * 10000) / 10000 : 0,
    }))
    .sort((a, b) => b.utcDate.localeCompare(a.utcDate) || b.totalOccurrences - a.totalOccurrences);

  return {
    since: since.toISOString(),
    until: until.toISOString(),
    totals: {
      totalIncidents,
      totalOccurrences,
      recoveredIncidents,
      openIncidents: Math.max(0, totalIncidents - recoveredIncidents),
      recoveryRate: totalIncidents > 0 ? Math.round((recoveredIncidents / totalIncidents) * 10000) / 10000 : 0,
      feedbackCount,
    },
    byDateStageEndpoint,
  };
}

/**
 * 客户端（设备凭证或已登录会话）上报结构化诊断批次：
 * - 设备凭证严格校验未撤销且未过期，被撤销设备绝无法写入或重新获权；
 * - 严格白名单过滤所有字段，杜绝任何隐私或内部报错明文进入后台。
 */
export async function ingestClientDiagnostics(input: {
  rawEvents: unknown;
  deviceId?: string | null;
  syncToken?: string | null;
  now?: Date;
}): Promise<{ ok: true; accepted: number; diagIds: string[] }> {
  const now = input.now ?? new Date();
  if (!Array.isArray(input.rawEvents)) {
    throw new CloudError('诊断事件列表格式无效', 400, 'SERVER_INVALID_PAYLOAD');
  }
  const events: StructuredDiagnosticEvent[] = [];
  for (const item of input.rawEvents.slice(0, MAX_DIAG_BATCH_SIZE)) {
    const clean = sanitizeDiagnosticEvent(item, now);
    if (clean) events.push(clean);
  }
  if (events.length === 0) {
    return { ok: true, accepted: 0, diagIds: [] };
  }

  if (!cloudEnabled()) {
    const res = upsertLocalDiagnosticEvents(events, {
      source: 'client',
      deviceId: input.deviceId,
      now,
    });
    if (!res.ok) {
      throw new CloudError('诊断上报过于频繁，请稍后再试', 429, 'RATE_LIMITED');
    }
    return res;
  }

  const token = input.syncToken?.trim() || null;
  if (token) {
    if (!isDeviceAccessToken(token) || !input.deviceId) {
      throw new CloudError('设备凭证无效，无法上报诊断', 401, 'INVALID_TOKEN');
    }
    const deviceId = canonicalizeCloudDeviceId(input.deviceId);
    const client = createCloudAnonClient();
    const { data, error } = await client.rpc('lingyu_device_report_diagnostics', {
      p_device_id: deviceId,
      p_access_hash: sha256Hex(token),
      p_events: events,
    });
    if (error) {
      if (error.code === '42883' || error.code === 'PGRST202') {
        return { ok: true, accepted: 0, diagIds: [] };
      }
      throw new CloudError('诊断服务暂不可用', 503);
    }
    const res = (data ?? {}) as { status?: string; accepted?: number; diagIds?: string[] };
    if (res.status === 'revoked') {
      throw new CloudError('该设备授权已被撤销，无法上报诊断', 401, 'DEVICE_REVOKED');
    }
    if (res.status === 'expired') {
      throw new CloudError('设备短期凭证已过期', 401, 'TOKEN_EXPIRED');
    }
    if (res.status === 'rate_limited') {
      throw new CloudError('诊断上报过于频繁，请稍后再试', 429, 'RATE_LIMITED');
    }
    if (res.status !== 'ok') {
      throw new CloudError('设备凭证无效', 401, 'INVALID_TOKEN');
    }
    return {
      ok: true,
      accepted: Number(res.accepted ?? 0),
      diagIds: Array.isArray(res.diagIds) ? res.diagIds : [],
    };
  }

  // 已登录网页/桌面会话上报
  const { client } = await requireCloudAccount();
  const deviceId = input.deviceId ? canonicalizeCloudDeviceId(input.deviceId) : null;
  const { data, error } = await client.rpc('lingyu_session_report_diagnostics', {
    p_events: events,
    p_device_id: deviceId,
  });
  if (error) {
    if (error.code === '42883' || error.code === 'PGRST202') {
      return { ok: true, accepted: 0, diagIds: [] };
    }
    throw new CloudError('诊断服务暂不可用', 503);
  }
  const res = (data ?? {}) as { status?: string; accepted?: number; diagIds?: string[] };
  if (res.status === 'rate_limited') {
    throw new CloudError('诊断上报过于频繁，请稍后再试', 429, 'RATE_LIMITED');
  }
  if (res.status === 'unauthorized') {
    throw new CloudError('请先登录灵屿账号', 401, 'AUTH_INVALID');
  }
  return {
    ok: true,
    accepted: Number(res.accepted ?? 0),
    diagIds: Array.isArray(res.diagIds) ? res.diagIds : [],
  };
}

/**
 * 服务端自身记录拒绝/校验/合并诊断（永不抛错、不阻塞、不暴露内部信息）：
 * 返回 { diagId, diagRecorded } 供 HTTP 响应透传给客户端，避免双端对同一故障重复落库。
 */
export async function recordServerDiagnosticSafely(input: {
  stage: DiagnosticStage;
  targetEndpoint?: DiagnosticTargetEndpoint;
  errorCode: DiagnosticErrorCode;
  hostCategory?: DiagnosticHostCategory;
  serverResponseCategory: DiagnosticServerResponseCategory;
  retryState?: DiagnosticRetryState;
  deviceId?: string | null;
  rawTokenForAssociation?: string | null;
  useSessionAuth?: boolean;
  compatVersion?: string;
  now?: Date;
}): Promise<{ diagId: string; diagRecorded: boolean }> {
  const diagId = generateDiagnosticId();
  const now = input.now ?? new Date();
  const hostCategory = input.hostCategory ?? 'unknown';
  const targetEndpoint = input.targetEndpoint ?? inferTargetEndpointFromStage(input.stage);
  const retryState = input.retryState ?? 'none';
  const compatVersion = input.compatVersion ?? DIAGNOSTIC_COMPAT_VERSION;
  const canonicalDevice = input.deviceId ? canonicalizeCloudDeviceId(input.deviceId) : null;

  try {
    if (!cloudEnabled()) {
      const evt: StructuredDiagnosticEvent = {
        diagId,
        incidentKey: buildDiagnosticIncidentKey(input.stage, input.errorCode, hostCategory, targetEndpoint),
        eventKind: 'failure',
        stage: input.stage,
        targetEndpoint,
        errorCode: input.errorCode,
        compatVersion,
        hostCategory,
        serverResponseCategory: input.serverResponseCategory,
        retryState,
        retryCount: 0,
        occurredAt: now.toISOString(),
      };
      const res = upsertLocalDiagnosticEvents([evt], {
        source: 'server',
        deviceId: canonicalDevice,
        now,
        rateBucketKey: `srv:${canonicalDevice || input.stage}`,
      });
      if (!res.ok) return { diagId, diagRecorded: false };
      return { diagId: res.diagIds[0] ?? diagId, diagRecorded: res.accepted > 0 };
    }

    const client = input.useSessionAuth ? await createCloudClient().catch(() => createCloudAnonClient()) : createCloudAnonClient();
    const tokenHash =
      input.rawTokenForAssociation && input.rawTokenForAssociation.trim().length >= 12
        ? sha256Hex(input.rawTokenForAssociation.trim())
        : null;

    let rpcRes = await client.rpc('lingyu_record_server_diagnostic', {
      p_diag_id: diagId,
      p_stage: input.stage,
      p_error_code: input.errorCode,
      p_host_category: hostCategory,
      p_server_response_category: input.serverResponseCategory,
      p_retry_state: retryState,
      p_compat_version: compatVersion,
      p_device_id: canonicalDevice,
      p_token_hash: tokenHash,
      p_target_endpoint: targetEndpoint,
    });
    // 向后兼容尚未执行 0006 迁移的 0005 数据库
    if (rpcRes.error && (rpcRes.error.code === '42883' || rpcRes.error.code === 'PGRST202')) {
      rpcRes = await client.rpc('lingyu_record_server_diagnostic', {
        p_diag_id: diagId,
        p_stage: input.stage,
        p_error_code: input.errorCode,
        p_host_category: hostCategory,
        p_server_response_category: input.serverResponseCategory,
        p_retry_state: retryState,
        p_compat_version: compatVersion,
        p_device_id: canonicalDevice,
        p_token_hash: tokenHash,
      });
    }
    if (rpcRes.error) {
      return { diagId, diagRecorded: false };
    }
    const res = (rpcRes.data ?? {}) as { status?: string; diagId?: string };
    if (res.status === 'ok') {
      return {
        diagId: isValidDiagnosticId(res.diagId) ? res.diagId : diagId,
        diagRecorded: true,
      };
    }
    return { diagId, diagRecorded: false };
  } catch {
    return { diagId, diagRecorded: false };
  }
}

/**
 * 读取当前登录用户本人的最近结构化诊断（仅限本人、绝不跨账号）
 */
export async function listOwnDiagnostics(limit = 10): Promise<StoredDiagnosticRecord[]> {
  if (!cloudEnabled()) {
    return queryLocalDiagnosticRecords({ limit });
  }
  const { client } = await requireCloudAccount();
  const { data, error } = await client.rpc('lingyu_user_list_own_diagnostics', {
    p_limit: Math.max(1, Math.min(30, limit)),
  });
  if (error) {
    if (error.code === '42883' || error.code === 'PGRST202') return [];
    throw new CloudError('无法读取同步诊断状态', 503);
  }
  const res = (data ?? {}) as { items?: StoredDiagnosticRecord[] };
  return Array.isArray(res.items) ? res.items : [];
}

/**
 * 验证私有后台查询令牌（常量时间比较；未配置 LINGYU_DIAG_ADMIN_TOKEN 时严格关闭）
 */
export function verifyPrivateDiagAdminToken(req: Request): boolean {
  const configured = process.env.LINGYU_DIAG_ADMIN_TOKEN?.trim();
  if (!configured || configured.length < 16) return false;
  const auth = req.headers.get('authorization')?.trim() ?? '';
  const presented = auth.toLowerCase().startsWith('bearer ')
    ? auth.slice(7).trim()
    : (req.headers.get('x-lingyu-diag-token')?.trim() ?? '');
  if (!presented) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(presented, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * 私有后台最小权限检索（按 diagId / stage / targetEndpoint / errorCode / eventKind / 时间窗排序返回）
 */
export async function queryAdminDiagnostics(
  filter: DiagnosticQueryFilter = {},
): Promise<StoredDiagnosticRecord[]> {
  if (!cloudEnabled()) {
    return queryLocalDiagnosticRecords(filter);
  }
  const url = process.env.LINGYU_SUPABASE_URL;
  const serviceKey = process.env.LINGYU_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new CloudError('未配置私有诊断查询凭据', 503);
  }
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  let rpcRes = await adminClient.rpc('lingyu_admin_query_diagnostics', {
    p_diag_id: filter.diagId?.trim() || null,
    p_stage: filter.stage || null,
    p_error_code: filter.errorCode || null,
    p_event_kind: filter.eventKind || null,
    p_since: filter.since || null,
    p_until: filter.until || null,
    p_limit: Math.max(1, Math.min(200, filter.limit ?? 50)),
    p_target_endpoint: filter.targetEndpoint || null,
  });
  if (rpcRes.error && (rpcRes.error.code === '42883' || rpcRes.error.code === 'PGRST202')) {
    rpcRes = await adminClient.rpc('lingyu_admin_query_diagnostics', {
      p_diag_id: filter.diagId?.trim() || null,
      p_stage: filter.stage || null,
      p_error_code: filter.errorCode || null,
      p_event_kind: filter.eventKind || null,
      p_since: filter.since || null,
      p_until: filter.until || null,
      p_limit: Math.max(1, Math.min(200, filter.limit ?? 50)),
    });
  }
  if (rpcRes.error) {
    throw new CloudError('后台诊断查询失败', 503);
  }
  const res = (rpcRes.data ?? {}) as { items?: StoredDiagnosticRecord[] };
  return Array.isArray(res.items) ? res.items : [];
}

/**
 * 持久化用户主动提交的问题反馈（云端写入 Supabase user_feedback，不假报成功；本机写入 feedback.jsonl；按幂等键防重）
 */
export async function submitUserFeedback(input: {
  category: 'bug' | 'missing_tool' | 'suggestion';
  content: string;
  contact?: string | null;
  diagId?: string | null;
  diagStage?: DiagnosticStage | null;
  targetEndpoint?: DiagnosticTargetEndpoint | null;
  sourceSurface?: 'binding' | 'studio_status' | 'settings' | 'profile' | 'web';
  idempotencyKey?: string | null;
  dataDir?: string;
}): Promise<{ ok: true; id: string; createdAt: string; duplicate: boolean }> {
  const cleanContent = input.content.trim().slice(0, 1000);
  if (cleanContent.length < 2) {
    throw new CloudError('请填写至少 2 个字的反馈内容', 400);
  }
  const cleanContact = input.contact ? input.contact.trim().slice(0, 120) : null;
  const cleanDiagId = isValidDiagnosticId(input.diagId) ? input.diagId.trim() : null;
  const cleanStage =
    input.diagStage && VALID_STAGE_SET.has(input.diagStage) ? input.diagStage : null;
  const cleanTarget =
    input.targetEndpoint && VALID_ENDPOINT_SET.has(input.targetEndpoint) ? input.targetEndpoint : null;
  const cleanSurface =
    input.sourceSurface && VALID_FEEDBACK_SURFACES.has(input.sourceSurface) ? input.sourceSurface : 'web';
  const rawKey = input.idempotencyKey?.trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80) ?? '';
  const cleanIdempotencyKey = rawKey.length >= 8 ? rawKey : null;
  const feedbackId = `fb_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;

  if (cloudEnabled()) {
    // 优先使用带用户会话的客户端（若未登录自动退化为 anon，保留未登录反馈体验且不开放读权限）
    const client = await createCloudClient().catch(() => createCloudAnonClient());
    const { data, error } = await client.rpc('lingyu_submit_user_feedback', {
      p_feedback_id: feedbackId,
      p_category: input.category,
      p_content: cleanContent,
      p_contact: cleanContact,
      p_diag_id: cleanDiagId,
      p_diag_stage: cleanStage,
      p_target_endpoint: cleanTarget,
      p_source_surface: cleanSurface,
      p_compat_version: DIAGNOSTIC_COMPAT_VERSION,
      p_idempotency_key: cleanIdempotencyKey,
    });
    if (error) {
      throw new CloudError('云端反馈暂存失败，已保留你的填写内容，请重试', 503);
    }
    const res = (data ?? {}) as {
      status?: string;
      feedbackId?: string;
      createdAt?: string;
      duplicate?: boolean;
      error?: string;
    };
    if (res.status === 'rate_limited') {
      throw new CloudError(res.error || '提交过于频繁，请稍后再试', 429);
    }
    if (res.status !== 'ok' || !res.feedbackId) {
      throw new CloudError(res.error || '反馈提交未成功，已保留你的填写内容，请重试', 400);
    }
    return {
      ok: true,
      id: res.feedbackId,
      createdAt: res.createdAt ?? new Date().toISOString(),
      duplicate: Boolean(res.duplicate),
    };
  }

  // 非云端本地模式：写入 .lingyu-data/feedback.jsonl，支持按 idempotencyKey 幂等防重
  if (process.env.VERCEL === '1') {
    throw new CloudError('当前线上环境未配置云端反馈存储，请稍后再试或邮件联系作者', 503);
  }
  const rootDir = input.dataDir ?? resolveDataRootDir();
  if (cleanIdempotencyKey) {
    const existing = readLocalFeedbackRecords(rootDir).find((r) => r.idempotencyKey === cleanIdempotencyKey);
    if (existing) {
      return { ok: true, id: existing.feedbackId, createdAt: existing.createdAt, duplicate: true };
    }
  }
  const createdAt = new Date().toISOString();
  const record = {
    id: feedbackId,
    feedbackId,
    ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
    createdAt,
    category: input.category,
    content: cleanContent,
    ...(cleanContact ? { contact: cleanContact } : {}),
    ...(cleanDiagId ? { diagId: cleanDiagId } : {}),
    ...(cleanStage ? { diagStage: cleanStage } : {}),
    ...(cleanTarget ? { targetEndpoint: cleanTarget } : {}),
    sourceSurface: cleanSurface,
    compatVersion: DIAGNOSTIC_COMPAT_VERSION,
  };
  fs.mkdirSync(rootDir, { recursive: true });
  fs.appendFileSync(path.join(rootDir, LOCAL_FEEDBACK_FILE), `${JSON.stringify(record)}\n`, 'utf8');
  return { ok: true, id: feedbackId, createdAt, duplicate: false };
}

/**
 * 私有后台最小权限检索用户反馈（按编号/诊断编号/阶段/目标端点/分类/时间窗）
 */
export async function queryAdminFeedback(
  filter: FeedbackQueryFilter = {},
): Promise<StoredUserFeedbackRecord[]> {
  if (!cloudEnabled()) {
    return queryLocalFeedbackRecords(filter);
  }
  const url = process.env.LINGYU_SUPABASE_URL;
  const serviceKey = process.env.LINGYU_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new CloudError('未配置私有反馈查询凭据', 503);
  }
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await adminClient.rpc('lingyu_admin_query_feedback', {
    p_feedback_id: filter.feedbackId?.trim() || null,
    p_diag_id: filter.diagId?.trim() || null,
    p_stage: filter.stage || null,
    p_target_endpoint: filter.targetEndpoint || null,
    p_category: filter.category || null,
    p_since: filter.since || null,
    p_until: filter.until || null,
    p_limit: Math.max(1, Math.min(200, filter.limit ?? 50)),
  });
  if (error) {
    throw new CloudError('后台反馈查询失败', 503);
  }
  const res = (data ?? {}) as { items?: StoredUserFeedbackRecord[] };
  return Array.isArray(res.items) ? res.items : [];
}

/**
 * 面向未来定期分析工作流的简洁聚合查询（按日期、阶段、目标端点汇总故障数、恢复率与反馈数）
 */
export async function queryAdminDiagnosticsSummary(options: {
  since?: string | null;
  until?: string | null;
} = {}): Promise<DiagnosticsSummaryResult> {
  if (!cloudEnabled()) {
    return summarizeLocalDiagnostics(options);
  }
  const url = process.env.LINGYU_SUPABASE_URL;
  const serviceKey = process.env.LINGYU_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new CloudError('未配置私有聚合查询凭据', 503);
  }
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await adminClient.rpc('lingyu_admin_diagnostics_summary', {
    p_since: options.since || null,
    p_until: options.until || null,
  });
  if (error || !data) {
    throw new CloudError('后台诊断聚合查询失败', 503);
  }
  const res = data as Partial<DiagnosticsSummaryResult>;
  return {
    since: res.since ?? new Date().toISOString(),
    until: res.until ?? new Date().toISOString(),
    totals: res.totals ?? {
      totalIncidents: 0,
      totalOccurrences: 0,
      recoveredIncidents: 0,
      openIncidents: 0,
      recoveryRate: 0,
      feedbackCount: 0,
    },
    byDateStageEndpoint: Array.isArray(res.byDateStageEndpoint) ? res.byDateStageEndpoint : [],
  };
}
