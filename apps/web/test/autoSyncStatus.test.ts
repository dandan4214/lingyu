import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveAutoSyncPresentation } from '../src/lib/autoSyncStatus.ts';
import { computeCloudBindingEvidence, type CloudState } from '../src/server/cloud.ts';
import { createDefaultProfile } from '../src/server/store.ts';

function baseCloudState(): CloudState {
  return {
    profile: createDefaultProfile(),
    zone: 'Asia/Shanghai',
    devices: {},
    manual: {},
  };
}

test('一次性星球码导入（含历史数据与 lastSyncAt，但无活跃设备凭证）：必须如实显示「已导入本次用量」+「自动同步未开启」', () => {
  const state = baseCloudState();
  state.profile.lastSyncAt = '2026-12-30T07:30:00Z';
  state.devices['machine:a1b2c3d4e5f6'] = { '2026-12-30#10': 50_000 };

  const evidence = computeCloudBindingEvidence(state, []);
  assert.equal(evidence.hasBinding, true);
  assert.equal(evidence.activeDeviceCount, 0);
  assert.equal(evidence.lastDeviceReportAt, null);

  const pres = resolveAutoSyncPresentation({
    cloud: true,
    isDesktopApp: false,
    bindingEvidence: evidence,
    hasImportedUsage: true,
  });
  assert.equal(pres.mode, 'one_time_only');
  assert.equal(pres.isContinuousSyncConfirmed, false);
  assert.equal(pres.primaryBadge, '已导入本次用量');
  assert.equal(pres.secondaryBadge, '自动同步未开启');
  assert.match(pres.summary, /一次性导入/);
  assert.match(pres.summary, /刷新同步.*仅刷新云端数据/);
});

test('已授权真实设备凭证但尚未收到任何上报：绝不伪装持续在线，显示「采集设备已授权 · 等待首次上报」', () => {
  const state = baseCloudState();
  const evidence = computeCloudBindingEvidence(state, [
    { revoked_at: null, last_used_at: null },
  ]);
  assert.equal(evidence.activeDeviceCount, 1);
  assert.equal(evidence.lastDeviceReportAt, null);

  const pres = resolveAutoSyncPresentation({
    cloud: true,
    isDesktopApp: false,
    bindingEvidence: evidence,
    hasImportedUsage: true,
  });
  assert.equal(pres.mode, 'device_authorized_pending');
  assert.equal(pres.isContinuousSyncConfirmed, false);
  assert.equal(pres.primaryBadge, '采集设备已授权');
  assert.equal(pres.secondaryBadge, '等待首次上报');
});

test('仅有真实活跃设备凭证 + 最近真实设备上报时间（last_used_at）时，才显示「自动同步已连接」与上次上报时间', () => {
  const state = baseCloudState();
  const reportIso = '2026-12-30T08:15:00.000Z';
  const evidence = computeCloudBindingEvidence(state, [
    { revoked_at: '2026-12-29T01:00:00.000Z', last_used_at: '2026-12-29T00:50:00.000Z' },
    { revoked_at: null, last_used_at: reportIso },
  ]);
  assert.equal(evidence.activeDeviceCount, 1);
  assert.equal(evidence.lastDeviceReportAt, reportIso);

  const pres = resolveAutoSyncPresentation({
    cloud: true,
    isDesktopApp: false,
    bindingEvidence: evidence,
    hasImportedUsage: true,
  });
  assert.equal(pres.mode, 'device_connected');
  assert.equal(pres.isContinuousSyncConfirmed, true);
  assert.equal(pres.primaryBadge, '自动同步已连接');
  assert.match(pres.secondaryBadge ?? '', /^上次上报 \d{2}-\d{2} \d{2}:\d{2}$/);
  assert.match(pres.summary, /仅刷新云端最新数据/);

  // 若实时设备列表里该设备已被撤销，立即回退为「已导入本次用量 + 自动同步未开启」
  const afterRevoke = resolveAutoSyncPresentation({
    cloud: true,
    isDesktopApp: false,
    bindingEvidence: evidence,
    devices: [{ status: 'revoked', lastUsedAt: reportIso }],
    hasImportedUsage: true,
  });
  assert.equal(afterRevoke.mode, 'one_time_only');
  assert.equal(afterRevoke.isContinuousSyncConfirmed, false);
  assert.equal(afterRevoke.secondaryBadge, '自动同步未开启');
});

test('核心 UI 接线契约：绑定流程、主工作台刷新按钮、首访讲解与下载提示均如实区分一次性导入与持续采集', () => {
  const guestSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GuestSplitShell.tsx'), 'utf8');
  const bindingSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RobotBindingStage.tsx'), 'utf8');
  const studioSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'), 'utf8');
  const coachSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FirstLaunchCoach.tsx'), 'utf8');
  const profileSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProfileView.tsx'), 'utf8');

  // 1. 绑定完成后明确展示「已导入本次用量」与「自动同步未开启」，不承诺星球码后续自动计入
  assert.ok(guestSrc.includes('已导入本次用量'));
  assert.ok(guestSrc.includes('自动同步未开启'));
  assert.equal(guestSrc.includes('后续写代码会自动计入'), false);
  assert.ok(bindingSrc.includes('已导入本次用量'));
  assert.ok(bindingSrc.includes('自动同步未开启'));
  assert.equal(bindingSrc.includes('后续写代码会自动计入'), false);

  // 2. 地皮视图刷新同步按钮接入统一 handlePrimarySyncAction，并在网页端明确仅刷新云端数据
  assert.match(studioSrc, /data-testid="tile-sync-btn"[\s\S]{0,420}handlePrimarySyncAction/);
  assert.match(studioSrc, /网页端仅刷新云端，自动同步未开启/);
  assert.match(coachSrc, /在网页端，点「刷新同步」只能刷新云端数据/);

  // 3. ProfileView 不再硬编码「多端进度实时同步」，也不假称既有 DMG 包含本轮改动
  assert.equal(profileSrc.includes('多端进度实时同步'), false);
  assert.match(profileSrc, /既有 macOS 桌面内测包/);
});
