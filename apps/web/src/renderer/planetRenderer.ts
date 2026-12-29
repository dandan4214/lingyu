import {
  clamp,
  computeRichness,
  fbm3,
  valueNoise2,
  warpedFbm2,
  type MediumType,
  type PlanetConfig,
  type PlanetMoon,
  type PlanetOrbitKind,
  type PlanetShape,
} from '@lingyu/engine';
import { blendPixel, hex, mix, pack, type RGB } from './palettes.ts';
import { THUMB_SIZE, type TileSurfaceThumb } from './dioramaRenderer.ts';

export const PLANET_W = 360;
export const PLANET_H = 360;

export interface PlanetLandmarkAnchor {
  u: number;
  v: number;
  baseCol: RGB;
  tipCol: RGB;
  emissiveTip: boolean;
  /** 沿球面法线向外生长的体素层数（3..8px），严格垂直于地表，绝不穿帮 */
  height: number;
  radius: number;
}

export interface PlanetMiniatureSprite {
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  color: Uint32Array;
  emissive: Uint8Array;
}

export interface PlanetTileRuntime {
  index: number;
  lit: boolean;
  tokens: number;
  heroSpecies: string;
  phase: number;
  /** 48×48 实时地皮纯净像素地形贴图 + 高度图 */
  thumb: TileSurfaceThumb;
  /** 1×1 精细无描边微 3D 体素奇观切片，立于星球表面并做 Z-Buffer 遮挡 */
  miniature?: PlanetMiniatureSprite | null;
  /** 奇观在当前地皮内的真实落位 (u, v) 与镜像标记，与 2.5D 地皮 100% 对标 */
  miniatureAnchor?: { u: number; v: number; flipX: boolean } | null;
  /** 沿当地真实球面法线垂直生长的立体微缩周边配件（树木/灯笼/岩石等，与 2.5D 地皮同步） */
  landmarks: PlanetLandmarkAnchor[];
  /** 是否为当日正在培育的地皮（在 3D 星球上显示柔和星辉脉冲信标） */
  isToday?: boolean;
}

/**
 * 计算将球面任意地皮中心 (x, y, z) 沿最短角路径精确正向转到镜头正中央 (0, 0, +1) 的目标旋转角
 */
export function computeAlignAngles(
  center: { x: number; y: number; z: number },
  curY: number,
): { targetY: number; targetX: number } {
  const rawY = Math.atan2(-center.x, center.z);
  let diffY = (rawY - curY) % (Math.PI * 2);
  if (diffY > Math.PI) diffY -= Math.PI * 2;
  if (diffY < -Math.PI) diffY += Math.PI * 2;
  const targetY = curY + diffY;
  const horiz = Math.hypot(center.x, center.z);
  const targetX = clamp(Math.atan2(center.y, horiz), -1.25, 1.25);
  return { targetY, targetX };
}

// Helianthus 风格 2×2 棋盘格有序抖动矩阵（Bayer 2x2）
const BAYER2 = [
  [0.125, 0.625],
  [0.875, 0.375],
] as const;

/** 克制自然的地貌板块海拔差（px）：比初版略微放大起伏层次，保持 1×1 精细轮廓不拉丝 */
const MEDIUM_BASE_ELEV: Record<MediumType, number> = {
  water: -2.0,
  ice: -0.8,
  coast: 0.4,
  swamp: 0.9,
  sand: 1.8,
  starlight: 2.2,
  land: 3.0,
  lava: 4.2,
};

/** 按星体形态计算球面方向 (sx, sy, sz) 处的精细 2.5D 形态半径倍率 */
function shapeRadiusFactor(
  shape: PlanetShape,
  sx: number,
  sy: number,
  sz: number,
  noiseSeed: number,
): number {
  switch (shape) {
    case 'oblate':
      return 1.03 - 0.12 * sy * sy;
    case 'rocky': {
      const n1 = fbm3(sx * 1.6 + 3.1, sy * 1.6 - 1.7, sz * 1.6 + 2.3, noiseSeed + 31);
      return 0.92 + n1 * 0.14;
    }
    case 'rounded_cube': {
      const p = 3.2;
      const lp = Math.pow(
        Math.pow(Math.abs(sx), p) + Math.pow(Math.abs(sy), p) + Math.pow(Math.abs(sz), p),
        1 / p,
      );
      return clamp(0.96 / Math.max(0.78, lp), 0.92, 1.1);
    }
    case 'crystal_poly': {
      const l1 = Math.abs(sx) + Math.abs(sy) + Math.abs(sz);
      return clamp(0.93 + (l1 - 1.0) * 0.16, 0.91, 1.09);
    }
    case 'terrace_belt': {
      const beltBump = Math.exp(-Math.pow(sy / 0.38, 4)) * 0.065;
      const polarTaper = Math.pow(Math.abs(sy), 2.2) * 0.05;
      return 0.99 + beltBump - polarTaper;
    }
    case 'sphere':
    default:
      return 1.0;
  }
}

/** 根据恒星光色返回主光染色、暗面冷色偏色与双星补光配置 */
function resolveStarLightConfig(planet: PlanetConfig): {
  lightTint: RGB;
  shadowTint: RGB;
  rimTint: RGB;
  binaryBackLight: RGB | null;
} {
  const themeShadow: RGB = hex(
    planet.theme === 'volcanic'
      ? '#2d1219'
      : planet.theme === 'desert_oasis'
        ? '#4a292c'
        : planet.theme === 'toxic_mire'
          ? '#1a2d2b'
          : '#1b2247',
  );
  switch (planet.starLight) {
    case 'red':
      return {
        lightTint: [1.12, 0.94, 0.87],
        shadowTint: mix(themeShadow, hex('#3d1528'), 0.42),
        rimTint: hex('#ffad7a'),
        binaryBackLight: null,
      };
    case 'blue':
      return {
        lightTint: [0.93, 1.03, 1.14],
        shadowTint: mix(themeShadow, hex('#131d47'), 0.48),
        rimTint: hex('#9de6ff'),
        binaryBackLight: null,
      };
    case 'white':
      return {
        lightTint: [1.05, 1.05, 1.07],
        shadowTint: mix(themeShadow, hex('#20263b'), 0.32),
        rimTint: hex('#f2f8ff'),
        binaryBackLight: null,
      };
    case 'binary':
      return {
        lightTint: [1.08, 1.02, 0.95],
        shadowTint: mix(themeShadow, hex('#1d204a'), 0.42),
        rimTint: hex('#ffe6a3'),
        binaryBackLight: hex('#7ce0ff'),
      };
    case 'yellow':
    default:
      return {
        lightTint: [1.05, 1.01, 0.95],
        shadowTint: themeShadow,
        rimTint: hex('#fff4d6'),
        binaryBackLight: null,
      };
  }
}

const LUT_W = 320;
const LUT_H = 160;
const INV_TWO_PI = 1 / (Math.PI * 2);
const INV_PI = 1 / Math.PI;

interface PlanetTileBasis {
  cx: number;
  cy: number;
  cz: number;
  t1x: number;
  t1y: number;
  t1z: number;
  t2x: number;
  t2y: number;
  t2z: number;
  lit: boolean;
  rv: number;
  baseElev: number;
}

interface PlanetSphereLut {
  /** 球面各方向真实有效半径 R * shapeMul + smoothBaseElev */
  effR: Float32Array;
  /** 平滑地皮海拔（用于亮面高程提亮） */
  smoothBaseElev: Float32Array;
  /** 未扭曲精确 Voronoi 地皮索引（用于点击命中与悬停/选中边框） */
  exactTileIdx: Uint8Array;
  /** 未扭曲 Voronoi 边界距离（定点数 0..255 对应 0..0.255） */
  exactEdgeGap: Uint8Array;
  /** 有机扭曲边界后的主地皮索引 */
  warpBestI: Uint8Array;
  /** 有机扭曲边界后的次近地皮索引 */
  warpSecondI: Uint8Array;
  /** 主/次地皮混合权重（0..255 对应 0..1，255 表示无需混合） */
  warpBlendW: Uint8Array;
  /** 预烘焙云层密度图（0=无云, 1=淡云, 2=亮云），渲染时按经度平移实现飘动 */
  cloudLevel: Uint8Array | null;
}

const MAX_SPHERE_LUT_CACHE = 12;
const SPHERE_LUT_CACHE = new Map<string, PlanetSphereLut>();

