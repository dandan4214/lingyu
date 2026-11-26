import { clamp, createRng, hashString } from './prng.ts';
import {
  computeRichness,
  computeSurpriseProbability,
  getEraForDay,
  getTierForTokens,
  MIN_ACTIVE_TOKENS,
} from './tiers.ts';
import {
  ENGINE_VERSION,
  type AmbienceType,
  type BlueprintSlot,
  type MediumType,
  type MvpCivStyle,
  type ResolvedSlot,
  type ResolvedTileState,
  type SubsurfaceState,
  type TileBlueprint,
} from './types.ts';

interface MediumPool {
  plants: (civ: MvpCivStyle) => ReadonlyArray<string>;
  waterPlants?: ReadonlyArray<string>;
  building: (civ: MvpCivStyle) => string;
  landmark: (civ: MvpCivStyle) => string;
  tufts: ReadonlyArray<string>;
  surpriseSpecies: string;
}

const MEDIUM_POOLS: Record<MediumType, MediumPool> = {
  land: {
    plants: (civ) => (civ === 'forest' ? ['oak', 'pine', 'maple', 'bush'] : ['sakura', 'maple', 'tea']),
    building: (civ) => (civ === 'forest' ? 'cabin' : 'teahouse'),
    landmark: (civ) => (civ === 'forest' ? 'ancient' : 'pagoda'),
    tufts: ['grass', 'flower', 'mushroom'],
    surpriseSpecies: 'goldenTree',
  },
  coast: {
    plants: (civ) => (civ === 'forest' ? ['willow', 'palm', 'bush'] : ['sakura', 'willow', 'tea']),
    waterPlants: ['lily', 'coral', 'reed'],
    building: (civ) => (civ === 'forest' ? 'stiltHouse' : 'waterPavilion'),
    landmark: () => 'lighthouse',
    tufts: ['grass', 'flower', 'shell'],
    surpriseSpecies: 'goldenTree',
  },
  // 纯水域：严格无任何陆地树木！只走沙滩礁岛、睡莲、珊瑚、帆船、浮标与水上建筑
  water: {
    plants: () => ['sandbar', 'lily', 'coral', 'sailboat', 'buoy'],
    building: (civ) => (civ === 'forest' ? 'raftHouse' : 'waterPavilion'),
    landmark: () => 'lighthouse',
    tufts: ['lilySmall', 'ripple'],
    surpriseSpecies: 'whaleTail',
  },
  lava: {
    plants: () => ['obsidian', 'fireMaple', 'emberFern'],
    building: () => 'forge',
    landmark: () => 'lavaTower',
    tufts: ['emberRock', 'ashTuft'],
    surpriseSpecies: 'phoenixCrystal',
  },
  swamp: {
    plants: () => ['giantShroom', 'deadTree', 'sporeBush'],
    building: () => 'stiltHouse',
    landmark: () => 'shroomTower',
    tufts: ['mushroom', 'bubble'],
    surpriseSpecies: 'luminousSpore',
  },
  sand: {
    plants: () => ['cactus', 'desertTree', 'dryBush'],
    building: () => 'tent',
    landmark: () => 'oasisTemple',
    tufts: ['pebble', 'dryGrass'],
    surpriseSpecies: 'mirageCrystal',
  },
  starlight: {
    plants: () => ['starCrystal', 'starWillow', 'starVine'],
    building: () => 'starPavilion',
    landmark: () => 'observatory',
    tufts: ['starDust', 'miniCrystal'],
    surpriseSpecies: 'astralLotus',
  },
  ice: {
    plants: () => ['snowPine', 'iceCrystal', 'frostBush'],
    building: () => 'igloo',
    landmark: () => 'auroraTower',
    tufts: ['snowMound', 'iceShard'],
    surpriseSpecies: 'auroraCrystal',
  },
};

const AMBIENCE_WORDS: Record<AmbienceType, string> = {
  morning: '晨雾',
  noon: '晴日',
  dusk: '暮色',
  night: '夜灯',
};

const SPECIES_LABELS: Record<string, string> = {
  oak: '橡树', sakura: '樱花树', maple: '枫树', pine: '松树', bush: '灌木', tea: '茶丛',
  willow: '垂柳', palm: '椰树', sandbar: '沙滩礁岛', sailboat: '白帆船', buoy: '航标灯',
  lily: '睡莲', coral: '珊瑚簇', reed: '芦苇', obsidian: '黑曜石晶簇', fireMaple: '余烬火枫',
  emberFern: '火绒蕨', giantShroom: '发光巨菇', deadTree: '气根枯木', sporeBush: '孢子丛',
  cactus: '仙人掌', desertTree: '胡杨', dryBush: '沙棘丛', starCrystal: '浮光星晶',
  starWillow: '星光银柳', starVine: '星藤', snowPine: '雪松', iceCrystal: '冰晶簇',
  frostBush: '霜灌木', cabin: '小木屋', teahouse: '茶楼', pagoda: '多层楼阁', ancient: '古树',
  stiltHouse: '吊脚屋', waterPavilion: '临水亭', raftHouse: '木筏屋', lighthouse: '灯塔',
  forge: '玄武锻炉', lavaTower: '熔岩塔', shroomTower: '菌塔', tent: '游牧帐篷',
  oasisTemple: '绿洲神殿', starPavilion: '星灯亭', observatory: '观星台', igloo: '暖灯雪屋',
  auroraTower: '极光塔', goldenTree: '金叶奇树', whaleTail: '深海跃鲸', phoenixCrystal: '炽焰晶核',
  luminousSpore: '荧光圣菇', mirageCrystal: '蜃楼晶柱', astralLotus: '星辉青莲', auroraCrystal: '极光冰棱',
};

