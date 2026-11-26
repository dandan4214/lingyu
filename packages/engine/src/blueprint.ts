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
  rareEasterEggs: ReadonlyArray<string>;
}

const MEDIUM_POOLS: Record<MediumType, MediumPool> = {
  // 1. 陆地
  land: {
    plants: (civ) =>
      civ === 'forest'
        ? ['oak', 'pine', 'maple', 'bush', 'standingStone']
        : ['sakura', 'maple', 'tea', 'stoneLantern'],
    building: (civ) => (civ === 'forest' ? 'windmill' : 'teahouse'),
    landmark: (civ) => (civ === 'forest' ? 'ancient' : 'pagoda'),
    tufts: ['grass', 'flower', 'mushroom'],
    rareEasterEggs: ['whiteDeer', 'goldenTree'],
  },
  // 2. 滨海：陆侧严格椰林/海滨木屋/遮阳棚，海侧暗礁/帆船/灯塔
  coast: {
    plants: () => ['palm', 'palm', 'coastalRock', 'beachUmbrella'],
    waterPlants: ['reefRock', 'sailboat', 'buoy'],
    building: () => 'beachHut',
    landmark: () => 'lighthouse',
    tufts: ['shell', 'coastalGrass'],
    rareEasterEggs: ['giantTurtle', 'treasureReef'],
  },
  // 3. 纯水域：无荷叶、无海上房子；可随机出大小悬殊的不规则礁岛（大岛自带少量岛树）+ 暗礁/帆船/石拱/灯塔
  water: {
    plants: () => ['irregularIsland', 'bigTreeIsland', 'reefRock', 'sailboat', 'buoy'],
    building: () => 'seaArch',
    landmark: () => 'lighthouse',
    tufts: ['seaFoam', 'ripple'],
    rareEasterEggs: ['giantSquid', 'giantWhale'],
  },
  // 4. 岩浆：大幅扩充零件（无树、无灯塔）
  lava: {
    plants: () => [
      'obsidian',
      'goldOreRock',
      'lavaGeyser',
      'basaltSpire',
      'obsidianArch',
      'sulfurVent',
      'magmaPool',
      'fireCrystal',
    ],
    building: () => 'volcanoMount',
    landmark: () => 'eruptionPillar',
    tufts: ['emberRock', 'ashTuft'],
    rareEasterEggs: ['magmaColossus', 'superVolcano'],
  },
  // 5. 毒沼（参考《饥荒》）：无灯塔，触须/毒洼/巨菇/腐木/炼金巨釜
  swamp: {
    plants: () => ['tentacle', 'giantShroom', 'toxicPool', 'deadTree'],
    building: () => 'stiltHouse',
    landmark: () => 'alchemyCauldron',
    tufts: ['mushroom', 'bubble'],
    rareEasterEggs: ['tentacleKing', 'luminousSpore'],
  },
  // 6. 流沙（沙漠）：大幅扩充零件（无灯塔）
  sand: {
    plants: () => [
      'cactus',
      'sandDune',
      'desertSkull',
      'windRock',
      'camelCaravan',
      'sandCastle',
      'sandstoneArch',
      'sunDial',
    ],
    building: () => 'pyramid',
    landmark: () => 'desertPalace',
    tufts: ['pebble', 'dryGrass'],
    rareEasterEggs: ['goldenSphinx', 'sunObelisk'],
  },
  // 7. 液态星光：无灯塔
  starlight: {
    plants: () => ['starCrystal', 'floatingMonolith', 'starVine'],
    building: () => 'starArch',
    landmark: () => 'orrery',
    tufts: ['starDust', 'miniCrystal'],
    rareEasterEggs: ['astralJelly', 'galaxyRing'],
  },
  // 8. 冰海：大幅扩充零件（无灯塔）
  ice: {
    plants: () => [
      'iceberg',
      'iceFloe',
      'iceCrystal',
      'penguins',
      'polarBear',
      'frozenShip',
      'glacierWall',
      'iceSpire',
    ],
    building: () => 'igloo',
    landmark: () => 'iceArch',
    tufts: ['snowMound', 'iceShard'],
    rareEasterEggs: ['narwhal', 'auroraCrown'],
  },
};

/** 每种物件的大致占地半径（用于防堆叠布局） */
const SPECIES_FOOTPRINT: Record<string, number> = {
  bigTreeIsland: 0.24,
  irregularIsland: 0.19,
  volcanoMount: 0.22,
  eruptionPillar: 0.22,
  pyramid: 0.22,
  desertPalace: 0.24,
  seaArch: 0.2,
  iceberg: 0.2,
  glacierWall: 0.21,
  frozenShip: 0.21,
  sandCastle: 0.2,
  obsidianArch: 0.2,
  windmill: 0.2,
  teahouse: 0.2,
  pagoda: 0.22,
};

