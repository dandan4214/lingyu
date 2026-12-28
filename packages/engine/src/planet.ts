import { ALL_PLANET_MEDIA, getArchetypeForTheme, PLANET_ARCHETYPES } from './archetypes.ts';
import { createRng, fbm3, hashString, pickWeighted } from './prng.ts';
import { TILES_PER_PLANET } from './tiers.ts';
import {
  ENGINE_VERSION,
  type MediumType,
  type PlanetArchetype,
  type PlanetConfig,
  type PlanetMoon,
  type PlanetOrbitKind,
  type PlanetRingType,
  type PlanetShape,
  type PlanetTheme,
  type PlanetTileMeta,
  type Vec3,
} from './types.ts';

const SYLLABLES = [
  '灵', '屿', '星', '汐', '枫', '岚', '栖', '璃', '苍', '曜',
  '霜', '萤', '青', '澄', '眠', '微', '溯', '衡', '汀', '原',
];

export const PLANET_THEME_LABELS: Record<PlanetTheme, string> = {
  terran: '绿野生态',
  archipelago: '蔚蓝群岛',
  desert_oasis: '沙海绿洲',
  frost_tundra: '冰雪冻原',
  volcanic: '火山熔岩',
  ice_fire: '冰火双面',
  toxic_mire: '荧光菌泽',
  astral_sea: '星尘夜海',
};

export const PLANET_SHAPE_LABELS: Record<PlanetShape, string> = {
  sphere: '圆球星',
  oblate: '扁圆星',
  rocky: '浮岩星',
  rounded_cube: '方块星',
  crystal_poly: '晶石星',
  terrace_belt: '环台星',
};

export const PLANET_RING_LABELS: Record<PlanetRingType, string> = {
  none: '无星环',
  single: '单层星环',
  double: '双层星环',
  asteroid_belt: '碎石星带',
  cloud_ribbon: '云朵星带',
};

export const PLANET_ORBIT_LABELS: Record<PlanetOrbitKind, string> = {
  crater_moon: '小月亮',
  ice_shard: '冰晶月',
  floating_isle: '浮空小岛',
  airship: '小飞艇',
  balloon: '热气球',
  observatory: '观星台',
  comet: '小彗星',
  beacon_buoy: '星海浮标',
};

export interface AdoptionCandidate {
  index: 0 | 1 | 2;
  seed: string;
  archetypeId: string;
  planet: PlanetConfig;
  /** 是否包含用户尚未体验过的新地貌（仅当传入非空 seenMedia 时生效） */
  hasUnseenBiome: boolean;
  /** 该候选星中包含的未体验地貌列表 */
  unseenMedia: MediumType[];
}

// 全尺寸星球有 30 块地皮，两套各 17 座奇观的生态池足以覆盖较均衡的陆地 × 液态星光。
const LAND_STARLIGHT_BALANCED_LIMIT = 17;
const BALANCED_MIX_SEARCH_ATTEMPTS = 56;

function isBalancedLandStarlight(planet: PlanetConfig): boolean {
  const { id } = planet.archetype;
  if (id !== 'land_x_starlight' && id !== 'starlight_x_land') return false;
  const landTiles = planet.tiles.filter((tile) => tile.medium === 'land').length;
  return landTiles <= LAND_STARLIGHT_BALANCED_LIMIT &&
    planet.tiles.length - landTiles <= LAND_STARLIGHT_BALANCED_LIMIT;
}

/**
 * 确定性派生 3 颗新星领养候选星（御三家三选一）：
 * - 严格保证 3 颗星的星体形态 (shape) 与主地貌 (primaryMedium) 互不相同
 * - 当传入 seenMedia 时，优先从用户尚未体验过（或历史出现频次最少）的地貌中抽选主/次地貌
 * - 同一轮种子可在客户端与服务端重放，重新寻星时传入新的 roundId
 */
