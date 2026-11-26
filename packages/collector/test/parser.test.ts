import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateUsageEntries, computeEffectiveTokens } from '../src/parser.ts';

test('严格排除 cacheReadTokens，仅汇总 input + output + cacheCreation', () => {
  const eff = computeEffectiveTokens({
    timestamp: '2026-11-26T10:15:00+08:00',
    source: 'codex',
    inputTokens: 120_000,
    outputTokens: 30_000,
    cacheCreationTokens: 50_000,
    cacheReadTokens: 15_000_000, // 必须被排除
  });
  assert.equal(eff, 200_000);
});

test('按凌晨 04:00 切日聚合，且输出不含任何隐私字段', () => {
  const res = aggregateUsageEntries([
    {
      timestamp: '2026-11-26T02:30:00+08:00', // 凌晨 2 点归属 11-25
      source: 'claude_code',
      inputTokens: 10_000,
      outputTokens: 5_000,
      cacheReadTokens: 900_000,
    },
    {
      timestamp: '2026-11-26T14:10:00+08:00',
      source: 'codex',
      inputTokens: 40_000,
      outputTokens: 10_000,
    },
    {
      timestamp: '2026-11-26T14:50:00+08:00',
      source: 'claude_code',
      inputTokens: 20_000,
      outputTokens: 5_000,
    },
  ]);

  assert.equal(res.length, 2);
  assert.deepEqual(res[0], { logicalDate: '2026-11-25', hour: 2, tokens: 15_000 });
  assert.deepEqual(res[1], { logicalDate: '2026-11-26', hour: 14, tokens: 75_000 });
  assert.deepEqual(Object.keys(res[0]!).sort(), ['hour', 'logicalDate', 'tokens']);
});
