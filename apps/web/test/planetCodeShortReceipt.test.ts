import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import {
  PLANET_CODE_KEY_PREFIX,
  SHORT_PLANET_CODE_ALPHABET,
  SHORT_PLANET_CODE_BODY_LENGTH,
  SHORT_PLANET_CODE_TOTAL_LENGTH,
  buildPlanetCodeAgentPrompt,
  buildPlanetCodeCommand,
  encodePlanetReceiptKey,
  generatePairId,
  parsePlanetReceiptInput,
  type PlanetCodeReceiptPayload,
} from '../src/lib/planetCodeBridge.ts';
import {
  PLANET_CODE_MAX_UPLOAD_BYTES,
  PLANET_CODE_UPLOAD_HEADER,
  generateShortPlanetReceiptKey,
  generateUploadChallenge,
  readJsonBodyWithLimit,
  sanitizePlanetCodeUploadPayload,
} from '../src/server/planetCode.ts';
import { createPlanetCodeRedeemRecovery } from '../src/lib/syncRecovery.ts';
import { buildLocalSyncScriptSource } from '../src/server/syncScript.ts';

function runScriptViaStdin(
  scriptSrc: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-', ...args], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(scriptSrc);
  });
}

function shiftDate(baseYmd: string, deltaDays: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function getLocalLogicalToday(now = new Date()): string {
  const shifted = new Date(now.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

test('短回执码严格固定 19 字符、无歧义 Base32（不含 I/L/O/U）、60 bits 密码学随机高熵无碰撞', () => {
  assert.equal(SHORT_PLANET_CODE_ALPHABET.length, 32);
  assert.equal(SHORT_PLANET_CODE_BODY_LENGTH, 12);
  assert.equal(SHORT_PLANET_CODE_TOTAL_LENGTH, 19);
  for (const forbidden of ['I', 'L', 'O', 'U']) {
    assert.equal(SHORT_PLANET_CODE_ALPHABET.includes(forbidden), false, `字符集不应包含 ${forbidden}`);
  }

  const seen = new Set<string>();
  const charCounts = new Map<string, number>();
  for (let i = 0; i < 2000; i++) {
    const key = generateShortPlanetReceiptKey();
    assert.equal(key.length, 19);
    assert.ok(key.startsWith(PLANET_CODE_KEY_PREFIX));
    const body = key.slice(PLANET_CODE_KEY_PREFIX.length);
    assert.equal(body.length, 12);
    for (const ch of body) {
      assert.ok(SHORT_PLANET_CODE_ALPHABET.includes(ch));
      charCounts.set(ch, (charCounts.get(ch) ?? 0) + 1);
    }
    seen.add(key);
  }
  assert.equal(seen.size, 2000);
  // 2000 * 12 = 24000 个字符分布在 32 个字符上，每个字符期望 750 次，全部应出现且无明显偏置
  assert.equal(charCounts.size, 32);
  for (const [, count] of charCounts) {
    assert.ok(count > 550 && count < 950, `字符分布异常: ${count}`);
  }
});

test('parsePlanetReceiptInput 支持常见手输/粘贴容错，并清晰区分贴错设备码、配对号与旧长码', async () => {
  const sample = 'LY-KEY-7G9K2M4P6Q8R';
  assert.deepEqual(parsePlanetReceiptInput(sample), { kind: 'short_code', canonicalKey: sample });
  assert.deepEqual(parsePlanetReceiptInput('ly-key-7g9k2m4p6q8r'), { kind: 'short_code', canonicalKey: sample });
  assert.deepEqual(parsePlanetReceiptInput('`LY-KEY-7G9K2M4P6Q8R`'), { kind: 'short_code', canonicalKey: sample });
  assert.deepEqual(parsePlanetReceiptInput('**ly-key-7g9k-2m4p-6q8r**。'), { kind: 'short_code', canonicalKey: sample });
  assert.deepEqual(parsePlanetReceiptInput('这是回执码：LY-KEY-7G9K 2M4P 6Q8R 请粘贴'), {
    kind: 'short_code',
    canonicalKey: sample,
  });
  assert.deepEqual(parsePlanetReceiptInput('LY-KEY-7G9K\n2M4P\n6Q8R'), {
    kind: 'short_code',
    canonicalKey: sample,
  });
  // Crockford 视觉易混容错：O→0, I/L→1
  assert.deepEqual(parsePlanetReceiptInput('LY-KEY-O1LI23456789'), {
    kind: 'short_code',
    canonicalKey: 'LY-KEY-011123456789',
  });

  // 含非法字符 U
  const badChar = parsePlanetReceiptInput('LY-KEY-7G9K2M4P6Q8U');
  assert.equal(badChar.kind, 'error');
  if (badChar.kind === 'error') {
    assert.equal(badChar.code, 'INVALID_SHORT_CODE_CHARS');
  }

  // 贴错设备配对码 lyp_pair_
  const wrongDev = parsePlanetReceiptInput('lyp_pair_AbCdEfGhIjKlMnOpQrStUvWx');
  assert.equal(wrongDev.kind, 'error');
  if (wrongDev.kind === 'error') {
    assert.equal(wrongDev.code, 'WRONG_DEVICE_PAIR_CODE');
    assert.match(wrongDev.error, /设备配对码/);
  }

  // 贴错配对号或整条星球码命令
  const wrongPair = parsePlanetReceiptInput('curl -fsSL https://lingyu.dandantv.site/api/sync-script | node - --pair-id lyp_0123456789abcdef');
  assert.equal(wrongPair.kind, 'error');
  if (wrongPair.kind === 'error') {
    assert.equal(wrongPair.code, 'WRONG_PAIR_ID');
  }

  // 长度截断（11 位或 13 位）
  const tooShort = parsePlanetReceiptInput('LY-KEY-7G9K2M4P6Q8');
  assert.equal(tooShort.kind, 'error');
  if (tooShort.kind === 'error') {
    assert.equal(tooShort.code, 'INCOMPLETE_SHORT_CODE');
    assert.match(tooShort.error, /19 位/);
  }

  // 向后兼容旧版自包含长 LY-KEY
  const pairId = generatePairId();
  const payload: PlanetCodeReceiptPayload = {
    v: 1,
    pairId,
    machineHash: 'a1b2c3d4e5f6',
    generatedAt: new Date().toISOString(),
    detectedTools: ['codex'],
    todayTokens: 25_000,
    pastActiveDays: 2,
    buckets: [
      { logicalDate: '2026-12-28', hour: 10, tokens: 12_000 },
      { logicalDate: '2026-12-29', hour: 10, tokens: 15_000 },
      { logicalDate: '2026-12-30', hour: 11, tokens: 25_000 },
    ],
  };
  const legacyKey = await encodePlanetReceiptKey(payload);
  const parsedLegacy = parsePlanetReceiptInput(legacyKey);
  assert.equal(parsedLegacy.kind, 'legacy_key');
});

test('Agent 指令与命令构建：URL 无凭据、告知临时上传匿名数字、禁止模型附带 Token 数或废话', () => {
  const pairId = generatePairId();
  const uploadToken = generateUploadChallenge();
  const cmd = buildPlanetCodeCommand('https://lingyu.dandantv.site/', pairId, uploadToken);
  assert.equal(
    cmd,
    `curl -fsSL https://lingyu.dandantv.site/api/sync-script | node - --pair-id ${pairId} --upload-token ${uploadToken}`,
  );
  // URL 中绝不包含任何 query 凭据
  const urlMatch = cmd.match(/https?:\/\/\S+/);
  assert.ok(urlMatch);
  assert.equal(urlMatch[0]!.includes('?'), false);
  assert.equal(urlMatch[0]!.includes(uploadToken), false);

  const prompt = buildPlanetCodeAgentPrompt('https://lingyu.dandantv.site', pairId, uploadToken);
  assert.ok(prompt.includes('仅临时上传匿名统计数字'));
  assert.ok(prompt.includes('19 位短回执码'));
  assert.ok(prompt.includes('不要附带 Token 数值'));
  assert.ok(prompt.includes('绝不读取或上传任何代码、路径、凭证或对话原文'));
  assert.ok(prompt.includes(cmd));
});

test('sanitizePlanetCodeUploadPayload 严格白名单过滤敏感字段、保留 30 天有效日与当天小时桶及 20M 上限', () => {
  const now = new Date('2026-12-30T10:00:00+08:00');
  const today = '2026-12-30';
  const pairId = generatePairId();

  // 构造 35 个过往活跃日（含某日两小时各 15M = 30M、单小时超 20M）+ 当天 3 个小时桶 + 敏感夹带字段
  const rawBuckets: Array<[string, number, number]> = [];
  for (let i = 1; i <= 35; i++) {
    const d = shiftDate(today, -i);
    if (i === 1) {
      rawBuckets.push([d, 9, 25_000_000]); // 应被截断为 20M
      rawBuckets.push([d, 15, 15_000_000]); // 同一天另一小时 15M，合计 35M 保留不丢
    } else {
      rawBuckets.push([d, 14, 12_000 + i * 100]);
    }
  }
  rawBuckets.push([today, 8, 120_000]);
  rawBuckets.push([today, 10, 80_000]);
  // 低于 1000 的过往无效日不应计入 30 个活跃日
  rawBuckets.push([shiftDate(today, -36), 12, 400]);

  const sanitized = sanitizePlanetCodeUploadPayload(
    {
      v: 1,
      pairId,
      machineHash: 'A1B2C3D4E5F6',
      generatedAt: now.toISOString(),
      detectedTools: ['claude-code', 'codex', 'unknown-hack'],
      todayTokens: 200_000,
      pastActiveDays: 99,
      buckets: rawBuckets,
      usageInsights: {
        updatedAt: now.toISOString(),
        windowDays: 60,
        todayLogicalDate: today,
        todayEffectiveTokens: 200_000,
        todayCacheReadTokens: 900_000,
        todayEstimatedUsd: 1.25,
        totalEffectiveTokens: 45_000_000,
        totalCacheReadTokens: 80_000_000,
        totalEstimatedUsd: 55.2,
        burnRatePerMin: 3333,
        todayActiveMinutes: 45,
        byTool: [{ tool: 'claude-code', effectiveTokens: 200_000, cacheReadTokens: 900_000, estimatedUsd: 1.25, entriesCount: 5 }],
        byModel: [
          { modelFamily: 'claude-sonnet', effectiveTokens: 150_000, cacheReadTokens: 0, estimatedUsd: 1, entriesCount: 3 },
          { modelFamily: '/Users/secret/path/prompt text', effectiveTokens: 50_000, cacheReadTokens: 0, estimatedUsd: 0.25, entriesCount: 2 },
        ],
        detectedTools: ['claude-code', 'codex'],
        secretLeak: 'SHOULD_BE_STRIPPED',
      },
      // 模拟恶意夹带的隐私字段
      command: 'cat ~/.ssh/id_rsa',
      prompt: 'secret conversation text',
      cwd: '/Users/alice/private-repo',
      rawLog: '{"messages":[]}',
    },
    pairId,
    now,
  );

  assert.equal(sanitized.machineHash, 'a1b2c3d4e5f6');
  assert.deepEqual(sanitized.detectedTools, ['claude-code', 'codex']);
  assert.equal(sanitized.pastActiveDays, 30);
  assert.equal(sanitized.todayTokens, 200_000);

  // 验证 30 个过往活跃日 + 当天 2 个小时桶完整保留（含昨天 9 点 20M 上限 + 15 点 15M）
  const yesterday = shiftDate(today, -1);
  const yesterdayBuckets = sanitized.buckets.filter((b) => b.logicalDate === yesterday);
  assert.equal(yesterdayBuckets.length, 2);
  assert.equal(yesterdayBuckets.find((b) => b.hour === 9)?.tokens, 20_000_000);
  assert.equal(yesterdayBuckets.find((b) => b.hour === 15)?.tokens, 15_000_000);

  const pastDistinctDates = new Set(sanitized.buckets.filter((b) => b.logicalDate < today).map((b) => b.logicalDate));
  assert.equal(pastDistinctDates.size, 30);
  const todayBuckets = sanitized.buckets.filter((b) => b.logicalDate === today);
  assert.equal(todayBuckets.length, 2);

  // 确认所有敏感字段均被彻底剔除
  const serialized = JSON.stringify(sanitized);
  assert.equal(serialized.includes('SHOULD_BE_STRIPPED'), false);
  assert.equal(serialized.includes('id_rsa'), false);
  assert.equal(serialized.includes('private-repo'), false);
  assert.equal(serialized.includes('/Users/secret'), false);
  assert.equal(sanitized.usageInsights?.byModel[1]?.modelFamily, 'other');
});

test('readJsonBodyWithLimit 拦截超 64KiB 载荷返回 413', async () => {
  const bigStr = JSON.stringify({ data: 'x'.repeat(PLANET_CODE_MAX_UPLOAD_BYTES + 1024) });
  const req = new Request('http://127.0.0.1:3840/api/planet-code/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: bigStr,
  });
  await assert.rejects(
    () => readJsonBodyWithLimit(req, PLANET_CODE_MAX_UPLOAD_BYTES),
    (err: unknown) =>
      Boolean(err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 413),
  );
});

test('createPlanetCodeRedeemRecovery 针对网络/过期/错会话/已用/贴错分别输出清晰文案与按钮配置', () => {
  const net = createPlanetCodeRedeemRecovery({ reason: 'network' });
  assert.match(net.title, /网络/);
  assert.equal(net.showRetry, true);
  assert.equal(net.retryLabel, '重试绑定');
  assert.equal(net.showReplaceCode, true);
  assert.equal(net.replaceCodeLabel, '换一个码');

  const exp = createPlanetCodeRedeemRecovery({ reason: 'expired' });
  assert.match(exp.title, /过期/);
  assert.equal(exp.showRetry, false);
  assert.equal(exp.showReplaceCode, true);

  const mismatch = createPlanetCodeRedeemRecovery({ reason: 'session_mismatch' });
  assert.match(mismatch.title, /浏览器/);
  assert.equal(mismatch.showReplaceCode, true);

  const used = createPlanetCodeRedeemRecovery({ reason: 'already_used' });
  assert.match(used.title, /使用过/);
  assert.equal(used.showReplaceCode, true);

  const wrong = createPlanetCodeRedeemRecovery({ reason: 'wrong_input' });
  assert.match(wrong.title, /不是短回执码/);
  assert.equal(wrong.showRetry, true);
  assert.equal(wrong.showReplaceCode, true);
});

test('sync-script 短码上传模式：隔离 14/30 天和大体量日志均返回固定 19 位短码且无截断/无敏感泄露，失败时不回退打印长码', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-short-receipt-home-'));
  const claudeDir = path.join(tmpHome, '.claude', 'projects', 'secret-project-alpha');
  fs.mkdirSync(claudeDir, { recursive: true });

  const today = getLocalLogicalToday(new Date());
  const nowHour = new Date().getHours();
  const lines: string[] = [];
  // 写入 35 天过往活跃日（每天 2 个小时桶）+ 今天 2 个小时桶 + 大量 cache_read（必须排除）+ 对话敏感文本（绝不能上传）
  for (let d = 1; d <= 35; d++) {
    const ymd = shiftDate(today, -d);
    for (const hr of [10, 16]) {
      lines.push(
        JSON.stringify({
          timestamp: `${ymd}T${String(hr).padStart(2, '0')}:15:00+08:00`,
          message: {
            id: `msg-past-${d}-${hr}`,
            model: 'claude-sonnet-4-5',
            content: 'CONFIDENTIAL_SOURCE_CODE_DO_NOT_UPLOAD_' + d,
            usage: {
              input_tokens: 15_000 + d * 100,
              output_tokens: 5_000,
              cache_creation_input_tokens: 2_000,
              cache_read_input_tokens: 800_000,
            },
          },
        }),
      );
    }
  }
  const todaySafeHour = nowHour >= 4 ? nowHour : 5;
  lines.push(
    JSON.stringify({
      timestamp: `${today}T${String(todaySafeHour).padStart(2, '0')}:05:00+08:00`,
      message: {
        id: 'msg-today-1',
        model: 'claude-opus-4-5',
        content: 'TOP_SECRET_PROMPT_TEXT',
        usage: {
          input_tokens: 50_000,
          output_tokens: 25_000,
          cache_creation_input_tokens: 5_000,
          cache_read_input_tokens: 2_000_000,
        },
      },
    }),
  );
  fs.writeFileSync(path.join(claudeDir, 'session.jsonl'), lines.join('\n') + '\n', 'utf8');

  let receivedHeader = '';
  let receivedUrl = '';
  let receivedBody = '';
  let shouldFail = false;
  const fixedShortKey = 'LY-KEY-7G9K2M4P6Q8R';

  const server = http.createServer((req, res) => {
    receivedUrl = req.url || '';
    receivedHeader = String(req.headers[PLANET_CODE_UPLOAD_HEADER] || '');
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      receivedBody = Buffer.concat(chunks).toString('utf8');
      if (shouldFail) {
        res.writeHead(410, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: '该星球码已超过 10 分钟有效期，请回到灵屿网页点击「换一个码」' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, receiptKey: fixedShortKey, expiresAt: new Date(Date.now() + 600_000).toISOString() }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const origin = `http://127.0.0.1:${addr.port}`;

  try {
    const scriptSrc = buildLocalSyncScriptSource(origin);
    const pairId = generatePairId();
    const uploadToken = generateUploadChallenge();

    const okRun = await runScriptViaStdin(
      scriptSrc,
      ['--pair-id', pairId, '--upload-token', uploadToken],
      { ...process.env, HOME: tmpHome, LINGYU_SERVER: origin },
    );
    assert.equal(okRun.code, 0, `预期退出码 0，实际 ${okRun.code}，stderr=${okRun.stderr}`);
    const stdout = okRun.stdout;

    // 1. 仅输出 19 位短回执码，不泄露 uploadToken，不附带长码
    const keyLine = stdout.split('\n').map((l) => l.trim()).find((l) => l.startsWith('LY-KEY-'));
    assert.equal(keyLine, fixedShortKey);
    assert.equal(keyLine!.length, 19);
    assert.equal(stdout.includes(uploadToken), false);

    // 2. 上传路径不含任何 query 凭据，凭据仅走 Header，载荷不含任何路径或对话原文
    assert.equal(receivedUrl, '/api/planet-code/upload');
    assert.equal(receivedHeader, uploadToken);
    assert.equal(receivedBody.includes('CONFIDENTIAL_SOURCE_CODE'), false);
    assert.equal(receivedBody.includes('TOP_SECRET_PROMPT_TEXT'), false);
    assert.equal(receivedBody.includes('secret-project-alpha'), false);
    assert.equal(receivedBody.includes(tmpHome), false);

    const parsedUpload = JSON.parse(receivedBody) as {
      v: number;
      pairId: string;
      machineHash: string;
      todayTokens: number;
      pastActiveDays: number;
      buckets: Array<[string, number, number]>;
      detectedTools: string[];
    };
    assert.equal(parsedUpload.v, 1);
    assert.equal(parsedUpload.pairId, pairId);
    assert.match(parsedUpload.machineHash, /^[0-9a-f]{12}$/);
    assert.equal(parsedUpload.todayTokens, 80_000); // 50k + 25k + 5k，严格排除 2M cache_read
    assert.equal(parsedUpload.pastActiveDays, 30); // 35 天截取最近 30 个有效日
    assert.equal(parsedUpload.buckets.length, 61); // 30 天 × 2 小时 + 今天 1 小时 = 61 条小时桶，零截断
    assert.deepEqual(parsedUpload.detectedTools, ['claude-code']);

    // 3. 上传失败（如过期 410）时非零退出且绝不静默打印长回执码
    shouldFail = true;
    const failRun = await runScriptViaStdin(
      scriptSrc,
      ['--pair-id', pairId, '--upload-token', uploadToken],
      { ...process.env, HOME: tmpHome, LINGYU_SERVER: origin },
    );
    assert.notEqual(failRun.code, 0);
    assert.equal(failRun.stdout.includes('LY-KEY-'), false);
    assert.match(failRun.stderr, /有效期|换一个码/);
  } finally {
    server.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