export function generateAdoptionCandidates(
  baseSeed: string,
  planetNumber: number,
  seenMedia?: ReadonlyArray<MediumType>,
  roundId?: string,
): [AdoptionCandidate, AdoptionCandidate, AdoptionCandidate] {
  const cleanBase = (baseSeed.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'LY-2026').slice(0, 32);
  const safeNum = Math.max(1, Math.round(planetNumber || 1));
  const roundBase = roundId ? `LY-${hashString(cleanBase).toString(36)}-R${roundId}` : cleanBase;

  // 统计历史已体验地貌频次
  const seenCounts = new Map<MediumType, number>();
  for (const m of ALL_PLANET_MEDIA) seenCounts.set(m, 0);
  const hasHistory = Boolean(seenMedia && seenMedia.length > 0);
  if (seenMedia) {
    for (const m of seenMedia) {
      if (seenCounts.has(m)) {
        seenCounts.set(m, (seenCounts.get(m) ?? 0) + 1);
      }
    }
  }

  // 按历史出现次数升序排列地貌（未体验=0 排最前；频次相同时按种子确定性打散）
  const rankedMedia = [...ALL_PLANET_MEDIA].sort((a, b) => {
    const ca = seenCounts.get(a) ?? 0;
    const cb = seenCounts.get(b) ?? 0;
    if (ca !== cb) return ca - cb;
    const ha = hashString(`ADOPT_MEDIA:${roundBase}:${safeNum}:${a}`);
    const hb = hashString(`ADOPT_MEDIA:${roundBase}:${safeNum}:${b}`);
    return ha - hb;
  });

  const preferredPrimarySet = new Set<MediumType>(rankedMedia.slice(0, 3));
  const unseenSet = new Set<MediumType>(
    hasHistory ? ALL_PLANET_MEDIA.filter((m) => (seenCounts.get(m) ?? 0) === 0) : [],
  );

  // 优先选出满足「3 颗形态各异 + 3 颗主地貌各异 + 优先未体验/低频地貌」的确定性候选集
  const lookForBalancedMix = Boolean(
    roundId &&
    (!hasHistory || preferredPrimarySet.has('land') || preferredPrimarySet.has('starlight')) &&
    hashString(`ADOPT_BALANCED_MIX:${roundBase}:${safeNum}`) % 100 < 30,
  );
  const usedShapes = new Set<PlanetShape>();
  const usedPrimary = new Set<MediumType>();
  const picked: AdoptionCandidate[] = [];

  for (let slot = 0 as 0 | 1 | 2; slot < 3; slot = (slot + 1) as 0 | 1 | 2) {
    let best: { seed: string; planet: PlanetConfig; score: number } | null = null;
    const targetPreferred = rankedMedia[slot];
    let finishedRegularSearch = false;

    for (let attempt = 0; attempt < 96; attempt++) {
      const tryingBalancedMix = slot === 0 && lookForBalancedMix && attempt < BALANCED_MIX_SEARCH_ATTEMPTS;
      if (finishedRegularSearch && !tryingBalancedMix) break;
      const candidateSeed = `${roundBase}-P${safeNum}C${slot + 1}${attempt === 0 ? '' : `X${attempt}`}`;
      const candidatePlanet = generatePlanet(candidateSeed);
      const { shape, archetype, ring } = candidatePlanet;

      if (usedShapes.has(shape) || usedPrimary.has(archetype.primaryMedium)) {
        continue;
      }

      // 给少量新批次一次额外机会。找不到均衡组合时保留原来的候选。
      if (tryingBalancedMix && isBalancedLandStarlight(candidatePlanet) &&
          (!hasHistory || preferredPrimarySet.has(archetype.primaryMedium))) {
        best = { seed: candidateSeed, planet: candidatePlanet, score: 0 };
        break;
      }
      if (finishedRegularSearch) continue;

      // 评分：优先命中排位最前的未体验/低频主地貌，其次命中未体验次地貌与有星环的视觉多样性
      let score = 0;
      if (hasHistory) {
        if (unseenSet.has(archetype.primaryMedium)) score += 100;
        if (unseenSet.has(archetype.secondaryMedium)) score += 35;
        if (archetype.primaryMedium === targetPreferred) score += 50;
        else if (preferredPrimarySet.has(archetype.primaryMedium)) score += 25;
        score -= (seenCounts.get(archetype.primaryMedium) ?? 0) * 8;
      } else {
        if (archetype.primaryMedium === targetPreferred) score += 20;
      }
      // 鼓励第 1 颗带星环或异形轮廓，增强初见惊艳感
      if (slot === 0 && ring !== 'none') score += 12;
      if (slot === 1 && shape !== 'sphere') score += 10;

      if (!best || score > best.score) {
        best = { seed: candidateSeed, planet: candidatePlanet, score };
        // 已拿到高分最优匹配时提前终止，保证极速响应
        if (hasHistory ? score >= 150 : score >= 20) {
          finishedRegularSearch = true;
          if (!tryingBalancedMix) break;
        }
      }
    }

    // 极端兜底：确保永远不会为空，且尽量满足形态与主地貌不重复
    if (!best) {
      for (let fallback = 96; fallback < 240; fallback++) {
        const candidateSeed = `${roundBase}-P${safeNum}C${slot + 1}X${fallback}`;
        const candidatePlanet = generatePlanet(candidateSeed);
        if (!usedShapes.has(candidatePlanet.shape) && !usedPrimary.has(candidatePlanet.archetype.primaryMedium)) {
          best = { seed: candidateSeed, planet: candidatePlanet, score: 0 };
          break;
        }
      }
    }

    const chosen = best ?? {
      seed: `${roundBase}-P${safeNum}C${slot + 1}`,
      planet: generatePlanet(`${roundBase}-P${safeNum}C${slot + 1}`),
      score: 0,
    };

    usedShapes.add(chosen.planet.shape);
    usedPrimary.add(chosen.planet.archetype.primaryMedium);

    const candidateUnseen: MediumType[] = [];
    if (hasHistory) {
      if (unseenSet.has(chosen.planet.archetype.primaryMedium)) {
        candidateUnseen.push(chosen.planet.archetype.primaryMedium);
      }
      if (
        chosen.planet.archetype.secondaryMedium !== chosen.planet.archetype.primaryMedium &&
        unseenSet.has(chosen.planet.archetype.secondaryMedium)
      ) {
        candidateUnseen.push(chosen.planet.archetype.secondaryMedium);
      }
    }

    picked.push({
      index: slot,
      seed: chosen.seed,
      archetypeId: chosen.planet.archetype.id,
      planet: chosen.planet,
      hasUnseenBiome: candidateUnseen.length > 0,
      unseenMedia: candidateUnseen,
    });
  }

  return picked as [AdoptionCandidate, AdoptionCandidate, AdoptionCandidate];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function generateSphereTileCenters(count: number, rng: () => number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pts: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i + (rng() - 0.5) * 0.22;
    pts.push(
      normalize({
        x: Math.cos(th) * r + (rng() - 0.5) * 0.1,
        y: y + (rng() - 0.5) * 0.1,
        z: Math.sin(th) * r + (rng() - 0.5) * 0.1,
      }),
    );
  }
  for (let iter = 0; iter < 2; iter++) {
    const forces = pts.map(() => ({ x: 0, y: 0, z: 0 }));
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = pts[i]!, b = pts[j]!;
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        const push = 0.035 / (dx * dx + dy * dy + dz * dz + 0.01);
        forces[i]!.x += dx * push; forces[i]!.y += dy * push; forces[i]!.z += dz * push;
        forces[j]!.x -= dx * push; forces[j]!.y -= dy * push; forces[j]!.z -= dz * push;
      }
    }
    for (let i = 0; i < count; i++) {
      pts[i] = normalize({
        x: pts[i]!.x + forces[i]!.x,
        y: pts[i]!.y + forces[i]!.y,
        z: pts[i]!.z + forces[i]!.z,
      });
    }
  }
  return pts;
}

