import { generatePlanet } from '@lingyu/engine';
import {
  pickLandmarkStage,
  selectLandmarkForTile,
  type LandmarkRegistry,
} from '../renderer/landmarkLibrary.ts';
import type { AccountSummary } from '../server/accounts.ts';
import type { PlanetSnapshotResponse } from '../server/store.ts';

export const BOOT_SPLASH_STORAGE_KEY = 'lingyu_boot_splash_seen_v1';
export const MIN_SPLASH_MS = 1800;
export const SOFT_TIMEOUT_MS = 3500;
export const SYNC_TIMEOUT_MS = 3200;

export type BootAccountStatus =
  | { mode: 'local' }
  | { mode: 'signed-in'; email: string }
  | { mode: 'signed-out'; reason?: 'expired' | 'missing' }
  | { mode: 'guest-demo' }
  | { mode: 'pending' }
  | { mode: 'error'; status?: number; hasSessionCookie?: boolean };

export type BootStageId =
  | 'checking-account'
  | 'loading-atlas'
  | 'syncing-usage'
  | 'loading-planet'
  | 'preloading-tile'
  | 'ready';

export interface BootProgressUpdate {
  stage: BootStageId;
  progress: number;
  statusText: string;
}

export interface BootAccountsPayload {
  activeAccountId: string;
  accounts: AccountSummary[];
}

export interface BootPreloadResult {
  account: BootAccountStatus;
  snapshot: PlanetSnapshotResponse | null;
  accounts: AccountSummary[];
  activeAccountId: string;
  syncAttempted: boolean;
  syncSucceeded: boolean;
  timedOut: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function shouldPlayBootSplash(_options: {
  search?: string;
  sessionStorage?: StorageLike | null;
  isDesktop?: boolean;
} = {}): boolean {
  // 每次刷新/重新载入网址或桌面端冷启动，都浮现一次启动页像素图标并带出音频过渡
  return true;
}

export function markBootSplashSeen(_sessionStorage?: StorageLike | null): void {
  // 保留导出兼容；不再按同会话屏蔽刷新启动页
}

export function isExistingAccount(account: BootAccountStatus): boolean {
  return account.mode === 'local' || account.mode === 'signed-in';
}

export interface BootPreloadDeps {
  publicDemo: boolean;
  cloudAvailable: boolean;
  minSplashMs?: number;
  softTimeoutMs?: number;
  syncTimeoutMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (update: BootProgressUpdate) => void;
  detectAccount: () => Promise<BootAccountStatus>;
  loadRegistry: () => Promise<LandmarkRegistry | null>;
  waitFonts: () => Promise<void>;
  triggerSync: (timeoutMs: number) => Promise<{ ok: boolean; snapshot?: PlanetSnapshotResponse | null }>;
  fetchPlanet: () => Promise<PlanetSnapshotResponse | null>;
  fetchAccounts: () => Promise<BootAccountsPayload | null>;
  preloadTodayLandmark?: (snapshot: PlanetSnapshotResponse, registry: LandmarkRegistry) => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, ms));
  });
}

function withSoftTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  getFallback: () => T,
): Promise<{ value: T; timedOut: boolean }> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ value: getFallback(), timedOut: true });
    }, Math.max(0, timeoutMs));

    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ value, timedOut: false });
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ value: getFallback(), timedOut: false });
      });
  });
}

/**
 * 预解码今日地皮对应的奇观 PNG（包含原生 4 帧动画），让进入工作台瞬间即完整呈现。
 */
export function collectTodayLandmarkAssets(
  snapshot: PlanetSnapshotResponse,
  registry: LandmarkRegistry,
): Array<{ src: string; anchorX: number; anchorY: number }> {
  const planet = generatePlanet(
    snapshot.planetSeed,
    snapshot.themeOverride === 'auto' ? {} : { themeOverride: snapshot.themeOverride },
  );
  const targetIdx =
    snapshot.todayTileIndex ??
    planet.tiles.find((tile) => tile.revealOrder === 0)?.index ??
    0;
  const tileMeta = planet.tiles[targetIdx];
  if (!tileMeta) return [];

  const tileSnap = snapshot.tiles[targetIdx];
  const landmark = selectLandmarkForTile(registry, tileMeta.medium, tileMeta.seed, 'auto', {
    persistedId: tileSnap?.landmarkId ?? null,
  });
  if (!landmark) return [];

  const tokens = tileSnap?.lit ? tileSnap.tokens : 0;
  // 简化活跃度近似值，仅用于提前预热当前阶段贴图
  const richness = tokens <= 0 ? 0 : Math.min(1, Math.log10(Math.max(1000, tokens)) / Math.log10(6_000_000));
  const stage = pickLandmarkStage(landmark, richness);
  const srcs = new Set<string>([stage.src]);
  if (Array.isArray(stage.frames)) {
    for (const f of stage.frames) srcs.add(f);
  }
  return Array.from(srcs).map((src) => ({
    src,
    anchorX: landmark.anchorX,
    anchorY: landmark.anchorY,
  }));
}

