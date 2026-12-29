import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers.js';
import { NextResponse } from 'next/server.js';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { HOURLY_HARD_CAP } from '@lingyu/engine';
import type { CollectorToolId } from '@lingyu/collector';
import {
  applyHourlyUsage,
  buildPlanetSnapshot,
  createDefaultProfile,
  getLogicalDate,
  resolveDataRootDir,
  type IncomingHourlyBucket,
  type StoredPlanetProfile,
  type UsageInsightsSummary,
} from './store.ts';

const table = 'cloud_account_states';
type HourlyTotals = Record<string, number>;

const KNOWN_TOOL_IDS = new Set<CollectorToolId>([
  'claude-code',
  'codex',
  'antigravity',
  'workbuddy',
  'gemini-cli',
  'opencode',
  'cline',
]);

export interface CloudState {
  profile: StoredPlanetProfile;
  zone: string;
  devices: Record<string, HourlyTotals>;
  manual: HourlyTotals;
}

export function cloudEnabled() {
  return Boolean(process.env.LINGYU_SUPABASE_URL || process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY);
}

export async function createCloudClient() {
  const url = process.env.LINGYU_SUPABASE_URL;
  const key = process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new CloudError('云端服务配置不完整', 503);
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      ...(process.env.VERCEL === '1' ? { secure: true } : {}),
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (updates) => {
        for (const { name, value, options } of updates) jar.set(name, value, options);
      },
    },
  });
}

export function createCloudTokenClient(accessToken: string): SupabaseClient {
  const url = process.env.LINGYU_SUPABASE_URL;
  const key = process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new CloudError('云端服务配置不完整', 503);
  return createClient(url, key, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export class CloudError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function accountResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function cloudFailure(error: unknown) {
  return accountResponse(
    { error: error instanceof CloudError ? error.message : '云端请求失败，请稍后重试' },
    error instanceof CloudError ? error.status : 503,
  );
}

export function extractCloudSyncToken(req: Request): string | null {
  const headerTok = req.headers.get('x-lingyu-token')?.trim();
  if (headerTok) return headerTok;
  const auth = req.headers.get('authorization')?.trim();
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const tok = auth.slice(7).trim();
    if (tok) return tok;
  }
  return null;
}

export async function requireCloudAccount() {
  const client = await createCloudClient();
  const { data, error } = await client.auth.getUser();
  if (error && (error.status ?? 0) >= 500) throw new CloudError('云端登录服务暂不可用', 503);
  if (error || !data.user) throw new CloudError('请先登录灵屿云端账号', 401);
  return { client, user: data.user };
}

export async function requireCloudAccountWithToken(accessToken: string) {
  const trimmed = accessToken.trim();
  if (!trimmed || trimmed.length < 16 || trimmed.length > 8192 || /\s/.test(trimmed)) {
    throw new CloudError('同步凭证无效，请刷新灵屿网页重新复制命令', 401);
  }
  const client = createCloudTokenClient(trimmed);
  const { data, error } = await client.auth.getUser(trimmed);
  if (error && (error.status ?? 0) >= 500) throw new CloudError('云端登录服务暂不可用', 503);
  if (error || !data.user) throw new CloudError('同步凭证无效或已过期，请刷新灵屿网页重新复制命令', 401);
  return { client, user: data.user };
}

export async function issueCloudSyncToken() {
  const { client, user } = await requireCloudAccount();
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new CloudError('无法获取同步凭证，请重新登录灵屿账号', 401);
  }
  return {
    syncToken: data.session.access_token,
    expiresAt: data.session.expires_at
      ? new Date(data.session.expires_at * 1000).toISOString()
      : null,
    accountId: user.id,
    email: user.email ?? null,
  };
}

export async function withCloudStateUsingClient<T>(
  client: SupabaseClient,
  user: Pick<User, 'id'>,
  operation: (state: CloudState, accountId: string) => T,
  write = false,
  options?: { requireSameZone?: boolean },
): Promise<T> {
  const runtimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zone = process.env.LINGYU_DEFAULT_TIMEZONE
    || (process.env.VERCEL === '1' && runtimeZone === 'UTC' ? 'Asia/Shanghai' : runtimeZone);
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await client.from(table).select('revision,state').eq('user_id', user.id).maybeSingle();
    if (error) throw new CloudError('无法读取云端星球，请稍后重试', 503);
    const state: CloudState = data
      ? data.state as CloudState
      : (() => {
          const profile = createDefaultProfile();
          // 全新云端账号从创建当天起算，不把同一台电脑过去 30 天的历史日志倒灌进新号
          profile.planetStartDate = getLogicalDate(new Date());
          profile.memoryPlanetChecked = true;
          return { profile, zone, devices: {}, manual: {} };
        })();
    if (write && options?.requireSameZone && state.zone !== zone) {
      throw new CloudError(`此账号按 ${state.zone} 的凌晨 04:00 切日。请先将这台设备切换到相同时区再同步。`, 409);
    }
    const result = operation(state, user.id);
    if (!data) {
      const { error: insertError } = await client.from(table).insert({ user_id: user.id, state });
      if (!insertError) return result;
      if (insertError.code === '23505') continue;
    } else {
      if (!write) return result;
      const { data: updated, error: updateError } = await client.from(table)
        .update({ revision: data.revision + 1, state })
        .eq('user_id', user.id)
        .eq('revision', data.revision)
        .select('revision')
        .maybeSingle();
      if (!updateError && updated) return result;
      if (!updateError) continue;
    }
    throw new CloudError('无法保存云端星球，请稍后重试', 503);
  }
  throw new CloudError('另一台设备正在同步，请重试', 409);
}

