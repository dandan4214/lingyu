import {
  clamp,
  computeRichness,
  fbm3,
  findNearestTile,
  valueNoise2,
  warpedFbm2,
  type PlanetConfig,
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
  /** 底部中心锚点 X（贴合球面落脚点） */
  anchorX: number;
  /** 底部锚点 Y（贴合球面落脚点） */
  anchorY: number;
  /** packed RGBA（0 = 透明） */
  color: Uint32Array;
  /** 1 = 自发光像素（暗面仍保持暖金/星辉微光） */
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
  /** 小王子式沿球面法线立起的微缩立体奇观精灵（18–24px，可探出星球边缘轮廓！） */
  miniature?: PlanetMiniatureSprite | null;
  /** 戴森球风格：沿当地真实球面法线垂直生长的立体微缩地标锚点（无奇观精灵时兜底） */
  landmarks: PlanetLandmarkAnchor[];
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

export class PlanetRenderer {
  private buf = new Uint32Array(PLANET_W * PLANET_H);
  public hitMap = new Int8Array(PLANET_W * PLANET_H).fill(-1);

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
    this.buf.fill(transparentBg ? 0 : pack(bgRgb));
    this.hitMap.fill(-1);

    const cx = PLANET_W >> 1;
    const cy = PLANET_H >> 1;
    const R = 110;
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
        }
      }
    }

    const rotPts = planet.tiles.map((t) => {
      const { x, y, z } = t.center;
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      return { x: x1, y: y * cosX - z1 * sinX, z: y * sinX + z1 * cosX };
    });

    // 戴森球计划风格：随 30 天点亮进度逐步编织的「微缩戴森云光环（Dyson Swarm）」！
    const litTotal = runtimeTiles.reduce((acc, t) => acc + (t.lit ? 1 : 0), 0);
    const swarmFrac = litTotal / 30;
    const dysonCore: RGB =
      planet.theme === 'volcanic'
        ? hex('#ffb85c')
        : planet.theme === 'astral_sea'
          ? hex('#b8ccff')
          : hex('#8ce8ff');
    const dysonGold: RGB = hex('#ffe68a');

    const drawRing = (frontPass: boolean) => {
      if (litTotal <= 0 && planet.ring === 'none') return;
      const shells = [
        { rad: R * 1.32, tiltX: 0.32, tiltZ: -0.26, speed: 0.24, count: Math.max(4, litTotal), col: dysonCore },
        { rad: R * 1.45, tiltX: -0.28, tiltZ: 0.34, speed: -0.17, count: Math.max(0, Math.floor(litTotal * 0.65)), col: dysonGold },
      ];

      for (const sh of shells) {
        const cosTx = Math.cos(sh.tiltX), sinTx = Math.sin(sh.tiltX);
        const cosTz = Math.cos(sh.tiltZ), sinTz = Math.sin(sh.tiltZ);
        const projectOrbit = (ang: number, rOff = 0) => {
          const r = sh.rad + rOff;
          const ox = Math.cos(ang) * r;
          const oz0 = Math.sin(ang) * r;
          // 绕 X 轴倾角 -> 绕 Z 轴倾角
          const oy1 = -oz0 * sinTx;
          const oz1 = oz0 * cosTx;
          const px = ox * cosTz - oy1 * sinTz;
          const py = ox * sinTz + oy1 * cosTz;
          return { x: Math.round(cx + px), y: Math.round(cy + py), z: oz1 };
        };

        // 1. 极精致的 1px 戴森轨道能量纤环（随点亮天数 1→30 逐步合拢成完整光环！）
        const arcSteps = 180;
        const maxArc = Math.PI * 2 * clamp(0.18 + swarmFrac * 0.82, 0.18, 1);
        const arcBase = time * sh.speed * 0.6;
        for (let s = 0; s < arcSteps; s++) {
          const frac = s / arcSteps;
          const ang = arcBase + frac * maxArc;
          const pt = projectOrbit(ang);
          if ((pt.z > 0) !== frontPass) continue;
          if (!frontPass && (pt.x - cx) * (pt.x - cx) + (pt.y - cy) * (pt.y - cy) < R * R) continue;
          const alpha = (frontPass ? 0.34 : 0.18) * (swarmFrac >= 1 ? 1.25 : 0.9);
          this.blendPx(pt.x, pt.y, sh.col, alpha);
        }

        // 2. 戴森太阳帆发光节点（每点亮 1 块地皮就多 1 组环绕轨道的像素太阳帆！）
        for (let i = 0; i < sh.count; i++) {
          const ang = time * sh.speed + (i / Math.max(1, sh.count)) * Math.PI * 2;
          const rJitter = ((i % 3) - 1) * 2.2;
          const pt = projectOrbit(ang, rJitter);
          if ((pt.z > 0) !== frontPass) continue;
          if (!frontPass && (pt.x - cx) * (pt.x - cx) + (pt.y - cy) * (pt.y - cy) < R * R) continue;
          const glint = 0.65 + 0.35 * Math.sin(time * 4.5 + i * 1.9);
          const nodeCol = i % 3 === 0 ? dysonGold : sh.col;
          this.blendPx(pt.x, pt.y, [255, 255, 255], glint * (frontPass ? 0.95 : 0.55));
          this.blendPx(pt.x + 1, pt.y, nodeCol, glint * (frontPass ? 0.78 : 0.4));
          this.blendPx(pt.x - 1, pt.y, nodeCol, glint * (frontPass ? 0.45 : 0.25));
        }
      }
    };

    const drawMoons = (frontPass: boolean) => {
      for (const m of planet.moons) {
        const a = time * m.speed + m.phase;
        const dist = m.distance * S;
        const mx = Math.cos(a) * dist;
        const mz = Math.sin(a) * dist;
        const my = Math.sin(a) * dist * m.tilt * 0.45;
        if ((mz > 0) !== frontPass) continue;
        const sx = Math.round(cx + mx), sy = Math.round(cy + my);
        if (m.isStation) {
          // 高清像素轨道空间站（参考 Helianthus Pixel Art Planets）
          const metal = hex('#cfd6e0'), panel = hex('#4b79b8'), light = hex('#ffe47a');
          for (let dx = -7; dx <= 7; dx++) this.setPx(sx + dx, sy, metal);
          for (let dy = -3; dy <= 3; dy++) {
            this.setPx(sx - 5, sy + dy, panel);
            this.setPx(sx - 6, sy + dy, panel);
            this.setPx(sx + 5, sy + dy, panel);
            this.setPx(sx + 6, sy + dy, panel);
          }
          this.setPx(sx, sy - 1, metal); this.setPx(sx, sy + 1, metal);
          this.setPx(sx, sy, light);
          continue;
        }
        const mc = hex(m.colorHex);
        const mr = m.radius * 1.45;
        for (let dy = -Math.ceil(mr); dy <= Math.ceil(mr); dy++) {
          for (let dx = -Math.ceil(mr); dx <= Math.ceil(mr); dx++) {
            if (dx * dx + dy * dy > mr * mr) continue;
            const l = clamp(0.6 + (dx - dy) / (mr * 2.2), 0.35, 1.15);
            this.setPx(sx + dx, sy + dy, [mc[0] * l, mc[1] * l, mc[2] * l]);
          }
        }
      }
    };

    drawMoons(false);
    drawRing(false);

    const atmoCol = hex(planet.theme === 'volcanic' ? '#f08a5d' : planet.theme === 'astral_sea' ? '#7c8fe8' : '#7ec8e8');
    // Helianthus 风格冷色阴影偏色（暗面偏深靛蓝/紫褐，不发脏灰）
    const shadowTint = hex(
      planet.theme === 'volcanic' ? '#2c1218' : planet.theme === 'desert_oasis' ? '#4a282b' : '#1b2247',
    );
    const maxBumpR = R + 6.5;
    const maxBumpR2 = maxBumpR * maxBumpR;
    const haloR2 = (R + 13) * (R + 13);
    // Helianthus 经典 10-11 点钟左上主光源
    const lx = -0.58;
    const ly = -0.56;
    const lz = 0.59;
    const hasClouds = planet.theme === 'terran' || planet.theme === 'archipelago' || planet.theme === 'toxic_mire';

    // 预计算全部已点亮地皮的旋转 3D 法线，供「背面边缘探出奇观」与「正面立体奇观」双阶段渲染复用
    const rotatedLitTiles: Array<{
      meta: PlanetConfig['tiles'][number];
      rt: PlanetTileRuntime;
      rx: number;
      ry: number;
      rz: number;
    }> = [];
    for (let i = 0; i < planet.tiles.length; i++) {
      const rt = runtimeTiles[i];
      if (!rt || !rt.lit) continue;
      const meta = planet.tiles[i]!;
      const p = meta.center;
      const x1 = p.x * cosY + p.z * sinY;
      const z1 = -p.x * sinY + p.z * cosY;
      const y2 = p.y * cosX - z1 * sinX;
      const z2 = p.y * sinX + z1 * cosX;
      rotatedLitTiles.push({ meta, rt, rx: x1, ry: y2, rz: z2 });
    }

    /**
     * 小王子式 3D 球面法线立起微缩奇观绘制器（逆向像素映射，零旋转空洞、边缘锐利、可探出星球轮廓！）
     */
    const drawRadialMiniature = (
      mini: PlanetMiniatureSprite,
      rx: number,
      ry: number,
      rz: number,
      drawShadow: boolean,
    ) => {
      // 底座略嵌入球面 2px，确保建筑稳固扎根在球面地表，绝不浮空
      const baseR = R - 2.0;
      const ax = cx + rx * baseR;
      const ay = cy + ry * baseR;

      // 计算沿球面法线向外竖立的“上方向”单位向量 (ux, uy)：
      // 边缘处完全垂直球面探出星空轮廓；正中央平滑过渡为朝屏幕上方直立，呈现真正 3D 立体感
      const radialLen = Math.hypot(rx, ry);
      const radialWeight = clamp(radialLen * 1.15, 0, 1);
      let ux = rx * radialWeight;
      let uy = ry * radialWeight + -1 * (1 - radialWeight);
      const uLen = Math.hypot(ux, uy) || 1;
      ux /= uLen;
      uy /= uLen;
      const rgtX = -uy;
      const rgtY = ux;

      // 保持小巧精致比例
      const scale = rz < 0 ? 0.9 : 0.9 + 0.1 * clamp(rz, 0, 1);
      const invScale = 1 / scale;

      // 极轻柔的球面底部接触影（仅正面半球绘制）
      if (drawShadow) {
        const srx = Math.max(3, Math.round(mini.width * 0.3 * scale));
        const sry = Math.max(2, Math.round(srx * 0.5));
        for (let dy = -sry; dy <= sry; dy++) {
          for (let dx = -srx; dx <= srx; dx++) {
            if ((dx * dx) / (srx * srx) + (dy * dy) / (sry * sry) > 1) continue;
            const px = Math.round(ax + rgtX * dx - ux * dy * 0.45);
            const py = Math.round(ay + rgtY * dx - uy * dy * 0.45);
            this.blendPx(px, py, shadowTint, 0.36);
          }
        }
      }

      // 受星球主光源 (lx, ly, lz) 驱动的真实昼夜立体受光
      const ndotl = rx * lx + ry * ly + rz * lz;
      const inShadow = ndotl < -0.06;
      const shade = clamp((ndotl + 0.48) / 1.48, 0.42, 1.14);

      const hw = mini.width * 0.5 * scale + 2;
      const hh = mini.height * scale + 2;
      const corners = [
        [ax - rgtX * hw - ux * 2, ay - rgtY * hw - uy * 2],
        [ax + rgtX * hw - ux * 2, ay + rgtY * hw - uy * 2],
        [ax - rgtX * hw + ux * hh, ay - rgtY * hw + uy * hh],
        [ax + rgtX * hw + ux * hh, ay + rgtY * hw + uy * hh],
      ];
      let minPx = PLANET_W, maxPx = 0, minPy = PLANET_H, maxPy = 0;
      for (const [qx, qy] of corners) {
        if (qx! < minPx) minPx = Math.floor(qx!);
        if (qx! > maxPx) maxPx = Math.ceil(qx!);
        if (qy! < minPy) minPy = Math.floor(qy!);
        if (qy! > maxPy) maxPy = Math.ceil(qy!);
      }
      minPx = Math.max(0, minPx);
      maxPx = Math.min(PLANET_W - 1, maxPx);
      minPy = Math.max(0, minPy);
      maxPy = Math.min(PLANET_H - 1, maxPy);

      for (let py = minPy; py <= maxPy; py++) {
        for (let px = minPx; px <= maxPx; px++) {
          const vx = px - ax;
          const vy = py - ay;
          const localRight = (vx * rgtX + vy * rgtY) * invScale;
          const localUp = (vx * ux + vy * uy) * invScale;
          const sx = Math.round(mini.anchorX + localRight);
          const sy = Math.round(mini.anchorY - localUp);
          if (sx < 0 || sx >= mini.width || sy < 0 || sy >= mini.height) continue;
          const idx = sy * mini.width + sx;
          const packed = mini.color[idx]!;
          if (packed === 0) continue;
          const raw: RGB = [packed & 255, (packed >> 8) & 255, (packed >> 16) & 255];
          const isEmissive = mini.emissive[idx] === 1;
          const col: RGB = isEmissive
            ? raw
            : inShadow
              ? mix(raw, shadowTint, 0.5)
              : [raw[0] * shade, raw[1] * shade, raw[2] * shade];
          this.setPx(px, py, col);
        }
      }
    };

    // Pass 1（球体绘制前）：绘制刚转到地平线背侧的边缘奇观，让它们从星球边缘轮廓立体探入星空！
    const backRimTiles = rotatedLitTiles
      .filter((t) => t.rt.miniature && t.rz >= -0.28 && t.rz < 0.05)
      .sort((a, b) => a.rz - b.rz);
    for (const t of backRimTiles) {
      drawRadialMiniature(t.rt.miniature!, t.rx, t.ry, t.rz, false);
    }

    for (let py = cy - R - 14; py <= cy + R + 14; py++) {
      if (py < 0 || py >= PLANET_H) continue;
      for (let px = cx - R - 14; px <= cx + R + 14; px++) {
        if (px < 0 || px >= PLANET_W) continue;
        const dx = px - cx;
        let dy = py - cy;
        if (planet.shape === 'oblate') dy *= 1.16;
        const d2 = dx * dx + dy * dy;
        if (d2 > haloR2) continue;

        const dist = Math.sqrt(d2);
        if (d2 > maxBumpR2) {
          const distOut = dist - R;
          const stepA = distOut < 4.0 ? 0.36 : distOut < 8.0 ? 0.2 : 0.1;
          this.buf[py * PLANET_W + px] = pack(mix(bgRgb, atmoCol, stepA * (darkBg ? 1.15 : 0.78)));
          continue;
        }

        // 将边缘略超 R 的像素钳位到球面切线方向，采样该处真实地皮高度以实现“凹凸不平的星球外轮廓”！
        const invR = dist > R ? 1 / dist : 1 / R;
        const nx = dx * invR;
        const ny = dy * invR;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const y1 = ny * cosX + nz * sinX;
        const z1 = -ny * sinX + nz * cosX;
        const sx = nx * cosY - z1 * sinY;
        const sz = nx * sinY + z1 * cosY;
        const sy = y1;

        const { index: bestI, edgeGap } = findNearestTile(planet.tiles, { x: sx, y: sy, z: sz });
        const meta = planet.tiles[bestI]!;
        const rt = runtimeTiles[bestI]!;

        // 将球面点投影到该 Voronoi 块中心的局部切平面 (lu, lv) ∈ [0, 1]²，采样真实 48×48 地皮贴图 + 高度图！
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
        const rx = sx - c.x, ry = sy - c.y, rz = sz - c.z;
        const lu = clamp(0.5 + (rx * t1x + ry * t1y + rz * t1z) * 1.45, 0, 0.999);
        const lv = clamp(0.5 + (rx * t2x + ry * t2y + rz * t2z) * 1.45, 0, 0.999);
        const tx = Math.floor(lu * THUMB_SIZE);
        const ty = Math.floor(lv * THUMB_SIZE);

        // 根据该处真实地皮高度计算星球边缘起伏半径：高山/火山/大沙丘向外凸出，深海/平地内收！
        const hC = rt.thumb.height[ty * THUMB_SIZE + tx] ?? 0;
        const effR = R - 1.8 + (rt.lit ? (hC / 255) * 7.2 : 0.8);
        if (dist > effR) {
          const distOut = dist - effR;
          const stepA = distOut < 3.6 ? 0.36 : distOut < 7.2 ? 0.2 : 0.1;
          this.buf[py * PLANET_W + px] = pack(mix(bgRgb, atmoCol, stepA * (darkBg ? 1.15 : 0.78)));
          continue;
        }

        this.hitMap[py * PLANET_W + px] = bestI;
        const packedThumb = rt.thumb.color[ty * THUMB_SIZE + tx] ?? 0;
        let baseCol: RGB = [packedThumb & 255, (packedThumb >> 8) & 255, (packedThumb >> 16) & 255];
        let selfLit = false;

        // 强化球面像素凹凸法线扰动（Pixel Bump Mapping）+ 海拔微明暗，让星球表面肉眼可见凹凸不平！
        const hR = rt.thumb.height[ty * THUMB_SIZE + Math.min(THUMB_SIZE - 1, tx + 1)] ?? hC;
        const hD = rt.thumb.height[Math.min(THUMB_SIZE - 1, ty + 1) * THUMB_SIZE + tx] ?? hC;
        const bumpScale = rt.lit ? 0.024 : 0.005;
        const dhU = (hC - hR) * bumpScale;
        const dhV = (hC - hD) * bumpScale;
        const ox = sx + t1x * dhU + t2x * dhV;
        const oy = sy + t1y * dhU + t2y * dhV;
        const oz = sz + t1z * dhU + t2z * dhV;
        const bx1 = ox * cosY + oz * sinY;
        const bz1 = -ox * sinY + oz * cosY;
        let bnx = bx1;
        let bny = oy * cosX - bz1 * sinX;
        let bnz = oy * sinX + bz1 * cosX;
        const bLen = Math.hypot(bnx, bny, bnz) || 1;
        bnx /= bLen; bny /= bLen; bnz /= bLen;

        if (rt.lit) {
          const elevBoost = (hC / 255 - 0.32) * 0.22;
          baseCol = [baseCol[0] * (1 + elevBoost), baseCol[1] * (1 + elevBoost), baseCol[2] * (1 + elevBoost)];
        }

        if (rt.lit && meta.medium === 'lava') {
          const lvVal = warpedFbm2(sx * 3.8 + time * 0.04, sy * 3.8 + sz * 2.1, planet.noiseSeed);
          if (lvVal > 0.62) { baseCol = hex('#ffe07a'); selfLit = true; }
          else if (lvVal > 0.55) { baseCol = hex('#f06224'); selfLit = true; }
        }

        if (hasClouds && rt.lit) {
          const cl = fbm3(sx * 2.2 + time * 0.04, sy * 2.8, sz * 2.2, planet.noiseSeed + 99);
          if (cl > 0.64) {
            baseCol = cl > 0.69 ? hex('#f5f9ff') : hex('#c8d8ed');
          }
        }

        // Helianthus 2×2 棋盘格抖动弯月阴影 + 真实凹凸法线受光 + 冷色暗面偏移 + 1px 亮面高光
        let col: RGB;
        if (selfLit) {
          col = baseCol;
        } else {
          const ndotl = bnx * lx + bny * ly + bnz * lz;
          const bayer = BAYER2[py & 1]![px & 1]!;
          const litLevel = clamp((ndotl + 0.42) / 1.42, 0, 0.999) * 3.6 + (bayer - 0.5) * 0.65;
          const band = clamp(Math.floor(litLevel), 0, 3);
          if (band === 3) col = [baseCol[0] * 1.14, baseCol[1] * 1.14, baseCol[2] * 1.14];
          else if (band === 2) col = baseCol;
          else if (band === 1) col = mix(baseCol, shadowTint, 0.36);
          else col = mix(baseCol, shadowTint, 0.68);

          if (nz < 0.34 && ndotl > 0.25) {
            col = mix(col, [245, 252, 255], 0.45);
          }
        }

        // 戴森球计划风格：极柔和的球面经纬建筑网格（在悬停/选中或未点亮规划地皮上浮现，增强球体空间感）
        const lat = Math.asin(clamp(sy, -1, 1));
        const lon = Math.atan2(sx, sz);
        const latStep = Math.abs(((lat * 12) / Math.PI) - Math.round((lat * 12) / Math.PI));
        const lonStep = Math.abs(((lon * 12) / Math.PI) - Math.round((lon * 12) / Math.PI));
        const onGrid = latStep < 0.045 || (lonStep < 0.045 && Math.abs(sy) < 0.92);
        if (onGrid) {
          if (bestI === hoverTile) col = mix(col, [160, 240, 255], 0.34);
          else if (bestI === selectedTile) col = mix(col, [255, 236, 150], 0.28);
          else if (!rt.lit) col = mix(col, [130, 185, 210], 0.14);
        }

        if (bestI === hoverTile && edgeGap < 0.055) col = mix(col, [185, 245, 255], 0.88);
        else if (bestI === selectedTile && edgeGap < 0.048) col = mix(col, [255, 232, 130], 0.85);
        else if (edgeGap < 0.02) col = mix(col, rt.lit ? [255, 255, 255] : [30, 35, 45], rt.lit ? 0.1 : 0.16);

        this.buf[py * PLANET_W + px] = pack(col);
      }
    }

    const scaleY = planet.shape === 'oblate' ? 1 / 1.16 : 1;
    // 戴森球风格：沿真实球面法线垂直向外挤出的立体微缩地标（含地平线剪影 & 暗面城市灯火！）
    const visibleAll = planet.tiles
      .map((meta, idx) => ({ meta, rt: runtimeTiles[idx]!, rp: rotPts[idx]! }))
      .filter((x) => x.rt.lit && x.rp.z >= -0.18)
      .sort((a, b) => a.rp.z - b.rp.z);

    for (const { meta, rt } of visibleAll) {
      if (rt.miniature) continue;
      if (rt.landmarks.length === 0) continue;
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

      for (const lm of rt.landmarks) {
        // 将地皮内 (u, v) 精准映射到球面 3D 单位向量 P（同时即为当地垂直向上的法线！）
        const du = (lm.u - 0.5) * 0.56;
        const dv = (lm.v - 0.5) * 0.56;
        let px3 = c.x + t1x * du + t2x * dv;
        let py3 = c.y + t1y * du + t2y * dv;
        let pz3 = c.z + t1z * du + t2z * dv;
        const pLen = Math.hypot(px3, py3, pz3) || 1;
        px3 /= pLen; py3 /= pLen; pz3 /= pLen;

        // 用与球体完全一致的旋转矩阵投影到屏幕空间
        const rx1 = px3 * cosY + pz3 * sinY;
        const rz1 = -px3 * sinY + pz3 * cosY;
        const nx = rx1;
        const ny = py3 * cosX - rz1 * sinX;
        const nz = py3 * sinX + rz1 * cosX;
        if (nz < -0.12) continue;

        const ndotl = nx * lx + ny * ly + nz * lz;
        const inShadow = ndotl < -0.05;
        const shade = clamp((ndotl + 0.45) / 1.45, 0.35, 1.15);

        // 逐层沿真实法线 (nx, ny) 向外挤出体素建筑/地标，方位与自转 100% 物理一致！
        for (let step = 0; step <= lm.height; step++) {
          const frac = step / Math.max(1, lm.height);
          const rad = R + 0.5 + step * 0.95;
          const sxp = Math.round(cx + nx * rad);
          const syp = Math.round(cy + ny * rad * scaleY);
          const isTip = step >= lm.height - 1;
          const rawCol = isTip ? lm.tipCol : mix(lm.baseCol, lm.tipCol, frac * 0.45);
          const col: RGB =
            isTip && lm.emissiveTip
              ? rawCol
              : inShadow
                ? mix(rawCol, shadowTint, 0.55)
                : [rawCol[0] * shade, rawCol[1] * shade, rawCol[2] * shade];
          const wPx = frac > 0.65 ? 0 : lm.radius - 1;
          for (let oy = -wPx; oy <= wPx; oy++) {
            for (let ox = -wPx; ox <= wPx; ox++) {
              if (Math.abs(ox) + Math.abs(oy) > wPx + 1) continue;
              this.setPx(sxp + ox, syp + oy, col);
            }
          }
          // 戴森球经典暗面灯火：背光面建筑/灯塔/熔岩顶端散发出精致暖光点！
          if (isTip && lm.emissiveTip && inShadow) {
            const pulse = 0.65 + 0.35 * Math.sin(time * 3.2 + rt.phase + lm.u * 9);
            this.blendPx(sxp + 1, syp, lm.tipCol, 0.42 * pulse);
            this.blendPx(sxp - 1, syp, lm.tipCol, 0.42 * pulse);
            this.blendPx(sxp, syp + 1, lm.tipCol, 0.35 * pulse);
            this.blendPx(sxp, syp - 1, lm.tipCol, 0.35 * pulse);
          }
        }
      }
    }

    const visible = visibleAll.filter((x) => x.rp.z >= 0.08);

    for (const { meta, rt, rp } of visible) {
      const sx = Math.round(cx + rp.x * R);
      const sy = Math.round(cy + rp.y * R * scaleY);
      const rv = computeRichness(rt.tokens);

      if (rv >= 0.55) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.0 + rt.phase);
        const glowCol: RGB =
          meta.medium === 'lava'
            ? [255, 145, 70]
            : meta.medium === 'water'
              ? [140, 230, 255]
              : meta.medium === 'starlight'
                ? [185, 205, 255]
                : rt.heroSpecies === 'sakura'
                  ? [255, 195, 215]
                  : [255, 238, 155];
        const gr = Math.round(5 + rv * 4 + pulse * 2);
        for (let dy = -gr; dy <= gr; dy++) {
          for (let dx = -gr; dx <= gr; dx++) {
            const dist = Math.hypot(dx, dy);
            if (dist > gr) continue;
            this.blendPx(sx + dx, sy - 2 + dy, glowCol, (1 - dist / gr) * (0.28 + pulse * 0.22));
          }
        }
        if (rv >= 0.8) {
          const rr = 4 + ((time * 4 + rt.phase) % 6);
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2;
            this.blendPx(Math.round(sx + Math.cos(ang) * rr), Math.round(sy - 2 + Math.sin(ang) * rr * 0.7), glowCol, (1 - (rr - 4) / 6) * 0.75);
          }
        }
      }

      // 已彻底移除违和的 2D 垂直小图标，球面完全由 32×32 真实地皮贴图 + 球面凹凸法线光影构成

      const nPart = rv >= 0.75 ? 3 : rv >= 0.45 ? 1 : 0;
      const pCol: RGB =
        meta.medium === 'lava'
          ? [255, 205, 95]
          : meta.medium === 'water'
            ? [220, 248, 255]
            : rt.heroSpecies === 'sakura'
              ? [255, 205, 222]
              : meta.medium === 'starlight'
                ? [210, 228, 255]
                : [255, 242, 165];
      for (let k = 0; k < nPart; k++) {
        const life = (time * (0.65 + k * 0.15) + rt.phase + k * 1.7) % 1;
        // 粒子严格沿球面法线 (rp.x, rp.y) 向外飘散，方位与球体自转完全一致
        const px = Math.round(sx + rp.x * (3 + life * 10));
        const py = Math.round(sy + rp.y * (3 + life * 10) * scaleY);
        this.blendPx(px, py, pCol, (1 - life) * 0.85);
      }
    }

    // Pass 2（球体绘制后）：按深度从远到近绘制正面半球的小王子式立体微缩奇观（近边缘依然自然探出星球轮廓！）
    const frontTiles = rotatedLitTiles
      .filter((t) => t.rt.miniature && t.rz >= 0.05)
      .sort((a, b) => a.rz - b.rz);
    for (const t of frontTiles) {
      drawRadialMiniature(t.rt.miniature!, t.rx, t.ry, t.rz, true);
    }

    // 戴森球风格：已点亮地皮之间往返飞行的「星际轨道物流小飞船」弧线
    const litFront = visibleAll.filter((x) => x.rp.z > 0.15);
    if (litFront.length >= 2) {
      const shuttleCount = Math.min(3, Math.floor(litFront.length / 2));
      for (let k = 0; k < shuttleCount; k++) {
        const a = litFront[(k * 2) % litFront.length]!.rp;
        const b = litFront[(k * 2 + 1) % litFront.length]!.rp;
        const prog = (time * (0.22 + k * 0.05) + k * 0.37) % 1;
        // 沿两块地皮间的球面大圆弧线起飞 → 高空滑翔 → 降落
        for (let tail = 0; tail < 6; tail++) {
          const tp = clamp(prog - tail * 0.018, 0, 1);
          let vx = a.x + (b.x - a.x) * tp;
          let vy = a.y + (b.y - a.y) * tp;
          let vz = a.z + (b.z - a.z) * tp;
          const len = Math.hypot(vx, vy, vz) || 1;
          vx /= len; vy /= len; vz /= len;
          if (vz < 0.02) continue;
          const arcLift = Math.sin(tp * Math.PI) * 14;
          const sx = Math.round(cx + vx * (R + 2 + arcLift));
          const sy = Math.round(cy + vy * (R + 2 + arcLift) * scaleY);
          const alpha = (1 - tail / 6) * (tail === 0 ? 1 : 0.65);
          this.blendPx(sx, sy, tail === 0 ? [255, 255, 255] : k % 2 === 0 ? dysonCore : dysonGold, alpha);
        }
      }
    }

    drawRing(true);
    drawMoons(true);
    out.set(this.buf);
    ctx.putImageData(imgData, 0, 0);
  }
}
