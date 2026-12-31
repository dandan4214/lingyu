import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers.js';
import { NextResponse } from 'next/server.js';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { HOURLY_HARD_CAP } from '@lingyu/engine';
import {
  computeStableMachineDeviceId,
  isValidTimeZone,
  shiftCalendarDate,
  type CollectorToolId,
  type ModelUsageBreakdown,
  type ToolUsageBreakdown,
} from '@lingyu/collector';
import {
  applyHourlyUsage,
  buildPlanetSnapshot,
  createDefaultProfile,
  getLogicalDate,
  type CloudBindingEvidence,
  type CloudBindingEvidenceSource,
  type IncomingHourlyBucket,
  type StoredPlanetProfile,
  type UsageInsightsSummary,
} from './store.ts';

const table = 'cloud_account_states';
const devicesTable = 'cloud_collector_devices';
const pairingsTable = 'cloud_collector_pairings';

export const DEVICE_ACCESS_TOKEN_PREFIX = 'lyd_at_';
export const DEVICE_REFRESH_TOKEN_PREFIX = 'lyd_rt_';
export const DEVICE_PAIR_CODE_PREFIX = 'lyp_pair_';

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

export interface DeviceInsightsSnapshot {
  deviceId: string;
  updatedAt: string;
  insights: UsageInsightsSummary;
}

export interface CloudState {
  profile: StoredPlanetProfile;
  zone: string;
  devices: Record<string, HourlyTotals>;
  /** 按设备隔离的回忆星历史小时桶池（不同设备同小时累加至 20M，同设备重试幂等） */
  deviceHistory?: Record<string, HourlyTotals>;
  /** 兼容旧档未分设备的历史池快照（绝不猜测归属，合并时与已分设备池取 max(legacy, sum) 兼容） */
  legacyHistoryBuckets?: HourlyTotals;
  manual: HourlyTotals;
  /** 按设备隔离的看板诊断快照（多设备按同日合并，跨日与设备撤销无历史污染） */
  deviceInsights?: Record<string, DeviceInsightsSnapshot>;
}

export interface UsageSyncRejection {
  key: string;
  reason: 'archived' | 'before_start' | 'future' | 'memory_closed' | 'too_old' | 'not_past' | 'invalid';
}

export interface UsageSyncReceipt {
  accountZone: string;
  deviceId: string;
  planetStartDate: string | null;
  trustedBindingStartDate: string | null;
  acceptedFormalKeys: string[];
  rejectedFormalKeys: UsageSyncRejection[];
  acceptedHistoryKeys: string[];
  rejectedHistoryKeys: UsageSyncRejection[];
  insightsUpdated: boolean;
}

export interface CloudCollectorDeviceInfo {
  deviceId: string;
  deviceLabel: string;
  bindingLogicalDate: string;
  accountZone: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  lastRefreshedAt: string | null;
  revokedAt: string | null;
  status: 'active' | 'revoked';
}

export interface IssuedDeviceCredential {
  deviceId: string;
  deviceLabel: string;
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  bindingLogicalDate: string;
  accountZone: string;
  scope: 'usage:write';
}

export function cloudEnabled() {
  return Boolean(process.env.LINGYU_SUPABASE_URL || process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY);
}

export function resolveDefaultCloudZone(): string {
  const envZone = process.env.LINGYU_DEFAULT_TIMEZONE?.trim();
  if (envZone && isValidTimeZone(envZone)) return envZone;
  const runtimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (process.env.VERCEL === '1' && runtimeZone === 'UTC') return 'Asia/Shanghai';
  return isValidTimeZone(runtimeZone) ? runtimeZone : 'Asia/Shanghai';
}

function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function generateDeviceAccessToken(): string {
  return `${DEVICE_ACCESS_TOKEN_PREFIX}${randomBytes(24).toString('base64url')}`;
}

