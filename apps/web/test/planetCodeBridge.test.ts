import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import {
  buildPlanetCodeAgentPrompt,
  buildPlanetCodeCommand,
  clearPendingPlanetCodeSync,
  CURATED_MEMORY_PLANET_POOL,
  decodePlanetReceiptKey,
  encodePlanetReceiptKey,
  generatePairId,
  isValidPairId,
  loadPendingPlanetCodeSync,
  pickMemoryPlanetForMachine,
  savePendingPlanetCodeSync,
  splitPlanetCodeBucketsByToday,
  type PlanetCodeReceiptPayload,
  type SessionStorageLike,
} from '../src/lib/planetCodeBridge.ts';
import {
  CLOUD_ACCOUNT_RETRY_DELAY_MS,
  fetchCloudAccountWithRetry,
} from '../src/lib/cloudAccountSession.ts';
import { buildLocalSyncScriptSource } from '../src/server/syncScript.ts';

function createMemoryStorage(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('generatePairId 生成全局唯一 16 位十六进制配对号，且 buildPlanetCodeAgentPrompt 携带 pairId', () => {
  const a = generatePairId();
  const b = generatePairId();
  assert.ok(isValidPairId(a));
  assert.ok(isValidPairId(b));
  assert.notEqual(a, b);

  const cmd = buildPlanetCodeCommand('https://lingyu.dandantv.site/', a);
  assert.equal(cmd, `curl -fsSL https://lingyu.dandantv.site/api/sync-script | node - --pair-id ${a}`);

  const prompt = buildPlanetCodeAgentPrompt('https://lingyu.dandantv.site', a);
  assert.ok(prompt.includes(a));
  assert.ok(prompt.includes('LY-KEY-'));
  assert.ok(prompt.includes('cacheReadTokens'));
});

test('LY-KEY 编解码：正常往返、自动提取包裹文本，并严格拦截 pairId 错配与损坏 Key', async () => {
  const pairId = generatePairId();
  const otherPairId = generatePairId();
  const payload: PlanetCodeReceiptPayload = {
    v: 1,
    pairId,
    machineHash: 'a1b2c3d4e5f6',
    generatedAt: '2026-12-29T08:00:00.000Z',
    detectedTools: ['claude-code', 'antigravity'],
    todayTokens: 128_500,
    pastActiveDays: 9,
    buckets: [
      { logicalDate: '2026-12-29', hour: 14, tokens: 128_500 },
      { logicalDate: '2026-12-28', hour: 11, tokens: 64_000 },
    ],
  };

  const key = await encodePlanetReceiptKey(payload);
  assert.ok(key.startsWith('LY-KEY-'));

  // 即使 Agent 返回时折成多行、夹杂空格/换行与反引号，也能 100% 正常解码
  const wrappedMultilineKey = `\`\`\`\n${key.slice(0, 24)}\n  ${key.slice(24, 52)}\r\n${key.slice(52)}\n\`\`\`\n请复制上方回执。`;
  const okRes = await decodePlanetReceiptKey(`这是你的回执 Key：\n${wrappedMultilineKey}`, pairId);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.payload.pairId, pairId);
    assert.equal(okRes.payload.machineHash, 'a1b2c3d4e5f6');
    assert.deepEqual(okRes.payload.detectedTools, ['claude-code', 'antigravity']);
    assert.equal(okRes.payload.todayTokens, 128_500);
    assert.equal(okRes.payload.pastActiveDays, 9);
    assert.equal(okRes.payload.buckets.length, 2);
  }

  // 防并发串码：pairId 不一致必须拒绝
  const mismatch = await decodePlanetReceiptKey(key, otherPairId);
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) {
    assert.match(mismatch.error, /不匹配/);
  }

  // 篡改 / 损坏 Key 必须拦截
  const corrupted = await decodePlanetReceiptKey(`${key.slice(0, 18)}XXXX`, pairId);
  assert.equal(corrupted.ok, false);

  // 无前缀垃圾文本必须拦截
  const invalid = await decodePlanetReceiptKey('not-a-valid-key', pairId);
  assert.equal(invalid.ok, false);

  // 大体量 60 天 500 条小时桶压缩/解压往返，防 DecompressionStream 背压死锁回归
  const bigBuckets = Array.from({ length: 500 }, (_, i) => ({
    logicalDate: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
    hour: i % 24,
    tokens: 12_345 + i * 100,
  }));
  const bigKey = await encodePlanetReceiptKey({ ...payload, buckets: bigBuckets });
  const bigDecoded = await decodePlanetReceiptKey(bigKey, pairId);
  assert.equal(bigDecoded.ok, true);
  if (bigDecoded.ok) {
    assert.equal(bigDecoded.payload.buckets.length, 500);
  }
});

