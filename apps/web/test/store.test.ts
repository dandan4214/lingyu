import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getLogicalDate, ingestHourlyUsage, loadProfile, sealCurrentPlanetAndStartNext } from '../src/server/store.ts';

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
