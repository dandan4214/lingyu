import test from 'node:test';
import assert from 'node:assert/strict';
import { HOURLY_HARD_CAP } from '@lingyu/engine';
import { computeCacheReadCoverage, computeStableMachineDeviceId, computeStableMachineHash } from '@lingyu/collector';
import {
  applyBridgePayloadToCloudState,
  canonicalizeCloudDeviceId,
  clearCloudMemoryHistoryPool,
  removeDeviceDiagnosticsFromCloudState,
  type CloudState,
} from '../src/server/cloud.ts';
import {
  applyPlanetName,
  buildPlanetSnapshot,
  createDefaultProfile,
  dismissMemoryPlanetOfferForProfile,
  forgeMemoryPlanetForProfile,
  getLogicalDate,
} from '../src/server/store.ts';

function createFreshCloudState(now: Date, zone = 'Asia/Shanghai'): CloudState {
  const profile = createDefaultProfile();
  profile.planetStartDate = getLogicalDate(now, zone);
  profile.memoryPlanetChecked = true;
  return {
    profile,
    zone,
    devices: {},
    manual: {},
  };
}

test('云端统一同步：历史桶走 historyBuckets 绝不点亮首星，跨设备同小时叠加受 20M 封顶，同设备重放严格幂等', () => {
  const now = new Date('2026-12-29T15:00:00+08:00');
  const today = getLogicalDate(now, 'Asia/Shanghai');
  const state = createFreshCloudState(now);

  applyPlanetName(state.profile, '测试星', now, { timeZone: 'Asia/Shanghai' });

  const resA1 = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 3_000 }],
    {
      updatedAt: now.toISOString(),
      windowDays: 30,
      todayLogicalDate: today,
      todayEffectiveTokens: 3_000,
      todayCacheReadTokens: 12_000,
      todayEstimatedUsd: 0.05,
      totalEffectiveTokens: 9_000,
      totalCacheReadTokens: 12_000,
      totalEstimatedUsd: 0.1,
      cacheReadReportedEntries: 2,
      cacheReadMissingEntries: 1,
      burnRatePerMin: 50,
      todayActiveMinutes: 3,
      byTool: [
        {
          tool: 'claude-code',
          effectiveTokens: 3_000,
          cacheReadTokens: 12_000,
          estimatedUsd: 0.05,
          entriesCount: 1,
          cacheReadReportedEntries: 1,
          cacheReadMissingEntries: 0,
        },
      ],
      byModel: [{ modelFamily: 'claude-sonnet', effectiveTokens: 3_000, cacheReadTokens: 12_000, estimatedUsd: 0.05, entriesCount: 1 }],
      detectedTools: ['claude-code'],
    },
    {
      deviceId: 'mac-office',
      now,
      historyBuckets: [
        { logicalDate: '2026-12-26', hour: 10, tokens: 4_000 },
        { logicalDate: '2026-12-27', hour: 11, tokens: 2_000 },
      ],
    },
  );

  assert.equal(resA1.snapshot.litDays, 1);
  assert.equal(resA1.snapshot.todayTokens, 3_000);
  assert.equal(resA1.snapshot.totalTokens, 3_000);
  assert.equal(state.profile.bridgePastBuckets?.length, 2);
  assert.equal(resA1.snapshot.usageInsights?.cacheReadMissingEntries, 1);

  const resA2 = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 3_000 }],
    null,
    { deviceId: 'mac-office', now },
  );
  assert.equal(resA2.snapshot.todayTokens, 3_000);

  const resB = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 4_500 }],
    null,
    { deviceId: 'mac-home', now },
  );
  assert.equal(resB.snapshot.todayTokens, 7_500);
  assert.equal(resB.snapshot.litDays, 1);

  const resCap = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 18_000_000 }],
    null,
    { deviceId: 'mac-office', now },
  );
  const resCap2 = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 10_000_000 }],
    null,
    { deviceId: 'mac-home', now },
  );
  assert.equal(resCap.snapshot.todayTokens, 18_004_500);
  assert.equal(resCap2.snapshot.todayTokens, HOURLY_HARD_CAP);

  const stateUserB = createFreshCloudState(now);
  const snapB = buildPlanetSnapshot(stateUserB.profile, now, 'Asia/Shanghai');
  assert.equal(snapB.litDays, 0);
  assert.equal(snapB.todayTokens, 0);
});