// 乐观并发控制覆盖多台设备。写入冲突时重新读取并运行同一个星球操作。
export async function withCloudState<T>(
  operation: (state: CloudState, accountId: string) => T,
  write = false,
  options?: { requireSameZone?: boolean },
): Promise<T> {
  const { client, user } = await requireCloudAccount();
  return withCloudStateUsingClient(client, user, operation, write, options);
}

export function getCloudPlanet() {
  return withCloudState(({ profile }) => buildPlanetSnapshot(profile));
}

function getInstallationId() {
  const root = resolveDataRootDir();
  const file = path.join(root, 'cloud-device-id');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(file, randomUUID(), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const id = readFileSync(file, 'utf8');
  if (!/^[\da-f-]{36}$/.test(id)) throw new CloudError('无法读取此设备的安装标识', 503);
  return id;
}

export function sanitizeBridgeDeviceId(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, '');
    if (cleaned.length >= 4 && cleaned.length <= 64) {
      return `bridge:${cleaned}`;
    }
  }
  return 'bridge:local-cli';
}

export function sanitizeIncomingBuckets(raw: ReadonlyArray<IncomingHourlyBucket>): IncomingHourlyBucket[] {
  const map = new Map<string, IncomingHourlyBucket>();
  const limit = Math.min(raw.length, 3000);
  for (let i = 0; i < limit; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const logicalDate = typeof item.logicalDate === 'string' ? item.logicalDate.trim() : '';
    const hour = Number(item.hour);
    const tokens = Number(item.tokens);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logicalDate)) continue;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!Number.isFinite(tokens) || tokens < 0) continue;
    const clamped = Math.min(HOURLY_HARD_CAP, Math.round(tokens));
    const key = `${logicalDate}#${hour}`;
    const prev = map.get(key);
    if (!prev || clamped > prev.tokens) {
      map.set(key, { logicalDate, hour, tokens: clamped });
    }
  }
  return [...map.values()];
}