function generateDeviceRefreshToken(): string {
  return `${DEVICE_REFRESH_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
}

function generateDevicePairCode(): string {
  return `${DEVICE_PAIR_CODE_PREFIX}${randomBytes(18).toString('base64url')}`;
}

export function resolveDeviceAccessTtlSeconds(override?: number): number {
  const raw = override ?? Number(process.env.LINGYU_DEVICE_ACCESS_TTL_SECONDS || 3600);
  if (!Number.isFinite(raw)) return 3600;
  return Math.max(2, Math.min(86_400, Math.round(raw)));
}

export function resolveDeviceRefreshTtlSeconds(override?: number): number {
  const raw = override ?? Number(process.env.LINGYU_DEVICE_REFRESH_TTL_SECONDS || 180 * 86_400);
  if (!Number.isFinite(raw)) return 180 * 86_400;
  return Math.max(5, Math.min(365 * 86_400, Math.round(raw)));
}

export function isDeviceAccessToken(token: string | null | undefined): boolean {
  return typeof token === 'string' && token.startsWith(DEVICE_ACCESS_TOKEN_PREFIX) && token.length >= 24;
}

export function hasSupabaseAuthCookie(
  allCookies: ReadonlyArray<{ name: string; value: string }>,
): boolean {
  return allCookies.some(
    (c) => /^sb-[a-z0-9_-]+-auth-token(?:\.\d+)?$/i.test(c.name) && Boolean(c.value?.trim()),
  );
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
        for (const { name, value, options } of updates) {
          try {
            jar.set(name, value, options);
          } catch {
            // 只读 Server Component 渲染上下文不允许改写 Cookie，交由 Route Handler 刷新
          }
        }
      },
    },
  });
}

export function createCloudAnonClient(): SupabaseClient {
  const url = process.env.LINGYU_SUPABASE_URL;
  const key = process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new CloudError('云端服务配置不完整', 503);
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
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
  readonly code?: string;
  readonly meta?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, meta?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.meta = meta;
  }
}

export function accountResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function cloudFailure(error: unknown) {
  if (error instanceof CloudError) {
    return accountResponse(
      {
        error: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.meta ?? {}),
      },
      error.status,
    );
  }
  return accountResponse({ error: '云端请求失败，请稍后重试', code: 'AUTH_BACKEND_UNAVAILABLE' }, 503);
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

export interface AuthErrorLike {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}

/**
 * 精准区分「后端/网络瞬时故障」与「会话缺失/已过期」：
 * - AuthRetryableFetchError（status=0）、AbortError、429、>=500 及底层网络异常统一归为后端暂不可用（503），
 *   绝不把网络抖动误判为 401 强制踢出用户；
 * - 真正缺失 Cookie、refresh token 已失效或撤销归为 401（区分 SESSION_EXPIRED 与 UNAUTHENTICATED）。
 */
export function isTransientCloudAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as AuthErrorLike;
  if (err.name === 'AuthRetryableFetchError' || err.name === 'AbortError' || err.name === 'TimeoutError') {
    return true;
  }
  if (typeof err.status === 'number' && (err.status === 0 || err.status === 429 || err.status >= 500)) {
    return true;
  }
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return (
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('econnrefused') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('enotfound') ||
    msg.includes('socket hang up')
  );
}

export function isTerminalSessionInvalidError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as AuthErrorLike;
  if (err.name === 'AuthSessionMissingError') return true;
  const code = typeof err.code === 'string' ? err.code : '';
  return (
    code === 'refresh_token_not_found' ||
    code === 'invalid_refresh_token' ||
    code === 'refresh_token_already_used' ||
    code === 'session_not_found' ||
    code === 'session_expired' ||
    code === 'user_not_found' ||
    code === 'user_banned'
  );
}

export interface CloudAuthClientLike {
  auth: {
    getUser: (jwt?: string) => Promise<{ data: { user: User | null }; error: AuthErrorLike | null }>;
    refreshSession: () => Promise<{
      data: { user: User | null; session: { access_token?: string } | null };
      error: AuthErrorLike | null;
    }>;
    signOut: (options?: { scope?: 'local' | 'global' | 'others' }) => Promise<{ error: AuthErrorLike | null }>;
  };
}

/**
 * 统一云端会话核验与短期 access_token 自动续期：
 * 1. 先执行 `getUser()`（当 cookie 内 access_token 过期且 refresh_token 有效时，`@supabase/auth-js` 会自动续期并通过 `@supabase/ssr` 写回 Set-Cookie）；
 * 2. 若因时钟偏移或服务端提前判定 JWT 失效导致 `getUser()` 返回非终态 401/403，且请求携带了 Supabase 会话 Cookie，
 *    主动调用一次 `refreshSession()` 并对新 access_token 复核 `getUser(access_token)`，实现无感续期；
 * 3. 明确区分真实后端/网络故障（503 AUTH_BACKEND_UNAVAILABLE）与会话过期/丢失（401 SESSION_EXPIRED / UNAUTHENTICATED），
 *    永久失效时主动清理死 Cookie 避免循环报错。
 */
export async function resolveCloudAccountFromClient<TClient extends CloudAuthClientLike>(
  client: TClient,
  options: { hasAuthCookie: boolean },
): Promise<{ client: TClient; user: User; refreshed: boolean }> {
  const { hasAuthCookie } = options;
  const sessionMeta = hasAuthCookie ? { hasSessionCookie: true } : undefined;

  let userData: { user: User | null } = { user: null };
  let userError: AuthErrorLike | null = null;
  try {
    const res = await client.auth.getUser();
    userData = res.data;
    userError = res.error;
  } catch (thrown) {
    if (isTransientCloudAuthError(thrown)) {
      throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
    }
    throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
  }

  if (!userError && userData.user) {
    return { client, user: userData.user, refreshed: false };
  }

  if (userError && isTransientCloudAuthError(userError)) {
    throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
  }

  // 短期 access_token 失效（如时钟偏移 / bad_jwt）但 Cookie 中仍持有有效 refresh_token 时，显式续期并复核
  if (hasAuthCookie && !isTerminalSessionInvalidError(userError)) {
    try {
      const refreshed = await client.auth.refreshSession();
      if (refreshed.error && isTransientCloudAuthError(refreshed.error)) {
        throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
      }
      const nextAccessToken = refreshed.data.session?.access_token;
      if (!refreshed.error && nextAccessToken) {
        const verified = await client.auth.getUser(nextAccessToken);
        if (verified.error && isTransientCloudAuthError(verified.error)) {
          throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
        }
        if (!verified.error && verified.data.user) {
          return { client, user: verified.data.user, refreshed: true };
        }
      }
    } catch (thrown) {
      if (thrown instanceof CloudError) throw thrown;
      throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE', sessionMeta);
    }
  }

  if (hasAuthCookie) {
    await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    throw new CloudError('登录状态已过期，请重新登录', 401, 'SESSION_EXPIRED');
  }
  throw new CloudError('请先登录灵屿云端账号', 401, 'UNAUTHENTICATED');
}

export async function requireCloudAccount() {
  const jar = await cookies();
  const hasAuthCookie = hasSupabaseAuthCookie(jar.getAll());
  const client = await createCloudClient();
  const resolved = await resolveCloudAccountFromClient(client, { hasAuthCookie });
  return { client: resolved.client, user: resolved.user };
}

export async function requireCloudAccountWithToken(accessToken: string) {
  const trimmed = accessToken.trim();
  if (!trimmed || trimmed.length < 16 || trimmed.length > 8192 || /\s/.test(trimmed)) {
    throw new CloudError('同步凭证无效，请重新授权设备', 401, 'INVALID_TOKEN');
  }
  const client = createCloudTokenClient(trimmed);
  const { data, error } = await client.auth.getUser(trimmed);
  if (error && isTransientCloudAuthError(error)) throw new CloudError('云端登录服务暂不可用', 503, 'AUTH_BACKEND_UNAVAILABLE');
  if (error || !data.user) throw new CloudError('同步凭证无效或已过期，请重新授权设备', 401, 'INVALID_TOKEN');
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
  const zone = resolveDefaultCloudZone();
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await client.from(table).select('revision,state').eq('user_id', user.id).maybeSingle();
    if (error) throw new CloudError('无法读取云端星球，请稍后重试', 503);
    const state: CloudState = data
      ? (data.state as CloudState)
      : (() => {
          const profile = createDefaultProfile();
          // 全新云端账号从账号时区创建当天起算，不把同一台电脑过去 30 天的历史日志倒灌进新号
          profile.planetStartDate = getLogicalDate(new Date(), zone);
          profile.memoryPlanetChecked = true;
          return { profile, zone, devices: {}, manual: {} };
        })();
    if (!state.zone || !isValidTimeZone(state.zone)) {
      state.zone = zone;
    }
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
      const { data: updated, error: updateError } = await client
        .from(table)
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

/**
 * 基于云端账号存档与已授权设备表计算服务端权威绑定证据：
 * - 不凭今日 Token = 0 否认已绑；
 * - 兼容已领养/已有历史/已导入星球码的老档；
 * - 区分仅有已撤销设备且无历史存档的新空号，绝不误拦已有星球。
 */
export function computeCloudBindingEvidence(
  state: CloudState,
  devices: ReadonlyArray<{ revoked_at: string | null; last_used_at?: string | null }>,
): CloudBindingEvidence {
  const activeDevices = devices.filter((d) => !d.revoked_at);
  const activeDeviceCount = activeDevices.length;
  const revokedDeviceCount = devices.filter((d) => Boolean(d.revoked_at)).length;
  const hasActiveDevice = activeDeviceCount > 0;
  const hasRevokedDeviceOnly = !hasActiveDevice && revokedDeviceCount > 0;

  let latestReportMs = -Infinity;
  let lastDeviceReportAt: string | null = null;
  for (const dev of activeDevices) {
    if (!dev.last_used_at) continue;
    const ms = Date.parse(dev.last_used_at);
    if (Number.isFinite(ms) && ms > latestReportMs) {
      latestReportMs = ms;
      lastDeviceReportAt = dev.last_used_at;
    }
  }

  const hasSyncedHistory = Boolean(
    state.profile.lastSyncAt ||
      state.profile.usageInsights ||
      Object.keys(state.devices ?? {}).length > 0 ||
      Object.keys(state.deviceInsights ?? {}).length > 0 ||
      Object.keys(state.profile.days ?? {}).length > 0 ||
      (state.profile.archivedPlanets?.length ?? 0) > 0,
  );
  const hasAdoptedLegacy = Boolean(state.profile.planetNameLocked);

  const sources: CloudBindingEvidenceSource[] = [];
  if (hasActiveDevice) sources.push('active_device');
  if (hasSyncedHistory) sources.push('synced_history');
  if (hasAdoptedLegacy) sources.push('adopted_legacy');

  // 若仅有被撤销的设备且既未领养又无任何同步/历史记录，视为未完成有效绑定
  const hasBinding =
    hasActiveDevice ||
    hasAdoptedLegacy ||
    (hasSyncedHistory &&
      !(
        hasRevokedDeviceOnly &&
        !state.profile.lastSyncAt &&
        Object.keys(state.profile.days ?? {}).length === 0 &&
        (state.profile.archivedPlanets?.length ?? 0) === 0
      ));

  return {
    hasBinding,
    activeDeviceCount,
    lastDeviceReportAt,
    hasRevokedDeviceOnly,
    sources,
  };
}

export async function getCloudPlanet(expectedEmail?: string | null) {
  const { client, user } = await requireCloudAccount();
  if (expectedEmail && user.email?.toLowerCase() !== expectedEmail.toLowerCase()) {
    throw new CloudError('云端账号已切换，请重新核验', 409, 'SESSION_CHANGED');
  }
  const [snapshotWithState, devicesRes] = await Promise.all([
    withCloudStateUsingClient(client, user, (state) => ({
      snapshot: buildPlanetSnapshot(state.profile, new Date(), state.zone),
      state,
    })),
    client
      .from(devicesTable)
      .select('revoked_at,last_used_at')
      .eq('user_id', user.id)
      .then((r) => (r.error ? [] : (r.data ?? []))),
  ]);
  const bindingEvidence = computeCloudBindingEvidence(
    snapshotWithState.state,
    devicesRes as Array<{ revoked_at: string | null; last_used_at?: string | null }>,
  );
  return {
    owner: user.id,
    snapshot: { ...snapshotWithState.snapshot, bindingEvidence },
  };
}

/**
 * 规范化云端设备标识：
 * - 同一台机器上的桌面采集（machine:<12hex>）、Harness 运行时（machine:<12hex>）、
 *   sync-script 直传（m-<12hex>）与星球码回执（key:<12hex>）全部收敛到同一规范键 `machine:<12hex>`，彻底消除同机双计；
 * - 其他自定义或旧版随机 ID 原样保留（`bridge:<id>` 或原 UUID），绝不对未知旧档做猜测清改。
 */
export function canonicalizeCloudDeviceId(raw: unknown): string {
  if (typeof raw !== 'string') return 'bridge:local-cli';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, '');
  if (cleaned.length < 4 || cleaned.length > 64) return 'bridge:local-cli';

  const unwrapped = cleaned.startsWith('bridge:') ? cleaned.slice(7) : cleaned;
  const machineMatch = /^(?:machine:|key:|m-)([0-9a-f]{12})$/i.exec(unwrapped);
  if (machineMatch) {
    return `machine:${machineMatch[1]!.toLowerCase()}`;
  }
  if (/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(unwrapped)) {
    return unwrapped.toLowerCase();
  }
  return cleaned.startsWith('bridge:') ? cleaned : `bridge:${cleaned}`;
}

export function sanitizeBridgeDeviceId(raw: unknown): string {
  return canonicalizeCloudDeviceId(raw);
}

export function getInstallationId(): string {
  return canonicalizeCloudDeviceId(computeStableMachineDeviceId());
}

/**
 * 仅对可数学证明指向同一台机器（完全相同的 12 位 machineHash）的历史别名键进行无损归并；
 * 绝不猜测或修改任何随机 UUID、bridge:harness-* 或其他未知旧键。
 */
function coalesceProvableMachineAliases(state: CloudState, canonicalId: string): void {
  const m = /^machine:([0-9a-f]{12})$/.exec(canonicalId);
  if (!m) return;
  const hash = m[1]!;
  const aliasKeys = [
    `bridge:machine:${hash}`,
    `bridge:key:${hash}`,
    `bridge:m-${hash}`,
    `key:${hash}`,
    `m-${hash}`,
  ];

  // 1. 正式小时桶
  for (const alias of aliasKeys) {
    const oldHours = state.devices[alias];
    if (!oldHours) continue;
    const target = (state.devices[canonicalId] ??= {});
    for (const [k, v] of Object.entries(oldHours)) {
      if (Number.isFinite(v) && v > 0) {
        target[k] = Math.min(HOURLY_HARD_CAP, Math.max(target[k] ?? 0, Math.round(v)));
      }
    }
    delete state.devices[alias];
  }

  // 2. 历史小时桶池
  if (state.deviceHistory) {
    for (const alias of aliasKeys) {
      const oldHist = state.deviceHistory[alias];
      if (!oldHist) continue;
      const target = (state.deviceHistory[canonicalId] ??= {});
      for (const [k, v] of Object.entries(oldHist)) {
        if (Number.isFinite(v) && v > 0) {
          target[k] = Math.min(HOURLY_HARD_CAP, Math.max(target[k] ?? 0, Math.round(v)));
        }
      }
      delete state.deviceHistory[alias];
    }
  }

  // 3. 诊断快照
  if (state.deviceInsights) {
    for (const alias of aliasKeys) {
      const oldIns = state.deviceInsights[alias];
      if (!oldIns) continue;
      const cur = state.deviceInsights[canonicalId];
      if (!cur || Date.parse(oldIns.updatedAt) > Date.parse(cur.updatedAt)) {
        state.deviceInsights[canonicalId] = { ...oldIns, deviceId: canonicalId };
      }
      delete state.deviceInsights[alias];
    }
  }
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

export function sanitizeUsageInsights(raw: unknown, now: Date, timeZone?: string): UsageInsightsSummary | null {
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
    windowDays: Math.max(1, Math.min(90, Math.round(num(rec.windowDays) || 30))),
    todayLogicalDate:
      typeof rec.todayLogicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.todayLogicalDate)
        ? rec.todayLogicalDate
        : getLogicalDate(now, timeZone),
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

function roundUsd4(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}

/**
 * 多设备诊断汇总：
 * - 按设备隔离后在同一逻辑日合并输入/输出/缓存写入/缓存读取/请求数/24 小时分布/来源工具与模型；
 * - 严格保留 cacheReadReportedEntries 与 cacheReadMissingEntries，绝不把缺失字段误报为 0% 缓存命中；
 * - 仅合并 todayLogicalDate === currentLogicalDate 的今日字段，跨 04:00 过日绝无昨日污染；
 * - 仅合并活跃设备集合，撤销设备清理后立即可见无历史污染。
 */
export function mergeDeviceUsageInsights(
  deviceInsights: Record<string, DeviceInsightsSnapshot> | undefined,
  currentLogicalDate: string,
  now: Date,
): UsageInsightsSummary | null {
  if (!deviceInsights) return null;
  const nowMs = now.getTime();
  const maxAgeMs = 60 * 86_400_000;
  const activeSnapshots: DeviceInsightsSnapshot[] = [];

  for (const [devId, entry] of Object.entries(deviceInsights)) {
    if (!entry || !entry.insights) {
      delete deviceInsights[devId];
      continue;
    }
    const updatedMs = Date.parse(entry.updatedAt || entry.insights.updatedAt);
    if (Number.isFinite(updatedMs) && nowMs - updatedMs > maxAgeMs) {
      delete deviceInsights[devId];
      continue;
    }
    activeSnapshots.push(entry);
  }

  if (activeSnapshots.length === 0) return null;

  let windowDays = 30;
  let todayEffectiveTokens = 0;
  let todayInputTokens = 0;
  let todayOutputTokens = 0;
  let todayCacheCreationTokens = 0;
  let todayCacheReadTokens = 0;
  let todayEstimatedUsd = 0;
  let todayCacheSavedUsd = 0;
  let todayRequestsCount = 0;
  let todayCacheReadReportedEntries = 0;
  let todayCacheReadMissingEntries = 0;
  let burnRatePerMin = 0;
  let todayActiveMinutes = 0;
  let yesterdaySameTimeSum = 0;
  let hasYesterdayBaseline = false;

  let totalEffectiveTokens = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheCreationTokens = 0;
  let totalCacheReadTokens = 0;
  let totalEstimatedUsd = 0;
  let totalCacheSavedUsd = 0;
  let requestsCount = 0;
  let cacheReadReportedEntries = 0;
  let cacheReadMissingEntries = 0;
  let hourlyBaselineAvg = 0;

  const hourlyToday = Array.from({ length: 24 }, () => 0);
  const hourlyAvg30d = Array.from({ length: 24 }, () => 0);
  const toolMap = new Map<CollectorToolId, ToolUsageBreakdown>();
  const modelMap = new Map<string, ModelUsageBreakdown>();
  const detectedSet = new Set<CollectorToolId>();

  for (const snap of activeSnapshots) {
    const ins = snap.insights;
    if (ins.windowDays > windowDays) windowDays = ins.windowDays;

    const isSameLogicalDay = ins.todayLogicalDate === currentLogicalDate;
    const updatedMs = Date.parse(snap.updatedAt || ins.updatedAt);
    const isFreshBurnRate = Number.isFinite(updatedMs) && nowMs - updatedMs <= 65 * 60 * 1000;

    if (isSameLogicalDay) {
      todayEffectiveTokens += Math.max(0, ins.todayEffectiveTokens || 0);
      todayInputTokens += Math.max(0, ins.todayInputTokens ?? 0);
      todayOutputTokens += Math.max(0, ins.todayOutputTokens ?? 0);
      todayCacheCreationTokens += Math.max(0, ins.todayCacheCreationTokens ?? 0);
      todayCacheReadTokens += Math.max(0, ins.todayCacheReadTokens || 0);
      todayEstimatedUsd += Math.max(0, ins.todayEstimatedUsd || 0);
      todayCacheSavedUsd += Math.max(0, ins.todayCacheSavedUsd ?? 0);
      todayRequestsCount += Math.max(0, ins.todayRequestsCount ?? 0);
      todayCacheReadReportedEntries += Math.max(0, ins.todayCacheReadReportedEntries ?? 0);
      todayCacheReadMissingEntries += Math.max(0, ins.todayCacheReadMissingEntries ?? 0);
      todayActiveMinutes = Math.min(1440, todayActiveMinutes + Math.max(0, ins.todayActiveMinutes || 0));
      if (isFreshBurnRate) {
        burnRatePerMin += Math.max(0, ins.burnRatePerMin || 0);
      }
      if (Array.isArray(ins.hourlyToday) && ins.hourlyToday.length === 24) {
        for (let h = 0; h < 24; h++) {
          hourlyToday[h] = Math.min(HOURLY_HARD_CAP, hourlyToday[h]! + Math.max(0, ins.hourlyToday[h] ?? 0));
        }
      }
      if (typeof ins.yesterdaySameTimeEffectiveTokens === 'number' && Number.isFinite(ins.yesterdaySameTimeEffectiveTokens)) {
        hasYesterdayBaseline = true;
        yesterdaySameTimeSum += Math.max(0, ins.yesterdaySameTimeEffectiveTokens);
      }
    }

    totalEffectiveTokens += Math.max(0, ins.totalEffectiveTokens || 0);
    totalInputTokens += Math.max(0, ins.totalInputTokens ?? 0);
    totalOutputTokens += Math.max(0, ins.totalOutputTokens ?? 0);
    totalCacheCreationTokens += Math.max(0, ins.totalCacheCreationTokens ?? 0);
    totalCacheReadTokens += Math.max(0, ins.totalCacheReadTokens || 0);
    totalEstimatedUsd += Math.max(0, ins.totalEstimatedUsd || 0);
    totalCacheSavedUsd += Math.max(0, ins.totalCacheSavedUsd ?? 0);
    requestsCount += Math.max(0, ins.requestsCount ?? 0);
    cacheReadReportedEntries += Math.max(0, ins.cacheReadReportedEntries ?? 0);
    cacheReadMissingEntries += Math.max(0, ins.cacheReadMissingEntries ?? 0);
    hourlyBaselineAvg += Math.max(0, ins.hourlyBaselineAvg ?? 0);

    if (Array.isArray(ins.hourlyAvg30d) && ins.hourlyAvg30d.length === 24) {
      for (let h = 0; h < 24; h++) {
        hourlyAvg30d[h] = Math.min(HOURLY_HARD_CAP, hourlyAvg30d[h]! + Math.max(0, ins.hourlyAvg30d[h] ?? 0));
      }
    }

    for (const t of ins.detectedTools ?? []) {
      if (KNOWN_TOOL_IDS.has(t)) detectedSet.add(t);
    }

    for (const row of ins.byTool ?? []) {
      if (!KNOWN_TOOL_IDS.has(row.tool)) continue;
      detectedSet.add(row.tool);
      const prev = toolMap.get(row.tool);
      if (prev) {
        prev.effectiveTokens += Math.max(0, row.effectiveTokens || 0);
        prev.cacheReadTokens += Math.max(0, row.cacheReadTokens || 0);
        prev.estimatedUsd = roundUsd4(prev.estimatedUsd + Math.max(0, row.estimatedUsd || 0));
        prev.entriesCount += Math.max(0, row.entriesCount || 0);
        prev.cacheReadReportedEntries = (prev.cacheReadReportedEntries ?? 0) + Math.max(0, row.cacheReadReportedEntries ?? 0);
        prev.cacheReadMissingEntries = (prev.cacheReadMissingEntries ?? 0) + Math.max(0, row.cacheReadMissingEntries ?? 0);
      } else {
        toolMap.set(row.tool, {
          tool: row.tool,
          effectiveTokens: Math.max(0, row.effectiveTokens || 0),
          cacheReadTokens: Math.max(0, row.cacheReadTokens || 0),
          estimatedUsd: roundUsd4(Math.max(0, row.estimatedUsd || 0)),
          entriesCount: Math.max(0, row.entriesCount || 0),
          cacheReadReportedEntries: Math.max(0, row.cacheReadReportedEntries ?? 0),
          cacheReadMissingEntries: Math.max(0, row.cacheReadMissingEntries ?? 0),
        });
      }
    }

    for (const row of ins.byModel ?? []) {
      const fam = row.modelFamily.trim().slice(0, 32);
      if (!fam) continue;
      const prev = modelMap.get(fam);
      if (prev) {
        prev.effectiveTokens += Math.max(0, row.effectiveTokens || 0);
        prev.cacheReadTokens += Math.max(0, row.cacheReadTokens || 0);
        prev.estimatedUsd = roundUsd4(prev.estimatedUsd + Math.max(0, row.estimatedUsd || 0));
        prev.entriesCount += Math.max(0, row.entriesCount || 0);
      } else {
        modelMap.set(fam, {
          modelFamily: fam,
          effectiveTokens: Math.max(0, row.effectiveTokens || 0),
          cacheReadTokens: Math.max(0, row.cacheReadTokens || 0),
          estimatedUsd: roundUsd4(Math.max(0, row.estimatedUsd || 0)),
          entriesCount: Math.max(0, row.entriesCount || 0),
        });
      }
    }
  }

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
    hasYesterdayBaseline && yesterdaySameTimeSum > 0
      ? Math.round(((todayEffectiveTokens - yesterdaySameTimeSum) / yesterdaySameTimeSum) * 100)
      : null;

  const byTool = [...toolMap.values()].sort(
    (a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens,
  );
  const byModel = [...modelMap.values()].sort(
    (a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens,
  );

  return {
    updatedAt: now.toISOString(),
    windowDays,
    todayLogicalDate: currentLogicalDate,
    todayEffectiveTokens,
    todayInputTokens,
    todayOutputTokens,
    todayCacheCreationTokens,
    todayCacheReadTokens,
    todayEstimatedUsd: roundUsd4(todayEstimatedUsd),
    todayCacheSavedUsd: roundUsd4(todayCacheSavedUsd),
    todayRequestsCount,
    todayAvgTokensPerRequest:
      todayRequestsCount > 0 ? Math.round(todayEffectiveTokens / todayRequestsCount) : 0,
    totalEffectiveTokens,
    totalInputTokens,
    totalOutputTokens,
    totalCacheCreationTokens,
    totalCacheReadTokens,
    totalEstimatedUsd: roundUsd4(totalEstimatedUsd),
    totalCacheSavedUsd: roundUsd4(totalCacheSavedUsd),
    requestsCount,
    avgTokensPerRequest: requestsCount > 0 ? Math.round(totalEffectiveTokens / requestsCount) : 0,
    cacheReadReportedEntries,
    cacheReadMissingEntries,
    todayCacheReadReportedEntries,
    todayCacheReadMissingEntries,
    burnRatePerMin,
    todayActiveMinutes,
    hourlyToday,
    hourlyAvg30d,
    hourlyBaselineAvg,
    busiestHour,
    todayActiveHours,
    yesterdaySameTimeEffectiveTokens: hasYesterdayBaseline ? yesterdaySameTimeSum : null,
    todayVsYesterdayPct,
    byTool,
    byModel,
    detectedTools: [...detectedSet],
  };
}

/**
 * 撤销某台设备后立即清理其诊断快照并重算聚合摘要，杜绝已撤销设备继续污染诊断面板
 */
export function removeDeviceDiagnosticsFromCloudState(
  state: CloudState,
  rawDeviceId: string,
  now = new Date(),
): void {
  const canonicalId = canonicalizeCloudDeviceId(rawDeviceId);
  if (state.deviceInsights) {
    delete state.deviceInsights[canonicalId];
    delete state.deviceInsights[rawDeviceId];
  }
  const zone = state.zone || resolveDefaultCloudZone();
  const today = getLogicalDate(now, zone);
  state.profile.usageInsights = mergeDeviceUsageInsights(state.deviceInsights, today, now);
}

/**
 * 清理回忆星已锻造/已跳过后的全部云端历史池字段
 */
export function clearCloudMemoryHistoryPool(state: CloudState): void {
  delete state.deviceHistory;
  delete state.legacyHistoryBuckets;
  delete state.profile.bridgePastBuckets;
}

function materializeMergedHistoryBuckets(
  state: CloudState,
  today: string,
  oldestHistory: string,
  archived: ReadonlySet<string>,
): IncomingHourlyBucket[] {
  const allKeys = new Set<string>();

  if (state.legacyHistoryBuckets) {
    for (const key of Object.keys(state.legacyHistoryBuckets)) {
      const date = key.slice(0, 10);
      if (date >= today || date < oldestHistory || archived.has(date)) {
        delete state.legacyHistoryBuckets[key];
      } else {
        allKeys.add(key);
      }
    }
    if (Object.keys(state.legacyHistoryBuckets).length === 0) {
      delete state.legacyHistoryBuckets;
    }
  }

  if (state.deviceHistory) {
    for (const [devId, hours] of Object.entries(state.deviceHistory)) {
      for (const key of Object.keys(hours)) {
        const date = key.slice(0, 10);
        if (date >= today || date < oldestHistory || archived.has(date)) {
          delete hours[key];
        } else {
          allKeys.add(key);
        }
      }
      if (Object.keys(hours).length === 0) {
        delete state.deviceHistory[devId];
      }
    }
  }

  const out: IncomingHourlyBucket[] = [];
  for (const key of [...allKeys].sort()) {
    const [logicalDate, hourStr] = key.split('#');
    const hour = Number(hourStr);
    if (!logicalDate || !Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    let deviceSum = 0;
    if (state.deviceHistory) {
      for (const hours of Object.values(state.deviceHistory)) {
        deviceSum += hours[key] ?? 0;
      }
    }
    const legacyVal = state.legacyHistoryBuckets?.[key] ?? 0;
    // 兼容旧档未分设备历史快照：若旧档已有 5400 且未重传则保留 5400；双设备分传 5400+2500=7900 时自动取 7900 且单小时封顶 20M
    const tokens = Math.min(HOURLY_HARD_CAP, Math.max(legacyVal, deviceSum));
    if (tokens > 0) {
      out.push({ logicalDate, hour, tokens });
    }
  }
  return out;
}

export function mergeCloudUsage(
  state: CloudState,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  source: { installationId: string } | { manualMode: 'add' | 'set' },
  now: Date,
  options: { formalFloorDate?: string | null } = {},
) {
  const isManual = 'manualMode' in source;
  const zone = state.zone || resolveDefaultCloudZone();
  const installationId = isManual ? '' : canonicalizeCloudDeviceId(source.installationId);
  if (!isManual) {
    coalesceProvableMachineAliases(state, installationId);
  }
  const totals = isManual ? state.manual : (state.devices[installationId] ??= {});
  const today = getLogicalDate(now, zone);
  const oldest = shiftCalendarDate(today, -91);
  const archived = new Set(state.profile.archivedDates ?? []);
  const formalFloor = options.formalFloorDate ?? state.profile.planetStartDate ?? null;
  const combined: IncomingHourlyBucket[] = [];
  const acceptedKeys: string[] = [];
  const rejectedKeys: UsageSyncRejection[] = [];

  for (const { logicalDate, hour, tokens } of buckets) {
    const key = `${logicalDate}#${hour}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logicalDate) || !Number.isInteger(hour) || hour < 0 || hour > 23) {
      rejectedKeys.push({ key, reason: 'invalid' });
      continue;
    }
    if (logicalDate > today) {
      rejectedKeys.push({ key, reason: 'future' });
      continue;
    }
    if (archived.has(logicalDate)) {
      rejectedKeys.push({ key, reason: 'archived' });
      continue;
    }
    if (logicalDate < oldest || (formalFloor && logicalDate < formalFloor)) {
      rejectedKeys.push({ key, reason: 'before_start' });
      continue;
    }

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
    acceptedKeys.push(key);
  }

  const result = applyHourlyUsage(state.profile, combined, {
    now,
    timeZone: zone,
    source: isManual ? 'manual' : 'collector',
    deferUntilAdopted: true,
  });
  const consumedDates = new Set(state.profile.archivedDates ?? []);
  for (const hours of [state.manual, ...Object.values(state.devices)]) {
    for (const key of Object.keys(hours)) {
      const date = key.slice(0, 10);
      if (consumedDates.has(date)) delete hours[key];
    }
  }
  return {
    ...result,
    acceptedKeys,
    rejectedKeys,
  };
}