test('pickMemoryPlanetForMachine 按匿名指纹确定性抽取精选零号回忆星，且 sessionStorage 暂存读写正常', () => {
  assert.ok(CURATED_MEMORY_PLANET_POOL.length >= 6);
  const p1 = pickMemoryPlanetForMachine('a1b2c3d4e5f6');
  const p2 = pickMemoryPlanetForMachine('A1B2C3D4E5F6');
  assert.deepEqual(p1, p2);
  assert.ok(p1.seed.startsWith('LY-MEM-'));

  const storage = createMemoryStorage();
  assert.equal(loadPendingPlanetCodeSync(storage), null);
  savePendingPlanetCodeSync(storage, {
    receipt: {
      v: 1,
      pairId: 'lyp_0123456789abcdef',
      machineHash: 'a1b2c3d4e5f6',
      generatedAt: '2026-12-29T08:00:00.000Z',
      detectedTools: ['codex'],
      todayTokens: 5000,
      buckets: [],
      pastActiveDays: 3,
    },
    wantMemoryPlanet: true,
    memoryPlanetSeed: p1.seed,
    memoryPlanetTheme: p1.theme,
    savedAt: '2026-12-29T08:01:00.000Z',
  });
  const loaded = loadPendingPlanetCodeSync(storage);
  assert.equal(loaded?.wantMemoryPlanet, true);
  assert.equal(loaded?.memoryPlanetSeed, p1.seed);
  clearPendingPlanetCodeSync(storage);
  assert.equal(loadPendingPlanetCodeSync(storage), null);
});

test('sync-script 输出合法可执行 JS，零外部依赖，覆盖 7 款工具并严格排除 cacheReadTokens', () => {
  const src = buildLocalSyncScriptSource('https://lingyu.dandantv.site');
  // 去掉 shebang 后用 vm.Script 校验完整 JS 语法无误
  const body = src.replace(/^#!.*\n/, '');
  assert.doesNotThrow(() => new vm.Script(body, { filename: 'sync-script.js' }));

  // 严格校验仅使用 Node.js 内置模块（零第三方依赖）
  const requires = [...src.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  assert.ok(requires.length >= 5);
  for (const mod of requires) {
    assert.ok(mod.startsWith('node:'), `不允许第三方依赖: ${mod}`);
  }

  // 覆盖 7 款工具 + cacheRead 排除 + 匿名指纹 + LY-KEY 输出
  for (const tool of ['claude-code', 'codex', 'antigravity', 'workbuddy', 'gemini-cli', 'opencode', 'cline']) {
    assert.ok(src.includes(tool), `缺少工具支持: ${tool}`);
  }
  assert.ok(src.includes('transcript.jsonl'));
  assert.ok(src.includes('cache_read_input_tokens'));
  assert.ok(src.includes('LY-KEY-'));
  assert.ok(src.includes('sha256'));
  assert.ok(src.includes('compactBucketsForReceiptKey'));
});

test('sync-script 实跑输出紧凑 LY-KEY（大幅瘦身）且可被 decodePlanetReceiptKey 完整还原今日与历史', async () => {
  const pairId = generatePairId();
  const src = buildLocalSyncScriptSource('https://lingyu.dandantv.site');
  const stdout = execFileSync(process.execPath, ['-', '--pair-id', pairId], {
    input: src,
    encoding: 'utf8',
    timeout: 15_000,
  });
  const keyLine = stdout.split('\n').map((l) => l.trim()).find((l) => l.startsWith('LY-KEY-'));
  assert.ok(keyLine, 'sync-script 应输出 LY-KEY- 行');
  // 瘦身后长度应远小于原来的 3909 字符（通常在 350~1000 字符内）
  assert.ok(keyLine.length < 1200, `LY-KEY 长度应大幅缩小，实际为 ${keyLine.length}`);

  // 模拟聊天框按每 64 字符折行后再解码
  const folded = keyLine.replace(/(.{64})/g, '$1\n');
  const decoded = await decodePlanetReceiptKey(`\`\`\`\n${folded}\n\`\`\``, pairId);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.payload.pairId, pairId);
    assert.ok(decoded.payload.machineHash.length === 12);
    assert.ok(decoded.payload.todayTokens >= 0);
    assert.ok(decoded.payload.pastActiveDays <= 30);
  }
});

