import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  applyAdoptionDraw,
  applyHourlyUsage,
  applyPlanetName,
  buildPlanetSnapshot,
  createDefaultProfile,
  dismissMemoryPlanetOfferForProfile,
  forgeMemoryPlanetForProfile,
  getLogicalDate,
  ingestHourlyUsage,
  loadProfile,
  lockPlanetName,
  PlanetAdoptionConflictError,
  PlanetNameLockedError,
  PlanetSettingsLockedError,
  saveTileDailyNote,
  sealCurrentPlanetAndStartNext,
  sealPlanet,
  summarizePastHistoryForMemory,
  updatePlanetSettings,
  withAccountWriteLock,
} from '../src/server/store.ts';
import { generateArchivedPlanet } from '../src/lib/archivedPlanet.ts';
import { generateAdoptionCandidates, generatePlanet } from '@lingyu/engine';
import { verifyLocalWriteRequest } from '../src/server/requestGuard.ts';
import { loadAccounts } from '../src/server/accounts.ts';

test('store：04:00 切日规则、1k 破土点亮、20M 单小时防刷截断与幂等同步', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-store-test-'));
  try {
    // 凌晨 02:30 归属前一个逻辑日
    const earlyMorning = new Date(2026, 10, 28, 2, 30, 0);
    assert.equal(getLogicalDate(earlyMorning), '2026-11-27');

    // 上午 09:00 归属当天
    const now = new Date(2026, 10, 28, 9, 0, 0);
    assert.equal(getLogicalDate(now), '2026-11-28');

    // 1. 小于 1000 不破土
    const r0 = ingestHourlyUsage(
      [{ logicalDate: '2026-11-28', hour: 9, tokens: 500 }],
      { mode: 'set', now, customDir: tmpDir },
    );
    assert.equal(r0.newlyLitCount, 0);
    assert.equal(r0.snapshot.litDays, 0);

    // 2. 跨两天上报：昨天自动定格(frozen=true)，今天破土且超过 20M 自动硬截断为 20M
    const r1 = ingestHourlyUsage(
      [
        { logicalDate: '2026-11-27', hour: 22, tokens: 120_000 },
        { logicalDate: '2026-11-28', hour: 9, tokens: 35_000_000 },
      ],
      { mode: 'set', now, customDir: tmpDir },
    );
    assert.equal(r1.newlyLitCount, 2);
    assert.equal(r1.snapshot.litDays, 2);
    assert.equal(r1.snapshot.todayTokens, 20_000_000);
    const yesterdayTile = r1.snapshot.tiles.find((t) => t.logicalDate === '2026-11-27');
    assert.ok(yesterdayTile);
    assert.equal(yesterdayTile.frozen, true);
    assert.equal(yesterdayTile.ambience, 'night');
    assert.ok(typeof yesterdayTile.landmarkId === 'string' && yesterdayTile.landmarkId.length > 0, '首次点亮应持久化锁定 landmarkId');

    // 3. mode='set' 重复同步完全幂等，绝不翻倍，且已锁定 landmarkId 保持不变
    const r2 = ingestHourlyUsage(
      [{ logicalDate: '2026-11-27', hour: 22, tokens: 120_000 }],
      { mode: 'set', now, customDir: tmpDir },
    );
    assert.equal(r2.newlyLitCount, 0);
    assert.equal(r2.snapshot.litDays, 2);
    const yesterdayTileAfter = r2.snapshot.tiles.find((t) => t.logicalDate === '2026-11-27');
    assert.equal(yesterdayTileAfter?.landmarkId, yesterdayTile.landmarkId);

    // 4. 持久化落盘可重新读取，且 days 中保存了 landmarkId
    const reloaded = loadProfile(tmpDir);
    assert.equal(Object.keys(reloaded.days).length, 2);
    assert.equal(reloaded.days['2026-11-27']?.landmarkId, yesterdayTile.landmarkId);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('store：30 天全亮星球封存入个人星系并自动开启第 2 颗星球', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-seal-test-'));
  try {
    const now = new Date(2026, 10, 30, 14, 0, 0);
    // 仅点亮 1 天时不允许正式封存
    ingestHourlyUsage([{ logicalDate: '2026-11-01', hour: 10, tokens: 50_000 }], { mode: 'set', now, customDir: tmpDir });
    assert.throws(() => sealCurrentPlanetAndStartNext({ now, customDir: tmpDir }), /30 天全亮/);

    // 补齐 30 个有效使用日
    const buckets = Array.from({ length: 30 }, (_, i) => ({
      logicalDate: `2026-11-${String(i + 1).padStart(2, '0')}`,
      hour: i % 2 === 0 ? 22 : 14,
      tokens: 100_000 + i * 25_000,
    }));
    const full = ingestHourlyUsage(buckets, { mode: 'set', now, customDir: tmpDir });
    assert.equal(full.snapshot.litDays, 30);

    // 正式封存第 1 颗星球，开启第 2 颗星球
    const { archived, snapshot } = sealCurrentPlanetAndStartNext({
      now,
      customDir: tmpDir,
      nextSeed: 'LY-2026-NEXT',
    });
    assert.equal(archived.planetNumber, 1);
    assert.equal(archived.litDays, 30);
    assert.equal(archived.peakDayTokens, 100_000 + 29 * 25_000);
    // 封存星球的所有已点亮地皮均永久锁定了 landmarkId
    assert.equal(archived.tiles.filter((t) => t.lit && Boolean(t.landmarkId)).length, 30);
    assert.equal(snapshot.planetNumber, 2);
    assert.equal(snapshot.planetSeed, 'LY-2026-NEXT');
    assert.equal(snapshot.litDays, 0);
    assert.equal(snapshot.archivedPlanets.length, 1);
    assert.equal(snapshot.archivedPlanets[0]!.id, archived.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0-1 回归：封存后按同一 30 天窗口重复同步，新星球依然保持 0/30，新日期才开始点亮', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-p01-test-'));
  try {
    const sealNow = new Date(2026, 10, 30, 14, 0, 0);
    // 先点亮第 1 天跳过回忆星球分流，再补齐 30 天
    ingestHourlyUsage([{ logicalDate: '2026-11-01', hour: 10, tokens: 50_000 }], {
      mode: 'set',
      now: sealNow,
      customDir: tmpDir,
    });
    const buckets30 = Array.from({ length: 30 }, (_, i) => ({
      logicalDate: `2026-11-${String(i + 1).padStart(2, '0')}`,
      hour: 15,
      tokens: 150_000,
    }));
    const full = ingestHourlyUsage(buckets30, { mode: 'set', now: sealNow, customDir: tmpDir });
    assert.equal(full.snapshot.litDays, 30);

    // 封存第 1 颗星球
    const { snapshot: afterSeal } = sealCurrentPlanetAndStartNext({
      now: sealNow,
      customDir: tmpDir,
      nextSeed: 'LY-2026-P2',
    });
    assert.equal(afterSeal.litDays, 0);
    assert.equal(afterSeal.planetNumber, 2);
    assert.equal(afterSeal.planetStartDate, '2026-11-30');

    // 采集器再次全量同步相同的 30 天窗口：必须全部跳过，新星球仍为 0/30
    const replay = ingestHourlyUsage(buckets30, { mode: 'set', now: sealNow, customDir: tmpDir });
    assert.equal(replay.newlyLitCount, 0);
    assert.equal(replay.snapshot.litDays, 0);
    assert.equal(replay.skippedArchivedCount, 30);

    // 次日（12-01）新增真实消耗：旧 30 天依旧被跳过，仅 12-01 点亮新星球第 1 块地皮
    const nextDayNow = new Date(2026, 11, 1, 11, 0, 0);
    const nextSync = ingestHourlyUsage(
      [...buckets30, { logicalDate: '2026-12-01', hour: 10, tokens: 80_000 }],
      { mode: 'set', now: nextDayNow, customDir: tmpDir },
    );
    assert.equal(nextSync.newlyLitCount, 1);
    assert.equal(nextSync.snapshot.litDays, 1);
    assert.equal(nextSync.skippedArchivedCount, 30);
    assert.equal(nextSync.snapshot.todayTokens, 80_000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0-2 回归：全新用户首次同步多天历史日志，自动凝结 0 号「回忆星球」，正式第 1 颗星球仅从今日启程', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-p02-test-'));
  try {
    const now = new Date(2026, 11, 20, 15, 0, 0); // 2026-12-20
    // 构造 22 天历史有效数据（11-28 .. 12-19）+ 今天（12-20）
    const buckets: Array<{ logicalDate: string; hour: number; tokens: number }> = [];
    for (let offset = 22; offset >= 1; offset--) {
      const d = new Date(2026, 11, 20 - offset, 12, 0, 0);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      buckets.push({ logicalDate: `${yyyy}-${mm}-${dd}`, hour: 21, tokens: 300_000 });
    }
    buckets.push({ logicalDate: '2026-12-20', hour: 14, tokens: 95_000 });

    const first = ingestHourlyUsage(buckets, { mode: 'set', now, customDir: tmpDir });
    assert.ok(first.memoryPlanetCreated, '应自动创建 0 号回忆星球');
    assert.equal(first.memoryPlanetCreated.planetNumber, 0);
    assert.equal(first.memoryPlanetCreated.isMemoryPlanet, true);
    assert.equal(first.memoryPlanetCreated.litDays, 22);
    assert.equal(
      first.memoryPlanetCreated.tiles.filter((t) => t.lit && Boolean(t.landmarkId)).length,
      22,
      '回忆星球已点亮地皮应锁定 landmarkId',
    );

    // 正式星球仍编号为第 1 颗，且仅点亮今天 1 块地皮
    assert.equal(first.snapshot.planetNumber, 1);
    assert.equal(first.snapshot.planetStartDate, '2026-12-20');
    assert.equal(first.snapshot.litDays, 1);
    assert.equal(first.snapshot.todayTokens, 95_000);
    assert.equal(first.snapshot.archivedPlanets.length, 1);

    // 再次同步同一批 23 天窗口完全幂等：不重复建回忆星，也不把历史 22 天灌入第 1 颗星球
    const second = ingestHourlyUsage(buckets, { mode: 'set', now, customDir: tmpDir });
    assert.equal(second.memoryPlanetCreated, null);
    assert.equal(second.newlyLitCount, 0);
    assert.equal(second.snapshot.litDays, 1);
    assert.equal(second.snapshot.archivedPlanets.length, 1);
    assert.equal(second.skippedArchivedCount, 22);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0-3 回归：未破土星球允许设置开局种子/母题，一旦破土服务端强制拒绝换芯修改', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-p03-test-'));
  try {
    const now = new Date(2026, 11, 20, 12, 0, 0);
    // 0 天未破土时允许自定义开局种子和母题
    const initSnap = updatePlanetSettings(
      { planetSeed: 'LY-OPENING-01', themeOverride: 'astral_sea' },
      { now, customDir: tmpDir },
    );
    assert.equal(initSnap.planetSeed, 'LY-OPENING-01');
    assert.equal(initSnap.themeOverride, 'astral_sea');
    assert.equal(initSnap.settingsLocked, false);

    // 点亮第 1 块地皮后，设置自动锁定
    const lit = ingestHourlyUsage([{ logicalDate: '2026-12-20', hour: 11, tokens: 50_000 }], {
      mode: 'set',
      now,
      customDir: tmpDir,
    });
    assert.equal(lit.snapshot.litDays, 1);
    assert.equal(lit.snapshot.settingsLocked, true);
    const lockedLandmarkId = lit.snapshot.tiles.find((t) => t.lit)?.landmarkId;
    assert.ok(lockedLandmarkId);

    // 尝试改种子或改母题均抛出 PlanetSettingsLockedError (409)
    assert.throws(
      () => updatePlanetSettings({ planetSeed: 'LY-HACK-999' }, { now, customDir: tmpDir }),
      (err: unknown) => err instanceof PlanetSettingsLockedError && err.statusCode === 409,
    );
    assert.throws(
      () => updatePlanetSettings({ themeOverride: 'volcanic' }, { now, customDir: tmpDir }),
      (err: unknown) => err instanceof PlanetSettingsLockedError && err.statusCode === 409,
    );

    // 原种子、母题与已锁定 landmarkId 丝毫未变
    const reloaded = loadProfile(tmpDir);
    assert.equal(reloaded.planetSeed, 'LY-OPENING-01');
    assert.equal(reloaded.themeOverride, 'astral_sea');
    assert.equal(reloaded.days['2026-12-20']?.landmarkId, lockedLandmarkId);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P1-5 回归：满 30 块待封存期间产生的新有效日期暂存并在封存后自动结转点亮新星', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-overflow-test-'));
  try {
    const now = new Date(2026, 11, 2, 16, 0, 0); // 2026-12-02
    ingestHourlyUsage([{ logicalDate: '2026-11-01', hour: 10, tokens: 50_000 }], {
      mode: 'set',
      now,
      customDir: tmpDir,
    });
    const buckets30 = Array.from({ length: 30 }, (_, i) => ({
      logicalDate: `2026-11-${String(i + 1).padStart(2, '0')}`,
      hour: 15,
      tokens: 120_000,
    }));
    ingestHourlyUsage(buckets30, { mode: 'set', now, customDir: tmpDir });

    // 满 30 块尚未封存时，又新增 12-01、12-02 两天消耗
    const withOverflow = ingestHourlyUsage(
      [
        { logicalDate: '2026-12-01', hour: 14, tokens: 90_000 },
        { logicalDate: '2026-12-02', hour: 11, tokens: 110_000 },
      ],
      { mode: 'set', now, customDir: tmpDir },
    );
    assert.equal(withOverflow.snapshot.litDays, 30);
    assert.equal(withOverflow.snapshot.pendingOverflowDays, 2);

    // 封存后，暂存的 2 天自动点亮第 2 颗星球的前 2 块地皮，且旧 30 天仍被隔离
    const { archived, snapshot: nextSnap } = sealCurrentPlanetAndStartNext({
      now,
      customDir: tmpDir,
      nextSeed: 'LY-2026-CARRY',
    });
    assert.equal(archived.litDays, 30);
    assert.equal(nextSnap.planetNumber, 2);
    assert.equal(nextSnap.litDays, 2);
    assert.equal(nextSnap.pendingOverflowDays, 0);
    assert.equal(nextSnap.todayTokens, 110_000);
    assert.equal(nextSnap.planetStartDate, '2026-12-01');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P1-3 回归：本地写接口拦截跨站 Origin/Sec-Fetch-Site，放行同源本地与有效 syncToken', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-guard-test-'));
  try {
    const accounts = loadAccounts(tmpDir);
    const validToken = accounts[0]!.syncToken;

    // 外部站点 Origin 必须拦截
    const evilOriginReq = new Request('http://127.0.0.1:3840/api/planet', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com' },
    });
    const r1 = verifyLocalWriteRequest(evilOriginReq, { customDir: tmpDir });
    assert.equal(r1.ok, false);
    if (!r1.ok) assert.equal(r1.status, 403);

    // 跨站 Sec-Fetch-Site 必须拦截
    const crossSiteReq = new Request('http://127.0.0.1:3840/api/galaxy/archive', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    const r2 = verifyLocalWriteRequest(crossSiteReq, { customDir: tmpDir });
    assert.equal(r2.ok, false);

    // 本机同源请求放行
    const localReq = new Request('http://127.0.0.1:3840/api/planet', {
      method: 'POST',
      headers: { origin: 'http://127.0.0.1:3840', 'sec-fetch-site': 'same-origin' },
    });
    assert.equal(verifyLocalWriteRequest(localReq, { customDir: tmpDir }).ok, true);

    // 携带有效 syncToken 的采集客户端放行
    const cliReq = new Request('http://127.0.0.1:3840/api/usage/hourly', {
      method: 'POST',
      headers: { 'x-lingyu-token': validToken },
    });
    assert.equal(verifyLocalWriteRequest(cliReq, { customDir: tmpDir }).ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P1-4 & P1-7 回归：手动录入打标透传至封存档案，且并发写队列严格串行不丢更新', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-lock-manual-test-'));
  try {
    const now = new Date(2026, 11, 20, 15, 0, 0);
    // 1. 并发 5 次 add 写入同一小时，验证进程内写队列锁不丢一次累加
    await Promise.all(
      Array.from({ length: 5 }, () =>
        withAccountWriteLock(
          async () => {
            await new Promise((r) => setTimeout(r, 8));
            return ingestHourlyUsage([{ logicalDate: '2026-12-20', hour: 15, tokens: 10_000 }], {
              mode: 'add',
              now,
              customDir: tmpDir,
              source: 'manual',
            });
          },
          tmpDir,
        ),
      ),
    );

    const profile = loadProfile(tmpDir);
    assert.equal(profile.days['2026-12-20']?.hourly['15'], 50_000);
    assert.equal(profile.days['2026-12-20']?.hasManualEntry, true);

    // 2. 封存后 hasManualEntries 标志透传到归档记录
    const { archived, snapshot: nextSnap } = sealCurrentPlanetAndStartNext({
      now,
      customDir: tmpDir,
      force: true,
    });
    assert.equal(archived.hasManualEntries, true);
    assert.equal(nextSnap.hasManualEntries, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v6 回归：首次领养星球命名后永久锁定，每日一句话持久化并随封存归档', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-v6-name-note-'));
  try {
    const now = new Date(2026, 11, 22, 16, 0, 0);
    // 1. 首次命名成功并锁定
    const named = lockPlanetName('微光之屿', { customDir: tmpDir, now });
    assert.equal(named.planetName, '微光之屿');
    assert.equal(named.planetNameLocked, true);

    // 2. 再次尝试改名必须抛出 409 PlanetNameLockedError
    assert.throws(
      () => lockPlanetName('想偷偷改名', { customDir: tmpDir, now }),
      (err: unknown) => err instanceof PlanetNameLockedError && err.statusCode === 409,
    );

    // 3. 当日破土后可写入每日一句话记录
    const ingested = ingestHourlyUsage([{ logicalDate: '2026-12-22', hour: 16, tokens: 150_000 }], {
      mode: 'set',
      now,
      customDir: tmpDir,
    });
    const litTileIdx = ingested.snapshot.todayTileIndex!;
    const withNote = saveTileDailyNote(
      { logicalDate: '2026-12-22', tileIndex: litTileIdx, note: '完成了 3D 星球法线旋转和环绕物像素升级' },
      { customDir: tmpDir, now },
    );
    assert.equal(withNote.tiles[litTileIdx]?.dailyNote, '完成了 3D 星球法线旋转和环绕物像素升级');

    // 4. 封存后归档保留专属星名与一句话，同时下一颗新星解锁重新命名权限
    const { archived, snapshot: nextSnap } = sealCurrentPlanetAndStartNext({
      now,
      customDir: tmpDir,
      force: true,
    });
    assert.equal(archived.planetName, '微光之屿');
    assert.equal(archived.tiles[litTileIdx]?.dailyNote, '完成了 3D 星球法线旋转和环绕物像素升级');
    assert.equal(nextSnap.planetNameLocked, false);
    assert.equal(nextSnap.customPlanetName, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('0 号回忆星主动凝结引导：新账号凝结历史足迹不污染第 1 颗正式星，且幂等可跳过', () => {
  const now = new Date(2026, 11, 25, 14, 0, 0); // 2026-12-25
  const profile = createDefaultProfile();
  profile.planetStartDate = '2026-12-25';
  profile.memoryPlanetChecked = true;

  const historyBuckets = [
    { logicalDate: '2026-12-10', hour: 10, tokens: 85_000 },
    { logicalDate: '2026-12-11', hour: 15, tokens: 240_000 },
    { logicalDate: '2026-12-12', hour: 21, tokens: 620_000 },
    { logicalDate: '2026-12-25', hour: 11, tokens: 50_000 }, // 今日桶不计入历史回忆星
  ];

  // 1. 探测历史足迹：仅统计早于今日的 3 天
  const summary = summarizePastHistoryForMemory(profile, historyBuckets, now);
  assert.equal(summary.eligible, true);
  assert.equal(summary.pastDays, 3);
  assert.equal(summary.earliestDate, '2026-12-10');
  assert.equal(summary.latestDate, '2026-12-12');

  // 2. 用户确认凝结 0 号回忆星
  const forged = forgeMemoryPlanetForProfile(profile, historyBuckets, now);
  assert.ok(forged.memoryPlanet);
  assert.equal(forged.memoryPlanet!.isMemoryPlanet, true);
  assert.equal(forged.memoryPlanet!.planetNumber, 0);
  assert.equal(forged.memoryPlanet!.litDays, 3);
  assert.equal(forged.snapshot.litDays, 0, '第 1 颗正式星保持 0/30 干净起步');
  assert.equal(forged.snapshot.memoryPlanetOfferPending, false);
  assert.equal(forged.snapshot.archivedPlanets.length, 1);

  // 3. 重复凝结幂等，不会生成第 2 颗回忆星
  const secondForge = forgeMemoryPlanetForProfile(profile, historyBuckets, now);
  assert.equal(secondForge.snapshot.archivedPlanets.length, 1);

  // 4. 另起新号选择「从零开始」后不再提示
  const freshSkipProfile = createDefaultProfile();
  const skippedSnap = dismissMemoryPlanetOfferForProfile(freshSkipProfile, now);
  assert.equal(skippedSnap.memoryPlanetOfferPending, false);
  assert.equal(summarizePastHistoryForMemory(freshSkipProfile, historyBuckets, now).eligible, false);
});

test('0 号回忆星近 60 天窗口回归：分散 35 个有效活跃日穿插休息日，精确截取最近 30 个有效日点亮 30/30 满星', () => {
  const now = new Date(2026, 11, 28, 14, 0, 0); // 2026-12-28
  const profile = createDefaultProfile();
  profile.planetStartDate = '2026-12-28';
  profile.memoryPlanetChecked = true;

  const formatDate = (daysAgo: number) => {
    const d = new Date(2026, 11, 28 - daysAgo, 12, 0, 0);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // 在近 60 天内（59 天前 ~ 1 天前）构造 35 个分散的有效活跃日，中间穿插 0 Token / <1k Token 休息日
  const buckets: Array<{ logicalDate: string; hour: number; tokens: number }> = [];
  const activeEntries: Array<{ logicalDate: string; tokens: number }> = [];
  for (let daysAgo = 59; daysAgo >= 1; daysAgo--) {
    const logicalDate = formatDate(daysAgo);
    // 每 5 天中安排约 3 天活跃、2 天休息（共挑出精确 35 个有效活跃日）
    const isRestDay = daysAgo % 5 === 0 || daysAgo % 5 === 3;
    if (isRestDay && activeEntries.length + daysAgo > 35) {
      // 穿插 0 Token 与低于 1k 破土阈值的微弱记录，均不应计入有效活跃日
      buckets.push({ logicalDate, hour: 10, tokens: daysAgo % 2 === 0 ? 0 : 600 });
      continue;
    }
    if (activeEntries.length < 35) {
      const tokens = 50_000 + (activeEntries.length + 1) * 10_000;
      activeEntries.push({ logicalDate, tokens });
      buckets.push({ logicalDate, hour: 15, tokens });
    } else {
      buckets.push({ logicalDate, hour: 10, tokens: 0 });
    }
  }
  assert.equal(activeEntries.length, 35, '测试夹具应精确包含 35 个有效活跃日');

  // 额外混入今日有效桶，不应计入 0 号回忆星
  buckets.push({ logicalDate: '2026-12-28', hour: 11, tokens: 120_000 });

  const expectedLast30 = activeEntries.slice(-30);
  const expectedTotalTokens = expectedLast30.reduce((sum, item) => sum + item.tokens, 0);

  // 1. summarizePastHistoryForMemory 精确截取最近 30 个有效活跃日
  const summary = summarizePastHistoryForMemory(profile, buckets, now);
  assert.equal(summary.eligible, true);
  assert.equal(summary.pastDays, 30);
  assert.equal(summary.earliestDate, expectedLast30[0]!.logicalDate);
  assert.equal(summary.latestDate, expectedLast30[29]!.logicalDate);
  assert.equal(summary.totalTokens, expectedTotalTokens);

  // 2. forgeMemoryPlanetForProfile 精确点亮满 30/30 块，且不污染第 1 颗正式星
  const forged = forgeMemoryPlanetForProfile(profile, buckets, now);
  assert.ok(forged.memoryPlanet);
  assert.equal(forged.memoryPlanet!.planetNumber, 0);
  assert.equal(forged.memoryPlanet!.isMemoryPlanet, true);
  assert.equal(forged.memoryPlanet!.litDays, 30);
  assert.equal(forged.memoryPlanet!.totalTokens, expectedTotalTokens);
  const litTiles = forged.memoryPlanet!.tiles.filter((t) => t.lit);
  assert.equal(litTiles.length, 30);
  assert.equal(
    litTiles.filter((t) => Boolean(t.landmarkId)).length,
    30,
    '30 块回忆地皮应全部锁定 landmarkId',
  );
  assert.deepEqual(
    litTiles.map((t) => t.logicalDate).sort(),
    expectedLast30.map((item) => item.logicalDate),
  );
  assert.equal(forged.snapshot.litDays, 0, '第 1 颗正式星保持 0/30 干净起步');
  assert.equal(forged.snapshot.archivedPlanets.length, 1);
});

test('v6.2：usageInsights 持久化与旧 state.json 缺省字段向后兼容', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-insights-store-'));
  try {
    const now = new Date(2026, 11, 25, 16, 0, 0);
    // 1. 模拟旧版无 usageInsights 字段的 state.json，加载后应优雅降级为 null
    const legacyProfile = createDefaultProfile();
    delete legacyProfile.usageInsights;
    fs.writeFileSync(path.join(tmpDir, 'state.json'), JSON.stringify(legacyProfile), 'utf8');
    const loadedLegacy = loadProfile(tmpDir);
    assert.equal(loadedLegacy.usageInsights, null);

    // 2. 写入带 usageInsights 的同步结果，验证持久化与快照透传
    const sampleInsights = {
      updatedAt: now.toISOString(),
      windowDays: 30,
      todayLogicalDate: '2026-12-25',
      todayEffectiveTokens: 120_000,
      todayCacheReadTokens: 800_000,
      todayEstimatedUsd: 1.42,
      totalEffectiveTokens: 120_000,
      totalCacheReadTokens: 800_000,
      totalEstimatedUsd: 1.42,
      burnRatePerMin: 2000,
      todayActiveMinutes: 12,
      byTool: [
        { tool: 'claude-code' as const, effectiveTokens: 80_000, cacheReadTokens: 600_000, estimatedUsd: 1.1, entriesCount: 10 },
        { tool: 'gemini-cli' as const, effectiveTokens: 40_000, cacheReadTokens: 200_000, estimatedUsd: 0.32, entriesCount: 4 },
      ],
      byModel: [
        { modelFamily: 'claude-sonnet', effectiveTokens: 80_000, cacheReadTokens: 600_000, estimatedUsd: 1.1, entriesCount: 10 },
        { modelFamily: 'gemini-2.5', effectiveTokens: 40_000, cacheReadTokens: 200_000, estimatedUsd: 0.32, entriesCount: 4 },
      ],
      detectedTools: ['claude-code' as const, 'gemini-cli' as const],
    };

    const ingested = ingestHourlyUsage([{ logicalDate: '2026-12-25', hour: 16, tokens: 120_000 }], {
      mode: 'set',
      now,
      customDir: tmpDir,
      usageInsights: sampleInsights,
    });

    assert.equal(ingested.snapshot.todayTokens, 120_000);
    assert.equal(ingested.snapshot.usageInsights?.todayCacheReadTokens, 800_000);
    assert.equal(ingested.snapshot.usageInsights?.burnRatePerMin, 2000);
    assert.equal(ingested.snapshot.usageInsights?.byTool.length, 2);

    // 3. 重新从磁盘读取验证持久化成功
    const reloaded = loadProfile(tmpDir);
    assert.equal(reloaded.usageInsights?.todayEstimatedUsd, 1.42);
    assert.deepEqual(reloaded.usageInsights?.detectedTools, ['claude-code', 'gemini-cli']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v6.2 阶段 B：lockPlanetName 支持三选一 candidateIndex 锁定、409 防重锁与旧客户端兼容', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-v62-adopt-'));
  try {
    const now = new Date(2026, 11, 25, 20, 0, 0);
    const initial = loadProfile(tmpDir);
    const candidates = generateAdoptionCandidates(initial.planetSeed, 1);

    // 1. 非法 candidateIndex 返回参数校验失败
    assert.throws(() => lockPlanetName('星海号', { customDir: tmpDir, now, candidateIndex: 3 }));
    assert.throws(() => lockPlanetName('星海号', { customDir: tmpDir, now, candidateIndex: -1 }));

    // 2. 选择第 2 颗候选星（candidateIndex = 1）并落户命名
    const adopted = lockPlanetName('苍穹测绘星', { customDir: tmpDir, now, candidateIndex: 1 });
    assert.equal(adopted.planetSeed, candidates[1].seed);
    assert.equal(adopted.planetName, '苍穹测绘星');
    assert.equal(adopted.planetNameLocked, true);

    // 3. 已锁定时再次提交（无论是否传 candidateIndex）均抛出 409 PlanetNameLockedError
    assert.throws(
      () => lockPlanetName('重刷星球', { customDir: tmpDir, now, candidateIndex: 2 }),
      (err: unknown) => err instanceof PlanetNameLockedError && err.statusCode === 409,
    );

    // 4. 旧客户端不传 candidateIndex 时完全向后兼容，保持原种子不变并锁定星名
    const legacyProfile = createDefaultProfile();
    const originalSeed = legacyProfile.planetSeed;
    const legacySnap = applyPlanetName(legacyProfile, '旧版命名星', now);
    assert.equal(legacySnap.planetSeed, originalSeed);
    assert.equal(legacySnap.planetName, '旧版命名星');
    assert.equal(legacySnap.planetNameLocked, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('同一颗待领养星球只有一次换批，过期批次不能确认', () => {
  const profile = createDefaultProfile();
  const first = applyAdoptionDraw(profile);
  assert.equal(first.refreshed, false);
  assert.deepEqual(applyAdoptionDraw(profile), first);
  const fresh = applyAdoptionDraw(profile, true);
  assert.equal(fresh.refreshed, true);
  assert.notEqual(fresh.roundId, first.roundId);
  const reloaded = JSON.parse(JSON.stringify(profile)) as typeof profile;
  assert.deepEqual(applyAdoptionDraw(reloaded, true), fresh);
  assert.deepEqual(applyAdoptionDraw(reloaded), fresh);
  const staleCandidate = generateAdoptionCandidates(profile.planetSeed, 1, [], first.roundId)[0];
  assert.throws(() => applyPlanetName(profile, '旧批次', new Date(), {
    candidateIndex: staleCandidate.index, candidateSeed: staleCandidate.seed, roundId: first.roundId,
  }), PlanetAdoptionConflictError);
  const candidate = generateAdoptionCandidates(profile.planetSeed, 1, [], fresh.roundId)[0];
  const adopted = applyPlanetName(profile, '已领养', new Date(), {
    candidateIndex: candidate.index, candidateSeed: candidate.seed, roundId: fresh.roundId,
  });
  assert.equal(adopted.planetSeed, candidate.seed);
  assert.throws(() => applyAdoptionDraw(profile, true), PlanetAdoptionConflictError);
});

test('领养前暂存用量，确认后使用当轮所选星球的同一套地皮', () => {
  const profile = createDefaultProfile();
  profile.planetSeed = 'LY-2026-ADOPT';
  const now = new Date(2026, 11, 25, 20);
  const day = getLogicalDate(now);
  const pending = applyHourlyUsage(profile, [{ logicalDate: day, hour: 20, tokens: 5400 }], {
    now,
    deferUntilAdopted: true,
  }).snapshot;
  assert.equal(pending.todayTokens, 5400);
  assert.equal(pending.todayTileIndex, null);
  assert.equal(pending.litDays, 0);
  assert.equal(pending.settingsLocked, false);

  for (let round = 1; round < 128; round++) {
    const roundId = round.toString(16).padStart(16, '0');
    const candidates = generateAdoptionCandidates(profile.planetSeed, 1, [], roundId);
    const candidate = candidates.find(({ planet: { archetype } }) =>
      archetype.primaryMedium === 'starlight' && archetype.secondaryMedium === 'land',
    );
    if (!candidate) continue;
    assert.throws(
      () => applyPlanetName(profile, '过期星', now, {
        candidateIndex: candidate.index,
        candidateSeed: candidate.seed + '-stale',
        roundId,
      }),
      PlanetAdoptionConflictError,
    );
    assert.equal(profile.planetNameLocked, false);

    const adopted = applyPlanetName(profile, '青星原验收星', now, {
      candidateIndex: candidate.index,
      candidateSeed: candidate.seed,
      roundId,
    });
    assert.equal(adopted.todayTokens, 5400);
    assert.equal(adopted.litDays, 1);
    assert.equal(adopted.planetSeed, candidate.seed);
    assert.equal(adopted.themeOverride, 'auto');
    const actual = generatePlanet(adopted.planetSeed);
    assert.deepEqual(actual.tiles, candidate.planet.tiles);
    assert.equal(adopted.todayTileIndex, candidate.planet.tiles.find((tile) => tile.revealOrder === 0)?.index);
    assert.deepEqual([...new Set(actual.tiles.map((tile) => tile.medium))].sort(), ['land', 'starlight']);
    return;
  }
  assert.fail('未抽到液态星光 × 陆地的回归测试候选');
});

test('均衡的陆地与液态星光两种主次组合可点满 30 块地皮而不重复奇观', () => {
  const now = new Date(2026, 11, 28, 12);
  const days = Array.from({ length: 30 }, (_, index) => ({
    logicalDate: getLogicalDate(new Date(2026, 11, 28 - index, 12)),
    hour: 12,
    tokens: 5400,
  }));

  for (const [roundId, archetypeId] of [
    ['0000000000000004', 'starlight_x_land'],
    ['0000000000000014', 'land_x_starlight'],
  ] as const) {
    const profile = createDefaultProfile();
    profile.planetSeed = 'LY-2026-A7';
    const candidate = generateAdoptionCandidates(profile.planetSeed, 1, [], roundId)[0];
    assert.equal(candidate.archetypeId, archetypeId);
    const landCount = candidate.planet.tiles.filter((tile) => tile.medium === 'land').length;
    assert.ok(landCount >= 13 && landCount <= 17);

    applyPlanetName(profile, '双境验收星', now, {
      candidateIndex: candidate.index,
      candidateSeed: candidate.seed,
      roundId,
    });
    const grown = applyHourlyUsage(profile, days, { now, enableMemoryPlanet: false }).snapshot;
    assert.equal(grown.litDays, 30);
    const landmarks = grown.tiles.map((tile) => tile.landmarkId).filter(Boolean);
    assert.equal(landmarks.length, 30);
    assert.equal(new Set(landmarks).size, 30);
  }
});

test('旧星球已点亮时拒绝候选换芯，就地命名仍可完成', () => {
  const profile = createDefaultProfile();
  const now = new Date(2026, 11, 25, 20);
  const initial = applyHourlyUsage(profile, [{ logicalDate: getLogicalDate(now), hour: 20, tokens: 5400 }], {
    now,
  }).snapshot;
  const candidate = generateAdoptionCandidates(profile.planetSeed, 1)[0];
  assert.throws(() => applyPlanetName(profile, '不应保存', now, {
    candidateIndex: candidate.index,
  }), PlanetAdoptionConflictError);
  assert.equal(profile.planetNameLocked, false);
  const named = applyPlanetName(profile, '延续旧星', now);
  assert.equal(named.planetSeed, initial.planetSeed);
  assert.equal(named.todayTileIndex, initial.todayTileIndex);
  assert.equal(named.todayTokens, initial.todayTokens);
});

test('边界防御：旧 state.json 某日缺省 hourly 字段或 days 为 null 时不崩溃', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-legacy-guard-'));
  try {
    const now = new Date(2026, 11, 25, 18, 0, 0);
    // 1. days 为 null 时安全重建默认档案，不抛出 TypeError
    fs.writeFileSync(
      path.join(tmpDir, 'state.json'),
      JSON.stringify({ planetSeed: 'LY-2026-BAD', days: null, archivedPlanets: [] }),
      'utf8',
    );
    const recovered = loadProfile(tmpDir);
    assert.equal(typeof recovered.days, 'object');
    assert.ok(recovered.days !== null && !Array.isArray(recovered.days));

    // 2. 某天记录缺少 hourly 字段时，buildPlanetSnapshot 优雅降级为 0 Token 不崩溃
    const brokenDayProfile = createDefaultProfile();
    brokenDayProfile.days['2026-12-25'] = {
      logicalDate: '2026-12-25',
      tileIndex: 0,
      hourly: undefined as unknown as Record<string, number>,
      easterEggUnlocked: false,
      frozen: false,
      updatedAt: now.toISOString(),
    };
    const snap = buildPlanetSnapshot(brokenDayProfile, now);
    assert.equal(snap.todayTokens, 0);
    assert.equal(snap.tiles.length, 30);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('星系归档：自动地貌与显式母题封存、回看及旧档读取保持原样', () => {
  const now = new Date(2026, 10, 30, 14);
  const base = { ...createDefaultProfile(), planetSeed: 'LY-2026-38CF' };
  const chosen = generateAdoptionCandidates(base.planetSeed, 1, [], 'fedcba9876543210')[1];
  for (const themeOverride of ['auto', chosen.planet.theme] as const) {
    const profile = { ...createDefaultProfile(), planetSeed: chosen.seed, themeOverride, planetNameLocked: true };
    const expected = generatePlanet(chosen.seed, themeOverride === 'auto' ? {} : { themeOverride });
    const days = Array.from({ length: 30 }, (_, i) => ({
      logicalDate: `2026-11-${String(i + 1).padStart(2, '0')}`, hour: 12, tokens: 1600,
    }));
    profile.planetStartDate = days[0]!.logicalDate;
    applyHourlyUsage(profile, days, { now, enableMemoryPlanet: false });
    const { archived } = sealPlanet(profile, { now });
    assert.equal(archived.themeOverride, themeOverride);
    assert.deepEqual(generateArchivedPlanet(archived), expected);
    const legacy = { ...archived, themeOverride: undefined };
    assert.deepEqual(generateArchivedPlanet(legacy), expected);
  }
});

test('寻星确认：丢失响应后仅原批次原候选和原名字可重试', () => {
  const profile = createDefaultProfile();
  const { roundId } = applyAdoptionDraw(profile);
  const [, selection, other] = generateAdoptionCandidates(profile.planetSeed, 1, [], roundId);
  const picked = { candidateIndex: 1, candidateSeed: selection.seed, roundId };
  const now = new Date(2026, 10, 30, 14);
  const saved = applyPlanetName(profile, '已领养', now, picked);
  assert.deepEqual(applyPlanetName(profile, '已领养', now, picked), saved);
  assert.throws(() => applyPlanetName(profile, '已有名字', now, picked), PlanetNameLockedError);
  assert.throws(() => applyPlanetName(profile, '已领养', now, { ...picked, candidateIndex: 0 }), PlanetNameLockedError);
  assert.throws(() => applyPlanetName(profile, '已领养', now, { ...picked, candidateIndex: 2, candidateSeed: other.seed }), PlanetNameLockedError);
});

test('寻星批次固定地貌历史，同一账号另一会话生成回忆星时仍可确认原候选', () => {
  const profile = createDefaultProfile();
  const now = new Date(2026, 10, 30, 14);
  const initial = applyAdoptionDraw(profile);
  const seed = generateAdoptionCandidates(profile.planetSeed, 1, [], initial.roundId)[2].seed;
  const memory = forgeMemoryPlanetForProfile(profile, [
    { logicalDate: '2026-11-25', hour: 12, tokens: 2500 },
    { logicalDate: '2026-11-26', hour: 12, tokens: 3600 },
  ], now);
  assert.ok(memory.memoryPlanet);
  assert.ok(memory.snapshot.seenMedia?.length);
  assert.deepEqual(applyAdoptionDraw(profile), initial);
  assert.deepEqual(initial.basis?.seenMedia, []);
  const confirmed = applyPlanetName(profile, '本轮所选星球', now, {
    candidateIndex: 2, roundId: initial.roundId, candidateSeed: seed,
  });
  assert.equal(confirmed.planetSeed, seed);
});

test('回归：LY-KEY 含 30 天历史 + 今天 1 天时，第 1 颗正式新星严格仅点亮今天 1 块（收入/跳过 0 号星双分支）', () => {
  const now = new Date(2026, 11, 29, 16, 0, 0);
  const today = getLogicalDate(now);
  const historyBuckets = Array.from({ length: 30 }, (_, i) => ({
    logicalDate: getLogicalDate(new Date(now.getTime() - (30 - i) * 86_400_000)),
    hour: 14,
    tokens: 25_000,
  }));
  const todayBuckets = [{ logicalDate: today, hour: 15, tokens: 120_000 }];

  // 分支 A：选「收入零号回忆星」→ 生成 1 颗 30 块 0 号星 + 第 1 颗正式新星严格仅 litDays === 1
  const profileWithMemory = createDefaultProfile();
  profileWithMemory.planetStartDate = today;
  applyHourlyUsage(profileWithMemory, todayBuckets, { now, deferUntilAdopted: true });
  const forged = forgeMemoryPlanetForProfile(profileWithMemory, historyBuckets, now, {
    seedOverride: 'LY-MEM-STAR-01',
    themeOverride: 'astral_sea',
  });
  assert.ok(forged.memoryPlanet);
  assert.equal(forged.memoryPlanet.isMemoryPlanet, true);
  assert.equal(forged.memoryPlanet.litDays, 30);
  assert.equal(forged.memoryPlanet.planetSeed, 'LY-MEM-STAR-01');
  const adoptedA = applyPlanetName(profileWithMemory, '第一颗正式星', now);
  assert.equal(adoptedA.litDays, 1);
  assert.equal(adoptedA.todayTokens, 120_000);
  assert.equal(adoptedA.archivedPlanets.length, 1);

  // 分支 B：选「暂不需要零号回忆星」→ 无 0 号星 + 第 1 颗正式新星严格仅 litDays === 1（后续回扫历史也不污染）
  const profileWithoutMemory = createDefaultProfile();
  applyHourlyUsage(profileWithoutMemory, todayBuckets, { now, deferUntilAdopted: true });
  dismissMemoryPlanetOfferForProfile(profileWithoutMemory, now);
  assert.equal(profileWithoutMemory.planetStartDate, today);
  // 模拟后续意外回扫 30 天历史，水位线必须拦截
  applyHourlyUsage(profileWithoutMemory, [...historyBuckets, ...todayBuckets], {
    now,
    deferUntilAdopted: true,
  });
  const adoptedB = applyPlanetName(profileWithoutMemory, '纯净新星', now);
  assert.equal(adoptedB.archivedPlanets.length, 0);
  assert.equal(adoptedB.litDays, 1);
  assert.equal(adoptedB.todayTokens, 120_000);
});