export function applyBridgePayloadToCloudState(
  state: CloudState,
  accountId: string,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights: unknown,
  options: {
    deviceId?: string;
    now?: Date;
    historyBuckets?: ReadonlyArray<IncomingHourlyBucket>;
    /** 服务端可信绑定起始逻辑日（来自 cloud_collector_devices.binding_logical_date） */
    trustedBindingStartDate?: string | null;
  } = {},
) {
  const now = options.now ?? new Date();
  const zone = state.zone || resolveDefaultCloudZone();
  if (!state.zone) state.zone = zone;
  const today = getLogicalDate(now, zone);
  const installationId = canonicalizeCloudDeviceId(options.deviceId);
  coalesceProvableMachineAliases(state, installationId);

  const sanitizedBuckets = sanitizeIncomingBuckets(buckets);
  const hasExplicitHistoryField = Array.isArray(options.historyBuckets);
  const sanitizedHistoryBuckets = hasExplicitHistoryField ? sanitizeIncomingBuckets(options.historyBuckets!) : [];
  const sanitizedInsights = sanitizeUsageInsights(usageInsights, now, zone);
  const trustedBindDate =
    typeof options.trustedBindingStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(options.trustedBindingStartDate)
      ? options.trustedBindingStartDate
      : null;

  state.profile.lastSyncAt = now.toISOString();

  // 1. 服务端可信水位线策略：
  // - 绑定设备首次上报（即便断网跨过 04:00）：严格尊重已建立的 planetStartDate 与可信 binding_logical_date，绝不擅自前推到 today 吞掉昨日正式桶！
  // - 同时用 formalFloor = max(planetStartDate, trustedBindDate) 防止首采过去 30 天历史混入第 1 颗正式新星；
  // - 未传可信绑定起始日的旧版全量脚本（未拆分 historyBuckets）：沿用保护，未破土未领养时仍守住 today 防止历史倒灌。
  if (trustedBindDate) {
    if (!state.profile.planetStartDate) {
      state.profile.planetStartDate = trustedBindDate <= today ? trustedBindDate : today;
    }
  } else if (!state.profile.planetStartDate) {
    state.profile.planetStartDate = today;
  } else if (
    !hasExplicitHistoryField &&
    Object.keys(state.profile.days).length === 0 &&
    !state.profile.planetNameLocked &&
    state.profile.planetStartDate < today
  ) {
    state.profile.planetStartDate = today;
  }

  const formalFloorDate =
    trustedBindDate && state.profile.planetStartDate
      ? (state.profile.planetStartDate > trustedBindDate ? state.profile.planetStartDate : trustedBindDate)
      : (state.profile.planetStartDate ?? today);

  // 2. 多设备回忆星历史池（不同设备同小时累加至 20M、同设备重试幂等、已归档/已跳过严格保护、兼容旧档快照）
  const memoryClosed =
    Boolean(state.profile.memoryPlanetOfferDismissed) ||
    state.profile.archivedPlanets.some((p) => p.isMemoryPlanet);
  const oldestHistory = shiftCalendarDate(today, -61);
  const archived = new Set(state.profile.archivedDates ?? []);
  const acceptedHistoryKeys: string[] = [];
  const rejectedHistoryKeys: UsageSyncRejection[] = [];

  if (memoryClosed) {
    for (const b of sanitizedHistoryBuckets) {
      rejectedHistoryKeys.push({ key: `${b.logicalDate}#${b.hour}`, reason: 'memory_closed' });
    }
    clearCloudMemoryHistoryPool(state);
  } else {
    // 兼容旧档未分设备的 bridgePastBuckets：首次迁移进 legacyHistoryBuckets，绝不丢旧数据也不猜测设备归属
    if (!state.deviceHistory && Array.isArray(state.profile.bridgePastBuckets) && state.profile.bridgePastBuckets.length > 0) {
      const legacy: HourlyTotals = {};
      for (const existing of state.profile.bridgePastBuckets) {
        if (existing.logicalDate < today && existing.logicalDate >= oldestHistory && !archived.has(existing.logicalDate)) {
          const k = `${existing.logicalDate}#${existing.hour}`;
          legacy[k] = Math.min(HOURLY_HARD_CAP, Math.max(legacy[k] ?? 0, Math.round(existing.tokens)));
        }
      }
      if (Object.keys(legacy).length > 0) {
        state.legacyHistoryBuckets = legacy;
      }
    }

    state.deviceHistory ??= {};
    const devHist = (state.deviceHistory[installationId] ??= {});

    // 显式 historyBuckets 逐条核验并记录回执
    for (const b of sanitizedHistoryBuckets) {
      const key = `${b.logicalDate}#${b.hour}`;
      if (b.logicalDate >= today) {
        rejectedHistoryKeys.push({ key, reason: 'not_past' });
        continue;
      }
      if (b.logicalDate < oldestHistory) {
        rejectedHistoryKeys.push({ key, reason: 'too_old' });
        continue;
      }
      if (archived.has(b.logicalDate)) {
        rejectedHistoryKeys.push({ key, reason: 'archived' });
        continue;
      }
      // 同设备重试幂等（max），不累加；不同设备分别存于 deviceHistory[devId] 并在物化时求和
      devHist[key] = Math.min(HOURLY_HARD_CAP, Math.max(devHist[key] ?? 0, b.tokens));
      acceptedHistoryKeys.push(key);
    }

    // 兼容未拆分 historyBuckets 的旧客户端：早于 formalFloorDate 且早于 today 的历史桶同样进入本设备历史池
    if (!hasExplicitHistoryField) {
      for (const b of sanitizedBuckets) {
        if (b.logicalDate < today && b.logicalDate < formalFloorDate && b.logicalDate >= oldestHistory && !archived.has(b.logicalDate)) {
          const key = `${b.logicalDate}#${b.hour}`;
          devHist[key] = Math.min(HOURLY_HARD_CAP, Math.max(devHist[key] ?? 0, b.tokens));
        }
      }
    }

    state.profile.bridgePastBuckets = materializeMergedHistoryBuckets(state, today, oldestHistory, archived);
  }

  // 3. 多设备诊断合并（按设备存储快照并按同一逻辑日汇总，支持仅 cache 或诊断变化时更新）
  let insightsUpdated = false;
  if (sanitizedInsights) {
    state.deviceInsights ??= {};
    state.deviceInsights[installationId] = {
      deviceId: installationId,
      updatedAt: now.toISOString(),
      insights: sanitizedInsights,
    };
    state.profile.usageInsights = mergeDeviceUsageInsights(state.deviceInsights, today, now);
    insightsUpdated = true;
  } else if (state.deviceInsights && Object.keys(state.deviceInsights).length > 0) {
    // 无新诊断载荷时仍按当前逻辑日刷新一次投影，确保跨 04:00 自动剥离昨日 today 统计
    state.profile.usageInsights = mergeDeviceUsageInsights(state.deviceInsights, today, now);
  }

  // 4. 合并正式小时桶（单小时 20M 上限、同设备幂等、跨设备叠加、未领养延迟点亮）
  const merged = mergeCloudUsage(state, sanitizedBuckets, { installationId }, now, { formalFloorDate });

  const receipt: UsageSyncReceipt = {
    accountZone: zone,
    deviceId: installationId,
    planetStartDate: state.profile.planetStartDate ?? null,
    trustedBindingStartDate: trustedBindDate,
    acceptedFormalKeys: merged.acceptedKeys,
    rejectedFormalKeys: merged.rejectedKeys,
    acceptedHistoryKeys,
    rejectedHistoryKeys,
    insightsUpdated,
  };

  return {
    accountId,
    updatedAt: state.profile.lastSyncAt,
    receipt,
    snapshot: merged.snapshot,
    newlyLitCount: merged.newlyLitCount,
    updatedDates: merged.updatedDates,
    skippedArchivedCount: merged.skippedArchivedCount,
    memoryPlanetCreated: merged.memoryPlanetCreated,
  };
}