test('CloudAccountGate 会话校验：瞬时 5xx/网络异常自动重试 1 次（800ms），401/404 不重试', async () => {
  assert.equal(CLOUD_ACCOUNT_RETRY_DELAY_MS, 800);

  // 场景 1：首次 503，重试后 200 成功
  let calls = 0;
  let waited = 0;
  const recovered = await fetchCloudAccountWithRetry(
    async () => {
      calls += 1;
      if (calls === 1) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({ email: 'star@lingyu.dev' }) };
    },
    {
      sleep: async (ms) => { waited += ms; },
    },
  );
  assert.equal(calls, 2);
  assert.equal(waited, 800);
  assert.deepEqual(recovered, { mode: 'signed-in', email: 'star@lingyu.dev' });

  // 场景 2：两次网络异常后进入 error
  let errCalls = 0;
  const failed = await fetchCloudAccountWithRetry(
    async () => {
      errCalls += 1;
      throw new Error('network down');
    },
    { sleep: async () => {} },
  );
  assert.equal(errCalls, 2);
  assert.deepEqual(failed, { mode: 'error' });

  // 场景 3：401 不重试，立即返回 signed-out
  let unauthCalls = 0;
  const unauth = await fetchCloudAccountWithRetry(
    async () => {
      unauthCalls += 1;
      return { ok: false, status: 401, json: async () => ({}) };
    },
    { sleep: async () => {} },
  );
  assert.equal(unauthCalls, 1);
  assert.deepEqual(unauth, { mode: 'signed-out' });
});

test('CloudAccountGate 错误页退路、RobotBindingStage 无桌面端下载按钮与示范星球收口防回归', () => {
  const gateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CloudAccountGate.tsx'),
    'utf8',
  );
  assert.ok(gateSrc.includes('fetchCloudAccountWithRetry'));
  assert.ok(gateSrc.includes('重新登录 / 切换账号'));
  assert.ok(gateSrc.includes('查看示范星球'));
  assert.ok(gateSrc.includes('flushPendingPlanetCodeSync'));

  const bindingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/RobotBindingStage.tsx'),
    'utf8',
  );
  assert.equal(bindingSrc.includes('MAC_DESKTOP_DOWNLOAD_URL'), false);
  assert.equal(bindingSrc.includes('下载 macOS 桌面端'), false);
  assert.equal(bindingSrc.includes('以下是示例工具，未扫描本机'), false);
  assert.ok(bindingSrc.includes('获取我的星球码'));
  assert.ok(bindingSrc.includes('复制星球码'));
  assert.ok(bindingSrc.includes('确认绑定并同步'));
  assert.ok(bindingSrc.includes('MemoryPlanetPreviewCanvas'));
  assert.ok(bindingSrc.includes('421467016@qq.com'));

  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );
  const demoStateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/demoPlanetState.ts'),
    'utf8',
  );
  assert.ok(demoStateSrc.includes('DEMO_SINGLE_PLANET_LIT_DAYS = 30'));
  assert.ok(studioSrc.includes('示范星球 · 仅作示例'));
  assert.ok(studioSrc.includes('demo-create-planet-cta'));
  assert.ok(studioSrc.includes('localSyncConnected='));

  // 前端彻底移除本地多存档切换 / 新建本地账号入口
  assert.equal(studioSrc.includes('AccountSwitcherModal'), false);
  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  assert.equal(profileSrc.includes('切换 / 新建本地账号'), false);
  assert.equal(profileSrc.includes('onOpenAccountSwitcher'), false);
  const drawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AccountSettingsDrawer.tsx'),
    'utf8',
  );
  assert.equal(drawerSrc.includes('切换存档'), false);
  assert.equal(drawerSrc.includes('onOpenAccountSwitcher'), false);

  // 星球码落档严格按今日切日拆分：仅 todayBuckets 写 /api/usage/hourly，historyBuckets 仅传 /api/galaxy/memory
  assert.ok(gateSrc.includes('splitPlanetCodeBucketsByToday'));
  assert.ok(gateSrc.includes('buckets: todayBuckets'));
  assert.ok(gateSrc.includes('historyBuckets'));
  assert.ok(bindingSrc.includes('splitPlanetCodeBucketsByToday'));
  assert.ok(bindingSrc.includes('buckets: todayBuckets'));
});

test('splitPlanetCodeBucketsByToday 严格隔离 30 天历史桶与今日桶，绝不混入正式新星', () => {
  const today = '2026-12-29';
  const allBuckets = [
    ...Array.from({ length: 30 }, (_, i) => ({
      logicalDate: `2026-11-${String(i + 1).padStart(2, '0')}`,
      hour: 14,
      tokens: 20_000 + i * 500,
    })),
    { logicalDate: today, hour: 15, tokens: 88_000 },
  ];
  const { todayBuckets, historyBuckets } = splitPlanetCodeBucketsByToday(allBuckets, today);
  assert.equal(todayBuckets.length, 1);
  assert.equal(todayBuckets[0]!.logicalDate, today);
  assert.equal(historyBuckets.length, 30);
  assert.ok(historyBuckets.every((b) => b.logicalDate < today));
});