export interface GeneratePlanetOptions {
  themeOverride?: PlanetTheme;
  archetypeId?: string;
}

export function generatePlanet(seed: string, options: GeneratePlanetOptions = {}): PlanetConfig {
  const rng = createRng(hashString(`PLANET:${ENGINE_VERSION}:${seed}`));

  const shape = pickWeighted<PlanetShape>(rng, [
    { value: 'sphere', weight: 40 },
    { value: 'oblate', weight: 18 },
    { value: 'rocky', weight: 14 },
    { value: 'rounded_cube', weight: 12 },
    { value: 'crystal_poly', weight: 8 },
    { value: 'terrace_belt', weight: 8 },
  ]);

  // 先消费一次经典母题随机位，保持下游 rng 序列与既有种子完全稳定
  const legacyTheme = pickWeighted<PlanetTheme>(rng, [
    { value: 'terran', weight: 28 },
    { value: 'archipelago', weight: 16 },
    { value: 'desert_oasis', weight: 12 },
    { value: 'frost_tundra', weight: 12 },
    { value: 'volcanic', weight: 10 },
    { value: 'ice_fire', weight: 8 },
    { value: 'toxic_mire', weight: 7 },
    { value: 'astral_sea', weight: 7 },
  ]);

  const explicitArchetype = options.archetypeId
    ? PLANET_ARCHETYPES.find((a) => a.id === options.archetypeId) ?? null
    : null;

  const archetype: PlanetArchetype = explicitArchetype
    ? explicitArchetype
    : options.themeOverride
      ? getArchetypeForTheme(options.themeOverride)
      : PLANET_ARCHETYPES[hashString(`ARCHETYPE:${ENGINE_VERSION}:${seed}`) % PLANET_ARCHETYPES.length]!;

  const theme: PlanetTheme = options.themeOverride ?? archetype.theme ?? legacyTheme;
  const useDualArchetypeTiles = !options.themeOverride;

  const terrainStyle = pickWeighted<PlanetConfig['terrainStyle']>(rng, [
    { value: 'continent', weight: 40 },
    { value: 'archipelago', weight: 30 },
    { value: 'shattered', weight: 15 },
    { value: 'ring_belt', weight: 10 },
    { value: 'supercontinent', weight: 5 },
  ]);

  const polarCap = pickWeighted<PlanetConfig['polarCap']>(rng, [
    { value: 'none', weight: 35 },
    { value: 'small', weight: 45 },
    { value: 'large', weight: 20 },
  ]);

  const atmosphere = pickWeighted<PlanetConfig['atmosphere']>(rng, [
    { value: 'none', weight: 15 },
    { value: 'thin', weight: 45 },
    { value: 'thick', weight: 25 },
    { value: 'nebula', weight: 15 },
  ]);

  const ring = pickWeighted<PlanetRingType>(rng, [
    { value: 'none', weight: 32 },
    { value: 'single', weight: 22 },
    { value: 'double', weight: 12 },
    { value: 'asteroid_belt', weight: 16 },
    { value: 'cloud_ribbon', weight: 18 },
  ]);

  const starLight = pickWeighted<PlanetConfig['starLight']>(rng, [
    { value: 'yellow', weight: 50 },
    { value: 'red', weight: 20 },
    { value: 'blue', weight: 15 },
    { value: 'white', weight: 10 },
    { value: 'binary', weight: 5 },
  ]);

  const landRatio = 0.25 + ((rng() + rng()) / 2) * 0.55;
  const axialTiltDeg = Math.round(rng() * 35);
  const rotationSpeed = Number((0.5 + rng() * 1.5).toFixed(2));
  const noiseSeed = Math.floor(rng() * 10000);

  const s1 = SYLLABLES[Math.floor(rng() * SYLLABLES.length)]!;
  const s2 = SYLLABLES[Math.floor(rng() * SYLLABLES.length)]!;
  const suffix = hashString(seed).toString(36).slice(-2).toUpperCase();
  const name = `${s1}${s2}星 · ${suffix}`;

  const centers = generateSphereTileCenters(TILES_PER_PLANET, rng);
  const order = Array.from({ length: TILES_PER_PLANET }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const wonderTileIdx = rng() < 0.08 ? Math.floor(rng() * TILES_PER_PLANET) : -1;

  const freq = terrainStyle === 'archipelago' ? 2.1 : terrainStyle === 'shattered' ? 2.8 : 1.45;
  const polarLat = polarCap === 'large' ? 0.72 : polarCap === 'small' ? 0.84 : 1.1;

  // 复合星球生态映射：默认按 8×8=64 种主次地貌组合铺开 30 块球面地皮，显式 themeOverride 时保持经典映射
  const tiles: PlanetTileMeta[] = centers.map((center, index) => {
    const elev = fbm3(center.x * freq, center.y * freq, center.z * freq, noiseSeed);
    let medium: MediumType;

    if (useDualArchetypeTiles) {
      if (archetype.isPure) {
        medium = archetype.primaryMedium;
      } else if (
        (archetype.primaryMedium === 'ice' && archetype.secondaryMedium === 'lava') ||
        (archetype.primaryMedium === 'lava' && archetype.secondaryMedium === 'ice')
      ) {
        // 冰火双面组合按南北半球自然分界
        const northIsPrimary = archetype.primaryMedium === 'ice';
        const split = center.y + (elev - 0.5) * 0.35;
        medium = (northIsPrimary ? split < 0 : split > 0) ? archetype.primaryMedium : archetype.secondaryMedium;
      } else {
        // 主地貌占约 64%，次地貌按 3D 地形海拔自然穿插约 36%
        const threshold = 0.38 + (landRatio - 0.52) * 0.16;
        medium = elev >= threshold ? archetype.primaryMedium : archetype.secondaryMedium;
      }
    } else {
      switch (theme) {
        case 'terran':
          if (Math.abs(center.y) > polarLat) medium = 'ice';
          else if (elev > 1 - landRatio) medium = Math.abs(center.y) < 0.28 && elev > 0.68 ? 'sand' : 'land';
          else if (elev > 1 - landRatio - 0.14) medium = 'coast';
          else medium = 'water';
          break;
        case 'archipelago':
          if (Math.abs(center.y) > 0.86) medium = 'ice';
          else if (elev > 0.66) medium = 'land';
          else if (elev > 0.5) medium = 'coast';
          else medium = 'water';
          break;
        case 'desert_oasis':
          if (elev > 0.68) medium = 'land';
          else if (elev < 0.28) medium = 'coast';
          else medium = 'sand';
          break;
        case 'frost_tundra':
          if (elev > 0.66) medium = 'land';
          else if (elev < 0.3) medium = 'water';
          else medium = 'ice';
          break;
        case 'volcanic':
          if (elev < 0.28) medium = 'sand';
          else medium = 'lava';
          break;
        case 'ice_fire':
          if (center.y < -0.15) medium = elev > 0.65 ? 'land' : 'ice';
          else if (center.y > 0.15) medium = 'lava';
          else medium = elev > 0.5 ? 'sand' : 'water';
          break;
        case 'toxic_mire':
          if (elev > 0.64) medium = 'land';
          else if (elev < 0.28) medium = 'water';
          else medium = 'swamp';
          break;
        case 'astral_sea':
          if (elev > 0.68) medium = 'ice';
          else if (elev > 0.58) medium = 'land';
          else medium = 'starlight';
          break;
      }
    }

    return {
      index,
      seed: `${seed}/T${index + 1}`,
      center,
      medium,
      shadeShift: Number(((rng() - 0.5) * 0.11).toFixed(4)),
      revealOrder: order.indexOf(index),
      hasHiddenWonder: index === wonderTileIdx,
    };
  });

  const nMoons = pickWeighted<number>(rng, [
    { value: 1, weight: 32 },
    { value: 2, weight: 46 },
    { value: 3, weight: 22 },
  ]);
  const moonColors = ['#e4dfd4', '#b8d4ec', '#f0cca8', '#c8e8d4', '#d8c2f0'];
  const orbitPool: Array<{ value: PlanetOrbitKind; weight: number }> = [
    { value: 'floating_isle', weight: 20 },
    { value: 'crater_moon', weight: 18 },
    { value: 'airship', weight: 14 },
    { value: 'balloon', weight: 14 },
    { value: 'observatory', weight: 12 },
    { value: 'comet', weight: 10 },
    { value: 'ice_shard', weight: 7 },
    { value: 'beacon_buoy', weight: 5 },
  ];
  const moons: PlanetMoon[] = [];
  const usedKinds = new Set<PlanetOrbitKind>();
  for (let i = 0; i < nMoons; i++) {
    let kind = pickWeighted<PlanetOrbitKind>(rng, orbitPool);
    if (usedKinds.has(kind)) {
      const alt = orbitPool.find((o) => !usedKinds.has(o.value));
      if (alt) kind = alt.value;
    }
    usedKinds.add(kind);
    moons.push({
      distance: 84 + i * 15,
      speed: Number((0.36 + i * 0.19 + rng() * 0.14).toFixed(2)),
      phase: Number((rng() * Math.PI * 2).toFixed(3)),
      tilt: Number(((rng() - 0.5) * 0.68).toFixed(3)),
      radius: 4.0 + (i % 2) * 1.2,
      colorHex: moonColors[i % moonColors.length]!,
      isStation: kind === 'observatory',
      kind,
    });
  }

  return {
    engineVersion: ENGINE_VERSION,
    seed,
    name,
    shape,
    theme,
    archetype,
    landRatio: Number(landRatio.toFixed(3)),
    terrainStyle,
    polarCap,
    atmosphere,
    ring,
    starLight,
    axialTiltDeg,
    rotationSpeed,
    noiseSeed,
    moons,
    tiles,
  };
}

export function findNearestTile(
  tiles: ReadonlyArray<PlanetTileMeta>,
  dir: Vec3,
): { index: number; edgeGap: number } {
  let bestIdx = 0;
  let bestD2 = Number.POSITIVE_INFINITY;
  let secondD2 = Number.POSITIVE_INFINITY;
  for (let i = 0; i < tiles.length; i++) {
    const c = tiles[i]!.center;
    const dx = dir.x - c.x, dy = dir.y - c.y, dz = dir.z - c.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) { secondD2 = bestD2; bestD2 = d2; bestIdx = i; }
    else if (d2 < secondD2) secondD2 = d2;
  }
  return { index: bestIdx, edgeGap: Math.sqrt(secondD2) - Math.sqrt(bestD2) };
}