export function syncCloudUsage(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: UsageInsightsSummary | null,
) {
  const now = new Date();
  const installationId = getInstallationId();
  return withCloudState(
    (state, accountId) =>
      applyBridgePayloadToCloudState(state, accountId, buckets, usageInsights ?? null, {
        deviceId: installationId,
        now,
      }),
    true,
    { requireSameZone: true },
  );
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
  if (isDeviceAccessToken(accessToken)) {
    return syncCloudUsageWithDeviceToken(accessToken, buckets, usageInsights, options);
  }
  const { client, user } = await requireCloudAccountWithToken(accessToken);
  return withCloudStateUsingClient(
    client,
    user,
    (state, accountId) => applyBridgePayloadToCloudState(state, accountId, buckets, usageInsights, options),
    true,
    { requireSameZone: false },
  );
}

/**
 * 使用设备级受限凭证（lyd_at_*，scope=usage:write）上传用量：
 * - 不依赖用户网页登录态或 Supabase 1 小时 JWT；
 * - 严格校验未撤销与未过期，明确区分 DEVICE_REVOKED / TOKEN_EXPIRED / INVALID_TOKEN；
 * - 读取服务端可信 binding_logical_date 与 account_zone，断网跨 04:00 绝不丢失正式桶；
 * - 数据库层 RPC 强约束最小权限，无法改写星名/种子/封存/手工记录/时区。
 */