const AMBIENCE_WORDS: Record<AmbienceType, string> = {
  morning: '晨雾',
  noon: '晴日',
  dusk: '暮色',
  night: '夜灯',
};

const SPECIES_LABELS: Record<string, string> = {
  oak: '橡树', sakura: '樱花树', maple: '枫树', pine: '松树', bush: '灌木', tea: '茶丛',
  standingStone: '林间巨石', stoneLantern: '石灯笼', windmill: '风车磨坊', teahouse: '茶楼',
  pagoda: '多层楼阁', ancient: '世界古树',
  palm: '热带椰林', coastalRock: '海岸礁石', beachUmbrella: '遮阳棚', beachHut: '海滨木屋',
  irregularIsland: '不规则礁岛', bigTreeIsland: '海心巨岛', reefRock: '珊瑚暗礁', sailboat: '白帆船', buoy: '航标灯',
  seaArch: '海上石拱', lighthouse: '礁石灯塔',
  obsidian: '黑曜石巨岩', goldOreRock: '金矿石块', lavaGeyser: '熔岩喷泉', basaltSpire: '玄武岩柱',
  obsidianArch: '黑曜石拱门', sulfurVent: '硫磺喷口', magmaPool: '炽热熔岩池', fireCrystal: '赤焰晶簇',
  volcanoMount: '火山山体', eruptionPillar: '岩浆喷发柱',
  tentacle: '沼泽触手', giantShroom: '发光巨菇', toxicPool: '毒沼水洼', deadTree: '腐木枯桩',
  stiltHouse: '高脚木棚', alchemyCauldron: '炼金巨釜',
  cactus: '柱状仙人掌', sandDune: '起伏沙丘', desertSkull: '巨兽头骨', windRock: '风蚀岩柱',
  camelCaravan: '沙漠驼队', sandCastle: '风蚀古城', sandstoneArch: '砂岩拱门', sunDial: '古代日晷',
  pyramid: '阶梯金字塔', desertPalace: '沙漠宫殿',
  starCrystal: '浮光星晶', floatingMonolith: '悬浮星碑', starVine: '星藤', starArch: '星光拱门',
  orrery: '星环浑天仪',
  iceberg: '尖峰冰山', iceFloe: '浮冰块', iceCrystal: '冰晶簇', penguins: '企鹅群',
  polarBear: '极地白熊', frozenShip: '冰封古船', glacierWall: '阶梯冰川', iceSpire: '极寒冰棱',
  igloo: '暖灯冰屋', iceArch: '极地冰拱',
  giantSquid: '巨型深海乌贼', giantWhale: '巨型蓝鲸',
  magmaColossus: '熔岩巨像', superVolcano: '超级火山柱',
  goldenSphinx: '黄金狮身像', sunObelisk: '太阳方尖碑',
  whiteDeer: '森之白鹿', goldenTree: '金叶奇树',
  giantTurtle: '巨型海龟', treasureReef: '海盗宝藏礁',
  tentacleKing: '沼泽触手王', luminousSpore: '荧光圣菇',
  narwhal: '冰海独角鲸', auroraCrown: '极光冰冠',
  astralJelly: '星海巨水母', galaxyRing: '星环圣坛',
};

const TIER_NOTES: ReadonlyArray<string> = [
  '今天尚未达到 1k Token，这块地皮静静沉睡，没有任何惩罚。',
  '这天你只来打了个招呼，这块地冒出了第一点生机。',
  '短短几次对话，原本的轮廓在原地舒展开来。',
  '有来有回的一天，地表与深层剖面同时丰富起来。',
  '认真忙碌的一天，专属地标与奇观开始成形。',
  '火力稳定的一天，生态与深层世界都已丰满。',
  '满负荷运转的一天，整块立体生态箱生机盎然。',
  '近乎极限的一天，终极奇观落成，夜空划过流星。',
];

