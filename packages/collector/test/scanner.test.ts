import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanLocalUsage } from '../src/scanner.ts';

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