/**
 * 统一冷启动前置并行预加载状态机：
 * 1. 所有用户：探测账号状态 + 并行加载 136 套奇观索引 + 等待像素字体就绪；
 * 2. 新用户 / 未登录 / 公开 Demo：严禁触发 /api/sync，基础装载完成后到达最短演出时长即平滑淡出；
 * 3. 已有账号（local / signed-in）：并行执行 POST /api/sync（3200ms 软超时）+ GET /api/accounts +
 *    复用或回退 GET /api/planet + 预加载今日地皮奇观 PNG；
 * 4. 总时长受 MIN_SPLASH_MS（下限）与 SOFT_TIMEOUT_MS（软超时上限）双重护栏保护，绝不卡死。
 */
export async function runBootPreload(deps: BootPreloadDeps): Promise<BootPreloadResult> {
  const minSplashMs = deps.minSplashMs ?? MIN_SPLASH_MS;
  const softTimeoutMs = deps.softTimeoutMs ?? SOFT_TIMEOUT_MS;
  const syncTimeoutMs = deps.syncTimeoutMs ?? SYNC_TIMEOUT_MS;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? defaultSleep;
  const startedAt = now();

  const emit = (stage: BootStageId, progress: number, statusText: string) => {
    deps.onProgress?.({ stage, progress, statusText });
  };

  emit('checking-account', 0.14, '正在核验登录状态…');

  // 实时记录已解析的账号与快照，防止 3.5s 启动页软超时把已确认的 signed-in 误覆写为 error
  let settledAccount: BootAccountStatus | null = null;
  let settledSnapshot: PlanetSnapshotResponse | null = null;
  let settledAccounts: AccountSummary[] = [];
  let settledActiveAccountId = 'default';
  let settledSyncAttempted = false;
  let settledSyncSucceeded = false;

  const work = async (): Promise<Omit<BootPreloadResult, 'timedOut'>> => {
    // 1. 公共基础装载并行启动
    const registryPromise = deps.loadRegistry().catch(() => null);
    const fontsPromise = deps.waitFonts().catch(() => undefined);

    let account: BootAccountStatus;
    if (!deps.cloudAvailable) {
      account = deps.publicDemo ? { mode: 'guest-demo' } : { mode: 'local' };
    } else {
      account = await deps.detectAccount().catch(() => ({ mode: 'error' as const }));
    }
    settledAccount = account;

    emit('loading-atlas', 0.36, '正在点亮星海图鉴…');

    // 2. 新用户 / 未登录 / 公开 Demo：严禁调用 /api/sync
    if (!isExistingAccount(account)) {
      await Promise.all([registryPromise, fontsPromise]);
      emit('ready', 1, '星海已就绪');
      return {
        account,
        snapshot: null,
        accounts: [],
        activeAccountId: 'default',
        syncAttempted: false,
        syncSucceeded: false,
      };
    }

    // 3. 已有账号：并行触发增量同步 + 账号列表 + 奇观图鉴
    emit('syncing-usage', 0.56, '正在分析今日编码用量…');
    settledSyncAttempted = true;

    const syncPromise = deps
      .triggerSync(syncTimeoutMs)
      .catch(() => ({ ok: false as const, snapshot: null }));
    const accountsPromise = deps.fetchAccounts().catch(() => null);

    const [syncOutcome, accountsPayload, registry] = await Promise.all([
      syncPromise,
      accountsPromise,
      registryPromise,
    ]);
    settledSyncSucceeded = Boolean(syncOutcome.ok);
    if (accountsPayload) {
      settledAccounts = accountsPayload.accounts ?? [];
      settledActiveAccountId = accountsPayload.activeAccountId ?? 'default';
    }

    let snapshot: PlanetSnapshotResponse | null = syncOutcome.ok && syncOutcome.snapshot ? syncOutcome.snapshot : null;
    if (snapshot) {
      settledSnapshot = snapshot;
    } else {
      emit('loading-planet', 0.78, '正在装载星球档案…');
      snapshot = await deps.fetchPlanet().catch(() => null);
      if (snapshot) settledSnapshot = snapshot;
    }

    if (snapshot && registry && deps.preloadTodayLandmark) {
      emit('preloading-tile', 0.9, '正在唤醒今日地块奇观…');
      try {
        deps.preloadTodayLandmark(snapshot, registry);
      } catch {
        // ignore preload decode errors
      }
    }

    await fontsPromise;
    emit('ready', 1, '星海已就绪');

    return {
      account,
      snapshot,
      accounts: accountsPayload?.accounts ?? [],
      activeAccountId: accountsPayload?.activeAccountId ?? 'default',
      syncAttempted: true,
      syncSucceeded: Boolean(syncOutcome.ok),
    };
  };

  const getTimeoutFallback = (): Omit<BootPreloadResult, 'timedOut'> => {
    const account: BootAccountStatus =
      settledAccount ??
      (!deps.cloudAvailable
        ? deps.publicDemo
          ? { mode: 'guest-demo' }
          : { mode: 'local' }
        : { mode: 'pending' });
    return {
      account,
      snapshot: settledSnapshot,
      accounts: settledAccounts,
      activeAccountId: settledActiveAccountId,
      syncAttempted: settledSyncAttempted,
      syncSucceeded: settledSyncSucceeded,
    };
  };

  const { value, timedOut } = await withSoftTimeout(work(), softTimeoutMs, getTimeoutFallback);

  if (timedOut) {
    emit('ready', 1, '正在后台继续同步…');
  }

  const elapsed = Math.max(0, now() - startedAt);
  if (elapsed < minSplashMs) {
    await sleep(minSplashMs - elapsed);
  }

  return {
    ...value,
    timedOut,
  };
}
