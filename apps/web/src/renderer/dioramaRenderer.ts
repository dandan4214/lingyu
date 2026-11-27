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
import { CompanionRobot, type RobotAnimRow, type RobotBiomeForm } from './companionRobot.ts';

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
  shape?: 'px' | 'heart';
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

function isInsideFootprint(u: number, v: number, seedNum: number, medium: MediumType): boolean {
  const uMin = tileEdgeBounds(v, 0, seedNum, medium);
  const uMax = tileEdgeBounds(v, 1, seedNum, medium);
  const vMin = tileEdgeBounds(u, 2, seedNum, medium);
  const vMax = tileEdgeBounds(u, 3, seedNum, medium);
  return u >= uMin && u <= uMax && v >= vMin && v <= vMax;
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
function surfaceHeight(
  medium: MediumType,
  u: number,
  v: number,
  seedNum: number,
  slots: ReadonlyArray<{ u: number; v: number; species: string; currentSize: number }>,
  sandOasis?: SandOasisLayout | null,
): number {
  let h = rawSurfaceHeight(medium, u, v, seedNum, slots, sandOasis);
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

/**
 * 为指定地皮实时生成 48×48 高清俯视表面微缩贴图 + 高度图（Bump Map），
 * 直接映射到星球总览的对应 Voronoi 区块上，让球面呈现清晰锐利的像素地貌与立体凹凸光影！
 */
export function renderTileSurfaceThumbnail(state: ResolvedTileState): TileSurfaceThumb {
  const color = new Uint32Array(THUMB_SIZE * THUMB_SIZE);
  const height = new Uint8Array(THUMB_SIZE * THUMB_SIZE);
  const m = MEDIUM_REGISTRY[state.medium];
  const seedNum = hashString(state.tileSeed);
  const sandOasis = state.medium === 'sand' && state.hasOasis ? getSandOasisLayout(state.tileSeed) : null;
  const topA = hex(m.top[0]), topB = hex(m.top[1]), topC = hex(m.top[2]);

  for (let py = 0; py < THUMB_SIZE; py++) {
    const v = (py + 0.5) / THUMB_SIZE;
    for (let px = 0; px < THUMB_SIZE; px++) {
      const u = (px + 0.5) / THUMB_SIZE;
      const n = valueNoise2(px, py, seedNum);
      const hVal = state.isLit ? surfaceHeight(state.medium, u, v, seedNum, state.activeSlots, sandOasis) : 0;
      let col: RGB;
      if (!state.isLit) {
        col = mix(hex(m.sleep), topA, 0.16 + n * 0.08);
      } else if (state.medium === 'coast') {
        const sd = coastSeaSigned(u, v, seedNum);
        col = sd < -0.085 ? topA : sd < 0 ? topB : topC;
      } else if (state.medium === 'lava') {
        const lv = warpedFbm2(u * 3.6, v * 3.6, seedNum);
        col = lv > 0.64 ? hex('#fff099') : lv > 0.57 ? hex('#f57424') : lv > 0.51 ? hex('#9e2518') : hex('#2c252b');
      } else if (state.medium === 'water' && hVal > 0.5) {
        col = hVal > 4.5 ? hex('#6c9e52') : hVal > 2 ? PALETTES.sandB[2]! : hex('#bce8f5');
      } else {
        col = n > 0.66 ? topB : n < 0.28 ? topC : topA;
      }
      if (sandOasis && sandOasisNormDist(sandOasis, u, v, 0) < 1.0) {
        col = hex('#4cb5cf');
      }
      const idx = py * THUMB_SIZE + px;
      color[idx] = pack(col);
      height[idx] = clamp(Math.round((hVal / 16) * 210), 0, 255);
    }
  }

  if (!state.isLit) return { color, height };

  // 把真实解锁的地表物件按 (u, v) 缩略色块与凸起高度印到 32×32 贴图与高度图上
  const speciesStamp = (sp: string): [RGB, number, number] => {
    if (sp === 'sakura') return [PALETTES.sakura[3]!, 2, 185];
    if (sp === 'maple') return [PALETTES.maple[3]!, 2, 185];
    if (sp === 'oak' || sp === 'pine' || sp === 'ancient' || sp === 'palm') return [PALETTES.oak[3]!, 2, 190];
    if (sp === 'goldenTree' || sp === 'goldenSphinx') return [PALETTES.gold[4]!, 2, 235];
    if (sp === 'irregularIsland' || sp === 'bigTreeIsland') return [PALETTES.sandB[2]!, sp === 'bigTreeIsland' ? 3 : 2, 200];
    if (sp === 'pyramid' || sp === 'desertPalace') return [PALETTES.sandB[3]!, 3, 245];
    if (sp === 'volcanoMount' || sp === 'eruptionPillar' || sp === 'magmaColossus') return [hex('#ff7426'), 3, 255];
    if (sp === 'iceberg' || sp === 'glacierWall' || sp === 'igloo') return [PALETTES.iceCrys[4]!, 3, 240];
    if (sp === 'giantSquid' || sp === 'tentacle' || sp === 'tentacleKing') return [hex('#c94d78'), 2, 170];
    if (sp === 'giantWhale' || sp === 'narwhal') return [hex('#2d5c94'), 2, 140];
    if (sp === 'giantTurtle') return [hex('#4e9958'), 2, 150];
    if (sp === 'teahouse' || sp === 'pagoda' || sp === 'lighthouse') return [PALETTES.wallL[2]!, 2, 230];
    if (sp === 'windmill' || sp === 'sailboat' || sp === 'whiteDeer') return [PALETTES.whiteW[3]!, 2, 180];
    if (sp === 'obsidian' || sp === 'starCrystal' || sp === 'orrery') return [PALETTES.starLeaf[3]!, 2, 235];
    return [topB, 1, 150];
  };

  for (const sl of state.activeSlots) {
    if (sl.role === 'tuft') continue;
    const [col, rad, bumpH] = speciesStamp(sl.species);
    const cx = Math.floor(sl.u * THUMB_SIZE);
    const cy = Math.floor(sl.v * THUMB_SIZE);
    const packed = pack(col);
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > rad * rad + 0.5) continue;
        const x = cx + dx, y = cy + dy;
        if (x >= 0 && x < THUMB_SIZE && y >= 0 && y < THUMB_SIZE) {
          const idx = y * THUMB_SIZE + x;
          color[idx] = packed;
          const falloff = 1 - Math.sqrt(d2) / (rad + 0.8);
          height[idx] = Math.max(height[idx]!, Math.round(bumpH * (0.65 + 0.35 * falloff)));
        }
      }
    }
  }
  return { color, height };
}

