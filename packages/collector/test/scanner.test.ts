import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearScanCache, scanLocalUsage } from '../src/scanner.ts';

test('scanLocalUsage：解析 Claude Code 与 Codex 日志，流式去重并严格排除 cache read', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-scan-test-'));
  const claudeDir = path.join(tmpDir, 'claude');
  const codexDir = path.join(tmpDir, 'codex');
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.mkdirSync(codexDir, { recursive: true });

  const nowIso = new Date().toISOString();
  try {
    // Claude Code 日志：同一个 message.id 出现两次流式事件，只取较大值且排除 cache_read_input_tokens
    fs.writeFileSync(
      path.join(claudeDir, 'session.jsonl'),
      [
        JSON.stringify({
          timestamp: nowIso,
          message: {
            id: 'msg_1',
            usage: { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 500, cache_read_input_tokens: 99999 },
          },
        }),
        JSON.stringify({
          timestamp: nowIso,
          message: {
            id: 'msg_1',
            usage: { input_tokens: 1000, output_tokens: 800, cache_creation_input_tokens: 500, cache_read_input_tokens: 99999 },
          },
        }),
      ].join('\n'),
      'utf8',
    );

    // Codex 日志：input_tokens=5000 中含 cached_input_tokens=3000 → 有效输入 2000 + 输出 1000 = 3000
    fs.writeFileSync(
      path.join(codexDir, 'codex.jsonl'),
      JSON.stringify({
        timestamp: nowIso,
        payload: {
          info: {
            last_token_usage: { input_tokens: 5000, cached_input_tokens: 3000, output_tokens: 1000 },
          },
        },
      }),
      'utf8',
    );

    const res = scanLocalUsage({ days: 7, claudeDir, codexDir });
    assert.equal(res.claudeFilesScanned, 1);
    assert.equal(res.codexFilesScanned, 1);
    // Claude 有效 = 1000 + 800 + 500 = 2300；Codex 有效 = (5000-3000) + 1000 = 3000；合计 = 5300
    assert.equal(res.totalEffectiveTokens, 5300);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P1-1 & P1-2 回归：Codex 重复 total_token_usage 不重复累加，Claude 跨文件重复 message.id 全局去重', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-dedup-test-'));
  const claudeDir = path.join(tmpDir, 'claude');
  const codexDir = path.join(tmpDir, 'codex');
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.mkdirSync(codexDir, { recursive: true });

  const nowIso = new Date().toISOString();
  try {
    // P1-2：Claude --resume / 分叉会话把同一条 msg_shared 复制进两个 jsonl
    const claudeLine = JSON.stringify({
      timestamp: nowIso,
      requestId: 'req_1',
      message: {
        id: 'msg_shared',
        usage: { input_tokens: 2000, output_tokens: 500, cache_creation_input_tokens: 300, cache_read_input_tokens: 50_000 },
      },
    });
    fs.writeFileSync(path.join(claudeDir, 'session-a.jsonl'), claudeLine, 'utf8');
    fs.writeFileSync(path.join(claudeDir, 'session-b-resumed.jsonl'), claudeLine, 'utf8');

    // P1-1：Codex 第 2 条与第 3 条 total_token_usage 完全相同（重复广播），必须只计一次
    fs.writeFileSync(
      path.join(codexDir, 'codex-dup.jsonl'),
      [
        JSON.stringify({
          timestamp: nowIso,
          payload: {
            info: {
              total_token_usage: { input_tokens: 10000, cached_input_tokens: 0, output_tokens: 200, total_tokens: 10200 },
              last_token_usage: { input_tokens: 10000, cached_input_tokens: 0, output_tokens: 200, total_tokens: 10200 },
            },
          },
        }),
        JSON.stringify({
          timestamp: nowIso,
          payload: {
            info: {
              total_token_usage: { input_tokens: 25000, cached_input_tokens: 10000, output_tokens: 500, total_tokens: 25500 },
              last_token_usage: { input_tokens: 15000, cached_input_tokens: 10000, output_tokens: 300, total_tokens: 15300 },
            },
          },
        }),
        // 重复事件（与上一条 total_token_usage 完全一致）
        JSON.stringify({
          timestamp: nowIso,
          payload: {
            info: {
              total_token_usage: { input_tokens: 25000, cached_input_tokens: 10000, output_tokens: 500, total_tokens: 25500 },
              last_token_usage: { input_tokens: 15000, cached_input_tokens: 10000, output_tokens: 300, total_tokens: 15300 },
            },
          },
        }),
      ].join('\n'),
      'utf8',
    );

    const res = scanLocalUsage({ days: 7, claudeDir, codexDir });
    // Claude 跨文件去重后 = 2000 + 500 + 300 = 2800
    // Codex 第 1 步有效 = 10000 + 200 = 10200；第 2 步增量 = (15000 - 10000) + 300 = 5300；第 3 步重复跳过 = 0 → Codex 合计 15500
    assert.equal(res.totalEffectiveTokens, 2800 + 15500);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('scanLocalUsage：按 mtime + size 增量缓存未变更日志，文件追加写入时精确失效重算', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-scan-cache-'));
  const claudeDir = path.join(tmpDir, 'claude');
  const codexDir = path.join(tmpDir, 'codex');
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.mkdirSync(codexDir, { recursive: true });

  try {
    const nowIso = new Date().toISOString();
    const claudeFile = path.join(claudeDir, 'c1.jsonl');
    const codexFile = path.join(codexDir, 'x1.jsonl');
    fs.writeFileSync(
      claudeFile,
      JSON.stringify({
        timestamp: nowIso,
        message: { id: 'msg_cache_1', usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 9999 } },
      }) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      codexFile,
      JSON.stringify({
        timestamp: nowIso,
        payload: { info: { last_token_usage: { input_tokens: 2000, cached_input_tokens: 500, output_tokens: 300 } } },
      }) + '\n',
      'utf8',
    );

    const first = scanLocalUsage({ days: 7, claudeDir, codexDir });
    assert.equal(first.cacheHits, 0);
    assert.equal(first.totalEffectiveTokens, 1500 + 1800);

    // 紧接着第二次扫描，2 个文件均未变更 → 100% 命中增量缓存且结果一致
    const second = scanLocalUsage({ days: 7, claudeDir, codexDir });
    assert.equal(second.cacheHits, 2);
    assert.equal(second.totalEffectiveTokens, first.totalEffectiveTokens);

    // 向 claude 日志追加一条新消息 → 仅 claude 文件失效重读，codex 仍命中缓存
    fs.appendFileSync(
      claudeFile,
      JSON.stringify({
        timestamp: nowIso,
        message: { id: 'msg_cache_2', usage: { input_tokens: 400, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
      }) + '\n',
      'utf8',
    );
    const third = scanLocalUsage({ days: 7, claudeDir, codexDir });
    assert.equal(third.cacheHits, 1);
    assert.equal(third.totalEffectiveTokens, first.totalEffectiveTokens + 500);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('v6.2：多工具零配置扫描（Gemini CLI / OpenCode / Cline）及缺省目录静默跳过', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-multi-tool-'));
  const geminiChatsDir = path.join(tmpDir, 'gemini', 'proj-hash', 'chats');
  const opencodeMsgDir = path.join(tmpDir, 'opencode', 'sess_01');
  const clineTask1Dir = path.join(tmpDir, 'cline', 'task_001');
  const clineTask2Dir = path.join(tmpDir, 'cline', 'task_002');
  const missingDir = path.join(tmpDir, 'does-not-exist');

  fs.mkdirSync(geminiChatsDir, { recursive: true });
  fs.mkdirSync(opencodeMsgDir, { recursive: true });
  fs.mkdirSync(clineTask1Dir, { recursive: true });
  fs.mkdirSync(clineTask2Dir, { recursive: true });

  const now = new Date();
  const recentIso = new Date(now.getTime() - 10 * 60_000).toISOString();

  try {
    // 1. Gemini CLI：input=6000 中含 cached=2000 → 有效输入 4000 + output 1200 + thoughts 300 = 5500；cacheRead = 2000
    fs.writeFileSync(
      path.join(geminiChatsDir, 'session-01.json'),
      JSON.stringify({
        startTime: recentIso,
        lastUpdated: recentIso,
        messages: [
          {
            id: 'g1',
            timestamp: recentIso,
            type: 'gemini',
            model: 'gemini-2.5-pro',
            tokens: { input: 6000, output: 1200, cached: 2000, thoughts: 300, total: 7500 },
          },
        ],
      }),
      'utf8',
    );

    // 2. OpenCode：input=3000 + output=800 + reasoning=200 + cache.write=1000 = 5000；cache.read=9000（必须排除于地皮）
    fs.writeFileSync(
      path.join(opencodeMsgDir, 'msg_001.json'),
      JSON.stringify({
        id: 'msg_001',
        role: 'assistant',
        modelID: 'claude-sonnet-4-5',
        time: { created: now.getTime() - 15 * 60_000, completed: now.getTime() - 14 * 60_000 },
        tokens: { input: 3000, output: 800, reasoning: 200, cache: { write: 1000, read: 9000 } },
      }),
      'utf8',
    );

    // 3. Cline task_001：同时存在 ui_messages.json 与 api_conversation_history.json，仅计 ui_messages.json 避免双重计数
    // 有效 = 2500 + 500 + 400 = 3400；cacheRead = 12000
    fs.writeFileSync(
      path.join(clineTask1Dir, 'ui_messages.json'),
      JSON.stringify([
        {
          ts: now.getTime() - 5 * 60_000,
          type: 'say',
          say: 'api_req_started',
          text: JSON.stringify({
            model: 'claude-opus-4-1',
            tokensIn: 2500,
            tokensOut: 500,
            cacheWrites: 400,
            cacheReads: 12000,
          }),
        },
      ]),
      'utf8',
    );
    fs.writeFileSync(
      path.join(clineTask1Dir, 'api_conversation_history.json'),
      JSON.stringify([
        {
          role: 'assistant',
          timestamp: recentIso,
          usage: { input_tokens: 99999, output_tokens: 99999 },
        },
      ]),
      'utf8',
    );

    // 4. Cline task_002：仅存在 api_conversation_history.json → 走兜底解析（有效 = 1000 + 600 = 1600）
    fs.writeFileSync(
      path.join(clineTask2Dir, 'api_conversation_history.json'),
      JSON.stringify([
        {
          role: 'assistant',
          timestamp: recentIso,
          model: 'deepseek-chat',
          usage: { input_tokens: 1000, output_tokens: 600, cache_read_input_tokens: 4000 },
        },
      ]),
      'utf8',
    );

    const res = scanLocalUsage({
      days: 7,
      now,
      claudeDir: missingDir, // 不存在目录静默跳过
      codexDir: missingDir,
      geminiDir: path.join(tmpDir, 'gemini'),
      opencodeDir: path.join(tmpDir, 'opencode'),
      clineDir: path.join(tmpDir, 'cline'),
    });

    assert.equal(res.claudeFilesScanned, 0);
    assert.equal(res.codexFilesScanned, 0);
    assert.equal(res.geminiFilesScanned, 1);
    assert.equal(res.opencodeFilesScanned, 1);
    assert.equal(res.clineFilesScanned, 2);

    // 有效总计（严格排除 cacheRead）= 5500 (gemini) + 5000 (opencode) + 3400 (cline1) + 1600 (cline2) = 15500
    assert.equal(res.totalEffectiveTokens, 15_500);
    assert.equal(res.insights.totalEffectiveTokens, 15_500);
    // 缓存命中仅在看板汇总 = 2000 + 9000 + 12000 + 4000 = 27000
    assert.equal(res.insights.totalCacheReadTokens, 27_000);
    assert.equal(res.insights.byTool.length, 3);
    assert.ok(res.insights.detectedTools.includes('gemini-cli'));
    assert.ok(res.insights.detectedTools.includes('opencode'));
    assert.ok(res.insights.detectedTools.includes('cline'));
    assert.ok(!res.insights.detectedTools.includes('claude-code'));
    assert.ok(res.insights.burnRatePerMin > 0);
    assert.ok(res.insights.totalEstimatedUsd > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('v6.2：Antigravity / Kettu 零配置解析，严格跳过 transcript_full.jsonl 防重并排除 cache_read_tokens', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-antigravity-test-'));
  const cliBrainLogs = path.join(tmpDir, 'antigravity-cli-brain', 'conv-001', '.system_generated', 'logs');
  const appBrainLogs = path.join(tmpDir, 'antigravity-app-brain', 'conv-002', '.system_generated', 'logs');
  const missingDir = path.join(tmpDir, 'missing-brain');

  fs.mkdirSync(cliBrainLogs, { recursive: true });
  fs.mkdirSync(appBrainLogs, { recursive: true });

  const now = new Date();
  const recentIso = new Date(now.getTime() - 8 * 60_000).toISOString();

  try {
    // 1. antigravity-cli/brain 下的 transcript.jsonl（含 2 条模型响应 + 1 条用户输入）
    // 有效 = (12000 + 800) + (4500 + 350) = 17650；cache_read = 0 + 30000 = 30000（绝不计入地皮）
    const cliLines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        status: 'DONE',
        created_at: recentIso,
        content: 'SHOULD_NEVER_BE_UPLOADED',
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: recentIso,
        model: 'gemini-4-neon-medium',
        input_tokens: 12000,
        output_tokens: 800,
        cache_read_tokens: 0,
      }),
      JSON.stringify({
        step_index: 4,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: recentIso,
        model: 'gemini-4-neon-high',
        input_tokens: 4500,
        output_tokens: 350,
        cache_read_tokens: 30000,
      }),
    ].join('\n');

    fs.writeFileSync(path.join(cliBrainLogs, 'transcript.jsonl'), cliLines, 'utf8');
    // 同目录下并存的 transcript_full.jsonl（全量镜像），必须严格跳过防止双重计数！
    fs.writeFileSync(path.join(cliBrainLogs, 'transcript_full.jsonl'), cliLines, 'utf8');

    // 2. antigravity/brain 下的 transcript.jsonl（支持可选 cache_creation_tokens）
    // 有效 = 3000 + 600 + 400 = 4000；cache_read = 15000
    fs.writeFileSync(
      path.join(appBrainLogs, 'transcript.jsonl'),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        created_at: recentIso,
        model: 'gemini-4-hydrogen-tiered-high',
        input_tokens: 3000,
        output_tokens: 600,
        cache_creation_tokens: 400,
        cache_read_tokens: 15000,
      }) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(appBrainLogs, 'transcript_full.jsonl'),
      JSON.stringify({
        step_index: 1,
        created_at: recentIso,
        model: 'gemini-4-hydrogen-tiered-high',
        input_tokens: 999999,
        output_tokens: 999999,
        cache_read_tokens: 999999,
      }) + '\n',
      'utf8',
    );

    const res = scanLocalUsage({
      days: 7,
      now,
      antigravityDirs: [
        path.join(tmpDir, 'antigravity-cli-brain'),
        path.join(tmpDir, 'antigravity-app-brain'),
        missingDir,
      ],
    });

    // 仅扫描 2 份 transcript.jsonl，绝不扫描 transcript_full.jsonl，且不回扫宿主其他工具目录
    assert.equal(res.antigravityFilesScanned, 2);
    assert.equal(res.claudeFilesScanned, 0);
    assert.equal(res.codexFilesScanned, 0);
    // 有效总计 = 17650 + 4000 = 21650（严格排除 45000 cache_read_tokens）
    assert.equal(res.totalEffectiveTokens, 21_650);
    assert.equal(res.insights.totalEffectiveTokens, 21_650);
    assert.equal(res.insights.totalCacheReadTokens, 45_000);
    assert.deepEqual(res.insights.detectedTools, ['antigravity']);
    assert.equal(res.insights.byTool.length, 1);
    assert.equal(res.insights.byTool[0]?.tool, 'antigravity');
    assert.equal(res.insights.byTool[0]?.effectiveTokens, 21_650);
    assert.equal(res.insights.byTool[0]?.cacheReadTokens, 45_000);
    assert.equal(res.insights.byModel[0]?.modelFamily, 'gemini-2.5');
    assert.ok(res.insights.totalEstimatedUsd > 0);

    // 二次扫描命中增量缓存
    const second = scanLocalUsage({
      days: 7,
      now,
      antigravityDirs: [
        path.join(tmpDir, 'antigravity-cli-brain'),
        path.join(tmpDir, 'antigravity-app-brain'),
        missingDir,
      ],
    });
    assert.equal(second.cacheHits, 2);
    assert.equal(second.totalEffectiveTokens, 21_650);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});

test('v6.2：WorkBuddy 本地 JSONL 零配置解析（扣除 cache_read、毫秒/ISO 时间戳、去重、增量缓存与目录隔离）', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-workbuddy-test-'));
  const projDir = path.join(tmpDir, 'workbuddy-projects', 'Users-dev-demo');
  fs.mkdirSync(projDir, { recursive: true });

  const now = new Date();
  const recentMs = now.getTime() - 12 * 60_000;
  const recentIso = new Date(now.getTime() - 6 * 60_000).toISOString();

  try {
    // 模拟 WorkBuddy 真实 JSONL 结构：
    // 1) OpenAI 风格（input_tokens 已含 cache_read_input_tokens，input+output === total_tokens）+ 毫秒数字时间戳
    //    有效输入 = 37498 - 33024 = 4474，输出 = 246 → 有效 = 4720；cacheRead = 33024
    // 2) 同 providerData.messageId 重复行，必须去重不双计
    // 3) Anthropic 风格（含 cache_creation_input_tokens，无 total_tokens）+ ISO 时间戳
    //    有效 = 2000 + 500 + 300 = 2800；cacheRead = 12000
    const lines = [
      JSON.stringify({
        type: 'function_call',
        id: 'evt_1',
        timestamp: recentMs,
        providerData: {
          messageId: 'wb_msg_001',
          model: 'deepseek-v4.1-flash',
          requestModelName: 'Deepseek-V4.1-Flash',
        },
        message: {
          usage: {
            input_tokens: 37498,
            output_tokens: 246,
            total_tokens: 37744,
            cache_read_input_tokens: 33024,
          },
        },
      }),
      // 同 messageId 的重复行（较小值，应被忽略）
      JSON.stringify({
        type: 'function_call',
        id: 'evt_1_dup',
        timestamp: recentMs,
        providerData: {
          messageId: 'wb_msg_001',
          model: 'deepseek-v4.1-flash',
        },
        message: {
          usage: {
            input_tokens: 35000,
            output_tokens: 100,
            total_tokens: 35100,
            cache_read_input_tokens: 33024,
          },
        },
      }),
      // Anthropic 风格 + ISO 时间戳
      JSON.stringify({
        type: 'message',
        id: 'evt_2',
        timestamp: recentIso,
        message: {
          id: 'wb_msg_002',
          model: 'claude-sonnet-4-5',
          usage: {
            input_tokens: 2000,
            output_tokens: 500,
            cache_creation_input_tokens: 300,
            cache_read_input_tokens: 12000,
          },
        },
      }),
    ].join('\n');

    fs.writeFileSync(path.join(projDir, 'session-wb.jsonl'), lines + '\n', 'utf8');

    const res = scanLocalUsage({
      days: 7,
      now,
      workbuddyDir: path.join(tmpDir, 'workbuddy-projects'),
    });

    // 仅扫描 WorkBuddy 目录，不回扫宿主其他 6 个工具目录（目录隔离断言）
    assert.equal(res.workbuddyFilesScanned, 1);
    assert.equal(res.claudeFilesScanned, 0);
    assert.equal(res.codexFilesScanned, 0);
    assert.equal(res.antigravityFilesScanned, 0);
    assert.equal(res.geminiFilesScanned, 0);
    assert.equal(res.opencodeFilesScanned, 0);
    assert.equal(res.clineFilesScanned, 0);

    // 有效总计 = 4720 + 2800 = 7520；cacheRead = 33024 + 12000 = 45024（严格排除于地皮成长外）
    assert.equal(res.totalEffectiveTokens, 7_520);
    assert.equal(res.insights.totalEffectiveTokens, 7_520);
    assert.equal(res.insights.totalCacheReadTokens, 45_024);
    assert.deepEqual(res.insights.detectedTools, ['workbuddy']);
    assert.equal(res.insights.byTool.length, 1);
    assert.equal(res.insights.byTool[0]?.tool, 'workbuddy');
    assert.equal(res.insights.byTool[0]?.effectiveTokens, 7_520);
    assert.equal(res.insights.byTool[0]?.cacheReadTokens, 45_024);
    assert.ok(res.insights.byModel.some((m) => m.modelFamily === 'deepseek'));
    assert.ok(res.insights.byModel.some((m) => m.modelFamily === 'claude-sonnet'));
    assert.equal(res.cacheHits, 0);

    // 二次扫描命中 mtime + size 增量缓存
    const second = scanLocalUsage({
      days: 7,
      now,
      workbuddyDir: path.join(tmpDir, 'workbuddy-projects'),
    });
    assert.equal(second.cacheHits, 1);
    assert.equal(second.totalEffectiveTokens, 7_520);

    // 不存在的 workbuddyDir 静默跳过不报错
    const missing = scanLocalUsage({
      days: 7,
      now,
      workbuddyDir: path.join(tmpDir, 'not-exist-workbuddy'),
    });
    assert.equal(missing.workbuddyFilesScanned, 0);
    assert.equal(missing.totalEffectiveTokens, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});
