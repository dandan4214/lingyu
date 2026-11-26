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
  /** 稀有随机大彩蛋池（如纯水域的巨型乌贼/巨型蓝鲸） */
  rareEasterEggs: ReadonlyArray<string>;
}

const MEDIUM_POOLS: Record<MediumType, MediumPool> = {
  // 1. 陆地：树林 + 巨石/风车磨坊/木屋/茶楼/楼阁/世界古树
  land: {
    plants: (civ) => (civ === 'forest' ? ['oak', 'pine', 'maple', 'bush', 'standingStone'] : ['sakura', 'maple', 'tea', 'stoneLantern']),
    building: (civ) => (civ === 'forest' ? 'windmill' : 'teahouse'),
    landmark: (civ) => (civ === 'forest' ? 'ancient' : 'pagoda'),
    tufts: ['grass', 'flower', 'mushroom'],
    rareEasterEggs: ['whiteDeer', 'goldenTree'],
  },
  // 2. 滨海：陆侧严格热带椰林/海滨木屋，海侧白浪礁石/帆船/灯塔（无樱花、无垂柳）
  coast: {
    plants: () => ['palm', 'palm', 'coastalRock', 'beachUmbrella'],
    waterPlants: ['reefRock', 'sailboat', 'buoy'],
    building: () => 'beachHut',
    landmark: () => 'lighthouse',
    tufts: ['shell', 'coastalGrass'],
    rareEasterEggs: ['giantTurtle', 'treasureReef'],
  },
  // 3. 纯水域：彻底无荷叶、无房子、无树！只有不规则随机岛屿、礁石、帆船、航标、灯塔
  water: {
    plants: () => ['irregularIsland', 'reefRock', 'sailboat', 'buoy'],
    building: () => 'seaArch',
    landmark: () => 'lighthouse',
    tufts: ['seaFoam', 'ripple'],
    rareEasterEggs: ['giantSquid', 'giantWhale'],
  },
  // 4. 岩浆：彻底无树、无灯塔！纯火山锥、熔岩喷发柱、黑曜石巨岩、金矿石块、玄武拱门
  lava: {
    plants: () => ['obsidian', 'goldOreRock', 'lavaGeyser', 'basaltSpire'],
    building: () => 'volcanoMount',
    landmark: () => 'eruptionPillar',
    tufts: ['emberRock', 'ashTuft'],
    rareEasterEggs: ['magmaColossus', 'superVolcano'],
  },
  // 5. 毒沼（参考《饥荒》）：彻底无灯塔！扭曲触手、冒泡毒洼、发光巨菇、腐木、炼金营地
  swamp: {
    plants: () => ['tentacle', 'giantShroom', 'toxicPool', 'deadTree'],
    building: () => 'stiltHouse',
    landmark: () => 'alchemyCauldron',
    tufts: ['mushroom', 'bubble'],
    rareEasterEggs: ['tentacleKing', 'luminousSpore'],
  },
  // 6. 流沙（沙漠）：彻底无灯塔！沙丘、仙人掌、巨兽头骨、风蚀石、游牧帐篷、阶梯金字塔、沙漠穹顶宫殿
  sand: {
    plants: () => ['cactus', 'sandDune', 'desertSkull', 'windRock'],
    building: () => 'pyramid',
    landmark: () => 'desertPalace',
    tufts: ['pebble', 'dryGrass'],
    rareEasterEggs: ['goldenSphinx', 'sunObelisk'],
  },
  // 7. 液态星光：彻底无灯塔！悬浮晶柱、星尘浮石、银光星门、星环悬浮仪
  starlight: {
    plants: () => ['starCrystal', 'floatingMonolith', 'starVine'],
    building: () => 'starArch',
    landmark: () => 'orrery',
    tufts: ['starDust', 'miniCrystal'],
    rareEasterEggs: ['astralJelly', 'galaxyRing'],
  },
  // 8. 冰海：彻底无灯塔！尖峰大冰山、浮冰块、企鹅群、圆顶冰屋、冰晶巨拱
  ice: {
    plants: () => ['iceberg', 'iceFloe', 'iceCrystal', 'penguins'],
    building: () => 'igloo',
    landmark: () => 'iceArch',
    tufts: ['snowMound', 'iceShard'],
    rareEasterEggs: ['narwhal', 'auroraCrown'],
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
  standingStone: '林间巨石', stoneLantern: '石灯笼', windmill: '风车磨坊', teahouse: '茶楼',
  pagoda: '多层楼阁', ancient: '世界古树',
  palm: '热带椰林', coastalRock: '海岸礁石', beachUmbrella: '遮阳棚', beachHut: '海滨木屋',
  irregularIsland: '不规则礁岛', reefRock: '珊瑚暗礁', sailboat: '白帆船', buoy: '航标灯',
  seaArch: '海上石拱', lighthouse: '礁石灯塔',
  obsidian: '黑曜石巨岩', goldOreRock: '金矿石块', lavaGeyser: '熔岩喷泉', basaltSpire: '玄武岩柱',
  volcanoMount: '火山山体', eruptionPillar: '岩浆喷发柱',
  tentacle: '沼泽触手', giantShroom: '发光巨菇', toxicPool: '毒沼水洼', deadTree: '腐木枯桩',
  stiltHouse: '高脚木棚', alchemyCauldron: '炼金巨釜',
  cactus: '柱状仙人掌', sandDune: '起伏沙丘', desertSkull: '巨兽头骨', windRock: '风蚀岩柱',
  pyramid: '阶梯金字塔', desertPalace: '沙漠宫殿',
  starCrystal: '浮光星晶', floatingMonolith: '悬浮星碑', starVine: '星藤', starArch: '星光拱门',
  orrery: '星环浑天仪',
  iceberg: '尖峰冰山', iceFloe: '浮冰块', iceCrystal: '冰晶簇', penguins: '企鹅群',
  igloo: '暖灯冰屋', iceArch: '极地冰拱',
  // 稀有彩蛋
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
  const rng = createRng(hashString(`BP2:${ENGINE_VERSION}:${tileSeed}:${medium}:${civMain}:${civSub}`));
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

  // 1. 主角槽位（unlockR = 0.0）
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

  // 2. 建筑/地质主景槽位（L4 繁茂起建）
  const pb = pickUV(0.24, medium === 'coast' ? (_u, v) => v > 0.25 && v < 0.46 : undefined);
  slots.push({
    id: 1,
    role: 'building',
    u: pb.u,
    v: pb.v,
    species: pool.building(civOf()),
    unlockR: 0.46,
    growSpan: 0.42,
    maxSize: 0.9,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 3. 终极地标槽位（L7 奇境完工）
  const plm = pickUV(0.22, medium === 'coast' ? (_u, v) => v > 0.58 : undefined);
  slots.push({
    id: 2,
    role: 'landmark',
    u: plm.u,
    v: plm.v,
    species: pool.landmark(civMain),
    unlockR: 0.88,
    growSpan: 0.12,
    maxSize: 1,
    subSeed: Math.floor(rng() * 1e9),
  });

  // 4. 8 个自然生态槽位（位置与物种严格锁定）
  const unlockSteps = [0.14, 0.24, 0.34, 0.42, 0.54, 0.64, 0.74, 0.82];
  for (let i = 0; i < unlockSteps.length; i++) {
    const isWaterSide = medium === 'coast' && i % 2 === 1;
    const pos = pickUV(
      0.16,
      medium === 'coast' ? (isWaterSide ? (_u, v) => v > 0.56 : (_u, v) => v < 0.45) : undefined,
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
      maxSize: Number((0.46 + rng() * 0.42).toFixed(3)),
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

  const surpriseSpecies = pool.rareEasterEggs[Math.floor(rng() * pool.rareEasterEggs.length)]!;

  return {
    engineVersion: ENGINE_VERSION,
    tileSeed,
    medium,
    civMain,
    civSub,
    slots,
    surpriseRoll: rng(),
    surprisePos: pickUV(0.2, medium === 'coast' ? (_u, v) => v > 0.56 : undefined),
    surpriseSpecies,
  };
}

export function resolveSubsurfaceState(medium: MediumType, richness: number, isLit: boolean): SubsurfaceState {
  const r = isLit ? clamp(richness, 0, 1) : 0;
  return {
    medium,
    depthThickness: 46,
    fishCount: medium === 'water' || medium === 'ice' || medium === 'coast' ? (isLit ? 4 + Math.round(r * 9) : 0) : 0,
    jellyfishCount: medium === 'water' && r > 0.35 ? 1 + Math.round(r * 3) : 0,
    bubbleCount: medium === 'water' || medium === 'coast' || medium === 'swamp' ? (isLit ? 6 + Math.round(r * 9) : 0) : 0,
    hasSunkenShip: medium === 'water' && r >= 0.65,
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
  /** 仅用于演示/预览时强制展示该地形的稀有大彩蛋 */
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