test('目标 2 回归：同机器桌面/Harness/星球码/sync-script 规范身份完全幂等（3000→3000），真实两台累加（6000），不猜测清改旧档随机键', () => {
  const now = new Date('2026-12-29T15:00:00+08:00');
  const today = getLogicalDate(now, 'Asia/Shanghai');
  const state = createFreshCloudState(now);
  applyPlanetName(state.profile, '同机幂等星', now, { timeZone: 'Asia/Shanghai' });

  const machineHashA = computeStableMachineHash({
    hostname: 'macbook-a',
    homedir: '/Users/alice',
    platform: 'darwin',
    arch: 'arm64',
  });
  const machineHashB = computeStableMachineHash({
    hostname: 'macbook-b',
    homedir: '/Users/alice',
    platform: 'darwin',
    arch: 'arm64',
  });

  // 所有指向同一机器 A 的入口均归一化到同一规范键
  assert.equal(canonicalizeCloudDeviceId(`machine:${machineHashA}`), `machine:${machineHashA}`);
  assert.equal(canonicalizeCloudDeviceId(`key:${machineHashA}`), `machine:${machineHashA}`);
  assert.equal(canonicalizeCloudDeviceId(`bridge:key:${machineHashA}`), `machine:${machineHashA}`);
  assert.equal(canonicalizeCloudDeviceId(`m-${machineHashA}`), `machine:${machineHashA}`);
  assert.equal(canonicalizeCloudDeviceId(`bridge:m-${machineHashA}`), `machine:${machineHashA}`);

  // 同一机器依次通过桌面端、Harness、星球码、sync-script 上传同一份 3,000 日志 -> 严格 3,000
  applyBridgePayloadToCloudState(state, 'u1', [{ logicalDate: today, hour: 14, tokens: 3_000 }], null, {
    deviceId: `machine:${machineHashA}`,
    now,
  });
  applyBridgePayloadToCloudState(state, 'u1', [{ logicalDate: today, hour: 14, tokens: 3_000 }], null, {
    deviceId: `key:${machineHashA}`,
    now,
  });
  const resSame = applyBridgePayloadToCloudState(state, 'u1', [{ logicalDate: today, hour: 14, tokens: 3_000 }], null, {
    deviceId: `m-${machineHashA}`,
    now,
  });
  assert.equal(resSame.snapshot.todayTokens, 3_000);
  assert.deepEqual(Object.keys(state.devices), [`machine:${machineHashA}`]);

  // 真实第二台机器 B 上传 3,000 -> 3,000 + 3,000 = 6,000
  const resTwo = applyBridgePayloadToCloudState(state, 'u1', [{ logicalDate: today, hour: 14, tokens: 3_000 }], null, {
    deviceId: `machine:${machineHashB}`,
    now,
  });
  assert.equal(resTwo.snapshot.todayTokens, 6_000);

  // 迁移边界保护：任意旧档中无法映射的随机 UUID 与 bridge:harness-* 不被猜测清改
  const legacyState = createFreshCloudState(now);
  applyPlanetName(legacyState.profile, '旧档边界星', now, { timeZone: 'Asia/Shanghai' });
  legacyState.devices['11111111-2222-3333-4444-555555555555'] = { [`${today}#10`]: 3_000 };
  legacyState.devices['bridge:harness-abc123'] = { [`${today}#10`]: 3_000 };
  applyBridgePayloadToCloudState(legacyState, 'u1', [{ logicalDate: today, hour: 11, tokens: 1_500 }], null, {
    deviceId: `machine:${machineHashA}`,
    now,
  });
  assert.equal(legacyState.devices['11111111-2222-3333-4444-555555555555']?.[`${today}#10`], 3_000);
  assert.equal(legacyState.devices['bridge:harness-abc123']?.[`${today}#10`], 3_000);
  assert.ok(computeStableMachineDeviceId().startsWith('machine:') || computeStableMachineDeviceId().length >= 4);
});

