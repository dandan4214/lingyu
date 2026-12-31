import {
  clamp,
  createRng,
  fbm2,
  getSandOasisLayout,
  hashString,
  MEDIUM_TAXONOMY,
  sandOasisNormDist,
  valueNoise2,
  warpedFbm2,
  type MediumType,
  type ResolvedTileState,
  type SandOasisLayout,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, blendPixel, hex, MEDIUM_REGISTRY, mix, pack, PALETTES, type RGB } from './palettes.ts';
import { buildSpriteFromSlot, type PixelSprite } from './sprites.ts';
import { CompanionRobot, type RobotAnimRow, type RobotBiomeForm, type RobotObstacle } from './companionRobot.ts';
import type { PlanetMiniatureSprite } from './planetRenderer.ts';
import {
  buildLandmarkPixelSprite,
  landmarkStore,
  pickLandmarkStage,
  selectLandmarkForTile,
  type DecodedLandmarkBitmap,
  type LandmarkAnimFx,
  type LandmarkMeta,
  type LandmarkStageSpec,
} from './landmarkLibrary.ts';

export const DIORAMA_W = 396;
export const DIORAMA_H = 308;
export const ISO_CX = DIORAMA_W >> 1;
export const ISO_CY = 164;
export const ISO_RX = 136;
export const ISO_RY = 68;
export const BLOCK_THICK = 50;

/**
 * 按生态介质差异化定制生态箱厚度（随 396×308 精细像素画布等比缩放）：
 * 纯水域/滨海保留通透深海剖面（46–50px）；其余生态收窄至 28–32px，整体更精致锐利。
 */
export function getBlockThick(medium: MediumType): number {
  if (medium === 'water') return 50;
  if (medium === 'coast') return 46;
  if (medium === 'lava' || medium === 'ice') return 32;
  if (medium === 'land' || medium === 'sand' || medium === 'starlight') return 30;
  return 28; // swamp
}

export type WindMode = 'calm' | 'breezy' | 'storm';

interface AnimatedCell {
  idx: number;
  x: number;
  y: number;
  wave: 1 | 2 | 3; // 1=water caustic, 2=lava pulse, 3=starlight twinkle
}

interface Fish {
  side: 0 | 1;
  t: number;
  tMin: number;
  tMax: number;
  depth: number;
  dir: 1 | -1;
  spd: number;
  col: RGB;
  ph: number;
}

interface Jellyfish {
  side: 0 | 1;
  t: number;
  depth: number;
  ph: number;
}

interface Bubble {
  side: 0 | 1;
  t: number;
  depth: number;
  spd: number;
}

interface Ember {
  u: number;
  v: number;
  life: number;
  spd: number;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  c: number;
  gravity: number;
  shape?: 'px' | 'heart' | 'note' | 'ghost' | 'bubble' | 'star' | 'flame' | 'seed' | 'spore';
  /** 水平正弦摆动幅度（像素/帧），用于音符扭动、幽灵飘忽、绒毛随风摆荡 */
  wobble?: number;
  phase?: number;
}

interface SubBeast {
  kind: 'whale' | 'squid';
  side: 0 | 1;
  t: number;
  dir: 1 | -1;
  depth: number;
  spd: number;
  ph: number;
}

interface WaveCrest {
  u: number;
  v: number;
  len: number;
  curve: number;
  spd: number;
  ph: number;
  amp: number;
}

interface StarPoint {
  x: number;
  y: number;
  spd: number;
  ph: number;
  big: boolean;
  col: RGB;
}

interface EdgeDrip {
  side: 0 | 1;
  t: number;
  fall: number; // 0..1 坠落进度
  cooldown: number; // 两次掉落之间的随机静默间隔（秒），保证只是“偶尔掉那么一两下”
  maxDrop: number; // 最大垂落像素长度 (12..28px)
  spd: number;
  ph: number;
  kind: 'sand' | 'water' | 'ice' | 'star' | 'venom' | 'lava' | 'gem' | 'leaf';
}

interface SandVortex {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** 《饥荒》风沙漠风滚草 */
interface Tumbleweed {
  u: number;
  v: number;
  spd: number;
  ph: number;
  rot: number;
}

/** 《饥荒》风毒沼潜伏触手（平时冒紫泡，偶尔探出挥舞再缩回） */
interface SwampLurker {
  u: number;
  v: number;
  x: number;
  y: number;
  ph: number;
  period: number;
}

/** 《饥荒》风微缩地形奇遇（篝火石阵 / 荒漠白骨营火 / 荧光蘑菇环 / 月岛晶阵） */
interface SetPieceCamp {
  kind: 'campfire_ring' | 'desert_camp' | 'shroom_ring' | 'moon_glass';
  x: number;
  y: number;
}

interface TerrainDNA {
  reliefScale: number;
  freqScale: number;
  cosA: number;
  sinA: number;
  archetype: number;
  terraceSteps: number;
  duneFreq: number;
  duneSkew: number;
  roughness: number;
  peaks: Array<{ x: number; y: number; rad: number; amp: number }>;
}

const TERRAIN_DNA_CACHE = new Map<number, TerrainDNA>();

function getTerrainDNA(seedNum: number): TerrainDNA {
  const cached = TERRAIN_DNA_CACHE.get(seedNum);
  if (cached) return cached;
  const rng = createRng(seedNum ^ 0x51a7);
  const angle = rng() * Math.PI;
  const peakCount = 2 + Math.floor(rng() * 2); // 2~3 座独立随机高点
  const peaks: TerrainDNA['peaks'] = [];
  for (let i = 0; i < peakCount; i++) {
    peaks.push({
      x: 0.16 + rng() * 0.68,
      y: 0.16 + rng() * 0.68,
      rad: 0.22 + rng() * 0.26,
      amp: 0.45 + rng() * 0.65,
    });
  }
  const dna: TerrainDNA = {
    // 不同地皮的整体起伏幅度差异极大：既有平缓台地(0.35)，也有峻峭高山/大沙丘(1.55)！
    reliefScale: 0.35 + Math.pow(rng(), 0.85) * 1.2,
    freqScale: 0.65 + rng() * 1.25,
    cosA: Math.cos(angle),
    sinA: Math.sin(angle),
    archetype: Math.floor(rng() * 6),
    terraceSteps: 3 + Math.floor(rng() * 3),
    duneFreq: 6.5 + rng() * 11.5,
    duneSkew: (rng() - 0.5) * 1.1,
    roughness: 0.22 + rng() * 0.72,
    peaks,
  };
  if (TERRAIN_DNA_CACHE.size > 256) TERRAIN_DNA_CACHE.clear();
  TERRAIN_DNA_CACHE.set(seedNum, dna);
  return dna;
}

/**
 * 滨海多朝向海陆有符号距离函数（《饥荒：海难》风格多朝向海湾与半岛）：
 * 返回值 > 0 表示海洋，[-0.09, 0] 表示沙滩，< -0.09 表示陆地。
 * 顶面、左右切面、贴图、海浪与小机器人游泳判定全部共用此函数，保证 100% 像素级无缝对齐！
 */
function coastSeaSigned(u: number, v: number, seedNum: number): number {
  const mode = Math.abs(seedNum >> 1) % 4;
  const wave = Math.sin(u * 5.8 + v * 2.2 + seedNum) * 0.075;
  if (mode === 0) {
    // 经典波浪海岸（上陆下海）
    return v - (0.52 + wave);
  }
  if (mode === 1) {
    // 斜向海岸（左上陆地、右下海洋）
    return u * 0.45 + v * 0.55 - (0.53 + wave);
  }
  if (mode === 2) {
    // 月牙海湾（海湾弧形嵌入陆地）
    const dBay = Math.hypot((u - 0.52) * 0.9, (v - 0.95) * 1.15);
    return 0.56 + wave * 0.7 - dBay;
  }
  // 探入海面的陆地半岛
  const dPen = Math.hypot((u - 0.46) * 1.05, (v - 0.12) * 0.95);
  return dPen - (0.52 + wave * 0.7);
}

function coastShoreV(u: number, seedNum: number): number {
  return 0.52 + Math.sin(u * 6 + seedNum) * 0.08;
}

/**
 * 地皮随机轮廓边界裁剪（Organic Random Edge Footprint）：
 * 不再让每块地皮都是千篇一律的死板正菱形！每块地皮按 seed 随机拥有不同形状（切角台地、
 * 波浪礁边、侵蚀缺口、阶梯外缘），同时严格保留核心 [0.10, 0.90]² 区域以确保物件绝不悬空。
 */
function tileEdgeBounds(
  t: number,
  edge: 0 | 1 | 2 | 3, // 0:uMin, 1:uMax, 2:vMin, 3:vMax
  seedNum: number,
  medium: MediumType,
): number {
  const shapeKind = Math.abs(seedNum) % 4;
  // 纯水域与滨海的海洋侧保留较规整切面以展示深海剖面，但仍带轻微自然起伏
  const amp = medium === 'water' || medium === 'starlight' ? 0.035 : 0.075;
  const wave = (fbm2(t * 4.2 + edge * 3.7, seedNum * 0.13 + edge, seedNum + 31) - 0.5) * 2 * amp;
  let cornerTrim = 0;
  if (shapeKind === 1) {
    // 随机自然圆润切角
    const edgeDist = Math.min(t, 1 - t);
    if (edgeDist < 0.18) cornerTrim = (0.18 - edgeDist) * 0.42;
  } else if (shapeKind === 2) {
    // 不对称单侧阶梯台地缺口
    if ((edge === 0 || edge === 2) && t < 0.28) cornerTrim = 0.065;
    if ((edge === 1 || edge === 3) && t > 0.74) cornerTrim = 0.055;
  } else if (shapeKind === 3) {
    // 锯齿侵蚀岩边
    cornerTrim = Math.max(0, Math.sin(t * 14 + seedNum + edge * 2) * 0.04);
  }
  // 非纯水域/滨海地皮略微收窄外缘宽度，使整体块体比广阔海域更紧凑精致
  const compactPad = medium === 'water' || medium === 'coast' ? 0 : 0.045;
  const inset = clamp(Math.max(0, wave + cornerTrim) + compactPad, 0, 0.125);
  return edge === 0 || edge === 2 ? inset : 1 - inset;
}

interface FootprintEdgeLut {
  uMin: Float32Array;
  uMax: Float32Array;
  vMin: Float32Array;
  vMax: Float32Array;
}

const FOOTPRINT_LUT_N = 128;
const FOOTPRINT_LUT_CACHE = new Map<string, FootprintEdgeLut>();

function getFootprintEdgeLut(seedNum: number, medium: MediumType): FootprintEdgeLut {
  const key = `${seedNum}|${medium}`;
  const hit = FOOTPRINT_LUT_CACHE.get(key);
  if (hit) return hit;
  const uMin = new Float32Array(FOOTPRINT_LUT_N + 1);
  const uMax = new Float32Array(FOOTPRINT_LUT_N + 1);
  const vMin = new Float32Array(FOOTPRINT_LUT_N + 1);
  const vMax = new Float32Array(FOOTPRINT_LUT_N + 1);
  for (let i = 0; i <= FOOTPRINT_LUT_N; i++) {
    const t = i / FOOTPRINT_LUT_N;
    uMin[i] = tileEdgeBounds(t, 0, seedNum, medium);
    uMax[i] = tileEdgeBounds(t, 1, seedNum, medium);
    vMin[i] = tileEdgeBounds(t, 2, seedNum, medium);
    vMax[i] = tileEdgeBounds(t, 3, seedNum, medium);
  }
  const lut = { uMin, uMax, vMin, vMax };
  if (FOOTPRINT_LUT_CACHE.size > 128) FOOTPRINT_LUT_CACHE.clear();
  FOOTPRINT_LUT_CACHE.set(key, lut);
  return lut;
}

function isInsideFootprint(u: number, v: number, seedNum: number, medium: MediumType): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const lut = getFootprintEdgeLut(seedNum, medium);
  const iv = Math.round(v * FOOTPRINT_LUT_N);
  const iu = Math.round(u * FOOTPRINT_LUT_N);
  return u >= lut.uMin[iv]! && u <= lut.uMax[iv]! && v >= lut.vMin[iu]! && v <= lut.vMax[iu]!;
}

const FOUNDATION_RADIUS: Record<string, number> = {
  pyramid: 0.125,
  desertPalace: 0.13,
  sandCastle: 0.115,
  pagoda: 0.1,
  teahouse: 0.1,
  windmill: 0.095,
  beachHut: 0.08,
  stiltHouse: 0.085,
  igloo: 0.08,
  lighthouse: 0.08,
  orrery: 0.085,
  alchemyCauldron: 0.07,
  sunDial: 0.065,
  sandstoneArch: 0.085,
  obsidianArch: 0.085,
  goldenSphinx: 0.095,
  starArch: 0.085,
  iceArch: 0.085,
};

/**
 * 2.5D 体素原始高度场（未做建筑地基整平）
 */
function rawSurfaceHeight(
  medium: MediumType,
  u: number,
  v: number,
  seedNum: number,
  slots: ReadonlyArray<{ u: number; v: number; species: string; currentSize: number }>,
  sandOasis?: SandOasisLayout | null,
): number {
  const dna = getTerrainDNA(seedNum);
  // 旋转坐标系（让山脊、沙丘、断崖方向每块地皮各不相同）
  const ru = (u - 0.5) * dna.cosA - (v - 0.5) * dna.sinA + 0.5;
  const rv = (u - 0.5) * dna.sinA + (v - 0.5) * dna.cosA + 0.5;
  const n = fbm2(ru * 2.8 * dna.freqScale, rv * 2.8 * dna.freqScale, seedNum + 13);
  const nFine = fbm2(u * 7.2 * dna.freqScale, v * 7.2 * dna.freqScale, seedNum + 41);

  // 叠加本块地皮专属的随机独立山峰/沙丘包
  let peakField = 0;
  for (const pk of dna.peaks) {
    const d = Math.hypot(u - pk.x, v - pk.y);
    if (d < pk.rad) {
      const k = 1 - d / pk.rad;
      peakField = Math.max(peakField, k * k * (3 - 2 * k) * pk.amp);
    }
  }

  // 6 种随机宏观地貌骨架 [0..1]
  let macro = n;
  if (dna.archetype === 0) {
    // 阶梯台地（像素台阶感）
    const slope = clamp(ru * 0.85 + (n - 0.5) * 0.38, 0, 1);
    macro = Math.floor(slope * dna.terraceSteps) / dna.terraceSteps + nFine * 0.12 * dna.roughness;
  } else if (dna.archetype === 1) {
    // 随机多峰高丘
    macro = clamp(peakField * 0.92 + n * 0.35 * dna.roughness, 0, 1);
  } else if (dna.archetype === 2) {
    // 盆地峡谷（外高内低）
    const dCenter = Math.hypot(u - 0.5, v - 0.5);
    macro = clamp(dCenter * 1.55 + (n - 0.42) * 0.5 + peakField * 0.3, 0, 1);
  } else if (dna.archetype === 3) {
    // 斜切悬崖双平台
    const split = ru + (n - 0.5) * 0.28;
    macro = split < 0.48 ? 0.78 + nFine * 0.22 * dna.roughness : 0.14 + nFine * 0.2;
  } else if (dna.archetype === 4) {
    // 狭长山脊 / 弯月背脊
    const ridge = 1 - Math.abs(rv - 0.5 + Math.sin(ru * 4.5 + seedNum) * 0.18) * 2.4;
    macro = clamp(Math.max(0, ridge) * 0.9 + n * 0.32, 0, 1);
  } else {
    // 自然连绵起伏
    macro = clamp(n * 0.68 + peakField * 0.45 + nFine * 0.25 * dna.roughness, 0, 1);
  }

  if (medium === 'land') {
    return clamp((macro - 0.1) * 14 * dna.reliefScale, 0, 17);
  }
  if (medium === 'coast') {
    const seaDist = coastSeaSigned(u, v, seedNum);
    if (seaDist >= 0) return 0; // 海面平齐
    const inland = -seaDist;
    if (inland < 0.085) return clamp((inland / 0.085) * 2.4, 0, 2.4); // 缓坡沙滩
    return clamp(2.2 + (inland - 0.085) * 15 * dna.reliefScale + (macro - 0.3) * 8 * dna.reliefScale, 2, 16);
  }
  if (medium === 'water') {
    // 海平面为 0，岛屿与礁石按独立 DNA 与槽位尺寸立体隆起，高度起伏各不相同！
    let lift = 0;
    for (const sl of slots) {
      if (sl.species === 'bigTreeIsland' || sl.species === 'irregularIsland' || sl.species === 'reefRock') {
        const rad = sl.species === 'bigTreeIsland' ? 0.18 : sl.species === 'irregularIsland' ? 0.13 : 0.08;
        const baseMax = sl.species === 'bigTreeIsland' ? 10 : sl.species === 'irregularIsland' ? 6.5 : 4;
        const maxH = baseMax * (0.7 + dna.reliefScale * 0.55);
        const dist = Math.hypot(u - sl.u, v - sl.v);
        if (dist < rad) {
          const ang = Math.atan2(v - sl.v, u - sl.u);
          const warp = 1 + Math.sin(ang * 3 + sl.u * 20) * 0.24 + Math.cos(ang * 5 + sl.v * 17) * 0.12;
          const k = clamp(1 - dist / (rad * warp), 0, 1);
          lift = Math.max(lift, Math.pow(k, 0.7) * maxH);
        }
      }
    }
    return clamp(lift, 0, 16);
  }
  if (medium === 'lava') {
    const lv = warpedFbm2(u * 3.6, v * 3.6, seedNum);
    if (lv > 0.54) return 0; // 岩浆河谷低洼
    let h = clamp(((0.54 - lv) * 22 + macro * 6.5) * dna.reliefScale, 1, 15);
    for (const sl of slots) {
      if (sl.species === 'volcanoMount' || sl.species === 'eruptionPillar') {
        const d = Math.hypot(u - sl.u, v - sl.v);
        if (d < 0.19) h = Math.max(h, (1 - d / 0.19) * (12 + dna.reliefScale * 5));
      }
    }
    return clamp(h, 0, 18);
  }
  if (medium === 'sand') {
    // 沙漠：每块地皮的沙丘走向(ru/rv)、沙波间距(duneFreq)、弯月弧度(duneSkew)、整体高低(reliefScale)完全独立！
    // 仅当真正拥有绿洲时，才在随机绿洲位置（偏心月牙/双子泉/角落干河）平滑下凹，无绿洲时完全不挖坑！
    let rim = 1;
    if (sandOasis) {
      const nd = sandOasisNormDist(sandOasis, u, v, 0);
      if (nd < 1.02) return 0;
      rim = clamp((nd - 1.02) / 0.65, 0, 1);
    }
    const waveCoord = ru * dna.duneFreq + Math.sin(rv * 5.2 + seedNum) * dna.duneSkew * 3.5 + n * 2.8;
    // 不对称迎风/背风沙丘脊（陡峭沙脊线 + 缓坡迎风面）
    const rawWave = Math.sin(waveCoord) * 0.5 + 0.5;
    const sharpDune = Math.pow(rawWave, 0.72 + dna.roughness * 0.65);
    const duneH = (sharpDune * 5.5 + macro * 6.8 + peakField * 4.5) * dna.reliefScale;
    return clamp(duneH * rim, 0, 16);
  }
  if (medium === 'ice') {
    let h = clamp((macro - 0.25) * 11 * dna.reliefScale, 0, 11);
    for (const sl of slots) {
      if (sl.species === 'iceberg' || sl.species === 'glacierWall') {
        const d = Math.hypot(u - sl.u, v - sl.v);
        if (d < 0.18) h = Math.max(h, (1 - d / 0.18) * (11 + dna.reliefScale * 5));
      }
    }
    return clamp(h, 0, 17);
  }
  if (medium === 'swamp') return clamp((macro - 0.28) * 9.5 * dna.reliefScale, 0, 10);
  return clamp((macro - 0.26) * 11 * dna.reliefScale, 0, 12);
}

/**
 * 2.5D 体素最终高度场（含《戴森球计划》式建筑地基自动整平！）：
 * 在每座建筑/金字塔/宫殿/楼阁脚下自动整平出一块平坦台基，四周平滑过渡到自然斜坡，
 * 彻底消除建筑一角悬空、像贴纸漂浮在山坡上的违和感！
 */
/**
 * 梯田最高点（山顶 / 房屋中心）确定性随机分布：
 * 同一 tileSeed 在 S1–S4 严格锁定不变；不同地皮自然呈现「中心山峰」或「后/左/右角落山坡逐层倾泻」四种格局！
 */
function computeTerracePeakUV(seedNum: number): { u: number; v: number } {
  const mode = Math.abs(seedNum >> 3) % 4;
  const jRng = createRng(seedNum ^ 0x47a9c123);
  const j = () => (jRng() * 2 - 1) * 0.035;
  if (mode === 0) {
    // 中心最高点：向四周逐层同心降落成山
    return { u: clamp(0.5 + j(), 0.44, 0.56), v: clamp(0.5 + j(), 0.44, 0.56) };
  }
  if (mode === 1) {
    // 后角（北角）最高点：沿对角线一层一层向正前方低处倾泻
    return { u: clamp(0.26 + j(), 0.22, 0.31), v: clamp(0.26 + j(), 0.22, 0.31) };
  }
  if (mode === 2) {
    // 左角（西角）最高点：向右侧逐层降低
    return { u: clamp(0.26 + j(), 0.22, 0.31), v: clamp(0.68 + j(), 0.62, 0.74) };
  }
  // 右角（东角）最高点：向左侧逐层降低
  return { u: clamp(0.68 + j(), 0.62, 0.74), v: clamp(0.26 + j(), 0.22, 0.31) };
}

/**
 * 梯田山体统一分层函数：同时驱动 3D 阶梯高度与色彩纹理，确保 100% 像素级对齐！
 * - 以 (peakU, peakV) 为最高点（房子所在山顶冠心），向外一层一层逐阶降低；
 * - 顶峰在中心时呈四面环降的阶梯山，顶峰在角落时自动扩大半径跨过整块地皮向对角逐层倾斜。
 */
function evalConcentricTerrace(
  u: number,
  v: number,
  terraceStage: number,
  peakU = 0.5,
  peakV = 0.5,
): { inside: boolean; band: number; totalBands: number } {
  const peakOffset = Math.hypot(peakU - 0.5, peakV - 0.5);
  const baseSpan = 0.36 + peakOffset * 0.92;
  const maxRad = baseSpan + terraceStage * 0.036;
  const d = Math.hypot(u - peakU, v - peakV);
  // 2 -> 3 -> 4 -> 5 层清晰阶梯随 S1..S4 逐阶长高、向外延展
  const totalBands = Math.min(5, Math.max(2, 1 + terraceStage));
  if (d > maxRad) return { inside: false, band: 0, totalBands };
  // 保证山顶冠心平台留出足够承托房屋的平顶半径（约 0.145），外围均匀划分为 totalBands-1 层下阶梯田
  const crownRad = Math.min(0.145, maxRad * 0.34);
  if (d <= crownRad) {
    return { inside: true, band: totalBands, totalBands };
  }
  const outerT = clamp((d - crownRad) / Math.max(0.01, maxRad - crownRad), 0, 0.9999);
  const outerSteps = Math.max(1, totalBands - 1);
  const band = Math.max(1, outerSteps - Math.floor(outerT * outerSteps));
  return { inside: true, band, totalBands };
}

/**
 * 火山化石床 3D 玄武岩地壳抬升评估（与 surfaceHeight 和 bakeBlockBase 共享同一套数学模型）：
 * 让火山地皮自身冷却隆起为有机暗黑玄武岩台地，熔岩沟渠自然绕着岩岛边缘流淌，彻底杜绝“一块饼干贴在亮黄岩浆上”的割裂感！
 */
function evalVolcanicFossilCrust(
  u: number,
  v: number,
  stage: number,
  seedNum: number,
): { crustMask: number; rimFactor: number } {
  const du = u - 0.5;
  const dv = v - 0.5;
  // 在等距屏幕坐标系中旋转（dx = u - v 为水平轴，dy = u + v 为纵轴）
  const sx = du - dv;
  const sy = du + dv;
  // 1..4 阶玄武岩发掘场底床覆盖全部四个化石区域（未发掘处呈覆土隆起轮廓），随阶段略微向外扩展
  const cfg =
    stage === 1
      ? { rx: 0.56, ry: 0.36, ang: -0.20 }
      : stage === 2
        ? { rx: 0.58, ry: 0.38, ang: -0.20 }
        : stage === 3
          ? { rx: 0.60, ry: 0.39, ang: -0.20 }
          : { rx: 0.62, ry: 0.40, ang: -0.20 };
  const ca = Math.cos(cfg.ang);
  const sa = Math.sin(cfg.ang);
  const rxCoord = sx * ca + sy * sa;
  const ryCoord = -sx * sa + sy * ca;
  const warp = (fbm2(u * 7.5, v * 7.5, seedNum + 91) - 0.5) * 0.26;
  const d = Math.hypot(rxCoord / cfg.rx, ryCoord / cfg.ry) + warp;
  // d <= 0.85 为坚实冷却玄武岩床；0.85..1.18 为过渡熔岩礁石边
  const crustMask = clamp((1.12 - d) / 0.34, 0, 1);
  const rimFactor = d > 0.72 && d < 1.18 ? 1 - Math.abs(d - 0.95) / 0.23 : 0;
  return { crustMask, rimFactor: clamp(rimFactor, 0, 1) };
}

interface PrecomputedFoundation {
  u: number;
  v: number;
  rFlat: number;
  rBlend: number;
  baseH: number;
}

interface PrecomputedHeightCtx {
  foundations: PrecomputedFoundation[];
  lmBaseH: number;
}

function buildHeightCtx(
  medium: MediumType,
  seedNum: number,
  slots: ReadonlyArray<{ u: number; v: number; species: string; currentSize: number }>,
  sandOasis?: SandOasisLayout | null,
  landmarkFlat?: { u: number; v: number; r: number; terraceStage?: number; fossilStage?: number } | null,
): PrecomputedHeightCtx {
  const foundations: PrecomputedFoundation[] = [];
  for (const sl of slots) {
    const rFlat = FOUNDATION_RADIUS[sl.species];
    if (!rFlat) continue;
    const hc = rawSurfaceHeight(medium, sl.u, sl.v, seedNum, slots, sandOasis);
    const h1 = rawSurfaceHeight(medium, clamp(sl.u - rFlat * 0.7, 0.05, 0.95), sl.v, seedNum, slots, sandOasis);
    const h2 = rawSurfaceHeight(medium, clamp(sl.u + rFlat * 0.7, 0.05, 0.95), sl.v, seedNum, slots, sandOasis);
    const h3 = rawSurfaceHeight(medium, sl.u, clamp(sl.v - rFlat * 0.7, 0.05, 0.95), seedNum, slots, sandOasis);
    const h4 = rawSurfaceHeight(medium, sl.u, clamp(sl.v + rFlat * 0.7, 0.05, 0.95), seedNum, slots, sandOasis);
    foundations.push({
      u: sl.u,
      v: sl.v,
      rFlat,
      rBlend: rFlat + 0.075,
      baseH: Math.min(hc, h1, h2, h3, h4),
    });
  }

  let lmBaseH = 0;
  if (landmarkFlat && landmarkFlat.r > 0) {
    const rFlat = landmarkFlat.r;
    const lu = landmarkFlat.u;
    const lv = landmarkFlat.v;
    const uL = clamp(lu - rFlat, 0.06, 0.94);
    const uR = clamp(lu + rFlat, 0.06, 0.94);
    const vT = clamp(lv - rFlat, 0.06, 0.94);
    const vB = clamp(lv + rFlat, 0.06, 0.94);
    lmBaseH = Math.min(
      rawSurfaceHeight(medium, lu, lv, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uL, lv, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uR, lv, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, lu, vT, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, lu, vB, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uL, vT, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uR, vT, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uL, vB, seedNum, slots, sandOasis),
      rawSurfaceHeight(medium, uR, vB, seedNum, slots, sandOasis),
    );
  }
  return { foundations, lmBaseH };
}

function surfaceHeight(
  medium: MediumType,
  u: number,
  v: number,
  seedNum: number,
  slots: ReadonlyArray<{ u: number; v: number; species: string; currentSize: number }>,
  sandOasis?: SandOasisLayout | null,
  landmarkFlat?: { u: number; v: number; r: number; terraceStage?: number; fossilStage?: number } | null,
  precomputed?: PrecomputedHeightCtx | null,
): number {
  let h = rawSurfaceHeight(medium, u, v, seedNum, slots, sandOasis);
  // 阶梯梯田山：每层抬升 5.0px 形成真正立体山体轮廓，最高层平顶稳托山顶房屋，外围为肥沃草地山脚！
  // 直接 return，严禁被后续 hidden procedural slots 或 rawSurfaceHeight 整平逻辑在山体/山顶挖出凹坑！
  if (landmarkFlat?.terraceStage && medium === 'land') {
    const tInfo = evalConcentricTerrace(u, v, landmarkFlat.terraceStage, landmarkFlat.u, landmarkFlat.v);
    return tInfo.inside ? 2.0 + tInfo.band * 5.0 : Math.min(h, 2.2);
  }
  // 火山玄武岩化石台地：地皮自身顺应化石床轮廓自然抬升冷却，化石仿佛直接从火山玄武岩中析出！
  if (landmarkFlat?.fossilStage && medium === 'lava') {
    const fInfo = evalVolcanicFossilCrust(u, v, landmarkFlat.fossilStage, seedNum);
    if (fInfo.crustMask > 0) {
      const plateauH = 2.6;
      const smooth = fInfo.crustMask * fInfo.crustMask * (3 - 2 * fInfo.crustMask);
      h = h * (1 - smooth) + Math.max(h, plateauH) * smooth;
    }
  }
  if (precomputed) {
    for (let i = 0; i < precomputed.foundations.length; i++) {
      const f = precomputed.foundations[i]!;
      const dist = Math.hypot(u - f.u, v - f.v);
      if (dist >= f.rBlend) continue;
      if (dist <= f.rFlat) {
        h = f.baseH;
      } else {
        const t = (dist - f.rFlat) / (f.rBlend - f.rFlat);
        const smooth = t * t * (3 - 2 * t);
        h = f.baseH + (h - f.baseH) * smooth;
      }
    }
  } else {
    for (const sl of slots) {
      const rFlat = FOUNDATION_RADIUS[sl.species];
      if (!rFlat) continue;
      const rBlend = rFlat + 0.075;
      const dist = Math.hypot(u - sl.u, v - sl.v);
      if (dist >= rBlend) continue;
      // 取建筑中心与四周 4 个角点的最低海拔作为整平台基，彻底防止斜坡一角悬空！
      const hc = rawSurfaceHeight(medium, sl.u, sl.v, seedNum, slots, sandOasis);
      const h1 = rawSurfaceHeight(medium, clamp(sl.u - rFlat * 0.7, 0.05, 0.95), sl.v, seedNum, slots, sandOasis);
      const h2 = rawSurfaceHeight(medium, clamp(sl.u + rFlat * 0.7, 0.05, 0.95), sl.v, seedNum, slots, sandOasis);
      const h3 = rawSurfaceHeight(medium, sl.u, clamp(sl.v - rFlat * 0.7, 0.05, 0.95), seedNum, slots, sandOasis);
      const h4 = rawSurfaceHeight(medium, sl.u, clamp(sl.v + rFlat * 0.7, 0.05, 0.95), seedNum, slots, sandOasis);
      const baseH = Math.min(hc, h1, h2, h3, h4);
      if (dist <= rFlat) {
        h = baseH;
      } else {
        const t = (dist - rFlat) / (rBlend - rFlat);
        const smooth = t * t * (3 - 2 * t);
        h = baseH + (h - baseH) * smooth;
      }
    }
  }
  if (landmarkFlat && landmarkFlat.r > 0) {
    // 奇观主景采用 9 点采样（中心+4正交+4对角）2:1 等距菱形整平基台，确保四条底边与四个尖角 100% 严丝合缝贴地，绝不悬空！
    const rFlat = landmarkFlat.r;
    const rBlend = rFlat + 0.11;
    const dist = Math.max(Math.abs(u - landmarkFlat.u), Math.abs(v - landmarkFlat.v));
    if (dist < rBlend) {
      let baseH: number;
      if (precomputed) {
        baseH = precomputed.lmBaseH;
      } else {
        const lu = landmarkFlat.u;
        const lv = landmarkFlat.v;
        const uL = clamp(lu - rFlat, 0.06, 0.94);
        const uR = clamp(lu + rFlat, 0.06, 0.94);
        const vT = clamp(lv - rFlat, 0.06, 0.94);
        const vB = clamp(lv + rFlat, 0.06, 0.94);
        baseH = Math.min(
          rawSurfaceHeight(medium, lu, lv, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uL, lv, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uR, lv, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, lu, vT, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, lu, vB, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uL, vT, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uR, vT, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uL, vB, seedNum, slots, sandOasis),
          rawSurfaceHeight(medium, uR, vB, seedNum, slots, sandOasis),
        );
      }
      if (dist <= rFlat) {
        h = baseH;
      } else {
        const t = (dist - rFlat) / (rBlend - rFlat);
        const smooth = t * t * (3 - 2 * t);
        h = baseH + (h - baseH) * smooth;
      }
    }
  }
  return h;
}