export async function syncCloudUsageWithDeviceToken(
  accessToken: string,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: unknown,
  options: { deviceId?: string; now?: Date; historyBuckets?: ReadonlyArray<IncomingHourlyBucket> } = {},
) {
  const trimmed = accessToken.trim();
  const deviceId = canonicalizeCloudDeviceId(options.deviceId);
  if (!isDeviceAccessToken(trimmed) || !options.deviceId) {
    throw new CloudError('设备同步凭证无效，请重新绑定设备', 401, 'INVALID_TOKEN');
  }
  const accessHash = sha256Hex(trimmed);
  const client = createCloudAnonClient();
  const now = options.now ?? new Date();

  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: readRes, error: readErr } = await client.rpc('lingyu_device_read_usage_state', {
      p_device_id: deviceId,
      p_access_hash: accessHash,
    });
    if (readErr) {
      throw new CloudError('无法读取云端同步状态，请稍后重试', 503);
    }
    const payload = (readRes ?? {}) as {
      status?: string;
      user_id?: string;
      device_id?: string;
      binding_logical_date?: string;
      account_zone?: string;
      exists?: boolean;
      revision?: number | null;
      state?: CloudState | null;
    };

    if (payload.status === 'revoked') {
      throw new CloudError('该设备授权已被撤销，请在灵屿网页重新授权', 401, 'DEVICE_REVOKED');
    }
    if (payload.status === 'expired') {
      throw new CloudError('设备短期凭证已过期，请使用 refresh 续期', 401, 'TOKEN_EXPIRED');
    }
    if (payload.status !== 'ok' || !payload.user_id) {
      throw new CloudError('设备同步凭证无效，请重新授权', 401, 'INVALID_TOKEN');
    }

    const accountZone =
      payload.account_zone && isValidTimeZone(payload.account_zone)
        ? payload.account_zone
        : resolveDefaultCloudZone();
    const bindingDate = payload.binding_logical_date ?? getLogicalDate(now, accountZone);

    const state: CloudState = payload.exists && payload.state
      ? (payload.state as CloudState)
      : (() => {
          const profile = createDefaultProfile();
          profile.planetStartDate = bindingDate;
          profile.memoryPlanetChecked = true;
          return { profile, zone: accountZone, devices: {}, manual: {} };
        })();
    if (!state.zone || !isValidTimeZone(state.zone)) {
      state.zone = accountZone;
    }

    const result = applyBridgePayloadToCloudState(state, payload.user_id, buckets, usageInsights, {
      deviceId: payload.device_id ?? deviceId,
      now,
      historyBuckets: options.historyBuckets,
      trustedBindingStartDate: bindingDate,
    });

    const { data: commitRes, error: commitErr } = await client.rpc('lingyu_device_commit_usage_state', {
      p_device_id: deviceId,
      p_access_hash: accessHash,
      p_expected_revision: payload.exists ? payload.revision : null,
      p_next_state: state,
    });
    if (commitErr) {
      throw new CloudError('无法保存云端同步数据，请稍后重试', 503);
    }
    const commitPayload = (commitRes ?? {}) as { status?: string };
    if (commitPayload.status === 'ok') {
      return result;
    }
    if (commitPayload.status === 'conflict') {
      continue;
    }
    if (commitPayload.status === 'revoked') {
      throw new CloudError('该设备授权已被撤销，请在灵屿网页重新授权', 401, 'DEVICE_REVOKED');
    }
    if (commitPayload.status === 'expired') {
      throw new CloudError('设备短期凭证已过期，请使用 refresh 续期', 401, 'TOKEN_EXPIRED');
    }
    throw new CloudError('设备同步凭证无效，请重新授权', 401, 'INVALID_TOKEN');
  }
  throw new CloudError('另一台设备正在同步，请重试', 409);
}

