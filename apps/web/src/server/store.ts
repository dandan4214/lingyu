import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  aggregateHourlyBuckets,
  computeRichness,
  computeSurpriseProbability,
  generatePlanet,
  hashString,
  HOURLY_HARD_CAP,
  inferAmbienceFromHours,
  MIN_ACTIVE_TOKENS,
  TILES_PER_PLANET,
  type AmbienceType,
  type HourlyTokenBucket,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';

import {
  selectLandmarkForTile,
  type LandmarkRegistry,
} from '../renderer/landmarkLibrary.ts';

let cachedServerRegistry: LandmarkRegistry | null | undefined;

function loadServerLandmarkRegistry(): LandmarkRegistry | null {
  if (cachedServerRegistry !== undefined) return cachedServerRegistry;
  const candidates = [
    path.resolve(process.cwd(), 'public/assets/landmarks/registry.json'),
    path.resolve(process.cwd(), 'apps/web/public/assets/landmarks/registry.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        cachedServerRegistry = JSON.parse(fs.readFileSync(p, 'utf8')) as LandmarkRegistry;
        return cachedServerRegistry;
      } catch {
        // ignore malformed file
      }
    }
  }
  cachedServerRegistry = null;
  return null;
}

export interface DailyTileUsage {
  /** 逻辑日 YYYY-MM-DD（凌晨 04:00 切日） */
  logicalDate: string;
  /** 已分配到的地皮序号 0..29（未满 1k 有效门槛时为 null） */
  tileIndex: number | null;
  /** 首次点亮时永久锁定的奇观主景 ID，防止奇观池扩容或重排导致历史星球漂移 */
  landmarkId?: string | null;
  /** 0..23 小时桶 */
  hourly: Record<string, number>;
  /** 后台判定并锁定的隐藏彩蛋 */
  easterEggUnlocked: boolean;
  /** 是否已在次日 04:00 定格 */
  frozen: boolean;
  updatedAt: string;
}

export interface ArchivedPlanetRecord {
  id: string;
  planetNumber: number;
  planetSeed: string;
  planetName: string;
  theme: PlanetTheme;
  startedAt: string;
  sealedAt: string;
  litDays: number;
  totalTokens: number;
  peakDayTokens: number;
  dominantAmbience: AmbienceType;
  mediumCounts: Partial<Record<MediumType, number>>;
  tiles: HydratedTileRecord[];
}

export interface StoredPlanetProfile {
  deviceId: string;
  planetSeed: string;
  themeOverride: PlanetTheme | 'auto';
  createdAt: string;
  days: Record<string, DailyTileUsage>;
  archivedPlanets: ArchivedPlanetRecord[];
}

export interface HydratedTileRecord {
  tileIndex: number;
  logicalDate: string | null;
  lit: boolean;
  frozen: boolean;
  tokens: number;
  ambience: AmbienceType;
  easterEggUnlocked: boolean;
  /** 首次点亮时锁定的奇观主景 ID（历史旧数据可能为空，渲染端自动走 HRW 兜底） */
  landmarkId?: string | null;
  hourly: Record<string, number>;
}

export interface PlanetSnapshotResponse {
  deviceId: string;
  planetNumber: number;
  planetSeed: string;
  themeOverride: PlanetTheme | 'auto';
  currentLogicalDate: string;
  nextFreezeIso: string;
  litDays: number;
  todayTokens: number;
  todayTileIndex: number | null;
  totalTokens: number;
  tiles: HydratedTileRecord[];
  archivedPlanets: ArchivedPlanetRecord[];
}

export interface IncomingHourlyBucket {
  logicalDate: string;
  hour: number;
  tokens: number;
}

/**
 * 按凌晨 04:00 切日规则计算逻辑日 YYYY-MM-DD
 */
