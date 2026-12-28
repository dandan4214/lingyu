import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { HOURLY_HARD_CAP } from '@lingyu/engine';
import {
  applyHourlyUsage,
  buildPlanetSnapshot,
  createDefaultProfile,
  getLogicalDate,
  resolveDataRootDir,
  type IncomingHourlyBucket,
  type StoredPlanetProfile,
  type UsageInsightsSummary,
} from './store';

const table = 'cloud_account_states';
type HourlyTotals = Record<string, number>;

interface CloudState {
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

class CloudError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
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

export async function requireCloudAccount() {
  const client = await createCloudClient();
  const { data, error } = await client.auth.getUser();
  if (error && (error.status ?? 0) >= 500) throw new CloudError('云端登录服务暂不可用', 503);
  if (error || !data.user) throw new CloudError('请先登录灵屿云端账号', 401);
  return { client, user: data.user };
}

// 乐观并发控制覆盖多台设备。写入冲突时重新读取并运行同一个星球操作。
export async function withCloudState<T>(
  operation: (state: CloudState, accountId: string) => T,
  write = false,
  options?: { requireSameZone?: boolean },
): Promise<T> {
  const { client, user } = await requireCloudAccount();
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

export function syncCloudUsage(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  usageInsights?: UsageInsightsSummary | null,
) {
  const now = new Date();
  return withCloudState((state, accountId) => {
    if (usageInsights && typeof usageInsights === 'object') {
      state.profile.usageInsights = usageInsights;
    }
    return {
      accountId,
      ...mergeCloudUsage(state, buckets, { installationId: getInstallationId() }, now),
    };
  }, true, { requireSameZone: true });
}
