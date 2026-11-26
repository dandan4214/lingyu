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
  type ResolvedSlot,
  type ResolvedTileState,
  type SubsurfaceState,
  type TileBlueprint,
} from './types.ts';

interface MediumPool {
  plants: ReadonlyArray<string>;
  waterPlants?: ReadonlyArray<string>;
  buildings: ReadonlyArray<string>;
  landmarks: ReadonlyArray<string>;
  tufts: ReadonlyArray<string>;
  /** 稀有大彩蛋池：严格与原生池零重叠，只在触发彩蛋时才出现！ */
  rareEasterEggs: ReadonlyArray<string>;
}

const MEDIUM_POOLS: Record<MediumType, MediumPool> = {
  land: {
    plants: ['oak', 'sakura', 'maple', 'pine', 'bush', 'tea', 'standingStone', 'stoneLantern'],
    buildings: ['windmill', 'teahouse'],
    landmarks: ['ancient', 'pagoda'],
    tufts: ['grass', 'flower', 'mushroom'],
    rareEasterEggs: ['whiteDeer', 'goldenTree'],
  },
  coast: {
    plants: ['palm', 'palm', 'coastalRock', 'beachUmbrella'],
    waterPlants: ['reefRock', 'sailboat', 'buoy'],
    buildings: ['beachHut'],
    landmarks: ['lighthouse'],
    tufts: ['shell', 'coastalGrass'],
    rareEasterEggs: ['giantTurtle'],
  },
  water: {
    plants: ['irregularIsland', 'bigTreeIsland', 'reefRock', 'sailboat', 'buoy'],
    buildings: ['seaArch'],
    landmarks: ['lighthouse'],
    tufts: ['seaFoam', 'ripple'],
    rareEasterEggs: ['giantSquid', 'giantWhale'],
  },
  lava: {
    plants: ['obsidian', 'goldOreRock', 'lavaGeyser', 'basaltSpire', 'obsidianArch', 'sulfurVent', 'magmaPool', 'fireCrystal'],
    buildings: ['volcanoMount'],
    landmarks: ['eruptionPillar'],
    tufts: ['emberRock', 'ashTuft'],
    rareEasterEggs: ['magmaColossus'],
  },
  swamp: {
    plants: ['tentacle', 'giantShroom', 'toxicPool', 'deadTree'],
    buildings: ['stiltHouse'],
    landmarks: ['alchemyCauldron'],
    tufts: ['mushroom', 'bubble'],
    rareEasterEggs: ['tentacleKing'],
  },
  sand: {
    plants: ['cactus', 'sandDune', 'desertSkull', 'windRock', 'camelCaravan', 'sandCastle', 'sandstoneArch', 'sunDial'],
    buildings: ['pyramid'],
    landmarks: ['desertPalace'],
    tufts: ['pebble', 'dryGrass'],
    rareEasterEggs: ['goldenSphinx'],
  },
  starlight: {
    plants: ['starCrystal', 'floatingMonolith', 'starVine'],
    buildings: ['starArch'],
    landmarks: ['orrery'],
    tufts: ['starDust', 'miniCrystal'],
    rareEasterEggs: ['astralJelly'],
  },
  ice: {
    plants: ['iceberg', 'iceFloe', 'iceCrystal', 'penguins', 'polarBear', 'frozenShip', 'glacierWall', 'iceSpire'],
    buildings: ['igloo'],
    landmarks: ['iceArch'],
    tufts: ['snowMound', 'iceShard'],
    rareEasterEggs: ['narwhal'],
  },
};

const SPECIES_FOOTPRINT: Record<string, number> = {
  bigTreeIsland: 0.24, irregularIsland: 0.19, volcanoMount: 0.22, eruptionPillar: 0.22,
  pyramid: 0.22, desertPalace: 0.24, seaArch: 0.2, iceberg: 0.2, glacierWall: 0.21,
  frozenShip: 0.21, sandCastle: 0.2, obsidianArch: 0.2, windmill: 0.2, teahouse: 0.2, pagoda: 0.22,
};

