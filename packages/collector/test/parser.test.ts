import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateUsageEntries,
  computeEffectiveTokens,
  estimateEntryCacheSavedUsd,
  estimateEntryUsd,
  normalizeModelFamily,
  summarizeUsageInsights,
} from '../src/parser.ts';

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

test('v6.2：模型族归一化、离线等效 API 价值估算与近 1 小时燃烧速率汇总', () => {
  assert.equal(normalizeModelFamily('claude-3-7-sonnet-20250219'), 'claude-sonnet');
  assert.equal(normalizeModelFamily('claude-opus-4-1'), 'claude-opus');
  assert.equal(normalizeModelFamily('gpt-5-codex'), 'gpt-5');
  assert.equal(normalizeModelFamily('o3-mini'), 'o3/o4');
  assert.equal(normalizeModelFamily('gemini-2.5-pro'), 'gemini-2.5');
  assert.equal(normalizeModelFamily(undefined, 'gemini_cli'), 'gemini-2.5');

  const now = new Date('2026-12-25T15:30:00+08:00');
  const entries = [
    {
      timestamp: '2026-12-25T15:10:00+08:00',
      source: 'claude_code' as const,
      model: 'claude-sonnet-4-5',
      inputTokens: 100_000,
      outputTokens: 20_000,
      cacheCreationTokens: 0,
      cacheReadTokens: 1_000_000,
    },
    {
      timestamp: '2026-12-25T15:20:00+08:00',
      source: 'gemini_cli' as const,
      model: 'gemini-2.5-pro',
      inputTokens: 50_000,
      outputTokens: 10_000,
      cacheReadTokens: 200_000,
    },
    {
      // 3 小时前（属于今日，但不计入最近 1 小时燃烧速率）
      timestamp: '2026-12-25T12:00:00+08:00',
      source: 'codex' as const,
      model: 'gpt-5',
      inputTokens: 200_000,
      outputTokens: 40_000,
      cacheReadTokens: 500_000,
    },
  ];

  // 单条估算：claude-sonnet (0.1M*3 + 0.02M*15 + 1M*0.3) = 0.3 + 0.3 + 0.3 = 0.90 USD
  assert.ok(Math.abs(estimateEntryUsd(entries[0]!) - 0.9) < 1e-6);

  const insights = summarizeUsageInsights(entries, { now, windowDays: 30 });
  // 今日有效 = 120k + 60k + 240k = 420k；今日缓存命中 = 1.7M（与有效严格隔离）
  assert.equal(insights.todayEffectiveTokens, 420_000);
  assert.equal(insights.todayCacheReadTokens, 1_700_000);
  // 近 1 小时有效 = 120k + 60k = 180k → 180k / 60 = 3000 tok/min
  assert.equal(insights.burnRatePerMin, 3000);
  assert.equal(insights.todayActiveMinutes, 3);
  assert.ok(insights.todayEstimatedUsd > 1.5);
  assert.equal(insights.byTool.length, 3);
  assert.equal(insights.byModel.length, 3);
  assert.equal(insights.byTool[0]!.tool, 'codex');
  assert.equal(insights.byModel[0]!.modelFamily, 'gpt-5');
});

test('Kettu 看板指标：缓存节省、请求数、24 小时分布、最忙时段与昨日同时段同比', () => {
  const now = new Date('2026-12-25T15:30:00+08:00');
  const entries = [
    // 昨日 10:00（在昨日同一逻辑时刻 15:30 之前，计入昨日同比基数）
    {
      timestamp: '2026-12-24T10:00:00+08:00',
      source: 'claude_code' as const,
      model: 'claude-sonnet-4-5',
      inputTokens: 80_000,
      outputTokens: 20_000,
      cacheReadTokens: 500_000,
    },
    // 昨日 20:00（晚于昨日同一时刻 15:30，不应计入昨日同时段基数）
    {
      timestamp: '2026-12-24T20:00:00+08:00',
      source: 'claude_code' as const,
      model: 'claude-sonnet-4-5',
      inputTokens: 400_000,
      outputTokens: 100_000,
    },
    // 今日 11:00
    {
      timestamp: '2026-12-25T11:15:00+08:00',
      source: 'codex' as const,
      model: 'gpt-5',
      inputTokens: 40_000,
      outputTokens: 10_000,
      cacheReadTokens: 200_000,
    },
    // 今日 14:00（最忙时段）
    {
      timestamp: '2026-12-25T14:20:00+08:00',
      source: 'claude_code' as const,
      model: 'claude-sonnet-4-5',
      inputTokens: 60_000,
      outputTokens: 15_000,
      cacheCreationTokens: 5_000,
      cacheReadTokens: 1_000_000,
    },
  ];

  // claude-sonnet 缓存节省：(3.0 - 0.3) * 1M / 1M = 2.70 USD
  assert.ok(Math.abs(estimateEntryCacheSavedUsd(entries[3]!) - 2.7) < 1e-6);

  const insights = summarizeUsageInsights(entries, { now, windowDays: 30 });
  // 今日有效 = 50k + 80k = 130k，昨日同时段 = 100k → +30%
  assert.equal(insights.todayEffectiveTokens, 130_000);
  assert.equal(insights.todayInputTokens, 100_000);
  assert.equal(insights.todayOutputTokens, 25_000);
  assert.equal(insights.todayCacheCreationTokens, 5_000);
  assert.equal(insights.todayRequestsCount, 2);
  assert.equal(insights.todayAvgTokensPerRequest, 65_000);
  assert.equal(insights.yesterdaySameTimeEffectiveTokens, 100_000);
  assert.equal(insights.todayVsYesterdayPct, 30);
  assert.equal(insights.busiestHour, 14);
  assert.equal(insights.todayActiveHours, 2);
  assert.equal(insights.hourlyToday?.[14], 80_000);
  assert.equal(insights.hourlyToday?.[11], 50_000);
  assert.ok((insights.todayCacheSavedUsd ?? 0) > 2.8);
  assert.ok((insights.hourlyBaselineAvg ?? 0) > 0);
});

test('无昨日数据时同比安全返回 null（绝不出现 NaN 或 Infinity）', () => {
  const now = new Date('2026-12-25T15:30:00+08:00');
  const insights = summarizeUsageInsights(
    [
      {
        timestamp: '2026-12-25T14:00:00+08:00',
        source: 'antigravity',
        model: 'gemini-2.5-pro',
        inputTokens: 50_000,
        outputTokens: 10_000,
      },
    ],
    { now, windowDays: 30 },
  );
  assert.equal(insights.yesterdaySameTimeEffectiveTokens, null);
  assert.equal(insights.todayVsYesterdayPct, null);
  assert.equal(insights.busiestHour, 14);
  assert.equal(insights.todayActiveHours, 1);
});
