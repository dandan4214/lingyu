import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearScanCache } from '../src/scanner.ts';
import { bindHarnessCollector } from '../src/harness/runtime.ts';
import { READONLY_MCP_TOOLS, handleReadOnlyMcpRequest } from '../src/harness/mcpServer.ts';

test('只读 MCP 服务：提供今日/近 30 天/状态查询，严禁泄露路径、提示词、代码与凭证', () => {
  clearScanCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-mcp-test-'));
  const harnessHome = path.join(tmpDir, 'harness-home');
  const claudeDir = path.join(tmpDir, 'claude');
  fs.mkdirSync(claudeDir, { recursive: true });

  const now = new Date('2026-12-29T15:00:00+08:00');
  const secretToken = 'ly_tok_mcp_secret_9876543210';
  const secretPrompt = 'PRIVATE_PROMPT_NEVER_LEAK_XYZ';

  try {
    bindHarnessCollector({
      endpoint: 'http://127.0.0.1:3849',
      syncToken: secretToken,
      deviceId: 'mcp-dev-01',
      harnessHome,
      now,
    });

    fs.writeFileSync(
      path.join(claudeDir, 'sensitive-session.jsonl'),
      [
        JSON.stringify({
          timestamp: '2026-12-28T10:00:00+08:00',
          cwd: '/Users/alice/private-repo',
          prompt: secretPrompt,
          message: {
            id: 'm_hist',
            model: 'claude-sonnet-4-5',
            content: secretPrompt,
            usage: { input_tokens: 3000, output_tokens: 1000, cache_read_input_tokens: 5000 },
          },
        }),
        JSON.stringify({
          timestamp: '2026-12-29T14:15:00+08:00',
          cwd: '/Users/alice/private-repo',
          prompt: secretPrompt,
          message: {
            id: 'm_today',
            model: 'claude-sonnet-4-5',
            content: secretPrompt,
            // 故意省略 cache_read_input_tokens，确认诊断准确区分缺字段
            usage: { input_tokens: 2000, output_tokens: 600, cache_creation_input_tokens: 400 },
          },
        }),
      ].join('\n') + '\n',
      'utf8',
    );

    // 1. initialize & tools/list：全部工具显式声明 readOnlyHint: true
    const initResp = handleReadOnlyMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, { harnessHome, now });
    assert.equal(initResp?.id, 1);
    assert.ok(initResp?.result);

    const listResp = handleReadOnlyMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { harnessHome, now });
    const tools = (listResp?.result as { tools: typeof READONLY_MCP_TOOLS }).tools;
    assert.equal(tools.length, 3);
    assert.ok(tools.every((t) => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false));

    // 2. lingyu_get_today_usage
    const todayResp = handleReadOnlyMcpRequest(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'lingyu_get_today_usage', arguments: {} } },
      { harnessHome, now, scanOptions: { claudeDir } },
    );
    const todayJson = JSON.stringify(todayResp);
    assert.equal(todayJson.includes(secretPrompt), false);
    assert.equal(todayJson.includes(secretToken), false);
    assert.equal(todayJson.includes('/Users/alice'), false);
    assert.equal(todayJson.includes('sensitive-session.jsonl'), false);
    const todayStructured = (todayResp?.result as { structuredContent: Record<string, unknown> }).structuredContent;
    assert.equal(todayStructured.todayLogicalDate, '2026-12-29');
    assert.equal(todayStructured.todayEffectiveTokens, 3000);
    assert.deepEqual(
      (todayStructured.cacheReadDiagnostics as { missingFieldEntries: number; reportedEntries: number }).missingFieldEntries,
      1,
    );

    // 3. lingyu_get_30d_usage：今日与历史严格分离
    const d30Resp = handleReadOnlyMcpRequest(
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'lingyu_get_30d_usage', arguments: { days: 30 } } },
      { harnessHome, now, scanOptions: { claudeDir } },
    );
    const d30Json = JSON.stringify(d30Resp);
    assert.equal(d30Json.includes(secretPrompt), false);
    assert.equal(d30Json.includes(secretToken), false);
    assert.equal(d30Json.includes('/Users/alice'), false);
    const d30Structured = (d30Resp?.result as {
      structuredContent: {
        today: { effectiveTokens: number };
        history: { activeDays: number; effectiveTokens: number };
      };
    }).structuredContent;
    assert.equal(d30Structured.today.effectiveTokens, 3000);
    assert.equal(d30Structured.history.activeDays, 1);
    assert.equal(d30Structured.history.effectiveTokens, 4000);

    // 4. lingyu_get_harness_status：只返回 endpointHost，绝不泄露 syncToken 或绝对目录路径
    const statusResp = handleReadOnlyMcpRequest(
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'lingyu_get_harness_status', arguments: {} } },
      { harnessHome, now },
    );
    const statusJson = JSON.stringify(statusResp);
    assert.equal(statusJson.includes(secretToken), false);
    assert.equal(statusJson.includes(harnessHome), false);
    const statusStructured = (statusResp?.result as {
      structuredContent: { bound: boolean; endpointHost: string; harnesses: unknown[] };
    }).structuredContent;
    assert.equal(statusStructured.bound, true);
    assert.equal(statusStructured.endpointHost, '127.0.0.1:3849');
    assert.equal(statusStructured.harnesses.length, 7);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearScanCache();
  }
});