test('目标 3 回归：断网跨 04:00 首次上报（Asia/Shanghai 2026-12-29T04:10:00，绑定日 12/28，正式桶 5400）不丢桶、未领养不提前点亮、跨时区对齐且已封存不可回填', () => {
  const bindTime = new Date('2026-12-28T20:00:00+08:00');
  const firstUploadAfterCutoff = new Date('2026-12-29T04:10:00+08:00');
  const state = createFreshCloudState(bindTime, 'Asia/Shanghai');
  assert.equal(state.profile.planetStartDate, '2026-12-28');
  assert.equal(state.profile.planetNameLocked, false);

  // 未领养阶段：断网到次日 04:10 才首次上报 12/28 正式桶 5400 + 绑定前 12/20 历史桶 8000
  const resUnadopted = applyBridgePayloadToCloudState(
    state,
    'u-offline',
    [
      { logicalDate: '2026-12-28', hour: 22, tokens: 5_400 },
      // 即便误把绑定前 12/25 放进 buckets，服务端也按 trustedBindingStartDate=2026-12-28 严格拒绝进正式星
      { logicalDate: '2026-12-25', hour: 15, tokens: 7_000 },
    ],
    null,
    {
      deviceId: 'machine:aabbccddeeff',
      now: firstUploadAfterCutoff,
      trustedBindingStartDate: '2026-12-28',
      historyBuckets: [{ logicalDate: '2026-12-20', hour: 10, tokens: 8_000 }],
    },
  );

  // 水位线必须守住 2026-12-28（绝不前推成 2026-12-29 吞掉 5400）
  assert.equal(state.profile.planetStartDate, '2026-12-28');
  assert.deepEqual(resUnadopted.receipt.acceptedFormalKeys, ['2026-12-28#22']);
  assert.deepEqual(resUnadopted.receipt.rejectedFormalKeys, [{ key: '2026-12-25#15', reason: 'before_start' }]);
  assert.deepEqual(resUnadopted.receipt.acceptedHistoryKeys, ['2026-12-20#10']);
  // 未领养阶段延迟点亮：litDays 仍为 0，但 2026-12-28 的 5400 已安全暂存进 profile.days
  assert.equal(resUnadopted.snapshot.litDays, 0);
  assert.equal(state.profile.days['2026-12-28']?.hourly['22'], 5_400);
  assert.equal(state.profile.days['2026-12-25'], undefined);
  assert.equal(state.profile.days['2026-12-20'], undefined);

  // 正式领养命名后，12/28 的 5400 立刻点亮第 1 块正式地皮并定格，过去 30 天历史绝不混入
  const adoptedSnap = applyPlanetName(state.profile, '跨日守护星', firstUploadAfterCutoff, {
    timeZone: 'Asia/Shanghai',
  });
  assert.equal(adoptedSnap.litDays, 1);
  assert.equal(adoptedSnap.totalTokens, 5_400);
  const litTile = adoptedSnap.tiles.find((t) => t.lit);
  assert.equal(litTile?.logicalDate, '2026-12-28');
  assert.equal(litTile?.frozen, true);

  // 已封存记录不可回填：将 2026-12-28 标入 archivedDates 后重传必须被 archived 拒绝
  state.profile.archivedDates = ['2026-12-28'];
  const resArchived = applyBridgePayloadToCloudState(
    state,
    'u-offline',
    [{ logicalDate: '2026-12-28', hour: 23, tokens: 9_000 }],
    null,
    {
      deviceId: 'machine:aabbccddeeff',
      now: firstUploadAfterCutoff,
      trustedBindingStartDate: '2026-12-28',
    },
  );
  assert.deepEqual(resArchived.receipt.acceptedFormalKeys, []);
  assert.deepEqual(resArchived.receipt.rejectedFormalKeys, [{ key: '2026-12-28#23', reason: 'archived' }]);

  // 跨时区边界验证：同一 UTC 瞬间在不同账号时区的 04:00 逻辑日严格按账号时区计算
  const instantBeforeShanghaiCutoff = new Date('2026-12-28T19:55:00Z'); // Shanghai 2026-12-29 03:55 -> 12-28; LA 2026-12-28 11:55 -> 12-28
  const instantAfterShanghaiCutoff = new Date('2026-12-28T20:05:00Z');  // Shanghai 2026-12-29 04:05 -> 12-29; LA 2026-12-28 12:05 -> 12-28
  assert.equal(getLogicalDate(instantBeforeShanghaiCutoff, 'Asia/Shanghai'), '2026-12-28');
  assert.equal(getLogicalDate(instantAfterShanghaiCutoff, 'Asia/Shanghai'), '2026-12-29');
  assert.equal(getLogicalDate(instantAfterShanghaiCutoff, 'America/Los_Angeles'), '2026-12-28');
});

