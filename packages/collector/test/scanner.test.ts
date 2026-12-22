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
