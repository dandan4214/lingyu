import {
  clamp,
  computeRichness,
  findNearestTile,
  valueNoise2,
  valueNoise3,
  warpedFbm2,
  type PlanetConfig,
} from '@lingyu/engine';
import { blendPixel, hex, MEDIUM_REGISTRY, mix, pack, PALETTES, type RGB } from './palettes';

export const PLANET_W = 230;
export const PLANET_H = 230;

export interface PlanetTileRuntime {
  index: number;
  lit: boolean;
  tokens: number;
  heroSpecies: string;
  phase: number;
}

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

    const ringCol = hex(planet.liquid === 'lava' ? '#d9885b' : planet.liquid === 'starlight' ? '#8899e0' : '#d6cbb8');
    const drawRing = (frontPass: boolean) => {
      if (planet.ring === 'none') return;
      for (let y = -R * 1.6; y <= R * 1.6; y++) {
        for (let x = -R * 1.65; x <= R * 1.65; x++) {
          const rxp = x * 0.94 + y * 0.34;
          const ryp = (-x * 0.34 + y * 0.94) * 3.1;
          const d = Math.hypot(rxp, ryp);
          if (d < R * 1.24 || d > R * 1.62 || (ryp > 0) !== frontPass) continue;
          if (!frontPass && x * x + y * y < R * R) continue;
          const px = Math.round(cx + x);
          const py = Math.round(cy + y);
          if (px < 0 || px >= PLANET_W || py < 0 || py >= PLANET_H) continue;
          const band = (Math.floor(d) % 4) === 0 ? 0.72 : 1.0;
          const s = (rxp > 0 ? 1.08 : 0.85) * band;
          this.buf[py * PLANET_W + px] = pack(mix(bgRgb, [ringCol[0] * s, ringCol[1] * s, ringCol[2] * s], 0.78));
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
        const mc = hex(m.colorHex);
        for (let dy = -Math.ceil(m.radius); dy <= Math.ceil(m.radius); dy++) {
          for (let dx = -Math.ceil(m.radius); dx <= Math.ceil(m.radius); dx++) {
            if (dx * dx + dy * dy > m.radius * m.radius) continue;
            const l = clamp(0.6 + (dx - dy) / (m.radius * 2.2), 0.35, 1.15);
            this.setPx(Math.round(cx + mx + dx), Math.round(cy + my + dy), [mc[0] * l, mc[1] * l, mc[2] * l]);
          }
        }
      }
    };

    drawMoons(false);
    drawRing(false);

    const atmoCol = hex(planet.liquid === 'lava' ? '#f08a5d' : planet.liquid === 'starlight' ? '#7c8fe8' : '#9ccbe0');
    const R2 = R * R;
    const haloR2 = (R + 7) * (R + 7);
    const lx = 0.56;
    const ly = -0.58;
    const lz = 0.59;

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
          const a = clamp(1 - (Math.sqrt(d2) - R) / 7, 0, 1);
          if (a > 0.12) this.buf[py * PLANET_W + px] = pack(mix(bgRgb, atmoCol, a * (darkBg ? 0.38 : 0.25)));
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
        const m = MEDIUM_REGISTRY[meta.medium];
        const texN = valueNoise3(Math.floor(sx * 14), Math.floor(sy * 14), Math.floor(sz * 14), planet.noiseSeed);
        let baseCol: RGB;
        let selfLit = false;

        if (!rt.lit) {
          baseCol = mix(hex(m.sleep), hex(m.top[0]), 0.16 + texN * 0.08);
        } else if (meta.medium === 'lava') {
          const lv = warpedFbm2(sx * 3.8 + time * 0.06, sy * 3.8 + sz * 2.1, planet.noiseSeed);
          if (lv > 0.62) { baseCol = hex('#ffe07a'); selfLit = true; }
          else if (lv > 0.54) { baseCol = hex('#f06224'); selfLit = true; }
          else if (lv > 0.48) baseCol = hex('#8f2418');
          else baseCol = texN > 0.55 ? hex('#3b323a') : hex('#272026');
        } else {
          const raw = hex(texN > 0.65 ? m.top[1] : texN < 0.25 ? m.top[2] : m.top[0]);
          const f = 1 + meta.shadeShift;
          baseCol = [raw[0] * f, raw[1] * f, raw[2] * f];
          if ((meta.medium === 'water' || meta.medium === 'starlight') && valueNoise2(px, py, Math.floor(time * 3)) > 0.96) {
            baseCol = mix(baseCol, [235, 248, 255], 0.7);
          }
        }

        let col: RGB;
        if (selfLit) {
          col = baseCol;
        } else {
          const ndotl = nx * lx + ny * ly + nz * lz;
          const quant = Math.floor(clamp((ndotl + 0.55) / 1.55, 0, 0.999) * 5) / 4;
          const lf = 0.56 + quant * 0.56;
          col = [baseCol[0] * lf, baseCol[1] * lf, baseCol[2] * lf];
        }
        col = mix(col, atmoCol, Math.pow(1 - nz, 2.6) * 0.28);

        // 轻微区块线
        if (bestI === hoverTile && edgeGap < 0.055) col = mix(col, [255, 255, 255], 0.88);
        else if (bestI === selectedTile && edgeGap < 0.045) col = mix(col, [255, 232, 130], 0.8);
        else if (edgeGap < 0.022) col = mix(col, rt.lit ? [255, 255, 255] : [30, 35, 45], rt.lit ? 0.11 : 0.16);

        this.buf[py * PLANET_W + px] = pack(col);
      }
    }

    // 球面微型代表物 + 明显特效层（呼吸光晕 + 脉冲环 + 飘散微粒）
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
      if (rv >= 0.52) {
        this.drawMiniHero(sx, sy, rp.x, rp.y, rt.heroSpecies, rv, meta.index === hoverTile);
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

    if (hero === 'sakura' || hero === 'oak' || hero === 'maple' || hero === 'fireMaple' || hero === 'starWillow') {
      const pal = hero === 'sakura' ? PALETTES.sakura : hero === 'maple' ? PALETTES.maple : hero === 'fireMaple' ? PALETTES.fireLeaf : hero === 'starWillow' ? PALETTES.starLeaf : PALETTES.oak;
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
    } else if (hero === 'sailboat') {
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