export function buildTileBlueprint(
  tileSeed: string,
  medium: MediumType,
  civMain: MvpCivStyle,
  civSub: MvpCivStyle,
): TileBlueprint {
  const rng = createRng(hashString(`BP3:${ENGINE_VERSION}:${tileSeed}:${medium}:${civMain}:${civSub}`));
  const civOf = (): MvpCivStyle => (rng() < 0.7 ? civMain : civSub);
  const pool = MEDIUM_POOLS[medium];
  const slots: BlueprintSlot[] = [];
  const footprints: Array<{ u: number; v: number; r: number }> = [];

  // 半径感知防堆叠采样：岛屿/大建筑之间保证足够间距，绝不突兀互压
  const pickUV = (species: string, baseMinDist: number, filterFn?: (u: number, v: number) => boolean) => {
    const myR = SPECIES_FOOTPRINT[species] ?? baseMinDist * 0.5;
    let best = { u: 0.5, v: 0.5 };
    let bestClearance = -1;
    for (let k = 0; k < 80; k++) {
      const u = 0.14 + rng() * 0.72;
      const v = 0.14 + rng() * 0.72;
      if (filterFn && !filterFn(u, v)) continue;
      let minClear = 999;
      for (const f of footprints) {
        const clear = Math.hypot(f.u - u, f.v - v) - (f.r + myR);
        if (clear < minClear) minClear = clear;
      }
      if (minClear >= 0) {
        const res = { u: Number(u.toFixed(4)), v: Number(v.toFixed(4)) };
        footprints.push({ u: res.u, v: res.v, r: myR });
        return res;
      }
      if (minClear > bestClearance) {
        bestClearance = minClear;
        best = { u, v };
      }
    }
    const res = { u: Number(best.u.toFixed(4)), v: Number(best.v.toFixed(4)) };
    footprints.push({ u: res.u, v: res.v, r: myR });
    return res;
  };

  // 1. 主角槽位（unlockR = 0.0）
  const heroPool = pool.plants(civMain);
  const heroSpecies = heroPool[Math.floor(rng() * Math.min(2, heroPool.length))]!;
  const p0 = pickUV(heroSpecies, 0.2, medium === 'coast' ? (_u, v) => v < 0.44 : undefined);
  slots.push({
    id: 0,
    role: 'hero',
    u: p0.u,
    v: p0.v,
    species: heroSpecies,
    unlockR: 0,
    growSpan: 0.72,
    maxSize: Number((0.75 + rng() * 0.4).toFixed(3)), // 更大尺寸随机跨度
    subSeed: Math.floor(rng() * 1e9),
  });

  // 2. 主景建筑/地质槽位（L4 起建）
  const bSp = pool.building(civOf());
  const pb = pickUV(bSp, 0.24, medium === 'coast' ? (_u, v) => v > 0.2 && v < 0.44 : undefined);
  slots.push({
    id: 1,
    role: 'building',
    u: pb.u,
    v: pb.v,
    species: bSp,
    unlockR: 0.46,
    growSpan: 0.42,
    maxSize: 0.92,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 3. 终极地标槽位（L7 完工）
  const lSp = pool.landmark(civMain);
  const plm = pickUV(lSp, 0.24, medium === 'coast' ? (_u, v) => v > 0.58 : undefined);
  slots.push({
    id: 2,
    role: 'landmark',
    u: plm.u,
    v: plm.v,
    species: lSp,
    unlockR: 0.88,
    growSpan: 0.12,
    maxSize: 1,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 4. 8 个自然生态槽位（不重复堆叠大岛，尺寸差异悬殊）
  const unlockSteps = [0.14, 0.24, 0.34, 0.42, 0.54, 0.64, 0.74, 0.82];
  let bigIslandUsed = heroSpecies === 'bigTreeIsland';
  for (let i = 0; i < unlockSteps.length; i++) {
    const isWaterSide = medium === 'coast' && i % 2 === 1;
    const list = isWaterSide && pool.waterPlants ? pool.waterPlants : pool.plants(civOf());
    let species = list[Math.floor(rng() * list.length)]!;
    if (species === 'bigTreeIsland' && bigIslandUsed) species = 'reefRock';
    if (species === 'bigTreeIsland') bigIslandUsed = true;

    const pos = pickUV(
      species,
      0.16,
      medium === 'coast' ? (isWaterSide ? (_u, v) => v > 0.56 : (_u, v) => v < 0.45) : undefined,
    );
    // 礁石与岛屿尺寸跨度拉大（0.32 ~ 1.15），告别“大小一样”
    const sizeSpan = species === 'reefRock' || species === 'irregularIsland' ? 0.32 + rng() * 0.83 : 0.45 + rng() * 0.45;
    slots.push({
      id: 3 + i,
      role: 'plant',
      u: pos.u,
      v: pos.v,
      species,
      unlockR: unlockSteps[i]!,
      growSpan: 0.38,
      maxSize: Number(sizeSpan.toFixed(3)),
      subSeed: Math.floor(rng() * 1e9),
    });
  }

  // 5. 10 个地面点缀槽位
  for (let i = 0; i < 10; i++) {
    const u = Number((0.12 + rng() * 0.76).toFixed(4));
    const v = Number((0.12 + rng() * 0.76).toFixed(4));
    slots.push({
      id: 20 + i,
      role: 'tuft',
      u,
      v,
      species: pool.tufts[Math.floor(rng() * pool.tufts.length)]!,
      unlockR: Number((0.04 + i * 0.085).toFixed(3)),
      growSpan: 0.15,
      maxSize: 0.6,
      subSeed: Math.floor(rng() * 1e9),
    });
  }

  const surpriseSpecies = pool.rareEasterEggs[Math.floor(rng() * pool.rareEasterEggs.length)]!;
  const spPos = pickUV(surpriseSpecies, 0.22, medium === 'coast' ? (_u, v) => v > 0.56 : undefined);

  return {
    engineVersion: ENGINE_VERSION,
    tileSeed,
    medium,
    civMain,
    civSub,
    slots,
    surpriseRoll: rng(),
    surprisePos: spPos,
    surpriseSpecies,
  };
}

export function resolveSubsurfaceState(medium: MediumType, richness: number, isLit: boolean): SubsurfaceState {
  const r = isLit ? clamp(richness, 0, 1) : 0;
  return {
    medium,
    depthThickness: 46,
    fishCount: medium === 'water' || medium === 'ice' || medium === 'coast' ? (isLit ? 5 + Math.round(r * 10) : 0) : 0,
    jellyfishCount: medium === 'water' && r > 0.3 ? 2 + Math.round(r * 3) : 0,
    bubbleCount: medium === 'water' || medium === 'coast' || medium === 'swamp' ? (isLit ? 6 + Math.round(r * 9) : 0) : 0,
    hasSunkenShip: medium === 'water' && r >= 0.6,
    hasFossilSkeleton: medium === 'sand' && isLit,
    hasBuriedRuin: medium === 'sand' && r >= 0.4,
    aquiferLevel: medium === 'sand' ? Number((isLit ? 0.16 + r * 0.25 : 0).toFixed(3)) : 0,
    magmaChamberIntensity: medium === 'lava' ? Number((isLit ? 0.35 + r * 0.65 : 0.15).toFixed(3)) : 0,
    crystalCount: medium === 'lava' || medium === 'land' ? (isLit ? 2 + Math.round(r * 4) : 0) : 0,
    rootDepthRatio: medium === 'land' ? Number((isLit ? 0.2 + r * 0.55 : 0).toFixed(3)) : 0,
    gemCount: medium === 'land' ? (isLit ? 2 + Math.round(r * 5) : 0) : 0,
    myceliumSpread: medium === 'swamp' ? Number((isLit ? 0.25 + r * 0.75 : 0).toFixed(3)) : 0,
    emberCount: medium === 'lava' ? (isLit ? 8 + Math.round(r * 16) : 0) : 0,
  };
}

export interface ResolveTileOptions {
  forceEasterEgg?: boolean;
}

export function resolveTileState(
  blueprint: TileBlueprint,
  tokens: number,
  dayNumber: number,
  ambience: AmbienceType = 'noon',
  options: ResolveTileOptions = {},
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

  const hitSurprise =
    isLit && (options.forceEasterEgg || blueprint.surpriseRoll < computeSurpriseProbability(r));

  if (hitSurprise) {
    activeSlots.push({
      id: 999,
      role: 'landmark',
      u: blueprint.surprisePos.u,
      v: blueprint.surprisePos.v,
      species: blueprint.surpriseSpecies,
      unlockR: 0,
      growSpan: 1,
      maxSize: 1,
      subSeed: hashString(`${blueprint.tileSeed}:EGG`),
      growth: 1,
      currentSize: Number((0.78 + r * 0.22).toFixed(4)),
    });
  }

  const hiddenDiscovery = hitSurprise
    ? (SPECIES_LABELS[blueprint.surpriseSpecies] ?? blueprint.surpriseSpecies)
    : null;

  const heroSlot =
    activeSlots.find((s) => s.id === 999) ??
    activeSlots.find((s) => s.role === 'landmark') ??
    activeSlots.find((s) => s.role === 'building') ??
    activeSlots.find((s) => s.role === 'hero');

  const heroLabel = heroSlot ? (SPECIES_LABELS[heroSlot.species] ?? heroSlot.species) : '';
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