export function sanitizeUsageInsights(raw: unknown, now: Date): UsageInsightsSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const optNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const detectedTools = Array.isArray(rec.detectedTools)
    ? [...new Set(rec.detectedTools.filter((t): t is CollectorToolId => typeof t === 'string' && KNOWN_TOOL_IDS.has(t as CollectorToolId)))]
    : [];
  const byTool = Array.isArray(rec.byTool)
    ? rec.byTool
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .filter((item) => typeof item.tool === 'string' && KNOWN_TOOL_IDS.has(item.tool as CollectorToolId))
        .slice(0, 12)
        .map((item) => ({
          tool: item.tool as CollectorToolId,
          effectiveTokens: Math.round(num(item.effectiveTokens)),
          cacheReadTokens: Math.round(num(item.cacheReadTokens)),
          estimatedUsd: Math.round(num(item.estimatedUsd) * 10_000) / 10_000,
          entriesCount: Math.round(num(item.entriesCount)),
          cacheReadReportedEntries: optNum(item.cacheReadReportedEntries),
          cacheReadMissingEntries: optNum(item.cacheReadMissingEntries),
        }))
    : [];
  const byModel = Array.isArray(rec.byModel)
    ? rec.byModel
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .filter((item) => typeof item.modelFamily === 'string' && item.modelFamily.trim().length > 0)
        .slice(0, 24)
        .map((item) => ({
          modelFamily: String(item.modelFamily).trim().slice(0, 32),
          effectiveTokens: Math.round(num(item.effectiveTokens)),
          cacheReadTokens: Math.round(num(item.cacheReadTokens)),
          estimatedUsd: Math.round(num(item.estimatedUsd) * 10_000) / 10_000,
          entriesCount: Math.round(num(item.entriesCount)),
        }))
    : [];
  const numArray24 = (v: unknown) =>
    Array.isArray(v) && v.length === 24
      ? v.map((x) => Math.round(num(x)))
      : undefined;

  return {
    updatedAt: now.toISOString(),
    windowDays: Math.max(1, Math.min(90, Math.round(num(rec.windowDays) || 60))),
    todayLogicalDate:
      typeof rec.todayLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.todayLogicalDate)
        ? rec.todayLogicalDate
        : getLogicalDate(now),
    todayEffectiveTokens: Math.round(num(rec.todayEffectiveTokens)),
    todayInputTokens: optNum(rec.todayInputTokens),
    todayOutputTokens: optNum(rec.todayOutputTokens),
    todayCacheCreationTokens: optNum(rec.todayCacheCreationTokens),
    todayCacheReadTokens: Math.round(num(rec.todayCacheReadTokens)),
    todayEstimatedUsd: Math.round(num(rec.todayEstimatedUsd) * 10_000) / 10_000,
    todayCacheSavedUsd: optNum(rec.todayCacheSavedUsd),
    todayRequestsCount: optNum(rec.todayRequestsCount),
    todayAvgTokensPerRequest: optNum(rec.todayAvgTokensPerRequest),
    totalEffectiveTokens: Math.round(num(rec.totalEffectiveTokens)),
    totalInputTokens: optNum(rec.totalInputTokens),
    totalOutputTokens: optNum(rec.totalOutputTokens),
    totalCacheCreationTokens: optNum(rec.totalCacheCreationTokens),
    totalCacheReadTokens: Math.round(num(rec.totalCacheReadTokens)),
    totalEstimatedUsd: Math.round(num(rec.totalEstimatedUsd) * 10_000) / 10_000,
    totalCacheSavedUsd: optNum(rec.totalCacheSavedUsd),
    requestsCount: optNum(rec.requestsCount),
    avgTokensPerRequest: optNum(rec.avgTokensPerRequest),
    cacheReadReportedEntries: optNum(rec.cacheReadReportedEntries),
    cacheReadMissingEntries: optNum(rec.cacheReadMissingEntries),
    todayCacheReadReportedEntries: optNum(rec.todayCacheReadReportedEntries),
    todayCacheReadMissingEntries: optNum(rec.todayCacheReadMissingEntries),
    burnRatePerMin: Math.round(num(rec.burnRatePerMin)),
    todayActiveMinutes: Math.round(num(rec.todayActiveMinutes)),
    hourlyToday: numArray24(rec.hourlyToday),
    hourlyAvg30d: numArray24(rec.hourlyAvg30d),
    hourlyBaselineAvg: optNum(rec.hourlyBaselineAvg),
    busiestHour:
      typeof rec.busiestHour === 'number' && Number.isInteger(rec.busiestHour) && rec.busiestHour >= 0 && rec.busiestHour <= 23
        ? rec.busiestHour
        : null,
    todayActiveHours: optNum(rec.todayActiveHours),
    yesterdaySameTimeEffectiveTokens:
      typeof rec.yesterdaySameTimeEffectiveTokens === 'number' && Number.isFinite(rec.yesterdaySameTimeEffectiveTokens)
        ? Math.round(Math.max(0, rec.yesterdaySameTimeEffectiveTokens))
        : null,
    todayVsYesterdayPct:
      typeof rec.todayVsYesterdayPct === 'number' && Number.isFinite(rec.todayVsYesterdayPct)
        ? Math.round(rec.todayVsYesterdayPct)
        : null,
    byTool,
    byModel,
    detectedTools,
  };
}

export function mergeCloudUsage(
  state: CloudState,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  source: { installationId: string } | { manualMode: 'add' | 'set' },
  now: Date,
) {
  const isManual = 'manualMode' in source;
  const totals = isManual ? state.manual : (state.devices[source.installationId] ??= {});
  const today = getLogicalDate(now);
  const oldest = getLogicalDate(new Date(now.getTime() - 91 * 86_400_000));
  const archived = new Set(state.profile.archivedDates ?? []);
  const combined = [];

  for (const { logicalDate, hour, tokens } of buckets) {
    if (logicalDate > today || logicalDate < oldest || archived.has(logicalDate) ||
        (state.profile.planetStartDate && logicalDate < state.profile.planetStartDate)) continue;
    const key = `${logicalDate}#${hour}`;
    const count = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(tokens)));
    const previous = totals[key] ?? 0;
    if (isManual) {
      totals[key] = source.manualMode === 'add' ? Math.min(HOURLY_HARD_CAP, previous + count) : count;
    } else {
      // 回扫覆盖同一设备已有小时桶，无论重试多少次都只计一次。
      totals[key] = Math.max(previous, count);
    }
    const deviceTotal = Object.values(state.devices).reduce((sum, hours) => sum + (hours[key] ?? 0), 0);
    combined.push({ logicalDate, hour, tokens: Math.min(HOURLY_HARD_CAP, deviceTotal + (state.manual[key] ?? 0)) });
  }
  const result = applyHourlyUsage(state.profile, combined, { now, source: isManual ? 'manual' : 'collector', deferUntilAdopted: true });
  const consumedDates = new Set(state.profile.archivedDates ?? []);
  for (const hours of [state.manual, ...Object.values(state.devices)]) {
    for (const key of Object.keys(hours)) {
      const date = key.slice(0, 10);
      if (consumedDates.has(date)) delete hours[key];
    }
  }
  return result;
}