export type NeighborDirection = 'nw' | 'ne' | 'sw' | 'se';

export interface DirectionalNeighbor {
  direction: NeighborDirection;
  index: number;
  du: number;
  dv: number;
  zIndex: number;
}

const DIRECTION_SLOTS: ReadonlyArray<{
  direction: NeighborDirection;
  tx: number;
  ty: number;
  du: number;
  dv: number;
  zIndex: number;
}> = [
  { direction: 'nw', tx: -Math.SQRT1_2, ty: Math.SQRT1_2, du: -1, dv: 0, zIndex: 2 },
  { direction: 'ne', tx: Math.SQRT1_2, ty: Math.SQRT1_2, du: 0, dv: -1, zIndex: 2 },
  { direction: 'sw', tx: -Math.SQRT1_2, ty: -Math.SQRT1_2, du: 0, dv: 1, zIndex: 14 },
  { direction: 'se', tx: Math.SQRT1_2, ty: -Math.SQRT1_2, du: 1, dv: 0, zIndex: 14 },
];

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function buildTangentBasis(center: Vec3): { east: Vec3; north: Vec3 } {
  const refUp: Vec3 = Math.abs(center.y) > 0.96 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const east = normalize(cross(refUp, center));
  const north = normalize(cross(center, east));
  return { east, north };
}