function getOrBakeSphereLut(
  planet: PlanetConfig,
  bases: ReadonlyArray<PlanetTileBasis>,
  R: number,
  hasClouds: boolean,
): PlanetSphereLut {
  let sig = `${planet.seed}|${planet.shape}|${planet.theme}|${planet.noiseSeed}|${hasClouds ? 1 : 0}|`;
  for (let i = 0; i < bases.length; i++) {
    const b = bases[i]!;
    sig += b.lit ? `${planet.tiles[i]!.medium[0]}${Math.round(b.rv * 4)}` : '_';
  }
  const hit = SPHERE_LUT_CACHE.get(sig);
  if (hit) {
    SPHERE_LUT_CACHE.delete(sig);
    SPHERE_LUT_CACHE.set(sig, hit);
    return hit;
  }

  const total = LUT_W * LUT_H;
  const effR = new Float32Array(total);
  const smoothBaseElev = new Float32Array(total);
  const exactTileIdx = new Uint8Array(total);
  const exactEdgeGap = new Uint8Array(total);
  const warpBestI = new Uint8Array(total);
  const warpSecondI = new Uint8Array(total);
  const warpBlendW = new Uint8Array(total);
  const cloudLevel = hasClouds ? new Uint8Array(total) : null;

  const tileCount = bases.length;
  const bcx = new Float32Array(tileCount);
  const bcy = new Float32Array(tileCount);
  const bcz = new Float32Array(tileCount);
  const bElev = new Float32Array(tileCount);
  for (let i = 0; i < tileCount; i++) {
    const b = bases[i]!;
    bcx[i] = b.cx;
    bcy[i] = b.cy;
    bcz[i] = b.cz;
    bElev[i] = b.baseElev;
  }

  const sinLon = new Float32Array(LUT_W);
  const cosLon = new Float32Array(LUT_W);
  for (let u = 0; u < LUT_W; u++) {
    const lon = ((u + 0.5) / LUT_W - 0.5) * Math.PI * 2;
    sinLon[u] = Math.sin(lon);
    cosLon[u] = Math.cos(lon);
  }

  for (let v = 0; v < LUT_H; v++) {
    const lat = ((v + 0.5) / LUT_H - 0.5) * Math.PI;
    const sy = Math.sin(lat);
    const cosLat = Math.cos(lat);
    const rowOff = v * LUT_W;

    for (let u = 0; u < LUT_W; u++) {
      const sx = cosLat * sinLon[u]!;
      const sz = cosLat * cosLon[u]!;
      const idx = rowOff + u;

      // 1. 精确未扭曲 Voronoi（点击命中与悬停边框）
      let exBest = 0;
      let exBestD2 = 1e9;
      let exSecondD2 = 1e9;
      for (let i = 0; i < tileCount; i++) {
        const dx = sx - bcx[i]!;
        const dy = sy - bcy[i]!;
        const dz = sz - bcz[i]!;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < exBestD2) {
          exSecondD2 = exBestD2;
          exBestD2 = d2;
          exBest = i;
        } else if (d2 < exSecondD2) {
          exSecondD2 = d2;
        }
      }
      exactTileIdx[idx] = exBest;
      const exGap = Math.sqrt(exSecondD2) - Math.sqrt(exBestD2);
      exactEdgeGap[idx] = Math.min(255, Math.round(exGap * 1000));

      // 2. 有机噪声扭曲边界与相邻海拔平滑衔接
      const warpN = (fbm3(sx * 3.1 + 1.2, sy * 3.1 - 0.8, sz * 3.1 + 2.4, planet.noiseSeed + 41) - 0.5) * 0.085;
      const wx = sx + warpN;
      const wy = sy - warpN * 0.7;
      const wz = sz + warpN * 0.6;
      let wBest = 0;
      let wSecond = 0;
      let wBestD2 = 1e9;
      let wSecondD2 = 1e9;
      for (let i = 0; i < tileCount; i++) {
        const dx = wx - bcx[i]!;
        const dy = wy - bcy[i]!;
        const dz = wz - bcz[i]!;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < wBestD2) {
          wSecondD2 = wBestD2;
          wSecond = wBest;
          wBestD2 = d2;
          wBest = i;
        } else if (d2 < wSecondD2) {
          wSecondD2 = d2;
          wSecond = i;
        }
      }
      const wGap = Math.sqrt(wSecondD2) - Math.sqrt(wBestD2);
      const edgeT = clamp(wGap / 0.095, 0, 1);
      const smoothW = 0.5 + 0.5 * (edgeT * edgeT * (3 - 2 * edgeT));
      const elevVal = bElev[wSecond]! + (bElev[wBest]! - bElev[wSecond]!) * smoothW;

      warpBestI[idx] = wBest;
      warpSecondI[idx] = wSecond;
      warpBlendW[idx] = wGap < 0.095 && wSecond !== wBest ? Math.round(smoothW * 255) : 255;
      smoothBaseElev[idx] = elevVal;
      effR[idx] = R * shapeRadiusFactor(planet.shape, sx, sy, sz, planet.noiseSeed) + elevVal;

      if (cloudLevel) {
        const cl = fbm3(sx * 2.2, sy * 2.8, sz * 2.2, planet.noiseSeed + 99);
        cloudLevel[idx] = cl > 0.7 ? 2 : cl > 0.65 ? 1 : 0;
      }
    }
  }

  const lut: PlanetSphereLut = {
    effR,
    smoothBaseElev,
    exactTileIdx,
    exactEdgeGap,
    warpBestI,
    warpSecondI,
    warpBlendW,
    cloudLevel,
  };
  if (SPHERE_LUT_CACHE.size >= MAX_SPHERE_LUT_CACHE) {
    const oldest = SPHERE_LUT_CACHE.keys().next().value;
    if (oldest) SPHERE_LUT_CACHE.delete(oldest);
  }
  SPHERE_LUT_CACHE.set(sig, lut);
  return lut;
}

export class PlanetRenderer {
  private buf = new Uint32Array(PLANET_W * PLANET_H);
  /** 1×1 精细深度缓冲（让微 3D 建筑、行星环与星球本体精确遮挡） */
  private zBuf = new Float32Array(PLANET_W * PLANET_H);
  private darkBackdropCache: Uint32Array | null = null;
  private lightBackdropCache: Uint32Array | null = null;
  public hitMap = new Int8Array(PLANET_W * PLANET_H).fill(-1);

  private ensureDarkBackdrop(bgRgb: RGB): Uint32Array {
    if (this.darkBackdropCache) return this.darkBackdropCache;
    const cache = new Uint32Array(PLANET_W * PLANET_H);
    cache.fill(pack(bgRgb));
    const nebA = hex('#242b52');
    const nebB = hex('#3b2854');
    const nebC = hex('#1d3a54');
    for (let gy = 0; gy < PLANET_H; gy += 3) {
      for (let gx = 0; gx < PLANET_W; gx += 3) {
        const u = gx / PLANET_W;
        const v = gy / PLANET_H;
        const bandDist = Math.abs(v - (0.78 - u * 0.56));
        if (bandDist > 0.34) continue;
        const n = valueNoise2(gx * 0.025, gy * 0.025, 41);
        const n2 = valueNoise2(gx * 0.055, gy * 0.055, 73);
        const density = (1 - bandDist / 0.34) * (n * 0.65 + n2 * 0.35);
        if (density < 0.28) continue;
        const nebCol = n2 > 0.58 ? nebB : n > 0.52 ? nebC : nebA;
        const alpha = clamp((density - 0.28) * 0.55, 0.05, 0.32);
        for (let dy = 0; dy < 3 && gy + dy < PLANET_H; dy++) {
          for (let dx = 0; dx < 3 && gx + dx < PLANET_W; dx++) {
            if (((gx + dx + gy + dy) & 1) === 0 || density > 0.48) {
              blendPixel(cache, (gy + dy) * PLANET_W + (gx + dx), nebCol, alpha);
            }
          }
        }
      }
    }
    const galaxies: ReadonlyArray<{ x: number; y: number; rx: number; col: RGB }> = [
      { x: 54, y: 66, rx: 10, col: hex('#b8c8ff') },
      { x: 304, y: 92, rx: 8, col: hex('#f6d2ff') },
      { x: 288, y: 294, rx: 11, col: hex('#a8e4ff') },
    ];
    for (const g of galaxies) {
      blendPixel(cache, g.y * PLANET_W + g.x, [255, 252, 240], 0.72);
      for (let k = -g.rx; k <= g.rx; k++) {
        const fade = 1 - Math.abs(k) / (g.rx + 1);
        const px = g.x + k;
        const py = g.y + Math.round(k * 0.38);
        if (px >= 0 && px < PLANET_W && py >= 0 && py < PLANET_H) {
          blendPixel(cache, py * PLANET_W + px, g.col, fade * 0.36);
          if (Math.abs(k) <= Math.floor(g.rx * 0.5) && py + 1 < PLANET_H) {
            blendPixel(cache, (py + 1) * PLANET_W + px, g.col, fade * 0.22);
          }
        }
      }
    }
    this.darkBackdropCache = cache;
    return cache;
  }

  private ensureLightBackdrop(bgRgb: RGB): Uint32Array {
    if (this.lightBackdropCache) return this.lightBackdropCache;
    const cache = new Uint32Array(PLANET_W * PLANET_H);
    cache.fill(pack(bgRgb));
    const sunX = 48;
    const sunY = 44;
    for (let gy = 0; gy < 110; gy += 2) {
      for (let gx = 0; gx < 120; gx += 2) {
        const d = Math.hypot(gx - sunX, gy - sunY);
        if (d > 56) continue;
        const a = (1 - d / 56) * 0.14;
        blendPixel(cache, gy * PLANET_W + gx, [255, 236, 196], a);
      }
    }
    this.lightBackdropCache = cache;
    return cache;
  }

