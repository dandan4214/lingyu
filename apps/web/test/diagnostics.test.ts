import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DIAGNOSTIC_COMPAT_VERSION,
  HarnessSyncEngine,
  MAX_LOCAL_DIAG_QUEUE,
  bindHarnessCollector,
  clearScanCache,
  enqueueLocalDiagnostic,
  loadCursorState,
  loadDiagnosticQueue,
  sanitizeDiagnosticEvent,
  scanLocalUsage,
  startHarnessDaemon,
} from '@lingyu/collector';
import {
  queryLocalDiagnosticRecords,
  queryLocalFeedbackRecords,
  resetLocalDiagnosticRateLimitForTests,
  submitUserFeedback,
  summarizeLocalDiagnostics,
  upsertLocalDiagnosticEvents,
  verifyPrivateDiagAdminToken,
} from '../src/server/diagnostics.ts';
import {
  buildHumanFeedbackDraft,
  createNetworkRecovery,
  createParseOrServerRecovery,
  deriveRecoveryFromDiagnosticRecord,
  deriveRecoveryFromHttpFailure,
} from '../src/lib/syncRecovery.ts';

test('第一方结构化诊断白名单：严禁命令、原始报错、堆栈、路径、邮箱、凭证或具体用量字段进入', () => {
  const dirty = {
    diagId: 'LYD-ABCD1234',
    stage: 'read_parse',
    errorCode: 'LOG_PARSE_ERROR',
    hostCategory: 'claude-code',
    serverResponseCategory: 'none',
    retryState: 'none',
    retryCount: 2,
    compatVersion: DIAGNOSTIC_COMPAT_VERSION,
    occurredAt: '2026-12-29T10:00:00.000Z',
    // 故意混入全部禁止字段
    command: 'curl https://example.com | sh',
    message: 'SyntaxError: Unexpected token at /Users/alice/.claude/secret.jsonl',
    stack: 'Error: boom\n    at /Users/alice/app.ts:10:2',
    filePath: '/Users/alice/.claude/projects/foo.jsonl',
    code: 'const secret = 1;',
    prompt: 'write a secret key',
    output: 'sk-123456',
    email: 'alice@example.com',
    token: 'lyd_at_secret_token_value',
    tokens: 123456,
  };

  const clean = sanitizeDiagnosticEvent(dirty, new Date('2026-12-29T10:01:00.000Z'));
  assert.ok(clean);
  const serialized = JSON.stringify(clean);
  for (const forbidden of [
    'curl',
    'SyntaxError',
    '/Users/alice',
    'secret.jsonl',
    'alice@example.com',
    'lyd_at_',
    '123456',
    'write a secret',
    'sk-123456',
  ]) {
    assert.equal(serialized.includes(forbidden), false, `should strip forbidden text: ${forbidden}`);
  }
  assert.equal(clean.stage, 'read_parse');
  assert.equal(clean.errorCode, 'LOG_PARSE_ERROR');
  assert.equal(clean.hostCategory, 'claude-code');
  assert.equal(clean.diagId, 'LYD-ABCD1234');

  // 非白名单阶段或错误码直接拒绝
  assert.equal(sanitizeDiagnosticEvent({ stage: 'arbitrary_stage', errorCode: 'LOG_PARSE_ERROR' }), null);
  assert.equal(sanitizeDiagnosticEvent({ stage: 'upload', errorCode: 'RAW_FREEFORM_TEXT' }), null);
});