const AMBIENCE_WORDS: Record<AmbienceType, string> = {
  morning: '晨雾', noon: '晴日', dusk: '暮色', night: '夜灯',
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
  // 严格独一无二的稀有彩蛋
  giantSquid: '巨型深海乌贼', giantWhale: '巨型蓝鲸',
  magmaColossus: '熔岩巨像', goldenSphinx: '黄金狮身像',
  whiteDeer: '森之白鹿', goldenTree: '金叶奇树',
  giantTurtle: '巨型海龟', tentacleKing: '三头触手王',
  narwhal: '冰海独角鲸', astralJelly: '星海巨水母',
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

export interface SandOasisPool {
  u: number;
  v: number;
  ru: number;
  rv: number;
  angle: number;
}

export interface SandOasisLayout {
  kind: 'offset_crescent' | 'twin_springs' | 'corner_wadi' | 'small_spring';
  pools: SandOasisPool[];
}

/**
 * 流沙随机绿洲布局（蓝图避让与 2.5D 渲染共用单一数据源）：
 * 彻底告别“所有沙漠正中间都是同一个圆坑大湖”！按种子随机位置、随机形状（偏心月牙泉 / 双子泉眼 / 角落干河溪 / 微型泉眼）。
 */
export function getSandOasisLayout(tileSeed: string): SandOasisLayout {
  const rng = createRng(hashString(`SAND_OASIS:${tileSeed}`));
  const r = rng();
  if (r < 0.38) {
    // 偏心月牙/不规则绿洲（刻意避开正中心，随机落在四周象限）
    const ang = rng() * Math.PI * 2;
    const dist = 0.14 + rng() * 0.16;
    return {
      kind: 'offset_crescent',
      pools: [
        {
          u: clamp(0.5 + Math.cos(ang) * dist, 0.24, 0.76),
          v: clamp(0.5 + Math.sin(ang) * dist, 0.24, 0.76),
          ru: 0.095 + rng() * 0.055,
          rv: 0.06 + rng() * 0.045,
          angle: rng() * Math.PI,
        },
      ],
    };
  }
  if (r < 0.65) {
    // 双子泉眼（两处分散的小型绿洲水洼）
    const a1 = rng() * Math.PI * 2;
    const a2 = a1 + Math.PI * (0.75 + rng() * 0.5);
    return {
      kind: 'twin_springs',
      pools: [
        {
          u: clamp(0.5 + Math.cos(a1) * (0.18 + rng() * 0.1), 0.22, 0.78),
          v: clamp(0.5 + Math.sin(a1) * (0.18 + rng() * 0.1), 0.22, 0.78),
          ru: 0.07 + rng() * 0.035,
          rv: 0.055 + rng() * 0.03,
          angle: rng() * Math.PI,
        },
        {
          u: clamp(0.5 + Math.cos(a2) * (0.18 + rng() * 0.1), 0.22, 0.78),
          v: clamp(0.5 + Math.sin(a2) * (0.18 + rng() * 0.1), 0.22, 0.78),
          ru: 0.06 + rng() * 0.03,
          rv: 0.045 + rng() * 0.025,
          angle: rng() * Math.PI,
        },
      ],
    };
  }
  if (r < 0.85) {
    // 角落蜿蜒干河溪流（由 3 段错落椭圆拼出的细长水带）
    const sideAng = rng() * Math.PI * 2;
    const cu = clamp(0.5 + Math.cos(sideAng) * 0.2, 0.28, 0.72);
    const cv = clamp(0.5 + Math.sin(sideAng) * 0.2, 0.28, 0.72);
    const dirA = sideAng + Math.PI * 0.5 + (rng() - 0.5) * 0.6;
    return {
      kind: 'corner_wadi',
      pools: [-0.11, 0, 0.11].map((off, idx) => ({
        u: clamp(cu + Math.cos(dirA) * off + (idx === 1 ? Math.sin(dirA) * 0.03 : 0), 0.18, 0.82),
        v: clamp(cv + Math.sin(dirA) * off - (idx === 1 ? Math.cos(dirA) * 0.03 : 0), 0.18, 0.82),
        ru: 0.085,
        rv: 0.042,
        angle: dirA,
      })),
    };
  }
  // 微型偏心泉眼（保留绝大部分连绵沙海，绝不挖大坑）
  const ang = rng() * Math.PI * 2;
  return {
    kind: 'small_spring',
    pools: [
      {
        u: clamp(0.5 + Math.cos(ang) * (0.18 + rng() * 0.14), 0.22, 0.78),
        v: clamp(0.5 + Math.sin(ang) * (0.18 + rng() * 0.14), 0.22, 0.78),
        ru: 0.065 + rng() * 0.02,
        rv: 0.05 + rng() * 0.02,
        angle: rng() * Math.PI,
      },
    ],
  };
}

/** 判断 (u, v) 是否落在流沙绿洲水域（或扩展安全距 extraPad）内，返回最小归一化距离（<1 即在内部） */
export function sandOasisNormDist(layout: SandOasisLayout, u: number, v: number, extraPad = 0): number {
  let minD = 999;
  for (const p of layout.pools) {
    const du = u - p.u;
    const dv = v - p.v;
    const c = Math.cos(-p.angle);
    const s = Math.sin(-p.angle);
    const lu = du * c - dv * s;
    const lv = du * s + dv * c;
    const d = Math.hypot(lu / (p.ru + extraPad), lv / (p.rv + extraPad));
    if (d < minD) minD = d;
  }
  return minD;
}

export function buildTileBlueprint(tileSeed: string, medium: MediumType): TileBlueprint {
  const rng = createRng(hashString(`BP5:${ENGINE_VERSION}:${tileSeed}:${medium}`));
  const pool = MEDIUM_POOLS[medium];
  const slots: BlueprintSlot[] = [];
  const footprints: Array<{ u: number; v: number; r: number }> = [];
  const sandOasis = medium === 'sand' ? getSandOasisLayout(tileSeed) : null;

  const pickUV = (species: string, baseMinDist: number, filterFn?: (u: number, v: number) => boolean) => {
    const myR = SPECIES_FOOTPRINT[species] ?? baseMinDist * 0.5;
    let best = { u: 0.25, v: 0.25 };
    let bestClearance = -1;
    for (let k = 0; k < 90; k++) {
      const u = 0.14 + rng() * 0.72;
      const v = 0.14 + rng() * 0.72;
      // 流沙介质按该地皮真实的随机绿洲位置与形状预留安全距，绝不压在绿洲水上！
      if (sandOasis && sandOasisNormDist(sandOasis, u, v, myR + 0.06) < 1.0) continue;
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

  const heroSpecies = pool.plants[Math.floor(rng() * Math.min(3, pool.plants.length))]!;
  const p0 = pickUV(heroSpecies, 0.2, medium === 'coast' ? (_u, v) => v < 0.44 : undefined);
  slots.push({
    id: 0, role: 'hero', u: p0.u, v: p0.v, species: heroSpecies,
    unlockR: 0, growSpan: 0.72, maxSize: Number((0.75 + rng() * 0.4).toFixed(3)), subSeed: Math.floor(rng() * 1e9),
  });

  const bSp = pool.buildings[Math.floor(rng() * pool.buildings.length)]!;
  const pb = pickUV(bSp, 0.24, medium === 'coast' ? (_u, v) => v > 0.2 && v < 0.44 : undefined);
  slots.push({
    id: 1, role: 'building', u: pb.u, v: pb.v, species: bSp,
    unlockR: 0.46, growSpan: 0.42, maxSize: 0.92, subSeed: Math.floor(rng() * 1e9),
  });

  const lSp = pool.landmarks[Math.floor(rng() * pool.landmarks.length)]!;
  const plm = pickUV(lSp, 0.24, medium === 'coast' ? (_u, v) => v > 0.58 : undefined);
  slots.push({
    id: 2, role: 'landmark', u: plm.u, v: plm.v, species: lSp,
    unlockR: 0.88, growSpan: 0.12, maxSize: 1, subSeed: Math.floor(rng() * 1e9),
  });

  const unlockSteps = [0.14, 0.24, 0.34, 0.42, 0.54, 0.64, 0.74, 0.82];
  let bigIslandUsed = heroSpecies === 'bigTreeIsland';
  for (let i = 0; i < unlockSteps.length; i++) {
    const isWaterSide = medium === 'coast' && i % 2 === 1;
    const list = isWaterSide && pool.waterPlants ? pool.waterPlants : pool.plants;
    let species = list[Math.floor(rng() * list.length)]!;
    if (species === 'bigTreeIsland' && bigIslandUsed) species = 'reefRock';
    if (species === 'bigTreeIsland') bigIslandUsed = true;

    const pos = pickUV(species, 0.16, medium === 'coast' ? (isWaterSide ? (_u, v) => v > 0.56 : (_u, v) => v < 0.45) : undefined);
    const sizeSpan = species === 'reefRock' || species === 'irregularIsland' ? 0.32 + rng() * 0.83 : 0.45 + rng() * 0.45;
    slots.push({
      id: 3 + i, role: 'plant', u: pos.u, v: pos.v, species,
      unlockR: unlockSteps[i]!, growSpan: 0.38, maxSize: Number(sizeSpan.toFixed(3)), subSeed: Math.floor(rng() * 1e9),
    });
  }

  for (let i = 0; i < 10; i++) {
    slots.push({
      id: 20 + i, role: 'tuft',
      u: Number((0.12 + rng() * 0.76).toFixed(4)),
      v: Number((0.12 + rng() * 0.76).toFixed(4)),
      species: pool.tufts[Math.floor(rng() * pool.tufts.length)]!,
      unlockR: Number((0.04 + i * 0.085).toFixed(3)), growSpan: 0.15, maxSize: 0.6, subSeed: Math.floor(rng() * 1e9),
    });
  }

  const surpriseSpecies = pool.rareEasterEggs[Math.floor(rng() * pool.rareEasterEggs.length)]!;
  const spPos = pickUV(surpriseSpecies, 0.22, medium === 'coast' ? (_u, v) => v > 0.56 : undefined);

  return {
    engineVersion: ENGINE_VERSION,
    tileSeed,
    medium,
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

  const heroSpecies = heroSlot?.species ?? blueprint.slots[0]?.species ?? 'oak';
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
    heroSpecies,
    hasOasis: isLit && blueprint.medium === 'sand' && r >= 0.72,
    hasShootingStar: isLit && r >= 0.96,
    hiddenDiscovery,
    subsurface: resolveSubsurfaceState(blueprint.medium, r, isLit),
    title,
    note: TIER_NOTES[tierIdx] ?? TIER_NOTES[0]!,
  };
}