export function applyBridgePayloadToCloudState(
  state: CloudState,
  accountId: string,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights: unknown,
  options: { deviceId?: string; now?: Date; historyBuckets?: ReadonlyArray<IncomingHourlyBucket> } = {},
) {
  const now = options.now ?? new Date();
  const today = getLogicalDate(now);
  const sanitizedBuckets = sanitizeIncomingBuckets(buckets);
  const sanitizedHistoryBuckets = options.historyBuckets ? sanitizeIncomingBuckets(options.historyBuckets) : [];
  const sanitizedInsights = sanitizeUsageInsights(usageInsights, now);
  state.profile.lastSyncAt = now.toISOString();
  if (sanitizedInsights) {
    state.profile.usageInsights = sanitizedInsights;
  }
  // 后端水位线兜底：全新未破土的新星强制锁定 planetStartDate 为今日，杜绝任何历史桶混入第 1 颗正式新星
  if (!state.profile.planetStartDate || Object.keys(state.profile.days).length === 0) {
    if (!state.profile.planetStartDate || state.profile.planetStartDate < today) {
      state.profile.planetStartDate = today;
    }
  }

  // 若尚未凝结或跳过「0 号回忆星」，暂存早于今日的历史小时桶，供公网网页端一键凝结零号回忆星
  if (!state.profile.memoryPlanetOfferDismissed && !state.profile.archivedPlanets.some((p) => p.isMemoryPlanet)) {
    const oldest = getLogicalDate(new Date(now.getTime() - 61 * 86_400_000));
    const archived = new Set(state.profile.archivedDates ?? []);
    const mergedPast = new Map<string, IncomingHourlyBucket>();
    for (const existing of state.profile.bridgePastBuckets ?? []) {
      if (existing.logicalDate < today && existing.logicalDate >= oldest && !archived.has(existing.logicalDate)) {
        mergedPast.set(`${existing.logicalDate}#${existing.hour}`, existing);
      }
    }
    for (const b of [...sanitizedBuckets, ...sanitizedHistoryBuckets]) {
      if (b.logicalDate < today && b.logicalDate >= oldest && !archived.has(b.logicalDate)) {
        const key = `${b.logicalDate}#${b.hour}`;
        const prev = mergedPast.get(key);
        if (!prev || b.tokens > prev.tokens) {
          mergedPast.set(key, b);
        }
      }
    }
    state.profile.bridgePastBuckets = [...mergedPast.values()];
  }

  const installationId = sanitizeBridgeDeviceId(options.deviceId);
  return {
    accountId,
    updatedAt: state.profile.lastSyncAt,
    ...mergeCloudUsage(state, sanitizedBuckets, { installationId }, now),
  };
}

export function syncCloudUsage(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: UsageInsightsSummary | null,
) {
  const now = new Date();
  return withCloudState((state, accountId) => {
    state.profile.lastSyncAt = now.toISOString();
    if (usageInsights && typeof usageInsights === 'object') {
      state.profile.usageInsights = {
        ...usageInsights,
        updatedAt: now.toISOString(),
      };
    }
    return {
      accountId,
      updatedAt: state.profile.lastSyncAt,
      ...mergeCloudUsage(state, buckets, { installationId: getInstallationId() }, now),
    };
  }, true, { requireSameZone: true });
}

export async function syncCloudUsageFromSession(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: unknown,
  options: { deviceId?: string; now?: Date; historyBuckets?: ReadonlyArray<IncomingHourlyBucket> } = {},
) {
  return withCloudState(
    (state, accountId) => applyBridgePayloadToCloudState(state, accountId, buckets, usageInsights, options),
    true,
    { requireSameZone: false },
  );
}

export async function syncCloudUsageWithToken(
  accessToken: string,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: unknown,
  options: { deviceId?: string; now?: Date; historyBuckets?: ReadonlyArray<IncomingHourlyBucket> } = {},
) {
  const { client, user } = await requireCloudAccountWithToken(accessToken);
  return withCloudStateUsingClient(
    client,
    user,
    (state, accountId) => applyBridgePayloadToCloudState(state, accountId, buckets, usageInsights, options),
    true,
    { requireSameZone: false },
  );
}
