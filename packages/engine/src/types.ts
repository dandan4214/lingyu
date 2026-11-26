export const ENGINE_VERSION = '1.0.0' as const;

export type MediumType =
  | 'land'
  | 'coast'
  | 'water'
  | 'lava'
  | 'swamp'
  | 'sand'
  | 'starlight'
  | 'ice';

export type LiquidType = 'water' | 'ice' | 'lava' | 'swamp' | 'sand' | 'starlight';

export type BaseCivStyle = 'forest' | 'lantern' | 'tide' | 'clockwork' | 'crystal' | 'nocturne';
export type MvpCivStyle = 'forest' | 'lantern';

export type PlanetShape = 'sphere' | 'oblate' | 'rocky' | 'rounded_cube' | 'bilobed' | 'cube';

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
  /** 本地小时 0..23 */
  hour: number;
  /** 不含 cache read 的有效 Token 增量 */
  tokens: number;
}

export interface PlanetMoon {
  distance: number;
  speed: number;
  phase: number;
  tilt: number;
  radius: number;
  colorHex: string;
}

export interface PlanetTileMeta {
  index: number;
  seed: string;
  center: Vec3;
  medium: MediumType;
  /** 相邻区块明度微差，用于球面轻微辨识区域 */
  shadeShift: number;
  /** 破土顺序（0..29），由星球种子预先随机洗牌 */
  revealOrder: number;
  /** 是否埋藏星球级隐藏奇观（全星最多 1 块，8% 概率星球拥有） */
  hasHiddenWonder: boolean;
}

export interface PlanetConfig {
  engineVersion: typeof ENGINE_VERSION;
  seed: string;
  name: string;
  shape: PlanetShape;
  liquid: LiquidType;
  landRatio: number;
  terrainStyle: 'continent' | 'archipelago' | 'shattered' | 'ring_belt' | 'supercontinent';
  polarCap: 'none' | 'small' | 'large';
  atmosphere: 'none' | 'thin' | 'thick' | 'nebula';
  ring: 'none' | 'single' | 'double';
  starLight: 'yellow' | 'red' | 'blue' | 'white' | 'binary';
  axialTiltDeg: number;
  rotationSpeed: number;
  civMain: MvpCivStyle;
  civSub: MvpCivStyle;
  noiseSeed: number;
  moons: PlanetMoon[];
  tiles: PlanetTileMeta[];
}

export type SlotRole = 'hero' | 'plant' | 'building' | 'landmark' | 'tuft';

export interface BlueprintSlot {
  id: number;
  role: SlotRole;
  /** 规范化等距台面坐标 [0.12, 0.88] */
  u: number;
  v: number;
  species: string;
  /** 解锁阈值 R ∈ [0, 1] */
  unlockR: number;
  /** 从幼态长到满态所需的 R 跨度 */
  growSpan: number;
  maxSize: number;
  /** 该物件专属子种子，确保生长过程枝干结构连贯不跳变 */
  subSeed: number;
}

export interface TileBlueprint {
  engineVersion: typeof ENGINE_VERSION;
  tileSeed: string;
  medium: MediumType;
  civMain: MvpCivStyle;
  civSub: MvpCivStyle;
  slots: BlueprintSlot[];
  surpriseRoll: number;
  surprisePos: { u: number; v: number };
  surpriseSpecies: string;
}

export interface ResolvedSlot extends BlueprintSlot {
  /** 当前生长进度 [0.16, 1.0] */
  growth: number;
  /** 当前尺寸 */
  currentSize: number;
}

export interface SubsurfaceState {
  medium: MediumType;
  /** 像素剖面厚度（默认 46px 对应深层生态箱） */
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
  hasOasis: boolean;
  hasShootingStar: boolean;
  hiddenDiscovery: string | null;
  subsurface: SubsurfaceState;
  title: string;
  note: string;
}
