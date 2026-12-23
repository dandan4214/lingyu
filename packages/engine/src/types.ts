export const ENGINE_VERSION = '2.0.0' as const;

export type MediumType =
  | 'land'
  | 'coast'
  | 'water'
  | 'lava'
  | 'swamp'
  | 'sand'
  | 'starlight'
  | 'ice';

export type PlanetTheme =
  | 'terran'       // 类地生态星：陆地 + 滨海 + 海洋 + 极地冰盖
  | 'archipelago'  // 深海群岛星：大片海域 + 滨海 + 零星绿岛
  | 'desert_oasis' // 沙海绿洲星：沙漠 + 绿洲陆地 + 少量干涸海岸
  | 'frost_tundra' // 冰雪冻原星：冰海 + 极地冰盖 + 少量雪林陆地
  | 'volcanic'     // 熔岩炼狱星：火山岩浆 + 少量焦黑流沙
  | 'ice_fire'     // 冰火双面星：北半球冰海极地，南半球火山熔岩！
  | 'toxic_mire'   // 迷雾菌泽星：毒沼 + 暗林陆地 + 浅水
  | 'astral_sea';  // 星尘秘境星：液态星光 + 水晶冰原 + 少量陆地

/** 8 × 8 = 64 种主次地貌组合星球类型 */
export interface PlanetArchetype {
  id: string;
  primaryMedium: MediumType;
  secondaryMedium: MediumType;
  label: string;
  isPure: boolean;
  theme: PlanetTheme;
  primaryColor: string;
  secondaryColor: string;
}

export type PlanetShape =
  | 'sphere'
  | 'oblate'
  | 'rocky'
  | 'rounded_cube'
  | 'crystal_poly'
  | 'terrace_belt';

export type PlanetRingType = 'none' | 'single' | 'double' | 'asteroid_belt' | 'cloud_ribbon';

export type PlanetOrbitKind =
  | 'crater_moon'
  | 'ice_shard'
  | 'floating_isle'
  | 'airship'
  | 'balloon'
  | 'observatory'
  | 'comet'
  | 'beacon_buoy';

export type AmbienceType = 'morning' | 'noon' | 'dusk' | 'night';

export type CivilizationEra = 'wilderness' | 'settlement' | 'town' | 'starlight_era';

export type TierCode = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TierSpec {
  code: TierCode;
  backendName: string;
  minTokens: number;
  maxTokens: number | null;
}

export interface HourlyTokenBucket {
  hour: number;
  tokens: number;
}

export interface PlanetMoon {
  distance: number;
  speed: number;
  phase: number;
  tilt: number;
  radius: number;
  colorHex: string;
  /** 可选像素空间站（旧版兼容字段） */
  isStation?: boolean;
  /** 像素环绕物类型（星布谷地风漂浮小岛/飞艇/热气球/天文台/彗星/环形山月等） */
  kind?: PlanetOrbitKind;
}

export interface PlanetTileMeta {
  index: number;
  seed: string;
  center: Vec3;
  medium: MediumType;
  shadeShift: number;
  revealOrder: number;
  hasHiddenWonder: boolean;
}

export interface PlanetConfig {
  engineVersion: typeof ENGINE_VERSION;
  seed: string;
  name: string;
  shape: PlanetShape;
  theme: PlanetTheme;
  /** 8 × 8 = 64 种主次地貌组合星球种类 */
  archetype: PlanetArchetype;
  landRatio: number;
  terrainStyle: 'continent' | 'archipelago' | 'shattered' | 'ring_belt' | 'supercontinent';
  polarCap: 'none' | 'small' | 'large';
  atmosphere: 'none' | 'thin' | 'thick' | 'nebula';
  ring: PlanetRingType;
  starLight: 'yellow' | 'red' | 'blue' | 'white' | 'binary';
  axialTiltDeg: number;
  rotationSpeed: number;
  noiseSeed: number;
  moons: PlanetMoon[];
  tiles: PlanetTileMeta[];
}

export type SlotRole = 'hero' | 'plant' | 'building' | 'landmark' | 'tuft';

export interface BlueprintSlot {
  id: number;
  role: SlotRole;
  u: number;
  v: number;
  species: string;
  unlockR: number;
  growSpan: number;
  maxSize: number;
  subSeed: number;
}

export interface TileBlueprint {
  engineVersion: typeof ENGINE_VERSION;
  tileSeed: string;
  medium: MediumType;
  slots: BlueprintSlot[];
  surpriseRoll: number;
  surprisePos: { u: number; v: number };
  surpriseSpecies: string;
}

export interface ResolvedSlot extends BlueprintSlot {
  growth: number;
  currentSize: number;
}

export interface SubsurfaceState {
  medium: MediumType;
  depthThickness: number;
  fishCount: number;
  jellyfishCount: number;
  bubbleCount: number;
  hasSunkenShip: boolean;
  hasFossilSkeleton: boolean;
  hasBuriedRuin: boolean;
  aquiferLevel: number;
  magmaChamberIntensity: number;
  crystalCount: number;
  rootDepthRatio: number;
  gemCount: number;
  myceliumSpread: number;
  emberCount: number;
}

export interface ResolvedTileState {
  tileSeed: string;
  medium: MediumType;
  tokens: number;
  richness: number;
  tier: TierSpec;
  isLit: boolean;
  era: CivilizationEra;
  ambience: AmbienceType;
  activeSlots: ResolvedSlot[];
  /** 该地皮最具代表性的视觉物种，直接同步显示在星球总览的对应区块上！ */
  heroSpecies: string;
  hasOasis: boolean;
  hasShootingStar: boolean;
  hiddenDiscovery: string | null;
  subsurface: SubsurfaceState;
  title: string;
  note: string;
}
