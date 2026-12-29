import test from 'node:test';
import assert from 'node:assert/strict';
import { HOURLY_HARD_CAP } from '@lingyu/engine';
import { applyBridgePayloadToCloudState, type CloudState } from '../src/server/cloud.ts';
import { applyPlanetName, buildPlanetSnapshot, createDefaultProfile, getLogicalDate } from '../src/server/store.ts';

function createFreshCloudState(now: Date): CloudState {
  const profile = createDefaultProfile();
  profile.planetStartDate = getLogicalDate(now);
  profile.memoryPlanetChecked = true;
  return {
    profile,
    zone: 'Asia/Shanghai',
    devices: {},
    manual: {},
  };
}

test('云端统一同步：历史桶走 historyBuckets 绝不点亮首星，跨设备同小时叠加受 20M 封顶，同设备重放严格幂等', () => {
  const now = new Date('2026-12-29T15:00:00+08:00');
  const today = getLogicalDate(now);
  const state = createFreshCloudState(now);

  // 先领养命名第 1 颗正式星球
  applyPlanetName(state.profile, '测试星', now);

  // 设备 A 首次同步：携带 2 天历史（historyBuckets）+ 今日 3,000（buckets）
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
      byTool: [{ tool: 'claude-code', effectiveTokens: 3_000, cacheReadTokens: 12_000, estimatedUsd: 0.05, entriesCount: 1, cacheReadReportedEntries: 1, cacheReadMissingEntries: 0 }],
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

  // 严格校验：第 1 颗正式星仅点亮今天 1 块地皮（3,000 Token），2 天历史未污染首星，而是暂存进 bridgePastBuckets
  assert.equal(resA1.snapshot.litDays, 1);
  assert.equal(resA1.snapshot.todayTokens, 3_000);
  assert.equal(resA1.snapshot.totalTokens, 3_000);
  assert.equal(state.profile.bridgePastBuckets?.length, 2);
  assert.equal(resA1.snapshot.usageInsights?.cacheReadMissingEntries, 1);

  // 设备 A 重复回放同一小时桶 → 严格幂等不双计
  const resA2 = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 3_000 }],
    null,
    { deviceId: 'mac-office', now },
  );
  assert.equal(resA2.snapshot.todayTokens, 3_000);

  // 设备 B 同步同一小时 4,500 → 同账号跨设备按小时叠加（3,000 + 4,500 = 7,500）
  const resB = applyBridgePayloadToCloudState(
    state,
    'user-a',
    [{ logicalDate: today, hour: 14, tokens: 4_500 }],
    null,
    { deviceId: 'mac-home', now },
  );
  assert.equal(resB.snapshot.todayTokens, 7_500);
  assert.equal(resB.snapshot.litDays, 1);

  // 跨设备单小时总和超 20M 时严格封顶在 HOURLY_HARD_CAP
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

  // 独立用户 B 状态不受用户 A 影响
  const stateUserB = createFreshCloudState(now);
  const snapB = buildPlanetSnapshot(stateUserB.profile, now);
  assert.equal(snapB.litDays, 0);
  assert.equal(snapB.todayTokens, 0);
});