/**
 * 列出当前登录云端账号的所有已授权采集设备（仅返回安全元信息，绝不返回凭证哈希）
 */
export async function listCloudCollectorDevices(): Promise<CloudCollectorDeviceInfo[]> {
  const { client, user } = await requireCloudAccount();
  const { data, error } = await client
    .from(devicesTable)
    .select('device_id,device_label,binding_logical_date,account_zone,scope,created_at,last_used_at,last_refreshed_at,revoked_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    // 兼容尚未执行 0004 迁移的环境，避免阻断其他设置界面
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw new CloudError('无法读取已绑定设备列表', 503);
  }
  return (data ?? []).map((row) => ({
    deviceId: String(row.device_id),
    deviceLabel: String(row.device_label || ''),
    bindingLogicalDate: String(row.binding_logical_date),
    accountZone: String(row.account_zone || 'Asia/Shanghai'),
    scope: String(row.scope || 'usage:write'),
    createdAt: String(row.created_at),
    lastUsedAt: row.last_used_at ? String(row.last_used_at) : null,
    lastRefreshedAt: row.last_refreshed_at ? String(row.last_refreshed_at) : null,
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    status: row.revoked_at ? 'revoked' : 'active',
  }));
}

/**
 * 为已登录网页账号生成一次性短效配对码（10 分钟有效，消费一次即失效，不含任何网页登录凭证）
 */