export function getLogicalDate(now = new Date()): string {
  const shifted = new Date(now.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * 计算距离下一次凌晨 04:00 定格的 ISO 时间戳
 */
export function getNextFreezeDate(now = new Date()): Date {
  const next = new Date(now);
  next.setHours(4, 0, 0, 0);
  if (now.getHours() >= 4) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

function resolveDataFilePath(customDir?: string): string {
  const dir = customDir ?? process.env.LINGYU_DATA_DIR ?? path.resolve(process.cwd(), '../../.lingyu-data');
  // 兼容 cwd 就在 monorepo 根目录或 apps/web 两种情况
  const resolved = dir.endsWith('.lingyu-data') && !fs.existsSync(path.dirname(dir))
    ? path.resolve(process.cwd(), '.lingyu-data')
    : dir;
  return path.join(resolved, 'state.json');
}

function createDefaultProfile(): StoredPlanetProfile {
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return {
    deviceId: `dev_${crypto.randomBytes(8).toString('hex')}`,
    planetSeed: `LY-2026-${randSuffix}`,
    themeOverride: 'auto',
    createdAt: new Date().toISOString(),
    days: {},
    archivedPlanets: [],
  };
}

export function loadProfile(customDir?: string): StoredPlanetProfile {
  const filePath = resolveDataFilePath(customDir);
  if (!fs.existsSync(filePath)) {
    const initial = createDefaultProfile();
    saveProfile(initial, customDir);
    return initial;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPlanetProfile>;
    if (!parsed || typeof parsed.planetSeed !== 'string' || typeof parsed.days !== 'object') {
      throw new Error('Invalid state file');
    }
    return {
      deviceId: parsed.deviceId || `dev_${crypto.randomBytes(8).toString('hex')}`,
      planetSeed: parsed.planetSeed,
      themeOverride: parsed.themeOverride ?? 'auto',
      createdAt: parsed.createdAt ?? new Date().toISOString(),
      days: parsed.days ?? {},
      archivedPlanets: Array.isArray(parsed.archivedPlanets) ? parsed.archivedPlanets : [],
    };
  } catch {
    const fallback = createDefaultProfile();
    saveProfile(fallback, customDir);
    return fallback;
  }
}

export function saveProfile(profile: StoredPlanetProfile, customDir?: string): void {
  const filePath = resolveDataFilePath(customDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(profile, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function hourlyRecordToBuckets(hourly: Record<string, number>): HourlyTokenBucket[] {
  const out: HourlyTokenBucket[] = [];
  for (const [hStr, tokens] of Object.entries(hourly)) {
    const hour = Number(hStr);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!Number.isFinite(tokens) || tokens <= 0) continue;
    out.push({ hour, tokens });
  }
  return out;
}

/**
 * 确定性分配并更新每日地皮状态：
 * - 严格按 revealOrder 依次点亮 30 块地皮
 * - 单小时超过 20M 自动硬截断防刷
 * - 早于 currentLogicalDate 的日期自动定格（frozen = true）
 */
export function ingestHourlyUsage(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  options: { mode?: 'set' | 'add'; now?: Date; customDir?: string } = {},
): { snapshot: PlanetSnapshotResponse; newlyLitCount: number; updatedDates: string[] } {
  const mode = options.mode ?? 'set';
  const now = options.now ?? new Date();
  const currentLogicalDate = getLogicalDate(now);
  const profile = loadProfile(options.customDir);
  const planet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  // 按 revealOrder 排序的地皮索引队列
  const revealQueue = [...planet.tiles]
    .sort((a, b) => a.revealOrder - b.revealOrder)
    .map((t) => t.index);

  const usedTileIndices = new Set<number>();
  const usedLandmarkIds = new Set<string>();
  for (const day of Object.values(profile.days)) {
    if (day.tileIndex !== null && day.tileIndex >= 0 && day.tileIndex < TILES_PER_PLANET) {
      usedTileIndices.add(day.tileIndex);
    }
    if (day.landmarkId) {
      usedLandmarkIds.add(day.landmarkId);
    }
  }
  const landmarkRegistry = loadServerLandmarkRegistry();

  const updatedDatesSet = new Set<string>();
  let newlyLitCount = 0;

  // 按时间先后归类，确保最早的有效使用日先分到 revealOrder=0 的第一块地皮
  const sorted = [...buckets]
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.logicalDate) && Number.isInteger(b.hour) && b.hour >= 0 && b.hour <= 23)
    .sort((a, b) => (a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate)));

  for (const b of sorted) {
    const safeTokens = Math.min(Math.max(0, Math.round(Number(b.tokens) || 0)), HOURLY_HARD_CAP);
    if (safeTokens <= 0 && mode === 'add') continue;

    let day = profile.days[b.logicalDate];
    if (!day) {
      day = {
        logicalDate: b.logicalDate,
        tileIndex: null,
        hourly: {},
        easterEggUnlocked: false,
        frozen: b.logicalDate < currentLogicalDate,
        updatedAt: now.toISOString(),
      };
      profile.days[b.logicalDate] = day;
    }

    const hourKey = String(b.hour);
    const prevVal = day.hourly[hourKey] ?? 0;
    const nextVal = mode === 'add' ? Math.min(HOURLY_HARD_CAP, prevVal + safeTokens) : safeTokens;
    if (nextVal > 0) day.hourly[hourKey] = nextVal;
    else delete day.hourly[hourKey];

    day.updatedAt = now.toISOString();
    updatedDatesSet.add(b.logicalDate);
  }

  // 统一按日期先后检查破土点亮、彩蛋判定与 04:00 定格
  for (const logicalDate of Object.keys(profile.days).sort()) {
    const day = profile.days[logicalDate]!;
    day.frozen = logicalDate < currentLogicalDate;
    const total = aggregateHourlyBuckets(hourlyRecordToBuckets(day.hourly));

    if (day.tileIndex === null && total >= MIN_ACTIVE_TOKENS) {
      const nextTile = revealQueue.find((idx) => !usedTileIndices.has(idx));
      if (nextTile !== undefined) {
        day.tileIndex = nextTile;
        usedTileIndices.add(nextTile);
        newlyLitCount += 1;
      }
    }

    // 首次点亮（或旧档案尚未写入 landmarkId）时永久锁定奇观主景 ID，同星球内尽量不重复
    if (day.tileIndex !== null && !day.landmarkId && total >= MIN_ACTIVE_TOKENS && landmarkRegistry) {
      const tileMeta = planet.tiles[day.tileIndex];
      if (tileMeta) {
        const picked = selectLandmarkForTile(landmarkRegistry, tileMeta.medium, tileMeta.seed, 'auto', {
          excludeIds: usedLandmarkIds,
        });
        if (picked) {
          day.landmarkId = picked.id;
          usedLandmarkIds.add(picked.id);
        }
      }
    }

    if (day.tileIndex !== null && !day.easterEggUnlocked && total >= MIN_ACTIVE_TOKENS) {
      const richness = computeRichness(total);
      const prob = computeSurpriseProbability(richness);
      const roll = (hashString(`EGG:${profile.deviceId}:${profile.planetSeed}:${logicalDate}`) % 10_000) / 10_000;
      if (roll < prob) {
        day.easterEggUnlocked = true;
      }
    }
  }

  saveProfile(profile, options.customDir);
  return {
    snapshot: buildPlanetSnapshot(profile, now),
    newlyLitCount,
    updatedDates: [...updatedDatesSet].sort(),
  };
}

export function updatePlanetSettings(
  patch: { planetSeed?: string; themeOverride?: PlanetTheme | 'auto'; resetDays?: boolean },
  options: { now?: Date; customDir?: string } = {},
): PlanetSnapshotResponse {
  const profile = loadProfile(options.customDir);
  if (patch.planetSeed && patch.planetSeed.trim().length > 0) {
    profile.planetSeed = patch.planetSeed.trim().slice(0, 48);
  }
  if (patch.themeOverride) {
    profile.themeOverride = patch.themeOverride;
  }
  if (patch.resetDays) {
    profile.days = {};
  }
  saveProfile(profile, options.customDir);
  return buildPlanetSnapshot(profile, options.now ?? new Date());
}

/**
 * 封存当前星球至个人星系，并生成下一颗全新星球开启新 30 天周期
 */
export function sealCurrentPlanetAndStartNext(
  options: { now?: Date; customDir?: string; nextSeed?: string; force?: boolean } = {},
): { archived: ArchivedPlanetRecord; snapshot: PlanetSnapshotResponse } {
  const now = options.now ?? new Date();
  const profile = loadProfile(options.customDir);
  const snap = buildPlanetSnapshot(profile, now);

  if (!options.force && snap.litDays < TILES_PER_PLANET) {
    throw new Error(`当前仅点亮 ${snap.litDays}/${TILES_PER_PLANET} 块地皮，需 30 天全亮后才可正式封存`);
  }

  const planet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  const mediumCounts: Partial<Record<MediumType, number>> = {};
  let peakDayTokens = 0;
  const allBuckets: HourlyTokenBucket[] = [];
  const dates: string[] = [];

  for (const t of snap.tiles) {
    if (t.lit) {
      const m = planet.tiles[t.tileIndex]?.medium ?? 'land';
      mediumCounts[m] = (mediumCounts[m] ?? 0) + 1;
      if (t.tokens > peakDayTokens) peakDayTokens = t.tokens;
      if (t.logicalDate) dates.push(t.logicalDate);
      allBuckets.push(...hourlyRecordToBuckets(t.hourly));
    }
  }
  dates.sort();

  const landmarkRegistry = loadServerLandmarkRegistry();
  const sealedUsedLandmarks = new Set<string>();
  for (const t of snap.tiles) {
    if (t.landmarkId) sealedUsedLandmarks.add(t.landmarkId);
  }
  const sealedTiles: HydratedTileRecord[] = snap.tiles.map((t) => {
    let landmarkId = t.landmarkId ?? null;
    if (t.lit && !landmarkId && landmarkRegistry) {
      const tileMeta = planet.tiles[t.tileIndex];
      if (tileMeta) {
        const picked = selectLandmarkForTile(landmarkRegistry, tileMeta.medium, tileMeta.seed, 'auto', {
          excludeIds: sealedUsedLandmarks,
        });
        if (picked) {
          landmarkId = picked.id;
          sealedUsedLandmarks.add(picked.id);
        }
      }
    }
    return { ...t, landmarkId, frozen: true };
  });

  const archived: ArchivedPlanetRecord = {
    id: `pl_${crypto.randomBytes(6).toString('hex')}`,
    planetNumber: profile.archivedPlanets.length + 1,
    planetSeed: profile.planetSeed,
    planetName: planet.name,
    theme: planet.theme,
    startedAt: dates[0] ?? getLogicalDate(new Date(profile.createdAt)),
    sealedAt: now.toISOString(),
    litDays: snap.litDays,
    totalTokens: snap.totalTokens,
    peakDayTokens,
    dominantAmbience: inferAmbienceFromHours(allBuckets),
    mediumCounts,
    tiles: sealedTiles,
  };

  profile.archivedPlanets = [archived, ...profile.archivedPlanets];
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  profile.planetSeed = options.nextSeed?.trim() || `LY-2026-${randSuffix}`;
  profile.themeOverride = 'auto';
  profile.createdAt = now.toISOString();
  profile.days = {};

  saveProfile(profile, options.customDir);
  return {
    archived,
    snapshot: buildPlanetSnapshot(profile, now),
  };
}

export function buildPlanetSnapshot(profile: StoredPlanetProfile, now = new Date()): PlanetSnapshotResponse {
  const currentLogicalDate = getLogicalDate(now);
  const byTileIndex = new Map<number, DailyTileUsage>();
  let totalTokens = 0;

  for (const day of Object.values(profile.days)) {
    const dayTokens = aggregateHourlyBuckets(hourlyRecordToBuckets(day.hourly));
    totalTokens += dayTokens;
    if (day.tileIndex !== null && day.tileIndex >= 0 && day.tileIndex < TILES_PER_PLANET) {
      byTileIndex.set(day.tileIndex, day);
    }
  }

  const tiles: HydratedTileRecord[] = Array.from({ length: TILES_PER_PLANET }, (_, tileIndex) => {
    const day = byTileIndex.get(tileIndex);
    if (!day) {
      return {
        tileIndex,
        logicalDate: null,
        lit: false,
        frozen: false,
        tokens: 0,
        ambience: 'noon',
        easterEggUnlocked: false,
        landmarkId: null,
        hourly: {},
      };
    }
    const buckets = hourlyRecordToBuckets(day.hourly);
    const tokens = aggregateHourlyBuckets(buckets);
    return {
      tileIndex,
      logicalDate: day.logicalDate,
      lit: tokens >= MIN_ACTIVE_TOKENS,
      frozen: day.logicalDate < currentLogicalDate,
      tokens,
      ambience: inferAmbienceFromHours(buckets),
      easterEggUnlocked: day.easterEggUnlocked,
      landmarkId: day.landmarkId ?? null,
      hourly: day.hourly,
    };
  });

  const todayDay = profile.days[currentLogicalDate];
  const todayTokens = todayDay ? aggregateHourlyBuckets(hourlyRecordToBuckets(todayDay.hourly)) : 0;

  return {
    deviceId: profile.deviceId,
    planetNumber: profile.archivedPlanets.length + 1,
    planetSeed: profile.planetSeed,
    themeOverride: profile.themeOverride,
    currentLogicalDate,
    nextFreezeIso: getNextFreezeDate(now).toISOString(),
    litDays: tiles.filter((t) => t.lit).length,
    todayTokens,
    todayTileIndex: todayDay?.tileIndex ?? null,
    totalTokens,
    tiles,
    archivedPlanets: profile.archivedPlanets,
  };
}
