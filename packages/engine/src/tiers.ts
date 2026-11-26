import { clamp } from './prng.ts';
import type { AmbienceType, CivilizationEra, HourlyTokenBucket, TierSpec } from './types.ts';

/** 有效使用日最低门槛（排除误触） */
export const MIN_ACTIVE_TOKENS = 1_000;
/** 顶满线（6M 不含 cache read，达到 L7 奇境） */
export const MAX_CAP_TOKENS = 6_000_000;
/** 防刷：单小时硬截断（超过即按 20M 计） */
export const HOURLY_HARD_CAP = 20_000_000;
/** 每颗星球固定地皮数（30 个有效使用日） */
export const TILES_PER_PLANET = 30;

export const TIER_SPECS: ReadonlyArray<TierSpec> = [
  { code: 'L0', backendName: '未破土', minTokens: 0, maxTokens: 999 },
  { code: 'L1', backendName: '萌芽', minTokens: 1_000, maxTokens: 9_999 },
  { code: 'L2', backendName: '新绿', minTokens: 10_000, maxTokens: 49_999 },
  { code: 'L3', backendName: '成丛', minTokens: 50_000, maxTokens: 199_999 },
  { code: 'L4', backendName: '繁茂', minTokens: 200_000, maxTokens: 699_999 },
  { code: 'L5', backendName: '盛景', minTokens: 700_000, maxTokens: 1_999_999 },
  { code: 'L6', backendName: '华章', minTokens: 2_000_000, maxTokens: 5_999_999 },
  { code: 'L7', backendName: '奇境', minTokens: 6_000_000, maxTokens: null },
];

/**
 * 计算当日有效 Token 对应的连续丰富度 R ∈ [0, 1]
 * 对数压缩：1k → 0.0，1.03M → ~0.798，6M+ → 1.0
 */
export function computeRichness(tokens: number): number {
  if (!Number.isFinite(tokens) || tokens < MIN_ACTIVE_TOKENS) return 0;
  return clamp(
    Math.log10(tokens / MIN_ACTIVE_TOKENS) / Math.log10(MAX_CAP_TOKENS / MIN_ACTIVE_TOKENS),
    0,
    1,
  );
}

/**
 * 获取后台档位（前端不直接展示档位名）
 */
export function getTierForTokens(tokens: number): TierSpec {
  const safe = Number.isFinite(tokens) && tokens > 0 ? tokens : 0;
  let matched = TIER_SPECS[0]!;
  for (const spec of TIER_SPECS) {
    if (safe >= spec.minTokens) matched = spec;
  }
  return matched;
}

/**
 * 汇总小时桶（应用单小时硬截断防刷）
 */
export function aggregateHourlyBuckets(buckets: ReadonlyArray<HourlyTokenBucket>): number {
  let total = 0;
  for (const b of buckets) {
    if (!Number.isFinite(b.tokens) || b.tokens <= 0) continue;
    total += Math.min(b.tokens, HOURLY_HARD_CAP);
  }
  return Math.round(total);
}

/**
 * 根据当日小时消耗分布计算活跃时段重心 → 地皮氛围
 * 05:00-10:59 清晨 | 11:00-16:59 正午 | 17:00-20:59 黄昏 | 21:00-04:59 深夜
 */
export function inferAmbienceFromHours(buckets: ReadonlyArray<HourlyTokenBucket>): AmbienceType {
  const sums: Record<AmbienceType, number> = { morning: 0, noon: 0, dusk: 0, night: 0 };
  for (const b of buckets) {
    if (!Number.isFinite(b.tokens) || b.tokens <= 0) continue;
    const h = ((Math.floor(b.hour) % 24) + 24) % 24;
    const capped = Math.min(b.tokens, HOURLY_HARD_CAP);
    if (h >= 5 && h <= 10) sums.morning += capped;
    else if (h >= 11 && h <= 16) sums.noon += capped;
    else if (h >= 17 && h <= 20) sums.dusk += capped;
    else sums.night += capped;
  }
  let best: AmbienceType = 'noon';
  let bestVal = -1;
  for (const key of ['morning', 'noon', 'dusk', 'night'] as const) {
    if (sums[key] > bestVal) {
      bestVal = sums[key];
      best = key;
    }
  }
  return bestVal > 0 ? best : 'noon';
}

/**
 * 根据星球第几天（1..30）决定文明时代
 */
export function getEraForDay(dayNumber: number): CivilizationEra {
  if (dayNumber <= 8) return 'wilderness';
  if (dayNumber <= 16) return 'settlement';
  if (dayNumber <= 24) return 'town';
  return 'starlight_era';
}

/**
 * 计算隐藏惊喜的后台概率（1% + 12% * R²，仅后台判定）
 */
export function computeSurpriseProbability(richness: number): number {
  const r = clamp(richness, 0, 1);
  return 0.01 + 0.12 * r * r;
}
