import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAuthenticatedEntryRoute } from '../src/lib/authenticatedEntryRoute.ts';
import {
  extractNumericEmailOtp,
  getEmailOtpConfig,
  isPlausibleEmailVerificationInput,
} from '../src/lib/emailOtpConfig.ts';
import { isRobotBound, markRobotBound } from '../src/lib/robotBinding.ts';
import {
  loadGuestOnboardingState,
  saveGuestOnboardingState,
} from '../src/lib/guestOnboardingFlow.ts';
import { computeCloudBindingEvidence, type CloudState } from '../src/server/cloud.ts';
import { createDefaultProfile, type PlanetSnapshotResponse } from '../src/server/store.ts';
import type { SessionStorageLike } from '../src/lib/planetCodeBridge.ts';

function makeSnapshot(overrides: Partial<PlanetSnapshotResponse> = {}): PlanetSnapshotResponse {
  return {
    deviceId: 'machine:a1b2c3d4e5f6',
    planetNumber: 1,
    planetSeed: 'LY-TEST-01',
    planetName: '微曜星',
    customPlanetName: null,
    planetNameLocked: false,
    themeOverride: 'auto',
    planetStartDate: '2026-12-30',
    settingsLocked: false,
    hasManualEntries: false,
    currentLogicalDate: '2026-12-30',
    nextFreezeIso: '2026-12-31T04:00:00+08:00',
    litDays: 0,
    pendingOverflowDays: 0,
    todayTokens: 0,
    todayTileIndex: null,
    totalTokens: 0,
    tiles: [],
    archivedPlanets: [],
    lastSyncAt: null,
    usageInsights: null,
    bindingEvidence: {
      hasBinding: false,
      activeDeviceCount: 0,
      lastDeviceReportAt: null,
      hasRevokedDeviceOnly: false,
      sources: [],
    },
    ...overrides,
  };
}