export function projectUV(u: number, v: number): { x: number; y: number; depth: number } {
  const du = u - 0.5;
  const dv = v - 0.5;
  return {
    x: ISO_CX + (du - dv) * ISO_RX,
    y: ISO_CY + (du + dv) * ISO_RY,
    depth: u + v,
  };
}

function sideToXY(side: 0 | 1, t: number, depthFrac: number, blockThick = BLOCK_THICK): { x: number; y: number } {
  const x = side === 0 ? Math.round(ISO_CX - ISO_RX + t * ISO_RX) : Math.round(ISO_CX + t * ISO_RX);
  const yTop = side === 0 ? ISO_CY + t * ISO_RY : ISO_CY + (1 - t) * ISO_RY;
  return { x, y: Math.round(yTop + depthFrac * blockThick) };
}

export const THUMB_SIZE = 48;

export interface TileSurfaceThumb {
  color: Uint32Array;
  height: Uint8Array;
}

const AMBIENCE_WORDS_MAP: Record<ResolvedTileState['ambience'], string> = {
  morning: '晨雾',
  noon: '晴日',
  dusk: '暮色',
  night: '夜灯',
};

export interface LandmarkFlatSpec {
  u: number;
  v: number;
  r: number;
  terraceStage?: number;
  fossilStage?: number;
}

/** 与 2.5D 地皮渲染器共享单一数据源：计算奇观地基整平与地形改造规格 */
export function buildLandmarkFlatSpec(
  meta: LandmarkMeta,
  stage: LandmarkStageSpec,
  anchorUV: { u: number; v: number },
): LandmarkFlatSpec {
  const isTerrace = meta.terrainOverlay === 'rice_terraces';
  const isFossil = meta.terrainOverlay === 'volcanic_fossil_bed';
  return {
    u: anchorUV.u,
    v: anchorUV.v,
    r: isTerrace || isFossil ? 0 : meta.footprintRadius,
    terraceStage: isTerrace ? stage.stage : undefined,
    fossilStage: isFossil ? stage.stage : undefined,
  };
}

/** 与 2.5D 地皮渲染器共享单一数据源：按地貌与地形计算奇观真实落位 (u, v) */
export function computeLandmarkAnchorUV(
  meta: LandmarkMeta,
  medium: MediumType,
  seedNum: number,
): { u: number; v: number } {
  if (medium === 'coast') {
    const wantsShallowWater = meta.id === 'stilt-fishing-village';
    const wantsShoreEdge =
      meta.id === 'harbor-wooden-crane-pier' ||
      meta.id === 'sea-stack-natural-arch' ||
      meta.id === 'hermit-crab-shell-town' ||
      meta.id === 'sea-turtle-lagoon' ||
      meta.id === 'cliffside-tidal-watermill' ||
      meta.id === 'whale-fall-rib-cove' ||
      meta.id === 'mangrove-stilt-houses' ||
      meta.id === 'surf-shack-barrel-wave';
    let bestU = 0.5;
    let bestV = 0.5;
    let bestScore = -1e9;
    for (let gv = 0.28; gv <= 0.72; gv += 0.06) {
      for (let gu = 0.28; gu <= 0.72; gu += 0.06) {
        if (!isInsideFootprint(gu, gv, seedNum, medium)) continue;
        const sd = coastSeaSigned(gu, gv, seedNum);
        const centerBonus = -Math.hypot(gu - 0.5, gv - 0.5) * 1.4;
        const score = wantsShallowWater
          ? -Math.abs(sd - 0.06) * 4.0 + centerBonus
          : wantsShoreEdge
            ? -Math.abs(sd + 0.01) * 10.0 + centerBonus
            : (sd < -0.14 ? 2.5 : -Math.abs(sd + 0.18) * 9.0) + centerBonus;
        if (score > bestScore) {
          bestScore = score;
          bestU = gu;
          bestV = gv;
        }
      }
    }
    return { u: bestU, v: bestV };
  }
  if (meta.terrainOverlay === 'rice_terraces') {
    return computeTerracePeakUV(seedNum);
  }
  if (!meta.terrainOverlay) {
    const jitter = meta.anchorJitter ?? (meta.category === 'nature' ? 0.08 : 0.055);
    if (jitter > 0) {
      const rng = createRng(seedNum ^ 0x51a7b3d1);
      for (let attempt = 0; attempt < 8; attempt++) {
        const cu = clamp(0.5 + (rng() * 2 - 1) * jitter, 0.36, 0.64);
        const cv = clamp(0.5 + (rng() * 2 - 1) * jitter, 0.36, 0.64);
        if (isInsideFootprint(cu, cv, seedNum, medium)) {
          return { u: cu, v: cv };
        }
      }
    }
  }
  return { u: 0.5, v: 0.5 };
}

/**
 * 为指定地皮实时生成 48×48 像素地形贴图 + 高度图：
 * - 严格锁定 2.5D 地皮自身的 MEDIUM_REGISTRY 母色板（top[0..2]）与真实 surfaceHeight 坡面明暗，
 *   确保 3D 星球外观与点进去看到的 2.5D 地皮色调、地貌起伏、海岸线/梯田/绿洲 100% 表里一致；
 * - 通过每块地皮独立的 TerrainDNA 山脊/沙丘走向、坡面受光与轻度时段色偏自然呈现个体差异，绝不凭空造色。
 */
export function renderTileSurfaceThumbnail(
  state: ResolvedTileState,
  options?: {
    effectiveOasis?: SandOasisLayout | null;
    landmarkFlat?: LandmarkFlatSpec | null;
  },
): TileSurfaceThumb {
  const color = new Uint32Array(THUMB_SIZE * THUMB_SIZE);
  const height = new Uint8Array(THUMB_SIZE * THUMB_SIZE);
  const m = MEDIUM_REGISTRY[state.medium];
  const seedNum = hashString(state.tileSeed);
  const sandOasis =
    options && 'effectiveOasis' in options
      ? (options.effectiveOasis ?? null)
      : state.medium === 'sand' && state.hasOasis
        ? getSandOasisLayout(state.tileSeed)
        : null;
  const lmFlat = options?.landmarkFlat ?? null;
  const terraceStage = lmFlat?.terraceStage ?? 0;

  const ambTint = hex(AMBIENCE_REGISTRY[state.ambience].tint);
  const ambAmt = state.ambience === 'noon' ? 0.03 : 0.12;
  const topA = hex(m.top[0]);
  const topB = hex(m.top[1]);
  const topC = hex(m.top[2]);

  // 单遍预计算 48×48 地形高度图（2×2 步进精确采样 + 邻域复用，砍掉 75% 重复高度场噪声且 3D 球面肉眼零差异）
  const hGrid = new Float32Array(THUMB_SIZE * THUMB_SIZE);
  if (state.isLit) {
    const heightCtx = buildHeightCtx(state.medium, seedNum, state.activeSlots, sandOasis, lmFlat);
    const exactAll = terraceStage > 0;
    for (let py = 0; py < THUMB_SIZE; py++) {
      const v = (py + 0.5) / THUMB_SIZE;
      const row = py * THUMB_SIZE;
      const evenY = (py & 1) === 0;
      for (let px = 0; px < THUMB_SIZE; px++) {
        if (exactAll || (evenY && (px & 1) === 0)) {
          const u = (px + 0.5) / THUMB_SIZE;
          hGrid[row + px] = surfaceHeight(state.medium, u, v, seedNum, state.activeSlots, sandOasis, lmFlat, heightCtx);
        } else {
          hGrid[row + px] = hGrid[(py & ~1) * THUMB_SIZE + (px & ~1)]!;
        }
      }
    }
  }

  for (let py = 0; py < THUMB_SIZE; py++) {
    const v = (py + 0.5) / THUMB_SIZE;
    const row = py * THUMB_SIZE;
    const nextRow = Math.min(THUMB_SIZE - 1, py + 1) * THUMB_SIZE;
    for (let px = 0; px < THUMB_SIZE; px++) {
      const u = (px + 0.5) / THUMB_SIZE;
      const idx = row + px;
      const hVal = hGrid[idx]!;
      const turfN = fbm2(u * 4.2 + 3.1, v * 4.2 + 1.7, seedNum + 88);

      let col: RGB;
      if (!state.isLit) {
        col = mix(hex(m.sleep), topA, 0.14 + turfN * 0.1);
      } else if (state.medium === 'land' && terraceStage > 0) {
        const cur = evalConcentricTerrace(u, v, terraceStage, lmFlat?.u ?? 0.5, lmFlat?.v ?? 0.5);
        col = cur.inside ? (cur.band === cur.totalBands ? topA : cur.band % 2 === 0 ? topB : hex('#5ba3a8')) : topA;
      } else if (state.medium === 'coast') {
        const sd = coastSeaSigned(u, v, seedNum);
        col = sd < -0.09 ? topA : sd < 0 ? topB : sd < 0.04 ? mix(topC, [235, 248, 252], 0.45) : topC;
      } else if (state.medium === 'lava') {
        const lv = warpedFbm2(u * 3.6, v * 3.6, seedNum);
        col = lv > 0.65 ? hex('#fff099') : lv > 0.58 ? hex('#f57424') : lv > 0.52 ? hex('#9e2518') : topA;
      } else if (state.medium === 'water' && hVal > 0.5) {
        col = hVal > 4.5 ? hex('#6c9e52') : hVal > 2 ? PALETTES.sandB[2]! : hex('#bce8f5');
      } else if (state.medium === 'starlight') {
        // 严格沿用液态星光母色板（蓝紫星海 + 柔和涟漪微光 + 稀疏星点）
        const ripple = warpedFbm2(u * 3.2, v * 3.2, seedNum + 37);
        col = ripple > 0.62 ? topB : ripple < 0.36 ? topC : topA;
        if (valueNoise2(px, py, seedNum + 131) > 0.985) {
          col = mix(topB, [245, 248, 255], 0.72);
        }
      } else {
        // 陆地 / 流沙 / 冰海 / 毒沼 / 纯水域：严格使用对应地貌 3 阶母色板 + 自然拼布纹理
        col = turfN > 0.58 ? topB : turfN < 0.38 ? topC : topA;
      }

      if (sandOasis && sandOasisNormDist(sandOasis, u, v, 0) < 1.0) {
        col = hex('#4cb5cf');
      }

      // 与 2.5D 地皮 bakeBlockBase 同步：按真实地形高度坡度赋予左上受光 / 右下背阴立体起伏感
      if (state.isLit && state.medium !== 'lava') {
        const hu = hGrid[row + Math.min(THUMB_SIZE - 1, px + 1)]!;
        const hv = hGrid[nextRow + px]!;
        const slopeLight = clamp((hVal - hu) * 0.09 + (hVal - hv) * 0.08, -0.18, 0.2);
        col = [
          clamp(col[0] * (1 + slopeLight), 0, 255),
          clamp(col[1] * (1 + slopeLight), 0, 255),
          clamp(col[2] * (1 + slopeLight), 0, 255),
        ];
        col = mix(col, ambTint, ambAmt);
      }

      color[idx] = pack(col);
      height[idx] = clamp(Math.round((hVal / 16) * 210), 0, 255);
    }
  }

  return { color, height };
}

/**
 * 将奇观高清位图提取为「无描边真 3D 体素微缩模型」（供 PlanetRenderer 在 3D 局部坐标系 (T1, T2, N) 中立体渲染）：
 * - 彻底去除 2D 黑边卡通贴纸感，保留干净建筑主体与发光窗灯；
 * - 渲染时赋予真实 3D 厚度与地表色融合，真正“长”在星球表面。
 */
export function buildPlanetMiniatureSprite(
  bitmap: DecodedLandmarkBitmap,
  richness: number,
): PlanetMiniatureSprite | null {
  if (!bitmap.pixels.length) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of bitmap.pixels) {
    if (p.dx < minX) minX = p.dx;
    if (p.dx > maxX) maxX = p.dx;
    if (p.dy < minY) minY = p.dy;
    if (p.dy > maxY) maxY = p.dy;
  }
  const spanX = Math.max(1, maxX - minX + 1);
  const spanY = Math.max(1, maxY - minY + 1);
  // 1×1 精细像素微 3D 体素尺寸：13..19px，精致清晰、无马赛克、无黑框贴纸感
  const targetMax = Math.round(13 + clamp(richness, 0, 1) * 6);
  const scale = Math.min(targetMax / spanX, targetMax / spanY, 0.28);
  const width = Math.max(7, Math.round(spanX * scale));
  const height = Math.max(7, Math.round(spanY * scale));

  const color = new Uint32Array(width * height);
  const emissive = new Uint8Array(width * height);
  const scoreBuf = new Float32Array(width * height).fill(-1e9);

  for (const p of bitmap.pixels) {
    const tx = Math.min(width - 1, Math.floor(((p.dx - minX) / spanX) * width));
    const ty = Math.min(height - 1, Math.floor(((p.dy - minY) / spanY) * height));
    const idx = ty * width + tx;
    const [r, g, b] = p.rgb;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    const luma = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    // 剔除极暗外轮廓黑像素，彻底告别卡通黑框贴纸感
    if (luma < 0.13 && !p.emissive) continue;
    const score = (p.emissive ? 1000 : 0) + sat * 100 + luma * 50 + (p.dy - minY) * 0.12;
    if (score >= scoreBuf[idx]!) {
      scoreBuf[idx] = score;
      color[idx] = pack(p.rgb);
      emissive[idx] = p.emissive ? 1 : 0;
    }
  }

  return {
    width,
    height,
    anchorX: Math.floor(width / 2),
    anchorY: height - 1,
    color,
    emissive,
  };
}

export interface PlanetTileVisualResult {
  thumb: TileSurfaceThumb;
  miniature: PlanetMiniatureSprite | null;
  /** 奇观在当前地皮上的真实锚点 (u, v) 与水平镜像标记，与 2.5D 地皮 100% 对齐 */
  miniatureAnchor?: { u: number; v: number; flipX: boolean } | null;
  /** 对齐后的真实奇观展示名（如「晴日沙漠马戏大帐篷」），彻底消除内外名称不一致 */
  displayTitle: string;
  /** 实际挂载的奇观名称（未挂载时为 null） */
  landmarkName: string | null;
  glowAnchors: Array<{
    u: number;
    v: number;
    baseCol: RGB;
    tipCol: RGB;
    emissiveTip: boolean;
    height: number;
    radius: number;
  }>;
}

const MAX_TILE_VISUAL_CACHE = 160;
const TILE_VISUAL_CACHE = new Map<string, PlanetTileVisualResult>();

function readTileVisualCache(key: string): PlanetTileVisualResult | null {
  const hit = TILE_VISUAL_CACHE.get(key);
  if (!hit) return null;
  TILE_VISUAL_CACHE.delete(key);
  TILE_VISUAL_CACHE.set(key, hit);
  return hit;
}

function writeTileVisualCache(key: string, val: PlanetTileVisualResult): PlanetTileVisualResult {
  if (TILE_VISUAL_CACHE.size >= MAX_TILE_VISUAL_CACHE) {
    const oldest = TILE_VISUAL_CACHE.keys().next().value;
    if (oldest) TILE_VISUAL_CACHE.delete(oldest);
  }
  TILE_VISUAL_CACHE.set(key, val);
  return val;
}

export function resolvePlanetTileVisual(
  state: ResolvedTileState,
  options?: {
    persistedLandmarkId?: string | null;
    landmarkOverride?: string | null;
    stageOverride?: 1 | 2 | 3 | 4 | null;
  },
): PlanetTileVisualResult {
  if (!state.isLit) {
    const sleepKey = `sleep:${state.tileSeed}:${state.medium}:${state.ambience}`;
    const cachedSleep = readTileVisualCache(sleepKey);
    if (cachedSleep) return cachedSleep;
    return writeTileVisualCache(sleepKey, {
      thumb: renderTileSurfaceThumbnail(state, { effectiveOasis: null, landmarkFlat: null }),
      miniature: null,
      miniatureAnchor: null,
      displayTitle: state.title,
      landmarkName: null,
      glowAnchors: [],
    });
  }
  const seedNum = hashString(state.tileSeed);
  const reg = landmarkStore.getRegistry();
  const picked = reg
    ? selectLandmarkForTile(
        reg,
        state.medium,
        state.tileSeed,
        options?.landmarkOverride ?? 'auto',
        { persistedId: options?.persistedLandmarkId ?? null },
      )
    : null;
  const stage = picked ? pickLandmarkStage(picked, state.richness, options?.stageOverride ?? null) : null;
  const bmp = picked && stage ? landmarkStore.getBitmap(stage.src, picked.anchorX, picked.anchorY) : null;

  const cacheKey = `${state.tileSeed}|${state.medium}|${state.ambience}|${state.richness.toFixed(2)}|${state.hasOasis ? 1 : 0}|${state.hiddenDiscovery ?? ''}|${picked?.id ?? 'none'}|${stage?.stage ?? 0}|${bmp ? bmp.src : 'nobmp'}`;
  const cached = readTileVisualCache(cacheKey);
  if (cached) return cached;

  let miniature: PlanetMiniatureSprite | null = null;
  let miniatureAnchor: { u: number; v: number; flipX: boolean } | null = null;
  let landmarkFlat: LandmarkFlatSpec | null = null;
  let hasMountedLandmark = false;
  let landmarkName: string | null = null;
  const glowAnchors: PlanetTileVisualResult['glowAnchors'] = [];

  if (picked && stage) {
    hasMountedLandmark = true;
    landmarkName = picked.name;
    const anchorUV = computeLandmarkAnchorUV(picked, state.medium, seedNum);
    const flipX = Boolean(picked.allowFlip) && ((hashString(`${state.tileSeed}:lmFlip`) & 1) === 1);
    miniatureAnchor = { u: anchorUV.u, v: anchorUV.v, flipX };
    landmarkFlat = buildLandmarkFlatSpec(picked, stage, anchorUV);

    if (bmp) {
      miniature = buildPlanetMiniatureSprite(bmp, state.richness);
    }

    // 将避开主奇观占位半径的真实周边配件（树/岩/灯笼等，最多 3 处）同步映射到 3D 星球地皮上！
    const avoidR = Math.max(0.14, picked.footprintRadius * 0.95);
    for (const sl of state.activeSlots) {
      if (sl.role === 'tuft' || sl.role === 'building' || sl.role === 'landmark') continue;
      if (Math.hypot(sl.u - anchorUV.u, sl.v - anchorUV.v) < avoidR) continue;
      const propStyle: { baseCol: RGB; tipCol: RGB; emissiveTip: boolean; height: number } | null =
        sl.species === 'sakura'
          ? { baseCol: PALETTES.bark[1]!, tipCol: PALETTES.sakura[3]!, emissiveTip: false, height: 3 }
          : sl.species === 'oak' || sl.species === 'pine' || sl.species === 'maple' || sl.species === 'palm'
            ? { baseCol: PALETTES.bark[1]!, tipCol: PALETTES.oak[3]!, emissiveTip: false, height: 3 }
            : sl.species === 'cactus'
              ? { baseCol: hex('#3f7a44'), tipCol: hex('#68b058'), emissiveTip: false, height: 3 }
              : sl.species === 'stoneLantern' || sl.species === 'buoy' || sl.species === 'fireCrystal' || sl.species === 'starCrystal'
                ? { baseCol: hex('#6e707d'), tipCol: hex('#ffe68a'), emissiveTip: true, height: 3 }
                : sl.species === 'iceberg' || sl.species === 'iceSpire'
                  ? { baseCol: PALETTES.iceCrys[2]!, tipCol: hex('#e8faff'), emissiveTip: false, height: 3 }
                  : sl.species === 'giantShroom'
                    ? { baseCol: hex('#4f3668'), tipCol: hex('#cf8bf5'), emissiveTip: true, height: 3 }
                    : null;
      if (propStyle) {
        glowAnchors.push({ u: sl.u, v: sl.v, ...propStyle, radius: 1 });
        if (glowAnchors.length >= 3) break;
      }
    }
  }

  // 与 2.5D 地皮渲染 100% 同步：挂载了奇观的流沙地皮绝不再画随机蓝水坑！
  const effectiveOasis = hasMountedLandmark
    ? null
    : state.medium === 'sand' && state.hasOasis
      ? getSandOasisLayout(state.tileSeed)
      : null;

  const thumb = renderTileSurfaceThumbnail(state, { effectiveOasis, landmarkFlat });
  const displayTitle = landmarkName ? landmarkName : state.title.replace(/^「|」$/g, '');

  return writeTileVisualCache(cacheKey, {
    thumb,
    miniature,
    miniatureAnchor,
    displayTitle,
    landmarkName,
    glowAnchors,
  });
}

interface BakedBaseCacheEntry {
  bakedBase: Uint32Array;
  topSurfaceMask: Uint8Array;
  animCells: AnimatedCell[];
  surfaceRim: SurfaceRimPixel[];
}

interface SurfaceRimPixel {
  index: number;
  turn: number;
}

const MAX_BAKED_BASE_CACHE = 24;
const BAKED_BASE_CACHE = new Map<string, BakedBaseCacheEntry>();

const WATER_CAUSTIC_PACKED = pack([192, 234, 248]);
const LAVA_PULSE_PACKED = pack([255, 242, 165]);

/**
 * 产品级 2.5D 深层剖面生态箱渲染器（分层离屏缓存）
 */
export class DioramaRenderer {
  private bakedBase = new Uint32Array(DIORAMA_W * DIORAMA_H);
  /** 顶面有效地形像素掩码（1=顶面地表，0=天空或侧面剖面），确保所有接触阴影绝不悬空、绝不溢出崖壁！ */
  private topSurfaceMask = new Uint8Array(DIORAMA_W * DIORAMA_H);
  private frameBuf = new Uint32Array(DIORAMA_W * DIORAMA_H);
  private animCells: AnimatedCell[] = [];
  private surfaceRim: SurfaceRimPixel[] = [];
  private sprites: PixelSprite[] = [];
  private piles = new Map<string, { c: number; expireAt: number; maxLife: number }>();
  private particles: Array<{ x: number; y: number; gy: number; vx: number; vy: number; c: number; f: number }> = [];
  private fxParticles: FxParticle[] = [];
  private fish: Fish[] = [];
  private jellies: Jellyfish[] = [];
  private subBeasts: SubBeast[] = [];
  private bubbles: Bubble[] = [];
  private embers: Ember[] = [];
  private waveCrests: WaveCrest[] = [];
  private starPoints: StarPoint[] = [];
  private edgeDrips: EdgeDrip[] = [];
  private sandVortex: SandVortex | null = null;
  private tumbleweeds: Tumbleweed[] = [];
  private swampLurkers: SwampLurker[] = [];
  private setPiece: SetPieceCamp | null = null;
  private birds: Array<{ x: number; y: number; v: number; ph: number }> = [];
  private fireflies: Array<{ x: number; y: number; ph: number; s: number }> = [];
  private state: ResolvedTileState | null = null;
  private sandOasis: SandOasisLayout | null = null;
  private robot = new CompanionRobot();
  private robotObstacles: RobotObstacle[] = [];
  private showGrid = true;
  /** 戴森球式新建筑全息蓝图扫描实体化进度：key 为 species@bx,by，值为开始时间戳 */
  private holoScans = new Map<string, number>();
  private curTime = 0;
  private enableLandmarks: boolean;
  private landmarkOverride: string | null = 'auto';
  private landmarkStageOverride: 1 | 2 | 3 | 4 | null = null;
  private persistedLandmarkId: string | null = null;
  private activeLandmark: { meta: LandmarkMeta; stage: LandmarkStageSpec; u: number; v: number; flipX: boolean } | null = null;
  /** 原生多帧精灵动画缓冲（如风车/水车/齿轮/表针的 4 帧原生像素图，零假贴片！） */
  private landmarkFrameSprites: PixelSprite[] = [];
  private landmarkFrameFps = 4;
  private awaitingLandmarkAssets = true;
  private unsubLandmarks: (() => void) | null = null;

  constructor(options?: { enableLandmarks?: boolean }) {
    this.enableLandmarks = options?.enableLandmarks ?? true;
    if (this.enableLandmarks) {
      this.unsubLandmarks = landmarkStore.subscribe(() => {
        // 仅当本块地皮仍有待解码的奇观主图/帧动画/散件时才响应，彻底免疫其他 29 块地皮 PNG 加载引发的无效重算！
        if (this.state && this.awaitingLandmarkAssets) {
          this.rebuildSprites(false, new Set());
        }
      });
    }
  }

  public dispose(): void {
    this.unsubLandmarks?.();
    this.unsubLandmarks = null;
  }

  public setLandmarkConfig(
    overrideId: string | null,
    stageOverride: 1 | 2 | 3 | 4 | null = null,
    persistedLandmarkId: string | null = null,
  ): void {
    const changed =
      this.landmarkOverride !== overrideId ||
      this.landmarkStageOverride !== stageOverride ||
      this.persistedLandmarkId !== persistedLandmarkId;
    this.landmarkOverride = overrideId;
    this.landmarkStageOverride = stageOverride;
    this.persistedLandmarkId = persistedLandmarkId;
    if (changed && this.state) {
      this.rebuildSprites(true, new Set());
    }
  }

  public getActiveLandmarkInfo(): { meta: LandmarkMeta; stage: LandmarkStageSpec } | null {
    return this.activeLandmark ? { meta: this.activeLandmark.meta, stage: this.activeLandmark.stage } : null;
  }

  public setShowGrid(show: boolean): void {
    if (this.showGrid === show) return;
    this.showGrid = show;
    if (this.state) {
      const amb = AMBIENCE_REGISTRY[this.state.ambience];
      const tint = hex(amb.tint);
      const ambTone = (c: RGB) => mix(c, tint, amb.tintAmount);
      this.bakedBase.fill(0);
      this.animCells = [];
      this.bakeBlockBase(this.state.medium, ambTone, hashString(this.state.tileSeed), this.state.richness, this.sandOasis);
    }
  }

  public setRobotActionPreview(mode: RobotAnimRow | 'dive' | null): void {
    this.robot.forcedMode = mode;
    this.robot.particles = [];
    if (mode === 'dive') {
      if (this.state) this.robot.enterSubsurface(this.state.medium);
    } else if (mode !== null) {
      this.robot.inSubsurface = false;
      this.robot.u = 0.52;
      this.robot.v = 0.58;
      this.robot.facing = 1;
    } else if (this.state) {
      this.robot.inSubsurface = false;
    }
  }

  private pendingRocketLand: { dirX: number; dirY: number } | null = null;
  private hideRobot = false;

  public setHideRobot(hide: boolean): void {
    this.hideRobot = hide;
  }

  public launchRobotRocket(dirX: number, dirY: number): void {
    this.robot.startRocketLaunch(dirX, dirY);
    this.pendingRocketLand = { dirX, dirY };
  }

  public startFishing(): void {
    this.robot.requestFishing();
  }

  public getRobotCoachPose() {
    const { screenX, screenY, form, facing } = this.robot;
    return { x: screenX, y: screenY, form, facing };
  }

  public getRobotForm(): RobotBiomeForm {
    return this.robot.form;
  }

  private getLandmarkFlat(): LandmarkFlatSpec | null {
    if (!this.activeLandmark) return null;
    return buildLandmarkFlatSpec(
      this.activeLandmark.meta,
      this.activeLandmark.stage,
      { u: this.activeLandmark.u, v: this.activeLandmark.v },
    );
  }

  private resolveLandmarkAnchorUV(meta: LandmarkMeta, medium: MediumType, seedNum: number): { u: number; v: number } {
    return computeLandmarkAnchorUV(meta, medium, seedNum);
  }

  private rebuildSprites(sameTileTokenChanged: boolean, prevSlotIds: Set<number>, forceRebakeBase = false): void {
    const state = this.state;
    if (!state) return;
    const amb = AMBIENCE_REGISTRY[state.ambience];
    const tint = hex(amb.tint);
    const ambTone = (c: RGB) => mix(c, tint, amb.tintAmount);
    const seedNum = hashString(state.tileSeed);

    // 尝试从解耦的「主景奇观美术库」解析 C 位奇观
    let mountedLandmarkSprite: PixelSprite | null = null;
    const prevLandmarkKey = this.activeLandmark
      ? `${this.activeLandmark.meta.id}:s${this.activeLandmark.stage.stage}`
      : null;
    const hadLandmark = this.activeLandmark !== null;
    this.activeLandmark = null;

    let pendingMeta: LandmarkMeta | null = null;
    let pendingStage: LandmarkStageSpec | null = null;
    let pendingBitmap: ReturnType<typeof landmarkStore.getBitmap> = null;
    let missingAnyAsset = false;
    if (this.enableLandmarks && state.isLit) {
      void landmarkStore.ensureRegistry();
      const reg = landmarkStore.getRegistry();
      if (!reg) {
        missingAnyAsset = true;
      } else {
        const meta = selectLandmarkForTile(
          reg,
          state.medium,
          state.tileSeed,
          this.landmarkOverride,
          { persistedId: this.persistedLandmarkId },
        );
        if (meta) {
          const stage = pickLandmarkStage(meta, state.richness, this.landmarkStageOverride);
          const bitmap = landmarkStore.getBitmap(stage.src, meta.anchorX, meta.anchorY);
          if (bitmap) {
            pendingMeta = meta;
            pendingStage = stage;
            pendingBitmap = bitmap;
            const anchorUV = this.resolveLandmarkAnchorUV(meta, state.medium, seedNum);
            const flipX = Boolean(meta.allowFlip) && ((hashString(`${state.tileSeed}:lmFlip`) & 1) === 1);
            this.activeLandmark = { meta, stage, u: anchorUV.u, v: anchorUV.v, flipX };
          } else {
            missingAnyAsset = true;
          }
        }
      }
    }

    // 奇观挂载或切换时，统一只烘焙 1 次底盘（彻底消除 loadState + rebuildSprites 同步烘焙两遍的浪费！）
    const hasLandmarkNow = this.activeLandmark !== null;
    const effectiveOasis = hasLandmarkNow ? null : (state.medium === 'sand' && state.hasOasis ? getSandOasisLayout(state.tileSeed) : null);
    this.sandOasis = effectiveOasis;
    if (forceRebakeBase || hadLandmark !== hasLandmarkNow || hasLandmarkNow) {
      this.bakedBase.fill(0);
      this.animCells = [];
      this.bakeBlockBase(state.medium, ambTone, seedNum, state.richness, effectiveOasis);
    }

    const lmFlat = this.getLandmarkFlat();
    this.landmarkFrameSprites = [];
    this.landmarkFrameFps = 4;
    if (pendingMeta && pendingStage && pendingBitmap && this.activeLandmark) {
      const lu = this.activeLandmark.u;
      const lv = this.activeLandmark.v;
      const pos = projectUV(lu, lv);
      const elev = Math.round(surfaceHeight(state.medium, lu, lv, seedNum, state.activeSlots, effectiveOasis, lmFlat));
      const bx = Math.round(pos.x);
      // 奇观锚点对齐 2:1 等距底面中心，下沉 1px 严密扎根进已整平的沙丘台基
      const by = Math.round(pos.y - elev) + 1;
      mountedLandmarkSprite = buildLandmarkPixelSprite(
        pendingMeta,
        pendingStage,
        pendingBitmap,
        bx,
        by,
        pos.depth,
        ambTone,
        { flipX: this.activeLandmark.flipX },
      );
      if (pendingStage.frames && pendingStage.frames.length > 1) {
        this.landmarkFrameFps = pendingStage.fps ?? 4;
        const builtFrames: PixelSprite[] = [];
        for (const fSrc of pendingStage.frames) {
          const fBmp = landmarkStore.getBitmap(fSrc, pendingMeta.anchorX, pendingMeta.anchorY);
          if (fBmp) {
            builtFrames.push(
              buildLandmarkPixelSprite(pendingMeta, pendingStage, fBmp, bx, by, pos.depth, ambTone, {
                flipX: this.activeLandmark.flipX,
              }),
            );
          }
        }
        if (builtFrames.length === pendingStage.frames.length) {
          this.landmarkFrameSprites = builtFrames;
        } else {
          missingAnyAsset = true;
        }
      }
      const curLandmarkKey = `${pendingMeta.id}:s${pendingStage.stage}`;
      if (sameTileTokenChanged && prevLandmarkKey !== curLandmarkKey) {
        this.holoScans.set(`${mountedLandmarkSprite.species}@${bx},${by}`, this.curTime);
        // 升级破土瞬间从底座轻盈绽放暖金/星辉像素星尘，替代生硬蓝光扫描
        const sparkCols = [pack([255, 236, 152]), pack([255, 248, 214]), pack([176, 242, 178])];
        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2 + (k % 3) * 0.18;
          const dist = 10 + (k % 4) * 7;
          this.fxParticles.push({
            x: bx + Math.cos(ang) * dist,
            y: by - 4 + Math.sin(ang) * dist * 0.45,
            vx: Math.cos(ang) * (0.18 + (k % 3) * 0.08),
            vy: -(0.45 + (k % 4) * 0.16),
            life: 0,
            maxLife: 24 + (k % 4) * 6,
            c: sparkCols[k % sparkCols.length]!,
            gravity: -0.008,
            shape: k % 3 === 0 ? 'star' : 'px',
            wobble: 0.25,
            phase: k * 0.7,
          });
        }
      }
    }