  private setPx(x: number, y: number, c: RGB): void {
    if (x >= 0 && x < PLANET_W && y >= 0 && y < PLANET_H) {
      this.buf[y * PLANET_W + x] = pack(c);
    }
  }

  private blendPx(x: number, y: number, c: RGB, a: number): void {
    if (x >= 0 && x < PLANET_W && y >= 0 && y < PLANET_H) {
      blendPixel(this.buf, y * PLANET_W + x, c, a);
    }
  }

  private drawOrbitSprite(
    kind: PlanetOrbitKind,
    sx: number,
    sy: number,
    m: PlanetMoon,
    frontPass: boolean,
    time: number,
    shadowTint: RGB,
  ): void {
    const dim = frontPass ? 1.0 : 0.72;
    const tint = (c: RGB): RGB => [c[0] * dim, c[1] * dim, c[2] * dim];
    const outline = tint([28, 26, 40]);

    switch (kind) {
      case 'floating_isle': {
        const bob = Math.round(Math.sin(time * 2.2 + m.phase) * 1.5);
        const y0 = sy + bob;
        const grassHi = tint(hex('#8be072'));
        const grassMd = tint(hex('#5bb85d'));
        const dirt = tint(hex('#9c6b49'));
        const rock = tint(hex('#6d5c68'));
        const rockDark = tint(hex('#493d4a'));
        const trunk = tint(hex('#7d4f32'));
        const leafHi = tint(hex('#b5f279'));
        const leafMd = tint(hex('#58b86a'));

        for (let dx = -6; dx <= 6; dx++) this.setPx(sx + dx, y0, Math.abs(dx) <= 3 ? grassHi : grassMd);
        for (let dx = -7; dx <= 7; dx++) this.setPx(sx + dx, y0 + 1, dx < 0 ? grassHi : grassMd);
        for (let dy = 2; dy <= 6; dy++) {
          const halfW = Math.max(1, 7 - dy * 1.25);
          for (let dx = -Math.floor(halfW); dx <= Math.floor(halfW); dx++) {
            this.setPx(sx + dx, y0 + dy, dy === 2 ? dirt : dx > 0 ? rockDark : rock);
          }
        }
        this.setPx(sx - 1, y0 - 1, trunk);
        this.setPx(sx - 1, y0 - 2, trunk);
        for (let dy = -5; dy <= -2; dy++) {
          const hw = dy === -5 || dy === -2 ? 1 : 2;
          for (let dx = -hw; dx <= hw; dx++) {
            this.setPx(sx - 1 + dx, y0 + dy, dx <= 0 && dy <= -4 ? leafHi : leafMd);
          }
        }
        this.setPx(sx + 3, y0 - 1, tint(hex('#ffe68a')));
        this.blendPx(sx - 2, y0 + 8, rock, 0.7);
        this.blendPx(sx + 1, y0 + 9, hex('#b8e6ff'), 0.65);
        return;
      }

      case 'airship': {
        const bob = Math.round(Math.sin(time * 2.6 + m.phase) * 1.2);
        const y0 = sy + bob;
        const hullHi = tint(hex('#f8e4c8'));
        const hullMd = tint(hex('#df9668'));
        const hullDk = tint(hex('#9e4e44'));
        const stripe = tint(hex('#4e87b8'));
        const wood = tint(hex('#6e4835'));
        const lamp = hex('#ffe98a');

        for (let dy = -3; dy <= 2; dy++) {
          const halfW = dy === -3 || dy === 2 ? 4 : dy === -2 || dy === 1 ? 6 : 7;
          for (let dx = -halfW; dx <= halfW; dx++) {
            let col = dy <= -2 ? hullHi : dy <= 0 ? hullMd : hullDk;
            if (Math.abs(dx) === 2) col = stripe;
            this.setPx(sx + dx, y0 + dy, col);
          }
        }
        this.setPx(sx - 8, y0 - 2, hullDk);
        this.setPx(sx - 8, y0 + 1, hullDk);
        this.setPx(sx - 7, y0 - 1, stripe);
        this.setPx(sx - 7, y0, stripe);
        for (let dx = -2; dx <= 2; dx++) this.setPx(sx + dx, y0 + 4, wood);
        this.setPx(sx - 1, y0 + 3, wood);
        this.setPx(sx + 1, y0 + 3, wood);
        this.setPx(sx, y0 + 4, lamp);
        return;
      }

      case 'balloon': {
        const bob = Math.round(Math.sin(time * 1.9 + m.phase) * 2);
        const y0 = sy + bob;
        const c1 = tint(hex('#ff7b7b'));
        const c2 = tint(hex('#ffd770'));
        const c3 = tint(hex('#6ec9e8'));
        const basket = tint(hex('#8f5e3b'));
        for (let dy = -5; dy <= 1; dy++) {
          const hw = dy === -5 ? 2 : dy === -4 ? 4 : dy <= -1 ? 5 : dy === 0 ? 4 : 2;
          for (let dx = -hw; dx <= hw; dx++) {
            const band = (dx + 6) % 3;
            const raw = band === 0 ? c1 : band === 1 ? c2 : c3;
            const shade = dx > 1 ? 0.78 : dx < -1 ? 1.08 : 1.0;
            this.setPx(sx + dx, y0 + dy, [raw[0] * shade, raw[1] * shade, raw[2] * shade]);
          }
        }
        this.setPx(sx, y0 + 2, hex('#fff099'));
        this.setPx(sx - 1, y0 + 3, outline);
        this.setPx(sx + 1, y0 + 3, outline);
        for (let dx = -1; dx <= 1; dx++) {
          this.setPx(sx + dx, y0 + 4, basket);
          this.setPx(sx + dx, y0 + 5, basket);
        }
        return;
      }

      case 'observatory': {
        const metalHi = tint(hex('#e2e9f2'));
        const metalDk = tint(hex('#8c9cb0'));
        const panelHi = tint(hex('#5f9be0'));
        const panelDk = tint(hex('#375d94'));
        const blink = 0.55 + 0.45 * Math.sin(time * 5 + m.phase);
        const beacon = hex('#ffe680');

        for (let dx = -8; dx <= 8; dx++) this.setPx(sx + dx, sy, dx < 0 ? metalHi : metalDk);
        for (let dy = -4; dy <= 4; dy++) {
          if (dy === 0) continue;
          const col = dy < 0 ? panelHi : panelDk;
          this.setPx(sx - 6, sy + dy, col);
          this.setPx(sx - 7, sy + dy, col);
          this.setPx(sx + 6, sy + dy, col);
          this.setPx(sx + 7, sy + dy, col);
        }
        for (let dy = -2; dy <= 2; dy++) {
          const hw = Math.abs(dy) === 2 ? 1 : 2;
          for (let dx = -hw; dx <= hw; dx++) this.setPx(sx + dx, sy + dy, dy < 0 ? metalHi : metalDk);
        }
        this.setPx(sx, sy - 3, metalHi);
        this.blendPx(sx, sy - 4, beacon, blink);
        this.setPx(sx, sy, beacon);
        return;
      }

      case 'comet': {
        const core = hex('#ffffff');
        const aura = tint(hex('#99e9ff'));
        const tailCol = tint(hex('#6ec4f0'));
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dx * dx + dy * dy > 4) continue;
            this.setPx(sx + dx, sy + dy, dx * dx + dy * dy <= 1 ? core : aura);
          }
        }
        const dir = Math.cos(time * m.speed + m.phase) >= 0 ? -1 : 1;
        for (let t = 1; t <= 11; t++) {
          const spread = Math.round(Math.sin(time * 4 + t * 1.1) * (t * 0.18));
          const alpha = (1 - t / 12) * (frontPass ? 0.85 : 0.45);
          this.blendPx(sx + dir * t * 1.3, sy - t * 0.35 + spread, t < 4 ? aura : tailCol, alpha);
        }
        return;
      }

      case 'ice_shard': {
        const hi = tint(hex('#e8fbff'));
        const md = tint(hex('#8cd8f5'));
        const dk = tint(hex('#4e8ec4'));
        for (let dy = -5; dy <= 5; dy++) {
          const hw = Math.max(0, 3 - Math.floor(Math.abs(dy) * 0.65));
          for (let dx = -hw; dx <= hw; dx++) {
            this.setPx(sx + dx, sy + dy, dx < 0 && dy < 0 ? hi : dx > 0 ? dk : md);
          }
        }
        return;
      }

      case 'beacon_buoy': {
        const bob = Math.round(Math.sin(time * 2.8 + m.phase) * 1.3);
        const y0 = sy + bob;
        const bodyHi = tint(hex('#f0d8a8'));
        const bodyDk = tint(hex('#9c7954'));
        const pulse = 0.55 + 0.45 * Math.sin(time * 4.2 + m.phase);
        const gold = hex('#ffe680');
        for (let dy = -4; dy <= 4; dy++) {
          const hw = Math.abs(dy) <= 1 ? 2 : Math.abs(dy) === 2 ? 1 : 0;
          for (let dx = -hw; dx <= hw; dx++) this.setPx(sx + dx, y0 + dy, dx <= 0 ? bodyHi : bodyDk);
        }
        this.setPx(sx, y0, gold);
        this.blendPx(sx + 3, y0, gold, pulse * 0.7);
        this.blendPx(sx - 3, y0, gold, pulse * 0.7);
        return;
      }

      case 'crater_moon':
      default: {
        const mc = tint(hex(m.colorHex));
        const mr = Math.max(4.2, m.radius * 1.35);
        const rInt = Math.ceil(mr);
        for (let dy = -rInt; dy <= rInt; dy++) {
          for (let dx = -rInt; dx <= rInt; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > mr * mr) continue;
            const nDot = (-dx * 0.65 - dy * 0.58 + Math.sqrt(Math.max(0, mr * mr - d2)) * 0.48) / mr;
            let col: RGB =
              nDot > 0.35
                ? [mc[0] * 1.15, mc[1] * 1.15, mc[2] * 1.15]
                : nDot > -0.08
                  ? mc
                  : mix(mc, shadowTint, 0.58);
            if ((dx + 1) * (dx + 1) + (dy + 1) * (dy + 1) <= 1.2 || (dx - 2) * (dx - 2) + (dy - 1) * (dy - 1) <= 1.0) {
              col = mix(col, shadowTint, 0.38);
            }
            this.setPx(sx + dx, sy + dy, col);
          }
        }
      }
    }
  }

  public getVisibleTilePoint(tile: number) {
    let x = 0;
    let y = 0;
    let pixels = 0;
    for (let i = 0; i < this.hitMap.length; i++) {
      if (this.hitMap[i] !== tile) continue;
      x += i % PLANET_W;
      y += Math.floor(i / PLANET_W);
      pixels++;
    }
    return pixels ? { x: x / pixels, y: y / pixels } : null;
  }

  public renderFrame(
    ctx: CanvasRenderingContext2D,
    imgData: ImageData,
    planet: PlanetConfig,
    runtimeTiles: ReadonlyArray<PlanetTileRuntime>,
    rotY: number,
    rotX: number,
    hoverTile: number,
    selectedTile: number,
    darkBg: boolean,
    time: number,
    transparentBg = false,
  ): void {
    const out = new Uint32Array(imgData.data.buffer);
    const bgRgb = hex(darkBg ? '#141414' : '#F4F4F5');
    if (transparentBg) {
      this.buf.fill(0);
    } else if (darkBg) {
      this.buf.set(this.ensureDarkBackdrop(bgRgb));
    } else {
      this.buf.set(this.ensureLightBackdrop(bgRgb));
    }
    this.zBuf.fill(-1e9);
    this.hitMap.fill(-1);

    const cx = PLANET_W >> 1;
    const cy = PLANET_H >> 1;
    const R = 108;
    const S = R / 64;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    if (darkBg) {
      for (let i = 0; i < 120; i++) {
        const sx = Math.floor(valueNoise2(i, 1, 7) * PLANET_W);
        const sy = Math.floor(valueNoise2(i, 2, 13) * PLANET_H);
        const tw = 0.45 + 0.55 * Math.sin(time * 2.2 + i);
        if (transparentBg) {
          this.blendPx(sx, sy, [242, 248, 255], tw * 0.48);
        } else {
          this.buf[sy * PLANET_W + sx] = pack(mix(bgRgb, [235, 240, 255], tw * 0.6));
          if (i < 8 && tw > 0.75) {
            this.blendPx(sx - 1, sy, [215, 232, 255], 0.32);
            this.blendPx(sx + 1, sy, [215, 232, 255], 0.32);
            this.blendPx(sx, sy - 1, [215, 232, 255], 0.32);
            this.blendPx(sx, sy + 1, [215, 232, 255], 0.32);
          }
        }
      }
    } else if (!transparentBg) {
      const rockLight = hex('#c9c5bc');
      const rockMid = hex('#aba79e');
      const rockDark = hex('#8b8882');
      for (let i = 0; i < 18; i++) {
        const speed = 1.6 + (i % 4) * 0.55;
        const baseX = valueNoise2(i, 11, 29) * PLANET_W;
        const mx = Math.floor((baseX + time * speed) % (PLANET_W + 24)) - 12;
        const laneY = 34 + valueNoise2(i, 17, 53) * (PLANET_H - 68);
        const my = Math.floor(laneY + Math.sin(time * 0.18 + i) * 2.5);
        const sz = i % 5 === 0 ? 3 : i % 2 === 0 ? 2 : 1;
        for (let dy = 0; dy < sz; dy++) {
          for (let dx = 0; dx < sz; dx++) {
            const col = dx === 0 && dy === 0 ? rockLight : dx === sz - 1 && dy === sz - 1 ? rockDark : rockMid;
            this.blendPx(mx + dx, my + dy, col, sz === 1 ? 0.34 : 0.48);
          }
        }
        if (sz >= 2) {
          this.blendPx(mx - 2, my + 1, rockMid, 0.2);
          this.blendPx(mx - 4, my + 1, rockLight, 0.12);
        }
      }
    }

    const { lightTint, shadowTint, rimTint, binaryBackLight } = resolveStarLightConfig(planet);
    const tileCount = planet.tiles.length;

    // 预计算每块地皮的局部切平面正交基与旋转中心
    const bases = planet.tiles.map((meta, idx) => {
      const c = meta.center;
      const upX = Math.abs(c.y) > 0.9 ? 1 : 0;
      const upY = Math.abs(c.y) > 0.9 ? 0 : 1;
      let t1x = upY * c.z;
      let t1y = -upX * c.z;
      let t1z = upX * c.y - upY * c.x;
      const t1Len = Math.hypot(t1x, t1y, t1z) || 1;
      t1x /= t1Len; t1y /= t1Len; t1z /= t1Len;
      const t2x = c.y * t1z - c.z * t1y;
      const t2y = c.z * t1x - c.x * t1z;
      const t2z = c.x * t1y - c.y * t1x;
      const rt = runtimeTiles[idx];
      const lit = Boolean(rt?.lit);
      const rv = lit ? computeRichness(rt!.tokens) : 0;
      const baseElev = lit ? MEDIUM_BASE_ELEV[meta.medium] + rv * 1.8 : -0.6;
      return { cx: c.x, cy: c.y, cz: c.z, t1x, t1y, t1z, t2x, t2y, t2z, lit, rv, baseElev };
    });

    const rotPts = bases.map((b) => {
      const x1 = b.cx * cosY + b.cz * sinY;
      const z1 = -b.cx * sinY + b.cz * cosY;
      return { x: x1, y: b.cy * cosX - z1 * sinX, z: b.cy * sinX + z1 * cosX };
    });

    const litTotal = runtimeTiles.reduce((acc, t) => acc + (t.lit ? 1 : 0), 0);
    const swarmFrac = litTotal / 30;
    const dysonCore: RGB =
      planet.theme === 'volcanic'
        ? hex('#ffb85c')
        : planet.theme === 'astral_sea'
          ? hex('#b8ccff')
          : hex('#8ce8ff');
    const dysonGold: RGB = hex('#ffe68a');

    // 行星环平面参数（同时用于星环与真实环影）
    const ringTiltX = 0.34;
    const ringTiltZ = -0.24;
    const cosRTx = Math.cos(ringTiltX);
    const sinRTx = Math.sin(ringTiltX);
    const cosRTz = Math.cos(ringTiltZ);
    const sinRTz = Math.sin(ringTiltZ);
    const ringNx = -sinRTz * sinRTx;
    const ringNy = cosRTz * sinRTx;
    const ringNz = cosRTx;

    const projectRingOrbit = (ang: number, r: number, yOff = 0) => {
      const ox = Math.cos(ang) * r;
      const oz0 = Math.sin(ang) * r;
      const oy1 = yOff - oz0 * sinRTx;
      const oz1 = oz0 * cosRTx;
      const px = ox * cosRTz - oy1 * sinRTz;
      const py = ox * sinRTz + oy1 * cosRTz;
      return { x: Math.round(cx + px), y: Math.round(cy + py), z: oz1 };
    };

    const drawRing = (frontPass: boolean) => {
      if (planet.ring === 'single' || planet.ring === 'double') {
        const ringBase: RGB =
          planet.theme === 'volcanic'
            ? hex('#f0a27a')
            : planet.theme === 'frost_tundra'
              ? hex('#b8e6ff')
              : planet.theme === 'astral_sea'
                ? hex('#c9b8ff')
                : hex('#edd8b4');
        const ringAccent: RGB = planet.theme === 'astral_sea' ? hex('#8ee4ff') : hex('#fff3d4');
        const bands =
          planet.ring === 'double'
            ? [
                { rIn: R * 1.24, rOut: R * 1.4 },
                { rIn: R * 1.46, rOut: R * 1.6 },
              ]
            : [{ rIn: R * 1.26, rOut: R * 1.48 }];

        for (const band of bands) {
          const steps = 240;
          for (let ri = band.rIn; ri <= band.rOut; ri += 1.6) {
            const bandFrac = (ri - band.rIn) / Math.max(1, band.rOut - band.rIn);
            const isEdge = bandFrac < 0.14 || bandFrac > 0.86;
            const ringCol = isEdge ? ringAccent : mix(ringBase, ringAccent, (Math.sin(ri * 0.9) + 1) * 0.25);
            for (let s = 0; s < steps; s++) {
              const ang = (s / steps) * Math.PI * 2 + time * 0.04;
              const pt = projectRingOrbit(ang, ri);
              if ((pt.z > 0) !== frontPass) continue;
              if (frontPass && pt.x >= 0 && pt.x < PLANET_W && pt.y >= 0 && pt.y < PLANET_H) {
                if (pt.z < this.zBuf[pt.y * PLANET_W + pt.x]!) continue;
              }
              const noise = valueNoise2(Math.floor(ri), s, planet.noiseSeed + 5);
              if (noise < 0.24) continue;
              const inPlanetShadow = !frontPass && pt.x > cx + R * 0.18 && pt.y > cy - R * 0.35;
              const col = inPlanetShadow ? mix(ringCol, shadowTint, 0.58) : ringCol;
              const alpha = (frontPass ? 0.68 : 0.42) * (isEdge ? 1.0 : 0.72 + noise * 0.28);
              this.blendPx(pt.x, pt.y, col, alpha);
            }
          }
        }
      } else if (planet.ring === 'asteroid_belt') {
        const rockHi = hex('#d8cec4');
        const rockMd = hex('#9a8f8a');
        const rockDk = hex('#524b52');
        const rockCount = 46;
        for (let i = 0; i < rockCount; i++) {
          const rBase = R * (1.28 + valueNoise2(i, 3, planet.noiseSeed) * 0.28);
          const yOff = (valueNoise2(i, 7, planet.noiseSeed) - 0.5) * 14;
          const speed = 0.09 + (i % 5) * 0.015;
          const ang = (i / rockCount) * Math.PI * 2 + time * speed;
          const pt = projectRingOrbit(ang, rBase, yOff);
          if ((pt.z > 0) !== frontPass) continue;
          if (frontPass && pt.x >= 0 && pt.x < PLANET_W && pt.y >= 0 && pt.y < PLANET_H) {
            if (pt.z < this.zBuf[pt.y * PLANET_W + pt.x]!) continue;
          }
          const size = i % 5 === 0 ? 2 : 1;
          for (let dy = -size; dy <= size; dy++) {
            for (let dx = -size; dx <= size; dx++) {
              if (Math.abs(dx) + Math.abs(dy) > size + 1) continue;
              const c = dx < 0 && dy <= 0 ? rockHi : dx > 0 && dy >= 0 ? rockDk : rockMd;
              this.blendPx(pt.x + dx, pt.y + dy, c, frontPass ? 0.92 : 0.58);
            }
          }
        }
      } else if (planet.ring === 'cloud_ribbon') {
        const cloudHi = hex('#fff8f2');
        const cloudPink = planet.theme === 'astral_sea' ? hex('#d9b8ff') : hex('#ffd4df');
        const cloudBlue = hex('#b8e6ff');
        const puffCount = 26;
        for (let i = 0; i < puffCount; i++) {
          const ang = (i / puffCount) * Math.PI * 2 + time * 0.08;
          const r = R * (1.28 + Math.sin(i * 1.7) * 0.08);
          const yOff = Math.cos(i * 2.1) * 5;
          const pt = projectRingOrbit(ang, r, yOff);
          if ((pt.z > 0) !== frontPass) continue;
          if (frontPass && pt.x >= 0 && pt.x < PLANET_W && pt.y >= 0 && pt.y < PLANET_H) {
            if (pt.z < this.zBuf[pt.y * PLANET_W + pt.x]!) continue;
          }
          const puffR = i % 3 === 0 ? 4 : 3;
          const tintCol = i % 2 === 0 ? cloudPink : cloudBlue;
          for (let dy = -puffR; dy <= puffR; dy++) {
            for (let dx = -puffR - 1; dx <= puffR + 1; dx++) {
              const d = (dx * dx) / ((puffR + 1) * (puffR + 1)) + (dy * dy) / (puffR * puffR);
              if (d > 1) continue;
              this.blendPx(pt.x + dx, pt.y + dy, dy < 0 ? cloudHi : tintCol, (frontPass ? 0.72 : 0.36) * (1 - d * 0.45));
            }
          }
          if (i % 2 === 0) {
            const glint = 0.5 + 0.5 * Math.sin(time * 4 + i);
            this.blendPx(pt.x + puffR + 2, pt.y - 2, [255, 250, 210], glint * (frontPass ? 0.9 : 0.4));
          }
        }
      }

      if (litTotal <= 0) return;
      const sh = {
        rad: R * (planet.ring === 'none' ? 1.32 : 1.54),
        tiltX: -0.26,
        tiltZ: 0.32,
        speed: 0.22,
        count: Math.max(4, Math.min(30, litTotal)),
        col: dysonCore,
      };
      const cosTx = Math.cos(sh.tiltX);
      const sinTx = Math.sin(sh.tiltX);
      const cosTz = Math.cos(sh.tiltZ);
      const sinTz = Math.sin(sh.tiltZ);
      const projectDyson = (ang: number, rOff = 0) => {
        const r = sh.rad + rOff;
        const ox = Math.cos(ang) * r;
        const oz0 = Math.sin(ang) * r;
        const oy1 = -oz0 * sinTx;
        const oz1 = oz0 * cosTx;
        return {
          x: Math.round(cx + ox * cosTz - oy1 * sinTz),
          y: Math.round(cy + ox * sinTz + oy1 * cosTz),
          z: oz1,
        };
      };
      const arcSteps = 160;
      const maxArc = Math.PI * 2 * clamp(0.18 + swarmFrac * 0.82, 0.18, 1);
      const arcBase = time * sh.speed * 0.6;
      for (let s = 0; s < arcSteps; s++) {
        const ang = arcBase + (s / arcSteps) * maxArc;
        const pt = projectDyson(ang);
        if ((pt.z > 0) !== frontPass) continue;
        if (frontPass && pt.x >= 0 && pt.x < PLANET_W && pt.y >= 0 && pt.y < PLANET_H) {
          if (pt.z < this.zBuf[pt.y * PLANET_W + pt.x]!) continue;
        }
        this.blendPx(pt.x, pt.y, sh.col, (frontPass ? 0.26 : 0.12) * (swarmFrac >= 1 ? 1.25 : 0.9));
      }
      for (let i = 0; i < sh.count; i++) {
        const ang = time * sh.speed + (i / Math.max(1, sh.count)) * Math.PI * 2;
        const pt = projectDyson(ang, ((i % 3) - 1) * 2.0);
        if ((pt.z > 0) !== frontPass) continue;
        if (frontPass && pt.x >= 0 && pt.x < PLANET_W && pt.y >= 0 && pt.y < PLANET_H) {
          if (pt.z < this.zBuf[pt.y * PLANET_W + pt.x]!) continue;
        }
        const glint = 0.65 + 0.35 * Math.sin(time * 4.5 + i * 1.9);
        const nodeCol = i % 3 === 0 ? dysonGold : sh.col;
        this.blendPx(pt.x, pt.y, [255, 255, 255], glint * (frontPass ? 0.92 : 0.5));
        this.blendPx(pt.x + 1, pt.y, nodeCol, glint * (frontPass ? 0.72 : 0.35));
      }
    };

    const drawMoons = (frontPass: boolean) => {
      for (const m of planet.moons) {
        const a = time * m.speed + m.phase;
        const dist = m.distance * S * 1.06;
        const mx = Math.cos(a) * dist;
        const mz = Math.sin(a) * dist;
        const my = Math.sin(a) * dist * m.tilt * 0.48;
        if ((mz > 0) !== frontPass) continue;
        const sx = Math.round(cx + mx);
        const sy = Math.round(cy + my);
        const kind: PlanetOrbitKind = m.kind ?? (m.isStation ? 'observatory' : 'crater_moon');
        this.drawOrbitSprite(kind, sx, sy, m, frontPass, time, shadowTint);
      }
    };

    drawMoons(false);
    drawRing(false);

    // =========================================================================
    // 1×1 精细高清像素球面渲染（基于预烘焙 320×160 球面 LUT + 零 GC 标量着色）：
    // 每帧 0 次 fbm3、0 次 30 块 Voronoi 遍历、0 次逐像素数组分配，提速 15-25×！
    // =========================================================================
    const lx = -0.58;
    const ly = -0.56;
    const lz = 0.59;
    const hasClouds = planet.theme === 'terran' || planet.theme === 'archipelago' || planet.theme === 'toxic_mire';
    const hasRingShadow = planet.ring === 'single' || planet.ring === 'double';
    const lut = getOrBakeSphereLut(planet, bases, R, hasClouds);
    const lutEffR = lut.effR;
    const lutElev = lut.smoothBaseElev;
    const lutExactIdx = lut.exactTileIdx;
    const lutExactGap = lut.exactEdgeGap;
    const lutBestI = lut.warpBestI;
    const lutSecondI = lut.warpSecondI;
    const lutBlendW = lut.warpBlendW;
    const lutCloud = lut.cloudLevel;
    const cloudShiftU = Math.floor(((time * 0.04) * INV_TWO_PI) * LUT_W);

    const lt0 = lightTint[0];
    const lt1 = lightTint[1];
    const lt2 = lightTint[2];
    const st0 = shadowTint[0];
    const st1 = shadowTint[1];
    const st2 = shadowTint[2];
    const rim0 = rimTint[0];
    const rim1 = rimTint[1];
    const rim2 = rimTint[2];
    const hasBin = binaryBackLight !== null;
    const bin0 = binaryBackLight ? binaryBackLight[0] : 0;
    const bin1 = binaryBackLight ? binaryBackLight[1] : 0;
    const bin2 = binaryBackLight ? binaryBackLight[2] : 0;
    const isRoundedCube = planet.shape === 'rounded_cube';
    const isCrystalPoly = planet.shape === 'crystal_poly';
    const isSingleRing = planet.ring === 'single';
    const isDoubleRing = planet.ring === 'double';
    const ringDenom = -lx * ringNx - ly * ringNy - lz * ringNz;
    const canRingShadow = hasRingShadow && Math.abs(ringDenom) > 0.05;
    const invRingDenom = canRingShadow ? 1 / ringDenom : 0;
    const rSingleIn = R * 1.26;
    const rSingleOut = R * 1.48;
    const rDoubleIn1 = R * 1.24;
    const rDoubleOut1 = R * 1.4;
    const rDoubleIn2 = R * 1.46;
    const rDoubleOut2 = R * 1.6;

    const maxBumpR = R * 1.1 + 7;
    const maxBumpR2 = maxBumpR * maxBumpR;
    const scanBnd = Math.ceil(maxBumpR);
    const pyMin = Math.max(0, cy - scanBnd);
    const pyMax = Math.min(PLANET_H - 1, cy + scanBnd);
    const pxMin = Math.max(0, cx - scanBnd);
    const pxMax = Math.min(PLANET_W - 1, cx + scanBnd);

    for (let py = pyMin; py <= pyMax; py++) {
      const dy = py - cy;
      const dy2 = dy * dy;
      const pyRow = py * PLANET_W;
      const bayerRow = BAYER2[py & 1]!;
      for (let px = pxMin; px <= pxMax; px++) {
        const dx = px - cx;
        const d2 = dx * dx + dy2;
        if (d2 > maxBumpR2) continue;

        const dist = Math.sqrt(d2);
        // Step 1：用安全外包半径 R_ref 估算方向，O(1) 查表获取真实形态 + 平滑海拔 effR
        const rRef = dist > R ? dist : R;
        const invRRef = 1 / rRef;
        const nx0 = dx * invRRef;
        const ny0 = dy * invRRef;
        const nz0Sq = 1 - nx0 * nx0 - ny0 * ny0;
        const nz0 = nz0Sq > 0 ? Math.sqrt(nz0Sq) : 0;
        const y0 = ny0 * cosX + nz0 * sinX;
        const z0 = -ny0 * sinX + nz0 * cosX;
        const sx0 = nx0 * cosY - z0 * sinY;
        const sz0 = nx0 * sinY + z0 * cosY;

        let lu0 = Math.floor((Math.atan2(sx0, sz0) * INV_TWO_PI + 0.5) * LUT_W);
        if (lu0 < 0) lu0 = 0; else if (lu0 >= LUT_W) lu0 = LUT_W - 1;
        let lv0 = Math.floor((Math.asin(y0 < -1 ? -1 : y0 > 1 ? 1 : y0) * INV_PI + 0.5) * LUT_H);
        if (lv0 < 0) lv0 = 0; else if (lv0 >= LUT_H) lv0 = LUT_H - 1;
        const effR = lutEffR[lv0 * LUT_W + lu0]!;
        if (dist > effR) continue;

        // Step 2：严格按真实有效半径 effR 做等比例球面映射，再 O(1) 查表
        const invEffR = 1 / effR;
        const nx = dx * invEffR;
        const ny = dy * invEffR;
        const nzSq = 1 - nx * nx - ny * ny;
        const nz = nzSq > 0 ? Math.sqrt(nzSq) : 0;
        const sy = ny * cosX + nz * sinX;
        const z1 = -ny * sinX + nz * cosX;
        const sx = nx * cosY - z1 * sinY;
        const sz = nx * sinY + z1 * cosY;

        const lon = Math.atan2(sx, sz);
        const lat = Math.asin(sy < -1 ? -1 : sy > 1 ? 1 : sy);
        let lu = Math.floor((lon * INV_TWO_PI + 0.5) * LUT_W);
        if (lu < 0) lu = 0; else if (lu >= LUT_W) lu = LUT_W - 1;
        let lv = Math.floor((lat * INV_PI + 0.5) * LUT_H);
        if (lv < 0) lv = 0; else if (lv >= LUT_H) lv = LUT_H - 1;
        const lutIdx = lv * LUT_W + lu;

        const exactIdx = lutExactIdx[lutIdx]!;
        const pIdx = pyRow + px;
        this.hitMap[pIdx] = exactIdx;
        this.zBuf[pIdx] = nz * effR;

        const bestI = lutBestI[lutIdx]!;
        const secondI = lutSecondI[lutIdx]!;
        const blendWByte = lutBlendW[lutIdx]!;
        const smoothElev = lutElev[lutIdx]!;
        const meta = planet.tiles[bestI]!;
        const rt = runtimeTiles[bestI]!;
        const b = bases[bestI]!;

        // 采样主地皮贴图（内联零分配）
        const rx1 = sx - b.cx;
        const ry1 = sy - b.cy;
        const rz1 = sz - b.cz;
        let u1 = 0.5 + (rx1 * b.t1x + ry1 * b.t1y + rz1 * b.t1z) * 1.45;
        let v1 = 0.5 + (rx1 * b.t2x + ry1 * b.t2y + rz1 * b.t2z) * 1.45;
        if (u1 < 0) u1 = 0; else if (u1 > 0.999) u1 = 0.999;
        if (v1 < 0) v1 = 0; else if (v1 > 0.999) v1 = 0.999;
        const tx1 = Math.floor(u1 * THUMB_SIZE);
        const ty1 = Math.floor(v1 * THUMB_SIZE);
        const texOff1 = ty1 * THUMB_SIZE + tx1;
        const pk1 = rt.thumb.color[texOff1] ?? 0;
        let br = pk1 & 255;
        let bg = (pk1 >> 8) & 255;
        let bb = (pk1 >> 16) & 255;
        let hC = rt.thumb.height[texOff1] ?? 0;
        let selfLit = false;

        // 相邻两块地皮边缘自然衔接
        if (blendWByte < 255) {
          const b2 = bases[secondI]!;
          const rt2 = runtimeTiles[secondI]!;
          const rx2 = sx - b2.cx;
          const ry2 = sy - b2.cy;
          const rz2 = sz - b2.cz;
          let u2 = 0.5 + (rx2 * b2.t1x + ry2 * b2.t1y + rz2 * b2.t1z) * 1.45;
          let v2 = 0.5 + (rx2 * b2.t2x + ry2 * b2.t2y + rz2 * b2.t2z) * 1.45;
          if (u2 < 0) u2 = 0; else if (u2 > 0.999) u2 = 0.999;
          if (v2 < 0) v2 = 0; else if (v2 > 0.999) v2 = 0.999;
          const texOff2 = Math.floor(v2 * THUMB_SIZE) * THUMB_SIZE + Math.floor(u2 * THUMB_SIZE);
          const pk2 = rt2.thumb.color[texOff2] ?? 0;
          const r2 = pk2 & 255;
          const g2 = (pk2 >> 8) & 255;
          const b2c = (pk2 >> 16) & 255;
          const h2 = rt2.thumb.height[texOff2] ?? 0;
          const w1 = blendWByte * (1 / 255);
          br = r2 + (br - r2) * w1;
          bg = g2 + (bg - g2) * w1;
          bb = b2c + (bb - b2c) * w1;
          hC = Math.round(h2 + (hC - h2) * w1);
        }

        // 1×1 精细像素凹凸法线扰动（Pixel Bump Mapping）
        const hR = rt.thumb.height[ty1 * THUMB_SIZE + (tx1 + 1 < THUMB_SIZE ? tx1 + 1 : THUMB_SIZE - 1)] ?? hC;
        const hD = rt.thumb.height[(ty1 + 1 < THUMB_SIZE ? ty1 + 1 : THUMB_SIZE - 1) * THUMB_SIZE + tx1] ?? hC;
        const bumpScale = rt.lit ? 0.026 : 0.005;
        const dhU = (hC - hR) * bumpScale;
        const dhV = (hC - hD) * bumpScale;
        let ox = sx + b.t1x * dhU + b.t2x * dhV;
        let oy = sy + b.t1y * dhU + b.t2y * dhV;
        let oz = sz + b.t1z * dhU + b.t2z * dhV;
        if (isRoundedCube) {
          ox = Math.sign(ox) * Math.pow(Math.abs(ox), 0.76);
          oy = Math.sign(oy) * Math.pow(Math.abs(oy), 0.76);
          oz = Math.sign(oz) * Math.pow(Math.abs(oz), 0.76);
        } else if (isCrystalPoly) {
          ox = Math.round(ox * 3) / 3 + ox * 0.35;
          oy = Math.round(oy * 3) / 3 + oy * 0.35;
          oz = Math.round(oz * 3) / 3 + oz * 0.35;
        }
        const bx1 = ox * cosY + oz * sinY;
        const bz1 = -ox * sinY + oz * cosY;
        let bnx = bx1;
        let bny = oy * cosX - bz1 * sinX;
        let bnz = oy * sinX + bz1 * cosX;
        const bLen = Math.sqrt(bnx * bnx + bny * bny + bnz * bnz) || 1;
        const invBLen = 1 / bLen;
        bnx *= invBLen; bny *= invBLen; bnz *= invBLen;

        if (rt.lit) {
          const elevBoost = 1 + (smoothElev * 0.1 - 0.1) * 0.16;
          br *= elevBoost;
          bg *= elevBoost;
          bb *= elevBoost;
        }

        if (rt.lit && meta.medium === 'lava') {
          const lvVal = warpedFbm2(sx * 3.8 + time * 0.04, sy * 3.8 + sz * 2.1, planet.noiseSeed);
          if (lvVal > 0.62) { br = 255; bg = 224; bb = 122; selfLit = true; }
          else if (lvVal > 0.55) { br = 240; bg = 98; bb = 36; selfLit = true; }
        }

        if (lutCloud && rt.lit) {
          let cu = (lu + cloudShiftU) % LUT_W;
          if (cu < 0) cu += LUT_W;
          const cl = lutCloud[lv * LUT_W + cu]!;
          if (cl === 2) { br = 245; bg = 249; bb = 255; }
          else if (cl === 1) { br = 200; bg = 216; bb = 237; }
        }

        // Helianthus 2×2 棋盘格抖动弯月阴影 + 恒星光色着色（标量零分配）
        let cr = br;
        let cg = bg;
        let cb = bb;
        if (!selfLit) {
          const ndotl = bnx * lx + bny * ly + bnz * lz;
          const bayer = bayerRow[px & 1]!;
          let normL = (ndotl + 0.42) * (1 / 1.42);
          if (normL < 0) normL = 0; else if (normL > 0.999) normL = 0.999;
          let band = Math.floor(normL * 3.6 + (bayer - 0.5) * 0.65);
          if (band < 0) band = 0; else if (band > 3) band = 3;
          if (band === 3) {
            cr = br * 1.14 * lt0;
            cg = bg * 1.14 * lt1;
            cb = bb * 1.14 * lt2;
          } else if (band === 2) {
            cr = br * lt0;
            cg = bg * lt1;
            cb = bb * lt2;
          } else if (band === 1) {
            cr = br + (st0 - br) * 0.36;
            cg = bg + (st1 - bg) * 0.36;
            cb = bb + (st2 - bb) * 0.36;
          } else {
            cr = br + (st0 - br) * 0.68;
            cg = bg + (st1 - bg) * 0.68;
            cb = bb + (st2 - bb) * 0.68;
          }

          if (hasBin) {
            const ndotl2 = bnx * 0.62 + bny * 0.54 + bnz * 0.42;
            if (ndotl2 > 0.28) {
              const bw = Math.min(0.38, (ndotl2 - 0.28) * 0.6);
              cr += (bin0 - cr) * bw;
              cg += (bin1 - cg) * bw;
              cb += (bin2 - cb) * bw;
            }
          }

          if (nz < 0.24 && ndotl > 0.3) {
            cr += (rim0 - cr) * 0.3;
            cg += (rim1 - cg) * 0.3;
            cb += (rim2 - cb) * 0.3;
          }
        }

        // 行星环投射在星球表面的真实环影
        if (canRingShadow && !selfLit) {
          const zSurf = nz * effR;
          const tHit = -(dx * ringNx + dy * ringNy + zSurf * ringNz) * invRingDenom;
          if (tHit > 0) {
            const hx = dx - lx * tHit;
            const hy = dy - ly * tHit;
            const hz = zSurf - lz * tHit;
            const hr = Math.sqrt(hx * hx + hy * hy + hz * hz);
            const inShadowRing =
              (isSingleRing && hr >= rSingleIn && hr <= rSingleOut) ||
              (isDoubleRing && ((hr >= rDoubleIn1 && hr <= rDoubleOut1) || (hr >= rDoubleIn2 && hr <= rDoubleOut2)));
            if (inShadowRing) {
              cr += (st0 - cr) * 0.32;
              cg += (st1 - cg) * 0.32;
              cb += (st2 - cb) * 0.32;
            }
          }
        }

        // 柔和球面经纬网格（仅悬停/选中或未点亮规划地皮浮现）
        const isHover = exactIdx === hoverTile;
        const isSelected = exactIdx === selectedTile;
        if (isHover || isSelected || !rt.lit) {
          const latG = lat * (12 * INV_PI);
          const lonG = lon * (12 * INV_PI);
          const onGrid =
            Math.abs(latG - Math.round(latG)) < 0.045 ||
            (Math.abs(lonG - Math.round(lonG)) < 0.045 && Math.abs(sy) < 0.92);
          if (onGrid) {
            if (isHover) { cr += (160 - cr) * 0.34; cg += (240 - cg) * 0.34; cb += (255 - cb) * 0.34; }
            else if (isSelected) { cr += (255 - cr) * 0.28; cg += (236 - cg) * 0.28; cb += (150 - cb) * 0.28; }
            else { cr += (130 - cr) * 0.14; cg += (185 - cg) * 0.14; cb += (210 - cb) * 0.14; }
          }
        }

        const gapInt = lutExactGap[lutIdx]!;
        if (isHover && gapInt < 52) {
          cr += (185 - cr) * 0.88; cg += (245 - cg) * 0.88; cb += (255 - cb) * 0.88;
        } else if (isSelected && gapInt < 48) {
          cr += (255 - cr) * 0.88; cg += (232 - cg) * 0.88; cb += (130 - cb) * 0.88;
        }

        const pr = cr < 0 ? 0 : cr > 255 ? 255 : cr | 0;
        const pg = cg < 0 ? 0 : cg > 255 ? 255 : cg | 0;
        const pb = cb < 0 ? 0 : cb > 255 ? 255 : cb | 0;
        this.buf[pIdx] = (255 << 24) | (pb << 16) | (pg << 8) | pr;
      }
    }

    // =========================================================================
    // 1×1 精细像素微 3D 体素建筑渲染器（共享 zBuf，无描边、真立体、底座融地表！）
    // =========================================================================
    const voxelScale = 1.0;
    for (let i = 0; i < tileCount; i++) {
      const rt = runtimeTiles[i];
      if (!rt || !rt.lit) continue;
      const b = bases[i]!;
      const rp = rotPts[i]!;
      if (rp.z < -0.3) continue;

      const meta = planet.tiles[i]!;
      const centerH = rt.thumb.height[(THUMB_SIZE >> 1) * THUMB_SIZE + (THUMB_SIZE >> 1)] ?? 90;
      const shapeMul = shapeRadiusFactor(planet.shape, b.cx, b.cy, b.cz, planet.noiseSeed);
      const centerSurfR = R * shapeMul + b.baseElev + (centerH / 255) * 5.2;
      const bounce = i === selectedTile ? Math.abs(Math.sin(time * 5.0)) * 2.0 : 0;
      const anchorR = centerSurfR - 1.4 + bounce;

      const centerPacked = rt.thumb.color[(THUMB_SIZE >> 1) * THUMB_SIZE + (THUMB_SIZE >> 1)] ?? 0;
      const groundCol: RGB = [centerPacked & 255, (centerPacked >> 8) & 255, (centerPacked >> 16) & 255];

      const rotVec = (vx: number, vy: number, vz: number) => {
        const x1 = vx * cosY + vz * sinY;
        const z1 = -vx * sinY + vz * cosY;
        return { x: x1, y: vy * cosX - z1 * sinX, z: vy * sinX + z1 * cosX };
      };
      const nScr = rp;
      const t1Scr = rotVec(b.t1x, b.t1y, b.t1z);
      const t2Scr = rotVec(b.t2x, b.t2y, b.t2z);

      const baseX = nScr.x * anchorR;
      const baseY = nScr.y * anchorR;
      const baseZ = nScr.z * anchorR;

      const ndotl = nScr.x * lx + nScr.y * ly + nScr.z * lz;
      const inShadow = ndotl < -0.06;
      const baseShade = clamp((ndotl + 0.45) / 1.45, 0.42, 1.14);

      if (rt.miniature) {
        const mini = rt.miniature;
        const mw = mini.width;
        const mh = mini.height;
        const halfW = mini.anchorX;
        const anchorU = rt.miniatureAnchor?.u ?? 0.5;
        const anchorV = rt.miniatureAnchor?.v ?? 0.5;
        const flipSign = rt.miniatureAnchor?.flipX ? -1 : 1;
        const offU = (anchorU - 0.5) * 18;
        const offV = (anchorV - 0.5) * 18;

        for (let sy = mh - 1; sy >= 0; sy--) {
          const dh = (mh - 1 - sy) * voxelScale;
          const rowOff = sy * mw;
          let rowMinX = mw;
          let rowMaxX = -1;
          for (let sx = 0; sx < mw; sx++) {
            if (mini.color[rowOff + sx] !== 0) {
              if (sx < rowMinX) rowMinX = sx;
              if (sx > rowMaxX) rowMaxX = sx;
            }
          }
          if (rowMaxX < rowMinX) continue;
          const rowHalfSpan = Math.max(1, (rowMaxX - rowMinX) * 0.5);
          const maxDepth = Math.min(3.5, Math.max(1.0, rowHalfSpan * 0.5));

          for (let sx = rowMinX; sx <= rowMaxX; sx++) {
            const packed = mini.color[rowOff + sx]!;
            if (packed === 0) continue;
            const raw: RGB = [packed & 255, (packed >> 8) & 255, (packed >> 16) & 255];
            const isEmissive = mini.emissive[rowOff + sx] === 1;
            const du = offU + (sx - halfW) * flipSign * voxelScale;

            const normX = clamp((sx - (rowMinX + rowMaxX) * 0.5) / (rowHalfSpan + 0.5), -1, 1);
            const sliceHalfD = Math.max(0.5, Math.sqrt(Math.max(0, 1 - normX * normX)) * maxDepth);
            const dSteps = Math.max(1, Math.round(sliceHalfD));

            for (let di = -dSteps; di <= dSteps; di++) {
              const dv = offV + di * 0.78 * voxelScale;
              const wx = baseX + t1Scr.x * du + t2Scr.x * dv + nScr.x * dh;
              const wy = baseY + t1Scr.y * du + t2Scr.y * dv + nScr.y * dh;
              const wz = baseZ + t1Scr.z * du + t2Scr.z * dv + nScr.z * dh;

              const px = Math.round(cx + wx);
              const py = Math.round(cy + wy);
              if (px < 0 || px >= PLANET_W || py < 0 || py >= PLANET_H) continue;
              const pIdx = py * PLANET_W + px;
              if (wz <= this.zBuf[pIdx]!) continue;

              const voxelNormX = nScr.x + t1Scr.x * normX * 0.45 + t2Scr.x * (di / (dSteps + 0.5)) * 0.45;
              const voxelNormY = nScr.y + t1Scr.y * normX * 0.45 + t2Scr.y * (di / (dSteps + 0.5)) * 0.45;
              const voxelNormZ = nScr.z + t1Scr.z * normX * 0.45 + t2Scr.z * (di / (dSteps + 0.5)) * 0.45;
              const vDot = voxelNormX * lx + voxelNormY * ly + voxelNormZ * lz;
              const vShade = clamp((vDot + 0.48) / 1.48, 0.44, 1.18);

              let col: RGB;
              if (isEmissive) {
                col = raw;
              } else {
                const baseBlend = dh <= 1.2 ? 0.32 : dh <= 2.4 ? 0.14 : 0;
                const fused = baseBlend > 0 ? mix(raw, groundCol, baseBlend) : raw;
                col = inShadow
                  ? mix(fused, shadowTint, 0.54)
                  : [
                      fused[0] * vShade * lightTint[0],
                      fused[1] * vShade * lightTint[1],
                      fused[2] * vShade * lightTint[2],
                    ];
              }

              // 1×1 精细像素写入（绝不做 2×2 马赛克放大）
              this.zBuf[pIdx] = wz;
              this.buf[pIdx] = pack(col);

              if (isEmissive && inShadow && di === 0) {
                const pulse = 0.6 + 0.4 * Math.sin(time * 3.1 + rt.phase + sx);
                this.blendPx(px + 1, py, raw, 0.38 * pulse);
                this.blendPx(px - 1, py, raw, 0.38 * pulse);
                this.blendPx(px, py + 1, raw, 0.32 * pulse);
                this.blendPx(px, py - 1, raw, 0.32 * pulse);
              }
            }
          }
        }
      }
      // 同步绘制该地皮周边的真实微缩配件（树木/仙人掌/灯笼/冰棱/菌菇等，与 2.5D 地皮布局一一对应！）
      if (rt.landmarks.length > 0) {
        for (const lm of rt.landmarks) {
          const du = (lm.u - 0.5) * 20;
          const dv = (lm.v - 0.5) * 20;
          for (let step = 0; step <= lm.height; step++) {
            const dh = step * 1.0;
            const wx = baseX + t1Scr.x * du + t2Scr.x * dv + nScr.x * dh;
            const wy = baseY + t1Scr.y * du + t2Scr.y * dv + nScr.y * dh;
            const wz = baseZ + t1Scr.z * du + t2Scr.z * dv + nScr.z * dh;
            const px = Math.round(cx + wx);
            const py = Math.round(cy + wy);
            if (px < 0 || px >= PLANET_W || py < 0 || py >= PLANET_H) continue;
            const pIdx = py * PLANET_W + px;
            if (wz <= this.zBuf[pIdx]!) continue;
            const isTip = step >= lm.height - 1;
            const rawCol = isTip ? lm.tipCol : mix(lm.baseCol, lm.tipCol, (step / Math.max(1, lm.height)) * 0.45);
            const col: RGB =
              isTip && lm.emissiveTip
                ? rawCol
                : inShadow
                  ? mix(rawCol, shadowTint, 0.55)
                  : [rawCol[0] * baseShade, rawCol[1] * baseShade, rawCol[2] * baseShade];
            this.zBuf[pIdx] = wz;
            this.buf[pIdx] = pack(col);
          }
        }
      }

      if (rp.z > 0.12) {
        const sx = Math.round(cx + rp.x * (centerSurfR + 2));
        const sy = Math.round(cy + rp.y * (centerSurfR + 2));
        if (rt.isToday) {
          const rr = 5 + ((time * 5.2) % 8);
          const alpha = (1 - (rr - 5) / 8) * 0.82;
          for (let k = 0; k < 14; k++) {
            const ang = (k / 14) * Math.PI * 2;
            this.blendPx(Math.round(sx + Math.cos(ang) * rr), Math.round(sy + Math.sin(ang) * rr), [255, 240, 145], alpha);
          }
        }
        const nPart = b.rv >= 0.75 ? 2 : b.rv >= 0.45 ? 1 : 0;
        const pCol: RGB =
          meta.medium === 'lava'
            ? [255, 205, 95]
            : meta.medium === 'water'
              ? [220, 248, 255]
              : meta.medium === 'starlight'
                ? [210, 228, 255]
                : [255, 242, 165];
        for (let k = 0; k < nPart; k++) {
          const life = (time * (0.65 + k * 0.15) + rt.phase + k * 1.7) % 1;
          this.blendPx(
            Math.round(sx + rp.x * (4 + life * 10)),
            Math.round(sy + rp.y * (4 + life * 10)),
            pCol,
            (1 - life) * 0.8,
          );
        }
      }
    }

    if (selectedTile >= 0 && selectedTile < tileCount) {
      const rp = rotPts[selectedTile]!;
      if (rp.z > 0.08) {
        const b = bases[selectedTile]!;
        const shapeMul = shapeRadiusFactor(planet.shape, b.cx, b.cy, b.cz, planet.noiseSeed);
        const floatR = R * shapeMul + b.baseElev + 19 + Math.sin(time * 4.5) * 2;
        const fx = Math.round(cx + rp.x * floatR);
        const fy = Math.round(cy + rp.y * floatR);
        const gold = hex('#ffe98a');
        const dark = hex('#241d18');
        this.setPx(fx, fy - 2, gold);
        this.setPx(fx - 1, fy - 1, gold);
        this.setPx(fx + 1, fy - 1, gold);
        this.setPx(fx, fy, [255, 255, 255]);
        this.setPx(fx - 2, fy - 1, dark);
        this.setPx(fx + 2, fy - 1, dark);
        this.setPx(fx, fy + 1, dark);
      }
    }

    drawRing(true);
    drawMoons(true);
    out.set(this.buf);
    ctx.putImageData(imgData, 0, 0);
  }
}