export async function createCloudCollectorPairing(options: { now?: Date; ttlSeconds?: number } = {}) {
  const { client, user } = await requireCloudAccount();
  const now = options.now ?? new Date();
  const accountZone = await withCloudStateUsingClient(client, user, (state) => state.zone, false);
  const bindingLogicalDate = getLogicalDate(now, accountZone);
  const ttlSec = Math.max(60, Math.min(1800, options.ttlSeconds ?? 600));
  const expiresAt = new Date(now.getTime() + ttlSec * 1000).toISOString();
  const pairCode = generateDevicePairCode();

  const { error } = await client.from(pairingsTable).insert({
    code_hash: sha256Hex(pairCode),
    user_id: user.id,
    binding_logical_date: bindingLogicalDate,
    account_zone: accountZone,
    expires_at: expiresAt,
  });
  if (error) {
    throw new CloudError('无法创建一次性设备配对码，请稍后重试', 503);
  }
  return {
    pairCode,
    expiresAt,
    bindingLogicalDate,
    accountZone,
    scope: 'usage:write' as const,
  };
}

/**
 * 已登录会话直接为本机（如 Electron 桌面端）签发一次性的设备级受限凭证（usage:write）
 */
export async function issueCloudDeviceCredential(options: {
  deviceId?: string;
  deviceLabel?: string;
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
  now?: Date;
} = {}): Promise<IssuedDeviceCredential> {
  const { client, user } = await requireCloudAccount();
  const now = options.now ?? new Date();
  const accountZone = await withCloudStateUsingClient(client, user, (state) => state.zone, false);
  const bindingLogicalDate = getLogicalDate(now, accountZone);
  const deviceId = canonicalizeCloudDeviceId(options.deviceId ?? getInstallationId());
  const deviceLabel = (options.deviceLabel ?? '').trim().slice(0, 64);

  const accessToken = generateDeviceAccessToken();
  const refreshToken = generateDeviceRefreshToken();
  const accessExpiresAt = new Date(now.getTime() + resolveDeviceAccessTtlSeconds(options.accessTtlSeconds) * 1000).toISOString();
  const refreshExpiresAt = new Date(now.getTime() + resolveDeviceRefreshTtlSeconds(options.refreshTtlSeconds) * 1000).toISOString();

  // 若该设备此前已绑定且未撤销，保留更早的 binding_logical_date（断网跨日不丢旧正式桶）
  const { data: existing } = await client
    .from(devicesTable)
    .select('binding_logical_date,revoked_at,device_label')
    .eq('user_id', user.id)
    .eq('device_id', deviceId)
    .maybeSingle();

  const effectiveBindDate =
    existing && !existing.revoked_at && typeof existing.binding_logical_date === 'string' && existing.binding_logical_date < bindingLogicalDate
      ? existing.binding_logical_date
      : bindingLogicalDate;
  const effectiveLabel = deviceLabel || (typeof existing?.device_label === 'string' ? existing.device_label : '');

  const { error } = await client.from(devicesTable).upsert(
    {
      user_id: user.id,
      device_id: deviceId,
      device_label: effectiveLabel,
      binding_logical_date: effectiveBindDate,
      account_zone: accountZone,
      scope: 'usage:write',
      access_token_hash: sha256Hex(accessToken),
      access_expires_at: accessExpiresAt,
      refresh_token_hash: sha256Hex(refreshToken),
      refresh_expires_at: refreshExpiresAt,
      previous_refresh_token_hash: null,
      previous_refresh_grace_until: null,
      revoked_at: null,
    },
    { onConflict: 'user_id,device_id' },
  );

  if (error) {
    throw new CloudError('无法签发设备采集凭证，请稍后重试', 503);
  }

  return {
    deviceId,
    deviceLabel: effectiveLabel,
    accessToken,
    accessExpiresAt,
    refreshToken,
    refreshExpiresAt,
    bindingLogicalDate: effectiveBindDate,
    accountZone,
    scope: 'usage:write',
  };
}