test('目标 4 回归：回忆星历史多设备同小时合并（5400+2500=7900）、同设备重试幂等、20M 上限、旧快照兼容及已归档/跳过保护', () => {
  const now = new Date('2026-12-29T15:00:00+08:00');
  const state = createFreshCloudState(now);

  // 模拟旧档遗留未分设备的 bridgePastBuckets 快照（5400）
  state.profile.bridgePastBuckets = [
    { logicalDate: '2026-12-25', hour: 10, tokens: 3_200 },
    { logicalDate: '2026-12-26', hour: 10, tokens: 5_400 },
  ];

  // 设备 A 上传 12/26#10 = 5400，且重试一次 -> 与旧快照取 max(legacy 5400, devA 5400) = 5400 不双计，旧快照 12/25 仍保留
  applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:111111111111',
    now,
    historyBuckets: [{ logicalDate: '2026-12-26', hour: 10, tokens: 5_400 }],
  });
  applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:111111111111',
    now,
    historyBuckets: [{ logicalDate: '2026-12-26', hour: 10, tokens: 5_400 }],
  });
  const afterA = new Map((state.profile.bridgePastBuckets ?? []).map((b) => [`${b.logicalDate}#${b.hour}`, b.tokens]));
  assert.equal(afterA.get('2026-12-26#10'), 5_400);
  assert.equal(afterA.get('2026-12-25#10'), 3_200);

  // 设备 B 上传同小时 12/26#10 = 2500 -> 5400 + 2500 = 7900（不再错误取 max 5400！）
  applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:222222222222',
    now,
    historyBuckets: [{ logicalDate: '2026-12-26', hour: 10, tokens: 2_500 }],
  });
  const afterB = new Map((state.profile.bridgePastBuckets ?? []).map((b) => [`${b.logicalDate}#${b.hour}`, b.tokens]));
  assert.equal(afterB.get('2026-12-26#10'), 7_900);

  // 单小时 20M 上限保护：设备 A 15M + 设备 B 10M = 20_000_000
  applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:111111111111',
    now,
    historyBuckets: [{ logicalDate: '2026-12-27', hour: 18, tokens: 15_000_000 }],
  });
  applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:222222222222',
    now,
    historyBuckets: [{ logicalDate: '2026-12-27', hour: 18, tokens: 10_000_000 }],
  });
  const afterCap = new Map((state.profile.bridgePastBuckets ?? []).map((b) => [`${b.logicalDate}#${b.hour}`, b.tokens]));
  assert.equal(afterCap.get('2026-12-27#18'), HOURLY_HARD_CAP);

  // 锻造回忆星后清空历史池，且后续再传历史桶被 memory_closed 拒绝保护
  const forged = forgeMemoryPlanetForProfile(state.profile, state.profile.bridgePastBuckets ?? [], now, {
    timeZone: 'Asia/Shanghai',
  });
  clearCloudMemoryHistoryPool(state);
  assert.ok(forged.memoryPlanet);
  const afterForged = applyBridgePayloadToCloudState(state, 'u-mem', [], null, {
    deviceId: 'machine:111111111111',
    now,
    historyBuckets: [{ logicalDate: '2026-12-24', hour: 9, tokens: 4_000 }],
  });
  assert.deepEqual(afterForged.receipt.rejectedHistoryKeys, [{ key: '2026-12-24#9', reason: 'memory_closed' }]);
  assert.equal(state.profile.bridgePastBuckets, undefined);

  // 跳过回忆星场景同样严格保护
  const stateSkipped = createFreshCloudState(now);
  dismissMemoryPlanetOfferForProfile(stateSkipped.profile, now, 'Asia/Shanghai');
  const afterSkip = applyBridgePayloadToCloudState(stateSkipped, 'u-skip', [], null, {
    deviceId: 'machine:111111111111',
    now,
    historyBuckets: [{ logicalDate: '2026-12-24', hour: 9, tokens: 4_000 }],
  });
  assert.deepEqual(afterSkip.receipt.rejectedHistoryKeys, [{ key: '2026-12-24#9', reason: 'memory_closed' }]);
});

