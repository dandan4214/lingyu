import { getArchetypeForTheme, PLANET_ARCHETYPES } from './archetypes.ts';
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
  terran: '类地生态星',
  archipelago: '深海群岛星',
  desert_oasis: '沙海绿洲星',
  frost_tundra: '冰雪冻原星',
  volcanic: '熔岩炼狱星',
  ice_fire: '冰火双面星',
  toxic_mire: '迷雾菌泽星',
  astral_sea: '星尘秘境星',
};

export const PLANET_SHAPE_LABELS: Record<PlanetShape, string> = {
  sphere: '经典球星',
  oblate: '赤道扁星',
  rocky: '浮空岩星',
  rounded_cube: '圆角魔方星',
  crystal_poly: '多面晶核星',
  terrace_belt: '赤道浮台星',
};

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
