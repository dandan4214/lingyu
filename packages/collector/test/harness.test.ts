import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  HOURLY_HARD_CAP,
  aggregateUsageEntries,
  computeCacheReadCoverage,
  getLogicalDateForTime,
  splitUsageBucketsByLogicalToday,
} from '../src/parser.ts';
import { clearScanCache, computeStableMachineDeviceId, scanLocalUsage } from '../src/scanner.ts';
import {
  HARNESS_ADAPTER_SPECS,
  generateIsolatedHarnessConfigs,
} from '../src/harness/registry.ts';
import {
  HarnessSyncEngine,
  acquireRuntimeLock,
  bindHarnessCollector,
  inspectRuntimeLock,
  loadBindingConfig,
  loadCursorState,
  pairHarnessCollectorWithCode,
  parseCodexAppServerSignalLine,
  recordHookSignal,
  redactToken,
  sanitizeErrorMessage,
  startHarnessDaemon,
} from '../src/harness/runtime.ts';

const requireFromHere = createRequire(import.meta.url);

function createOpenCodeSqliteFixture(dbPath: string, rows: Array<{ id: string; sessionId: string; createdMs: number; data: unknown }>) {
  const sqlite = requireFromHere('node:sqlite') as {
    DatabaseSync: new (p: string) => {
      exec(sql: string): void;
      prepare(sql: string): { run(...args: unknown[]): void };
      close(): void;
    };
  };
  const db = new sqlite.DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE message (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        time_created INTEGER NOT NULL,
        time_updated INTEGER NOT NULL,
        data TEXT NOT NULL
      );
    `);
    const stmt = db.prepare(
      'INSERT INTO message (id, session_id, time_created, time_updated, data) VALUES (?, ?, ?, ?, ?)',
    );
    for (const r of rows) {
      stmt.run(r.id, r.sessionId, r.createdMs, r.createdMs, JSON.stringify(r.data));
    }
  } finally {
    db.close();
  }
}

test('OpenCode 新版 SQLite (opencode.db) 只读解析并与历史 JSON 按消息 ID 去重不双计', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-opencode-sqlite-'));
  const legacyMsgDir = path.join(tmpDir, 'storage', 'message', 'sess_1');
  const dbPath = path.join(tmpDir, 'opencode.db');
  fs.mkdirSync(legacyMsgDir, { recursive: true });

  const now = new Date('2026-12-29T15:30:00+08:00');
  const t1 = now.getTime() - 20 * 60_000;
  const t2 = now.getTime() - 10 * 60_000;

  try {
    // 1. 同一消息 msg_shared 同时存在于旧 JSON 和新版 SQLite（SQLite 版本输出更完整），绝不双计
    fs.writeFileSync(
      path.join(legacyMsgDir, 'msg_shared.json'),
      JSON.stringify({
        id: 'msg_shared',
        role: 'assistant',
        modelID: 'claude-sonnet-4-5',
        time: { created: t1, completed: t1 + 1000 },
        tokens: { input: 2000, output: 300, reasoning: 0, cache: { write: 100, read: 5000 } },
      }),
      'utf8',
    );

    createOpenCodeSqliteFixture(dbPath, [
      {
        id: 'msg_shared',
        sessionId: 'sess_1',
        createdMs: t1,
        data: {
          role: 'assistant',
          modelID: 'claude-sonnet-4-5',
          time: { created: t1, completed: t1 + 2000 },
          tokens: { input: 2000, output: 500, reasoning: 100, cache: { write: 100, read: 5000 } },
        },
      },
      {
        id: 'msg_sqlite_only',
        sessionId: 'sess_1',
        createdMs: t2,
        data: {
          role: 'assistant',
          modelID: 'gpt-5',
          time: { created: t2, completed: t2 + 1000 },
          // 故意省略 cache.read，验证缺字段不被当成 0 命中
          tokens: { input: 3000, output: 400, reasoning: 0 },
        },
      },
    ]);

    const res = scanLocalUsage({
      days: 7,
      now,
      opencodeDir: path.join(tmpDir, 'storage', 'message'),
      opencodeDbPath: dbPath,
    });

    // msg_shared 取较大有效值 = 2000 + 500 + 100 + 100 = 2700（cacheRead = 5000 排除于地皮）
    // msg_sqlite_only 有效 = 3000 + 400 = 3400（cacheRead 缺失）
    assert.equal(res.totalEffectiveTokens, 2700 + 3400);
    assert.equal(res.insights.totalCacheReadTokens, 5000);
    assert.equal(res.insights.cacheReadReportedEntries, 1);
    assert.equal(res.insights.cacheReadMissingEntries, 1);
    assert.equal(res.harnessSubtypes?.opencodeSqlite, true);
    assert.equal(res.harnessSubtypes?.opencodeLegacyJson, true);
    assert.equal(res.opencodeSqliteRowsScanned, 2);

    // 二次扫描命中增量缓存（JSON + SQLite）
    const res2 = scanLocalUsage({
      days: 7,
      now,
      opencodeDir: path.join(tmpDir, 'storage', 'message'),
      opencodeDbPath: dbPath,
    });
    assert.equal(res2.totalEffectiveTokens, res.totalEffectiveTokens);
    assert.equal(res2.cacheHits, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('全部 7 类 Harness 夹具覆盖：今日 + 30 天历史分离、缺失缓存字段不误判 0 命中、单小时 20M 硬截断与 04:00 切日', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-7harness-'));
  const now = new Date('2026-12-29T16:00:00+08:00');
  const todayIso = '2026-12-29T14:20:00+08:00';
  const beforeFourAmIso = '2026-12-29T02:30:00+08:00'; // 04:00 切日：归属昨日 2026-12-28（历史！）
  const fiveDaysAgoIso = '2026-12-24T11:00:00+08:00';

  const claudeDir = path.join(tmpDir, 'claude');
  const codexDir = path.join(tmpDir, 'codex');
  const agAppLogs = path.join(tmpDir, 'antigravity', 'c1', '.system_generated', 'logs');
  const kettuCliLogs = path.join(tmpDir, 'antigravity-cli', 'c2', '.system_generated', 'logs');
  const wbDesktopDir = path.join(tmpDir, 'workbuddy-ai', 'p1');
  const wbCliDir = path.join(tmpDir, '.codebuddy', 'projects', 'p2');
  const geminiChats = path.join(tmpDir, 'gemini', 'h1', 'chats');
  const ocDbPath = path.join(tmpDir, 'opencode.db');
  const clineTaskDir = path.join(tmpDir, 'saoudrizwan.claude-dev', 'tasks', 't1');
  const rooTaskDir = path.join(tmpDir, 'rooveterinaryinc.roo-cline', 'tasks', 't2');

  for (const d of [claudeDir, codexDir, agAppLogs, kettuCliLogs, wbDesktopDir, wbCliDir, geminiChats, clineTaskDir, rooTaskDir]) {
    fs.mkdirSync(d, { recursive: true });
  }

  try {
    // 1. Claude Code（今日有效 = 1000 + 500 + 200 = 1700，显式 cache_read=0）
    fs.writeFileSync(
      path.join(claudeDir, 's1.jsonl'),
      JSON.stringify({
        timestamp: todayIso,
        message: {
          id: 'cl_1',
          model: 'claude-sonnet-4-5',
          usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 200, cache_read_input_tokens: 0 },
        },
      }) + '\n',
      'utf8',
    );

    // 2. Codex（今日有效 = 4000 - 1500 + 300 = 2800，昨日 02:30 历史有效 = 2000）
    fs.writeFileSync(
      path.join(codexDir, 'cx1.jsonl'),
      [
        JSON.stringify({
          timestamp: beforeFourAmIso,
          payload: { info: { model: 'gpt-5', last_token_usage: { input_tokens: 1500, output_tokens: 500 } } }, // 缺 cached 字段
        }),
        JSON.stringify({
          timestamp: todayIso,
          payload: { info: { model: 'gpt-5', last_token_usage: { input_tokens: 4000, cached_input_tokens: 1500, output_tokens: 300 } } },
        }),
      ].join('\n') + '\n',
      'utf8',
    );

    // 3. Antigravity App + Kettu CLI 子模式（严格跳过 transcript_full.jsonl）
    // App 今日 = 1200 + 300 = 1500（缺 cache_read）；Kettu CLI 今日 = 800 + 200 = 1000（cache_read=9000）
    fs.writeFileSync(
      path.join(agAppLogs, 'transcript.jsonl'),
      JSON.stringify({ created_at: todayIso, model: 'gemini-3-pro', input_tokens: 1200, output_tokens: 300 }) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(agAppLogs, 'transcript_full.jsonl'),
      JSON.stringify({ created_at: todayIso, model: 'gemini-3-pro', input_tokens: 999_999, output_tokens: 999_999 }) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(kettuCliLogs, 'transcript.jsonl'),
      JSON.stringify({ created_at: todayIso, model: 'gemini-4-neon', input_tokens: 800, output_tokens: 200, cache_read_tokens: 9000 }) + '\n',
      'utf8',
    );

    // 4. WorkBuddy（个人桌面版 + Code CLI 同 msgId 跨目录去重；有效 = 1000 + 400 = 1400）
    const wbRec = JSON.stringify({
      timestamp: todayIso,
      providerData: { messageId: 'wb_shared_1', model: 'deepseek-chat' },
      message: { usage: { input_tokens: 3000, output_tokens: 400, total_tokens: 3400, cache_read_input_tokens: 2000 } },
    });
    fs.writeFileSync(path.join(wbDesktopDir, 's.jsonl'), wbRec + '\n', 'utf8');
    fs.writeFileSync(path.join(wbCliDir, 's-copy.jsonl'), wbRec + '\n', 'utf8');

    // 5. Gemini CLI（今日 = (2500 - 500) + 400 + 100 = 2500，外加 5 天前历史 = 3000）
    fs.writeFileSync(
      path.join(geminiChats, 'session-1.json'),
      JSON.stringify({
        messages: [
          { id: 'g_hist', timestamp: fiveDaysAgoIso, model: 'gemini-2.5-pro', tokens: { input: 2500, output: 500 } },
          { id: 'g_today', timestamp: todayIso, model: 'gemini-2.5-pro', tokens: { input: 2500, output: 400, cached: 500, thoughts: 100 } },
        ],
      }),
      'utf8',
    );

    // 6. OpenCode SQLite（今日 = 900 + 200 + 100 = 1200，cache.read = 4000）
    createOpenCodeSqliteFixture(ocDbPath, [
      {
        id: 'oc_1',
        sessionId: 's_oc',
        createdMs: Date.parse(todayIso),
        data: {
          role: 'assistant',
          modelID: 'kimi-k2',
          time: { completed: Date.parse(todayIso) },
          tokens: { input: 900, output: 200, reasoning: 100, cache: { write: 0, read: 4000 } },
        },
      },
    ]);

    // 7. Cline + Roo Code 分别验证（Cline 今日 = 600 + 200 = 800；Roo 今日 = 700 + 300 = 1000）
    fs.writeFileSync(
      path.join(clineTaskDir, 'ui_messages.json'),
      JSON.stringify([
        {
          ts: Date.parse(todayIso),
          say: 'api_req_started',
          text: JSON.stringify({ model: 'claude-sonnet-4', tokensIn: 600, tokensOut: 200, cacheReads: 1200 }),
        },
      ]),
      'utf8',
    );
    fs.writeFileSync(
      path.join(rooTaskDir, 'ui_messages.json'),
      JSON.stringify([
        {
          ts: Date.parse(todayIso),
          say: 'api_req_started',
          text: JSON.stringify({ model: 'claude-opus-4', tokensIn: 700, tokensOut: 300 }), // 缺 cacheReads
        },
      ]),
      'utf8',
    );

    const scan = scanLocalUsage({
      days: 30,
      now,
      claudeDir,
      codexDir,
      antigravityDirs: [path.join(tmpDir, 'antigravity'), path.join(tmpDir, 'antigravity-cli')],
      workbuddyDirs: [wbDesktopDir, wbCliDir],
      geminiDir: path.join(tmpDir, 'gemini'),
      opencodeDbPath: ocDbPath,
      clineDirs: [path.join(tmpDir, 'saoudrizwan.claude-dev', 'tasks'), path.join(tmpDir, 'rooveterinaryinc.roo-cline', 'tasks')],
    });

    assert.equal(scan.insights.detectedTools.length, 7);
    assert.equal(scan.harnessSubtypes?.antigravityApp, true);
    assert.equal(scan.harnessSubtypes?.antigravityKettuCli, true);
    assert.equal(scan.harnessSubtypes?.workbuddyDesktop, true);
    assert.equal(scan.harnessSubtypes?.workbuddyCodeCli, true);
    assert.equal(scan.harnessSubtypes?.opencodeSqlite, true);
    assert.equal(scan.harnessSubtypes?.clineExtension, true);
    assert.equal(scan.harnessSubtypes?.rooCodeExtension, true);

    const expectedToday = 1700 + 2800 + 1500 + 1000 + 1400 + 2500 + 1200 + 800 + 1000; // 13,900
    const expectedHistory = 2000 + 3000; // 5,000
    assert.equal(scan.totalEffectiveTokens, expectedToday + expectedHistory);

    const split = splitUsageBucketsByLogicalToday(scan.buckets, { now, maxHistoryDays: 30 });
    assert.equal(split.todayLogicalDate, '2026-12-29');
    assert.equal(split.todayBuckets.reduce((s, b) => s + b.tokens, 0), expectedToday);
    assert.equal(split.historyBuckets.reduce((s, b) => s + b.tokens, 0), expectedHistory);
    assert.deepEqual(
      split.historyBuckets.map((b) => b.logicalDate),
      ['2026-12-24', '2026-12-28'],
    );

    // 缺失 cacheRead 字段的条目不会被误报为 0 命中：Codex 历史 + AgApp + Gemini 历史 + Roo = 4 条缺字段；其余 7 条有显式字段（含 Claude 显式 0）
    assert.equal(scan.insights.cacheReadMissingEntries, 4);
    assert.equal(scan.insights.cacheReadReportedEntries, 7);

    // 单小时 20M 硬截断验证
    const capped = aggregateUsageEntries([
      { timestamp: todayIso, source: 'codex', inputTokens: 18_000_000, outputTokens: 5_000_000 },
      { timestamp: todayIso, source: 'claude_code', inputTokens: 10_000_000, outputTokens: 0 },
    ]);
    assert.equal(capped[0]?.tokens, HOURLY_HARD_CAP);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('HarnessSyncEngine：一次绑定、首次历史与今日严格分流、30 分钟合并、连击去重、断网保留游标与恢复重试', async () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-harness-engine-'));
  const harnessHome = path.join(tmpDir, 'harness-home');
  const claudeDir = path.join(tmpDir, 'claude');
  fs.mkdirSync(claudeDir, { recursive: true });

  const t0 = new Date('2026-12-29T14:00:00+08:00');
  const secretToken = 'ly_tok_super_secret_do_not_leak_123456';

  try {
    // 1. 一次性绑定（凭证权限 0600，绝不进入脱敏日志）
    const binding = bindHarnessCollector({
      endpoint: 'http://127.0.0.1:3999',
      syncToken: secretToken,
      deviceId: 'dev-mac-a',
      harnessHome,
      now: t0,
    });
    assert.equal(binding.deviceId, 'dev-mac-a');
    assert.throws(() => bindHarnessCollector({
      endpoint: binding.endpoint,
      syncToken: 'another-account-token',
      harnessHome,
    }), /已绑定/);
    assert.equal(redactToken(secretToken).includes('super_secret'), false);
    assert.equal(
      sanitizeErrorMessage(new Error(`failed with ${secretToken} at /Users/alice/secret/file.ts`), [secretToken]).includes('super_secret'),
      false,
    );
    assert.equal(
      sanitizeErrorMessage(new Error(`failed at /Users/alice/secret/file.ts`)).includes('/Users/alice'),
      false,
    );

    const engine = new HarnessSyncEngine(harnessHome);

    // 2. 零数据场景：不报错、不发无效请求
    const zeroRes = await engine.runSyncCycle({
      now: t0,
      scanOptions: { claudeDir },
      fetchImpl: async () => {
        throw new Error('should not call fetch on zero data');
      },
    });
    assert.equal(zeroRes.status, 'noop');
    assert.equal(zeroRes.todayBucketsUploaded, 0);

    // 3. 写入昨日历史（30 天内）+ 今日数据，并模拟 5 次连击钩子信号
    fs.writeFileSync(
      path.join(claudeDir, 's1.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-12-27T11:00:00+08:00',
          message: { id: 'hist_1', usage: { input_tokens: 4000, output_tokens: 1000, cache_read_input_tokens: 8000 } },
        }),
        JSON.stringify({
          timestamp: '2026-12-29T13:30:00+08:00',
          message: { id: 'today_1', usage: { input_tokens: 2000, output_tokens: 500, cache_read_input_tokens: 9000 } },
        }),
      ].join('\n') + '\n',
      'utf8',
    );
    for (let i = 0; i < 5; i++) {
      recordHookSignal({ harness: 'claude-code', event: 'Stop', harnessHome, now: t0 });
    }

    // 4. 模拟断网（fetch 抛异常）：写入失败，游标绝不丢失，pending 队列保留
    const failRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 1000),
      scanOptions: { claudeDir },
      fetchImpl: async () => {
        throw new Error(`ECONNREFUSED ${secretToken}`);
      },
    });
    assert.equal(failRes.status, 'retry_scheduled');
    assert.equal(failRes.retryCount, 1);
    assert.equal(failRes.pendingTodayCount, 1);
    assert.equal(failRes.pendingHistoryCount, 1);
    assert.equal(failRes.signalsConsumed, 5);
    assert.equal(failRes.error?.includes(secretToken), false);

    // 断网后确认 committed 游标仍为空
    const stateAfterFail = loadCursorState(harnessHome);
    assert.equal(Object.keys(stateAfterFail.committedTodayBuckets).length, 0);
    assert.equal(Object.keys(stateAfterFail.pendingTodayBuckets).length, 1);
    assert.equal(Object.keys(stateAfterFail.pendingHistoryBuckets).length, 1);

    // 退避窗口期内普通 tick 不盲目重发
    const backoffRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 2000),
      scanOptions: { claudeDir },
      fetchImpl: async () => {
        throw new Error('should not fetch during backoff');
      },
    });
    assert.equal(backoffRes.status, 'backoff');

    // 5. 网络恢复（退避期过后自动重试）：验证 buckets 仅含今日、historyBuckets 单独隔离上传，并自动补报断网与恢复诊断
    const uploadedPayloads: Array<Record<string, unknown>> = [];
    const diagPayloads: Array<Record<string, unknown>> = [];
    const recoveredRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 20_000),
      scanOptions: { claudeDir },
      fetchImpl: async (url, init) => {
        const parsed = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (String(url).includes('/api/collector/diagnostics')) {
          diagPayloads.push(parsed);
          return new Response(JSON.stringify({ ok: true, accepted: 1, diagIds: [] }), { status: 200 });
        }
        uploadedPayloads.push(parsed);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    assert.equal(recoveredRes.status, 'uploaded');
    assert.equal(recoveredRes.todayBucketsUploaded, 1);
    assert.equal(recoveredRes.historyBucketsUploaded, 1);
    assert.equal(uploadedPayloads.length, 1);
    assert.equal(diagPayloads.length, 1);
    const firstPayload = uploadedPayloads[0]!;
    assert.deepEqual(firstPayload.buckets, [{ logicalDate: '2026-12-29', hour: 13, tokens: 2500 }]);
    assert.deepEqual(firstPayload.historyBuckets, [{ logicalDate: '2026-12-27', hour: 11, tokens: 5000 }]);
    assert.equal(firstPayload.deviceId, 'dev-mac-a');

    // 6. 重复扫描 / 重放同一日志：完全幂等 noop，绝不双计
    const replayRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 30_000),
      scanOptions: { claudeDir },
      fetchImpl: async () => {
        throw new Error('should not re-upload unchanged buckets');
      },
    });
    assert.equal(replayRes.status, 'noop');

    // 7. 增量新增今日用量：在 30 分钟合并窗口内先合并暂存（coalesced），满 30 分钟后自动一次上传
    fs.appendFileSync(
      path.join(claudeDir, 's1.jsonl'),
      JSON.stringify({
        timestamp: '2026-12-29T14:05:00+08:00',
        message: { id: 'today_2', usage: { input_tokens: 1500, output_tokens: 500, cache_read_input_tokens: 1000 } },
      }) + '\n',
      'utf8',
    );
    const coalescedRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 6 * 60_000),
      mergeWindowMs: 30 * 60_000,
      scanOptions: { claudeDir },
      fetchImpl: async () => {
        throw new Error('should coalesce within 30min window');
      },
    });
    assert.equal(coalescedRes.status, 'coalesced');
    assert.equal(coalescedRes.pendingTodayCount, 1);

    // 30 分钟后自动冲刷，且不再重复发历史桶
    const flushedRes = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 37 * 60_000),
      mergeWindowMs: 30 * 60_000,
      scanOptions: { claudeDir },
      fetchImpl: async (_url, init) => {
        uploadedPayloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    assert.equal(flushedRes.status, 'uploaded');
    assert.equal(flushedRes.todayBucketsUploaded, 1);
    assert.equal(flushedRes.historyBucketsUploaded, 0);
    assert.equal(uploadedPayloads.length, 2);
    assert.deepEqual(uploadedPayloads[1]!.buckets, [{ logicalDate: '2026-12-29', hour: 14, tokens: 2000 }]);
    assert.equal(uploadedPayloads[1]!.historyBuckets, undefined);

    // 日界线后才落盘的当日用量仍属于绑定后的正式成长桶。
    fs.appendFileSync(path.join(claudeDir, 's1.jsonl'), JSON.stringify({
      timestamp: '2026-12-30T03:55:00+08:00',
      message: { id: 'late_1', usage: { input_tokens: 750, output_tokens: 250 } },
    }) + '\n');
    const late = await engine.runSyncCycle({
      now: new Date('2026-12-30T04:05:00+08:00'),
      forceFlush: true,
      scanOptions: { claudeDir },
      fetchImpl: async (_url, init) => {
        uploadedPayloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return new Response(null, { status: 204 });
      },
    });
    assert.equal(late.status, 'uploaded');
    assert.deepEqual(uploadedPayloads[2]!.buckets, [{ logicalDate: '2026-12-29', hour: 3, tokens: 1000 }]);
    assert.equal(uploadedPayloads[2]!.historyBuckets, undefined);

  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('隔离配置生成器覆盖 7 类 Harness、安全拦截真实全局配置目录，且 signal CLI 非阻塞返回 {}', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-harness-cfg-'));
  const sandboxDir = path.join(tmpDir, 'sandbox');
  const harnessHome = path.join(tmpDir, 'home');

  try {
    assert.equal(HARNESS_ADAPTER_SPECS.length, 7);

    // 安全拦截：绝不允许写入用户真实全局宿主配置目录
    assert.throws(() => {
      generateIsolatedHarnessConfigs({
        sandboxDir: path.join(os.homedir(), '.claude'),
        signalCommandPrefix: 'node cli.ts',
        harnessHomeDir: harnessHome,
      });
    }, /安全拦截/);

    // 隔离目录成功生成 7 类配置
    const files = generateIsolatedHarnessConfigs({
      sandboxDir,
      signalCommandPrefix: 'node cli.ts',
      harnessHomeDir: harnessHome,
    });
    const coveredHarnesses = new Set(files.map((f) => f.harness));
    assert.equal(coveredHarnesses.size, 7);
    for (const f of files) {
      assert.ok(fs.existsSync(f.absolutePath), `missing generated config ${f.relativePath}`);
      const content = fs.readFileSync(f.absolutePath, 'utf8');
      // 严禁在钩子中注入提示词或网络请求
      assert.equal(content.includes('injectSteps'), false);
      assert.equal(content.includes('curl '), false);
    }

    // 实测 CLI signal 子命令：吞掉含隐私文本的 stdin，毫秒级输出 {} 且仅落盘非敏感信号
    const cliPath = path.resolve(process.cwd(), 'src/harness/cli.ts');
    const out = execFileSync(process.execPath, [cliPath, 'signal', '--harness', 'gemini-cli', '--event', 'AfterAgent', '--home', harnessHome], {
      input: JSON.stringify({ prompt: 'TOP_SECRET_USER_PROMPT', transcript_path: '/Users/secret/chat.json' }),
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(out.trim(), '{}');

    const signalLog = fs.readFileSync(path.join(harnessHome, 'signals.ndjson'), 'utf8');
    assert.ok(signalLog.includes('"gemini-cli"'));
    assert.equal(signalLog.includes('TOP_SECRET_USER_PROMPT'), false);
    assert.equal(signalLog.includes('/Users/secret'), false);

    // Codex App Server JSON-RPC 通知行识别
    assert.deepEqual(
      parseCodexAppServerSignalLine(JSON.stringify({ jsonrpc: '2.0', method: 'turn/completed', params: { text: 'secret' } })),
      { harness: 'codex', event: 'turn/completed' },
    );
    assert.equal(parseCodexAppServerSignalLine(JSON.stringify({ method: 'item/agentMessage/delta' })), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('目标 1 & 3 & 5 回归：设备级配对与到期受限续期、撤销停摆保护队列、仅缓存变化上报、服务端回执推进游标与跨时区 04:00', async () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-harness-device-auth-'));
  const harnessHome = path.join(tmpDir, 'harness-home');
  const claudeDir = path.join(tmpDir, 'claude');
  const emptyDir = path.join(tmpDir, 'empty');
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.mkdirSync(emptyDir, { recursive: true });

  const isolatedScan = {
    claudeDir,
    codexDir: emptyDir,
    antigravityDirs: [emptyDir],
    workbuddyDirs: [emptyDir],
    geminiDir: emptyDir,
    opencodeDir: emptyDir,
    opencodeDbPath: path.join(emptyDir, 'none.db'),
    clineDirs: [emptyDir],
  };

  try {
    const bindTime = new Date('2026-12-28T21:00:00+08:00');
    const afterCutoff = new Date('2026-12-29T04:10:00+08:00');

    // 1. 写入 12/28 22:00 的 5,400 有效 Token（模拟断网跨 04:00 后首次上传）
    const logFile = path.join(claudeDir, 'session.jsonl');
    fs.writeFileSync(
      logFile,
      JSON.stringify({
        timestamp: '2026-12-28T22:15:00+08:00',
        message: {
          id: 'msg-cross-day',
          model: 'claude-sonnet-4-5',
          usage: { input_tokens: 4_000, output_tokens: 1_400, cache_read_input_tokens: 10_000 },
        },
      }) + '\n',
    );

    // 2. 一次性配对码兑换设备级 usage:write 凭证（短效 5 秒到期）
    let refreshCalls = 0;
    let uploadCalls = 0;
    let forceRevoked = false;
    let rejectAsFutureOnce = false;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};

      if (url.endsWith('/api/collector/exchange')) {
        assert.equal(body.pairCode, 'lyp_pair_1234567890abcdef');
        return new Response(
          JSON.stringify({
            ok: true,
            deviceId: body.deviceId,
            accessToken: 'lyd_at_initial_token_aaaaaaaaaa',
            accessExpiresAt: new Date(bindTime.getTime() + 5_000).toISOString(),
            refreshToken: 'lyd_rt_initial_refresh_bbbbbbbb',
            refreshExpiresAt: new Date(bindTime.getTime() + 86_400_000).toISOString(),
            bindingLogicalDate: '2026-12-28',
            accountZone: 'Asia/Shanghai',
            scope: 'usage:write',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/collector/refresh')) {
        refreshCalls += 1;
        if (forceRevoked) {
          return new Response(
            JSON.stringify({ error: '该设备授权已被撤销', code: 'DEVICE_REVOKED' }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            deviceId: body.deviceId,
            accessToken: `lyd_at_refreshed_${refreshCalls}_xxxxxxxx`,
            accessExpiresAt: new Date(afterCutoff.getTime() + 3600_000).toISOString(),
            refreshToken: `lyd_rt_refreshed_${refreshCalls}_yyyyyyyy`,
            refreshExpiresAt: new Date(afterCutoff.getTime() + 86_400_000).toISOString(),
            bindingLogicalDate: '2026-12-28',
            accountZone: 'Asia/Shanghai',
            scope: 'usage:write',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/usage/hourly')) {
        uploadCalls += 1;
        if (forceRevoked) {
          return new Response(
            JSON.stringify({ error: '该设备授权已被撤销', code: 'DEVICE_REVOKED' }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const sentBuckets = Array.isArray(body.buckets) ? body.buckets : [];
        if (rejectAsFutureOnce) {
          rejectAsFutureOnce = false;
          return new Response(
            JSON.stringify({
              ok: true,
              receipt: {
                accountZone: 'Asia/Shanghai',
                acceptedFormalKeys: [],
                rejectedFormalKeys: sentBuckets.map((b: { logicalDate: string; hour: number }) => ({
                  key: `${b.logicalDate}#${b.hour}`,
                  reason: 'future',
                })),
                acceptedHistoryKeys: [],
                rejectedHistoryKeys: [],
                insightsUpdated: true,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            receipt: {
              accountZone: 'Asia/Shanghai',
              acceptedFormalKeys: sentBuckets.map((b: { logicalDate: string; hour: number }) => `${b.logicalDate}#${b.hour}`),
              rejectedFormalKeys: [],
              acceptedHistoryKeys: [],
              rejectedHistoryKeys: [],
              insightsUpdated: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
    };

    const paired = await pairHarnessCollectorWithCode({
      endpoint: 'http://127.0.0.1:3840',
      pairCode: 'lyp_pair_1234567890abcdef',
      harnessHome,
      fetchImpl: mockFetch,
      now: bindTime,
    });
    assert.equal(paired.authMode, 'device');
    assert.equal(paired.scope, 'usage:write');
    assert.equal(paired.bindingLogicalDate, '2026-12-28');
    assert.equal(paired.accountZone, 'Asia/Shanghai');
    assert.equal(paired.deviceId, computeStableMachineDeviceId());

    const engine = new HarnessSyncEngine(harnessHome);

    // 3. 服务端返回 future 拒绝时，即便 HTTP 200 也绝不错误提交游标（待发队列保留）
    rejectAsFutureOnce = true;
    const resFuture = await engine.runSyncCycle({
      now: afterCutoff,
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resFuture.status, 'uploaded');
    assert.equal(resFuture.refreshedToken, true); // 5 秒短效 token 自动续期一次！
    assert.equal(refreshCalls, 1);
    assert.equal(resFuture.todayBucketsUploaded, 0);
    assert.equal(resFuture.pendingTodayCount, 1); // 绝未误提交！

    // 4. 正常回执接收后：提交 2026-12-28#22 = 5400，且无需再次刷新
    const resAccepted = await engine.runSyncCycle({
      now: new Date(afterCutoff.getTime() + 60_000),
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resAccepted.status, 'uploaded');
    assert.equal(resAccepted.refreshedToken, false);
    assert.equal(refreshCalls, 1);
    assert.equal(resAccepted.todayBucketsUploaded, 1);
    assert.equal(resAccepted.pendingTodayCount, 0);
    assert.equal(loadCursorState(harnessHome).committedTodayBuckets['2026-12-28#22'], 5_400);

    // 5. 仅 cacheRead 增加（有效 Token 不变）：必须能检测到诊断变化并触发上报
    fs.appendFileSync(
      logFile,
      JSON.stringify({
        timestamp: '2026-12-29T04:20:00+08:00',
        message: {
          id: 'msg-cache-only',
          model: 'claude-sonnet-4-5',
          usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 45_000 },
        },
      }) + '\n',
    );
    clearScanCache();
    const prevUploads = uploadCalls;
    const resCacheOnly = await engine.runSyncCycle({
      now: new Date('2026-12-29T04:25:00+08:00'),
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resCacheOnly.status, 'uploaded');
    assert.equal(resCacheOnly.insightsUploaded, true);
    assert.equal(uploadCalls, prevUploads + 1);

    // 6. 撤销设备：新增 2026-12-29 有效桶后遭遇 DEVICE_REVOKED -> 立即停止重试并完整保护 pending 队列
    fs.appendFileSync(
      logFile,
      JSON.stringify({
        timestamp: '2026-12-29T05:00:00+08:00',
        message: {
          id: 'msg-after-revoke',
          model: 'claude-sonnet-4-5',
          usage: { input_tokens: 2_500, output_tokens: 500, cache_read_input_tokens: 0 },
        },
      }) + '\n',
    );
    clearScanCache();
    forceRevoked = true;
    const resRevoked = await engine.runSyncCycle({
      now: new Date('2026-12-29T05:05:00+08:00'),
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resRevoked.status, 'revoked');
    assert.equal(resRevoked.authStatus, 'revoked');
    assert.equal(resRevoked.pendingTodayCount, 1); // 已排队桶完整受保护！

    // 再次调用绝不发网络请求空转
    const uploadsAtRevoke = uploadCalls;
    const resStillRevoked = await engine.runSyncCycle({
      now: new Date('2026-12-29T05:10:00+08:00'),
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resStillRevoked.status, 'revoked');
    assert.equal(uploadCalls, uploadsAtRevoke);
    assert.equal(resStillRevoked.pendingTodayCount, 1);

    // 重新授权后恢复并顺利补发受保护的待发队列
    forceRevoked = false;
    await pairHarnessCollectorWithCode({
      endpoint: 'http://127.0.0.1:3840',
      pairCode: 'lyp_pair_1234567890abcdef',
      harnessHome,
      fetchImpl: mockFetch,
      now: new Date('2026-12-29T05:12:00+08:00'),
    });
    const resRecovered = await engine.runSyncCycle({
      now: new Date('2026-12-29T05:13:00+08:00'),
      forceFlush: true,
      scanOptions: isolatedScan,
      fetchImpl: mockFetch,
    });
    assert.equal(resRecovered.status, 'uploaded');
    assert.equal(resRecovered.todayBucketsUploaded, 1);
    assert.equal(loadCursorState(harnessHome).committedTodayBuckets['2026-12-29#5'], 3_000);

    // 7. 单一运行锁 + 脱敏校验 + 跨时区边界 + 未知缓存不误报 0%
    const lock = acquireRuntimeLock('daemon', harnessHome);
    assert.equal(lock.acquired, true);
    assert.equal(inspectRuntimeLock(harnessHome).alive, true);
    assert.equal(inspectRuntimeLock(harnessHome).owner, 'daemon');
    lock.release();
    assert.equal(inspectRuntimeLock(harnessHome).alive, false);

    assert.equal(sanitizeErrorMessage('failed lyd_at_secret12345678 and lyd_rt_secret999999'), 'failed lyd_*** and lyd_***');
    assert.equal(loadBindingConfig(harnessHome)?.authMode, 'device');

    const crossUtc = new Date('2026-12-28T20:10:00Z'); // Shanghai 12-29 04:10 -> 12-29; LA 12-28 12:10 -> 12-28
    assert.equal(getLogicalDateForTime(crossUtc, 'Asia/Shanghai'), '2026-12-29');
    assert.equal(getLogicalDateForTime(crossUtc, 'America/Los_Angeles'), '2026-12-28');

    const unknownCov = computeCacheReadCoverage({
      cacheReadTokens: 0,
      inputTotalTokens: 3_000,
      outputTokens: 1_000,
      reportedEntries: 0,
      missingEntries: 2,
    });
    assert.equal(unknownCov.status, 'unknown');
    assert.equal(unknownCov.hitRatePct, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('startHarnessDaemon：异步 watcher EMFILE 降级为定时轮询、信号触发防抖且停止时资源不重复释放', async () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-daemon-watch-err-'));
  const harnessHome = path.join(tmpDir, 'home');
  const emptyDir = path.join(tmpDir, 'empty');
  fs.mkdirSync(emptyDir, { recursive: true });

  const isolatedScan = {
    claudeDir: emptyDir,
    codexDir: emptyDir,
    antigravityDirs: [emptyDir],
    workbuddyDirs: [emptyDir],
    geminiDir: emptyDir,
    opencodeDir: emptyDir,
    opencodeDbPath: path.join(emptyDir, 'none.db'),
    clineDirs: [emptyDir],
  };

  try {
    let closeCount = 0;
    let cycleCount = 0;
    let capturedListener: ((eventType: string, filename: string | Buffer | null) => void) | null = null;
    const watchErrors: unknown[] = [];
    const fakeWatcher = Object.assign(new EventEmitter(), {
      close: () => {
        closeCount += 1;
      },
    });

    const handle = startHarnessDaemon({
      harnessHome,
      owner: 'daemon',
      pollIntervalMs: 40,
      debounceMs: 10,
      scanOptions: isolatedScan,
      watchImpl: (_dir, listener) => {
        capturedListener = listener;
        return fakeWatcher;
      },
      onWatchError: (err) => watchErrors.push(err),
      onCycle: () => {
        cycleCount += 1;
      },
    });

    assert.equal(handle.lockAcquired, true);
    assert.ok(capturedListener);

    // 1. 信号事件可触发同步周期
    (capturedListener as (eventType: string, filename: string | Buffer | null) => void)('change', 'signals.ndjson');
    await new Promise((r) => setTimeout(r, 35));
    const countBeforeError = cycleCount;
    assert.ok(countBeforeError >= 1);

    // 2. 注入异步 EMFILE watcher error -> 绝不崩进程、关闭 watcher 仅一次、定时轮询持续运转
    const emfile = Object.assign(new Error('EMFILE: too many open files, watch'), { code: 'EMFILE' });
    fakeWatcher.emit('error', emfile);
    assert.equal(watchErrors.length, 1);
    assert.equal((watchErrors[0] as NodeJS.ErrnoException).code, 'EMFILE');
    assert.equal(closeCount, 1);

    await new Promise((r) => setTimeout(r, 110));
    assert.ok(cycleCount > countBeforeError, `Expected polling to continue after EMFILE, got ${cycleCount} vs ${countBeforeError}`);

    // 3. 多次 stop 幂等，watcher 不重复 close，runtime.lock 干净释放
    handle.stop();
    handle.stop();
    assert.equal(closeCount, 1);
    assert.equal(inspectRuntimeLock(harnessHome).alive, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
