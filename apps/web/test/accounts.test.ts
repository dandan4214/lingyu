import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ACCOUNT_COOKIE_NAME,
  createAccount,
  listAccountSummaries,
  renameAccount,
  resolveRequestAccount,
} from '../src/server/accounts.ts';
import { ingestHourlyUsage, loadProfile } from '../src/server/store.ts';

test('多账号独立星球存储：每个账号拥有专属星球类型且物理隔离互不串扰', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-accounts-test-'));
  try {
    const now = new Date(2026, 11, 20, 15, 0, 0);

    // 默认账号自动存在
    const initial = listAccountSummaries(tmpDir, now);
    assert.equal(initial.length, 1);
    assert.equal(initial[0]!.id, 'default');

    // 创建两个独立账号，分别指定不同生态母题
    const accA = createAccount(
      { displayName: '火山星主', avatarEmoji: '🌋', themeOverride: 'volcanic' },
      { customDir: tmpDir, now },
    );
    const accB = createAccount(
      { displayName: '冰原星主', avatarEmoji: '❄️', themeOverride: 'frost_tundra' },
      { customDir: tmpDir, now },
    );

    assert.notEqual(accA.account.id, accB.account.id);
    assert.notEqual(accA.account.planetSeed, accB.account.planetSeed);
    assert.equal(accA.account.theme, 'volcanic');
    assert.equal(accB.account.theme, 'frost_tundra');

    // 仅给账号 A 写入今日消耗，账号 B 与 default 必须保持 0/30
    const ingA = ingestHourlyUsage([{ logicalDate: '2026-12-20', hour: 15, tokens: 250_000 }], {
      mode: 'set',
      now,
      customDir: tmpDir,
      accountId: accA.account.id,
    });
    assert.equal(ingA.snapshot.litDays, 1);

    const profB = loadProfile(tmpDir, accB.account.id);
    const profDefault = loadProfile(tmpDir, 'default');
    assert.equal(Object.keys(profB.days).length, 0);
    assert.equal(Object.keys(profDefault.days).length, 0);

    // 验证账号目录物理隔离落盘
    assert.ok(fs.existsSync(path.join(tmpDir, 'accounts', accA.account.id, 'state.json')));
    assert.ok(fs.existsSync(path.join(tmpDir, 'accounts', accB.account.id, 'state.json')));

    // 验证请求身份解析优先级：syncToken > x-lingyu-account > Cookie > default
    const reqByToken = new Request('http://127.0.0.1:3840/api/planet', {
      headers: {
        'x-lingyu-token': accB.account.syncToken,
        'x-lingyu-account': accA.account.id,
      },
    });
    assert.equal(resolveRequestAccount(reqByToken, tmpDir).id, accB.account.id);

    const reqByCookie = new Request('http://127.0.0.1:3840/api/planet', {
      headers: { cookie: `${ACCOUNT_COOKIE_NAME}=${accA.account.id}` },
    });
    assert.equal(resolveRequestAccount(reqByCookie, tmpDir).id, accA.account.id);

    const reqFallback = new Request('http://127.0.0.1:3840/api/planet');
    assert.equal(resolveRequestAccount(reqFallback, tmpDir).id, 'default');

    // 验证改名
    const renamed = renameAccount(accA.account.id, '熔岩工坊主', { customDir: tmpDir, now });
    assert.equal(renamed.displayName, '熔岩工坊主');
    assert.equal(renamed.litDays, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