function projectToTangentUnit(from: Vec3, to: Vec3, east: Vec3, north: Vec3): { ux: number; uy: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const px = dx * east.x + dy * east.y + dz * east.z;
  const py = dx * north.x + dy * north.y + dz * north.z;
  const len = Math.hypot(px, py) || 1;
  return { ux: px / len, uy: py / len };
}

function computeBaseDirectionalMap(
  tiles: ReadonlyArray<PlanetTileMeta>,
): Map<number, DirectionalNeighbor[]> {
  const byIndex = new Map<number, PlanetTileMeta>();
  const basisMap = new Map<number, { east: Vec3; north: Vec3 }>();
  const result = new Map<number, DirectionalNeighbor[]>();

  for (const t of tiles) {
    byIndex.set(t.index, t);
    basisMap.set(t.index, buildTangentBasis(t.center));
  }

  for (const cur of tiles) {
    const { x: cx, y: cy, z: cz } = cur.center;
    const { east, north } = basisMap.get(cur.index)!;

    const candidates = tiles
      .filter((t) => t.index !== cur.index)
      .map((t) => {
        const dot = t.center.x * cx + t.center.y * cy + t.center.z * cz;
        const { ux, uy } = projectToTangentUnit(cur.center, t.center, east, north);
        return { index: t.index, dot, ux, uy };
      })
      .sort((a, b) => b.dot - a.dot)
      .slice(0, Math.min(8, tiles.length - 1));

    const pairs: Array<{ slotIdx: number; candIdx: number; score: number }> = [];
    for (let s = 0; s < DIRECTION_SLOTS.length; s++) {
      const slot = DIRECTION_SLOTS[s]!;
      for (let c = 0; c < candidates.length; c++) {
        const cand = candidates[c]!;
        const align = cand.ux * slot.tx + cand.uy * slot.ty;
        const score = align + cand.dot * 0.55;
        pairs.push({ slotIdx: s, candIdx: c, score });
      }
    }
    pairs.sort((a, b) => b.score - a.score);

    const assignedSlot = new Array<DirectionalNeighbor | null>(DIRECTION_SLOTS.length).fill(null);
    const usedCand = new Set<number>();
    let filled = 0;
    const targetCount = Math.min(DIRECTION_SLOTS.length, candidates.length);

    for (const p of pairs) {
      if (filled >= targetCount) break;
      if (assignedSlot[p.slotIdx] !== null || usedCand.has(p.candIdx)) continue;
      const slot = DIRECTION_SLOTS[p.slotIdx]!;
      const cand = candidates[p.candIdx]!;
      assignedSlot[p.slotIdx] = {
        direction: slot.direction,
        index: cand.index,
        du: slot.du,
        dv: slot.dv,
        zIndex: slot.zIndex,
      };
      usedCand.add(p.candIdx);
      filled++;
    }

    result.set(
      cur.index,
      assignedSlot.filter((item): item is DirectionalNeighbor => item !== null),
    );
  }

  // 强连通保障：从首块地皮做正向与反向 BFS，若存在孤立源/汇点（入度或出度断链），
  // 按球面最近距离将最贴合方向的象限槽指向该块，确保 30 块地皮 100% 强连通无死环。
  const allIndices = tiles.map((t) => t.index);
  const root = allIndices[0];
  if (root === undefined || allIndices.length <= 2) return result;

  const replaceBestDirectionalSlot = (fromIdx: number, targetIdx: number) => {
    const list = result.get(fromIdx);
    const fromTile = byIndex.get(fromIdx);
    const targetTile = byIndex.get(targetIdx);
    if (!list || !fromTile || !targetTile || list.some((n) => n.index === targetIdx)) return;

    const { east, north } = basisMap.get(fromIdx)!;
    const { ux, uy } = projectToTangentUnit(fromTile.center, targetTile.center, east, north);
    let bestPos = 0;
    let bestAlign = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const slot = DIRECTION_SLOTS.find((s) => s.direction === list[i]!.direction);
      if (!slot) continue;
      const align = ux * slot.tx + uy * slot.ty;
      if (align > bestAlign) {
        bestAlign = align;
        bestPos = i;
      }
    }
    const prev = list[bestPos]!;
    list[bestPos] = { ...prev, index: targetIdx };
  };

  for (let pass = 0; pass < allIndices.length * 2; pass++) {
    // 1. 正向 BFS：保证 root 可达全部地皮
    const fwdVisited = new Set<number>([root]);
    const fwdQueue = [root];
    while (fwdQueue.length > 0) {
      const u = fwdQueue.shift()!;
      for (const nb of result.get(u) ?? []) {
        if (!fwdVisited.has(nb.index)) {
          fwdVisited.add(nb.index);
          fwdQueue.push(nb.index);
        }
      }
    }
    if (fwdVisited.size < allIndices.length) {
      let bestFrom = -1;
      let bestTo = -1;
      let bestDot = -Infinity;
      for (const u of fwdVisited) {
        const cu = byIndex.get(u)!.center;
        for (const v of allIndices) {
          if (fwdVisited.has(v)) continue;
          const cv = byIndex.get(v)!.center;
          const d = cu.x * cv.x + cu.y * cv.y + cu.z * cv.z;
          if (d > bestDot) {
            bestDot = d;
            bestFrom = u;
            bestTo = v;
          }
        }
      }
      if (bestFrom >= 0 && bestTo >= 0) {
        replaceBestDirectionalSlot(bestFrom, bestTo);
        continue;
      }
    }

    // 2. 反向 BFS：保证全部地皮皆可回到 root（合并即全局强连通）
    const revAdj = new Map<number, number[]>();
    for (const u of allIndices) revAdj.set(u, []);
    for (const u of allIndices) {
      for (const nb of result.get(u) ?? []) {
        revAdj.get(nb.index)?.push(u);
      }
    }
    const revVisited = new Set<number>([root]);
    const revQueue = [root];
    while (revQueue.length > 0) {
      const u = revQueue.shift()!;
      for (const prev of revAdj.get(u) ?? []) {
        if (!revVisited.has(prev)) {
          revVisited.add(prev);
          revQueue.push(prev);
        }
      }
    }
    if (revVisited.size < allIndices.length) {
      let bestFrom = -1;
      let bestTo = -1;
      let bestDot = -Infinity;
      for (const u of allIndices) {
        if (revVisited.has(u)) continue;
        const cu = byIndex.get(u)!.center;
        for (const v of revVisited) {
          const cv = byIndex.get(v)!.center;
          const d = cu.x * cv.x + cu.y * cv.y + cu.z * cv.z;
          if (d > bestDot) {
            bestDot = d;
            bestFrom = u;
            bestTo = v;
          }
        }
      }
      if (bestFrom >= 0 && bestTo >= 0) {
        replaceBestDirectionalSlot(bestFrom, bestTo);
        continue;
      }
    }

    break;
  }

  return result;
}

/**
 * 基于当前地皮球面中心局部切平面 (East, North)，从球面最近的 8 个真实邻地中
 * 为左上（西北）、右上（东北）、左下（西南）、右下（东南）4 个视觉封角匹配互不重复的最佳邻接块，
 * 保证方位直观且 30 块地皮 4-邻接图全连通无局部死环。
 */
export function resolveDirectionalNeighbors(
  tiles: ReadonlyArray<PlanetTileMeta>,
  currentIndex: number,
): DirectionalNeighbor[] {
  if (tiles.length <= 1 || !tiles.some((t) => t.index === currentIndex)) return [];
  return computeBaseDirectionalMap(tiles).get(currentIndex) ?? [];
}
