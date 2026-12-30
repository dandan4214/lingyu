import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOT_SPLASH_STORAGE_KEY,
  markBootSplashSeen,
  runBootPreload,
  shouldPlayBootSplash,
  type BootProgressUpdate,
  type StorageLike,
} from '../src/lib/bootSplash.ts';
import type { PlanetSnapshotResponse } from '../src/server/store.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function makeFakeSnapshot(seed = 'LY-BOOT-01'): PlanetSnapshotResponse {
  return {
    planetSeed: seed,
    planetName: '测试星',
    planetNameLocked: true,
    themeOverride: 'auto',
    planetNumber: 1,
    settingsLocked: true,
    litDays: 3,
    todayTokens: 120_000,
    todayTileIndex: 0,
    tiles: [],
  } as unknown as PlanetSnapshotResponse;
}

test('shouldPlayBootSplash：每次刷新/重载均浮现启动页像素图标，不再被同会话屏蔽', () => {
  const storage = createMemoryStorage();

  // 首次 Web 访问应播放
  assert.equal(shouldPlayBootSplash({ search: '', sessionStorage: storage, isDesktop: false }), true);

  // 即使同会话已记录或刷新页面，也依然展示启动页图标
  markBootSplashSeen(storage);
  storage.setItem(BOOT_SPLASH_STORAGE_KEY, '1');
  assert.equal(shouldPlayBootSplash({ search: '', sessionStorage: storage, isDesktop: false }), true);

  // ?splash=1 与 Electron 桌面端同样必播
  assert.equal(
    shouldPlayBootSplash({ search: '?splash=1', sessionStorage: storage, isDesktop: false }),
    true,
  );
  assert.equal(
    shouldPlayBootSplash({ search: '?foo=bar&splash=1', sessionStorage: storage, isDesktop: false }),
    true,
  );
  assert.equal(shouldPlayBootSplash({ search: '', sessionStorage: storage, isDesktop: true }), true);
});

test('runBootPreload：新用户/未登录严禁触发 /api/sync，仅完成公共基础装载并遵守最短展示时长', async () => {
  let syncCalls = 0;
  let planetCalls = 0;
  let accountsCalls = 0;
  let registryCalls = 0;
  let fontsCalls = 0;
  let sleptMs = 0;
  let fakeNow = 1000;
  const stages: BootProgressUpdate[] = [];

  const result = await runBootPreload({
    publicDemo: false,
    cloudAvailable: true,
    minSplashMs: 1800,
    softTimeoutMs: 3500,
    now: () => fakeNow,
    sleep: async (ms) => {
      sleptMs += ms;
      fakeNow += ms;
    },
    onProgress: (u) => stages.push(u),
    detectAccount: async () => {
      fakeNow += 120;
      return { mode: 'signed-out' };
    },
    loadRegistry: async () => {
      registryCalls += 1;
      return { version: 1, landmarks: [] };
    },
    waitFonts: async () => {
      fontsCalls += 1;
    },
    triggerSync: async () => {
      syncCalls += 1;
      return { ok: true, snapshot: makeFakeSnapshot() };
    },
    fetchPlanet: async () => {
      planetCalls += 1;
      return makeFakeSnapshot();
    },
    fetchAccounts: async () => {
      accountsCalls += 1;
      return { activeAccountId: 'default', accounts: [] };
    },
  });

  assert.equal(result.account.mode, 'signed-out');
  assert.equal(result.syncAttempted, false);
  assert.equal(result.snapshot, null);
  assert.equal(result.timedOut, false);
  assert.equal(syncCalls, 0);
  assert.equal(planetCalls, 0);
  assert.equal(accountsCalls, 0);
  assert.equal(registryCalls, 1);
  assert.equal(fontsCalls, 1);
  assert.equal(sleptMs, 1680);
  assert.ok(stages.some((s) => s.stage === 'checking-account'));
  assert.ok(stages.some((s) => s.stage === 'ready'));
});

