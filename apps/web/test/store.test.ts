import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getLogicalDate, ingestHourlyUsage, loadProfile } from '../src/server/store.ts';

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

    // 3. mode='set' 重复同步完全幂等，绝不翻倍
    const r2 = ingestHourlyUsage(
      [{ logicalDate: '2026-11-27', hour: 22, tokens: 120_000 }],
      { mode: 'set', now, customDir: tmpDir },
    );
    assert.equal(r2.newlyLitCount, 0);
    assert.equal(r2.snapshot.litDays, 2);

    // 4. 持久化落盘可重新读取
    const reloaded = loadProfile(tmpDir);
    assert.equal(Object.keys(reloaded.days).length, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