test('目标 5 回归：多设备诊断同日合并、未知缓存不误报 0%、仅缓存变化可更新、跨日与撤销无历史污染', () => {
  const day1 = new Date('2026-12-29T15:00:00+08:00');
  const state = createFreshCloudState(day1);
  applyPlanetName(state.profile, '诊断合并星', day1, { timeZone: 'Asia/Shanghai' });

  // 设备 A：Claude Code（明确上报缓存命中）
  applyBridgePayloadToCloudState(
    state,
    'u-diag',
    [{ logicalDate: '2026-12-29', hour: 14, tokens: 3_000 }],
    {
      updatedAt: day1.toISOString(),
      windowDays: 30,
      todayLogicalDate: '2026-12-29',
      todayEffectiveTokens: 3_000,
      todayInputTokens: 2_000,
      todayOutputTokens: 1_000,
      todayCacheCreationTokens: 0,
      todayCacheReadTokens: 10_000,
      todayEstimatedUsd: 0.05,
      todayCacheSavedUsd: 0.02,
      todayRequestsCount: 2,
      todayCacheReadReportedEntries: 2,
      todayCacheReadMissingEntries: 0,
      totalEffectiveTokens: 3_000,
      totalInputTokens: 2_000,
      totalOutputTokens: 1_000,
      totalCacheReadTokens: 10_000,
      totalEstimatedUsd: 0.05,
      cacheReadReportedEntries: 2,
      cacheReadMissingEntries: 0,
      burnRatePerMin: 50,
      todayActiveMinutes: 5,
      hourlyToday: Array.from({ length: 24 }, (_, h) => (h === 14 ? 3_000 : 0)),
      byTool: [
        {
          tool: 'claude-code',
          effectiveTokens: 3_000,
          cacheReadTokens: 10_000,
          estimatedUsd: 0.05,
          entriesCount: 2,
          cacheReadReportedEntries: 2,
          cacheReadMissingEntries: 0,
        },
      ],
      byModel: [{ modelFamily: 'claude-sonnet', effectiveTokens: 3_000, cacheReadTokens: 10_000, estimatedUsd: 0.05, entriesCount: 2 }],
      detectedTools: ['claude-code'],
    },
    { deviceId: 'machine:aaaaaaaaaaaa', now: day1 },
  );

  // 设备 B：Codex（缓存字段缺失，绝不覆写设备 A 且保留 missingEntries）
  const resMerged = applyBridgePayloadToCloudState(
    state,
    'u-diag',
    [{ logicalDate: '2026-12-29', hour: 14, tokens: 2_000 }],
    {
      updatedAt: day1.toISOString(),
      windowDays: 30,
      todayLogicalDate: '2026-12-29',
      todayEffectiveTokens: 2_000,
      todayInputTokens: 1_500,
      todayOutputTokens: 500,
      todayCacheCreationTokens: 0,
      todayCacheReadTokens: 0,
      todayEstimatedUsd: 0.03,
      todayRequestsCount: 1,
      todayCacheReadReportedEntries: 0,
      todayCacheReadMissingEntries: 1,
      totalEffectiveTokens: 2_000,
      totalInputTokens: 1_500,
      totalOutputTokens: 500,
      totalCacheReadTokens: 0,
      totalEstimatedUsd: 0.03,
      cacheReadReportedEntries: 0,
      cacheReadMissingEntries: 1,
      burnRatePerMin: 30,
      todayActiveMinutes: 3,
      hourlyToday: Array.from({ length: 24 }, (_, h) => (h === 14 ? 2_000 : 0)),
      byTool: [
        {
          tool: 'codex',
          effectiveTokens: 2_000,
          cacheReadTokens: 0,
          estimatedUsd: 0.03,
          entriesCount: 1,
          cacheReadReportedEntries: 0,
          cacheReadMissingEntries: 1,
        },
      ],
      byModel: [{ modelFamily: 'gpt-5', effectiveTokens: 2_000, cacheReadTokens: 0, estimatedUsd: 0.03, entriesCount: 1 }],
      detectedTools: ['codex'],
    },
    { deviceId: 'machine:bbbbbbbbbbbb', now: day1 },
  );

  const mergedIns = resMerged.snapshot.usageInsights!;
  assert.equal(mergedIns.todayEffectiveTokens, 5_000);
  assert.equal(mergedIns.todayInputTokens, 3_500);
  assert.equal(mergedIns.todayOutputTokens, 1_500);
  assert.equal(mergedIns.todayCacheReadTokens, 10_000);
  assert.equal(mergedIns.todayCacheReadReportedEntries, 2);
  assert.equal(mergedIns.todayCacheReadMissingEntries, 1);
  assert.equal(mergedIns.hourlyToday?.[14], 5_000);
  assert.deepEqual(new Set(mergedIns.byTool.map((t) => t.tool)), new Set(['claude-code', 'codex']));
  assert.deepEqual(new Set(mergedIns.byModel.map((m) => m.modelFamily)), new Set(['claude-sonnet', 'gpt-5']));

  // 仅 cacheRead 增加（buckets 为空）时可正确更新诊断
  const resCacheOnly = applyBridgePayloadToCloudState(
    state,
    'u-diag',
    [],
    {
      ...state.deviceInsights!['machine:aaaaaaaaaaaa']!.insights,
      todayCacheReadTokens: 25_000,
      totalCacheReadTokens: 25_000,
      todayRequestsCount: 3,
      todayCacheReadReportedEntries: 3,
      cacheReadReportedEntries: 3,
    },
    { deviceId: 'machine:aaaaaaaaaaaa', now: day1 },
  );
  assert.equal(resCacheOnly.receipt.insightsUpdated, true);
  assert.equal(resCacheOnly.snapshot.usageInsights?.todayCacheReadTokens, 25_000);

  // 撤销设备 A 后立即清除设备 A 诊断，仅保留设备 B（且设备 B 缓存缺失绝不误报 0%）
  removeDeviceDiagnosticsFromCloudState(state, 'machine:aaaaaaaaaaaa', day1);
  const afterRevoke = state.profile.usageInsights!;
  assert.equal(afterRevoke.todayEffectiveTokens, 2_000);
  assert.equal(afterRevoke.todayCacheReadTokens, 0);
  assert.equal(afterRevoke.todayCacheReadReportedEntries, 0);
  assert.equal(afterRevoke.todayCacheReadMissingEntries, 1);
  assert.deepEqual(afterRevoke.byTool.map((t) => t.tool), ['codex']);

  const cov = computeCacheReadCoverage({
    cacheReadTokens: afterRevoke.todayCacheReadTokens,
    inputTotalTokens: (afterRevoke.todayInputTokens ?? 0) + (afterRevoke.todayCacheCreationTokens ?? 0),
    outputTokens: afterRevoke.todayOutputTokens ?? 0,
    reportedEntries: afterRevoke.todayCacheReadReportedEntries,
    missingEntries: afterRevoke.todayCacheReadMissingEntries,
  });
  assert.equal(cov.status, 'unknown');
  assert.equal(cov.hitRatePct, null);

  // 跨 04:00 到次日（2026-12-30）时，设备 B 昨日 today 数据绝不污染次日视图
  const day2 = new Date('2026-12-30T05:00:00+08:00');
  const snapDay2 = buildPlanetSnapshot(state.profile, day2, 'Asia/Shanghai');
  assert.equal(snapDay2.usageInsights?.todayLogicalDate, '2026-12-30');
  assert.equal(snapDay2.usageInsights?.todayEffectiveTokens, 0);
  assert.equal(snapDay2.usageInsights?.todayInputTokens, 0);
  assert.equal(snapDay2.usageInsights?.todayCacheReadTokens, 0);
});
