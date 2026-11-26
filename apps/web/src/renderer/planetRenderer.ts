import {
  clamp,
  computeRichness,
  fbm3,
  findNearestTile,
  valueNoise2,
  warpedFbm2,
  type PlanetConfig,
} from '@lingyu/engine';
import { blendPixel, hex, mix, pack, PALETTES, type RGB } from './palettes';
import { THUMB_SIZE } from './dioramaRenderer';

export const PLANET_W = 230;
export const PLANET_H = 230;

export interface PlanetTileRuntime {
  index: number;
  lit: boolean;
  tokens: number;
  heroSpecies: string;
  phase: number;
  /** 24×24 实时地皮表面微缩贴图，直接映射到球面 Voronoi 区块上！ */
  thumb: Uint32Array;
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
  ): void {
    const out = new Uint32Array(imgData.data.buffer);
    const bgRgb = hex(darkBg ? '#141414' : '#F4F4F5');
    this.buf.fill(pack(bgRgb));
    this.hitMap.fill(-1);

    const cx = PLANET_W >> 1;
    const cy = PLANET_H >> 1;
    const R = 64;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    if (darkBg) {
      for (let i = 0; i < 70; i++) {
        const sx = Math.floor(valueNoise2(i, 1, 7) * PLANET_W);
        const sy = Math.floor(valueNoise2(i, 2, 13) * PLANET_H);
        const tw = 0.45 + 0.55 * Math.sin(time * 2.2 + i);
        this.buf[sy * PLANET_W + sx] = pack(mix(bgRgb, [235, 240, 255], tw * 0.6));
      }
    }

    const rotPts = planet.tiles.map((t) => {
      const { x, y, z } = t.center;
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      return { x: x1, y: y * cosX - z1 * sinX, z: y * sinX + z1 * cosX };
    });

    const ringCol = hex(planet.theme === 'volcanic' ? '#d9885b' : planet.theme === 'astral_sea' ? '#8899e0' : '#d6cbb8');
    const drawRing = (frontPass: boolean) => {
      if (planet.ring === 'none') return;
      const isBelt = planet.ring === 'asteroid_belt';
      for (let y = -R * 1.6; y <= R * 1.6; y++) {
        for (let x = -R * 1.65; x <= R * 1.65; x++) {
          const rxp = x * 0.94 + y * 0.34;
          const ryp = (-x * 0.34 + y * 0.94) * 3.1;
          const d = Math.hypot(rxp, ryp);
          if (d < R * 1.24 || d > R * 1.62 || (ryp > 0) !== frontPass) continue;
          if (!frontPass && x * x + y * y < R * R) continue;
          if (isBelt && valueNoise2(Math.floor(rxp * 0.5 + time * 4), Math.floor(ryp * 0.5), 19) < 0.76) continue;
          const px = Math.round(cx + x);
          const py = Math.round(cy + y);
          if (px < 0 || px >= PLANET_W || py < 0 || py >= PLANET_H) continue;
          const band = (Math.floor(d) % 4) === 0 ? 0.72 : 1.0;
          const s = (rxp > 0 ? 1.08 : 0.85) * band;
          this.buf[py * PLANET_W + px] = pack(mix(bgRgb, [ringCol[0] * s, ringCol[1] * s, ringCol[2] * s], isBelt ? 0.92 : 0.78));
        }
      }
    };

    const drawMoons = (frontPass: boolean) => {
      for (const m of planet.moons) {
        const a = time * m.speed + m.phase;
        const mx = Math.cos(a) * m.distance;
        const mz = Math.sin(a) * m.distance;
        const my = Math.sin(a) * m.distance * m.tilt * 0.45;
        if ((mz > 0) !== frontPass) continue;
        const sx = Math.round(cx + mx), sy = Math.round(cy + my);
        if (m.isStation) {
          // 像素轨道空间站（参考 Helianthus Pixel Art Planets）
          const metal = hex('#cfd6e0'), panel = hex('#4b79b8'), light = hex('#ffe47a');
          for (let dx = -5; dx <= 5; dx++) this.setPx(sx + dx, sy, metal);
          for (let dy = -2; dy <= 2; dy++) { this.setPx(sx - 4, sy + dy, panel); this.setPx(sx + 4, sy + dy, panel); }
          this.setPx(sx, sy - 1, metal); this.setPx(sx, sy + 1, metal);
          this.setPx(sx, sy, light);
          continue;
        }
        const mc = hex(m.colorHex);
        for (let dy = -Math.ceil(m.radius); dy <= Math.ceil(m.radius); dy++) {
          for (let dx = -Math.ceil(m.radius); dx <= Math.ceil(m.radius); dx++) {
            if (dx * dx + dy * dy > m.radius * m.radius) continue;
            const l = clamp(0.6 + (dx - dy) / (m.radius * 2.2), 0.35, 1.15);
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
    const R2 = R * R;
    const haloR2 = (R + 7) * (R + 7);
    // Helianthus 经典 10-11 点钟左上主光源
    const lx = -0.58;
    const ly = -0.56;
    const lz = 0.59;
    const hasClouds = planet.theme === 'terran' || planet.theme === 'archipelago' || planet.theme === 'toxic_mire';

    for (let py = cy - R - 8; py <= cy + R + 8; py++) {
      if (py < 0 || py >= PLANET_H) continue;
      for (let px = cx - R - 8; px <= cx + R + 8; px++) {
        if (px < 0 || px >= PLANET_W) continue;
        const dx = px - cx;
        let dy = py - cy;
        if (planet.shape === 'oblate') dy *= 1.16;
        const d2 = dx * dx + dy * dy;
        if (d2 > haloR2) continue;
        if (d2 > R2) {
          const distOut = Math.sqrt(d2) - R;
          const stepA = distOut < 2.2 ? 0.36 : distOut < 4.5 ? 0.2 : 0.1;
          this.buf[py * PLANET_W + px] = pack(mix(bgRgb, atmoCol, stepA * (darkBg ? 1.15 : 0.78)));
          continue;
        }
        const nx = dx / R;
        const ny = dy / R;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const y1 = ny * cosX + nz * sinX;
        const z1 = -ny * sinX + nz * cosX;
        const sx = nx * cosY - z1 * sinY;
        const sz = nx * sinY + z1 * cosY;
        const sy = y1;

        const { index: bestI, edgeGap } = findNearestTile(planet.tiles, { x: sx, y: sy, z: sz });
        this.hitMap[py * PLANET_W + px] = bestI;
        const meta = planet.tiles[bestI]!;
        const rt = runtimeTiles[bestI]!;

        // 将球面点投影到该 Voronoi 块中心的局部切平面 (lu, lv) ∈ [0, 1]²，采样真实 24×24 地皮表面贴图！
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
        const packedThumb = rt.thumb[ty * THUMB_SIZE + tx] ?? 0;
        let baseCol: RGB = [packedThumb & 255, (packedThumb >> 8) & 255, (packedThumb >> 16) & 255];
        let selfLit = false;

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

        // Helianthus 2×2 棋盘格抖动弯月阴影 + 冷色暗面偏移 + 1px 亮面高光
        let col: RGB;
        if (selfLit) {
          col = baseCol;
        } else {
          const ndotl = nx * lx + ny * ly + nz * lz;
          const bayer = BAYER2[py & 1]![px & 1]!;
          const litLevel = clamp((ndotl + 0.42) / 1.42, 0, 0.999) * 3.6 + (bayer - 0.5) * 0.65;
          const band = clamp(Math.floor(litLevel), 0, 3);
          if (band === 3) col = [baseCol[0] * 1.12, baseCol[1] * 1.12, baseCol[2] * 1.12];
          else if (band === 2) col = baseCol;
          else if (band === 1) col = mix(baseCol, shadowTint, 0.36);
          else col = mix(baseCol, shadowTint, 0.68);

          if (nz < 0.34 && ndotl > 0.25) {
            col = mix(col, [245, 252, 255], 0.45);
          }
        }

        if (bestI === hoverTile && edgeGap < 0.055) col = mix(col, [255, 255, 255], 0.88);
        else if (bestI === selectedTile && edgeGap < 0.045) col = mix(col, [255, 232, 130], 0.8);
        else if (edgeGap < 0.02) col = mix(col, rt.lit ? [255, 255, 255] : [30, 35, 45], rt.lit ? 0.1 : 0.15);

        this.buf[py * PLANET_W + px] = pack(col);
      }
    }

    const scaleY = planet.shape === 'oblate' ? 1 / 1.16 : 1;
    const visible = planet.tiles
      .map((meta, idx) => ({ meta, rt: runtimeTiles[idx]!, rp: rotPts[idx]! }))
      .filter((x) => x.rt.lit && x.rp.z >= 0.06)
      .sort((a, b) => a.rp.z - b.rp.z);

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

      // 避免星球上堆满零散小件：仅中高档位地皮（R >= 0.52）立起高辨识度宏大地标，低档位以连片生态色带呈现
      // 流沙地皮中央是绿洲湖泊，将金字塔/沙丘宫殿小地标向侧边偏移，避免压在绿洲水面上
      if (rv >= 0.52) {
        const heroOffsetX = meta.medium === 'sand' ? (meta.index % 2 === 0 ? 5 : -5) : 0;
        const heroOffsetY = meta.medium === 'sand' ? -4 : 0;
        this.drawMiniHero(sx + heroOffsetX, sy + heroOffsetY, rp.x, rp.y, rt.heroSpecies, rv, meta.index === hoverTile);
      }

      const nPart = rv >= 0.75 ? 4 : rv >= 0.45 ? 2 : 1;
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
        const px = Math.round(sx + rp.x * (3 + life * 11) + Math.sin(time * 4 + k + meta.index) * 2.5);
        const py = Math.round(sy + rp.y * (3 + life * 11) - life * 7);
        this.blendPx(px, py, pCol, (1 - life) * 0.95);
      }
    }

    drawRing(true);
    drawMoons(true);
    out.set(this.buf);
    ctx.putImageData(imgData, 0, 0);
  }

  private drawMiniHero(x: number, y: number, nx: number, ny: number, hero: string, R: number, hi: boolean): void {
    const bx = x + Math.round(nx * 2);
    const by = y + Math.round(ny * 2);
    const big = R > 0.6 ? 1 : 0;
    const bump = (c: RGB): RGB => (hi ? mix(c, [255, 255, 255], 0.25) : c);
    for (let dx = -3; dx <= 3; dx++) this.blendPx(bx + dx, by + 1, [20, 24, 30], 0.35);

    if (hero === 'pyramid' || hero === 'desertPalace' || hero === 'goldenSphinx') {
      for (let y = 0; y <= 5 + big; y++) {
        const hw = Math.max(0, 4 + big - y);
        for (let dx = -hw; dx <= hw; dx++) this.setPx(bx + dx, by - y, bump(PALETTES.sandB[dx > 0 ? 3 : 1]!));
      }
      this.setPx(bx, by - 6 - big, [255, 232, 130]);
    } else if (hero === 'volcanoMount' || hero === 'eruptionPillar' || hero === 'magmaColossus') {
      for (let y = 0; y <= 5 + big; y++) {
        const hw = Math.max(1, 4 + big - y);
        for (let dx = -hw; dx <= hw; dx++) this.setPx(bx + dx, by - y, bump(PALETTES.basalt[dx > 0 ? 2 : 0]!));
      }
      this.setPx(bx, by - 6 - big, [255, 210, 95]); this.setPx(bx, by - 5 - big, [245, 100, 35]);
    } else if (hero === 'iceberg' || hero === 'iceArch' || hero === 'glacierWall') {
      for (let y = 0; y <= 6 + big; y++) {
        const hw = Math.max(0, 3 + big - (y >> 1));
        for (let dx = -hw; dx <= hw; dx++) this.setPx(bx + dx, by - y, bump(PALETTES.iceCrys[dx > 0 ? 4 : 2]!));
      }
    } else if (hero === 'giantWhale' || hero === 'giantSquid' || hero === 'giantTurtle') {
      const col = hero === 'giantSquid' ? hex('#d94872') : hero === 'giantTurtle' ? hex('#4d9456') : hex('#3c72ad');
      for (let dx = -3; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) this.setPx(bx + dx, by + dy, bump(col));
      this.setPx(bx, by - 3, [235, 248, 255]);
    } else if (hero === 'sakura' || hero === 'oak' || hero === 'maple' || hero === 'ancient' || hero === 'goldenTree') {
      const pal = hero === 'sakura' ? PALETTES.sakura : hero === 'maple' ? PALETTES.maple : hero === 'goldenTree' ? PALETTES.gold : PALETTES.oak;
      this.setPx(bx, by, PALETTES.bark[1]!);
      this.setPx(bx, by - 1, PALETTES.bark[2]!);
      this.setPx(bx, by - 2, PALETTES.bark[2]!);
      const rr = 3 + big;
      for (let dy = -rr; dy <= rr - 1; dy++) {
        for (let dx = -rr; dx <= rr; dx++) {
          if (dx * dx + dy * dy > rr * rr + 1) continue;
          this.setPx(bx + dx, by - 4 + dy, bump(pal[dx - dy > 1 ? 4 : dx - dy > -1 ? 3 : 1]!));
        }
      }
    } else if (hero === 'sailboat' || hero === 'frozenShip') {
      for (let dx = -3; dx <= 3; dx++) this.setPx(bx + dx, by, bump(PALETTES.wood[2]!));
      for (let dy = 1; dy <= 5 + big; dy++) {
        this.setPx(bx, by - dy, bump(PALETTES.whiteW[3]!));
        if (dy <= 4) this.setPx(bx + 1, by - dy, bump(PALETTES.whiteW[2]!));
        if (dy <= 2) this.setPx(bx + 2, by - dy, bump(PALETTES.whiteW[1]!));
      }
    } else if (hero === 'lighthouse') {
      for (let dy = 0; dy <= 6 + big; dy++) {
        const c = dy % 2 === 0 ? PALETTES.whiteW[3]! : PALETTES.wallL[2]!;
        this.setPx(bx, by - dy, bump(c));
        this.setPx(bx + 1, by - dy, bump(c));
      }
      this.setPx(bx, by - 7 - big, [255, 245, 160]);
      this.setPx(bx + 1, by - 7 - big, [255, 245, 160]);
    } else if (hero === 'cabin' || hero === 'teahouse' || hero === 'forge' || hero === 'igloo' || hero === 'tent') {
      const wCol = hero === 'teahouse' ? PALETTES.wallL[2]! : hero === 'igloo' ? PALETTES.whiteW[2]! : hero === 'forge' ? PALETTES.basalt[2]! : PALETTES.wood[2]!;
      const rCol = hero === 'teahouse' ? PALETTES.roofL[2]! : hero === 'igloo' ? PALETTES.whiteW[3]! : hero === 'forge' ? hex('#f57e36') : PALETTES.roofF[2]!;
      for (let dx = -3; dx <= 3; dx++) {
        this.setPx(bx + dx, by, bump(wCol));
        this.setPx(bx + dx, by - 1, bump(wCol));
        this.setPx(bx + dx, by - 2, bump(wCol));
      }
      for (let dx = -4; dx <= 4; dx++) this.setPx(bx + dx, by - 3, bump(rCol));
      for (let dx = -2; dx <= 2; dx++) this.setPx(bx + dx, by - 4, bump(rCol));
      this.setPx(bx, by - 1, [255, 220, 120]);
      this.setPx(bx + 1, by - 1, [255, 220, 120]);
    } else {
      const pal = hero === 'obsidian' ? PALETTES.obsidian : hero === 'iceCrystal' ? PALETTES.iceCrys : hero === 'starCrystal' ? PALETTES.starLeaf : PALETTES.sakura;
      for (let dy = 0; dy <= 5 + big; dy++) this.setPx(bx, by - dy, bump(pal[dy > 2 ? 4 : 2]!));
      for (let dy = 0; dy <= 3 + big; dy++) {
        this.setPx(bx - 1, by - dy, bump(pal[1]!));
        this.setPx(bx + 1, by - dy, bump(pal[3]!));
      }
    }
  }
}