/**
 * 产品级 2.5D 深层剖面生态箱渲染器（分层离屏缓存）
 */
export class DioramaRenderer {
  private bakedBase = new Uint32Array(DIORAMA_W * DIORAMA_H);
  private frameBuf = new Uint32Array(DIORAMA_W * DIORAMA_H);
  private animCells: AnimatedCell[] = [];
  private sprites: PixelSprite[] = [];
  private piles = new Map<string, number>();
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
  private showGrid = true;
  /** 戴森球式新建筑全息蓝图扫描实体化进度：key 为 species@bx,by，值为开始时间戳 */
  private holoScans = new Map<string, number>();
  private curTime = 0;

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

  public getRobotForm(): RobotBiomeForm {
    return this.robot.form;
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
    const amb = AMBIENCE_REGISTRY[state.ambience];
    const tint = hex(amb.tint);
    const ambTone = (c: RGB) => mix(c, tint, amb.tintAmount);
    const seedNum = hashString(state.tileSeed);

    // 1. 一次性烘焙静态 45° 加厚深层地基到 bakedBase（底色保持 100% 透明，绝不裁切周边九宫格邻地）
    const sandOasis = state.medium === 'sand' && state.hasOasis ? getSandOasisLayout(state.tileSeed) : null;
    this.sandOasis = sandOasis;
    this.bakedBase.fill(0);
    this.animCells = [];
    this.bakeBlockBase(state.medium, ambTone, seedNum, state.richness, sandOasis);

    // 陪伴小机器人同步：同一块地皮拖动 Token 变化时立刻奔赴最新生长的地标施工挥锤；
    // 若刚从邻地以火箭发射切换而来，则在高空以火箭形态反推着陆！
    if (sameTileTokenChanged && state.isLit) {
      const target =
        [...state.activeSlots].reverse().find((s) => s.role === 'hero' || s.role === 'landmark') ??
        [...state.activeSlots].reverse().find((s) => s.role !== 'tuft');
      if (target) this.robot.dispatchWorkOrder(target);
    } else if (!prev || prev.tileSeed !== state.tileSeed || prev.medium !== state.medium || prev.isLit !== state.isLit) {
      this.robot.resetForTile(state);
      if (this.pendingRocketLand && state.isLit) {
        const { dirX, dirY } = this.pendingRocketLand;
        this.pendingRocketLand = null;
        this.robot.startRocketLand(dirX, dirY);
      }
    }

    // 2. 构建按等距深度排序的精灵对象（按所在坐标的真实体素海拔精准落位，并对新解锁建筑触发全息蓝图扫描！）
    const prevSlotIds = new Set(prev && prev.tileSeed === state.tileSeed ? prev.activeSlots.map((s) => s.id) : []);
    if (!prev || prev.tileSeed !== state.tileSeed || prev.medium !== state.medium) {
      this.holoScans.clear();
    }
    this.sprites = state.activeSlots.map((slot) => {
      const hasFoundation = Boolean(FOUNDATION_RADIUS[slot.species]);
      // 大型建筑向内收缩安全边距，确保 2:1 等距 V 底稳坐地皮台基内部、不探出悬崖边缘
      const su = hasFoundation ? clamp(slot.u, 0.17, 0.78) : slot.u;
      const sv = hasFoundation ? clamp(slot.v, 0.17, 0.78) : slot.v;
      const pos = projectUV(su, sv);
      const elev = Math.round(surfaceHeight(state.medium, su, sv, seedNum, state.activeSlots, sandOasis));
      const bx = Math.round(pos.x);
      // 大型建筑与地标向下沉降嵌入地基 2px，配合 2:1 等距 V 底与嵌入式基座脚彻底扎根地表
      const sinkPx = hasFoundation ? 2 : 0;
      const by = Math.round(pos.y - elev) + sinkPx;
      const sp = buildSpriteFromSlot(slot, bx, by, pos.depth, ambTone);
      if (sameTileTokenChanged && sp.kind === 'building' && !prevSlotIds.has(slot.id)) {
        this.holoScans.set(`${sp.species}@${bx},${by}`, this.curTime);
      }
      return sp;
    });
    this.sprites.sort((a, b) => a.depth - b.depth);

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
    const m = MEDIUM_REGISTRY[medium];
    const topA = hex(m.top[0]);
    const topB = hex(m.top[1]);
    const topC = hex(m.top[2]);
    const sL0 = hex(m.sideL[0]);
    const sL1 = hex(m.sideL[1]);
    const sR0 = hex(m.sideR[0]);
    const sR1 = hex(m.sideR[1]);
    const blockThick = getBlockThick(medium);

    // 0. 生态箱底面直穿等距蓝图网格（所有网格线完整直穿生态箱底部，绝不在生态箱边缘消除或虚化；仅在最外围淡出）
    if (this.showGrid) {
      const isDarkAmb = this.state ? AMBIENCE_REGISTRY[this.state.ambience].isDark : false;
      const lineRgb: RGB = isDarkAmb ? [135, 198, 232] : [98, 120, 140];
      const tickRgb: RGB = isDarkAmb ? [195, 240, 255] : [64, 88, 112];
      const baseCy = ISO_CY + blockThick;
      const cells = 10; // 每边 10 格，向外完整延展 3.6 格（-0.36 .. 1.36）
      const maxOut = 0.36;
      const drawIsoGridLine = (u0: number, v0: number, u1: number, v1: number) => {
        const steps = 260;
        let lastX = -999;
        let lastY = -999;
        for (let s = 0; s <= steps; s++) {
          const f = s / steps;
          const u = u0 + (u1 - u0) * f;
          const v = v0 + (v1 - v0) * f;
          const outU = Math.max(0, -u, u - 1);
          const outV = Math.max(0, -v, v - 1);
          const outDist = Math.hypot(outU, outV);
          if (outDist > maxOut) continue;
          const px = Math.round(ISO_CX + (u - v) * ISO_RX);
          const py = Math.round(baseCy + (u + v - 1) * ISO_RY);
          if (px === lastX && py === lastY) continue;
          lastX = px;
          lastY = py;
          if (px < 0 || px >= DIORAMA_W || py < 0 || py >= DIORAMA_H) continue;
          // 生态箱内部及近处保持 100% 清晰实线不虚化，仅在最外缘柔和渐隐
          const fade = outDist <= 0.16 ? 1 : Math.pow(clamp(1 - (outDist - 0.16) / (maxOut - 0.16), 0, 1), 1.35);
          blendPixel(this.bakedBase, py * DIORAMA_W + px, lineRgb, fade * (isDarkAmb ? 0.30 : 0.22));
        }
      };

      for (let i = -3; i <= cells + 3; i++) {
        const coord = i / cells;
        drawIsoGridLine(coord, -maxOut, coord, 1 + maxOut);
        drawIsoGridLine(-maxOut, coord, 1 + maxOut, coord);
      }

      // 交叉点微光 1px 节点十字 (+)（同样直穿生态箱底面）
      for (let iu = -3; iu <= cells + 3; iu++) {
        for (let iv = -3; iv <= cells + 3; iv++) {
          const u = iu / cells;
          const v = iv / cells;
          const outDist = Math.hypot(Math.max(0, -u, u - 1), Math.max(0, -v, v - 1));
          if (outDist > maxOut - 0.02) continue;
          const px = Math.round(ISO_CX + (u - v) * ISO_RX);
          const py = Math.round(baseCy + (u + v - 1) * ISO_RY);
          const fade = (outDist <= 0.16 ? 1 : Math.pow(clamp(1 - (outDist - 0.16) / (maxOut - 0.16), 0, 1), 1.3)) * (isDarkAmb ? 0.46 : 0.34);
          if (px >= 1 && px < DIORAMA_W - 1 && py >= 1 && py < DIORAMA_H - 1) {
            blendPixel(this.bakedBase, py * DIORAMA_W + px, tickRgb, fade);
            blendPixel(this.bakedBase, py * DIORAMA_W + px - 1, tickRgb, fade * 0.5);
            blendPixel(this.bakedBase, py * DIORAMA_W + px + 1, tickRgb, fade * 0.5);
          }
        }
      }
    }

    // 1. 顶面等距体素高度场（随机不规则轮廓 + 从后往前按 py 扫描，画出强立体凹凸山丘、海岛、阶地、火山与沙丘！）
    const activeSlots = this.state?.activeSlots ?? [];
    for (let py = ISO_CY - ISO_RY; py <= ISO_CY + ISO_RY; py++) {
      for (let px = ISO_CX - ISO_RX; px <= ISO_CX + ISO_RX; px++) {
        const dx = (px - ISO_CX) / ISO_RX;
        const dy = (py - ISO_CY) / ISO_RY;
        if (Math.abs(dx) + Math.abs(dy) > 1.0) continue;
        const u = (dx + dy) * 0.5 + 0.5;
        const v = (dy - dx) * 0.5 + 0.5;
        if (!isInsideFootprint(u, v, seedNum, medium)) continue;
        const n = valueNoise2(Math.floor(u * 26), Math.floor(v * 26), seedNum);
        const hFloat = surfaceHeight(medium, u, v, seedNum, activeSlots, sandOasis);
        const h = Math.round(hFloat);
        // 计算坡面斜率光照（左上受光、右下背阴，凹凸立体起伏感强凸显！）
        const hu = surfaceHeight(medium, Math.min(1, u + 0.03), v, seedNum, activeSlots, sandOasis);
        const hv = surfaceHeight(medium, u, Math.min(1, v + 0.03), seedNum, activeSlots, sandOasis);
        const slopeLight = clamp((hFloat - hu) * 0.095 + (hFloat - hv) * 0.085, -0.28, 0.3);

        let col: RGB;
        let wave: 0 | 1 | 2 | 3 | 4 = 0;

        // 《饥荒》风格多质感拼布地皮斑块 + 锯齿自然过渡边缘
        const turfN = fbm2(u * 4.4 + 3.1, v * 4.4 + 1.7, seedNum + 88) + (valueNoise2(px, py, seedNum + 19) - 0.5) * 0.14;

        if (medium === 'coast') {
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
          if (lv > 0.64) { col = hex('#fff099'); wave = 2; }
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

        // 建筑脚下自然压实台基（彻底去除横平竖直的 px%4/py%3 方格网，改为与当地生态融合的柔和压实地面）
        let inFoundationPad = false;
        if (wave !== 1 && wave !== 2 && activeSlots.length > 0) {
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
        // 轮廓外缘高光描边，突出随机不规则边缘与凹凸台阶
        const nearEdge =
          !isInsideFootprint(u - 0.02, v, seedNum, medium) ||
          !isInsideFootprint(u, v - 0.02, seedNum, medium) ||
          !isInsideFootprint(u + 0.02, v, seedNum, medium) ||
          !isInsideFootprint(u, v + 0.02, seedNum, medium);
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
          if (wave === 1 || wave === 2 || wave === 3) {
            this.animCells.push({ idx, x: px, y: topY, wave });
          }
        }
      }
    }

    // 2. 双侧 46px 深层剖面（严格沿每块地皮的随机不规则前缘轮廓与高度场无缝下垂！）
    for (let side = 0; side < 2; side++) {
      const xStart = side === 0 ? ISO_CX - ISO_RX : ISO_CX;
      const xEnd = side === 0 ? ISO_CX : ISO_CX + ISO_RX;
      for (let px = xStart; px <= xEnd; px++) {
        const t = side === 0 ? (px - (ISO_CX - ISO_RX)) / ISO_RX : (px - ISO_CX) / ISO_RX;
        // 找到该垂直列 px 最靠前（最大 py）的有效顶面边缘点，确保不规则轮廓的剖面严丝合缝！
        let edgePy = -1;
        let uEdge = side === 0 ? t : 1;
        let vEdge = side === 0 ? 1 : 1 - t;
        for (let scanY = ISO_CY + ISO_RY; scanY >= ISO_CY - ISO_RY; scanY--) {
          const dxS = (px - ISO_CX) / ISO_RX;
          const dyS = (scanY - ISO_CY) / ISO_RY;
          if (Math.abs(dxS) + Math.abs(dyS) > 1.0) continue;
          const uS = (dxS + dyS) * 0.5 + 0.5;
          const vS = (dyS - dxS) * 0.5 + 0.5;
          if (isInsideFootprint(uS, vS, seedNum, medium)) {
            edgePy = scanY;
            uEdge = uS;
            vEdge = vS;
            break;
          }
        }
        if (edgePy < 0) continue;
        const blockThick = getBlockThick(medium);
        const hEdge = Math.round(surfaceHeight(medium, uEdge, vEdge, seedNum, activeSlots, sandOasis));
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
      if (R >= 0.65) {
        const pc = sideToXY(1, 0.62, 0.78, blockThick);
        for (let dx = -6; dx <= 6; dx++) for (let dy = -3; dy <= 0; dy++) stamp(pc.x + dx, pc.y + dy, PALETTES.wood[dy === -3 ? 2 : 0]!);
        for (let dy = -9; dy <= -4; dy++) stamp(pc.x - 1, pc.y + dy, PALETTES.wood[1]!);
        stamp(pc.x + 3, pc.y - 2, hex('#ffe47a'), true);
        stamp(pc.x + 4, pc.y - 2, hex('#ffe47a'), true);
      }
    } else if (medium === 'lava') {
      for (let k = 0; k < 2 + Math.round(R * 4); k++) {
        const p = sideToXY((k % 2) as 0 | 1, 0.2 + rng() * 0.6, 0.35 + rng() * 0.42, blockThick);
        stamp(p.x, p.y, PALETTES.obsidian[3]!, true);
        stamp(p.x, p.y - 1, PALETTES.obsidian[4]!, true);
        stamp(p.x + 1, p.y, PALETTES.obsidian[2]!, true);
      }
    }
  }

  /**
   * 全组件专属趣味点击交互：点哪儿都有对应反馈！
   */
  public interactAt(mx: number, my: number): boolean {
    // 优先检测是否点中了陪伴小机器人
    if (this.state && Math.hypot(mx - this.robot.screenX, my - (this.robot.screenY - 7)) < 14) {
      this.robot.onClick();
      return true;
    }

    let best: PixelSprite | null = null;
    let bd = 1e9;
    for (const o of this.sprites) {
      if (o.kind === 'tuft') continue;
      const d = Math.hypot(mx - (o.bx + o.cx), my - (o.by + o.cy));
      if (d < 32 && d < bd) {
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
      best.jumpVel = -1.7;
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

  public renderFrame(ctx: CanvasRenderingContext2D, imgData: ImageData, time: number, dt: number, wind: WindMode, dir: 1 | -1): void {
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
          this.frameBuf[cell.idx] = pack([192, 234, 248]);
        }
      } else if (cell.wave === 2) {
        const ph = valueNoise2(cell.x >> 2, cell.y >> 2, 17) * 6.28;
        if (Math.sin(time * 1.8 + ph) > 0.72) {
          this.frameBuf[cell.idx] = pack([255, 242, 165]);
        }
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

    // 1.7 《饥荒》风微缩地形奇遇（石阵篝火 / 荒漠白骨营火 / 荧光蘑菇环 / 月岛蓝晶阵 + 深夜安全暖光圈！）
    if (this.setPiece) {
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

    // 落叶堆积
    for (const [key, c] of this.piles) {
      const [x, y] = key.split(',');
      this.setPx(Number(x), Number(y), c);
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
    const obstacles = st.activeSlots
      .filter((s) => s.role !== 'tuft' && s.species !== 'bigTreeIsland' && s.species !== 'irregularIsland')
      .map((s) => ({
        u: s.u,
        v: s.v,
        r: FOUNDATION_RADIUS[s.species] ? FOUNDATION_RADIUS[s.species]! * 0.78 : 0.052,
      }));
    this.robot.update(
      dt,
      st,
      {
        medium: st.medium,
        isWaterSurface: isWaterAt(this.robot.u, this.robot.v),
        canDiveSubsurface: MEDIUM_TAXONOMY[st.medium].allowSubsurfaceDive,
        isSubsurfaceWaterAt: isSubWaterAt,
        isInside: (u, v) => isInsideFootprint(u, v, seedNumCur, st.medium),
        obstacles,
      },
      (u, v) => {
        const p = projectUV(u, v);
        const elev = Math.round(surfaceHeight(st.medium, u, v, seedNumCur, st.activeSlots, this.sandOasis));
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
      // 弹簧阻尼摇摆 + 点击弹跳物理更新
      const acc = -0.22 * o.shakePos - 0.18 * o.shakeVel;
      o.shakeVel += acc * dt;
      o.shakePos += o.shakeVel * dt;
      if (o.jumpY !== 0 || o.jumpVel !== 0) {
        o.jumpVel += 0.18 * dt;
        o.jumpY += o.jumpVel * dt;
        if (o.jumpY > 0) { o.jumpY = 0; o.jumpVel = 0; }
      }
      const jOff = Math.round(o.jumpY);

      // 建筑与植物脚底嵌入式基座裙边 + 接触阴影（AO）：彻底把建筑与地形像素级咬合在一起！
      if (o.kind === 'building' || o.kind === 'plant') {
        const rx = o.kind === 'building' ? clamp(Math.round(o.maxD * 0.68), 6, 18) : clamp(Math.round(o.maxD * 0.44), 3, 9);
        const ry = Math.max(2, Math.round(rx * 0.45));
        const skirtCol = ambTone(hex(MEDIUM_REGISTRY[st.medium].sideL[0]));
        for (let sy = -ry + 1; sy <= ry + 1; sy++) {
          for (let sx = -rx; sx <= rx; sx++) {
            const norm = (sx * sx) / (rx * rx) + (sy * sy) / ((ry + 0.5) * (ry + 0.5));
            if (norm > 1) continue;
            const px = o.bx + sx;
            const py = o.by + sy;
            if (px >= 0 && px < DIORAMA_W && py >= 0 && py < DIORAMA_H) {
              if (o.kind === 'building' && sy >= -1 && sy <= 1 && norm < 0.72) {
                // 嵌入式地形基座裙边（让建筑底部 2px 与地面材质无缝咬合）
                blendPixel(this.frameBuf, py * DIORAMA_W + px, skirtCol, 0.52);
              }
              const aoAlpha = (1 - norm) * (o.kind === 'building' ? 0.42 : 0.26);
              blendPixel(this.frameBuf, py * DIORAMA_W + px, [16, 18, 24], aoAlpha);
            }
          }
        }
      }

      const sway = (wv + Math.sin(time * 2.1 + o.bx * 0.05) * 0.22 * Math.abs(base)) * o.flex + o.shakePos;
      const holoKey = `${o.species}@${o.bx},${o.by}`;
      const scanStart = this.holoScans.get(holoKey);
      let scanFrac = 2; // >1 表示已完成实体化
      if (scanStart !== undefined) {
        scanFrac = (time - scanStart) / 0.85;
        if (scanFrac >= 1) {
          this.holoScans.delete(holoKey);
          scanFrac = 2;
        }
      }
      for (let i = 0; i < o.n; i++) {
        if (!o.alive[i]) {
          // 落叶 1.5~2.7 秒后自动复原回枝头
          if (o.regrowAt[i]! > 0 && time >= o.regrowAt[i]!) {
            o.alive[i] = 1;
            o.regrowAt[i] = 0;
          } else {
            continue;
          }
        }
        let dx = sway * o.hf[i]!;
        if (o.edge[i]) {
          dx += Math.sin(time * 6 + o.px[i]! * 0.4 + o.py[i]! * 0.3) * 0.45 * Math.min(1.4, Math.abs(wv) + Math.abs(o.shakePos) * 0.3);
        }
        const x = o.bx + o.px[i]! + Math.round(dx);
        const y = o.by + o.py[i]! + jOff;
        if (scanFrac < 1) {
          const hNorm = o.hf[i]!; // 0 脚底 -> 1 顶部
          if (Math.abs(hNorm - scanFrac) < 0.08) {
            this.setPx(x, y, pack([190, 252, 255])); // 亮青色激光扫描线
          } else if (hNorm > scanFrac) {
            // 扫描线以上：青蓝全息蓝图虚影
            if (((x + y) & 1) === 0 && x >= 0 && x < DIORAMA_W && y >= 0 && y < DIORAMA_H) {
              blendPixel(this.frameBuf, y * DIORAMA_W + x, [90, 220, 255], 0.42);
            }
          } else {
            this.setPx(x, y, o.col[i]!);
          }
        } else {
          this.setPx(x, y, o.col[i]!);
        }
        if (o.sheddable && o.leaf[i] && stormDrop && Math.random() < stormDrop * (0.3 + o.hf[i]!)) {
          this.detachLeaf(o, i, x, y, 0);
        }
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
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.vy = Math.min(0.45, p.vy + 0.012 * dt);
      p.vx += (wv * 0.32 - p.vx) * 0.04 * dt + Math.sin(time * 5 + p.f) * 0.02;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y >= p.gy) {
        this.piles.set(`${Math.round(p.x)},${Math.round(p.gy)}`, p.c);
        this.particles.splice(i, 1);
        continue;
      }
      if (p.x < 0 || p.x >= DIORAMA_W) {
        this.particles.splice(i, 1);
        continue;
      }
      this.setPx(Math.round(p.x), Math.round(p.y), p.c);
    }
    // 4.5 互动特效粒子（火山喷火球 / 荧光毒泡 / 水花 / 像素爱心）
    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i]!;
      p.life += dt / 60;
      if (p.life >= p.maxLife) { this.fxParticles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const px = Math.round(p.x), py = Math.round(p.y);
      if (p.shape === 'heart') {
        const pts = [[-1, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
        for (const [dx, dy] of pts) this.setPx(px + dx!, py + dy!, p.c);
      } else {
        this.setPx(px, py, p.c);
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
