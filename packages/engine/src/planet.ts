import { createRng, fbm3, hashString, pickWeighted } from './prng.ts';
import { TILES_PER_PLANET } from './tiers.ts';
import {
  ENGINE_VERSION,
  type LiquidType,
  type MediumType,
  type MvpCivStyle,
  type PlanetConfig,
  type PlanetMoon,
  type PlanetShape,
  type PlanetTileMeta,
  type Vec3,
} from './types.ts';

const SYLLABLES = [
  '灵', '屿', '星', '汐', '枫', '岚', '栖', '璃', '苍', '曜',
  '霜', '萤', '青', '澄', '眠', '微', '溯', '衡', '汀', '原',
];

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/**
 * 生成 30 个均匀分布且略带自然有机扰动的球面点（Fibonacci 螺旋 + 2 轮排斥松弛）
 */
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

  // 2 轮轻量球面排斥松弛，避免两块地皮过近挤在一起
  for (let iter = 0; iter < 2; iter++) {
    const forces = pts.map(() => ({ x: 0, y: 0, z: 0 }));
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = pts[i]!;
        const b = pts[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const push = 0.035 / d2;
        forces[i]!.x += dx * push;
        forces[i]!.y += dy * push;
        forces[i]!.z += dz * push;
        forces[j]!.x -= dx * push;
        forces[j]!.y -= dy * push;
        forces[j]!.z -= dz * push;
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
  /** 可选覆盖液体介质，用于预览或测试 */
  liquidOverride?: LiquidType;
}

/**
 * 根据确定性种子（如 `anonId:planetSeq:salt`）生成完整星球与 30 块 Voronoi 地皮
 */
export function generatePlanet(seed: string, options: GeneratePlanetOptions = {}): PlanetConfig {
  const rng = createRng(hashString(`PLANET:${ENGINE_VERSION}:${seed}`));

  const shape = pickWeighted<PlanetShape>(rng, [
    { value: 'sphere', weight: 55 },
    { value: 'oblate', weight: 16 },
    { value: 'rocky', weight: 12 },
    { value: 'rounded_cube', weight: 8 },
    { value: 'bilobed', weight: 5 },
    { value: 'cube', weight: 4 },
  ]);

  const liquid: LiquidType =
    options.liquidOverride ??
    pickWeighted<LiquidType>(rng, [
      { value: 'water', weight: 65 },
      { value: 'ice', weight: 12 },
      { value: 'lava', weight: 8 },
      { value: 'swamp', weight: 6 },
      { value: 'sand', weight: 5 },
      { value: 'starlight', weight: 4 },
    ]);

  const terrainStyle = pickWeighted<PlanetConfig['terrainStyle']>(rng, [
    { value: 'continent', weight: 40 },
    { value: 'archipelago', weight: 30 },
    { value: 'shattered', weight: 15 },
    { value: 'ring_belt', weight: 10 },
    { value: 'supercontinent', weight: 5 },
  ]);

  const polarCap = pickWeighted<PlanetConfig['polarCap']>(rng, [
    { value: 'none', weight: 40 },
    { value: 'small', weight: 40 },
    { value: 'large', weight: 20 },
  ]);

  const atmosphere = pickWeighted<PlanetConfig['atmosphere']>(rng, [
    { value: 'none', weight: 20 },
    { value: 'thin', weight: 45 },
    { value: 'thick', weight: 25 },
    { value: 'nebula', weight: 10 },
  ]);

  const ring = pickWeighted<PlanetConfig['ring']>(rng, [
    { value: 'none', weight: 78 },
    { value: 'single', weight: 18 },
    { value: 'double', weight: 4 },
  ]);

  const starLight = pickWeighted<PlanetConfig['starLight']>(rng, [
    { value: 'yellow', weight: 50 },
    { value: 'red', weight: 20 },
    { value: 'blue', weight: 15 },
    { value: 'white', weight: 10 },
    { value: 'binary', weight: 5 },
  ]);

  // Beta(2,2) 近似：两个均匀分布相加取平均，集中在 0.25..0.75
  const landRatio = 0.15 + ((rng() + rng()) / 2) * 0.7;
  const axialTiltDeg = Math.round(rng() * 40);
  const rotationSpeed = Number((0.5 + rng() * 1.5).toFixed(2));
  const civMain: MvpCivStyle = rng() < 0.5 ? 'forest' : 'lantern';
  const civSub: MvpCivStyle = civMain === 'forest' ? 'lantern' : 'forest';
  const noiseSeed = Math.floor(rng() * 10000);

  const s1 = SYLLABLES[Math.floor(rng() * SYLLABLES.length)]!;
  const s2 = SYLLABLES[Math.floor(rng() * SYLLABLES.length)]!;
  const suffix = hashString(seed).toString(36).slice(-2).toUpperCase();
  const name = `${s1}${s2}星 · ${suffix}`;

  const centers = generateSphereTileCenters(TILES_PER_PLANET, rng);

  // 洗牌生成 30 天的随机破土顺序
  const order = Array.from({ length: TILES_PER_PLANET }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }

  // 8% 概率星球埋藏一颗隐藏奇观
  const wonderTileIdx = rng() < 0.08 ? Math.floor(rng() * TILES_PER_PLANET) : -1;

  const freq = terrainStyle === 'archipelago' ? 2.1 : terrainStyle === 'shattered' ? 2.8 : 1.4;
  // 星球气候母题防割裂：每颗星球围绕其 liquid 母题形成连贯的地形过渡，绝不把毫不相干的极端介质乱炖在一起
  const tiles: PlanetTileMeta[] = centers.map((center, index) => {
    const elev = fbm3(center.x * freq, center.y * freq, center.z * freq, noiseSeed);
    let medium: MediumType;
    const polarLat = polarCap === 'large' ? 0.72 : polarCap === 'small' ? 0.85 : 1.1;

    if (liquid === 'water') {
      if (Math.abs(center.y) > polarLat) medium = 'ice';
      else if (elev > 1 - landRatio) medium = 'land';
      else if (elev > 1 - landRatio - 0.13) medium = 'coast';
      else medium = 'water';
    } else if (liquid === 'ice') {
      medium = elev > 1 - landRatio * 0.65 ? 'land' : 'ice';
    } else if (liquid === 'sand') {
      // 沙海星球：大面积流沙 + 少量绿洲陆地
      medium = elev > 1 - landRatio * 0.38 ? 'land' : 'sand';
    } else if (liquid === 'lava') {
      // 熔岩星球：纯火山岩浆地貌，保持视觉高度统一
      medium = 'lava';
    } else if (liquid === 'swamp') {
      medium = elev > 1 - landRatio * 0.45 ? 'land' : 'swamp';
    } else {
      // 星尘秘境星球：液态星光为主，高地少量结晶陆地
      medium = elev > 1 - landRatio * 0.3 ? 'land' : 'starlight';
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
    { value: 0, weight: 45 },
    { value: 1, weight: 35 },
    { value: 2, weight: 15 },
    { value: 3, weight: 5 },
  ]);
  const moonColors = ['#d8d4cc', '#b8c8d8', '#e2c4a8'];
  const moons: PlanetMoon[] = [];
  for (let i = 0; i < nMoons; i++) {
    moons.push({
      distance: 84 + i * 16,
      speed: Number((0.4 + i * 0.25 + rng() * 0.15).toFixed(2)),
      phase: Number((rng() * Math.PI * 2).toFixed(3)),
      tilt: Number(((rng() - 0.5) * 0.7).toFixed(3)),
      radius: 3.5 + i * 1.2,
      colorHex: moonColors[i % moonColors.length]!,
    });
  }

  return {
    engineVersion: ENGINE_VERSION,
    seed,
    name,
    shape,
    liquid,
    landRatio: Number(landRatio.toFixed(3)),
    terrainStyle,
    polarCap,
    atmosphere,
    ring,
    starLight,
    axialTiltDeg,
    rotationSpeed,
    civMain,
    civSub,
    noiseSeed,
    moons,
    tiles,
  };
}

/**
 * 球面 Voronoi 查询：返回距离单位向量 dir 最近的地皮索引及边界间隙（用于轻微区块线）
 */
export function findNearestTile(
  tiles: ReadonlyArray<PlanetTileMeta>,
  dir: Vec3,
): { index: number; edgeGap: number } {
  let bestIdx = 0;
  let bestD2 = Number.POSITIVE_INFINITY;
  let secondD2 = Number.POSITIVE_INFINITY;
  for (let i = 0; i < tiles.length; i++) {
    const c = tiles[i]!.center;
    const dx = dir.x - c.x;
    const dy = dir.y - c.y;
    const dz = dir.z - c.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) {
      secondD2 = bestD2;
      bestD2 = d2;
      bestIdx = i;
    } else if (d2 < secondD2) {
      secondD2 = d2;
    }
  }
  return {
    index: bestIdx,
    edgeGap: Math.sqrt(secondD2) - Math.sqrt(bestD2),
  };
}