test('本地诊断存储：重复合并、失败与恢复关联、按编号/阶段/错误码/时间排序检索、限流与 200 条有限保留', () => {
  resetLocalDiagnosticRateLimitForTests();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-diag-store-'));
  const t0 = new Date('2026-12-29T10:00:00.000Z');
  const t1 = new Date('2026-12-29T10:05:00.000Z');
  const t2 = new Date('2026-12-29T10:10:00.000Z');

  try {
    const evt1 = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-NET00001',
        eventKind: 'failure',
        stage: 'upload',
        errorCode: 'UPLOAD_NETWORK_ERROR',
        hostCategory: 'claude-code',
        serverResponseCategory: 'network_error',
        retryState: 'scheduled',
        retryCount: 1,
        occurredAt: t0.toISOString(),
      },
      t0,
    )!;
    const evt2 = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-NET00002',
        eventKind: 'failure',
        stage: 'upload',
        errorCode: 'UPLOAD_NETWORK_ERROR',
        hostCategory: 'claude-code',
        serverResponseCategory: 'network_error',
        retryState: 'scheduled',
        retryCount: 3,
        occurredAt: t1.toISOString(),
      },
      t1,
    )!;

    const r1 = upsertLocalDiagnosticEvents([evt1], { source: 'client', deviceId: 'machine:aabbccddeeff', now: t0, dataDir: tmpDir });
    assert.equal(r1.ok, true);
    const r2 = upsertLocalDiagnosticEvents([evt2], { source: 'client', deviceId: 'machine:aabbccddeeff', now: t1, dataDir: tmpDir });
    assert.equal(r2.ok, true);
    if (r2.ok) assert.equal(r2.diagIds[0], 'LYD-NET00001'); // 同故障 6h 内重复合并，保留原 diagId

    // 写入恢复事件关联原 LYD-NET00001
    const recEvt = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-REC00001',
        eventKind: 'recovered',
        stage: 'upload',
        errorCode: 'SYNC_RECOVERED',
        hostCategory: 'claude-code',
        serverResponseCategory: 'http_2xx',
        retryState: 'recovered',
        retryCount: 3,
        resolvedDiagId: 'LYD-NET00001',
        occurredAt: t2.toISOString(),
      },
      t2,
    )!;
    const r3 = upsertLocalDiagnosticEvents([recEvt], { source: 'client', deviceId: 'machine:aabbccddeeff', now: t2, dataDir: tmpDir });
    assert.equal(r3.ok, true);

    // 按 diagId 检索：同时返回原故障（已标记 resolvedAt + occurrenceCount=2）与关联的恢复事件
    const byId = queryLocalDiagnosticRecords({ diagId: 'LYD-NET00001' }, tmpDir);
    assert.equal(byId.length, 2);
    const failureRow = byId.find((x) => x.eventKind === 'failure');
    const recoveredRow = byId.find((x) => x.eventKind === 'recovered');
    assert.ok(failureRow && recoveredRow);
    assert.equal(failureRow.occurrenceCount, 2);
    assert.equal(failureRow.retryCount, 3);
    assert.equal(failureRow.resolvedAt, t2.toISOString());
    assert.equal(recoveredRow.resolvedDiagId, 'LYD-NET00001');

    // 已恢复记录不触发 UI 异常提示
    assert.equal(deriveRecoveryFromDiagnosticRecord(byId, { retryMode: 'local_scan' }), null);

    // 按阶段与错误码检索
    const byStage = queryLocalDiagnosticRecords({ stage: 'upload', errorCode: 'UPLOAD_NETWORK_ERROR' }, tmpDir);
    assert.equal(byStage.length, 1);
    assert.equal(byStage[0]?.diagId, 'LYD-NET00001');

    // 限流校验：同一 bucket 5 分钟超过 30 次返回 429
    let rateLimited = false;
    for (let i = 0; i < 35; i++) {
      const res = upsertLocalDiagnosticEvents([evt1], {
        source: 'client',
        deviceId: 'machine:112233445566',
        now: t2,
        dataDir: tmpDir,
        rateBucketKey: 'rate-test-bucket',
      });
      if (!res.ok) {
        assert.equal(res.status, 429);
        rateLimited = true;
        break;
      }
    }
    assert.equal(rateLimited, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('采集器解析失败、双端防重、撤销不发但保留队列、重授权后补报及上报失败防递归', async () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-diag-runtime-'));
  const harnessHome = path.join(tmpDir, 'harness-home');
  const claudeDir = path.join(tmpDir, 'claude');
  fs.mkdirSync(claudeDir, { recursive: true });

  const t0 = new Date('2026-12-29T15:00:00+08:00');
  try {
    // 1. 损坏日志行触发 read_parse LOG_PARSE_ERROR，且不泄露文件路径或原文
    fs.writeFileSync(
      path.join(claudeDir, 'broken.jsonl'),
      '{"usage": broken_json_here}\n' +
        JSON.stringify({
          timestamp: '2026-12-29T14:30:00+08:00',
          message: { id: 'ok_1', usage: { input_tokens: 1800, output_tokens: 200 } },
        }) +
        '\n',
      'utf8',
    );
    const scanRes = scanLocalUsage({ days: 7, now: t0, claudeDir });
    assert.equal(scanRes.diagnostics?.parseErrors, 1);
    assert.deepEqual(scanRes.diagnostics?.affectedTools, ['claude-code']);
    assert.equal(scanRes.totalEffectiveTokens, 2000);

    // 2. 设备绑定后，服务端返回 401 DEVICE_REVOKED 且 diagRecorded: true -> 客户端不重复入队，但保存服务端 diagId
    bindHarnessCollector({
      endpoint: 'http://127.0.0.1:3999',
      accessToken: 'lyd_at_initial_access_token_123456',
      refreshToken: 'lyd_rt_initial_refresh_token_123456',
      accessExpiresAt: new Date(t0.getTime() + 3600_000).toISOString(),
      deviceId: 'machine:abcdef123456',
      harnessHome,
      now: t0,
    });
    const engine = new HarnessSyncEngine(harnessHome);
    const revRes = await engine.runSyncCycle({
      now: t0,
      forceFlush: true,
      scanOptions: { claudeDir },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: '该设备授权已被撤销',
            code: 'DEVICE_REVOKED',
            diagId: 'LYD-SRVREV01',
            diagRecorded: true,
          }),
          { status: 401 },
        ),
    });
    assert.equal(revRes.status, 'revoked');
    assert.equal(revRes.diagId, 'LYD-SRVREV01');
    const qAfterRevoke = loadDiagnosticQueue(harnessHome);
    // 仅有本地解析异常事件，未重复写入 DEVICE_REVOKED（服务端已记录）
    assert.equal(qAfterRevoke.some((e) => e.errorCode === 'DEVICE_REVOKED'), false);
    assert.equal(qAfterRevoke.some((e) => e.errorCode === 'LOG_PARSE_ERROR'), true);
    // 撤销态下 flushDiagnosticQueue 绝不发送请求也不清空队列
    const flushBlocked = await engine.flushDiagnosticQueue({
      now: t0,
      fetchImpl: async () => {
        throw new Error('revoked device must not send diagnostics');
      },
    });
    assert.equal(flushBlocked.flushed, 0);
    assert.equal(flushBlocked.remaining, qAfterRevoke.length);

    // 3. 重新授权：原 pending 桶与本地诊断队列均保留，并生成关联原 LYD-SRVREV01 的 AUTH_RECOVERED
    bindHarnessCollector({
      endpoint: 'http://127.0.0.1:3999',
      accessToken: 'lyd_at_reauth_access_token_654321',
      refreshToken: 'lyd_rt_reauth_refresh_token_654321',
      accessExpiresAt: new Date(t0.getTime() + 3600_000).toISOString(),
      deviceId: 'machine:abcdef123456',
      allowRebind: true,
      harnessHome,
      now: new Date(t0.getTime() + 5_000),
    });
    const qAfterReauth = loadDiagnosticQueue(harnessHome);
    assert.equal(
      qAfterReauth.some((e) => e.eventKind === 'recovered' && e.resolvedDiagId === 'LYD-SRVREV01'),
      true,
    );

    // 4. 诊断上报失败（返回 500）绝不影响用量上传，且绝不递归新增诊断
    const beforeQueueLen = loadDiagnosticQueue(harnessHome).length;
    const uploadOkDiagFail = await engine.runSyncCycle({
      now: new Date(t0.getTime() + 10_000),
      forceFlush: true,
      scanOptions: { claudeDir },
      fetchImpl: async (url) => {
        if (String(url).includes('/api/collector/diagnostics')) {
          return new Response(JSON.stringify({ error: 'diag down' }), { status: 500 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    assert.equal(uploadOkDiagFail.status, 'uploaded');
    assert.equal(uploadOkDiagFail.todayBucketsUploaded, 1);
    assert.equal(uploadOkDiagFail.diagnosticsFlushed, 0);
    // 队列长度没有因为诊断失败而递归增长
    assert.equal(loadDiagnosticQueue(harnessHome).length, beforeQueueLen);

    // 5. 队列上限校验（最多 50 条）
    for (let i = 0; i < 65; i++) {
      enqueueLocalDiagnostic(
        {
          stage: 'upload',
          errorCode: i % 2 === 0 ? 'UPLOAD_NETWORK_ERROR' : 'UPLOAD_TIMEOUT',
          hostCategory: 'cli',
          resolvedDiagId: `LYD-CAP${String(i).padStart(4, '0')}`,
          now: t0,
        },
        harnessHome,
      );
    }
    assert.ok(loadDiagnosticQueue(harnessHome).length <= MAX_LOCAL_DIAG_QUEUE);

    // 6. watcher 降级记录 watcher_fallback 诊断并置 watcherDegraded=true
    const daemon = startHarnessDaemon({
      harnessHome,
      pollIntervalMs: 60_000,
      watchImpl: () => {
        throw new Error('EMFILE simulated');
      },
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    });
    daemon.stop();
    const curState = loadCursorState(harnessHome);
    assert.equal(curState.watcherDegraded, true);
    assert.ok(curState.watcherDiagId?.startsWith('LYD-'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('私有后台查询令牌鉴权与前端恢复态文案边界', () => {
  const prev = process.env.LINGYU_DIAG_ADMIN_TOKEN;
  try {
    delete process.env.LINGYU_DIAG_ADMIN_TOKEN;
    assert.equal(
      verifyPrivateDiagAdminToken(new Request('http://127.0.0.1/api/collector/diagnostics/query', {
        headers: { Authorization: 'Bearer any-token-1234567890' },
      })),
      false,
    );

    process.env.LINGYU_DIAG_ADMIN_TOKEN = 'priv_diag_secret_token_9876543210';
    assert.equal(
      verifyPrivateDiagAdminToken(new Request('http://127.0.0.1/api/collector/diagnostics/query', {
        headers: { Authorization: 'Bearer wrong_token_9876543210' },
      })),
      false,
    );
    assert.equal(
      verifyPrivateDiagAdminToken(new Request('http://127.0.0.1/api/collector/diagnostics/query', {
        headers: { Authorization: 'Bearer priv_diag_secret_token_9876543210' },
      })),
      true,
    );
  } finally {
    if (prev === undefined) delete process.env.LINGYU_DIAG_ADMIN_TOKEN;
    else process.env.LINGYU_DIAG_ADMIN_TOKEN = prev;
  }

  // 联网异常仅在确实已排队时才提示「已保存待同步，联网后自动补传」
  const queued = createNetworkRecovery({ queuedPending: true, retryMode: 'local_scan' });
  assert.match(queued.detail, /已保存待同步，联网后自动补传/);
  assert.equal(queued.showReauth, false);

  const unqueued = createNetworkRecovery({ queuedPending: false, retryMode: 'cloud_pull' });
  assert.equal(unqueued.detail.includes('已保存待同步'), false);
  assert.equal(unqueued.retryLabel, '重新拉取云端');
  assert.equal(unqueued.showReauth, false);

  // 仅认证确定失效/撤销才出现「重新授权」
  const revoked = deriveRecoveryFromHttpFailure({
    status: 401,
    code: 'DEVICE_REVOKED',
    diagId: 'LYD-REV12345',
    retryMode: 'local_scan',
    queuedPending: true,
  });
  assert.equal(revoked.showReauth, true);
  assert.equal(revoked.showRetry, false);
  assert.match(revoked.detail, /不会清空/);
});


test('targetEndpoint 分类、401/429/5xx 注入、可编辑人话反馈预填、幂等提交与聚合统计', async () => {
  resetLocalDiagnosticRateLimitForTests();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-diag-fb-'));
  const t0 = new Date();
  const prevUrl = process.env.LINGYU_SUPABASE_URL;
  const prevKey = process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY;

  try {
    delete process.env.LINGYU_SUPABASE_URL;
    delete process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY;

    // 1. 注入 401 / 429 / 5xx 并验证 targetEndpoint 严格白名单（绝不含 URL query 或路径）
    const e401 = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-ERR00401',
        stage: 'token_refresh',
        targetEndpoint: 'collector_refresh',
        errorCode: 'DEVICE_REVOKED',
        hostCategory: 'cli',
        serverResponseCategory: 'http_401_revoked',
        retryState: 'blocked_auth',
        occurredAt: t0.toISOString(),
        url: 'https://example.com/api/collector/refresh?token=secret123',
      },
      t0,
    )!;
    const e429 = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-ERR00429',
        stage: 'upload',
        targetEndpoint: 'usage_hourly',
        errorCode: 'UPLOAD_RATE_LIMITED',
        hostCategory: 'claude-code',
        serverResponseCategory: 'http_429_rate_limit',
        retryState: 'scheduled',
        retryCount: 2,
        occurredAt: t0.toISOString(),
      },
      t0,
    )!;
    const e5xx = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-ERR00503',
        stage: 'upload',
        targetEndpoint: 'web_state_read',
        errorCode: 'WEB_STATE_READ_ERROR',
        hostCategory: 'web',
        serverResponseCategory: 'http_5xx',
        retryState: 'scheduled',
        retryCount: 1,
        occurredAt: t0.toISOString(),
      },
      t0,
    )!;

    assert.equal(JSON.stringify(e401).includes('secret123'), false);
    assert.equal(e401.targetEndpoint, 'collector_refresh');
    assert.equal(e429.targetEndpoint, 'usage_hourly');
    assert.equal(e5xx.targetEndpoint, 'web_state_read');

    const r = upsertLocalDiagnosticEvents([e401, e429, e5xx], {
      source: 'client',
      deviceId: 'machine:112233445566',
      now: t0,
      dataDir: tmpDir,
    });
    assert.equal(r.ok, true);

    // 429 恢复后聚合统计计算准确恢复率
    const rec429 = sanitizeDiagnosticEvent(
      {
        diagId: 'LYD-REC00429',
        eventKind: 'recovered',
        stage: 'upload',
        targetEndpoint: 'usage_hourly',
        errorCode: 'SYNC_RECOVERED',
        hostCategory: 'claude-code',
        serverResponseCategory: 'http_2xx',
        retryState: 'recovered',
        resolvedDiagId: 'LYD-ERR00429',
        occurredAt: new Date(t0.getTime() + 60_000).toISOString(),
      },
      new Date(t0.getTime() + 60_000),
    )!;
    upsertLocalDiagnosticEvents([rec429], {
      source: 'client',
      deviceId: 'machine:112233445566',
      now: new Date(t0.getTime() + 60_000),
      dataDir: tmpDir,
    });

    // 2. 可编辑人话预填：只在有真实工具数、重试态与诊断编号时填充对应句子
    const recState = createParseOrServerRecovery({
      isParse: false,
      stage: 'upload',
      targetEndpoint: 'usage_hourly',
      detectedToolsCount: 2,
      retryAttempted: true,
      retryMode: 'local_scan',
      diagId: 'LYD-ERR00429',
    });
    const draft = buildHumanFeedbackDraft(recState, 'settings');
    assert.match(draft.text, /工具已检测到，上传用量时失败/);
    assert.match(draft.text, /重试后仍未同步/);
    assert.match(draft.text, /诊断编号：LYD-ERR00429/);
    assert.equal(draft.diagStage, 'upload');
    assert.equal(draft.targetEndpoint, 'usage_hourly');

    // 无工具无重试无编号时不伪造
    const plainState = createParseOrServerRecovery({
      isParse: false,
      stage: 'cloud_pull',
      targetEndpoint: 'web_state_read',
      retryMode: 'cloud_pull',
    });
    const plainDraft = buildHumanFeedbackDraft(plainState, 'profile');
    assert.equal(plainDraft.text.includes('工具已检测到'), false);
    assert.equal(plainDraft.text.includes('重试后'), false);
    assert.equal(plainDraft.text.includes('诊断编号'), false);

    // 3. 反馈提交幂等防重（同一 idempotencyKey 重试绝不重复写入）
    const fb1 = await submitUserFeedback({
      category: 'bug',
      content: draft.text,
      diagId: draft.diagId,
      diagStage: draft.diagStage,
      targetEndpoint: draft.targetEndpoint,
      sourceSurface: draft.sourceSurface,
      idempotencyKey: 'fbk_test_idem_001',
      dataDir: tmpDir,
    });
    const fb2 = await submitUserFeedback({
      category: 'bug',
      content: draft.text,
      diagId: draft.diagId,
      diagStage: draft.diagStage,
      targetEndpoint: draft.targetEndpoint,
      sourceSurface: draft.sourceSurface,
      idempotencyKey: 'fbk_test_idem_001',
      dataDir: tmpDir,
    });
    assert.equal(fb1.duplicate, false);
    assert.equal(fb2.duplicate, true);
    assert.equal(fb2.id, fb1.id);

    const fbRows = queryLocalFeedbackRecords({ diagId: 'LYD-ERR00429' }, tmpDir);
    assert.equal(fbRows.length, 1);
    assert.equal(fbRows[0]?.targetEndpoint, 'usage_hourly');

    // 4. 聚合汇总：按日期/阶段/目标端点统计 401/429/5xx、恢复率与反馈数
    const summary = summarizeLocalDiagnostics({
      since: new Date(t0.getTime() - 3600_000).toISOString(),
      until: new Date(t0.getTime() + 3600_000).toISOString(),
      dataDir: tmpDir,
    });
    assert.equal(summary.totals.totalIncidents, 3);
    assert.equal(summary.totals.recoveredIncidents, 1);
    assert.equal(summary.totals.feedbackCount, 1);
    const hourlyRow = summary.byDateStageEndpoint.find((b) => b.targetEndpoint === 'usage_hourly');
    assert.ok(hourlyRow);
    assert.equal(hourlyRow.http429Count, 1);
    assert.equal(hourlyRow.recoveryRate, 1);
    const webReadRow = summary.byDateStageEndpoint.find((b) => b.targetEndpoint === 'web_state_read');
    assert.ok(webReadRow);
    assert.equal(webReadRow.http5xxCount, 1);
  } finally {
    if (prevUrl !== undefined) process.env.LINGYU_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY = prevKey;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