/**
 * 采集器用一次性配对码兑换设备级 usage:write 凭证（无需网页会话）
 */
export async function exchangeCloudCollectorPairCode(input: {
  pairCode: string;
  deviceId: string;
  deviceLabel?: string;
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
  now?: Date;
}): Promise<IssuedDeviceCredential> {
  const pairCode = (input.pairCode ?? '').trim();
  if (!pairCode.startsWith(DEVICE_PAIR_CODE_PREFIX) || pairCode.length < 20) {
    throw new CloudError('配对码无效或格式错误', 401, 'INVALID_PAIR_CODE');
  }
  const deviceId = canonicalizeCloudDeviceId(input.deviceId);
  const deviceLabel = (input.deviceLabel ?? '').trim().slice(0, 64);
  const now = input.now ?? new Date();
  const accessToken = generateDeviceAccessToken();
  const refreshToken = generateDeviceRefreshToken();
  const accessExpiresAt = new Date(now.getTime() + resolveDeviceAccessTtlSeconds(input.accessTtlSeconds) * 1000).toISOString();
  const refreshExpiresAt = new Date(now.getTime() + resolveDeviceRefreshTtlSeconds(input.refreshTtlSeconds) * 1000).toISOString();

  const client = createCloudAnonClient();
  const { data, error } = await client.rpc('lingyu_device_exchange_pair_code', {
    p_code_hash: sha256Hex(pairCode),
    p_device_id: deviceId,
    p_device_label: deviceLabel,
    p_access_hash: sha256Hex(accessToken),
    p_access_expires_at: accessExpiresAt,
    p_refresh_hash: sha256Hex(refreshToken),
    p_refresh_expires_at: refreshExpiresAt,
  });

  if (error) {
    throw new CloudError('兑换设备凭证失败，请稍后重试', 503);
  }
  const res = (data ?? {}) as {
    status?: string;
    device_id?: string;
    binding_logical_date?: string;
    account_zone?: string;
    access_expires_at?: string;
    refresh_expires_at?: string;
  };
  if (res.status !== 'ok') {
    throw new CloudError('配对码无效、已使用或已过期，请在网页重新生成', 401, 'INVALID_PAIR_CODE');
  }

  return {
    deviceId: res.device_id ?? deviceId,
    deviceLabel,
    accessToken,
    accessExpiresAt: res.access_expires_at ?? accessExpiresAt,
    refreshToken,
    refreshExpiresAt: res.refresh_expires_at ?? refreshExpiresAt,
    bindingLogicalDate: res.binding_logical_date ?? getLogicalDate(now, res.account_zone),
    accountZone: res.account_zone ?? resolveDefaultCloudZone(),
    scope: 'usage:write',
  };
}

/**
 * 设备级受限续期（使用 refreshToken 轮换新 accessToken + refreshToken，严格隔离于网页登录态）
 */
export async function refreshCloudDeviceCredential(input: {
  deviceId: string;
  refreshToken: string;
  accessTtlSeconds?: number;
  refreshTtlSeconds?: number;
  now?: Date;
}): Promise<Omit<IssuedDeviceCredential, 'deviceLabel'>> {
  const refreshToken = (input.refreshToken ?? '').trim();
  if (!refreshToken.startsWith(DEVICE_REFRESH_TOKEN_PREFIX) || refreshToken.length < 24) {
    throw new CloudError('设备续期凭证无效，请重新授权', 401, 'INVALID_TOKEN');
  }
  const deviceId = canonicalizeCloudDeviceId(input.deviceId);
  const now = input.now ?? new Date();
  const nextAccess = generateDeviceAccessToken();
  const nextRefresh = generateDeviceRefreshToken();
  const accessExpiresAt = new Date(now.getTime() + resolveDeviceAccessTtlSeconds(input.accessTtlSeconds) * 1000).toISOString();
  const refreshExpiresAt = new Date(now.getTime() + resolveDeviceRefreshTtlSeconds(input.refreshTtlSeconds) * 1000).toISOString();

  const client = createCloudAnonClient();
  const { data, error } = await client.rpc('lingyu_device_refresh', {
    p_device_id: deviceId,
    p_refresh_hash: sha256Hex(refreshToken),
    p_new_access_hash: sha256Hex(nextAccess),
    p_new_access_expires_at: accessExpiresAt,
    p_new_refresh_hash: sha256Hex(nextRefresh),
    p_new_refresh_expires_at: refreshExpiresAt,
  });

  if (error) {
    throw new CloudError('设备凭证续期暂不可用，请稍后重试', 503);
  }
  const res = (data ?? {}) as {
    status?: string;
    device_id?: string;
    binding_logical_date?: string;
    account_zone?: string;
    access_expires_at?: string;
    refresh_expires_at?: string;
  };
  if (res.status === 'revoked') {
    throw new CloudError('该设备授权已被撤销，请在灵屿网页重新授权', 401, 'DEVICE_REVOKED');
  }
  if (res.status === 'expired') {
    throw new CloudError('设备长期授权已过期，请在灵屿网页重新授权', 401, 'REFRESH_EXPIRED');
  }
  if (res.status !== 'ok') {
    throw new CloudError('设备续期凭证无效，请在灵屿网页重新授权', 401, 'INVALID_TOKEN');
  }

  return {
    deviceId: res.device_id ?? deviceId,
    accessToken: nextAccess,
    accessExpiresAt: res.access_expires_at ?? accessExpiresAt,
    refreshToken: nextRefresh,
    refreshExpiresAt: res.refresh_expires_at ?? refreshExpiresAt,
    bindingLogicalDate: res.binding_logical_date ?? getLogicalDate(now, res.account_zone),
    accountZone: res.account_zone ?? resolveDefaultCloudZone(),
    scope: 'usage:write',
  };
}

/**
 * 撤销指定采集设备，并同步清除该设备在云端诊断池中的快照（避免撤销后继续污染看板）
 */
export async function revokeCloudCollectorDevice(rawDeviceId: string, now = new Date()): Promise<{
  ok: true;
  deviceId: string;
  revokedAt: string;
}> {
  const { client, user } = await requireCloudAccount();
  const canonicalId = canonicalizeCloudDeviceId(rawDeviceId);
  const revokedAt = now.toISOString();

  const { error } = await client
    .from(devicesTable)
    .update({ revoked_at: revokedAt })
    .eq('user_id', user.id)
    .in('device_id', [...new Set([canonicalId, rawDeviceId.trim()].filter(Boolean))]);

  if (error) {
    throw new CloudError('撤销设备授权失败，请稍后重试', 503);
  }

  await withCloudStateUsingClient(
    client,
    user,
    (state) => {
      removeDeviceDiagnosticsFromCloudState(state, canonicalId, now);
      if (rawDeviceId.trim() !== canonicalId) {
        removeDeviceDiagnosticsFromCloudState(state, rawDeviceId.trim(), now);
      }
    },
    true,
  );

  return { ok: true, deviceId: canonicalId, revokedAt };
}