function createMemoryStorage(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('resolveAuthenticatedEntryRoute：加载期门控、老号直达星球、已绑未领养直达选星、缺绑定直达绑定', () => {
  // 1. 快照未到达 / 补刷暂存绑定中 -> 保持 loading，绝不闪正式星球
  assert.equal(
    resolveAuthenticatedEntryRoute({
      publicDemo: false,
      labMode: false,
      cloud: true,
      hasSnapshot: false,
      initialLoadState: 'loading',
      accountSwitching: false,
      pendingSyncFlushing: false,
      snapshot: null,
      localRobotBound: false,
      bindingDeferred: false,
      hasBindingResume: false,
    }).destination,
    'loading',
  );
  assert.equal(
    resolveAuthenticatedEntryRoute({
      publicDemo: false,
      labMode: false,
      cloud: true,
      hasSnapshot: true,
      initialLoadState: 'ready',
      accountSwitching: false,
      pendingSyncFlushing: true,
      snapshot: makeSnapshot({ planetNameLocked: true }),
      localRobotBound: true,
      bindingDeferred: false,
      hasBindingResume: false,
    }).destination,
    'loading',
  );

  // 2. 已领养老号（即便今日 Token=0 且在新浏览器 localRobotBound=false）-> 直接 workspace，零闪屏零二次绑定
  const adoptedOld = resolveAuthenticatedEntryRoute({
    publicDemo: false,
    labMode: false,
    cloud: true,
    hasSnapshot: true,
    initialLoadState: 'ready',
    accountSwitching: false,
    pendingSyncFlushing: false,
    snapshot: makeSnapshot({
      planetNameLocked: true,
      todayTokens: 0,
      litDays: 0,
      bindingEvidence: {
        hasBinding: true,
        activeDeviceCount: 0,
        lastDeviceReportAt: null,
        hasRevokedDeviceOnly: true,
        sources: ['adopted_legacy'],
      },
    }),
    localRobotBound: false,
    bindingDeferred: false,
    hasBindingResume: false,
  });
  assert.equal(adoptedOld.destination, 'workspace');
  assert.equal(adoptedOld.effectiveRobotBound, true);

  // 3. 已绑定（哪怕今日 0 Token、在新浏览器无 localStorage）但尚未领养 -> 直达 adoption（只恢复选星）
  const boundUnadopted = resolveAuthenticatedEntryRoute({
    publicDemo: false,
    labMode: false,
    cloud: true,
    hasSnapshot: true,
    initialLoadState: 'ready',
    accountSwitching: false,
    pendingSyncFlushing: false,
    snapshot: makeSnapshot({
      planetNameLocked: false,
      todayTokens: 0,
      lastSyncAt: '2026-12-30T07:00:00Z',
      bindingEvidence: {
        hasBinding: true,
        activeDeviceCount: 0,
        lastDeviceReportAt: null,
        hasRevokedDeviceOnly: false,
        sources: ['synced_history'],
      },
    }),
    localRobotBound: false,
    bindingDeferred: false,
    hasBindingResume: false,
  });
  assert.equal(boundUnadopted.destination, 'adoption');
  assert.equal(boundUnadopted.effectiveRobotBound, true);

  // 4. 确实既未绑定又未领养 -> 直达缺失的 binding 步骤
  const missingBinding = resolveAuthenticatedEntryRoute({
    publicDemo: false,
    labMode: false,
    cloud: true,
    hasSnapshot: true,
    initialLoadState: 'ready',
    accountSwitching: false,
    pendingSyncFlushing: false,
    snapshot: makeSnapshot(),
    localRobotBound: false,
    bindingDeferred: false,
    hasBindingResume: false,
  });
  assert.equal(missingBinding.destination, 'binding');
  assert.equal(missingBinding.effectiveRobotBound, false);
});

test('computeCloudBindingEvidence：服务端权威判定兼容 0 Token 已导入星球码、老档与设备撤销边界', () => {
  const baseState = (): CloudState => ({
    profile: createDefaultProfile(),
    zone: 'Asia/Shanghai',
    devices: {},
    manual: {},
  });

  // 全新空号
  const empty = computeCloudBindingEvidence(baseState(), []);
  assert.equal(empty.hasBinding, false);

  // 星球码刚导入（今日 0 Token，但有 lastSyncAt 和 machine 设备记录）-> 视为已绑
  const syncedZeroToday = baseState();
  syncedZeroToday.profile.lastSyncAt = '2026-12-30T07:00:00Z';
  syncedZeroToday.devices['machine:a1b2c3d4e5f6'] = {};
  const evSynced = computeCloudBindingEvidence(syncedZeroToday, []);
  assert.equal(evSynced.hasBinding, true);
  assert.ok(evSynced.sources.includes('synced_history'));

  // 活跃设备 -> 已绑
  const evDev = computeCloudBindingEvidence(baseState(), [{ revoked_at: null }]);
  assert.equal(evDev.hasBinding, true);
  assert.equal(evDev.activeDeviceCount, 1);

  // 唯一设备被撤销且从未领养也无历史 -> 未绑且标记 hasRevokedDeviceOnly
  const evRevokedFresh = computeCloudBindingEvidence(baseState(), [{ revoked_at: '2026-12-30T06:00:00Z' }]);
  assert.equal(evRevokedFresh.hasBinding, false);
  assert.equal(evRevokedFresh.hasRevokedDeviceOnly, true);

  // 已领养老号即便设备被撤销 -> 仍不误拦已有星球
  const adoptedRevoked = baseState();
  adoptedRevoked.profile.planetNameLocked = true;
  const evAdoptedRevoked = computeCloudBindingEvidence(adoptedRevoked, [{ revoked_at: '2026-12-30T06:00:00Z' }]);
  assert.equal(evAdoptedRevoked.hasBinding, true);
  assert.equal(evAdoptedRevoked.hasRevokedDeviceOnly, true);
});

test('isRobotBound / markRobotBound：显式云端邮箱作用域严格隔离，杜绝同浏览器全局布尔跨账号串号', () => {
  const storage = createMemoryStorage();
  markRobotBound(storage, 'alice@lingyu.local');
  assert.equal(isRobotBound(storage, 'alice@lingyu.local'), true);
  assert.equal(isRobotBound(storage, 'bob@lingyu.local'), false);
  assert.equal(storage.getItem('lingyu-robot-bound'), null);
});

test('emailOtpConfig：单一配置源默认 6 位、过渡期兼容旧 8 位与确认链接、绝不截断验证码', () => {
  const cfg6 = getEmailOtpConfig();
  assert.equal(cfg6.primaryLength, 6);
  assert.match(cfg6.inputLabel, /6 位/);
  assert.match(cfg6.invalidInputError, /6 位/);
  assert.equal(extractNumericEmailOtp('123456', cfg6), '123456');
  assert.equal(extractNumericEmailOtp('123 456', cfg6), '123456');
  assert.equal(extractNumericEmailOtp('12345678', cfg6), '12345678'); // 过渡期完整兼容旧 8 位，绝不截断为 6 位
  assert.equal(extractNumericEmailOtp('12345', cfg6), null);
  assert.equal(extractNumericEmailOtp('1234567', cfg6), null);
  assert.equal(isPlausibleEmailVerificationInput('http://127.0.0.1:54321/auth/v1/verify?token=abc1234567890&type=signup', cfg6), true);

  const cfg8 = getEmailOtpConfig('8');
  assert.equal(cfg8.primaryLength, 8);
  assert.match(cfg8.inputLabel, /8 位/);
});

test('GuestOnboardingState：注册后等待邮箱验证码期间刷新，不因前序短码 TTL 过时而打回重绑，且已验证后清除 uploadToken', () => {
  const storage = createMemoryStorage();
  const now = Date.parse('2026-12-30T08:00:00Z');
  const expiredAt = new Date(now - 60_000).toISOString();

  saveGuestOnboardingState(storage, {
    step: 'confirm-email',
    bindingVerified: true,
    session: {
      mode: 'short_code',
      pairId: 'lyp_0123456789abcdef',
      uploadToken: 'lyu_should_be_scrubbed_after_verify',
      redeemNonce: 'nonce_1234567890abcdef',
      expiresAt: expiredAt,
      ttlSeconds: 600,
    },
    receipt: {
      v: 1,
      pairId: 'lyp_0123456789abcdef',
      machineHash: 'a1b2c3d4e5f6',
      generatedAt: new Date(now - 300_000).toISOString(),
      detectedTools: ['claude-code'],
      todayTokens: 0,
      pastActiveDays: 0,
      buckets: [],
    },
    wantMemoryPlanet: false,
    memoryPlanetSeed: null,
    memoryPlanetTheme: null,
    email: 'waiting@lingyu.local',
    registeredEmail: 'waiting@lingyu.local',
  });

  const raw = storage.getItem('lingyu-guest-onboarding-flow-v1')!;
  assert.equal(raw.includes('lyu_should_be_scrubbed_after_verify'), false);

  const loaded = loadGuestOnboardingState(storage, now);
  assert.equal(loaded.expiredSessionNotice, null);
  assert.equal(loaded.state?.step, 'confirm-email');
  assert.equal(loaded.state?.email, 'waiting@lingyu.local');
  assert.ok(loaded.state?.receipt);
});