const TIER_NOTES: ReadonlyArray<string> = [
  '今天尚未达到 1k Token，这块地皮静静沉睡，没有任何惩罚。',
  '这天你只来打了个招呼，这块地冒出了第一点生机。',
  '短短几次对话，原本的芽在原地舒展开来。',
  '有来有回的一天，地表与深层剖面同时丰富起来。',
  '认真忙碌的一天，预留空地搭起了建筑雏形。',
  '火力稳定的一天，生态与深层奇观都已成型。',
  '满负荷运转的一天，整块立体生态箱丰沛饱满。',
  '近乎极限的一天，地标落成，夜空划过流星。',
];

/**
 * 一次性生成确定性满级蓝图（L7 Blueprint）
 * 所有元素的坐标 (u, v)、物种、子种子与解锁阈值完全锁死，不依赖当日 Token 量。
 */
export function buildTileBlueprint(
  tileSeed: string,
  medium: MediumType,
  civMain: MvpCivStyle,
  civSub: MvpCivStyle,
): TileBlueprint {
  const rng = createRng(hashString(`BP:${ENGINE_VERSION}:${tileSeed}:${medium}:${civMain}:${civSub}`));
  const civOf = (): MvpCivStyle => (rng() < 0.7 ? civMain : civSub);
  const pool = MEDIUM_POOLS[medium];
  const slots: BlueprintSlot[] = [];

  const pickUV = (minDist: number, filterFn?: (u: number, v: number) => boolean) => {
    let fallback = { u: 0.5, v: 0.5 };
    for (let k = 0; k < 64; k++) {
      const u = 0.14 + rng() * 0.72;
      const v = 0.14 + rng() * 0.72;
      if (filterFn && !filterFn(u, v)) continue;
      fallback = { u, v };
      if (slots.every((s) => Math.hypot(s.u - u, s.v - v) >= minDist)) {
        return { u: Number(u.toFixed(4)), v: Number(v.toFixed(4)) };
      }
    }
    return { u: Number(fallback.u.toFixed(4)), v: Number(fallback.v.toFixed(4)) };
  };

  // 1. 主角槽位（unlockR = 0.0，破土即现，原地一直长到 L7）
  const p0 = pickUV(0.2, medium === 'coast' ? (_u, v) => v < 0.44 : undefined);
  const heroPool = pool.plants(civMain);
  slots.push({
    id: 0,
    role: 'hero',
    u: p0.u,
    v: p0.v,
    species: heroPool[0]!,
    unlockR: 0,
    growSpan: 0.72,
    maxSize: 0.92,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 2. 建筑预留槽位（L4 繁茂起建）
  const pb = pickUV(0.24, medium === 'coast' ? (_u, v) => v > 0.36 && v < 0.62 : undefined);
  slots.push({
    id: 1,
    role: 'building',
    u: pb.u,
    v: pb.v,
    species: pool.building(civOf()),
    unlockR: 0.46,
    growSpan: 0.42,
    maxSize: 0.88,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 3. 地标预留槽位（L7 奇境完工）
  const plm = pickUV(0.22, medium === 'coast' ? (_u, v) => v > 0.56 : undefined);
  slots.push({
    id: 2,
    role: 'landmark',
    u: plm.u,
    v: plm.v,
    species: pool.landmark(civMain),
    unlockR: 0.9,
    growSpan: 0.1,
    maxSize: 1,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 4. 8 个自然生态槽位（单调解锁）
  const unlockSteps = [0.14, 0.24, 0.34, 0.42, 0.54, 0.64, 0.74, 0.82];
  for (let i = 0; i < unlockSteps.length; i++) {
    const isWaterSide = medium === 'coast' && i % 2 === 1;
    const pos = pickUV(
      0.16,
      medium === 'coast' ? (isWaterSide ? (_u, v) => v > 0.56 : (_u, v) => v < 0.46) : undefined,
    );
    const list = isWaterSide && pool.waterPlants ? pool.waterPlants : pool.plants(civOf());
    const species = list[Math.floor(rng() * list.length)]!;
    slots.push({
      id: 3 + i,
      role: 'plant',
      u: pos.u,
      v: pos.v,
      species,
      unlockR: unlockSteps[i]!,
      growSpan: 0.38,
      maxSize: Number((0.48 + rng() * 0.38).toFixed(3)),
      subSeed: Math.floor(rng() * 1e9),
    });
  }

  // 5. 10 个地面点缀槽位
  for (let i = 0; i < 10; i++) {
    const pos = pickUV(0.08);
    slots.push({
      id: 20 + i,
      role: 'tuft',
      u: pos.u,
      v: pos.v,
      species: pool.tufts[Math.floor(rng() * pool.tufts.length)]!,
      unlockR: Number((0.04 + i * 0.085).toFixed(3)),
      growSpan: 0.15,
      maxSize: 0.6,
      subSeed: Math.floor(rng() * 1e9),
    });
  }

  return {
    engineVersion: ENGINE_VERSION,
    tileSeed,
    medium,
    civMain,
    civSub,
    slots,
    surpriseRoll: rng(),
    surprisePos: pickUV(0.18),
    surpriseSpecies: pool.surpriseSpecies,
  };
}

/**
 * 计算加厚 46px 深层剖面的动态生态状态（同样随 R 单调递增）
 */
export function resolveSubsurfaceState(medium: MediumType, richness: number, isLit: boolean): SubsurfaceState {
  const r = isLit ? clamp(richness, 0, 1) : 0;
  return {
    medium,
    depthThickness: 46,
    fishCount: medium === 'water' || medium === 'ice' || medium === 'coast' ? (isLit ? 3 + Math.round(r * 8) : 0) : 0,
    jellyfishCount: medium === 'water' && r > 0.35 ? 1 + Math.round(r * 3) : 0,
    bubbleCount: medium === 'water' || medium === 'coast' ? (isLit ? 6 + Math.round(r * 8) : 0) : 0,
    hasSunkenShip: medium === 'water' && r >= 0.65,
    hasFossilSkeleton: medium === 'sand' && isLit,
    hasBuriedRuin: medium === 'sand' && r >= 0.4,
    aquiferLevel: medium === 'sand' ? Number((isLit ? 0.16 + r * 0.25 : 0).toFixed(3)) : 0,
    magmaChamberIntensity: medium === 'lava' ? Number((isLit ? 0.35 + r * 0.65 : 0.15).toFixed(3)) : 0,
    crystalCount: medium === 'lava' ? (isLit ? 2 + Math.round(r * 4) : 0) : 0,
    rootDepthRatio: medium === 'land' ? Number((isLit ? 0.2 + r * 0.55 : 0).toFixed(3)) : 0,
    gemCount: medium === 'land' ? (isLit ? 1 + Math.round(r * 5) : 0) : 0,
    myceliumSpread: medium === 'swamp' ? Number((isLit ? 0.25 + r * 0.75 : 0).toFixed(3)) : 0,
    emberCount: medium === 'lava' ? (isLit ? 8 + Math.round(r * 16) : 0) : 0,
  };
}

/**
 * 根据蓝图与当日实时 Token 量，单调解析当前地皮的完整状态
 */
export function resolveTileState(
  blueprint: TileBlueprint,
  tokens: number,
  dayNumber: number,
  ambience: AmbienceType = 'noon',
): ResolvedTileState {
  const safeTokens = Number.isFinite(tokens) && tokens > 0 ? Math.round(tokens) : 0;
  const isLit = safeTokens >= MIN_ACTIVE_TOKENS;
  const r = computeRichness(safeTokens);
  const tier = getTierForTokens(safeTokens);
  const era = getEraForDay(dayNumber);

  const activeSlots: ResolvedSlot[] = isLit
    ? blueprint.slots
        .filter((s) => r >= s.unlockR)
        .map((s) => {
          const growth = clamp((r - s.unlockR) / s.growSpan, 0.16, 1);
          return {
            ...s,
            growth: Number(growth.toFixed(4)),
            currentSize: Number((s.maxSize * growth).toFixed(4)),
          };
        })
    : [];

  const hiddenDiscovery =
    isLit && blueprint.surpriseRoll < computeSurpriseProbability(r)
      ? (SPECIES_LABELS[blueprint.surpriseSpecies] ?? blueprint.surpriseSpecies)
      : null;

  const heroSlot =
    activeSlots.find((s) => s.role === 'landmark') ??
    activeSlots.find((s) => s.role === 'building') ??
    activeSlots.find((s) => s.role === 'hero');

  const heroLabel = hiddenDiscovery ?? (heroSlot ? (SPECIES_LABELS[heroSlot.species] ?? heroSlot.species) : '');
  const title = isLit ? `「${AMBIENCE_WORDS[ambience]}${heroLabel}」` : '「未破土」';
  const tierIdx = Number(tier.code.slice(1));

  return {
    tileSeed: blueprint.tileSeed,
    medium: blueprint.medium,
    tokens: safeTokens,
    richness: Number(r.toFixed(4)),
    tier,
    isLit,
    era,
    ambience,
    activeSlots,
    hasOasis: isLit && blueprint.medium === 'sand' && r >= 0.72,
    hasShootingStar: isLit && r >= 0.96,
    hiddenDiscovery,
    subsurface: resolveSubsurfaceState(blueprint.medium, r, isLit),
    title,
    note: TIER_NOTES[tierIdx] ?? TIER_NOTES[0]!,
  };
}