    const activeLm = this.activeLandmark;
    const builtSprites: PixelSprite[] = [];
    const obstacles: RobotObstacle[] = [];
    for (const slot of state.activeSlots) {
      const hasFoundation = Boolean(FOUNDATION_RADIUS[slot.species]);
      const su = hasFoundation ? clamp(slot.u, 0.17, 0.78) : slot.u;
      const sv = hasFoundation ? clamp(slot.v, 0.17, 0.78) : slot.v;
      if (activeLm) {
        // 当外部 C 位奇观挂载时，自动清空中心区、镜头前向遮挡区与重复程序化建筑，仅保留外围自然生态陪衬！
        if (slot.role === 'hero' || slot.role === 'landmark') continue;
        if (FOUNDATION_RADIUS[slot.species]) continue;
        // 梯田水化模式：水田内不长违和的灰石柱/零散建筑，仅在远离山顶的外围山脚保留自然樱花/乔木！
        if (activeLm.meta.terrainOverlay === 'rice_terraces') {
          const dPeak = Math.hypot(su - activeLm.u, sv - activeLm.v);
          if (dPeak < 0.38) continue;
          if (!['oak', 'sakura', 'maple', 'pine', 'bamboo'].includes(slot.species)) continue;
        }
        const du = su - activeLm.u;
        const dv = sv - activeLm.v;
        const dist = Math.hypot(du, dv);
        if (dist < activeLm.meta.footprintRadius * 1.22) continue;
        // 前方镜头视锥净空：防止随机高树/枯木挡住 C 位奇观正面（等距前方为 du+dv > 0）
        if (du + dv > 0.04 && dist < activeLm.meta.footprintRadius * 1.65) continue;
      }
      const pos = projectUV(su, sv);
      const elev = Math.round(surfaceHeight(state.medium, su, sv, seedNum, state.activeSlots, effectiveOasis, lmFlat));
      const bx = Math.round(pos.x);
      // 大型建筑与地标向下沉降嵌入地基 2px，配合 2:1 等距 V 底与嵌入式基座脚彻底扎根地表
      const sinkPx = hasFoundation ? 2 : 0;
      const by = Math.round(pos.y - elev) + sinkPx;
      const sp = buildSpriteFromSlot(slot, bx, by, pos.depth, ambTone);
      if (activeLm && sp.kind === 'building') continue;
      if (sameTileTokenChanged && sp.kind === 'building' && !prevSlotIds.has(slot.id)) {
        this.holoScans.set(`${sp.species}@${bx},${by}`, this.curTime);
      }
      builtSprites.push(sp);
      if (sp.kind !== 'tuft' && slot.species !== 'bigTreeIsland' && slot.species !== 'irregularIsland') {
        obstacles.push({ u: su, v: sv, r: FOUNDATION_RADIUS[slot.species] ?? (sp.kind === 'building' ? 0.09 : 0.045) });
      }
    }

    if (mountedLandmarkSprite) {
      builtSprites.push(mountedLandmarkSprite);
      if (activeLm && activeLm.meta.waterLayer !== 'submerged') {
        obstacles.push({ u: activeLm.u, v: activeLm.v, r: activeLm.meta.footprintRadius });
      }
    }

    // 进阶模块化随机散件（scatterProps）：按 tileSeed 预分配固定坐标（严格遵守生长位置锁定不变量），
    // 在整块地皮上独立随机摆布并参与真实 2.5D 深度排序与水下折射！
    if (pendingMeta && pendingStage && this.activeLandmark && pendingMeta.scatterProps && pendingMeta.scatterProps.length > 0) {
      const scatterRng = createRng(hashString(`${state.tileSeed}:scatter:${pendingMeta.id}`));
      const placedUV: Array<{ u: number; v: number }> = [];
      const heroClearR = Math.max(0.16, pendingMeta.footprintRadius * 0.72);
      for (const prop of pendingMeta.scatterProps) {
        const count =
          prop.countMin + Math.floor(scatterRng() * Math.max(1, prop.countMax - prop.countMin + 1));
        const propBitmap = landmarkStore.getBitmap(prop.src, prop.anchorX, prop.anchorY);
        if (!propBitmap && pendingStage.stage >= prop.minStage) missingAnyAsset = true;
        for (let k = 0; k < count; k++) {
          let chosenU: number | null = null;
          let chosenV: number | null = null;
          const propFlip = scatterRng() < 0.5;
          for (let tries = 0; tries < 24; tries++) {
            const cu = 0.16 + scatterRng() * 0.68;
            const cv = 0.16 + scatterRng() * 0.68;
            if (!isInsideFootprint(cu, cv, seedNum, state.medium)) continue;
            if (Math.hypot(cu - this.activeLandmark.u, cv - this.activeLandmark.v) < heroClearR) continue;
            if (placedUV.some((p) => Math.hypot(cu - p.u, cv - p.v) < 0.115)) continue;
            if (state.medium === 'coast') {
              const sd = coastSeaSigned(cu, cv, seedNum);
              if (prop.inheritWaterLayer ? sd < 0.02 : sd > -0.04) continue;
            }
            chosenU = cu;
            chosenV = cv;
            break;
          }
          if (chosenU === null || chosenV === null) continue;
          placedUV.push({ u: chosenU, v: chosenV });
          if (pendingStage.stage < prop.minStage || !propBitmap) continue;
          const pPos = projectUV(chosenU, chosenV);
          const pElev = Math.round(surfaceHeight(state.medium, chosenU, chosenV, seedNum, state.activeSlots, effectiveOasis, lmFlat));
          const pbx = Math.round(pPos.x);
          const pby = Math.round(pPos.y - pElev) + 1;
          const waterTag =
            prop.inheritWaterLayer && pendingMeta.waterLayer && pendingMeta.waterLayer !== 'surface'
              ? pendingMeta.waterLayer
              : 'surface';
          const propSprite = buildLandmarkPixelSprite(
            pendingMeta,
            pendingStage,
            propBitmap,
            pbx,
            pby,
            pPos.depth,
            ambTone,
            {
              flipX: propFlip,
              speciesOverride: `landmark_prop:${pendingMeta.id}:${prop.id}:${k}:${waterTag}`,
              flexOverride: prop.flex ?? (pendingMeta.category === 'nature' ? 0.38 : 0.08),
            },
          );
          builtSprites.push(propSprite);
          if (waterTag !== 'submerged') obstacles.push({ u: chosenU, v: chosenV, r: 0.04 });
        }
      }
    }