test('runBootPreload：已有账号并行触发 /api/sync 并直接复用快照透传，免重复请求 /api/planet', async () => {
  let syncCalls = 0;
  let planetCalls = 0;
  let preloadCalls = 0;
  const snap = makeFakeSnapshot('LY-SYNC-OK');

  const result = await runBootPreload({
    publicDemo: false,
    cloudAvailable: false,
    minSplashMs: 0,
    softTimeoutMs: 3500,
    sleep: async () => {},
    detectAccount: async () => ({ mode: 'local' }),
    loadRegistry: async () => ({ version: 1, landmarks: [] }),
    waitFonts: async () => {},
    triggerSync: async () => {
      syncCalls += 1;
      return { ok: true, snapshot: snap };
    },
    fetchPlanet: async () => {
      planetCalls += 1;
      return makeFakeSnapshot('LY-FALLBACK');
    },
    fetchAccounts: async () => ({
      activeAccountId: 'acc-1',
      accounts: [{ id: 'acc-1', displayName: '主星主' } as never],
    }),
    preloadTodayLandmark: () => {
      preloadCalls += 1;
    },
  });

  assert.equal(result.account.mode, 'local');
  assert.equal(result.syncAttempted, true);
  assert.equal(result.syncSucceeded, true);
  assert.equal(result.snapshot?.planetSeed, 'LY-SYNC-OK');
  assert.equal(result.activeAccountId, 'acc-1');
  assert.equal(result.accounts.length, 1);
  assert.equal(syncCalls, 1);
  assert.equal(planetCalls, 0);
  assert.equal(preloadCalls, 1);
});

test('runBootPreload：/api/sync 失败或无 snapshot 时安全回退 GET /api/planet', async () => {
  let planetCalls = 0;

  const result = await runBootPreload({
    publicDemo: false,
    cloudAvailable: true,
    minSplashMs: 0,
    softTimeoutMs: 3500,
    sleep: async () => {},
    detectAccount: async () => ({ mode: 'signed-in', email: 'pilot@lingyu.dev' }),
    loadRegistry: async () => ({ version: 1, landmarks: [] }),
    waitFonts: async () => {},
    triggerSync: async () => ({ ok: false, snapshot: null }),
    fetchPlanet: async () => {
      planetCalls += 1;
      return makeFakeSnapshot('LY-CLOUD-FALLBACK');
    },
    fetchAccounts: async () => null,
  });

  assert.equal(result.account.mode, 'signed-in');
  assert.equal(result.syncAttempted, true);
  assert.equal(result.syncSucceeded, false);
  assert.equal(planetCalls, 1);
  assert.equal(result.snapshot?.planetSeed, 'LY-CLOUD-FALLBACK');
});

test('runBootPreload：网络或采集慢于软超时时绝不卡死，平滑退出并标记 timedOut', async () => {
  const stages: BootProgressUpdate[] = [];
  const never = new Promise<never>(() => {});

  const result = await runBootPreload({
    publicDemo: false,
    cloudAvailable: false,
    minSplashMs: 10,
    softTimeoutMs: 40,
    onProgress: (u) => stages.push(u),
    detectAccount: async () => ({ mode: 'local' }),
    loadRegistry: async () => null,
    waitFonts: async () => {},
    triggerSync: () => never,
    fetchPlanet: () => never,
    fetchAccounts: () => never,
  });

  assert.equal(result.timedOut, true);
  assert.equal(result.account.mode, 'local');
  assert.equal(result.snapshot, null);
  assert.ok(stages.some((s) => s.statusText.includes('后台继续同步')));
});

test('runBootPreload：云端已有账号硬刷新时，即使同步/字体慢于软超时也保留 signed-in，绝不误判为 error', async () => {
  const never = new Promise<never>(() => {});

  const result = await runBootPreload({
    publicDemo: true,
    cloudAvailable: true,
    minSplashMs: 10,
    softTimeoutMs: 40,
    detectAccount: async () => ({ mode: 'signed-in', email: 'captain@lingyu.local' }),
    loadRegistry: async () => ({ version: 1, landmarks: [] }),
    waitFonts: () => never,
    triggerSync: async () => ({ ok: true, snapshot: null }),
    fetchPlanet: () => never,
    fetchAccounts: async () => null,
  });

  assert.equal(result.timedOut, true);
  assert.deepEqual(result.account, { mode: 'signed-in', email: 'captain@lingyu.local' });
  assert.equal(result.snapshot, null);
});

test('runBootPreload：云端账号核验本身慢于软超时时返回 pending 交由门控继续核验，绝不误弹会话校验失败', async () => {
  const never = new Promise<never>(() => {});

  const result = await runBootPreload({
    publicDemo: true,
    cloudAvailable: true,
    minSplashMs: 10,
    softTimeoutMs: 40,
    detectAccount: () => never,
    loadRegistry: async () => null,
    waitFonts: async () => {},
    triggerSync: () => never,
    fetchPlanet: () => never,
    fetchAccounts: () => never,
  });

  assert.equal(result.timedOut, true);
  assert.deepEqual(result.account, { mode: 'pending' });
});