    builtSprites.sort((a, b) => a.depth - b.depth);
    this.sprites = builtSprites;
    this.robotObstacles = obstacles;
    this.awaitingLandmarkAssets = missingAnyAsset;
  }

  public loadState(state: ResolvedTileState): void {
    const prev = this.state;
    const sameTileTokenChanged =
      prev !== null &&
      prev.tileSeed === state.tileSeed &&
      prev.medium === state.medium &&
      state.tokens !== prev.tokens;
    this.state = state;
    this.piles.clear();
    this.particles = [];
    this.fxParticles = [];
    // 1. 准备基础参数（底盘烘焙统一交由下方 rebuildSprites 执行 1 遍，避免同步重烘两遍！）
    const amb = AMBIENCE_REGISTRY[state.ambience];
    const seedNum = hashString(state.tileSeed);

    // 陪伴小机器人同步：同一块地皮拖动 Token 变化时立刻奔赴最新生长的地标施工挥锤；
    // 若刚从邻地以火箭发射切换而来，则在高空以火箭形态反推着陆！
    if (sameTileTokenChanged && state.isLit) {
      const target =
        [...state.activeSlots].reverse().find((s) => s.role === 'hero' || s.role === 'landmark') ??
        [...state.activeSlots].reverse().find((s) => s.role !== 'tuft');
      if (target) this.robot.dispatchWorkOrder(target);
    } else if (!prev || prev.tileSeed !== state.tileSeed || prev.medium !== state.medium) {
      this.robot.resetForTile(state);
      if (this.pendingRocketLand && state.isLit) {
        const { dirX, dirY } = this.pendingRocketLand;
        this.pendingRocketLand = null;
        this.robot.startRocketLand(dirX, dirY);
      }
    }

    // 2. 一次性烘焙地基并构建按等距深度排序的精灵对象（按所在坐标的真实体素海拔精准落位，并对新解锁建筑触发全息蓝图扫描！）
    const prevSlotIds = new Set(prev && prev.tileSeed === state.tileSeed ? prev.activeSlots.map((s) => s.id) : []);
    if (!prev || prev.tileSeed !== state.tileSeed || prev.medium !== state.medium) {
      this.holoScans.clear();
    }
    this.rebuildSprites(sameTileTokenChanged, prevSlotIds, true);
    const sandOasis = this.sandOasis;

    // 3. 初始化深层剖面动态生物与环境粒子
    const rng = createRng(seedNum ^ 0x4219);
    const sub = state.subsurface;
    this.fish = [];
    const fishCols: RGB[] =
      state.medium === 'ice'
        ? [[180, 235, 255], [220, 245, 255]]
        : [[255, 140, 75], [255, 215, 95], [165, 235, 255], [255, 155, 190]];
    const coastRightSeaMax = clamp(1 - coastShoreV(1, seedNum) - 0.04, 0.15, 0.88);
    for (let i = 0; i < sub.fishCount; i++) {
      const side: 0 | 1 = state.medium === 'coast' ? (i % 3 === 0 ? 1 : 0) : ((i % 2) as 0 | 1);
      const tMin = 0.1;
      const tMax = state.medium === 'coast' && side === 1 ? coastRightSeaMax : 0.88;
      this.fish.push({
        side,
        t: tMin + rng() * Math.max(0.08, tMax - tMin),
        tMin,
        tMax,
        depth: 0.22 + rng() * 0.48,
        dir: rng() < 0.5 ? 1 : -1,
        spd: 0.04 + rng() * 0.05,
        col: fishCols[i % fishCols.length]!,
        ph: rng() * 6.28,
      });
    }

    this.jellies = [];
    for (let i = 0; i < sub.jellyfishCount; i++) {
      this.jellies.push({ side: (i % 2) as 0 | 1, t: 0.2 + rng() * 0.6, depth: 0.24 + rng() * 0.36, ph: rng() * 6.28 });
    }

    // 纯水域水下巨兽（随机在水下切面巡游蓝鲸或潜伏巨型乌贼，水上+水下双重随机！）
    this.subBeasts = [];
    if (state.medium === 'water' && state.isLit && state.richness >= 0.35) {
      const kind: 'whale' | 'squid' = rng() < 0.5 ? 'whale' : 'squid';
      this.subBeasts.push({
        kind,
        side: rng() < 0.5 ? 0 : 1,
        t: 0.25 + rng() * 0.5,
        dir: rng() < 0.5 ? 1 : -1,
        depth: 0.36 + rng() * 0.22,
        spd: kind === 'whale' ? 0.025 : 0.018,
        ph: rng() * 6.28,
      });
    }

    this.bubbles = [];
    for (let i = 0; i < sub.bubbleCount; i++) {
      const side: 0 | 1 = state.medium === 'coast' ? (i % 3 === 0 ? 1 : 0) : ((i % 2) as 0 | 1);
      const maxT = state.medium === 'coast' && side === 1 ? coastRightSeaMax : 0.86;
      this.bubbles.push({
        side,
        t: 0.12 + rng() * Math.max(0.08, maxT - 0.12),
        depth: 0.18 + rng() * 0.62,
        spd: 0.12 + rng() * 0.12,
      });
    }

    this.embers = [];
    for (let i = 0; i < sub.emberCount; i++) {
      this.embers.push({ u: 0.15 + rng() * 0.7, v: 0.15 + rng() * 0.7, life: rng(), spd: 0.2 + rng() * 0.26 });
    }

    // 纯水域与滨海海面的不固定白色海浪/碎浪（每块地皮波浪数量、弧度、速度均随机生成）
    this.waveCrests = [];
    if (state.medium === 'water' || state.medium === 'coast') {
      const waveCount = state.medium === 'water' ? 14 + Math.floor(rng() * 10) : 7 + Math.floor(rng() * 6);
      for (let i = 0; i < waveCount; i++) {
        this.waveCrests.push({
          u: 0.1 + rng() * 0.8,
          v: state.medium === 'coast' ? 0.62 + rng() * 0.3 : 0.1 + rng() * 0.8,
          len: 5 + Math.floor(rng() * 8),
          curve: (rng() - 0.5) * 1.4,
          spd: 0.03 + rng() * 0.055,
          ph: rng() * 6.28,
          amp: 0.55 + rng() * 0.45,
        });
      }
    }

    this.birds = [];
    if (state.isLit && state.richness > 0.5) {
      const nBirds = Math.floor((state.richness - 0.5) * 6);
      for (let i = 0; i < nBirds; i++) {
        this.birds.push({ x: rng() * DIORAMA_W, y: 12 + rng() * 32, v: 0.14 + rng() * 0.18, ph: rng() * 6.28 });
      }
    }

    this.fireflies = [];
    if (state.isLit && (amb.isDark || state.medium === 'starlight' || state.medium === 'swamp')) {
      const count = state.medium === 'starlight' ? 5 + Math.round(state.richness * 6) : 6 + state.richness * 14;
      for (let i = 0; i < count; i++) {
        this.fireflies.push({ x: 50 + rng() * (DIORAMA_W - 100), y: 45 + rng() * 110, ph: rng() * 6.28, s: 0.45 + rng() * 0.65 });
      }
    }

    // 液态星光：稀疏且错落有致的柔和呼吸星点（彻底告别高频密集噪点闪烁！）
    this.starPoints = [];
    if (state.medium === 'starlight') {
      const starCols: RGB[] = [[255, 248, 215], [195, 224, 255], [225, 205, 255]];
      const count = 14 + Math.floor(rng() * 7);
      for (let i = 0; i < count; i++) {
        const u = 0.1 + rng() * 0.8;
        const v = 0.1 + rng() * 0.8;
        if (!isInsideFootprint(u, v, seedNum, 'starlight')) continue;
        const p = projectUV(u, v);
        const elev = Math.round(surfaceHeight('starlight', u, v, seedNum, state.activeSlots, null));
        this.starPoints.push({
          x: Math.round(p.x),
          y: Math.round(p.y - elev),
          spd: 0.7 + rng() * 0.9,
          ph: rng() * 6.28,
          big: i % 3 === 0,
          col: starCols[i % starCols.length]!,
        });
      }
    }

    // 流沙：随机找一处开阔空沙地放置旋转流沙漩涡（绝不压到绿洲或建筑）
    this.sandVortex = null;
    if (state.medium === 'sand' && state.isLit) {
      for (let k = 0; k < 30; k++) {
        const vu = 0.22 + rng() * 0.56;
        const vv = 0.22 + rng() * 0.56;
        if (sandOasis && sandOasisNormDist(sandOasis, vu, vv, 0.12) < 1) continue;
        if (state.activeSlots.some((s) => s.role !== 'tuft' && Math.hypot(s.u - vu, s.v - vv) < 0.16)) continue;
        const vp = projectUV(vu, vv);
        const ve = Math.round(surfaceHeight('sand', vu, vv, seedNum, state.activeSlots, sandOasis));
        this.sandVortex = { x: Math.round(vp.x), y: Math.round(vp.y - ve), rx: 11, ry: 5 };
        break;
      }
    }

    // 8 种生态箱体边缘垂落奇观（极度克制，仅 4~6 个点位且带随机冷却间隔，每次只是偶尔飘落一两下！）
    this.edgeDrips = [];
    const dripCount = state.medium === 'sand' ? 6 : 4;
    for (let i = 0; i < dripCount; i++) {
      const side: 0 | 1 = (i % 2) as 0 | 1;
      const t = 0.16 + rng() * 0.68;
      let kind: EdgeDrip['kind'] = 'leaf';
      if (state.medium === 'sand') kind = 'sand';
      else if (state.medium === 'water') kind = 'water';
      else if (state.medium === 'ice') kind = 'ice';
      else if (state.medium === 'starlight') kind = 'star';
      else if (state.medium === 'swamp') kind = 'venom';
      else if (state.medium === 'lava') kind = 'lava';
      else if (state.medium === 'coast') {
        kind = side === 0 ? 'water' : t > 0.45 ? 'sand' : 'water';
      } else {
        kind = i % 2 === 0 ? 'gem' : 'leaf';
      }
      this.edgeDrips.push({
        side,
        t,
        fall: 0,
        cooldown: rng() * 5.5, // 错峰冷却，避免同时齐刷刷往下掉
        maxDrop: kind === 'sand' ? 18 + rng() * 10 : kind === 'star' ? 20 + rng() * 10 : 14 + rng() * 10,
        spd: kind === 'venom' ? 0.22 + rng() * 0.1 : kind === 'sand' ? 0.42 + rng() * 0.18 : 0.3 + rng() * 0.14,
        ph: rng() * 6.28,
        kind,
      });
    }

    // 《饥荒》风沙漠风滚草（1~2 颗随风滚动弹跳的小像素草球）
    this.tumbleweeds = [];
    if (state.medium === 'sand' && state.isLit) {
      const twCount = 1 + (rng() > 0.45 ? 1 : 0);
      for (let i = 0; i < twCount; i++) {
        this.tumbleweeds.push({
          u: 0.15 + rng() * 0.7,
          v: 0.2 + rng() * 0.6,
          spd: 0.06 + rng() * 0.045,
          ph: rng() * 6.28,
          rot: rng() * 6.28,
        });
      }
    }

    // 《饥荒》风毒沼潜伏触手（平时冒紫泡，偶尔探出挥舞再缩回泥里）
    this.swampLurkers = [];
    if (state.medium === 'swamp' && state.isLit) {
      for (let i = 0; i < 2; i++) {
        const lu = 0.2 + rng() * 0.6;
        const lv = 0.22 + rng() * 0.56;
        const lp = projectUV(lu, lv);
        const le = Math.round(surfaceHeight('swamp', lu, lv, seedNum, state.activeSlots, null));
        this.swampLurkers.push({
          u: lu,
          v: lv,
          x: Math.round(lp.x),
          y: Math.round(lp.y - le),
          ph: rng() * 8,
          period: 6.5 + rng() * 3.5,
        });
      }
    }

    // 《饥荒》风微缩地形奇遇小组合（石阵篝火 / 荒漠营火 / 荧光蘑菇环 / 月岛晶阵）
    this.setPiece = null;
    if (state.isLit && state.richness >= 0.35 && (state.medium === 'land' || state.medium === 'sand' || state.medium === 'swamp' || state.medium === 'ice')) {
      for (let k = 0; k < 25; k++) {
        const cu = 0.24 + rng() * 0.52;
        const cv = 0.24 + rng() * 0.52;
        if (sandOasis && sandOasisNormDist(sandOasis, cu, cv, 0.1) < 1) continue;
        if (state.activeSlots.some((s) => s.role !== 'tuft' && Math.hypot(s.u - cu, s.v - cv) < 0.15)) continue;
        const cp = projectUV(cu, cv);
        const ce = Math.round(surfaceHeight(state.medium, cu, cv, seedNum, state.activeSlots, sandOasis));
        const kind: SetPieceCamp['kind'] =
          state.medium === 'sand'
            ? 'desert_camp'
            : state.medium === 'swamp'
              ? 'shroom_ring'
              : state.medium === 'ice'
                ? 'moon_glass'
                : 'campfire_ring';
        this.setPiece = { kind, x: Math.round(cp.x), y: Math.round(cp.y - ce) };
        break;
      }
    }
  }

  private setBasePx(x: number, y: number, c: number): void {
    if (x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
      this.bakedBase[y * DIORAMA_W + x] = c;
    }
  }

  private bakeBlockBase(
    medium: MediumType,
    ambTone: (c: RGB) => RGB,
    seedNum: number,
    R: number,
    sandOasis: SandOasisLayout | null,
  ): void {
    const activeSlots = this.state?.activeSlots ?? [];
    const lmFlat = this.getLandmarkFlat();
    const lmKey = this.activeLandmark
      ? `${this.activeLandmark.meta.id}:s${this.activeLandmark.stage.stage}:${this.activeLandmark.u.toFixed(2)},${this.activeLandmark.v.toFixed(2)}`
      : 'none';
    const baseCacheKey = `${seedNum}|${medium}|${this.state?.ambience ?? 'noon'}|${this.showGrid ? 1 : 0}|${sandOasis ? 1 : 0}|${lmKey}|${Math.round(R * 20)}|${activeSlots.length}`;
    const cachedBase = BAKED_BASE_CACHE.get(baseCacheKey);
    if (cachedBase) {
      BAKED_BASE_CACHE.delete(baseCacheKey);
      BAKED_BASE_CACHE.set(baseCacheKey, cachedBase);
      this.bakedBase.set(cachedBase.bakedBase);
      this.topSurfaceMask.set(cachedBase.topSurfaceMask);
      this.animCells = cachedBase.animCells;
      this.surfaceRim = cachedBase.surfaceRim;
      return;
    }

    const m = MEDIUM_REGISTRY[medium];
    const topA = hex(m.top[0]);
    const topB = hex(m.top[1]);
    const topC = hex(m.top[2]);
    const sL0 = hex(m.sideL[0]);
    const sL1 = hex(m.sideL[1]);
    const sR0 = hex(m.sideR[0]);
    const sR1 = hex(m.sideR[1]);
    const blockThick = getBlockThick(medium);

    // 1. 单遍预计算顶面菱形区域的掩码、高度图与每列最前缘，彻底消除 3× 重复 surfaceHeight 与 5× 重复 isInsideFootprint！
    this.topSurfaceMask.fill(0);
    this.surfaceRim = [];
    const terraceStage = lmFlat?.terraceStage ?? 0;
    const heightCtx = buildHeightCtx(medium, seedNum, activeSlots, sandOasis, lmFlat);
    const minPx = ISO_CX - ISO_RX;
    const maxPx = ISO_CX + ISO_RX;
    const minPy = ISO_CY - ISO_RY;
    const maxPy = ISO_CY + ISO_RY;
    const spanW = maxPx - minPx + 1;
    const spanH = maxPy - minPy + 1;
    const hMap = new Float32Array(spanW * spanH);
    const insideMap = new Uint8Array(spanW * spanH);
    const colEdgePy = new Int16Array(spanW).fill(-1);
    const colEdgeH = new Float32Array(spanW);

    const fpLut = getFootprintEdgeLut(seedNum, medium);
    for (let py = minPy; py <= maxPy; py++) {
      const gy = py - minPy;
      const dy = (py - ISO_CY) / ISO_RY;
      const absDy = Math.abs(dy);
      const rowOff = gy * spanW;
      for (let px = minPx; px <= maxPx; px++) {
        const dx = (px - ISO_CX) / ISO_RX;
        if (Math.abs(dx) + absDy > 1.0) continue;
        const u = (dx + dy) * 0.5 + 0.5;
        const v = (dy - dx) * 0.5 + 0.5;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const iv = (v * FOOTPRINT_LUT_N + 0.5) | 0;
        const iu = (u * FOOTPRINT_LUT_N + 0.5) | 0;
        if (u < fpLut.uMin[iv]! || u > fpLut.uMax[iv]! || v < fpLut.vMin[iu]! || v > fpLut.vMax[iu]!) continue;
        const gx = px - minPx;
        const idx = rowOff + gx;
        insideMap[idx] = 1;
        // 偶数格精确计算高度，奇数格在有效邻域内直接复用，减少 75% 的高度场噪声计算同时保持 1px 轮廓锐利
        let hv: number;
        if (((gx | gy) & 1) === 0 || terraceStage > 0) {
          hv = surfaceHeight(medium, u, v, seedNum, activeSlots, sandOasis, lmFlat, heightCtx);
        } else {
          const refIdx = (gy & ~1) * spanW + (gx & ~1);
          hv = insideMap[refIdx] ? hMap[refIdx]! : surfaceHeight(medium, u, v, seedNum, activeSlots, sandOasis, lmFlat, heightCtx);
        }
        hMap[idx] = hv;
        colEdgePy[gx] = py;
        colEdgeH[gx] = hv;
      }
    }

    for (let py = minPy; py <= maxPy; py++) {
      const gy = py - minPy;
      const dy = (py - ISO_CY) / ISO_RY;
      const rowOff = gy * spanW;
      for (let px = minPx; px <= maxPx; px++) {
        const gx = px - minPx;
        const mIdx = rowOff + gx;
        if (insideMap[mIdx] === 0) continue;
        const dx = (px - ISO_CX) / ISO_RX;
        const u = (dx + dy) * 0.5 + 0.5;
        const v = (dy - dx) * 0.5 + 0.5;
        const n = valueNoise2(Math.floor(u * 26), Math.floor(v * 26), seedNum);
        const hFloat = hMap[mIdx]!;
        const h = Math.round(hFloat);
        // 邻域差分坡面斜率光照（u+ 方向对应 px+4, py+2；v+ 方向对应 px-4, py+2）
        const gxU = Math.min(spanW - 1, gx + 4);
        const gyU = Math.min(spanH - 1, gy + 2);
        const idxU = gyU * spanW + gxU;
        const hu = insideMap[idxU] ? hMap[idxU]! : hFloat;
        const gxV = Math.max(0, gx - 4);
        const idxV = gyU * spanW + gxV;
        const hv = insideMap[idxV] ? hMap[idxV]! : hFloat;
        const slopeLight = clamp((hFloat - hu) * 0.095 + (hFloat - hv) * 0.085, -0.28, 0.3);

        let col: RGB;
        let wave: 0 | 1 | 2 | 3 | 4 = 0;

        // 《饥荒》风格多质感拼布地皮斑块 + 锯齿自然过渡边缘
        const turfN = fbm2(u * 4.4 + 3.1, v * 4.4 + 1.7, seedNum + 88) + (valueNoise2(px, py, seedNum + 19) - 0.5) * 0.14;

        if (medium === 'land' && terraceStage > 0) {
          // 🌾 立体阶梯梯田山：与 surfaceHeight 共享同一套 evalConcentricTerrace(peakU, peakV)，每层高度与色彩 100% 严丝合缝！
          const pU = lmFlat?.u ?? 0.5;
          const pV = lmFlat?.v ?? 0.5;
          const cur = evalConcentricTerrace(u, v, terraceStage, pU, pV);
          if (cur.inside) {
            const b1 = evalConcentricTerrace(clamp(u + 0.012, 0, 1), v, terraceStage, pU, pV).band;
            const b2 = evalConcentricTerrace(u, clamp(v + 0.012, 0, 1), terraceStage, pU, pV).band;
            const b3 = evalConcentricTerrace(clamp(u - 0.012, 0, 1), v, terraceStage, pU, pV).band;
            const b4 = evalConcentricTerrace(u, clamp(v - 0.012, 0, 1), terraceStage, pU, pV).band;
            const isDike = cur.band !== b1 || cur.band !== b2 || cur.band !== b3 || cur.band !== b4;
            if (isDike) {
              // 整圈清晰泥土+草边田埂（外沿泥埂、内沿青草边）
              col = (cur.band > b1 || cur.band > b2) ? hex('#6c4e2e') : hex('#588638');
            } else if (cur.band === cur.totalBands) {
              // 山顶最高层：肥沃平顶绿草台面，专门承托正中心的哈尼木屋！
              col = n > 0.62 ? hex('#82b858') : n < 0.3 ? hex('#629642') : hex('#6fa04e');
            } else {
              // 自山顶逐层向下交替：清澈水田 → 金黄麦浪 → 翠绿稻田，层次分明！
              const layerTheme = (cur.totalBands - 1 - cur.band) % 3;
              if (layerTheme === 0) {
                const skyRef = fbm2(u * 4.2, v * 4.2, seedNum + 29);
                col = skyRef > 0.58 ? hex('#a8dfec') : skyRef < 0.34 ? hex('#60adc9') : hex('#82cae0');
                wave = 1;
              } else if (layerTheme === 1) {
                const stalk = ((px + py * 2) % 3) === 0;
                col = stalk ? hex('#ebd06c') : hex('#cca948');
              } else {
                const stalk = ((px + py) % 3) === 0;
                col = stalk ? hex('#82be52') : hex('#609c40');
              }
            }
          } else {
            // 梯田山脚外围：纯粹肥沃草地与泥土
            col = turfN > 0.66 ? hex('#8f6d42') : n > 0.68 ? topB : n < 0.28 ? topC : topA;
          }
        } else if (medium === 'coast') {
          const sd = coastSeaSigned(u, v, seedNum);
          if (sd < -0.085) col = turfN > 0.62 ? hex('#829e52') : n > 0.6 ? topA : mix(topA, hex('#5d8c42'), 0.35);
          else if (sd < 0) col = mix(topB, hex('#ebd7a7'), n * 0.3);
          else {
            // 《饥荒：海难》渐层岸线：浅滩青绿 → 拍岸白浪 → 深海蔚蓝
            col = sd < 0.045 ? hex('#96dce8') : mix(topC, hex('#3a84a3'), clamp(sd * 2.1, 0, 0.72));
            wave = 1;
          }
        } else if (medium === 'lava') {
          const lv = warpedFbm2(u * 3.6, v * 3.6, seedNum);
          const fossilStage = lmFlat?.fossilStage ?? 0;
          const fInfo = fossilStage > 0 ? evalVolcanicFossilCrust(u, v, fossilStage, seedNum) : null;
          if (fInfo && fInfo.crustMask > 0.42) {
            // 化石床核心冷却玄武岩壳：彻底屏蔽底部的亮黄液态岩浆，与化石精灵的玄武岩基质浑然一体！
            const rockN = fbm2(u * 10, v * 10, seedNum + 5);
            const crackN = fbm2(u * 16, v * 16, seedNum + 23);
            if (fInfo.rimFactor > 0.45 && crackN > 0.68) {
              col = hex('#9e2518'); // 岩岛边缘隐约透出的暗红余热岩缝
              wave = 4;
            } else {
              col = fInfo.crustMask > 0.78
                ? (rockN > 0.58 ? hex('#3b323b') : rockN < 0.34 ? hex('#262028') : hex('#312932'))
                : (rockN > 0.56 ? hex('#362c35') : hex('#221b23'));
            }
          } else if (fInfo && fInfo.rimFactor > 0.2) {
            // 玄武岩化石岛外圈自然流淌的炽热岩浆沟渠
            if (lv > 0.56) { col = hex('#f57424'); wave = 2; }
            else if (lv > 0.44) { col = hex('#9e2518'); wave = 4; }
            else {
              const rockN = fbm2(u * 9, v * 9, seedNum + 5);
              col = rockN > 0.58 ? hex('#3a3039') : hex('#241d25');
            }
          } else if (lv > 0.64) { col = hex('#fff099'); wave = 2; }
          else if (lv > 0.57) { col = hex('#f57424'); wave = 2; }
          else if (lv > 0.51) { col = hex('#9e2518'); wave = 4; }
          else {
            const rockN = fbm2(u * 9, v * 9, seedNum + 5);
            col = turfN > 0.64 ? hex('#443840') : rockN > 0.58 ? hex('#3c333b') : rockN < 0.35 ? hex('#211b21') : hex('#2e272e');
          }
        } else if (medium === 'water' || medium === 'starlight') {
          if (medium === 'water' && h > 0) {
            // 立体隆起的海岛：低处白浪金沙，中层绿苔，高处岩石山脊！
            col = h <= 1 ? hex('#d8f4ff') : h <= 3 ? PALETTES.sandB[2]! : h <= 6 ? hex('#6c9e52') : PALETTES.stone[2]!;
          } else {
            const caustic = fbm2(u * 6, v * 6, seedNum + 3);
            col = caustic > 0.62 ? topB : caustic < 0.36 ? topC : topA;
            if (medium === 'water' && this.state) {
              for (const sl of activeSlots) {
                if (sl.species === 'irregularIsland' || sl.species === 'bigTreeIsland') {
                  const rad = sl.species === 'bigTreeIsland' ? 0.22 : 0.15;
                  const dIsl = Math.hypot(u - sl.u, v - sl.v);
                  if (dIsl < rad) col = mix(col, hex('#92c7ba'), (1 - dIsl / rad) * 0.5);
                }
              }
            }
            wave = medium === 'starlight' ? 3 : 1;
          }
        } else if (medium === 'sand') {
          const oasisD = sandOasis ? sandOasisNormDist(sandOasis, u, v, 0) : 999;
          const shoreWarp = (fbm2(u * 9, v * 9, seedNum + 17) - 0.5) * 0.24;
          if (oasisD + shoreWarp < 0.96) {
            col = oasisD < 0.55 ? ([115, 196, 214] as RGB) : ([78, 162, 188] as RGB);
            wave = 1;
          } else if (oasisD + shoreWarp < 1.18) {
            col = oasisD + shoreWarp < 1.08 ? hex('#9ab86a') : mix(topC, hex('#a88754'), 0.45);
          } else if (turfN > 0.66) {
            // 《饥荒》荒漠干裂红土斑块
            const crack = ((px * 3 + py * 5) % 13) === 0;
            col = crack ? hex('#9e6d45') : hex('#c9945d');
          } else {
            const ripple = Math.sin(u * 24 + v * 7 + fbm2(u * 4, v * 4, seedNum) * 3) > 0.25;
            col = ripple ? topB : n < 0.3 ? topC : topA;
          }
        } else if (medium === 'ice') {
          const crack = Math.abs(fbm2(u * 7, v * 7, seedNum) - 0.5) < 0.03;
          if (turfN > 0.66 && h < 4) col = hex('#7db8cf'); // 深蓝透亮坚冰拼布斑块
          else col = h >= 4 ? hex('#e8f8ff') : crack ? hex('#e8f8ff') : n > 0.65 ? topB : n < 0.28 ? topC : topA;
        } else if (medium === 'swamp') {
          // 《饥荒》毒沼黑紫泥地 + 荧光苔藓斑块
          col = turfN > 0.65 ? hex('#536e42') : n > 0.68 ? topB : n < 0.28 ? topC : topA;
        } else {
          // 《饥荒》陆地拼布：翠绿草皮 + 落叶桦树林暖褐斑块 + 碎石林地灰岩斑块
          if (turfN > 0.67) col = n > 0.5 ? hex('#a87e4c') : hex('#8f683c');
          else if (turfN < 0.29) col = n > 0.5 ? hex('#82877e') : hex('#6c7269');
          else col = n > 0.68 ? topB : n < 0.28 ? topC : topA;
        }

        // 建筑脚下自然压实台基（梯田水化模式跳过隐藏的程序化建筑灰石台基，避免在稻田上印出杂色圆斑）
        let inFoundationPad = false;
        if (wave !== 1 && wave !== 2 && terraceStage === 0 && activeSlots.length > 0) {
          for (const sl of activeSlots) {
            const rf = FOUNDATION_RADIUS[sl.species];
            if (!rf) continue;
            const dF = Math.hypot(u - sl.u, v - sl.v);
            if (dF <= rf * 0.92) {
              inFoundationPad = true;
              const fade = clamp(1 - dF / (rf * 0.92), 0, 1);
              const grain = valueNoise2(Math.floor(u * 42), Math.floor(v * 42), seedNum ^ 0x551);
              const padCol =
                medium === 'sand'
                  ? grain > 0.58 ? hex('#d8ba8a') : hex('#caa875')
                  : medium === 'ice'
                    ? grain > 0.55 ? hex('#bde2f2') : hex('#a4cfe3')
                    : grain > 0.58 ? hex('#969aa0') : hex('#81868c');
              col = mix(col, padCol, fade * (medium === 'sand' ? 0.36 : 0.45));
              break;
            }
          }
        }

        if (wave !== 2 && wave !== 4) {
          const gl = clamp((dx - dy) * 0.1 + slopeLight, -0.28, 0.3);
          col = [col[0] * (1 + gl), col[1] * (1 + gl), col[2] * (1 + gl)];
        }
        // 生态箱地皮内部：整数格边界跨越判定，保证海面/陆面 1px 等距网格连续不缺失（建筑台基内自动避让不穿帮）
        if (this.showGrid && wave !== 2 && !inFoundationPad) {
          const stepU = 0.5 / ISO_RX;
          const onGridU = Math.floor(u * 10) !== Math.floor((u - stepU) * 10);
          const onGridV = Math.floor(v * 10) !== Math.floor((v - stepU) * 10);
          if (onGridU || onGridV) {
            const isLightBase = medium === 'ice' || medium === 'sand';
            col = mix(col, isLightBase ? [52, 68, 84] : [230, 246, 255], isLightBase ? 0.1 : 0.16);
          }
        }
        // 轮廓外缘高光描边（直接查 insideMap 邻域，零重复 isInsideFootprint 调用！）
        const nearEdge =
          gx < 3 ||
          gx >= spanW - 3 ||
          gy < 2 ||
          gy >= spanH - 2 ||
          insideMap[(gy - 1) * spanW + (gx - 2)] === 0 ||
          insideMap[(gy - 1) * spanW + (gx + 2)] === 0 ||
          insideMap[(gy + 1) * spanW + (gx - 2)] === 0 ||
          insideMap[(gy + 1) * spanW + (gx + 2)] === 0;
        if (nearEdge) {
          col = mix(col, [255, 255, 255], medium === 'water' || medium === 'ice' ? 0.32 : 0.16);
        }

        // 画出从 py 到 py - h 的体素柱（根据朝向区分左亮面/右暗面崖壁，凹凸立体感极强！）
        const topPacked = pack(wave === 2 ? col : ambTone(col));
        if (h > 0) {
          const isShadedCliff = hu < hv;
          const cliffBase =
            medium === 'water'
              ? hex(isShadedCliff ? '#8c7249' : '#bda06e')
              : medium === 'ice'
                ? hex(isShadedCliff ? '#5f96b0' : '#8dc2d9')
                : medium === 'lava'
                  ? hex(isShadedCliff ? '#1a151c' : '#302833')
                  : isShadedCliff
                    ? sR0
                    : sL0;
          const cliffCol = ambTone(mix(cliffBase, col, 0.2));
          for (let yy = py; yy > py - h; yy--) {
            if (yy >= 0 && yy < DIORAMA_H) {
              const shade = 1 - ((yy - (py - h)) / (h + 2)) * 0.22;
              this.bakedBase[yy * DIORAMA_W + px] = pack([cliffCol[0] * shade, cliffCol[1] * shade, cliffCol[2] * shade]);
            }
          }
        }
        const topY = py - h;
        if (topY >= 0 && topY < DIORAMA_H) {
          const idx = topY * DIORAMA_W + px;
          this.bakedBase[idx] = topPacked;
          this.topSurfaceMask[idx] = 1;
          if (nearEdge) {
            // Advance around the horizontal footprint; draw at this column's baked top elevation.
            const turn = (Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI);
            this.surfaceRim.push({ index: idx, turn });
          }
          if (wave === 1 || wave === 2 || wave === 3) {
            this.animCells.push({ idx, x: px, y: topY, wave });
          }
        }
      }
    }

    // 2. 双侧 46px 深层剖面（直接复用单遍预计算好的每列前缘 colEdgePy / colEdgeH，零重复扫描！）
    for (let side = 0; side < 2; side++) {
      const xStart = side === 0 ? ISO_CX - ISO_RX : ISO_CX;
      const xEnd = side === 0 ? ISO_CX : ISO_CX + ISO_RX;
      for (let px = xStart; px <= xEnd; px++) {
        const t = side === 0 ? (px - (ISO_CX - ISO_RX)) / ISO_RX : (px - ISO_CX) / ISO_RX;
        const gx = px - minPx;
        const edgePy = colEdgePy[gx]!;
        if (edgePy < 0) continue;
        const hEdge = Math.round(colEdgeH[gx]!);
        const yTop = edgePy - hEdge;
        const totalDepth = blockThick + hEdge;
        for (let d = 1; d <= totalDepth; d++) {
          const py = yTop + d;
          if (py < 0 || py >= DIORAMA_H) continue;
          const f = d / totalDepth;
          const n = fbm2(t * 7 + side * 4, f * 5, seedNum + 9);
          const c0 = side === 0 ? sL0 : sR0;
          const c1 = side === 0 ? sL1 : sR1;
          let col: RGB;
          let wave: 0 | 2 | 3 = 0;

          if (medium === 'water') {
            const uSide = side === 0 ? t : 1;
            const vSide = side === 0 ? 1 : 1 - t;
            let islandLift = 0;
            if (this.state) {
              for (const sl of this.state.activeSlots) {
                if (sl.species === 'irregularIsland' || sl.species === 'bigTreeIsland' || sl.species === 'reefRock' || sl.species === 'seaArch') {
                  const dEdge = Math.hypot(sl.u - uSide, sl.v - vSide);
                  if (dEdge < 0.38) islandLift = Math.max(islandLift, (1 - dEdge / 0.38) * 0.42);
                }
              }
            }
            const bedH = clamp(0.76 + (fbm2(t * 4.5 + side * 3, seedNum * 0.01, seedNum) - 0.5) * 0.22 - islandLift, 0.25, 0.9);
            if (f > bedH) {
              const rockBase = islandLift > 0.14 && f < bedH + 0.18;
              col = rockBase
                ? mix(hex('#5e5b61'), hex('#45434a'), (f - bedH) * 4)
                : mix(hex(side === 0 ? '#a88f64' : '#c2a778'), hex('#7a6646'), clamp((f - bedH) * 3.5, 0, 1));
            } else {
              col = mix(c0, c1, clamp(f * 1.15 + (n - 0.5) * 0.15, 0, 1));
              if (d <= 2) col = mix(col, [220, 245, 255], 0.38);
            }
          } else if (medium === 'lava') {
            // 3D 顶面 ↔ 侧面无缝连通：顶面岩浆河流到边缘处，侧面直接接上向下垂流的发光熔岩裂隙！
            const uSide = side === 0 ? t : 1;
            const vSide = side === 0 ? 1 : 1 - t;
            const topLava = warpedFbm2(uSide * 3.6, vSide * 3.6, seedNum);
            const dripPath = topLava > 0.53 ? (topLava - 0.53) * 3.2 * (1 - f * 0.45) : 0;
            const chamber = warpedFbm2(t * 3.4 + side * 3, f * 3.0, seedNum + 41);
            const hotZone = Math.max(chamber + (f > 0.55 ? (f - 0.55) * 0.65 : 0), dripPath + 0.45);
            if (hotZone > 0.78) { col = hex('#ffe282'); wave = 2; }
            else if (hotZone > 0.68) { col = hex('#f26622'); wave = 2; }
            else if (hotZone > 0.61) { col = hex('#8c2216'); }
            else col = mix(c0, c1, clamp(f + (n - 0.5) * 0.35, 0, 1));
          } else if (medium === 'sand') {
            // 沙漠斜剖面：多拓扑分叉地下暗河网络（Y型分叉 / 三岔网状水脉 / 溶洞暗湖+支流 / 双层交汇暗河，绝不固定死板！）
            const band = Math.sin(f * 26 + n * 4) > 0.35 ? 1.07 : 0.94;
            const riverStyle = Math.abs(seedNum + side * 11) % 4;
            const warp = (warpedFbm2(t * 2.8 + side * 3, f * 2.8, seedNum + 53) - 0.5) * 0.14;
            const mainY =
              0.56 +
              Math.sin(t * 8.5 + side * 2.4 + seedNum * 0.3) * 0.12 +
              Math.cos(t * 15 + seedNum * 0.7) * 0.04 +
              warp;
            const splitT = 0.32 + ((Math.abs(seedNum >> 3) % 35) / 100); // 分叉点随机在 0.32~0.67
            const baseW = 0.036 + R * 0.038 + Math.sin(t * 12 + side) * 0.01;
            let inRiver = false;
            let isCaveCeiling = false;

            const testChannel = (cy: number, hw: number, tMin = 0.05, tMax = 0.95) => {
              if (t < tMin || t > tMax || f < 0.22 || f > 0.93) return;
              const dCh = Math.abs(f - cy);
              if (dCh < hw) {
                inRiver = true;
                if (f < cy - hw * 0.25) isCaveCeiling = true;
              }
            };

            if (riverStyle === 0) {
              // Y 型分叉暗河：前半段主河道，过 splitT 后分裂为上下两条支流！
              if (t <= splitT) {
                testChannel(mainY, baseW * 1.15);
              } else {
                const span = (t - splitT) / (1 - splitT);
                const spread = Math.pow(span, 0.85) * 0.24;
                testChannel(mainY - spread + Math.sin(t * 14) * 0.03, baseW * 0.8);
                testChannel(mainY + spread * 0.85 + Math.cos(t * 12) * 0.03, baseW * 0.72);
              }
            } else if (riverStyle === 1) {
              // 三岔网状水脉：主河道中途分出三条细密分支！
              testChannel(mainY, baseW * 0.85);
              if (t > 0.25) {
                const s1 = (t - 0.25) * 0.28;
                testChannel(mainY - s1 - Math.sin(t * 11) * 0.03, baseW * 0.58, 0.25, 0.94);
              }
              if (t > 0.48) {
                const s2 = (t - 0.48) * 0.3;
                testChannel(mainY + s2 + Math.cos(t * 13) * 0.03, baseW * 0.55, 0.48, 0.94);
              }
            } else if (riverStyle === 2) {
              // 地下溶洞暗湖 + 两侧分叉进出水道
              const lakeDist = Math.hypot((t - 0.52) / 0.22, (f - 0.64) / 0.14);
              if (lakeDist + warp * 0.8 < 1.0) {
                inRiver = true;
                if (f < 0.57) isCaveCeiling = true;
              }
              testChannel(mainY - 0.06, baseW * 0.72, 0.05, 0.56);
              testChannel(mainY + 0.12, baseW * 0.68, 0.46, 0.95);
              testChannel(0.42 + Math.sin(t * 10 + seedNum) * 0.06, baseW * 0.52, 0.5, 0.94);
            } else {
              // 双层错位交汇暗河（浅层与深层两条弯曲暗河交错汇合）
              const upperY = 0.42 + Math.sin(t * 10.5 + seedNum * 0.5) * 0.11 + warp * 0.7;
              const lowerY = 0.74 + Math.cos(t * 8.2 + side * 1.9 + seedNum * 0.4) * 0.1 + warp;
              testChannel(upperY, baseW * 0.72, 0.06, 0.92);
              testChannel(lowerY, baseW * 0.85, 0.08, 0.94);
            }

            if (inRiver) {
              col = isCaveCeiling ? hex('#4a3723') : mix(hex('#2d8ca8'), hex('#63c4db'), n);
            } else {
              const base = mix(c0, c1, clamp(f * 0.95, 0, 1));
              col = [base[0] * band, base[1] * band, base[2] * band];
            }
          } else if (medium === 'coast') {
            // 滨海三段式沙盒切面（与多朝向海岸线 coastSeaSigned 100% 像素对齐）：
            const uSide = side === 0 ? t : 1;
            const vSide = side === 0 ? 1 : 1 - t;
            const sd = coastSeaSigned(uSide, vSide, seedNum);
            if (sd >= 0) {
              const bedH = 0.78 + Math.sin(t * 8 + side * 2) * 0.05;
              if (f > bedH) col = mix(hex(side === 0 ? '#a88f64' : '#c2a778'), hex('#7a6646'), (f - bedH) * 4);
              else {
                col = mix(hex(side === 0 ? '#3b829e' : '#4a96b3'), hex(side === 0 ? '#1d4d63' : '#26617a'), f);
                if (d <= 2) col = mix(col, [220, 245, 255], 0.35);
              }
            } else if (sd >= -0.09) {
              col = mix(hex('#d8c493'), hex('#9e8355'), clamp(f * 0.9 + (n - 0.5) * 0.15, 0, 1));
            } else {
              // 陆地延伸剖面：草皮边 → 褐土 → 灰褐岩石
              if (d <= 3) col = mix(topA, c0, 0.35);
              else if (f < 0.45) col = c0.map((v) => v * (0.94 + n * 0.12)) as RGB;
              else col = c1.map((v) => v * (0.92 + n * 0.16)) as RGB;
            }
          } else if (medium === 'swamp') {
            // 毒沼：暗紫泥炭层 + 原地柔和发光的孢子囊点（彻底去掉假竖条滑块！）
            col = d <= 3 ? mix(topA, c0, 0.45) : mix(c0, c1, clamp(f + (n - 0.5) * 0.25, 0, 1));
            if (f > 0.22 && f < 0.85 && valueNoise2(px >> 1, py >> 1, seedNum + 19) > 0.955 - R * 0.025) {
              col = hex('#9bf564');
              wave = 3; // 原地柔和呼吸，绝不横向滑动
            }
          } else if (medium === 'ice') {
            const ic = Math.abs(fbm2(t * 6 + side * 3, f * 5, seedNum + 21) - 0.5) < 0.035;
            col = ic ? hex('#dcf5ff') : mix(c0, c1, clamp(f + (n - 0.5) * 0.15, 0, 1));
            if (d <= 2) col = mix(col, [240, 252, 255], 0.45);
          } else if (medium === 'starlight') {
            const neb = fbm2(t * 4 + side * 2, f * 4, seedNum + 77);
            col = neb > 0.64 ? mix(c0, hex('#8ba4ff'), 0.45) : mix(c0, c1, clamp(f, 0, 1));
            if (valueNoise2(px, py, seedNum) > 0.982) { col = hex('#e0ebff'); wave = 3; }
          } else {
            if (d <= 3 + Math.round(n * 2)) col = mix(topA, c0, 0.35);
            else if (f < 0.52 + (n - 0.5) * 0.12) col = [c0[0] * (0.94 + n * 0.12), c0[1] * (0.94 + n * 0.12), c0[2] * (0.94 + n * 0.12)];
            else col = [c1[0] * (0.92 + n * 0.16), c1[1] * (0.92 + n * 0.16), c1[2] * (0.92 + n * 0.16)];
          }
          if ((side === 0 && px === xEnd) || (side === 1 && px === xStart)) col = mix(col, [255, 255, 255], 0.12);
          const idx = py * DIORAMA_W + px;
          this.bakedBase[idx] = pack(wave === 2 ? col : ambTone(col));
          if (wave === 2 || wave === 3) this.animCells.push({ idx, x: px, y: py, wave });
        }
      }
    }

    // 3. 烘焙静态地下/水下奇观（树根/矿脉/化石骨架/沉船/海底珊瑚/紫晶洞）
    const rng = createRng(seedNum ^ 0xbeef);
    const stamp = (x: number, y: number, c: RGB, glow = false) => this.setBasePx(x, y, pack(glow ? c : ambTone(c)));

    if (medium === 'land') {
      // 陆地地下：紧凑发光水晶洞穴 + 宝石矿
      const caveC = sideToXY(1, 0.52, 0.62, blockThick);
      for (let dy = -5; dy <= 4; dy++) {
        for (let dx = -10; dx <= 10; dx++) {
          if ((dx * dx) / 100 + (dy * dy) / 25 > 1) continue;
          stamp(caveC.x + dx, caveC.y + dy, dy > 2 ? hex('#3b3230') : hex('#221c24'));
        }
      }
      for (const [cx, ch, col] of [[-4, 5, hex('#7de3ff')], [0, 6, hex('#c299ff')], [4, 4, hex('#7de3ff')]] as const) {
        for (let y = 0; y < ch; y++) {
          stamp(caveC.x + cx, caveC.y + 3 - y, col, true);
          if (y < ch - 2) stamp(caveC.x + cx + 1, caveC.y + 3 - y, [255, 255, 255], true);
        }
      }
      for (let k = 0; k < 2 + Math.round(R * 5); k++) {
        const p = sideToXY(0, 0.18 + rng() * 0.64, 0.45 + rng() * 0.36, blockThick);
        const gc = k % 2 === 0 ? hex('#79d2e6') : hex('#f0a1d4');
        stamp(p.x, p.y, gc, true);
        stamp(p.x + 1, p.y, gc, true);
        stamp(p.x, p.y - 1, [255, 255, 255], true);
      }
    } else if (medium === 'coast') {
      for (let k = 0; k < 5 + Math.round(R * 4); k++) {
        const t = 0.12 + rng() * 0.76;
        const h = 3 + Math.round(rng() * 5);
        const col = k % 2 === 0 ? PALETTES.sakura[3]! : PALETTES.oak[3]!;
        for (let s = 0; s < h; s++) {
          const p = sideToXY(0, t, 0.78 - s / blockThick, blockThick);
          stamp(p.x, p.y, col);
        }
      }
    } else if (medium === 'sand') {
      const p0 = sideToXY(1, 0.3, 0.32, blockThick);
      const bone = hex('#efe6d5');
      const boneD = hex('#cbbba0');
      for (let i = 0; i < 16; i++) {
        stamp(p0.x + i, p0.y - Math.round(i * 0.45), bone);
        if (i % 3 === 1 && i < 13) {
          for (let r = 1; r <= 4; r++) stamp(p0.x + i, p0.y - Math.round(i * 0.45) + r, r > 2 ? boneD : bone);
        }
      }
    } else if (medium === 'water') {
      const lmId = this.activeLandmark?.meta.id;
      // 🌊 水下侧面剖面联动透视：当挂载巨藻林/珊瑚大礁/荧光水母群时，直接在透明海水前侧剖面内绘出直达海底的根系、沉水珊瑚礁与深海游动水母！
      if (lmId === 'kelp-forest-sanctuary') {
        for (let k = 0; k < 14; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.14 + ((k * 0.137) % 0.72);
          for (let s = 0; s < 34; s++) {
            const df = 0.84 - (s / 38);
            const p = sideToXY(side, t + Math.sin(s * 0.3 + k) * 0.025, df, blockThick);
            const c = s % 3 === 0 ? hex('#4ba858') : hex('#2c7848');
            stamp(p.x, p.y, c);
            if (s < 10) stamp(p.x + 1, p.y, hex('#1f5a38'));
          }
        }
      } else if (lmId === 'leviathan-coral-reef') {
        const coralCols = [hex('#f47c8e'), hex('#ffba5a'), hex('#b878f4'), hex('#5ae2c8')];
        for (let k = 0; k < 12; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.16 + ((k * 0.15) % 0.68);
          const base = sideToXY(side, t, 0.82, blockThick);
          const cc = coralCols[k % coralCols.length]!;
          for (let dx = -5; dx <= 5; dx++) {
            for (let dy = -6; dy <= 0; dy++) {
              if (Math.abs(dx) + Math.abs(dy) <= 6) stamp(base.x + dx, base.y + dy, cc, dy < -3);
            }
          }
        }
      } else if (lmId === 'crystal-jellyfish-bell') {
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.18 + ((k * 0.19) % 0.64);
          const df = 0.24 + (k % 3) * 0.16;
          const jp = sideToXY(side, t, df, blockThick);
          for (let dx = -4; dx <= 4; dx++) {
            for (let dy = -3; dy <= 0; dy++) {
              if (dx * dx / 16 + dy * dy / 9 <= 1) stamp(jp.x + dx, jp.y + dy, dy < -1 ? hex('#dcfdff') : hex('#d498f8'), true);
            }
          }
          for (let tx = -2; tx <= 2; tx += 2) {
            for (let ty = 1; ty <= 7; ty++) stamp(jp.x + tx, jp.y + ty, hex('#96e2ff'), ty < 4);
          }
        }
      } else if (lmId === 'giant-pearl-clam-palace') {
        // 巨贝珍珠宫：水下礁石层、粉紫珊瑚与闪耀微珠剖面
        const reefCols = [hex('#b8a4dc'), hex('#f080a4'), hex('#5ad6b8'), hex('#ffe8be')];
        for (let k = 0; k < 10; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.14 + ((k * 0.17) % 0.72);
          const base = sideToXY(side, t, 0.8, blockThick);
          const cc = reefCols[k % reefCols.length]!;
          for (let dx = -4; dx <= 4; dx++) {
            for (let dy = -5; dy <= 0; dy++) {
              if (Math.abs(dx) + Math.abs(dy) <= 5) stamp(base.x + dx, base.y + dy, cc, dy < -3);
            }
          }
          if (k % 3 === 0) stamp(base.x, base.y - 4, hex('#fffbe8'), true);
        }
      } else if (lmId === 'abyssal-octopus-lair') {
        // 深海巨型章鱼巢穴：垂入深海剖面的弯曲紫红触腕与浅粉吸盘
        for (let k = 0; k < 6; k++) {
          const side = (k % 2) as 0 | 1;
          const t0 = 0.18 + ((k * 0.21) % 0.62);
          for (let s = 0; s < 24; s++) {
            const df = 0.12 + (s / 30);
            const wave = Math.sin(s * 0.35 + k * 1.4) * 0.04;
            const p = sideToXY(side, t0 + wave, df, blockThick);
            stamp(p.x, p.y, s < 14 ? hex('#b454a0') : hex('#7c3474'));
            if (s < 16) stamp(p.x + 1, p.y, hex('#d47cc0'));
            if (s % 4 === 2 && s < 20) stamp(p.x - 1, p.y + 1, hex('#f8e2f0'), true);
          }
        }
      } else if (lmId === 'crystal-manta-school') {
        // 深海水晶鳐鱼群：中层透明海水中穿梭的发光水晶鳐影
        for (let k = 0; k < 6; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.18 + ((k * 0.19) % 0.64);
          const df = 0.22 + (k % 3) * 0.18;
          const mp = sideToXY(side, t, df, blockThick);
          for (let dx = -5; dx <= 5; dx++) {
            const span = Math.max(0, 2 - Math.abs(dx) / 2.6);
            for (let dy = -Math.round(span); dy <= Math.round(span); dy++) {
              stamp(mp.x + dx, mp.y + dy, Math.abs(dx) <= 1 ? hex('#dcfcff') : hex('#5caee4'), Math.abs(dx) <= 1);
            }
          }
        }
      } else if (lmId === 'abyssal-anglerfish-trench') {
        // 深海发光灯笼鱼沉渊巢：深海剖面中的幽蓝发光诱饵与暗渊鱼影
        for (let k = 0; k < 7; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.16 + ((k * 0.18) % 0.68);
          const df = 0.34 + (k % 3) * 0.18;
          const ap = sideToXY(side, t, df, blockThick);
          for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -2; dy <= 2; dy++) {
              if (Math.abs(dx) + Math.abs(dy) <= 3) stamp(ap.x + dx, ap.y + dy, hex('#383e6c'));
            }
          }
          stamp(ap.x - 4, ap.y - 2, hex('#76ecff'), true);
          stamp(ap.x - 4, ap.y - 3, hex('#e6fdff'), true);
        }
      } else if (lmId === 'anemone-clownfish-city') {
        // 海葵小丑鱼城：海底柔软彩色海葵触手簇与游动小丑鱼剖面
        const anemCols = [hex('#f47c9e'), hex('#ff9c54'), hex('#5ae6d0'), hex('#d488f8')];
        for (let k = 0; k < 10; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.14 + ((k * 0.17) % 0.72);
          const base = sideToXY(side, t, 0.84, blockThick);
          const cc = anemCols[k % anemCols.length]!;
          for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -6; dy <= 0; dy++) {
              if (Math.abs(dx) <= 1 || (dy < -2 && (dx + dy) % 2 === 0)) {
                stamp(base.x + dx, base.y + dy, cc, dy <= -5);
              }
            }
          }
          if (k % 3 === 1) {
            const fp = sideToXY(side, t + 0.03, 0.56, blockThick);
            stamp(fp.x - 1, fp.y, hex('#ff7828'), true);
            stamp(fp.x, fp.y, hex('#ffffff'), true);
            stamp(fp.x + 1, fp.y, hex('#ff7828'), true);
          }
        }
      } else if (lmId === 'seahorse-seagrass-meadow') {
        // 海马海草床：海底直立摇曳海草茎与中层金橙小海马剖面
        for (let k = 0; k < 14; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.12 + ((k * 0.13) % 0.76);
          for (let s = 0; s < 22; s++) {
            const df = 0.86 - s / 34;
            const p = sideToXY(side, t + Math.sin(s * 0.4 + k) * 0.02, df, blockThick);
            stamp(p.x, p.y, s % 3 === 0 ? hex('#5ac878') : hex('#2f8858'));
          }
          if (k % 4 === 0) {
            const sp = sideToXY(side, t, 0.48, blockThick);
            stamp(sp.x, sp.y - 2, hex('#ffbe46'), true);
            stamp(sp.x, sp.y - 1, hex('#f09432'), true);
            stamp(sp.x, sp.y, hex('#f09432'), true);
            stamp(sp.x - 1, sp.y + 1, hex('#ffbe46'), true);
          }
        }
      } else if (lmId === 'nautilus-subsea-dome') {
        // 鹦鹉螺海底实验穹顶：深海铜锚桩、微光海底管缆与上升气泡剖面
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.18 + ((k * 0.17) % 0.64);
          for (let s = 0; s < 16; s++) {
            const p = sideToXY(side, t, 0.86 - s / 28, blockThick);
            stamp(p.x, p.y, s % 4 === 0 ? hex('#8ef4ff') : hex('#587694'), s % 4 === 0);
          }
        }
      } else if (lmId === 'hydrothermal-black-smoker') {
        // 深海热泉黑烟囱：海底炽橙热液裂隙与深灰矿物烟柱剖面
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.18 + ((k * 0.19) % 0.64);
          const base = sideToXY(side, t, 0.84, blockThick);
          stamp(base.x, base.y, hex('#ff7c28'), true);
          stamp(base.x + 1, base.y, hex('#ffb848'), true);
          for (let s = 1; s < 18; s++) {
            const p = sideToXY(side, t + Math.sin(s * 0.5 + k) * 0.02, 0.82 - s / 26, blockThick);
            stamp(p.x, p.y, s < 6 ? hex('#3a3e48') : hex('#545a66'));
          }
        }
      } else {
        for (let k = 0; k < 6 + Math.round(R * 6); k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.12 + rng() * 0.76;
          const h = 4 + Math.round(rng() * 7);
          const col = k % 3 === 0 ? PALETTES.sakura[3]! : k % 3 === 1 ? PALETTES.maple[3]! : PALETTES.oak[3]!;
          for (let s = 0; s < h; s++) {
            const p = sideToXY(side, t + Math.sin(s + k) * 0.01, 0.8 - s / blockThick, blockThick);
            stamp(p.x, p.y, col);
          }
        }
      }
    } else if (medium === 'lava') {
      const lmId = this.activeLandmark?.meta.id;
      if (lmId === 'magma-beetle-nest') {
        // 熔岩甲虫巢穴：地下多层黑曜石巢室 + 炽橙地脉通道 + 发光幼虫
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.16 + ((k * 0.17) % 0.68);
          const df = 0.28 + (k % 2) * 0.34;
          const cp = sideToXY(side, t, df, blockThick);
          for (let dx = -5; dx <= 5; dx++) {
            for (let dy = -3; dy <= 3; dy++) {
              const d = Math.hypot(dx / 5, dy / 3);
              if (d <= 1.0) {
                const c = d < 0.42 ? hex('#ffe888') : d < 0.72 ? hex('#f57c24') : hex('#8a2816');
                stamp(cp.x + dx, cp.y + dy, c, d < 0.7);
              }
            }
          }
          // 巢室之间垂向通道
          if (k % 2 === 0) {
            for (let s = 0; s < 10; s++) {
              const tp = sideToXY(side, t + 0.03, Math.min(0.85, df + s * 0.035), blockThick);
              stamp(tp.x, tp.y, s % 2 === 0 ? hex('#f06820') : hex('#9c2c16'), s % 2 === 0);
            }
          }
        }
      } else if (lmId === 'flame-fern-primeval-forest') {
        // 火焰巨蕨原始森林：伸入玄武岩剖面的炙热根系脉络
        for (let k = 0; k < 10; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.14 + ((k * 0.16) % 0.72);
          for (let s = 0; s < 16; s++) {
            const p = sideToXY(side, t + Math.sin(s * 0.45 + k) * 0.025, 0.12 + s * 0.045, blockThick);
            stamp(p.x, p.y, s < 6 ? hex('#ff9c34') : hex('#b8381a'), s < 8);
          }
        }
      } else if (lmId === 'volcanic-lizard-habitat') {
        // 火山巨型蜥蜴栖息地：玄武岩深层晶脉与炽热岩浆裂缝
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.18 + ((k * 0.18) % 0.66);
          const p = sideToXY(side, t, 0.34 + (k % 3) * 0.18, blockThick);
          stamp(p.x, p.y, hex('#ffa834'), true);
          stamp(p.x + 1, p.y - 1, hex('#ffe678'), true);
          stamp(p.x - 1, p.y + 1, hex('#d84a1c'), true);
        }
      } else if (lmId === 'crimson-obsidian-geode-forest') {
        // 炽晶黑曜巨石晶簇林：地下红紫双色发光晶脉
        for (let k = 0; k < 10; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.14 + ((k * 0.16) % 0.72);
          const p = sideToXY(side, t, 0.3 + (k % 3) * 0.2, blockThick);
          const cc = k % 2 === 0 ? hex('#ff9c34') : hex('#d498f8');
          for (let dy = -3; dy <= 1; dy++) stamp(p.x, p.y + dy, cc, true);
          stamp(p.x + 1, p.y - 1, hex('#ffe89a'), true);
        }
      } else {
        for (let k = 0; k < 2 + Math.round(R * 4); k++) {
          const p = sideToXY((k % 2) as 0 | 1, 0.2 + rng() * 0.6, 0.35 + rng() * 0.42, blockThick);
          stamp(p.x, p.y, PALETTES.obsidian[3]!, true);
          stamp(p.x, p.y - 1, PALETTES.obsidian[4]!, true);
          stamp(p.x + 1, p.y, PALETTES.obsidian[2]!, true);
        }
      }
    } else if (medium === 'ice') {
      const lmId = this.activeLandmark?.meta.id;
      if (lmId === 'frozen-mammoth-glacier') {
        // 远古猛犸象冰封遗迹：透明冰崖剖面中封存的象牙与远古骨骼
        const p0 = sideToXY(0, 0.32, 0.44, blockThick);
        for (let i = 0; i < 14; i++) {
          stamp(p0.x + i, p0.y - Math.round(i * 0.35), hex('#efe6d5'));
          if (i % 3 === 1) stamp(p0.x + i, p0.y - Math.round(i * 0.35) + 2, hex('#cbbba0'));
        }
      } else if (lmId === 'glacial-whale-breach') {
        // 冰川鲸尾破冰奇观：冰下透明海水中潜游的深蓝巨鲸身躯轮廓
        const wp = sideToXY(1, 0.48, 0.54, blockThick);
        for (let dx = -12; dx <= 12; dx++) {
          const r = Math.round(4 * Math.sqrt(Math.max(0, 1 - (dx * dx) / 144)));
          for (let dy = -r; dy <= r; dy++) {
            stamp(wp.x + dx, wp.y + dy, dy > 1 ? hex('#daecfc') : hex('#3c72b2'));
          }
        }
      }
    } else if (medium === 'swamp') {
      const lmId = this.activeLandmark?.meta.id;
      if (lmId === 'swamp-witch-cauldron-tree') {
        // 沼泽女巫枯树炼金屋：渗入泥炭剖面的荧光绿魔药根脉
        for (let k = 0; k < 8; k++) {
          const side = (k % 2) as 0 | 1;
          const t = 0.16 + ((k * 0.18) % 0.68);
          for (let s = 0; s < 12; s++) {
            const p = sideToXY(side, t + Math.sin(s * 0.5 + k) * 0.02, 0.14 + s * 0.055, blockThick);
            stamp(p.x, p.y, s < 6 ? hex('#84f2a8') : hex('#4c8c58'), s < 6);
          }
        }
      } else if (lmId === 'sunken-gator-totem-altar') {
        // 沉沼石像鬼鳄鱼古坛：黑泥水下剖面闪烁的一双毒绿鳄眼
        for (const side of [0, 1] as const) {
          const ep = sideToXY(side, 0.46, 0.48, blockThick);
          stamp(ep.x - 2, ep.y, hex('#84f2a8'), true);
          stamp(ep.x + 2, ep.y, hex('#84f2a8'), true);
        }
      }
    }

    if (BAKED_BASE_CACHE.size >= MAX_BAKED_BASE_CACHE) {
      const oldest = BAKED_BASE_CACHE.keys().next().value;
      if (oldest) BAKED_BASE_CACHE.delete(oldest);
    }
    BAKED_BASE_CACHE.set(baseCacheKey, {
      bakedBase: new Uint32Array(this.bakedBase),
      topSurfaceMask: new Uint8Array(this.topSurfaceMask),
      animCells: this.animCells,
      surfaceRim: this.surfaceRim,
    });
  }

  /**
   * 全组件专属趣味点击交互：点哪儿都有对应反馈！
   */
  private drawLandmarkAnimFx(
    effects: LandmarkAnimFx[],
    bx: number,
    by: number,
    time: number,
    wv: number,
    ambTone: (c: RGB) => RGB,
    isNight: boolean,
  ): void {
    const plotBlend = (x: number, y: number, c: RGB, a: number) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix >= 0 && ix < DIORAMA_W && iy >= 0 && iy < DIORAMA_H) {
        blendPixel(this.frameBuf, iy * DIORAMA_W + ix, c, a);
      }
    };

    for (const fx of effects) {
      if (fx.type === 'armillary_orbit') {
        // 拱门圣坛：3D 实时旋转双环星轨 + 科技感青蓝脉冲光柱与核心高光
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        const pulse = 0.72 + 0.28 * Math.sin(time * 3.2);

        // 1. 垂直全息科技光柱（自水镜中心向上穿透星环）
        for (let dy = -fx.rx - 4; dy <= 24; dy++) {
          const halfW = dy > 16 ? 3 : 2;
          for (let dx = -halfW; dx <= halfW; dx++) {
            const fade = (1 - Math.abs(dx) / (halfW + 0.8)) * (isNight ? 0.32 : 0.16) * pulse;
            plotBlend(cx + dx, cy + dy, [110, 232, 255], fade);
          }
        }

        // 2. 双倾斜 3D 实时旋转星轨（环 A 金色，环 B 科技青蓝）
        const segs = 36;
        for (let ring = 0; ring < 2; ring++) {
          const spin = ring === 0 ? time * 1.15 : -time * 0.88;
          const tilt = ring === 0 ? 0.48 : -0.52;
          const cosT = Math.cos(tilt);
          const sinT = Math.sin(tilt);
          const r = ring === 0 ? fx.rx : fx.rx - 2;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2 + spin;
            const lx = Math.cos(a) * r;
            const ly = Math.sin(a) * (r * 0.44);
            const lz = Math.sin(a); // >0 在前，<0 在后
            const px = cx + Math.round(lx * cosT - ly * sinT);
            const py = cy + Math.round(lx * sinT + ly * cosT);
            const front = lz >= 0;
            const col: RGB =
              ring === 0
                ? front
                  ? [255, 240, 168]
                  : [212, 155, 42]
                : front
                  ? [170, 246, 255]
                  : [78, 178, 214];
            if (front) {
              this.setPx(px, py, pack(col));
            } else {
              plotBlend(px, py, col, 0.72);
            }
          }
          // 轨道上两颗高速旋转的亮白高光星珠
          for (let orb = 0; orb < 2; orb++) {
            const a = spin * 2.2 + orb * Math.PI;
            const lx = Math.cos(a) * r;
            const ly = Math.sin(a) * (r * 0.44);
            const px = cx + Math.round(lx * cosT - ly * sinT);
            const py = cy + Math.round(lx * sinT + ly * cosT);
            this.setPx(px, py, pack([255, 255, 255]));
            plotBlend(px - 1, py, [150, 245, 255], 0.55);
            plotBlend(px + 1, py, [150, 245, 255], 0.55);
          }
        }

        // 3. 中央脉冲科技菱形星核 + 外部霓虹光晕
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const d = Math.abs(dx) + Math.abs(dy);
            if (d <= 3) {
              const coreCol: RGB = d <= 1 ? [245, 255, 255] : d === 2 ? [130, 238, 255] : [64, 192, 238];
              this.setPx(cx + dx, cy + dy, pack(coreCol));
            }
          }
        }
        for (let dy = -7; dy <= 7; dy++) {
          for (let dx = -7; dx <= 7; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist <= 7) {
              plotBlend(cx + dx, cy + dy, [120, 238, 255], (1 - dist / 7) * (isNight ? 0.45 : 0.24) * pulse);
            }
          }
        }
      } else if (fx.type === 'floating_balloon') {
        // 热气球舰队：实时上下浮动 + 随风轻晃 + 动态牵引缆绳 + 鲜明高对比条纹（绝无与沙地冲突的黄色横杠！）
        const bobY = Math.round(Math.sin(time * 1.45 + fx.phase) * fx.amp);
        const bobX = Math.round(Math.cos(time * 0.72 + fx.phase) * 1.1 + clamp(wv * 0.8, -2, 2));
        const cx = bx + fx.dx + bobX;
        const cy = by + fx.dy + bobY;
        const rx = fx.rx;
        const ry = fx.ry;
        const mouthY = cy + ry + 2;
        const basketY = mouthY + (rx >= 12 ? 6 : 4);

        // 动态系留缆绳（连接地面锚点与浮动吊篮）
        if (fx.tetherTo) {
          const x0 = bx + fx.tetherTo.dx;
          const y0 = by + fx.tetherTo.dy;
          const x1 = cx;
          const y1 = basketY + 2;
          const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
          const ropeCol = pack(ambTone([116, 84, 48]));
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const sag = Math.sin(u * Math.PI) * 2.5;
            this.setPx(Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u + sag), ropeCol);
          }
        }

        // 高对比球囊色板（彻底去除易与沙地混淆的黄色横带，改用朱红/青瓷/珊瑚/靛蓝+象牙白+深色细边）
        const palMap: Record<typeof fx.palette, [RGB, RGB, RGB, RGB]> = {
          crimson: [[224, 92, 72], [186, 66, 52], [136, 44, 38], [98, 32, 30]],
          teal: [[118, 206, 224], [70, 158, 184], [44, 114, 142], [32, 78, 102]],
          amber: [[232, 126, 78], [198, 92, 54], [148, 62, 38], [104, 44, 30]],
          indigo: [[132, 142, 224], [86, 96, 182], [58, 66, 138], [40, 44, 98]],
        };
        const [pHi, pMid, pDark, pTrim] = palMap[fx.palette];
        const ivHi: RGB = [248, 242, 228];
        const ivMid: RGB = [222, 212, 192];
        const ivDark: RGB = [184, 172, 152];
        const flameFlicker = Math.sin(time * 9.5 + fx.phase) > -0.2;

        // 1. 球囊本体（干净立体纵条纹，底部深色收口边，绝无黄色横杠！）
        for (let dy = -ry; dy <= ry + 2; dy++) {
          const v = dy / Math.max(1, ry);
          const wNorm = v < 0 ? Math.sqrt(Math.max(0, 1 - v * v)) : Math.max(0, 1 - Math.pow(v / 1.22, 1.38));
          const hw = Math.round(rx * wNorm);
          if (hw < 2 && v > 0.88) continue;
          for (let dx = -hw; dx <= hw; dx++) {
            const au = dx / Math.max(1, hw);
            const panel = Math.floor((au + 1) * 3) & 1;
            const sun = -au * 0.55 - v * 0.32;
            let c: RGB;
            let emissive = false;
            if (v > 0.78 && Math.abs(au) < 0.55 && flameFlicker) {
              c = v > 0.94 ? [255, 244, 184] : [245, 192, 84];
              emissive = true;
            } else if (v > 0.88) {
              c = pTrim;
            } else if (panel === 0) {
              c = sun > 0.22 ? pHi : sun > -0.22 ? pMid : pDark;
            } else {
              c = sun > 0.2 ? ivHi : sun > -0.25 ? ivMid : ivDark;
            }
            this.setPx(cx + dx, cy + dy, pack(emissive ? c : ambTone(c)));
          }
        }
        // 球顶精致小顶冠
        this.setPx(cx, cy - ry - 1, pack(ambTone(pTrim)));

        // 2. 吊篮缆绳与燃烧喷火
        const ropeSpan = Math.max(2, Math.floor(rx / 4));
        const rCol = pack(ambTone([108, 78, 46]));
        for (let y = mouthY; y <= basketY; y++) {
          this.setPx(cx - ropeSpan, y, rCol);
          this.setPx(cx + ropeSpan, y, rCol);
        }
        if (flameFlicker) {
          this.setPx(cx, mouthY + 1, pack([255, 246, 188]));
          this.setPx(cx, mouthY + 2, pack([248, 178, 72]));
          plotBlend(cx, mouthY + 1, [255, 210, 110], isNight ? 0.55 : 0.25);
        }

        // 3. 吊篮 / 飞艇流线吊舱
        if (fx.gondola) {
          const gw = Math.max(6, Math.floor(rx / 2) + 2);
          for (let dy = 0; dy < 5; dy++) {
            const hw = dy < 3 ? gw : gw - (dy - 2) * 2;
            for (let dx = -hw; dx <= hw; dx++) {
              const isWin = dy === 1 && (Math.abs(dx) === 2 || Math.abs(dx) === 5);
              const col: RGB = isWin
                ? [255, 242, 168]
                : ambTone(dx < 0 ? [176, 122, 74] : dy < 3 ? [142, 94, 56] : [108, 68, 40]);
              this.setPx(cx + dx, basketY + dy, pack(col));
            }
          }
          this.setPx(cx - gw - 1, basketY + 1, pack(ambTone(pHi)));
          this.setPx(cx + gw + 1, basketY + 1, pack(ambTone(pHi)));
        } else {
          const bw = Math.max(2, Math.floor(rx / 4) + 1);
          for (let dy = 0; dy < 4; dy++) {
            for (let dx = -bw; dx <= bw; dx++) {
              this.setPx(cx + dx, basketY + dy, pack(ambTone(dx < 0 ? [196, 154, 94] : [142, 104, 58])));
            }
          }
        }
      } else if (fx.type === 'chimney_smoke') {
        // 古城烟火气：屋顶袅袅升起、随风飘散的暖白炊烟
        const sx = bx + fx.dx;
        const sy = by + fx.dy;
        for (let i = 0; i < 5; i++) {
          const life = (time * 0.34 + i * 0.2 + fx.seed * 0.13) % 1;
          const px = sx + Math.sin(life * 5.2 + fx.seed) * 2.2 + life * clamp(wv * 5, -6, 6);
          const py = sy - life * 18;
          const alpha = Math.sin(life * Math.PI) * (isNight ? 0.34 : 0.42);
          const col: RGB = isNight ? [210, 200, 185] : [248, 240, 224];
          plotBlend(px, py, col, alpha);
          if (life > 0.25) {
            plotBlend(px + 1, py, col, alpha * 0.72);
            plotBlend(px, py - 1, col, alpha * 0.65);
          }
        }
      } else if (fx.type === 'fireflies') {
        // 仙人掌夜昙/龙血树/绿洲：柔和漂浮萤火花粉
        const col = hex(fx.color);
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.17 + fx.dx * 0.1;
          const px = bx + fx.dx + Math.sin(time * (0.7 + (i % 3) * 0.22) + ph) * fx.rx;
          const py = by + fx.dy + Math.cos(time * (0.85 + (i % 2) * 0.28) + ph * 1.3) * fx.ry;
          const glow = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 3.1 + ph), 2);
          plotBlend(px, py, col, glow * (isNight ? 0.95 : 0.65));
          plotBlend(px + 1, py, col, glow * 0.3);
          plotBlend(px - 1, py, col, glow * 0.3);
        }
      } else if (fx.type === 'drifting_clouds') {
        // 热气球终极形态：环绕高空飞艇缓缓飘过的柔和像素云朵
        const cloudCol: RGB = ambTone(isNight ? [175, 190, 215] : [252, 246, 236]);
        for (let i = 0; i < fx.count; i++) {
          const u = ((time * (0.045 + (i % 2) * 0.018) + i / fx.count) % 1) * 2 - 1; // -1..+1
          const cx = bx + fx.dx + Math.round(u * fx.span);
          const cy = by + fx.dy + (i % 2 === 0 ? -4 : 5) + Math.round(Math.sin(time * 0.8 + i) * 1.2);
          const fade = Math.max(0, 1 - Math.abs(u) * 1.05);
          if (fade <= 0.05) continue;
          const cw = 9 + (i % 2) * 3;
          const ch = 4;
          for (let dy = -ch; dy <= 1; dy++) {
            for (let dx = -cw; dx <= cw; dx++) {
              const d = (dx * dx) / (cw * cw) + (dy * dy) / (ch * ch);
              if (d <= 1.0) {
                plotBlend(cx + dx, cy + dy, cloudCol, (1 - d * 0.6) * fade * (isNight ? 0.38 : 0.68));
              }
            }
          }
        }
      } else if (fx.type === 'lava_bubbles') {
        // 🌋 岩浆咕嘟冒泡动效：膨胀隆起亮黄熔岩泡 → 顶部爆裂闪光环 → 飞溅火星小泡！
        for (let i = 0; i < fx.count; i++) {
          const period = 1.65 + (i % 4) * 0.35;
          const phase = ((time / period) + i * 0.37) % 1;
          // 每个周期在岩浆池椭圆内换一个确定性冒泡点
          const cycleIdx = Math.floor(time / period + i * 0.37);
          const ang = (cycleIdx * 2.399 + i * 1.7) % (Math.PI * 2);
          const radFrac = 0.18 + (((cycleIdx * 37 + i * 19) % 100) / 100) * 0.72;
          const cx = bx + fx.dx + Math.round(Math.cos(ang) * fx.rx * radFrac);
          const cy = by + fx.dy + Math.round(Math.sin(ang) * fx.ry * radFrac);

          if (phase < 0.65) {
            // 阶段 1：岩浆泡缓缓膨胀隆起（半径 1 → 3.5px）
            const grow = phase / 0.65;
            const r = 1.0 + Math.sin(grow * Math.PI * 0.5) * 2.6;
            const ir = Math.ceil(r);
            for (let dy = -ir; dy <= 1; dy++) {
              for (let dx = -ir; dx <= ir; dx++) {
                const d = Math.hypot(dx / Math.max(1, r), (dy + r * 0.25) / Math.max(1, r * 0.85));
                if (d <= 1.0) {
                  const col: RGB =
                    d < 0.42
                      ? [255, 248, 184]
                      : d < 0.78
                        ? [255, 178, 64]
                        : [228, 76, 28];
                  plotBlend(cx + dx, cy + dy, col, 0.85 + grow * 0.15);
                }
              }
            }
          } else if (phase < 0.9) {
            // 阶段 2：噗嗤爆开！外扩亮金波纹环 + 飞溅上升的小岩浆泡
            const pop = (phase - 0.65) / 0.25;
            const ringR = 2.6 + pop * 3.8;
            const ringAlpha = (1 - pop) * 0.85;
            for (let k = 0; k < 12; k++) {
              const a = (k / 12) * Math.PI * 2;
              plotBlend(cx + Math.cos(a) * ringR, cy + Math.sin(a) * ringR * 0.5, [255, 224, 118], ringAlpha);
            }
            for (let s = -1; s <= 1; s++) {
              const sx = cx + s * (1.5 + pop * 3.5);
              const sy = cy - Math.sin(pop * Math.PI) * (5.5 + Math.abs(s) * 2.5);
              plotBlend(sx, sy, s === 0 ? [255, 246, 172] : [255, 132, 42], 1 - pop * 0.65);
            }
          }
        }
      } else if (fx.type === 'swimming_fish') {
        // 🐠 水域珊瑚礁/莲池实时游动鱼群（彻底告别千篇一律的萤火虫！）
        const baseCol = fx.color ? hex(fx.color) : ([255, 162, 68] as RGB);
        for (let i = 0; i < fx.count; i++) {
          const ang = time * (0.55 + (i % 3) * 0.18) * (i % 2 === 0 ? 1 : -1) + i * 1.45;
          const rad = 0.45 + (i % 3) * 0.22;
          const fxX = bx + fx.dx + Math.round(Math.cos(ang) * fx.rx * rad);
          const fxY = by + fx.dy + Math.round(Math.sin(ang) * fx.ry * rad);
          const dir = -Math.sin(ang) * (i % 2 === 0 ? 1 : -1) >= 0 ? 1 : -1;
          const col: RGB = i % 3 === 0 ? [255, 224, 92] : baseCol;
          this.setPx(fxX, fxY, pack(col));
          this.setPx(fxX + dir, fxY, pack([255, 248, 232]));
          this.setPx(fxX - dir, fxY, pack(col));
          this.setPx(fxX - dir * 2, fxY + ((Math.floor(time * 8 + i) & 1) ? -1 : 1), pack(col));
        }
      } else if (fx.type === 'waterfall_spray') {
        // 🌊 瀑布飞沫与底部水雾（渡槽/海神废墟/冰瀑专属！）
        const w = fx.width ?? 4;
        for (let i = 0; i < w * 2; i++) {
          const life = (time * 1.6 + i * 0.23) % 1;
          const wx = bx + fx.dx + ((i % w) - Math.floor(w / 2));
          const wy = by + fx.dy + Math.round(life * fx.height);
          plotBlend(wx, wy, [238, 252, 255], 0.72);
        }
        // 底部溅起白雾
        const botY = by + fx.dy + fx.height;
        for (let k = -w; k <= w; k++) {
          const a = (0.35 + 0.35 * Math.sin(time * 6 + k * 1.7)) * (1 - Math.abs(k) / (w + 1));
          plotBlend(bx + fx.dx + k, botY, [242, 252, 255], a);
          plotBlend(bx + fx.dx + k, botY - 1, [220, 245, 255], a * 0.65);
        }
      } else if (fx.type === 'snowfall') {
        // ❄️ 极地飘雪（冰海奇观专属！）
        for (let i = 0; i < fx.count; i++) {
          const fall = (time * (0.28 + (i % 3) * 0.08) + i * 0.31) % 1;
          const sx = bx + fx.dx + Math.round(Math.sin(i * 4.1 + fall * 5) * fx.span * 0.5 + (((i * 37) % 100) / 100 - 0.5) * fx.span);
          const sy = by + fx.dy - 36 + Math.round(fall * 48);
          plotBlend(sx, sy, [244, 252, 255], Math.sin(fall * Math.PI) * 0.85);
        }
      } else if (fx.type === 'aurora_ribbon') {
        // 🌌 极地/星海微光极光带（柔和飘动多层彩幕，支持 intensity 强化）
        const mult = fx.intensity ?? 1.0;
        const height = Math.round(7 * mult);
        for (let s = -fx.span; s <= fx.span; s += 2) {
          const u = s / Math.max(1, fx.span);
          const fade = Math.max(0, 1 - u * u);
          const wy = Math.round(Math.sin(u * 4.5 + time * 1.2) * 4.5);
          const col: RGB = u < -0.2 ? [124, 246, 186] : u > 0.2 ? [196, 142, 255] : [132, 224, 255];
          for (let h = 0; h < height; h++) {
            plotBlend(bx + fx.dx + s, by + fx.dy + wy - h, col, fade * (1 - h / height) * (isNight ? 0.52 : 0.34) * Math.min(1.5, mult));
          }
        }
      } else if (fx.type === 'purple_spores') {
        // 🍄 毒沼荧光巨菇：缓缓飘落的紫色荧光孢子微粒（取代刺眼环式扫射）
        for (let i = 0; i < fx.count; i++) {
          const life = (time * (0.22 + (i % 3) * 0.06) + i * 0.29) % 1;
          const ang = i * 2.13 + time * 0.6;
          const sx = bx + fx.dx + Math.round(Math.sin(ang) * fx.rx * (0.4 + 0.6 * ((i * 19) % 10) / 10));
          const sy = by + fx.dy + Math.round(life * fx.ry);
          const alpha = Math.sin(life * Math.PI) * (isNight ? 0.92 : 0.72);
          const col: RGB = i % 3 === 0 ? [232, 168, 255] : [188, 108, 245];
          plotBlend(sx, sy, col, alpha);
          plotBlend(sx + 1, sy, col, alpha * 0.35);
        }
      } else if (fx.type === 'flying_dragonfly') {
        // 🐝 《饥荒》龙蝇 Boss：盘旋于岩浆池上空，扇动半透明火翼、复眼绿光与熔岩纹腹！
        const ang = time * 1.15;
        const cx = bx + fx.dx + Math.round(Math.cos(ang) * fx.rx);
        const cy = by + fx.dy + Math.round(Math.sin(ang * 2) * fx.ry);
        const flap = Math.sin(time * 28) > 0 ? -3 : 2;
        const dir = -Math.sin(ang) >= 0 ? 1 : -1;
        // 半透明扇动双翼
        for (let wx = -5; wx <= 5; wx++) {
          if (Math.abs(wx) < 2) continue;
          plotBlend(cx + wx, cy - 3 + flap, [255, 224, 150], 0.68);
          plotBlend(cx + wx, cy - 2 + flap, [255, 168, 80], 0.55);
        }
        // 胖墩熔岩节肢躯干（深褐+炽橙条纹）
        for (let bxOff = -3; bxOff <= 3; bxOff++) {
          const bodyCol: RGB = bxOff % 2 === 0 ? [246, 114, 38] : [68, 42, 34];
          this.setPx(cx + bxOff, cy, pack(bodyCol));
          this.setPx(cx + bxOff, cy + 1, pack(bxOff % 2 === 0 ? [255, 186, 62] : [48, 30, 26]));
        }
        // 龙蝇标志性绿色发光大复眼 + 嘴部火星
        this.setPx(cx + dir * 3, cy - 1, pack([138, 255, 110]));
        this.setPx(cx + dir * 4, cy - 1, pack([220, 255, 180]));
        plotBlend(cx - dir * 4, cy + 1, [255, 210, 90], 0.75);
      } else if (fx.type === 'hourglass_drips') {
        // ⏳ 星尘沙漏：星光液体一滴一滴缓缓下滴（不做连续流！）+ 底部落滴微光涟漪
        for (let i = 0; i < 3; i++) {
          const ph = (time * 0.75 + i / 3) % 1;
          const dy = Math.round(ph * fx.height);
          const x = bx + fx.dx;
          const y = by + fx.dy + dy;
          if (ph < 0.88) {
            this.setPx(x, y, pack([230, 252, 255]));
            plotBlend(x, y - 1, [126, 224, 255], 0.75);
            plotBlend(x, y + 1, [190, 150, 255], 0.5);
          } else {
            // 滴落溅起小星光涟漪
            const r = Math.round(((ph - 0.88) / 0.12) * 4);
            plotBlend(x - r, by + fx.dy + fx.height, [160, 240, 255], 0.65);
            plotBlend(x + r, by + fx.dy + fx.height, [160, 240, 255], 0.65);
          }
        }
      } else if (fx.type === 'rotating_ferris_wheel') {
        // 🎡 银河星光摩天轮：实时缓慢旋转的发光辐条与挂满点点星光的观景星舱！
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        const spin = time * 0.42;
        const cabCols: RGB[] = [[255, 240, 160], [126, 236, 255], [255, 166, 218], [132, 242, 168]];
        for (let k = 0; k < fx.spokes; k++) {
          const a = (k / fx.spokes) * Math.PI * 2 + spin;
          const ex = cx + Math.round(Math.cos(a) * fx.r);
          const ey = cy + Math.round(Math.sin(a) * fx.r);
          // 旋转微光辐条
          const steps = Math.max(4, Math.round(fx.r * 0.6));
          for (let s = 2; s < steps; s++) {
            const u = s / steps;
            plotBlend(cx + (ex - cx) * u, cy + (ey - cy) * u, [156, 206, 255], 0.5);
          }
          // 轮缘点点星光 + 竖直下垂的彩色发光吊厢
          const col = cabCols[k % cabCols.length]!;
          this.setPx(ex, ey, pack([255, 255, 255]));
          for (let dy = 2; dy <= 4; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              plotBlend(ex + dx, ey + dy, dx === 0 && dy === 3 ? [255, 255, 255] : col, 0.92);
            }
          }
        }
      } else if (fx.type === 'lava_cascade') {
        // 🌋 火山神龛/熔岩拱桥：炽热熔岩顺阶梯/岩柱缓缓下流并溅出火星
        const w = fx.width ?? 3;
        for (let i = 0; i < w * 3; i++) {
          const life = (time * 0.95 + i * 0.21) % 1;
          const lx = bx + fx.dx + ((i % w) - Math.floor(w / 2));
          const ly = by + fx.dy + Math.round(life * fx.height);
          plotBlend(lx, ly, life < 0.35 ? [255, 232, 128] : [255, 136, 44], 0.88);
        }
      } else if (fx.type === 'fountain_cascade') {
        // ⛲ 星光阶梯涌泉：上层星水向四周弧形倾泻入超大星水外池
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 6; i++) {
            const life = (time * 1.35 + i / 6) % 1;
            const px = bx + fx.dx + side * Math.round(4 + life * fx.rx);
            const py = by + fx.dy + Math.round(life * life * fx.height);
            plotBlend(px, py, i % 2 === 0 ? [232, 252, 255] : [132, 224, 255], 0.82);
          }
        }
      } else if (fx.type === 'snowglobe_glitter') {
        // 🔮 滨海玩具水晶球：严格限定在圆球玻璃罩内旋转飘落的雪花/珍珠亮片 + 玻璃弧面流光闪烁！
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        const innerR = Math.max(4, fx.r - 2);
        const tintCol = fx.color ? hex(fx.color) : ([236, 252, 255] as RGB);
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 1.73 + 0.4;
          const fall = ((time * (0.22 + (i % 3) * 0.06) + i / fx.count) % 1) * 2 - 1; // -1..+1
          const swirlX = Math.sin(time * (0.95 + (i % 4) * 0.18) + ph) * (innerR * 0.78);
          const pyOff = fall * (innerR * 0.78);
          // 严格裁切在球形玻璃罩内，绝不穿出球外！
          if (swirlX * swirlX + pyOff * pyOff > innerR * innerR) continue;
          const px = Math.round(cx + swirlX);
          const py = Math.round(cy + pyOff);
          const twinkle = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * 4.2 + ph * 2), 2);
          plotBlend(px, py, i % 3 === 0 ? [255, 252, 220] : tintCol, twinkle * 0.92);
        }
        // 水晶球左上玻璃弧面周期性流光呼吸
        const glint = 0.25 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(time * 1.8), 2);
        plotBlend(cx - Math.round(fx.r * 0.48), cy - Math.round(fx.r * 0.52), [255, 255, 255], glint);
        plotBlend(cx - Math.round(fx.r * 0.40), cy - Math.round(fx.r * 0.60), [220, 248, 255], glint * 0.8);
      } else if (fx.type === 'volcanic_ash_dust') {
        // 🌋 火山化石床专属微交互：轻扬火山灰尘屑 + 温热暗橙余烬缓缓飘升
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.31;
          const life = (time * (0.28 + (i % 3) * 0.08) + i / fx.count) % 1;
          const ox = Math.sin(ph * 1.7) * fx.rx + Math.sin(time * 1.1 + ph) * 3.5;
          const oy = Math.cos(ph * 1.3) * fx.ry - life * 16;
          const alpha = Math.sin(life * Math.PI) * 0.75;
          const col: RGB = i % 3 === 0 ? [255, 166, 72] : [132, 118, 126];
          plotBlend(bx + fx.dx + Math.round(ox), by + fx.dy + Math.round(oy), col, alpha);
        }
      } else if (fx.type === 'musical_notes') {
        // 🎵 音乐系奇观专属 60fps 飘浮像素音符（♪ / ♫ 柔和上升摆动 + 柔光淡入淡出）
        const baseRgb: RGB = fx.color ? hex(fx.color) : [255, 236, 150];
        const palettes: RGB[] = [baseRgb, [168, 242, 255], [255, 186, 224]];
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.09;
          const life = (time * (0.24 + (i % 3) * 0.05) + i / fx.count) % 1;
          const ox = Math.sin(ph * 1.9) * fx.rx + Math.sin(time * 2.1 + ph) * 4.2;
          const oy = -life * fx.height;
          const alpha = Math.sin(life * Math.PI) * 0.92;
          if (alpha < 0.08) continue;
          const nx = bx + fx.dx + Math.round(ox);
          const ny = by + fx.dy + Math.round(oy);
          const col = palettes[i % palettes.length]!;
          if (i % 2 === 0) {
            // 单八分音符 ♪ (4x5px)
            plotBlend(nx, ny, col, alpha);
            plotBlend(nx + 1, ny, col, alpha);
            plotBlend(nx + 1, ny - 1, col, alpha);
            plotBlend(nx + 1, ny - 2, col, alpha);
            plotBlend(nx + 1, ny - 3, col, alpha);
            plotBlend(nx + 2, ny - 3, col, alpha);
            plotBlend(nx + 3, ny - 2, col, alpha * 0.85);
          } else {
            // 双连音符 ♫ (6x5px)
            plotBlend(nx, ny, col, alpha);
            plotBlend(nx + 1, ny, col, alpha);
            plotBlend(nx + 1, ny - 1, col, alpha);
            plotBlend(nx + 1, ny - 2, col, alpha);
            plotBlend(nx + 1, ny - 3, col, alpha);
            plotBlend(nx + 2, ny - 3, col, alpha);
            plotBlend(nx + 3, ny - 3, col, alpha);
            plotBlend(nx + 4, ny - 3, col, alpha);
            plotBlend(nx + 4, ny - 2, col, alpha);
            plotBlend(nx + 4, ny - 1, col, alpha);
            plotBlend(nx + 3, ny - 1, col, alpha);
          }
        }
      } else if (fx.type === 'drifting_petals') {
        // 🌸🌼🍁🍃 树/花/蒲公英/枫林专属闲暇动态特效：花瓣、蒲公英绒毛、落叶与花粉随真实风向风速 (wv) 飘舞！
        const windShift = wv * 14;
        const palMap: Record<typeof fx.variant, RGB[]> = {
          sakura: [[255, 200, 222], [255, 232, 242], [246, 158, 194]],
          dandelion: [[255, 255, 255], [234, 248, 255], [255, 252, 226]],
          maple: [[255, 114, 52], [246, 174, 58], [218, 64, 42]],
          leaf: [[138, 212, 102], [96, 176, 82], [182, 232, 126]],
          golden_pollen: [[255, 232, 108], [255, 248, 178], [244, 188, 66]],
        };
        const cols = palMap[fx.variant];
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 1.93 + 0.5;
          const speed = fx.variant === 'dandelion' ? 0.18 : 0.22;
          const life = (time * (speed + (i % 3) * 0.04) + i / fx.count) % 1;
          const baseX = Math.sin(ph * 2.1) * fx.rx;
          const driftX = (life - 0.35) * windShift + Math.sin(time * 2.2 + ph) * 5.5;
          const driftY =
            fx.variant === 'dandelion' || fx.variant === 'golden_pollen'
              ? Math.cos(ph * 1.4) * fx.ry - life * 22 + Math.sin(time * 2.6 + ph) * 3
              : -fx.ry + life * (fx.ry * 2.1);
          const alpha = Math.sin(life * Math.PI) * 0.92;
          if (alpha < 0.08) continue;
          const px = Math.round(bx + fx.dx + baseX + driftX);
          const py = Math.round(by + fx.dy + driftY);
          const col = cols[i % cols.length]!;
          plotBlend(px, py, col, alpha);
          if (fx.variant === 'dandelion') {
            // 蒲公英白色小绒伞（十字羽冠 + 细柄）
            plotBlend(px - 1, py - 1, col, alpha * 0.72);
            plotBlend(px + 1, py - 1, col, alpha * 0.72);
            plotBlend(px, py + 1, [224, 236, 214], alpha * 0.65);
          } else if (fx.variant === 'sakura' || fx.variant === 'maple' || fx.variant === 'leaf') {
            const flip = Math.sin(time * 4.5 + ph) > 0 ? 1 : -1;
            plotBlend(px + flip, py, col, alpha * 0.85);
            plotBlend(px, py + 1, col, alpha * 0.65);
          }
        }
      } else if (fx.type === 'ocean_spray') {
        // 🌊 柔和海浪涟漪（大幅放慢并采用平滑呼吸，绝不快速闪烁鬼畜！）
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.17;
          const life = (time * 0.22 + i / fx.count) % 1;
          const sx = bx + fx.dx + Math.round(Math.sin(ph * 1.6) * fx.rx + (life - 0.5) * 6);
          const sy = by + fx.dy + Math.round(Math.cos(ph * 1.1) * 5 - Math.sin(life * Math.PI) * 2.2);
          const alpha = Math.sin(life * Math.PI) * 0.62;
          if (alpha < 0.1) continue;
          plotBlend(sx, sy, [232, 250, 255], alpha);
          plotBlend(sx + 1, sy, [176, 236, 255], alpha * 0.65);
        }
      } else if (fx.type === 'water_bubbles') {
        // 🫧 海底/温泉晶莹中空上升气泡 ○
        const col: RGB = fx.color ? hex(fx.color) : [196, 246, 255];
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 1.83;
          const life = (time * (0.28 + (i % 3) * 0.06) + i / fx.count) % 1;
          const px = bx + fx.dx + Math.round(Math.sin(ph * 1.9) * fx.rx + Math.sin(time * 2.6 + ph) * 2.8);
          const py = by + fx.dy - Math.round(life * fx.height);
          const alpha = Math.sin(life * Math.PI) * 0.82;
          if (alpha < 0.08) continue;
          plotBlend(px, py - 1, col, alpha * 0.75);
          plotBlend(px - 1, py, col, alpha * 0.75);
          plotBlend(px + 1, py, col, alpha * 0.75);
          plotBlend(px, py + 1, col, alpha * 0.75);
          plotBlend(px - 1, py - 1, [255, 255, 255], alpha * 0.92);
        }
      } else if (fx.type === 'ambient_ghosts') {
        // 👻 幽灵帆船/鬼火小径/幽灵南瓜田闲暇飘荡小幽灵
        const col: RGB = fx.color ? hex(fx.color) : [196, 250, 255];
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.41;
          const life = (time * (0.16 + (i % 2) * 0.04) + i / fx.count) % 1;
          const px = bx + fx.dx + Math.round(Math.sin(time * 0.9 + ph) * fx.rx);
          const py = by + fx.dy - Math.round(life * fx.height + Math.sin(time * 2.4 + ph) * 2.5);
          const alpha = Math.sin(life * Math.PI) * 0.68;
          if (alpha < 0.08) continue;
          const pts = [[-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-2, 1], [0, 1], [2, 1]];
          for (const [dx, dy] of pts) plotBlend(px + dx!, py + dy!, col, alpha);
          plotBlend(px - 1, py - 1, [30, 38, 56], alpha * 1.1);
          plotBlend(px + 1, py - 1, [30, 38, 56], alpha * 1.1);
        }
      } else if (fx.type === 'rotating_wheel') {
        // ⚙️ 真·旋转机械（风车翼片 / 水车轮 / 黑曜齿轮 / 钟楼指针）
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        const col: RGB = fx.color ? hex(fx.color) : fx.variant === 'gear' ? [255, 168, 66] : fx.variant === 'clock' ? [255, 234, 132] : [242, 232, 206];
        const darkCol: RGB = fx.variant === 'gear' ? [56, 46, 58] : [132, 92, 56];
        if (fx.variant === 'clock') {
          // 钟楼表盘指针（时针 + 分针旋转）
          const mAng = time * 0.9;
          const hAng = time * 0.15;
          for (let s = 1; s <= fx.r; s++) {
            plotBlend(cx + Math.round(Math.cos(mAng) * s), cy + Math.round(Math.sin(mAng) * s), col, 0.95);
          }
          for (let s = 1; s <= Math.max(2, Math.round(fx.r * 0.65)); s++) {
            plotBlend(cx + Math.round(Math.cos(hAng) * s), cy + Math.round(Math.sin(hAng) * s), [255, 255, 255], 0.95);
          }
          plotBlend(cx, cy, [255, 255, 255], 1);
        } else {
          const speed = fx.variant === 'windmill' ? 0.95 + Math.abs(wv) * 0.35 : fx.variant === 'gear' ? 0.75 : 1.1;
          const blades = fx.variant === 'gear' ? 8 : fx.variant === 'waterwheel' ? 6 : 4;
          const baseAng = time * speed;
          for (let k = 0; k < blades; k++) {
            const ang = baseAng + (k / blades) * Math.PI * 2;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            for (let s = 1; s <= fx.r; s++) {
              const px = cx + Math.round(ca * s);
              const py = cy + Math.round(sa * s * (fx.variant === 'waterwheel' ? 0.78 : 0.88));
              plotBlend(px, py, s > fx.r * 0.45 ? col : darkCol, 0.92);
              if (fx.variant === 'windmill' && s >= 3) {
                // 宽风车帆面
                plotBlend(px + Math.round(-sa * 2), py + Math.round(ca * 2), col, 0.82);
              }
            }
          }
          plotBlend(cx, cy, [255, 246, 206], 0.95);
        }
      } else if (fx.type === 'wandering_critters') {
        // 🚶🐑🐦🪲🦎 鲜活往复移动小生态（小人/绵羊/走路候鸟/飞翔海鸟/甲虫/蜥蜴/远古小虫）
        for (let i = 0; i < fx.count; i++) {
          const ph = i * 2.13 + 0.4;
          if (fx.variant === 'bird_fly') {
            const ang = time * (0.48 + (i % 3) * 0.12) * (i % 2 === 0 ? 1 : -1) + ph;
            const px = bx + fx.dx + Math.round(Math.cos(ang) * fx.rx);
            const py = by + fx.dy + Math.round(Math.sin(ang) * fx.ry);
            const flap = Math.sin(time * 9 + ph) > 0 ? -1 : 1;
            plotBlend(px, py, [252, 254, 255], 0.95);
            plotBlend(px - 1, py + flap, [224, 236, 248], 0.9);
            plotBlend(px + 1, py + flap, [224, 236, 248], 0.9);
            plotBlend(px - 2, py + flap, [200, 218, 236], 0.75);
            plotBlend(px + 2, py + flap, [200, 218, 236], 0.75);
          } else if (fx.variant === 'shooting_star') {
            // 🌠 星轨流星周期性划过星光夜空
            const cycle = (time * 0.28 + i * 0.43) % 1;
            if (cycle < 0.34) {
              const u = cycle / 0.34;
              const sx = bx + fx.dx - fx.rx + Math.round(u * fx.rx * 2);
              const sy = by + fx.dy - Math.round(fx.ry * 0.5) + Math.round(u * fx.ry);
              const a = Math.sin(u * Math.PI);
              plotBlend(sx, sy, [255, 255, 255], a);
              for (let t = 1; t <= 5; t++) {
                plotBlend(sx - t * 2, sy - t, [168, 232, 255], a * (1 - t / 6) * 0.85);
              }
            }
          } else {
            const spd = fx.variant === 'camel' || fx.variant === 'polar_bear' ? 0.26 : fx.variant === 'frog' ? 0.65 : 0.42;
            const walk = Math.sin(time * (spd + (i % 3) * 0.09) + ph);
            const dirSign = Math.cos(time * (spd + (i % 3) * 0.09) + ph) >= 0 ? 1 : -1;
            const hop =
              fx.variant === 'frog'
                ? (Math.sin(time * 3.8 + ph) > 0.65 ? -2 : 0)
                : Math.abs(Math.sin(time * 5.2 + ph)) > 0.75
                  ? -1
                  : 0;
            const px = bx + fx.dx + Math.round(walk * fx.rx);
            const py = by + fx.dy + Math.round(Math.sin(ph * 1.7) * fx.ry) + hop;
            if (fx.variant === 'villager') {
              const shirt: RGB = i % 3 === 0 ? [226, 98, 86] : i % 3 === 1 ? [86, 168, 224] : [238, 192, 82];
              plotBlend(px, py - 3, [255, 224, 190], 0.96);
              plotBlend(px, py - 2, shirt, 0.96);
              plotBlend(px, py - 1, shirt, 0.96);
              plotBlend(px - (hop ? 1 : 0), py, [56, 62, 78], 0.92);
              plotBlend(px + (hop ? 1 : 0), py, [56, 62, 78], 0.92);
            } else if (fx.variant === 'sheep') {
              plotBlend(px - 1, py - 1, [252, 250, 244], 0.96);
              plotBlend(px, py - 1, [255, 255, 252], 0.96);
              plotBlend(px + 1, py - 1, [242, 238, 230], 0.96);
              plotBlend(px, py - 2, [255, 255, 252], 0.96);
              plotBlend(px + dirSign * 2, py - 1, [54, 48, 50], 0.95);
              plotBlend(px - 1, py, [64, 56, 58], 0.9);
              plotBlend(px + 1, py, [64, 56, 58], 0.9);
            } else if (fx.variant === 'camel') {
              // 🐪 沙漠商队骆驼（驼峰 + 脖颈 + 缓步四肢）
              plotBlend(px - 1, py - 2, [216, 168, 102], 0.96);
              plotBlend(px, py - 3, [232, 186, 118], 0.96);
              plotBlend(px + 1, py - 2, [196, 148, 86], 0.96);
              plotBlend(px + dirSign * 2, py - 3, [224, 178, 112], 0.96);
              plotBlend(px + dirSign * 3, py - 3, [196, 148, 86], 0.95);
              plotBlend(px - 1, py - 1, [168, 122, 68], 0.92);
              plotBlend(px + 1, py - 1, [168, 122, 68], 0.92);
              plotBlend(px - 1, py, [142, 102, 58], 0.9);
              plotBlend(px + 1, py, [142, 102, 58], 0.9);
            } else if (fx.variant === 'penguin') {
              // 🐧 摇摆走路帝企鹅（黑背 + 白肚 + 金颈）
              plotBlend(px, py - 3, [34, 40, 56], 0.96);
              plotBlend(px + dirSign, py - 2, [255, 188, 66], 0.96);
              plotBlend(px, py - 2, [34, 40, 56], 0.96);
              plotBlend(px + dirSign, py - 1, [248, 250, 255], 0.96);
              plotBlend(px, py - 1, [34, 40, 56], 0.96);
              plotBlend(px, py, [248, 146, 44], 0.92);
            } else if (fx.variant === 'polar_bear') {
              // 🐻‍❄️ 冰原踱步北极熊
              plotBlend(px - 1, py - 2, [248, 252, 255], 0.96);
              plotBlend(px, py - 2, [255, 255, 255], 0.96);
              plotBlend(px + 1, py - 2, [228, 240, 248], 0.96);
              plotBlend(px + dirSign * 2, py - 2, [248, 252, 255], 0.96);
              plotBlend(px - 1, py - 1, [212, 228, 240], 0.94);
              plotBlend(px + 1, py - 1, [212, 228, 240], 0.94);
              plotBlend(px - 1, py, [196, 214, 228], 0.9);
              plotBlend(px + 1, py, [196, 214, 228], 0.9);
            } else if (fx.variant === 'frog') {
              // 🐸 荷叶跳跃小青蛙
              plotBlend(px, py - 1, [126, 228, 108], 0.96);
              plotBlend(px + dirSign, py - 1, [168, 248, 138], 0.96);
              plotBlend(px - dirSign, py, [84, 172, 74], 0.92);
            } else if (fx.variant === 'beaver') {
              // 🦫 搬木头小河狸
              plotBlend(px - dirSign, py - 1, [138, 86, 52], 0.96);
              plotBlend(px, py - 1, [164, 104, 62], 0.96);
              plotBlend(px + dirSign, py - 1, [186, 134, 86], 0.96);
              plotBlend(px - dirSign * 2, py, [86, 56, 38], 0.92); // 扁尾巴
            } else if (fx.variant === 'bird_walk') {
              plotBlend(px, py - 1, [252, 254, 255], 0.95);
              plotBlend(px + dirSign, py - 2, [252, 254, 255], 0.95);
              plotBlend(px + dirSign * 2, py - 2, [248, 164, 56], 0.95); // 喙
              plotBlend(px, py, [238, 142, 52], 0.9);
            } else if (fx.variant === 'beetle') {
              plotBlend(px, py - 1, [255, 162, 48], 0.96);
              plotBlend(px - dirSign, py - 1, [74, 44, 48], 0.96);
              plotBlend(px + dirSign, py - 1, [255, 224, 112], 0.95);
              plotBlend(px, py, [54, 34, 38], 0.9);
            } else if (fx.variant === 'lizard') {
              plotBlend(px + dirSign * 2, py - 1, [255, 142, 44], 0.96);
              plotBlend(px + dirSign, py - 1, [232, 74, 38], 0.96);
              plotBlend(px, py - 1, [255, 186, 62], 0.96);
              plotBlend(px - dirSign, py, [186, 52, 34], 0.92);
              plotBlend(px - dirSign * 2, py, [152, 42, 30], 0.85);
            } else {
              // 远古小虫 bug
              plotBlend(px, py, [224, 198, 146], 0.92);
              plotBlend(px - dirSign, py, [164, 134, 96], 0.88);
            }
          }
        }
      } else if (fx.type === 'pearl_shimmer') {
        // 🦪 珍珠宫专属：珍珠忽明忽暗呼吸发光 + 柔和珠光轮廓与星芒！
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.2), 2);
        // 柔和珠光外环（粉金/冰青交织）
        for (let deg = 0; deg < 360; deg += 18) {
          const rad = (deg * Math.PI) / 180 + time * 0.4;
          const rx = Math.round(Math.cos(rad) * fx.r);
          const ry = Math.round(Math.sin(rad) * fx.r);
          const rimCol: RGB = deg % 36 === 0 ? [255, 226, 242] : [188, 246, 255];
          plotBlend(cx + rx, cy + ry, rimCol, pulse * 0.68);
        }
        // 中心暖白呼吸高光与十字星芒
        plotBlend(cx, cy, [255, 255, 255], pulse * 0.85);
        for (let s = 1; s <= 5; s++) {
          const a = pulse * (1 - s / 6) * 0.85;
          plotBlend(cx + s, cy, [255, 250, 224], a);
          plotBlend(cx - s, cy, [255, 250, 224], a);
          plotBlend(cx, cy + s, [255, 250, 224], a);
          plotBlend(cx, cy - s, [255, 250, 224], a);
        }
      } else if (fx.type === 'harp_pluck') {
        // 🎻 塞壬竖琴弦自动波动泛光
        const cx = bx + fx.dx;
        const cy = by + fx.dy;
        for (let s = 0; s < 5; s++) {
          const sx = cx - Math.round(fx.width / 2) + Math.round((s / 4) * fx.width);
          const vib = Math.sin(time * 5.2 + s * 1.15);
          const glow = 0.25 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.4 + s * 1.3), 2);
          for (let dy = 0; dy < fx.height; dy += 2) {
            const amp = Math.sin((dy / fx.height) * Math.PI) * vib * 1.2;
            plotBlend(sx + Math.round(amp), cy - dy, [255, 244, 186], glow * 0.78);
          }
        }
      } else if (fx.type === 'crystal_glint') {
        // 💎 巨石晶簇定时闪一下微光
        const col: RGB = fx.color ? hex(fx.color) : [255, 240, 196];
        for (let i = 0; i < fx.count; i++) {
          const cycle = (time * 0.55 + i * 0.37) % 1;
          if (cycle > 0.22) continue;
          const a = Math.sin((cycle / 0.22) * Math.PI);
          const px = bx + fx.dx + Math.round(Math.sin(i * 2.7) * fx.rx);
          const py = by + fx.dy + Math.round(Math.cos(i * 1.9) * fx.ry);
          plotBlend(px, py, [255, 255, 255], a);
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]]) {
            plotBlend(px + dx!, py + dy!, col, a * 0.65);
          }
        }
      } else if (fx.type === 'spooky_grin') {
        // 🎃 南瓜王周期性诡异亮眼咧嘴笑一下！
        const cycle = (time * 0.35) % 1;
        if (cycle < 0.35) {
          const a = Math.sin((cycle / 0.35) * Math.PI);
          const cx = bx + fx.dx;
          const cy = by + fx.dy;
          // 发光三角眼
          for (const ex of [-4, 4]) {
            plotBlend(cx + ex, cy - 3, [255, 248, 148], a);
            plotBlend(cx + ex + (ex < 0 ? 1 : -1), cy - 2, [255, 192, 52], a * 0.9);
          }
          // 诡异锯齿发光笑嘴
          for (let dx = -5; dx <= 5; dx++) {
            const zy = cy + 2 + ((Math.abs(dx) & 1) ? -1 : 0);
            plotBlend(cx + dx, zy, dx % 2 === 0 ? [255, 242, 136] : [255, 148, 36], a * 0.95);
          }
        }
      } else if (fx.type === 'rolling_wave') {
        // 🌊 冲浪小屋/海蚀礁石平滑动态卷动海浪波纹
        for (let i = 0; i < fx.count; i++) {
          const life = (time * 0.36 + i / fx.count) % 1;
          const wy = by + fx.dy + Math.round((0.5 - life) * 14);
          const wx = bx + fx.dx + Math.round((life - 0.5) * fx.rx * 0.65);
          const alpha = Math.sin(life * Math.PI) * 0.78;
          if (alpha < 0.1) continue;
          for (let s = -4; s <= 4; s++) {
            const arc = Math.round(Math.sin(((s + 4) / 8) * Math.PI) * -2);
            plotBlend(wx + s, wy + arc, Math.abs(s) <= 2 ? [242, 254, 255] : [168, 232, 252], alpha);
          }
        }
      }
    }
  }

  public interactAt(mx: number, my: number): boolean {
    // 优先检测是否点中了陪伴小机器人
    if (this.state && !this.hideRobot && Math.hypot(mx - this.robot.screenX, my - (this.robot.screenY - 7)) < 14) {
      this.robot.onClick();
      return true;
    }

    let best: PixelSprite | null = null;
    let bd = 1e9;
    for (const o of this.sprites) {
      if (o.kind === 'tuft') continue;
      const hitR = o.species.startsWith('landmark:') ? Math.max(46, Math.min(72, o.maxD * 0.92)) : 32;
      const d = Math.hypot(mx - (o.bx + o.cx), my - (o.by + o.cy));
      if (d < hitR && d < bd) {
        bd = d;
        best = o;
      }
    }

    // 没点中具体物件，但点在水面/冰面：激起白色涟漪并惊动鱼群加速游开！
    if (!best) {
      if (this.state && (this.state.medium === 'water' || this.state.medium === 'coast' || this.state.medium === 'ice')) {
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          this.fxParticles.push({
            x: mx, y: my, vx: Math.cos(ang) * 0.65, vy: Math.sin(ang) * 0.32,
            life: 0, maxLife: 0.7, c: pack([225, 248, 255]), gravity: 0,
          });
        }
        for (const f of this.fish) f.spd = Math.min(0.16, f.spd + 0.05);
      }
      return false;
    }

    const dir = mx < best.bx + best.cx ? 1 : -1;
    const sp = best.species;

    // 0. 全 8 大地貌奇观主景 & 独立散件专属点击微交互（按奇观题材定制！）
    if (sp.startsWith('landmark:') || sp.startsWith('landmark_prop:')) {
      const lmId = sp.split(':')[1] ?? '';
      const cx = best.bx + best.cx;
      const topY = best.by - Math.round(best.height * 0.72);
      const midY = best.by - Math.round(best.height * 0.42);
      const spawn = (p: FxParticle) => {
        if (this.fxParticles.length < 240) this.fxParticles.push(p);
      };

      // 🎵 1) 音乐系奇观：塞壬竖琴礁 / 海螺音乐厅 / 星尘音乐盒 / 星弦竖琴光门 -> 涌出扭动上升的彩色像素音符 ♪
      if (
        lmId === 'siren-harp-reef' ||
        lmId === 'conch-shell-concert-hall' ||
        lmId === 'stardust-music-box-stage' ||
        lmId === 'constellation-harp-arch'
      ) {
        const cols: RGB[] = [[255, 236, 138], [156, 242, 255], [255, 180, 224], [214, 200, 255]];
        best.shakeVel += dir * 1.1;
        for (let i = 0; i < 7; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 32,
            y: midY - Math.random() * 14,
            vx: (Math.random() - 0.5) * 0.25,
            vy: -(0.38 + Math.random() * 0.32),
            life: 0,
            maxLife: 1.45 + Math.random() * 0.45,
            c: pack(cols[i % cols.length]!),
            gravity: -0.002,
            shape: 'note',
            wobble: 0.42 + Math.random() * 0.28,
            phase: i * 1.15,
          });
        }
        return true;
      }

      // 👻 2) 幽灵/暗黑奇幻系：深海幽灵帆船 / 搁浅轮船 / 幽灵南瓜稻草人 / 鬼火小径 / 女巫营地 -> 飘出半透明像素小幽灵 👻
      if (
        lmId === 'sunken-galleon-treasure' ||
        lmId === 'pirate-shipwreck-cove' ||
        lmId === 'ghost-pumpkin-scarecrow-bog' ||
        lmId === 'wisp-lantern-boardwalk' ||
        lmId === 'swamp-witch-cauldron-tree'
      ) {
        best.shakeVel += dir * 1.5;
        const gCols: RGB[] = [[198, 252, 255], [214, 188, 255], [168, 255, 214]];
        for (let i = 0; i < 4; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 28,
            y: midY - Math.random() * 10,
            vx: (Math.random() - 0.5) * 0.3,
            vy: -(0.34 + Math.random() * 0.25),
            life: 0,
            maxLife: 1.6 + Math.random() * 0.5,
            c: pack(gCols[i % gCols.length]!),
            gravity: -0.003,
            shape: 'ghost',
            wobble: 0.48,
            phase: i * 1.6,
          });
        }
        return true;
      }

      // 🌊 3) 废墟 / 巨浪 / 漩涡 / 水坝 / 码头：激起澎湃弧形白浪水花 + 晶莹水泡
      if (
        lmId === 'salt-stack-whirlpool' ||
        lmId === 'surf-shack-barrel-wave' ||
        lmId === 'abyssal-maelstrom-vortex' ||
        lmId === 'beaver-log-dam' ||
        lmId === 'harbor-wooden-crane-pier' ||
        lmId === 'sea-stack-natural-arch' ||
        lmId === 'cliffside-tidal-watermill' ||
        lmId === 'floating-raft-village'
      ) {
        for (let i = 0; i < 16; i++) {
          spawn({
            x: mx + (Math.random() - 0.5) * 18,
            y: my + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 1.35,
            vy: -(0.6 + Math.random() * 0.85),
            life: 0,
            maxLife: 0.65 + Math.random() * 0.35,
            c: pack(i % 2 === 0 ? [232, 252, 255] : [132, 224, 252]),
            gravity: 0.045,
          });
        }
        for (let i = 0; i < 5; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 30,
            y: midY,
            vx: (Math.random() - 0.5) * 0.22,
            vy: -(0.32 + Math.random() * 0.28),
            life: 0,
            maxLife: 1.15 + Math.random() * 0.35,
            c: pack([212, 248, 255]),
            gravity: -0.004,
            shape: 'bubble',
            wobble: 0.25,
            phase: i * 1.3,
          });
        }
        for (const f of this.fish) f.spd = Math.min(0.18, f.spd + 0.06);
        return true;
      }

      // 🐠 4) 水下海洋生态（海葵小丑鱼 / 海马 / 水母 / 灯笼鱼 / 珊瑚 / 巨藻 / 水晶鳐 / 海底穹顶）：吐出一串上升气泡 + 摇曳惊鱼
      if (
        lmId === 'anemone-clownfish-city' ||
        lmId === 'seahorse-seagrass-meadow' ||
        lmId === 'crystal-jellyfish-bell' ||
        lmId === 'abyssal-anglerfish-trench' ||
        lmId === 'leviathan-coral-reef' ||
        lmId === 'kelp-forest-sanctuary' ||
        lmId === 'crystal-manta-school' ||
        lmId === 'nautilus-subsea-dome'
      ) {
        best.shakeVel += dir * 2.0;
        for (let i = 0; i < 9; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 38,
            y: midY + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 0.2,
            vy: -(0.35 + Math.random() * 0.35),
            life: 0,
            maxLife: 1.2 + Math.random() * 0.5,
            c: pack(i % 3 === 0 ? [255, 250, 210] : [188, 244, 255]),
            gravity: -0.005,
            shape: 'bubble',
            wobble: 0.32,
            phase: i * 0.9,
          });
        }
        for (const f of this.fish) f.spd = Math.min(0.18, f.spd + 0.06);
        return true;
      }

      // 🐉🔥 5) 龙焰/火山/熔岩/烽火系：喷出炽热火焰火花 🔥 + 余烬
      if (
        lmId === 'dragon-egg-hatchery' ||
        lmId === 'magma-phoenix-pyre-nest' ||
        lmId === 'obsidian-forge' ||
        lmId === 'volcano-caldera-shrine' ||
        lmId === 'great-wall-beacon-tower' ||
        lmId === 'lava-minecart-foundry' ||
        lmId === 'magma-bridge-gate' ||
        lmId === 'desert-hotspring' ||
        lmId === 'basalt-giants-causeway' ||
        lmId === 'hydrothermal-black-smoker' ||
        lmId === 'fire-lotus-lava-springs' ||
        lmId === 'geothermal-obsidian-gearworks' ||
        lmId === 'crimson-obsidian-geode-forest' ||
        lmId === 'magma-beetle-nest' ||
        lmId === 'volcanic-lizard-habitat'
      ) {
        // 严禁把整个龙巢/冰川/房屋点击震飞，仅原地迸发炽热火焰火花！
        const fCols: RGB[] = [[255, 244, 152], [255, 148, 42], [244, 72, 34]];
        for (let i = 0; i < 12; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 24,
            y: topY + 6,
            vx: (Math.random() - 0.5) * 1.05,
            vy: -(0.65 + Math.random() * 0.85),
            life: 0,
            maxLife: 0.85 + Math.random() * 0.45,
            c: pack(fCols[i % fCols.length]!),
            gravity: 0.025,
            shape: i % 2 === 0 ? 'flame' : 'px',
            wobble: 0.18,
            phase: i,
          });
        }
        return true;
      }

      // 🌼🌸🍁🍃❄️ 6) 蒲公英 / 樱花 / 枫林 / 火焰巨蕨 / 各类森林 / 飘雪水晶球 / 雪人工坊：点击摇晃并飘落树叶/花瓣/绒毛/雪花 ✿
      if (
        lmId === 'giant-dandelion-meadow' ||
        lmId === 'sakura-shrine-hill' ||
        lmId === 'ember-crimson-maple-grove' ||
        lmId === 'flame-fern-primeval-forest' ||
        lmId === 'giant-banyan-treehouse' ||
        lmId === 'mangrove-stilt-houses' ||
        lmId === 'bald-cypress-knees' ||
        lmId === 'tuscan-vineyard-winery' ||
        lmId === 'nordic-snowglobe-village' ||
        lmId === 'snowman-workshop' ||
        lmId === 'snowy-pine-village' ||
        lmId === 'honeycomb-flower-estate'
      ) {
        best.shakeVel += dir * 2.2;
        const seedCols: RGB[] =
          lmId === 'sakura-shrine-hill'
            ? [[255, 198, 218], [255, 228, 238]]
            : lmId === 'ember-crimson-maple-grove' || lmId === 'flame-fern-primeval-forest'
              ? [[255, 118, 56], [246, 178, 64]]
              : lmId === 'giant-banyan-treehouse' || lmId === 'mangrove-stilt-houses' || lmId === 'bald-cypress-knees' || lmId === 'tuscan-vineyard-winery'
                ? [[132, 208, 96], [92, 168, 76]]
                : lmId === 'honeycomb-flower-estate'
                  ? [[255, 224, 96], [255, 248, 172]]
                  : [[255, 255, 255], [224, 246, 255]];
        for (let i = 0; i < 16; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 34,
            y: topY + (Math.random() - 0.5) * 18,
            vx: dir * (0.35 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.4,
            vy: -(0.22 + Math.random() * 0.35),
            life: 0,
            maxLife: 1.5 + Math.random() * 0.6,
            c: pack(seedCols[i % seedCols.length]!),
            gravity: 0.008,
            shape: 'seed',
            wobble: 0.45,
            phase: i * 0.85,
          });
        }
        return true;
      }

      // 🍄🕷️🐙🧪 7) 毒沼生物与秘境 / 硫磺彩泉：惊颤扭动 + 喷出荧光紫绿孢子/酸泡
      if (
        lmId === 'tentacle-bog-pit' ||
        lmId === 'abyssal-octopus-lair' ||
        lmId === 'spider-silk-canopy-web' ||
        lmId === 'carnivorous-pitcher-grove' ||
        lmId === 'giant-glow-mushroom' ||
        lmId === 'slime-mold-network' ||
        lmId === 'venom-alchemy-distillery' ||
        lmId === 'spore-lantern-bridge' ||
        lmId === 'glow-log-firefly-tunnel' ||
        lmId === 'bald-cypress-knees' ||
        lmId === 'dallol-sulfur-springs'
      ) {
        best.shakeVel += dir * 2.4;
        const spCols: RGB[] =
          lmId === 'dallol-sulfur-springs'
            ? [[238, 252, 88], [116, 246, 162]]
            : [[212, 148, 255], [136, 252, 172], [255, 198, 248]];
        for (let i = 0; i < 11; i++) {
          spawn({
            x: cx + (Math.random() - 0.5) * 34,
            y: midY + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 0.42,
            vy: -(0.3 + Math.random() * 0.4),
            life: 0,
            maxLife: 1.25 + Math.random() * 0.45,
            c: pack(spCols[i % spCols.length]!),
            gravity: -0.004,
            shape: 'spore',
            wobble: 0.34,
            phase: i * 1.05,
          });
        }
        return true;
      }

      // 🐧🐢🐑🦦🐻 8) 萌宠与动物奇观：稳固底座不把房子/冰川一起震飞，温柔飘出像素爱心 ♥（水生动物叠加水花气泡）
      if (
        lmId === 'emperor-penguin-colony' ||
        lmId === 'polar-bear-glacier-den' ||
        lmId === 'glacial-whale-breach' ||
        lmId === 'sea-turtle-lagoon' ||
        lmId === 'sea-otter-shell-raft-cove' ||
        lmId === 'hermit-crab-shell-town' ||
        lmId === 'puffin-sea-cliff' ||
        lmId === 'red-barn-sheep-pasture' ||
        lmId === 'bamboo-koi-courtyard' ||
        lmId === 'giant-toad-lotus-throne' ||
        lmId === 'sunken-gator-totem-altar' ||
        lmId === 'aurora-reindeer-sleigh-post' ||
        lmId === 'celestial-constellation-whale'
      ) {
        best.shakeVel += dir * 0.55;
        const heartCount = lmId === 'sea-turtle-lagoon' ? 5 : 3;
        for (let i = 0; i < heartCount; i++) {
          const offset = i - (heartCount - 1) / 2;
          spawn({
            x: cx + offset * 10,
            y: topY - (i % 2) * 5,
            vx: offset * 0.12,
            vy: -(0.36 + (i % 3) * 0.07),
            life: 0,
            maxLife: 1.35 + (i % 2) * 0.2,
            c: pack(i % 2 === 1 ? [255, 92, 142] : [255, 152, 190]),
            gravity: 0,
            shape: 'heart',
            wobble: 0.24,
            phase: i * 1.2,
          });
        }
        if (lmId === 'sea-turtle-lagoon' || lmId === 'sea-otter-shell-raft-cove' || lmId === 'glacial-whale-breach') {
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            spawn({
              x: cx + Math.cos(ang) * 14,
              y: midY + 10 + Math.sin(ang) * 6,
              vx: Math.cos(ang) * 0.55,
              vy: Math.sin(ang) * 0.24 - 0.16,
              life: 0,
              maxLife: 0.85,
              c: pack([210, 246, 255]),
              gravity: 0.008,
            });
          }
        }
        return true;
      }

      // 🏺🦴 9) 考古化石与兵马俑：扬起火山灰/黄土尘屑 + 发现闪耀金星 ✦
      if (lmId === 'volcanic-fossil-bed' || lmId === 'terracotta-excavation-pit' || lmId === 'amber-leviathan' || lmId === 'frozen-mammoth-glacier') {
        const dustC: RGB = lmId === 'volcanic-fossil-bed' ? [146, 128, 134] : lmId === 'frozen-mammoth-glacier' ? [216, 246, 255] : [214, 178, 126];
        for (let i = 0; i < 12; i++) {
          spawn({
            x: mx + (Math.random() - 0.5) * 24,
            y: my + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 0.85,
            vy: -(0.35 + Math.random() * 0.55),
            life: 0,
            maxLife: 0.9 + Math.random() * 0.4,
            c: pack(i % 4 === 0 ? [255, 232, 132] : dustC),
            gravity: i % 4 === 0 ? -0.002 : 0.02,
            shape: i % 4 === 0 ? 'star' : 'px',
          });
        }
        return true;
      }

      // ✨🏛️ 10) 其余全部奇观（星光/珍珠宫/灯塔/古堡/村落/绿洲/金字塔/石像/裂谷等）：按地貌迸发专属星芒 ✦ 并切换暖灯！
      if (best.glows.length > 0) best.lightOn = !best.lightOn;
      const starCols: RGB[] =
        this.state?.medium === 'starlight' || lmId === 'giant-pearl-clam-palace'
          ? [[255, 250, 204], [166, 232, 255], [220, 192, 255]]
          : this.state?.medium === 'ice'
            ? [[232, 252, 255], [124, 236, 255]]
            : this.state?.medium === 'sand'
              ? [[255, 224, 124], [248, 188, 92]]
              : [[255, 238, 152], [186, 242, 198]];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        spawn({
          x: cx + Math.cos(ang) * 14,
          y: midY + Math.sin(ang) * 7,
          vx: Math.cos(ang) * 0.42,
          vy: -(0.32 + Math.random() * 0.35),
          life: 0,
          maxLife: 1.15 + Math.random() * 0.35,
          c: pack(starCols[i % starCols.length]!),
          gravity: -0.002,
          shape: 'star',
          wobble: 0.16,
          phase: i * 0.9,
        });
      }
      return true;
    }

    // 1. 树木：弹性摇树 + 落叶（1.5~2.7秒自动复原）
    if (best.sheddable) {
      best.shakeVel += dir * 2.4;
      best.shakes += 1;
      const thr = Math.max(0, 1 - best.shakes * 0.14);
      for (let i = 0; i < best.n; i++) {
        if (!best.alive[i] || !best.leaf[i]) continue;
        const dist = Math.hypot(best.px[i]! - best.cx, best.py[i]! - best.cy) / best.maxD;
        if (dist > thr * 0.85 && Math.random() < 0.22 + (dist - thr) * 0.8) {
          this.detachLeaf(best, i, best.bx + best.px[i]!, best.by + best.py[i]!, dir * 0.55);
        }
      }
      return true;
    }

    // 2. 火山 / 熔岩喷泉 / 岩浆池 / 硫磺喷口：稳如泰山绝不跳起！只从喷口喷出一簇火星！
    if (['volcanoMount', 'eruptionPillar', 'lavaGeyser', 'magmaPool', 'sulfurVent'].includes(sp)) {
      for (let i = 0; i < 14; i++) {
        this.fxParticles.push({
          x: best.bx + (Math.random() - 0.5) * 5,
          y: best.by - best.height * 0.88,
          vx: (Math.random() - 0.5) * 1.1,
          vy: -(0.8 + Math.random() * 1.1),
          life: 0, maxLife: 0.8 + Math.random() * 0.4,
          c: pack(i % 2 === 0 ? [255, 232, 110] : [250, 98, 35]),
          gravity: 0.04,
        });
      }
      return true;
    }

    // 3. 毒沼触手 / 毒洼 / 炼金大锅：绝不跳起！触手受惊扭动 + 冒出上升荧光绿毒泡
    if (['tentacle', 'tentacleKing', 'toxicPool', 'alchemyCauldron', 'giantShroom'].includes(sp)) {
      if (sp === 'tentacle' || sp === 'tentacleKing') best.shakeVel += dir * 2.8;
      for (let i = 0; i < 10; i++) {
        this.fxParticles.push({
          x: best.bx + (Math.random() - 0.5) * 8,
          y: best.by - best.height * 0.5,
          vx: (Math.random() - 0.5) * 0.35,
          vy: -(0.3 + Math.random() * 0.45),
          life: 0, maxLife: 1.0 + Math.random() * 0.4,
          c: pack(i % 2 === 0 ? [175, 255, 110] : [205, 145, 255]),
          gravity: -0.004,
        });
      }
      return true;
    }

    // 4. 活体动物（鲸鱼/乌贼/海龟/白鹿/企鹅/北极熊/独角鲸/骆驼/星海巨水母）：轻跳 + 爱心/水花
    if (['giantWhale', 'giantSquid', 'giantTurtle', 'whiteDeer', 'penguins', 'polarBear', 'narwhal', 'camelCaravan', 'astralJelly'].includes(sp)) {
      if (best.jumpY >= -0.5) best.jumpVel = -1.6;
      this.fxParticles.push({
        x: best.bx, y: best.by - best.height - 3, vx: 0, vy: -0.32,
        life: 0, maxLife: 1.2, c: pack([255, 110, 150]), gravity: 0, shape: 'heart',
      });
      if (['giantWhale', 'giantSquid', 'giantTurtle', 'narwhal'].includes(sp)) {
        for (let i = 0; i < 8; i++) {
          this.fxParticles.push({
            x: best.bx + (Math.random() - 0.5) * 10, y: best.by - 1,
            vx: (Math.random() - 0.5) * 1.0, vy: -(0.45 + Math.random() * 0.65),
            life: 0, maxLife: 0.65, c: pack([225, 248, 255]), gravity: 0.04,
          });
        }
      }
      return true;
    }

    // 5. 帆船 / 浮标：绝不跳起！仅轻轻左右摇晃 + 激起几颗白浪水花
    if (sp === 'sailboat' || sp === 'buoy') {
      best.shakeVel += dir * 1.8;
      for (let i = 0; i < 7; i++) {
        this.fxParticles.push({
          x: best.bx + (Math.random() - 0.5) * 8, y: best.by,
          vx: (Math.random() - 0.5) * 0.8, vy: -(0.35 + Math.random() * 0.45),
          life: 0, maxLife: 0.6, c: pack([225, 248, 255]), gravity: 0.035,
        });
      }
      return true;
    }

    // 6. 带灯建筑（灯塔/茶楼/楼阁/风车/海滨木屋/高脚棚/冰屋/石灯笼/浑天仪）：绝不跳起、绝不撒金光！只开关暖灯/灯塔光束
    if (best.glows.length > 0 && ['lighthouse', 'teahouse', 'pagoda', 'windmill', 'beachHut', 'stiltHouse', 'igloo', 'stoneLantern', 'orrery'].includes(sp)) {
      best.lightOn = !best.lightOn;
      return true;
    }

    // 7. 岛屿/礁石/拱门/山脉/金字塔/宫殿/冰山/岩石：稳如泰山，绝不跳起、绝不乱撒金光！只掉 3 颗极微小的石屑/沙粒/雪末
    const dustCol = this.state?.medium === 'ice' ? [235, 250, 255] : this.state?.medium === 'sand' ? [235, 205, 145] : [165, 165, 175];
    for (let i = 0; i < 3; i++) {
      this.fxParticles.push({
        x: mx + (Math.random() - 0.5) * 4, y: my,
        vx: (Math.random() - 0.5) * 0.45, vy: -(0.2 + Math.random() * 0.3),
        life: 0, maxLife: 0.45, c: pack(dustCol as RGB), gravity: 0.04,
      });
    }
    return true;
  }

  private detachLeaf(o: PixelSprite, i: number, x: number, y: number, impulse: number): void {
    o.alive[i] = 0;
    // 1.5 ~ 2.7 秒后自动重新长回枝头，绝不一直秃着！
    o.regrowAt[i] = this.curTime + 1.5 + Math.random() * 1.2;
    if (this.particles.length > 1800) return;
    this.particles.push({
      x,
      y,
      gy: o.by + (Math.random() - 0.5) * 6,
      vx: impulse + (Math.random() - 0.5) * 0.5,
      vy: -Math.random() * 0.35,
      c: o.col[i]!,
      f: Math.random() * 6.28,
    });
  }

  private setPx(x: number, y: number, c: number): void {
    if (x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
      this.frameBuf[y * DIORAMA_W + x] = c;
    }
  }

  public renderFrame(ctx: CanvasRenderingContext2D, imgData: ImageData, time: number, dt: number, wind: WindMode, dir: 1 | -1, growthTurn: number | null = null): void {
    this.curTime = time;
    const st = this.state;
    if (!st) return;
    const out = new Uint32Array(imgData.data.buffer);
    this.frameBuf.set(this.bakedBase);

    // 1. 仅更新动态表面像素（水体焦散 / 原地柔和岩浆呼吸；液态星光已升级为下方独立稀疏呼吸星点！）
    const tShift = Math.floor(time * 5);
    for (let i = 0; i < this.animCells.length; i++) {
      const cell = this.animCells[i]!;
      if (cell.wave === 1) {
        if (((cell.x + tShift + cell.y * 2) % 23) === 0 && valueNoise2(cell.x >> 1, cell.y >> 1, 3) > 0.68) {
          this.frameBuf[cell.idx] = WATER_CAUSTIC_PACKED;
        }
      } else if (cell.wave === 2) {
        const ph = valueNoise2(cell.x >> 2, cell.y >> 2, 17) * 6.28;
        if (Math.sin(time * 1.8 + ph) > 0.72) {
          this.frameBuf[cell.idx] = LAVA_PULSE_PACKED;
        }
      }
    }

    if (growthTurn !== null && growthTurn < 1) {
      const fade = Math.min(1, (1 - growthTurn) * 7);
      for (const pixel of this.surfaceRim) {
        const behind = (growthTurn - pixel.turn + 1) % 1;
        const trail = Math.max(0, 1 - behind / 0.28);
        blendPixel(this.frameBuf, pixel.index, [255, 221, 133], fade * (0.32 + 0.68 * trail));
      }
    }

    // 1.5 液态星光：稀疏且错落有致的呼吸星点（缓慢一闪一亮，静谧优雅）
    for (const sp of this.starPoints) {
      const breath = Math.pow(0.5 + 0.5 * Math.sin(time * sp.spd + sp.ph), 2.8);
      if (breath < 0.08) continue;
      blendPixel(this.frameBuf, sp.y * DIORAMA_W + sp.x, sp.col, breath);
      if (sp.big && breath > 0.45) {
        const arm = (breath - 0.35) * 0.75;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const sx = sp.x + dx, sy = sp.y + dy;
          if (sx >= 0 && sx < DIORAMA_W && sy >= 0 && sy < DIORAMA_H) {
            blendPixel(this.frameBuf, sy * DIORAMA_W + sx, sp.col, arm);
          }
        }
      }
    }

    // 1.6 流沙漩涡（旋转吸入的金沙波纹）
    if (this.sandVortex) {
      const v = this.sandVortex;
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2 - time * 1.6;
        const spiral = ((k / 24 + time * 0.25) % 1);
        const px = Math.round(v.x + Math.cos(ang) * v.rx * spiral);
        const py = Math.round(v.y + Math.sin(ang) * v.ry * spiral);
        if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
          const col: RGB = spiral < 0.35 ? [112, 82, 46] : spiral < 0.7 ? [184, 142, 86] : [238, 206, 148];
          blendPixel(this.frameBuf, py * DIORAMA_W + px, col, 0.72);
        }
      }
    }

    // 1.7 《饥荒》风微缩地形奇遇：仅在无主景奇观挂载时显示，避免在每个陆地左上角莫名出现一团碍眼小红火！
    if (this.setPiece && !this.activeLandmark) {
      const sp = this.setPiece;
      const isNightNow = AMBIENCE_REGISTRY[st.ambience].isDark;
      const pulse = 0.72 + 0.28 * Math.sin(time * 7.5);
      if (sp.kind === 'campfire_ring' || sp.kind === 'desert_camp') {
        // 石块圈 / 枯骨围栏 + 跳动像素小篝火
        const ringPts = [[-5, 0], [5, 0], [-3, -2], [3, -2], [-3, 2], [3, 2]] as const;
        const stoneCol = pack(sp.kind === 'desert_camp' ? [232, 222, 202] : [132, 138, 146]);
        for (const [rx, ry] of ringPts) {
          this.setPx(sp.x + rx, sp.y + ry, stoneCol);
          this.setPx(sp.x + rx + 1, sp.y + ry, stoneCol);
        }
        // 篝火木柴 + 摇曳火苗
        this.setPx(sp.x - 1, sp.y + 1, pack([92, 56, 36]));
        this.setPx(sp.x + 1, sp.y + 1, pack([92, 56, 36]));
        const swayF = Math.round(Math.sin(time * 9) * 0.8);
        this.setPx(sp.x, sp.y, pack([255, 138, 42]));
        this.setPx(sp.x - 1, sp.y, pack([240, 92, 32]));
        this.setPx(sp.x + 1, sp.y, pack([240, 92, 32]));
        this.setPx(sp.x + swayF, sp.y - 1, pack([255, 218, 92]));
        this.setPx(sp.x + swayF, sp.y - 2, pack([255, 244, 175]));
        // 深夜安全感大暖光圈（《饥荒》最经典的营火安全区！）
        const glowR = isNightNow ? 18 : 8;
        for (let dy = -glowR; dy <= glowR; dy++) {
          for (let dx = -glowR; dx <= glowR; dx++) {
            const d = Math.hypot(dx, dy * 1.45);
            if (d > glowR) continue;
            const gx = sp.x + dx, gy = sp.y + dy;
            if (gx >= 0 && gx < DIORAMA_W && gy >= 0 && gy < DIORAMA_H) {
              blendPixel(this.frameBuf, gy * DIORAMA_W + gx, [255, 184, 92], (1 - d / glowR) * (isNightNow ? 0.34 : 0.14) * pulse);
            }
          }
        }
      } else if (sp.kind === 'shroom_ring') {
        // 毒沼荧光蘑菇环 + 幽绿微光圈
        const pts = [[-5, 0], [5, 0], [-3, -2], [3, -2], [0, 3]] as const;
        for (const [rx, ry] of pts) {
          this.setPx(sp.x + rx, sp.y + ry, pack([225, 215, 240]));
          this.setPx(sp.x + rx, sp.y + ry - 1, pack([158, 252, 118]));
          this.setPx(sp.x + rx + 1, sp.y + ry - 1, pack([118, 224, 92]));
        }
        const glowR = isNightNow ? 15 : 7;
        for (let dy = -glowR; dy <= glowR; dy++) {
          for (let dx = -glowR; dx <= glowR; dx++) {
            const d = Math.hypot(dx, dy * 1.45);
            if (d > glowR) continue;
            const gx = sp.x + dx, gy = sp.y + dy;
            if (gx >= 0 && gx < DIORAMA_W && gy >= 0 && gy < DIORAMA_H) {
              blendPixel(this.frameBuf, gy * DIORAMA_W + gx, [135, 245, 110], (1 - d / glowR) * (isNightNow ? 0.28 : 0.12) * pulse);
            }
          }
        }
      } else {
        // 冰海月岛蓝光玻璃晶阵
        for (const [rx, ry, hh] of [[-4, 1, 4], [0, -1, 6], [4, 1, 4]] as const) {
          for (let k = 0; k < hh; k++) {
            this.setPx(sp.x + rx, sp.y + ry - k, pack(k === hh - 1 ? [245, 254, 255] : [132, 222, 252]));
          }
        }
        const glowR = isNightNow ? 14 : 7;
        for (let dy = -glowR; dy <= glowR; dy++) {
          for (let dx = -glowR; dx <= glowR; dx++) {
            const d = Math.hypot(dx, dy * 1.45);
            if (d > glowR) continue;
            const gx = sp.x + dx, gy = sp.y + dy;
            if (gx >= 0 && gx < DIORAMA_W && gy >= 0 && gy < DIORAMA_H) {
              blendPixel(this.frameBuf, gy * DIORAMA_W + gx, [155, 232, 255], (1 - d / glowR) * (isNightNow ? 0.28 : 0.12) * pulse);
            }
          }
        }
      }
    }

    // 1.8 《饥荒》风沙漠风滚草（随风滚来滚去并轻盈弹跳）
    if (this.tumbleweeds.length > 0) {
      const seedNumTw = hashString(st.tileSeed);
      const wMul = wind === 'calm' ? 0.35 : wind === 'breezy' ? 1.0 : 2.1;
      for (const tw of this.tumbleweeds) {
        tw.u += tw.spd * wMul * dir * (dt / 60);
        tw.v += Math.sin(time * 1.4 + tw.ph) * 0.015 * (dt / 60);
        tw.rot += wMul * dir * 0.14 * dt;
        if (tw.u > 0.9) tw.u = 0.1;
        if (tw.u < 0.1) tw.u = 0.9;
        if (!isInsideFootprint(tw.u, tw.v, seedNumTw, 'sand')) continue;
        if (this.sandOasis && sandOasisNormDist(this.sandOasis, tw.u, tw.v, 0) < 1) continue;
        const p = projectUV(tw.u, tw.v);
        const elev = Math.round(surfaceHeight('sand', tw.u, tw.v, seedNumTw, st.activeSlots, this.sandOasis));
        const hop = Math.abs(Math.sin(time * 5.2 * wMul + tw.ph)) * 3.2;
        const cx = Math.round(p.x);
        const cy = Math.round(p.y - elev - 2 - hop);
        const cDark = pack([130, 96, 56]);
        const cLit = pack([188, 148, 92]);
        const phaseBit = Math.floor(Math.abs(tw.rot)) & 1;
        for (const [ox, oy] of [[-1, -1], [0, -2], [1, -1], [-2, 0], [0, 0], [2, 0], [-1, 1], [1, 1]] as const) {
          this.setPx(cx + ox, cy + oy, ((ox + oy + phaseBit) & 1) === 0 ? cLit : cDark);
        }
      }
    }

    // 1.9 《饥荒》风毒沼潜伏触手（平时只冒紫泡，每隔几秒突然探出扭动挥舞再缩回泥里！）
    for (const lk of this.swampLurkers) {
      const cyc = (time + lk.ph) % lk.period;
      if (cyc < 1.8) {
        // 探出阶段：平滑伸出 → 挥舞 → 缩回
        const pop = Math.sin((cyc / 1.8) * Math.PI);
        const hLen = Math.max(1, Math.round(pop * 11));
        for (let s = 0; s < hLen; s++) {
          const wx = Math.round(Math.sin(time * 9 + s * 0.65) * (s * 0.22));
          this.setPx(lk.x + wx, lk.y - s, pack(s > hLen - 3 ? [196, 122, 232] : [118, 66, 156]));
          if (s % 2 === 0) this.setPx(lk.x + wx + 1, lk.y - s, pack([158, 92, 198]));
        }
      } else if (cyc > lk.period - 1.2) {
        // 潜伏预告：泥沼里冒出 1 颗紫色毒泡
        const by = Math.round(lk.y - (cyc - (lk.period - 1.2)) * 4);
        this.setPx(lk.x, by, pack([195, 128, 245]));
      }
    }

    // 2. 深层剖面动态生物（双帧摆尾鱼群 + 水母 + 气泡）
    const blockThick = getBlockThick(st.medium);
    for (const f of this.fish) {
      f.t += f.dir * f.spd * dt * 0.016;
      if (f.t > f.tMax) { f.t = f.tMax; f.dir = -1; }
      if (f.t < f.tMin) { f.t = f.tMin; f.dir = 1; }
      const pos = sideToXY(f.side, f.t, f.depth + Math.sin(time * 3 + f.ph) * 0.025, blockThick);
      const c = pack(f.col);
      const cTail = pack([f.col[0] * 0.8, f.col[1] * 0.8, f.col[2] * 0.8]);
      this.setPx(pos.x, pos.y, c);
      this.setPx(pos.x + f.dir, pos.y, c);
      this.setPx(pos.x, pos.y - 1, c);
      this.setPx(pos.x - f.dir, pos.y, cTail);
      this.setPx(pos.x - f.dir * 2, pos.y + (Math.sin(time * 12 + f.ph) > 0 ? -1 : 1), cTail);
    }
    for (const j of this.jellies) {
      const pos = sideToXY(j.side, j.t + Math.sin(time * 0.8 + j.ph) * 0.03, j.depth + Math.sin(time * 1.8 + j.ph) * 0.06, blockThick);
      const c = pack([245, 195, 255]);
      const c2 = pack([200, 155, 245]);
      this.setPx(pos.x, pos.y - 1, c);
      this.setPx(pos.x - 1, pos.y, c);
      this.setPx(pos.x, pos.y, c);
      this.setPx(pos.x + 1, pos.y, c);
      this.setPx(pos.x - 1, pos.y + 1, c2);
      this.setPx(pos.x + 1, pos.y + 1, c2);
      this.setPx(pos.x, pos.y + 2, c2);
    }
    // 2.5 水下深海巨兽（巡游蓝鲸 / 潜伏巨型乌贼）
    for (const sb of this.subBeasts) {
      sb.t += sb.dir * sb.spd * dt * 0.016;
      if (sb.t > 0.82) { sb.t = 0.82; sb.dir = -1; }
      if (sb.t < 0.18) { sb.t = 0.18; sb.dir = 1; }
      const pos = sideToXY(sb.side, sb.t, sb.depth + Math.sin(time * 1.4 + sb.ph) * 0.03, blockThick);
      if (sb.kind === 'whale') {
        const body = pack([32, 66, 108]), belly = pack([135, 185, 220]);
        for (let dx = -7; dx <= 7; dx++) {
          this.setPx(pos.x + dx, pos.y, body);
          if (Math.abs(dx) <= 5) this.setPx(pos.x + dx, pos.y - 1, body);
          if (Math.abs(dx) <= 4) this.setPx(pos.x + dx, pos.y + 1, belly);
        }
        const tailX = pos.x - sb.dir * 8;
        const flap = Math.sin(time * 4 + sb.ph) > 0 ? -1 : 1;
        this.setPx(tailX, pos.y + flap, body);
        this.setPx(tailX - sb.dir, pos.y + flap * 2, body);
      } else {
        // 水下巨型乌贼（圆头 + 摆动触手）
        const c1 = pack([175, 58, 92]), c2 = pack([235, 115, 145]), eye = pack([255, 228, 110]);
        for (let dx = -3; dx <= 3; dx++) for (let dy = -2; dy <= 1; dy++) this.setPx(pos.x + dx, pos.y + dy, dy < 0 ? c2 : c1);
        this.setPx(pos.x + sb.dir * 2, pos.y, eye);
        for (let k = -2; k <= 2; k += 2) {
          for (let s = 1; s <= 5; s++) {
            const wy = Math.round(Math.sin(time * 5 + s + k) * 1.1);
            this.setPx(pos.x - sb.dir * (3 + s), pos.y + k + wy, c1);
          }
        }
      }
    }
    for (const b of this.bubbles) {
      b.depth -= b.spd * dt * 0.016;
      if (b.depth < 0.08) b.depth = 0.76;
      const pos = sideToXY(b.side, b.t + Math.sin(time * 5 + b.depth * 10) * 0.008, b.depth, blockThick);
      this.setPx(pos.x, pos.y, pack([210, 245, 255]));
    }

    // 2.55 8 种生态箱体边缘垂落奇观（带随机冷却，每次只偶尔飘落 1~2 颗，克制且有惊喜感！）
    const dtSec = dt / 60;
    for (const dr of this.edgeDrips) {
      if (dr.cooldown > 0) {
        dr.cooldown -= dtSec;
        continue;
      }
      dr.fall += dr.spd * dtSec;
      if (dr.fall >= 1) {
        dr.fall = 0;
        // 掉完一次后随机休息 2.6~6.8 秒，并换一个新的边缘落点，真正做到“偶尔掉一两下”！
        dr.cooldown = (dr.kind === 'sand' ? 1.8 : 2.8) + Math.random() * 4.2;
        dr.t = 0.14 + Math.random() * 0.72;
        continue;
      }
      const basePos = sideToXY(dr.side, dr.t, 0.98, blockThick);
      const dropY = Math.round(basePos.y + dr.fall * dr.maxDrop);
      const fade = dr.fall < 0.7 ? 1 : clamp(1 - (dr.fall - 0.7) / 0.3, 0, 1);

      if (dr.kind === 'sand') {
        // 细密流沙持续向下漏出 + 底部微微飘散
        const swayX = Math.round(Math.sin(time * 4 + dr.ph + dr.fall * 5) * (dr.fall * 1.8));
        const sx = basePos.x + swayX;
        if (sx >= 0 && sx < DIORAMA_W && dropY >= 0 && dropY < DIORAMA_H) {
          blendPixel(this.frameBuf, dropY * DIORAMA_W + sx, [226, 190, 130], fade * 0.9);
          if (dropY - 2 >= 0) blendPixel(this.frameBuf, (dropY - 2) * DIORAMA_W + sx, [196, 158, 102], fade * 0.55);
        }
      } else if (dr.kind === 'water') {
        // 悬空水箱垂落的透明水丝与闪烁水滴
        const sx = basePos.x;
        if (sx >= 0 && sx < DIORAMA_W && dropY >= 0 && dropY < DIORAMA_H) {
          blendPixel(this.frameBuf, dropY * DIORAMA_W + sx, [215, 246, 255], fade * 0.9);
          if (dropY - 1 >= 0) blendPixel(this.frameBuf, (dropY - 1) * DIORAMA_W + sx, [120, 205, 232], fade * 0.65);
        }
      } else if (dr.kind === 'ice') {
        // bling-bling 闪烁的小冰块（菱形微光冰晶）
        const bling = 0.55 + 0.45 * Math.sin(time * 9 + dr.ph);
        const sx = basePos.x + Math.round(Math.sin(dr.fall * 4 + dr.ph) * 1.2);
        for (const [ox, oy, c] of [[0, 0, [245, 253, 255]], [1, 0, [160, 224, 245]], [0, 1, [160, 224, 245]], [1, 1, [215, 246, 255]]] as [number, number, RGB][]) {
          const px = sx + ox, py = dropY + oy;
          if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
            blendPixel(this.frameBuf, py * DIORAMA_W + px, c, fade * bling);
          }
        }
      } else if (dr.kind === 'star') {
        // 液态星光下坠的微缩像素流星 / 十字星形
        const sx = basePos.x + Math.round(dr.fall * (dr.side === 0 ? -5 : 5));
        const twinkle = 0.6 + 0.4 * Math.sin(time * 6 + dr.ph);
        for (const [ox, oy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const px = sx + ox, py = dropY + oy;
          if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
            blendPixel(this.frameBuf, py * DIORAMA_W + px, ox === 0 && oy === 0 ? [255, 248, 210] : [180, 210, 255], fade * twinkle * (ox === 0 && oy === 0 ? 1 : 0.65));
          }
        }
      } else if (dr.kind === 'venom') {
        // 毒沼边缘黏稠拉丝滴落的荧光绿毒液
        const sx = basePos.x;
        const stretch = dr.fall < 0.28 ? Math.round(dr.fall * 14) : 2;
        for (let k = 0; k <= stretch; k++) {
          const py = dropY - k;
          if (sx >= 0 && sx < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
            blendPixel(this.frameBuf, py * DIORAMA_W + sx, k === 0 ? [185, 255, 110] : [115, 215, 78], fade * (k === 0 ? 0.95 : 0.55));
          }
        }
      } else if (dr.kind === 'lava') {
        // 岩浆边缘滴落的炽热熔岩滴 + 火星尾
        const sx = basePos.x;
        if (sx >= 0 && sx < DIORAMA_W && dropY >= 0 && dropY < DIORAMA_H) {
          blendPixel(this.frameBuf, dropY * DIORAMA_W + sx, [255, 224, 110], fade);
          if (dropY - 1 >= 0) blendPixel(this.frameBuf, (dropY - 1) * DIORAMA_W + sx, [245, 95, 32], fade * 0.85);
          if (dropY - 2 >= 0) blendPixel(this.frameBuf, (dropY - 2) * DIORAMA_W + sx, [160, 42, 24], fade * 0.5);
        }
      } else if (dr.kind === 'gem') {
        // 陆地地下矿层掉落的闪烁小宝石碎屑
        const sx = basePos.x;
        const gCol: RGB = dr.side === 0 ? [125, 225, 250] : [235, 155, 245];
        if (sx >= 0 && sx < DIORAMA_W && dropY >= 0 && dropY < DIORAMA_H) {
          blendPixel(this.frameBuf, dropY * DIORAMA_W + sx, [255, 255, 255], fade * 0.95);
          if (sx + 1 < DIORAMA_W) blendPixel(this.frameBuf, dropY * DIORAMA_W + sx + 1, gCol, fade * 0.85);
        }
      } else {
        // 陆地边缘打着旋儿飘落的像素绿叶
        const sx = basePos.x + Math.round(Math.sin(time * 3.2 + dr.ph + dr.fall * 6) * 4);
        if (sx >= 0 && sx < DIORAMA_W && dropY >= 0 && dropY < DIORAMA_H) {
          blendPixel(this.frameBuf, dropY * DIORAMA_W + sx, [132, 204, 88], fade * 0.9);
          if (sx + 1 < DIORAMA_W) blendPixel(this.frameBuf, dropY * DIORAMA_W + sx + 1, [92, 162, 62], fade * 0.7);
        }
      }
    }

    // 2.6 纯水域 / 滨海动态随机白色海浪（随风向飘移、涌起又消散的不规则白浪花）
    if (this.waveCrests.length > 0) {
      const seedNum = hashString(st.tileSeed);
      const wMul = wind === 'calm' ? 0.45 : wind === 'breezy' ? 1.0 : 2.1;
      for (const wc of this.waveCrests) {
        wc.u += wc.spd * wMul * dir * dt * 0.016;
        wc.v += Math.sin(time * 0.7 + wc.ph) * 0.008 * dt * 0.016;
        if (wc.u > 0.92) wc.u = 0.1;
        if (wc.u < 0.08) wc.u = 0.9;
        if (st.medium === 'coast') {
          const shore = coastShoreV(wc.u, seedNum);
          if (wc.v < shore + 0.04) wc.v = shore + 0.08;
          if (wc.v > 0.92) wc.v = shore + 0.06;
        } else {
          if (wc.v > 0.92) wc.v = 0.1;
          if (wc.v < 0.08) wc.v = 0.9;
        }
        // 只在开阔水面画白浪，遇到立体隆起的海岛/礁石自动避让
        if (!isInsideFootprint(wc.u, wc.v, seedNum, st.medium)) continue;
        if (surfaceHeight(st.medium, wc.u, wc.v, seedNum, st.activeSlots) > 0.35) continue;

        const lifePulse = Math.sin(time * (1.4 + wc.spd * 12) + wc.ph);
        if (lifePulse < -0.15) continue; // 间歇性涌起与消散，不是死板常驻横线
        const alpha = clamp((lifePulse + 0.15) * wc.amp * 0.85, 0, 0.9);
        const center = projectUV(wc.u, wc.v);
        const half = Math.max(2, Math.round(wc.len * (0.55 + 0.45 * alpha) * 0.5));
        for (let s = -half; s <= half; s++) {
          const frac = s / (half + 0.5);
          const wx = Math.round(center.x + s * 1.1);
          const wy = Math.round(center.y + s * 0.32 - (1 - frac * frac) * (1.2 + wc.curve));
          if (wx >= 0 && wx < DIORAMA_W && wy >= 0 && wy < DIORAMA_H) {
            const crestA = alpha * (1 - Math.abs(frac) * 0.55);
            blendPixel(this.frameBuf, wy * DIORAMA_W + wx, [242, 252, 255], crestA);
            if (Math.abs(s) <= 1 && crestA > 0.45 && wy - 1 >= 0) {
              blendPixel(this.frameBuf, (wy - 1) * DIORAMA_W + wx, [255, 255, 255], crestA * 0.7);
            }
          }
        }
      }
    }

    // L7 流星
    if (st.hasShootingStar) {
      const s = (time * 0.35) % 1;
      if (s < 0.25) {
        const k = s / 0.25;
        for (let i = 0; i < 8; i++) {
          this.setPx(Math.round(45 + k * 180 - i * 2), Math.round(12 + k * 24 - i), pack([255 - i * 18, 240 - i * 18, 200 - i * 18]));
        }
      }
    }

    // 落叶短暂留地后自然渐隐消散（绝不永久堆积）
    for (const [key, item] of this.piles) {
      if (time >= item.expireAt) {
        this.piles.delete(key);
        continue;
      }
      const alpha = clamp((item.expireAt - time) / item.maxLife, 0, 1);
      const [xs, ys] = key.split(',');
      const px = Number(xs);
      const py = Number(ys);
      if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
        const r = item.c & 255;
        const g = (item.c >> 8) & 255;
        const b = (item.c >> 16) & 255;
        blendPixel(this.frameBuf, py * DIORAMA_W + px, [r, g, b], alpha);
      }
    }

    // 3. 地表精灵（弹簧阻尼摇树 + 微风/风暴）
    const windSpeed = wind === 'calm' ? 0.12 : wind === 'breezy' ? 0.9 : 2.3;
    const base = windSpeed * dir;
    const gust = (Math.sin(time * 0.9) * 0.5 + Math.sin(time * 2.3 + 1) * 0.3) * (wind === 'storm' ? 1.5 : 0.45);
    const wv = base * 0.7 + gust * Math.abs(base);
    const stormDrop = wind === 'storm' ? 0.0003 * dt : wind === 'breezy' ? 0.000018 * dt : 0;
    const isNight = AMBIENCE_REGISTRY[st.ambience].isDark;
    const ambCfg = AMBIENCE_REGISTRY[st.ambience];
    const ambTint = hex(ambCfg.tint);
    const ambTone = (c: RGB) => mix(c, ambTint, ambCfg.tintAmount);
    const seedNumCur = hashString(st.tileSeed);

    // 更新陪伴小机器人状态机（支持全地皮随机漫游 + 8 种生态专属形态 + 双地形自动切换 + 潜入海水剖面）
    const isWaterAt = (u: number, v: number): boolean => {
      if (st.medium === 'water') return surfaceHeight(st.medium, u, v, seedNumCur, st.activeSlots, this.sandOasis) <= 0.4;
      if (st.medium === 'coast') return coastSeaSigned(u, v, seedNumCur) >= 0;
      if (st.medium === 'sand' && this.sandOasis) return sandOasisNormDist(this.sandOasis, u, v, 0) < 1.0;
      if (st.medium === 'ice') return surfaceHeight(st.medium, u, v, seedNumCur, st.activeSlots, this.sandOasis) <= 0.3;
      return false;
    };
    const isSubWaterAt = (side: 0 | 1, t: number): boolean => {
      if (!MEDIUM_TAXONOMY[st.medium].allowSubsurfaceDive) return false;
      if (st.medium === 'coast') {
        const uSide = side === 0 ? t : 1;
        const vSide = side === 0 ? 1 : 1 - t;
        // 滨海严格检查剖面该处是否真为海水（>0.03 安全边距），彻底杜绝游进岩质层！
        return coastSeaSigned(uSide, vSide, seedNumCur) > 0.03;
      }
      return true;
    };
    this.robot.update(
      this.hideRobot ? 0 : dt,
      st,
      {
        medium: st.medium,
        isWaterSurface: isWaterAt(this.robot.u, this.robot.v),
        canDiveSubsurface: MEDIUM_TAXONOMY[st.medium].allowSubsurfaceDive,
        isSubsurfaceWaterAt: isSubWaterAt,
        isInside: (u, v) => isInsideFootprint(u, v, seedNumCur, st.medium),
        isWaterAt,
        obstacles: this.robotObstacles,
      },
      (u, v) => {
        const p = projectUV(u, v);
        const elev = Math.round(surfaceHeight(st.medium, u, v, seedNumCur, st.activeSlots, this.sandOasis, this.getLandmarkFlat()));
        return { x: p.x, y: p.y - elev };
      },
      (side, t, depthFrac) => sideToXY(side, t, depthFrac, blockThick),
    );
    const robotDepth = this.robot.u + this.robot.v;
    let robotDrawn = this.hideRobot || this.robot.inSubsurface;
    if (!this.hideRobot && this.robot.inSubsurface) {
      // 潜入海水/冰海/星海剖面中时，直接渲染在透明水下剖面层（和鱼群、水母、鲸鱼一起畅游！）
      this.robot.draw(this.frameBuf, DIORAMA_W, DIORAMA_H, ambTone, isNight);
    }

    for (const o of this.sprites) {
      if (!robotDrawn && o.depth > robotDepth) {
        this.robot.draw(this.frameBuf, DIORAMA_W, DIORAMA_H, ambTone, isNight);
        robotDrawn = true;
      }
      // 弹簧阻尼摇摆 + 点击弹跳物理更新（严格限幅防连点起飞或剧烈振荡）
      const acc = -0.22 * o.shakePos - 0.18 * o.shakeVel;
      o.shakeVel = clamp(o.shakeVel + acc * dt, -4.5, 4.5);
      o.shakePos = clamp(o.shakePos + o.shakeVel * dt, -6, 6);
      if (o.jumpY !== 0 || o.jumpVel !== 0) {
        o.jumpVel += 0.18 * dt;
        o.jumpY = Math.max(-10, o.jumpY + o.jumpVel * dt);
        if (o.jumpY > 0) { o.jumpY = 0; o.jumpVel = 0; }
      }
      const jOff = Math.round(o.jumpY);

      // 建筑与植物脚底嵌入式基座裙边 + 地形贴合接触阴影（AO）：
      // 阴影逐像素投射到真实地形高程 surfaceHeight(su, sv) 并严格裁切在 topSurfaceMask 内，彻底杜绝山坡/崖边阴影悬空！
      const lmFlatCur = this.getLandmarkFlat();
      const drawTerrainConformingShadow = (
        baseX: number,
        baseY: number,
        rx: number,
        ry: number,
        shape: 'diamond' | 'ellipse',
        shadowRgb: RGB,
        maxAlpha: number,
        skirtRgb?: RGB,
      ) => {
        const baseDx = (baseX - ISO_CX) / ISO_RX;
        const baseDy = (baseY - ISO_CY) / ISO_RY;
        const refElev = Math.round(
          surfaceHeight(
            st.medium,
            clamp((baseDx + baseDy) * 0.5 + 0.5, 0.05, 0.95),
            clamp((baseDy - baseDx) * 0.5 + 0.5, 0.05, 0.95),
            seedNumCur,
            st.activeSlots,
            this.sandOasis,
            lmFlatCur,
          ),
        );
        const flatY0 = baseY + refElev;
        const u0 = ((baseX - ISO_CX) / ISO_RX + (flatY0 - ISO_CY) / ISO_RY) * 0.5 + 0.5;
        const v0 = ((flatY0 - ISO_CY) / ISO_RY - (baseX - ISO_CX) / ISO_RX) * 0.5 + 0.5;

        for (let sy = -ry; sy <= ry + 1; sy++) {
          for (let sx = -rx - 1; sx <= rx + 1; sx++) {
            const norm =
              shape === 'diamond'
                ? Math.abs(sx) / (rx + 1.5) + Math.abs(sy) / (ry + 1.5)
                : (sx * sx) / (rx * rx) + (sy * sy) / ((ry + 0.5) * (ry + 0.5));
            if (norm > 1.0) continue;
            const du = (sx / ISO_RX + sy / ISO_RY) * 0.5;
            const dv = (sy / ISO_RY - sx / ISO_RX) * 0.5;
            const su = u0 + du;
            const sv = v0 + dv;
            if (su < 0.02 || su > 0.98 || sv < 0.02 || sv > 0.98) continue;
            if (!isInsideFootprint(su, sv, seedNumCur, st.medium)) continue;
            // 严禁把陆地接触暗影泼到海面上（解决滨海崖城/石像底下在海面出现一圈怪异圆影的根因！）
            if (st.medium === 'water') continue;
            if (st.medium === 'coast' && coastSeaSigned(su, sv, seedNumCur) > -0.02) continue;
            const hLocal = Math.round(surfaceHeight(st.medium, su, sv, seedNumCur, st.activeSlots, this.sandOasis, lmFlatCur));
            const proj = projectUV(su, sv);
            const px = Math.round(proj.x);
            const py = Math.round(proj.y - hLocal);
            if (px < 0 || px >= DIORAMA_W || py < 0 || py >= DIORAMA_H) continue;
            // 严格校验落点属于顶面地表（绝不画到天空空处或垂落侧面剖面上！）
            if (this.topSurfaceMask[py * DIORAMA_W + px] !== 1) continue;
            if (skirtRgb && shape === 'diamond' && norm > 0.72) {
              blendPixel(this.frameBuf, py * DIORAMA_W + px, skirtRgb, (1 - norm) * 1.35);
            } else if (skirtRgb && shape === 'ellipse' && sy >= -1 && sy <= 1 && norm < 0.72) {
              blendPixel(this.frameBuf, py * DIORAMA_W + px, skirtRgb, 0.48);
            }
            const aoAlpha = (1 - (shape === 'diamond' ? norm * norm : norm)) * maxAlpha;
            blendPixel(this.frameBuf, py * DIORAMA_W + px, shadowRgb, aoAlpha);
          }
        }
      };

      if (o.species.startsWith('landmark:')) {
        const shadowMode = this.activeLandmark?.meta.groundShadow ?? 'diamond';
        // 奇观资产本身已自带精准接地暗影，引擎侧仅叠加极克制、贴合底缘的轻 AO，彻底去除宽大圆形/菱形泥色光晕！
        const shadowTint: RGB =
          st.medium === 'ice' ? [34, 58, 86] : st.medium === 'starlight' ? [16, 22, 54] : [22, 20, 24];
        if (shadowMode === 'diamond') {
          const rx = clamp(Math.round(o.maxD * 0.62), 8, 28);
          const ry = Math.max(4, Math.round(rx * 0.48));
          drawTerrainConformingShadow(o.bx, o.by, rx, ry, 'diamond', shadowTint, 0.14);
        } else if (shadowMode === 'soft') {
          const rx = clamp(Math.round(o.maxD * 0.50), 6, 22);
          const ry = Math.max(3, Math.round(rx * 0.44));
          drawTerrainConformingShadow(o.bx, o.by, rx, ry, 'ellipse', shadowTint, 0.08);
        }
      } else if (!o.species.startsWith('landmark_prop:') && (o.kind === 'building' || o.kind === 'plant')) {
        const rx = o.kind === 'building' ? clamp(Math.round(o.maxD * 0.68), 6, 18) : clamp(Math.round(o.maxD * 0.44), 3, 9);
        const ry = Math.max(2, Math.round(rx * 0.45));
        const skirtCol = o.kind === 'building' ? ambTone(hex(MEDIUM_REGISTRY[st.medium].sideL[0])) : undefined;
        drawTerrainConformingShadow(
          o.bx,
          o.by,
          rx,
          ry,
          'ellipse',
          [16, 18, 24],
          o.kind === 'building' ? 0.38 : 0.24,
          skirtCol,
        );
      }

      const isCarnivorousPlant = o.species.startsWith('landmark:carnivorous-pitcher-grove');
      const lmMotion = o.species.startsWith('landmark:') ? (this.activeLandmark?.meta.motion ?? 'none') : 'none';
      const isSwimmerProp =
        o.species.startsWith('landmark_prop:') &&
        (o.species.includes(':clown_pair:') ||
          o.species.includes(':sh_gold:') ||
          o.species.includes(':sh_coral:') ||
          o.species.includes(':jelly_cyan:') ||
          o.species.includes(':jelly_lilac:') ||
          o.species.includes(':lantern_small:'));
      // 模仿《植物大战僵尸》大嘴花：明显且富有弹性的左右摇晃与微微点头呼吸！
      const plantSway = isCarnivorousPlant ? Math.sin(time * 3.4 + o.bx * 0.03) * 3.6 : 0;
      const plantBob = isCarnivorousPlant ? -Math.abs(Math.sin(time * 3.4 + o.bx * 0.03)) * 1.6 : 0;
      // 彻底取消整张奇观大图的整体上下浮动（不再让冰窟窿/海草/船/房屋整块晃晕人！）
      // 仅对独立游动散件（单个小海马/小水母/小丑鱼/小灯笼鱼）按各自相位赋予轻柔随机独立游动！
      const propPhase = (o.bx * 0.13 + o.by * 0.17) % 6.28;
      const waterBobX = isSwimmerProp ? Math.sin(time * 0.65 + propPhase) * 2.4 : 0;
      const waterBobY = isSwimmerProp ? Math.round(Math.sin(time * 0.85 + propPhase * 1.4) * 1.0) : 0;
      // 漩涡极缓慢、克制的等距旋转（比之前慢 4 倍，清晰看到深渊涡底绝不头晕！）
      const spinAng = lmMotion === 'vortex_spin' ? time * 0.14 : 0;
      const spinCos = spinAng ? Math.cos(spinAng) : 1;
      const spinSin = spinAng ? Math.sin(spinAng) : 0;
      // 生物极轻微呼吸（仅限纯单体生物，不再剧烈晃动）
      const breatheSway = lmMotion === 'breathe' ? Math.sin(time * 1.8 + o.bx * 0.04) * 0.55 : 0;
      const sway = (wv + Math.sin(time * 2.1 + o.bx * 0.05) * 0.22 * Math.abs(base)) * o.flex + plantSway + o.shakePos;
      const holoKey = `${o.species}@${o.bx},${o.by}`;
      const scanStart = this.holoScans.get(holoKey);
      let growFrac = 2; // >1 表示已完成生长过渡
      if (scanStart !== undefined) {
        growFrac = (time - scanStart) / 0.56;
        if (growFrac >= 1) {
          this.holoScans.delete(holoKey);
          growFrac = 2;
        }
      }
      // 自然弹性缩放生长曲线：严格限制 scale ∈ [0.62, 1.00]（绝不产生像素放大空洞），叠加轻盈拔节微抬与柔和暖金晨光微闪
      let growScaleX = 1;
      let growScaleY = 1;
      let growLiftY = 0;
      let growGlowAmt = 0;
      if (growFrac < 1) {
        const t = Math.max(0, growFrac);
        const easeOut = 1 - Math.pow(1 - t, 3);
        growScaleX = 0.66 + 0.34 * easeOut;
        growScaleY = 0.58 + 0.42 * easeOut;
        // 中段轻盈向上拔节 2.5px 后柔和落稳，呈现有生命力的破土舒展感
        growLiftY = -Math.round(Math.sin(t * Math.PI) * 2.5);
        growGlowAmt = t < 0.45 ? (1 - t / 0.45) * 0.32 : 0;
      }
      const isPropSprite = o.species.startsWith('landmark_prop:');
      const isMainLandmark = o.species.startsWith('landmark:');
      const propWaterMode = isPropSprite
        ? o.species.endsWith(':submerged')
          ? 'submerged'
          : o.species.endsWith(':half_submerged')
            ? 'half_submerged'
            : 'surface'
        : null;
      const activeWaterLayer = isPropSprite
        ? propWaterMode
        : isMainLandmark
          ? (this.activeLandmark?.meta.waterLayer ??
            (o.species.startsWith('landmark:crystal-jellyfish-bell')
              ? 'half_submerged'
              : o.species.startsWith('landmark:kelp-forest-sanctuary')
                ? 'half_submerged'
                : o.species.startsWith('landmark:leviathan-coral-reef')
                  ? 'submerged'
                  : 'surface'))
          : 'surface';
      const isVolcanicFossil = o.species.startsWith('landmark:volcanic-fossil-bed');
      const isSnowglobe = o.species.startsWith('landmark:nordic-snowglobe-village');
      const isSpiderCave = o.species.startsWith('landmark:spider-silk-canopy-web');
      // 原生多帧像素精灵动画：在完全相同的像素色板与等距投影下按 4~5 fps 切换原生像素帧
      const frameLen = this.landmarkFrameSprites.length;
      const safeFrameIdx =
        frameLen > 1 && Number.isFinite(time)
          ? ((Math.floor(Math.max(0, time) * this.landmarkFrameFps) % frameLen) + frameLen) % frameLen
          : 0;
      const drawSrc =
        isMainLandmark && frameLen > 1
          ? (this.landmarkFrameSprites[safeFrameIdx] ?? o)
          : o;
      for (let i = 0; i < drawSrc.n; i++) {
        if (!drawSrc.alive[i]) {
          // 落叶 1.5~2.7 秒后自动复原回枝头
          if (drawSrc.regrowAt[i]! > 0 && time >= drawSrc.regrowAt[i]!) {
            drawSrc.alive[i] = 1;
            drawSrc.regrowAt[i] = 0;
          } else {
            continue;
          }
        }
        let dx = sway * drawSrc.hf[i]! + waterBobX + (lmMotion === 'breathe' ? breatheSway * drawSrc.hf[i]! : 0);
        if (drawSrc.edge[i]) {
          dx += Math.sin(time * 6 + drawSrc.px[i]! * 0.4 + drawSrc.py[i]! * 0.3) * 0.45 * Math.min(1.4, Math.abs(wv) + Math.abs(o.shakePos) * 0.3);
        }
        const dyPlant = (isCarnivorousPlant ? Math.round(plantBob * drawSrc.hf[i]!) : 0) + waterBobY;
        let pxi = drawSrc.px[i]!;
        let pyi = drawSrc.py[i]!;
        if (lmMotion === 'vortex_spin') {
          // 仅对圆形漩涡盆地内部缓慢旋转，外围水面保持平稳且清晰露出涡底，绝不眩晕
          const rx = pxi;
          const ry = pyi * 2;
          if (rx * rx + ry * ry < 56 * 56) {
            pxi = Math.round(rx * spinCos - ry * spinSin);
            pyi = Math.round((rx * spinSin + ry * spinCos) * 0.5);
          }
        }
        const scaledX = growFrac < 1 ? Math.round(pxi * growScaleX) : pxi;
        const scaledY = growFrac < 1 ? Math.round(pyi * growScaleY) : pyi;
        const x = o.bx + scaledX + Math.round(dx);
        const y = o.by + scaledY + jOff + dyPlant + growLiftY;
        if (growFrac < 1) {
          const basePacked = drawSrc.col[i]!;
          if (growGlowAmt > 0.02) {
            const br = basePacked & 255;
            const bg = (basePacked >> 8) & 255;
            const bb = (basePacked >> 16) & 255;
            const r = Math.min(255, Math.round(br + (255 - br) * growGlowAmt));
            const g = Math.min(255, Math.round(bg + (246 - bg) * growGlowAmt));
            const b = Math.min(255, Math.round(bb + (214 - bb) * growGlowAmt));
            this.setPx(x, y, (255 << 24) | (b << 16) | (g << 8) | r);
          } else {
            this.setPx(x, y, basePacked);
          }
        } else {
          // 底座轻沉水、主体全彩清晰：水下奇观仅底部底座 (py >= -8) 平滑渐变融进清澈海水，主体 100% 保持鲜明本色绝不被蓝膜糊住！
          const baseSubRatio =
            activeWaterLayer === 'submerged' || activeWaterLayer === 'half_submerged'
              ? clamp((drawSrc.py[i]! + 8) / 14, 0, 1)
              : 0;
          const isSubmergedPx = baseSubRatio > 0;
          if (isSnowglobe && x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
            const c32 = drawSrc.col[i]!;
            const r = c32 & 0xff;
            const g = (c32 >> 8) & 0xff;
            const b = (c32 >> 16) & 0xff;
            // 玩具水晶球半透明淡青玻璃膜层（r/g/b 呈通透冰蓝且非纯白高光时半透明折射，内部微缩海景与木底座保持 100% 实色清晰！）
            const isGlassTint = b >= 220 && g >= 205 && r >= 150 && r <= 205;
            if (isGlassTint) {
              blendPixel(this.frameBuf, y * DIORAMA_W + x, [r, g, b], 0.34);
            } else {
              this.setPx(x, y, c32);
            }
          } else if (isSpiderCave && x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
            const c32 = drawSrc.col[i]!;
            const r = c32 & 0xff;
            const g = (c32 >> 8) & 0xff;
            const b = (c32 >> 16) & 0xff;
            // 毒沼蜘蛛洞穴：红/荧光绿复眼每隔约 3.2 秒短暂眨眼闪烁！
            const isSpiderEye = (r >= 220 && g <= 90 && b <= 90) || (g >= 225 && r <= 140 && b <= 140);
            const blinkClosed = (time % 3.4) > 3.18;
            if (isSpiderEye && blinkClosed) {
              this.setPx(x, y, pack([34, 24, 42]));
            } else {
              this.setPx(x, y, c32);
            }
          } else if (isVolcanicFossil && x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
            // 严格裁切在真实 3D 地皮顶面轮廓内（绝不悬出火山崖边！），并对暗玄武岩过渡像素做柔和地表融合
            if (!this.topSurfaceMask[y * DIORAMA_W + x]) continue;
            const c32 = drawSrc.col[i]!;
            const r = c32 & 0xff;
            const g = (c32 >> 8) & 0xff;
            const b = (c32 >> 16) & 0xff;
            // 暗色玄武岩外圈像素半透明融进真实 3D 地表高度与斜率光照，亮象牙色化石骨骼保持 100% 锐利！
            const isDarkCrust = r < 76 && g < 64 && b < 78;
            if (isDarkCrust && drawSrc.edge[i]) {
              blendPixel(this.frameBuf, y * DIORAMA_W + x, [r, g, b], 0.55);
            } else if (isDarkCrust) {
              blendPixel(this.frameBuf, y * DIORAMA_W + x, [r, g, b], 0.82);
            } else {
              this.setPx(x, y, c32);
            }
          } else if (isSubmergedPx && x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
            const c32 = drawSrc.col[i]!;
            const r = c32 & 0xff;
            const g = (c32 >> 8) & 0xff;
            const b = (c32 >> 16) & 0xff;
            // 水下底座柔和过渡：仅底座边缘平滑融入蔚蓝海水，绝不把主体洗蓝、绝不留下脏暗影块！
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
            const isGlowThru = maxC >= 232 && sat >= 0.34;
            if (isGlowThru) {
              this.setPx(x, y, c32);
            } else {
              const waterMix = 0.34 * baseSubRatio;
              const finalAlpha = 1.0 - 0.38 * baseSubRatio;
              const refracted: RGB = [
                Math.round(r * (1 - waterMix) + 34 * waterMix),
                Math.round(g * (1 - waterMix * 0.8) + 128 * (waterMix * 0.8)),
                Math.round(b * (1 - waterMix * 0.65) + 188 * (waterMix * 0.65)),
              ];
              blendPixel(this.frameBuf, y * DIORAMA_W + x, refracted, finalAlpha);
            }
          } else {
            this.setPx(x, y, drawSrc.col[i]!);
          }
        }
        if (o.sheddable && drawSrc.leaf[i] && stormDrop && Math.random() < stormDrop * (0.3 + drawSrc.hf[i]!)) {
          this.detachLeaf(drawSrc, i, x, y, 0);
        }
      }

      // 奇观专属实时动态特效（旋转科技星轨、多只浮动热气球、古城炊烟、萤火花粉）
      if (o.species.startsWith('landmark:') && this.activeLandmark?.stage.animFx?.length) {
        this.drawLandmarkAnimFx(
          this.activeLandmark.stage.animFx,
          o.bx,
          o.by + jOff,
          time,
          wv,
          ambTone,
          isNight,
        );
      }

      // 暖灯辉光 & 灯塔旋转扫海光束（支持点击开关灯！）
      if (o.lightOn) for (const g of o.glows) {
        const gx = o.bx + g.x;
        const gy = o.by + g.y + jOff;
        const rad = isNight ? 7 : 4;
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist > rad) continue;
            const px = gx + dx;
            const py = gy + dy;
            if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
              blendPixel(this.frameBuf, py * DIORAMA_W + px, g.c, (1 - dist / rad) * (isNight ? 0.38 : 0.16));
            }
          }
        }
        if (g.isBeacon) {
          const ang = Math.sin(time * 1.4) * 0.65;
          const bDir = Math.cos(time * 1.4) >= 0 ? 1 : -1;
          for (let len = 3; len <= 34; len++) {
            const halfW = len * 0.22;
            const cx = gx + bDir * len;
            const cy = gy + Math.sin(ang) * len * 0.35;
            for (let oy = -Math.ceil(halfW); oy <= Math.ceil(halfW); oy++) {
              const px = Math.round(cx);
              const py = Math.round(cy + oy);
              if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
                const a = (1 - len / 36) * (1 - Math.abs(oy) / (halfW + 1)) * (isNight ? 0.42 : 0.22);
                blendPixel(this.frameBuf, py * DIORAMA_W + px, g.c, a);
              }
            }
          }
        }
      }
    }
    if (!robotDrawn) {
      this.robot.draw(this.frameBuf, DIORAMA_W, DIORAMA_H, ambTone, isNight);
    }

    // 4. 火山余烬 / 落叶粒子 / 飞鸟 / 萤火
    for (const em of this.embers) {
      em.life = (em.life + em.spd * dt * 0.016) % 1;
      const pos = projectUV(em.u, em.v);
      this.setPx(Math.round(pos.x + Math.sin(time * 3 + em.u * 10) * 4), Math.round(pos.y - em.life * 46), pack(em.life < 0.4 ? [255, 232, 130] : [245, 110, 45]));
    }
    const leafSeed = hashString(st.tileSeed);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.vy = Math.min(0.5, p.vy + 0.012 * dt);
      p.vx += (wv * 0.32 - p.vx) * 0.04 * dt + Math.sin(time * 5 + p.f) * 0.02;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y >= p.gy) {
        // 校验落点是否仍在当前板块轮廓内：板块内短暂留地后自动渐隐消失；飘出板块外则继续向下飘落出悬崖，绝不悬空停住！
        const ldx = (p.x - ISO_CX) / ISO_RX;
        const ldy = (p.y - ISO_CY) / ISO_RY;
        const lu = (ldx + ldy) * 0.5 + 0.5;
        const lv = (ldy - ldx) * 0.5 + 0.5;
        const onTile =
          Math.abs(ldx) + Math.abs(ldy) <= 0.96 &&
          isInsideFootprint(lu, lv, leafSeed, st.medium);
        if (onTile) {
          const maxLife = 1.6 + Math.random() * 0.8;
          this.piles.set(`${Math.round(p.x)},${Math.round(p.gy)}`, {
            c: p.c,
            expireAt: time + maxLife,
            maxLife,
          });
          this.particles.splice(i, 1);
          continue;
        }
        // 已飘出板块外：取消地面截停，让它继续顺重力向下飘落直至消失
        p.gy = DIORAMA_H + 12;
      }
      if (p.x < 0 || p.x >= DIORAMA_W || p.y >= DIORAMA_H) {
        this.particles.splice(i, 1);
        continue;
      }
      // 飘出板块下方后随高度柔和淡出
      const fallFade = p.gy > DIORAMA_H ? clamp(1 - Math.max(0, p.y - (ISO_CY + ISO_RY)) / 95, 0, 1) : 1;
      if (fallFade < 0.08) {
        this.particles.splice(i, 1);
        continue;
      }
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (fallFade >= 0.99) {
        this.setPx(px, py, p.c);
      } else if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
        blendPixel(this.frameBuf, py * DIORAMA_W + px, [p.c & 255, (p.c >> 8) & 255, (p.c >> 16) & 255], fallFade);
      }
    }
    // 4.5 互动特效粒子（扭动音符 / 像素小幽灵 / 晶莹水泡 / 火焰火花 / 蒲公英绒毛 / 荧光孢子 / 星芒 / 像素爱心）
    const stampFx = (x: number, y: number, rgb: RGB, alpha: number) => {
      if (x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
        blendPixel(this.frameBuf, y * DIORAMA_W + x, rgb, alpha);
      }
    };
    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i]!;
      p.life += dt / 60;
      if (p.life >= p.maxLife) { this.fxParticles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      const sway = p.wobble ? Math.sin(p.life * 7.5 + (p.phase ?? 0)) * p.wobble : 0;
      p.x += (p.vx + sway) * dt;
      p.y += p.vy * dt;
      const px = Math.round(p.x), py = Math.round(p.y);
      const frac = p.life / p.maxLife;
      const fade = frac > 0.72 ? clamp((1 - frac) / 0.28, 0, 1) : 1;
      const rgb: RGB = [p.c & 255, (p.c >> 8) & 255, (p.c >> 16) & 255];

      if (p.shape === 'heart') {
        const pts = [[-1, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
        for (const [dx, dy] of pts) stampFx(px + dx!, py + dy!, rgb, fade);
      } else if (p.shape === 'note') {
        // 扭动像素音符 ♪ (4x5px)
        const tilt = Math.sin(p.life * 10 + (p.phase ?? 0)) > 0 ? 1 : 0;
        const pts = [[0, 0], [1, 0], [1, -1], [1, -2], [1, -3], [2, -3], [3, -2 + tilt]];
        for (const [dx, dy] of pts) stampFx(px + dx!, py + dy!, rgb, fade * 0.95);
      } else if (p.shape === 'ghost') {
        // 半透明发光像素小幽灵 👻 (5x6px) + 深色小眼睛 + 摆动幽灵裙摆
        const wave = Math.sin(p.life * 9 + (p.phase ?? 0)) > 0 ? 1 : 0;
        const body = [
          [-1, -3], [0, -3], [1, -3],
          [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2],
          [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1],
          [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0],
          [-2, 1], [0, 1], [2, 1],
          [-2 + wave, 2], [0, 2], [2 - wave, 2],
        ];
        for (const [dx, dy] of body) stampFx(px + dx!, py + dy!, rgb, fade * 0.72);
        stampFx(px - 1, py - 1, [28, 34, 52], fade * 0.9);
        stampFx(px + 1, py - 1, [28, 34, 52], fade * 0.9);
      } else if (p.shape === 'bubble') {
        // 晶莹中空水泡 ○ (3x3px) + 左上白高光
        const ring = [[0, -1], [-1, 0], [1, 0], [0, 1]];
        for (const [dx, dy] of ring) stampFx(px + dx!, py + dy!, rgb, fade * 0.75);
        stampFx(px - 1, py - 1, [255, 255, 255], fade * 0.9);
      } else if (p.shape === 'star') {
        // 十字闪烁星芒 ✦
        stampFx(px, py, [255, 255, 255], fade);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stampFx(px + dx!, py + dy!, rgb, fade * 0.85);
      } else if (p.shape === 'flame') {
        // 跳动火焰火花 🔥
        stampFx(px, py, [255, 252, 210], fade);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stampFx(px + dx!, py + dy!, rgb, fade * 0.85);
      } else if (p.shape === 'seed') {
        // 蒲公英绒毛 / 樱瓣 / 雪花 ✿
        stampFx(px, py, rgb, fade * 0.92);
        stampFx(px - 1, py - 1, rgb, fade * 0.65);
        stampFx(px + 1, py - 1, rgb, fade * 0.65);
      } else if (p.shape === 'spore') {
        // 荧光孢子环
        stampFx(px, py, [255, 255, 240], fade * 0.9);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stampFx(px + dx!, py + dy!, rgb, fade * 0.62);
      } else {
        stampFx(px, py, rgb, fade);
      }
    }

    // 5. 飞鸟 & 萤火
    for (const b of this.birds) {
      b.x = (b.x + b.v * dt * dir + DIORAMA_W) % DIORAMA_W;
      const up = Math.sin(time * 8 + b.ph) > 0;
      const c = pack(isNight ? [200, 200, 210] : [70, 70, 76]);
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      this.setPx(bx, by, c);
      this.setPx(bx - 1, by - (up ? 1 : 0), c);
      this.setPx(bx + 1, by - (up ? 1 : 0), c);
    }
    for (const f of this.fireflies) {
      if (Math.sin(time * 2 * f.s + f.ph) > 0.25) {
        const col: RGB = st.medium === 'starlight' ? [185, 210, 255] : st.medium === 'swamp' ? [175, 255, 160] : [255, 232, 130];
        this.setPx(Math.round(f.x + Math.sin(time * 0.7 + f.ph) * 6), Math.round(f.y + Math.cos(time * 0.5 + f.ph) * 3), pack(col));
      }
    }

    out.set(this.frameBuf);
    ctx.putImageData(imgData, 0, 0);
  }
}
