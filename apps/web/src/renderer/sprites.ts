import { clamp, createRng, valueNoise2, type ResolvedSlot } from '@lingyu/engine';
import { hex, pack, PALETTES, type RGB } from './palettes';

interface RawPixel {
  x: number;
  y: number;
  c: RGB;
  tag: number; // 1=leaf, 2=solid, 3=emissive
}

export interface PixelSprite {
  bx: number;
  by: number;
  depth: number;
  kind: 'plant' | 'building' | 'tuft';
  species: string;
  flex: number;
  // 弹簧物理摇树参数
  shakePos: number;
  shakeVel: number;
  shakes: number;
  cx: number;
  cy: number;
  maxD: number;
  height: number;
  n: number;
  px: Int16Array;
  py: Int16Array;
  col: Uint32Array;
  hf: Float32Array;
  leaf: Uint8Array;
  alive: Uint8Array;
  edge: Uint8Array;
  /** 发光点（窗/灯笼/灯塔），用于叠加柔和辉光或扫海光束 */
  glows: Array<{ x: number; y: number; c: RGB; isBeacon?: boolean }>;
}

interface DraftSprite {
  map: Map<string, RawPixel>;
  glows: Array<{ x: number; y: number; c: RGB; isBeacon?: boolean }>;
}

function put(d: DraftSprite, x: number, y: number, c: RGB, tag = 2): void {
  const ix = x | 0;
  const iy = y | 0;
  d.map.set(`${ix},${iy}`, { x: ix, y: iy, c, tag });
}

function thickLine(d: DraftSprite, x0: number, y0: number, x1: number, y1: number, w: number, pal: RGB[]): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len * 1.5));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const ww = Math.max(0.55, w * (1 - t * 0.35));
    const r = Math.ceil(ww);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (dx * dx + dy * dy > ww * ww + 0.3) continue;
        const tone = ww < 1.1 ? 1 : dx > ww * 0.3 ? 3 : dx > -ww * 0.2 ? 2 : dx < -ww * 0.55 ? 0 : 1;
        put(d, x + dx, y + dy, pal[Math.min(pal.length - 1, tone)]!, 2);
      }
    }
  }
}

function leafBlob(
  d: DraftSprite,
  rng: () => number,
  cx: number,
  cy: number,
  r: number,
  pal: RGB[],
  crown: { x: number; y: number; r: number },
  seedN: number,
  ragged = 0.36,
  keepBranch = 0.22,
  tag = 1,
): void {
  const R = Math.ceil(r * 1.3);
  for (let dx = -R; dx <= R; dx++) {
    for (let dy = -R; dy <= R; dy++) {
      const dist = Math.hypot(dx, dy * 1.12);
      if (dist > r * (0.72 + ragged * valueNoise2(cx + dx, cy + dy, seedN))) continue;
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      const ex = d.map.get(`${x},${y}`);
      if (ex && ex.tag === 2 && rng() < keepBranch) continue;
      const gl = ((x - crown.x) / crown.r - (y - crown.y) / crown.r) * 0.5;
      const ll = (dx / r - dy / r) * 0.5;
      const v = 0.5 + gl * 0.55 + ll * 0.35 + (valueNoise2(x, y, seedN + 7) - 0.5) * 0.42 - (dist / r) * 0.08;
      put(d, x, y, pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)]!, tag);
    }
  }
}

function genBranchTree(
  rng: () => number,
  d: DraftSprite,
  size: number,
  pal: RGB[],
  barkPal: RGB[] = PALETTES.bark,
  opts: { dead?: boolean; droop?: boolean; glow?: boolean; ragged?: number } = {},
): number {
  const Ht = 12 + size * 36;
  const tips: Array<[number, number]> = [];
  const maxDepth = size > 0.55 ? 3 : 2;
  const lean = (rng() - 0.5) * 0.28;

  const br = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const x1 = x + Math.cos(ang) * len;
    const y1 = y + Math.sin(ang) * len;
    thickLine(d, x, y, x1, y1, w, barkPal);
    if (depth >= maxDepth || len < 2.5) {
      tips.push([x1, y1]);
      return;
    }
    if (depth >= 1) tips.push([(x + x1) / 2, (y + y1) / 2]);
    const kids = depth === 0 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const sp = (0.38 + rng() * 0.35) * (k - (kids - 1) / 2) * 1.45 + (rng() - 0.5) * 0.2;
      br(x1, y1, ang + sp, len * (0.64 + rng() * 0.14), w * 0.64, depth + 1);
    }
  };

  br(0, 0, -Math.PI / 2 + lean, Ht * 0.36, 1.1 + size * 1.6, 0);
  if (opts.dead) return 8;

  let minX = 1e9;
  let maxX = -1e9;
  let minY = 1e9;
  let maxY = -1e9;
  for (const [x, y] of tips) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const crown = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, r: Math.max(6, (maxX - minX) / 2 + 5) };
  const brR = 2.6 + size * 4.5;
  const sn = rng() * 999;
  for (const [x, y] of tips) {
    leafBlob(d, rng, x, y - 1, brR * (0.8 + rng() * 0.35), pal, crown, sn, opts.ragged ?? 0.38, 0.22, opts.glow ? 3 : 1);
  }
  if (opts.droop) {
    for (let i = 0; i < 6 + size * 10; i++) {
      const x = Math.round(crown.x + (rng() - 0.5) * crown.r * 1.7);
      const y0 = Math.round(crown.y + rng() * crown.r * 0.4);
      const len = 4 + Math.round(size * 9 * rng());
      for (let k = 0; k < len; k++) {
        if (y0 + k < -1) put(d, x, y0 + k, pal[k > len * 0.6 ? 3 : 2]!, opts.glow ? 3 : 1);
      }
    }
  }
  return crown.r;
}

function genPineTree(rng: () => number, d: DraftSprite, size: number, pal: RGB[]): number {
  const Ht = 15 + size * 36;
  thickLine(d, 0, 0, 0, -Ht * 0.85, 1 + size * 1.1, PALETTES.bark);
  const layers = 4 + Math.round(size * 3);
  const crown = { x: 0, y: -Ht * 0.55, r: Ht * 0.35 };
  const sn = rng() * 999;
  for (let i = 0; i < layers; i++) {
    const t = i / Math.max(1, layers - 1);
    const y = -Ht * (0.22 + t * 0.7);
    const w = (1 - t) * (5.5 + size * 10) + 2;
    for (let k = -2; k <= 2; k++) {
      leafBlob(
        d,
        rng,
        k * (w / 2.3) + (rng() - 0.5) * 1.8,
        y + Math.abs(k) * 1.0 + (rng() - 0.5) * 1.2,
        Math.max(2, w / 2.5 + 1),
        pal,
        crown,
        sn,
        0.42,
        0.1,
      );
    }
  }
  return crown.r;
}

function genPalm(rng: () => number, d: DraftSprite, size: number): number {
  const Ht = 14 + size * 28;
  const curve = (rng() < 0.5 ? -1 : 1) * (3 + size * 6);
  for (let s = 0; s <= 18; s++) {
    const t = s / 18;
    put(d, curve * t * t, -Ht * t, PALETTES.bark[s % 2 === 0 ? 2 : 1]!, 2);
    put(d, curve * t * t + 1, -Ht * t, PALETTES.bark[3]!, 2);
  }
  for (let f = 0; f < 5; f++) {
    const a = -Math.PI + f * 0.78 + 0.15;
    const len = 5 + size * 9;
    for (let k = 0; k < len; k++) {
      const fx = curve + Math.cos(a) * k;
      const fy = -Ht + Math.sin(a) * k * 0.55 + k * k * 0.06;
      put(d, fx, fy, PALETTES.palm[k > len * 0.6 ? 4 : 2]!, 1);
      put(d, fx, fy + 1, PALETTES.palm[1]!, 1);
    }
  }
  return 8;
}

function genBush(rng: () => number, d: DraftSprite, size: number, pal: RGB[]): number {
  const w = 6 + size * 16;
  const h = 4 + size * 10;
  const crown = { x: 0, y: -h * 0.5, r: w * 0.55 };
  const sn = rng() * 999;
  for (let i = 0; i < 4 + Math.round(size * 5); i++) {
    const a = Math.PI * (0.08 + 0.84 * rng());
    leafBlob(d, rng, Math.cos(a) * w * 0.36, -Math.sin(a) * h * 0.55 - 1, 2 + size * 3.5, pal, crown, sn, 0.42, 0.1);
  }
  return crown.r;
}

function genSandbar(d: DraftSprite, size: number): number {
  const rx = 7 + size * 11;
  const ry = rx * 0.48;
  for (let dy = -Math.ceil(ry) - 1; dy <= Math.ceil(ry) + 1; dy++) {
    for (let dx = -Math.ceil(rx) - 1; dx <= Math.ceil(rx) + 1; dx++) {
      const dist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (dist > 1.25) continue;
      if (dist > 0.92) put(d, dx, dy, hex('#d4f0fa'), 2);
      else put(d, dx, dy, PALETTES.sandB[dx - dy > 1 ? 3 : dist > 0.6 ? 1 : 2]!, 2);
    }
  }
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 0; dy++) put(d, dx - 2, dy - 1, PALETTES.stone[dx > 0 ? 2 : 0]!, 2);
  if (size > 0.35) {
    put(d, 3, -1, hex('#f0785a'), 2);
    put(d, 2, -1, hex('#f0785a'), 2);
    put(d, 4, -1, hex('#f0785a'), 2);
    put(d, 3, -2, hex('#ff9c80'), 2);
  }
  return rx;
}

function genSailboat(d: DraftSprite, size: number): number {
  const w = Math.round(6 + size * 6);
  for (let dx = -w; dx <= w; dx++) {
    put(d, dx, 0, PALETTES.wood[1]!, 2);
    if (Math.abs(dx) <= w - 1) put(d, dx, -1, PALETTES.wood[2]!, 2);
  }
  const mh = Math.round(9 + size * 9);
  for (let y = 1; y <= mh; y++) put(d, 0, -y, PALETTES.bark[2]!, 2);
  for (let y = 3; y <= mh - 1; y++) {
    const sw = Math.max(1, Math.round((1 - (y - 3) / (mh - 3)) * (4 + size * 5)));
    for (let dx = 1; dx <= sw; dx++) put(d, dx, -y, PALETTES.whiteW[dx > sw * 0.5 ? 3 : 2]!, 1);
  }
  put(d, 0, -mh - 1, PALETTES.wallL[2]!, 1);
  put(d, 1, -mh - 1, PALETTES.wallL[3]!, 1);
  return w;
}

function genBuoy(d: DraftSprite): number {
  for (let dx = -2; dx <= 2; dx++) put(d, dx, 0, PALETTES.wallL[dx > 0 ? 3 : 1]!, 2);
  for (let y = 1; y <= 4; y++) put(d, 0, -y, PALETTES.whiteW[2]!, 2);
  put(d, 0, -5, hex('#ffe47a'), 3);
  d.glows.push({ x: 0, y: -5, c: hex('#ffe47a') });
  return 4;
}

function genLily(d: DraftSprite, size: number): number {
  const rx = 3 + size * 7;
  const ry = rx * 0.55;
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1 || (dx > 0 && Math.abs(dy) < 1)) continue;
      put(d, dx, dy, PALETTES.oak[dx - dy > 0 ? 3 : 1]!, 2);
    }
  }
  if (size > 0.35) {
    put(d, 0, -1, PALETTES.sakura[3]!, 1);
    put(d, -1, -1, PALETTES.sakura[2]!, 1);
    put(d, 1, -1, PALETTES.sakura[4]!, 1);
    put(d, 0, -2, PALETTES.sakura[4]!, 1);
  }
  return rx;
}

function genCoral(rng: () => number, d: DraftSprite, size: number): number {
  const pal = rng() < 0.5 ? PALETTES.sakura : PALETTES.maple;
  const n = 2 + Math.round(size * 3);
  for (let i = 0; i < n; i++) {
    thickLine(d, (i - n / 2) * 2.2, 0, (i - n / 2) * 3.5, -(4 + size * 8 * (0.6 + rng() * 0.4)), 1.1, pal);
  }
  return 6;
}

function genReed(rng: () => number, d: DraftSprite, size: number): number {
  const n = 3 + Math.round(size * 5);
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * 2;
    const h = 5 + Math.round(size * 10 * (0.6 + rng() * 0.5));
    for (let y = 0; y < h; y++) put(d, x + Math.round(y * 0.08), -y, PALETTES.willow[y > h * 0.6 ? 3 : 1]!, 1);
    put(d, x + Math.round(h * 0.08), -h, PALETTES.bark[2]!, 1);
  }
  return 6;
}

function genCrystal(d: DraftSprite, size: number, pal: RGB[], glow = false): number {
  const n = 2 + Math.round(size * 3);
  const tag = glow ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const bx = (i - (n - 1) / 2) * (2 + size * 2.5);
    const h = 6 + size * 18 * (i === Math.floor(n / 2) ? 1 : 0.65);
    const tilt = (i - (n - 1) / 2) * 1.4;
    for (let y = 0; y < h; y++) {
      const w = Math.max(0.5, (1 - y / h) * (1.5 + size * 2));
      for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) {
        put(d, bx + tilt * (y / h) + dx, -y, pal[dx > 0 ? 4 : y > h * 0.6 ? 3 : 1]!, tag);
      }
    }
  }
  if (glow) d.glows.push({ x: 0, y: -Math.round(6 + size * 12), c: pal[4]! });
  return 8;
}

function genGiantShroom(rng: () => number, d: DraftSprite, size: number): number {
  const h = 6 + size * 18;
  const rx = 4 + size * 10;
  const ry = 3 + size * 5;
  thickLine(d, 0, 0, (rng() - 0.5) * 3, -h, 1.2 + size * 1.5, PALETTES.whiteW);
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry * 0.4); dy++) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
      const spot = valueNoise2(dx, dy, 11) > 0.88;
      put(d, dx, -h + dy, spot ? PALETTES.shroom[4]! : PALETTES.shroom[dx - dy > 1 ? 3 : dx < -rx * 0.4 ? 0 : 2]!, spot ? 3 : 1);
    }
  }
  d.glows.push({ x: 0, y: -Math.round(h), c: PALETTES.shroom[4]! });
  return rx;
}

function genCactus(d: DraftSprite, size: number): number {
  const h = 7 + size * 18;
  thickLine(d, 0, 0, 0, -h, 1.5 + size * 1.4, PALETTES.cactus);
  if (size > 0.3) {
    const ay = -h * 0.5;
    thickLine(d, 0, ay, -3 - size * 3, ay, 1 + size * 0.8, PALETTES.cactus);
    thickLine(d, -3 - size * 3, ay, -3 - size * 3, ay - 3 - size * 5, 1 + size * 0.8, PALETTES.cactus);
  }
  if (size > 0.55) {
    const ay = -h * 0.65;
    thickLine(d, 0, ay, 3 + size * 3, ay, 1 + size * 0.8, PALETTES.cactus);
    thickLine(d, 3 + size * 3, ay, 3 + size * 3, ay - 3 - size * 4, 1 + size * 0.8, PALETTES.cactus);
  }
  return 6;
}

function genBuilding(d: DraftSprite, size: number, type: string): void {
  if (type === 'cabin' || type === 'stiltHouse' || type === 'raftHouse') {
    const lift = type === 'stiltHouse' ? 5 : type === 'raftHouse' ? 2 : 0;
    const w = Math.round(10 + size * 10);
    const h = Math.round(7 + size * 5);
    const rh = Math.round(4 + size * 4);
    if (type === 'stiltHouse') {
      for (let y = 0; y < lift; y++) {
        put(d, -w / 2 + 1, -y, PALETTES.bark[1]!, 2);
        put(d, w / 2 - 2, -y, PALETTES.bark[2]!, 2);
      }
    }
    if (type === 'raftHouse') {
      for (let x = -w / 2 - 3; x <= w / 2 + 3; x++) {
        put(d, x, 0, PALETTES.wood[1]!, 2);
        put(d, x, -1, PALETTES.wood[2]!, 2);
      }
    }
    for (let x = -w / 2; x < w / 2; x++) {
      for (let y = 1; y <= h; y++) {
        put(d, x, -lift - y, PALETTES.wood[x > w / 2 - 3 ? 3 : y % 3 === 0 ? 0 : 2]!, 2);
      }
    }
    for (let y = 0; y < rh; y++) {
      const hf = w / 2 + 2 - (y * (w / 2 + 2)) / rh;
      for (let x = -hf; x < hf; x++) {
        put(d, x, -lift - h - 1 - y, PALETTES.roofF[x > hf * 0.3 ? 3 : y === 0 ? 0 : 2]!, 2);
      }
    }
    for (let x = 1; x <= 3; x++) for (let y = 2; y <= 4; y++) put(d, x, -lift - y, hex('#ffd27a'), 3);
    d.glows.push({ x: 2, y: -lift - 3, c: hex('#ffd27a') });
  } else if (type === 'teahouse' || type === 'waterPavilion' || type === 'pagoda' || type === 'starPavilion') {
    const tiers = type === 'pagoda' ? 3 : 1;
    let base = type === 'waterPavilion' ? 3 : 0;
    let w = Math.round(12 + size * 10);
    if (type === 'waterPavilion') {
      for (let x = -w / 2 - 2; x <= w / 2 + 2; x++) put(d, x, -2, PALETTES.wood[2]!, 2);
      put(d, -w / 2, 0, PALETTES.wood[0]!, 2);
      put(d, w / 2, 0, PALETTES.wood[0]!, 2);
    }
    const wPal = type === 'starPavilion' ? PALETTES.starLeaf : PALETTES.wallL;
    const rPal = type === 'starPavilion' ? PALETTES.silverB : PALETTES.roofL;
    for (let t = 0; t < tiers; t++) {
      const h = Math.round(6 + size * 3);
      for (let x = -w / 2 + 1; x < w / 2 - 1; x++) {
        for (let y = 1; y <= h; y++) put(d, x, -base - y, wPal[x > w / 2 - 3 ? 3 : 2]!, 2);
      }
      for (let x = -1; x <= 1; x++) for (let y = 1; y < h - 1; y++) put(d, x, -base - y, hex('#ffcf7a'), 3);
      const ry = base + h + 1;
      const hf = w / 2 + 3;
      for (let x = -hf; x <= hf; x++) {
        const lf = Math.abs(x) > hf - 2 ? 1 : 0;
        put(d, x, -ry - lf, rPal[x > 0 ? 3 : 1]!, 2);
        put(d, x, -ry - 1 - lf, rPal[x > 0 ? 2 : 0]!, 2);
      }
      for (const lx of [-hf + 1, hf - 1]) {
        put(d, lx, -ry + 2, hex('#ff5a3a'), 3);
        put(d, lx, -ry + 3, hex('#ffd27a'), 3);
        d.glows.push({ x: Math.round(lx), y: Math.round(-ry + 3), c: hex('#ff9d5c') });
      }
      base = ry + 2;
      w = Math.round(w * 0.78);
    }
  } else if (
    type === 'lighthouse' ||
    type === 'lavaTower' ||
    type === 'auroraTower' ||
    type === 'shroomTower' ||
    type === 'observatory' ||
    type === 'oasisTemple'
  ) {
    const h = Math.round(18 + size * 14);
    const p1 =
      type === 'lavaTower'
        ? PALETTES.basalt
        : type === 'auroraTower'
          ? PALETTES.iceCrys
          : type === 'shroomTower'
            ? PALETTES.shroom
            : type === 'observatory'
              ? PALETTES.silverB
              : PALETTES.whiteW;
    const p2 = type === 'lavaTower' ? PALETTES.fireLeaf : PALETTES.wallL;
    for (let x = -6; x <= 6; x++) for (let y = 0; y <= 2; y++) put(d, x, -y, PALETTES.stone[x > 0 ? 2 : 0]!, 2);
    for (let y = 3; y <= h; y++) {
      const hw = Math.max(2, Math.round(4.5 - (y / h) * 2.2));
      const stripe = type === 'lighthouse' && ((y >> 2) % 2 === 1);
      for (let x = -hw; x <= hw; x++) put(d, x, -y, (stripe ? p2 : p1)[x > 0 ? 3 : 1]!, 2);
    }
    const glowCol = type === 'observatory' ? hex('#b2ccff') : hex('#fff099');
    for (let x = -2; x <= 2; x++) for (let y = h + 1; y <= h + 4; y++) put(d, x, -y, glowCol, 3);
    for (let x = -3; x <= 3; x++) put(d, x, -h - 5, p2[1]!, 2);
    d.glows.push({ x: 0, y: -h - 2, c: glowCol, isBeacon: type === 'lighthouse' });
  } else if (type === 'forge') {
    const w = Math.round(10 + size * 8);
    const h = Math.round(7 + size * 4);
    for (let x = -w / 2; x <= w / 2; x++) for (let y = 1; y <= h; y++) put(d, x, -y, PALETTES.basalt[x > 2 ? 3 : 1]!, 2);
    for (let x = -2; x <= 2; x++) for (let y = 1; y <= 4; y++) put(d, x, -y, hex('#ff7b33'), 3);
    for (let y = h + 1; y <= h + 5; y++) {
      put(d, 2, -y, PALETTES.basalt[2]!, 2);
      put(d, 3, -y, PALETTES.basalt[3]!, 2);
    }
    d.glows.push({ x: 0, y: -2, c: hex('#ff8c42') });
  } else if (type === 'igloo') {
    const rx = 6 + size * 6;
    const ry = 5 + size * 5;
    for (let dy = -Math.ceil(ry); dy <= 0; dy++) {
      for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
        put(d, dx, dy, PALETTES.whiteW[dx - dy > 2 ? 3 : 2]!, 2);
      }
    }
    for (let x = -1; x <= 2; x++) for (let y = -3; y <= 0; y++) put(d, x, y, hex('#ffd27a'), 3);
    d.glows.push({ x: 0, y: -2, c: hex('#ffd27a') });
  } else if (type === 'tent') {
    const w = Math.round(10 + size * 8);
    const h = Math.round(8 + size * 6);
    for (let y = 0; y < h; y++) {
      const hf = Math.max(1, Math.round((w / 2) * (1 - y / h)));
      for (let x = -hf; x <= hf; x++) put(d, x, -y, PALETTES.maple[x > 0 ? 4 : 2]!, 2);
    }
    for (let y = 0; y < 4; y++) put(d, 0, -y, hex('#3a2518'), 2);
  }
}

function genTuft(rng: () => number, d: DraftSprite, kind: string): void {
  if (kind === 'flower') {
    const c = [PALETTES.sakura[3]!, PALETTES.maple[4]!, hex('#ffffff'), hex('#c8b6ff')][Math.floor(rng() * 4)]!;
    for (let i = 0; i < 2; i++) {
      put(d, i * 2 - 1, -1, PALETTES.oak[2]!, 2);
      put(d, i * 2 - 1, -2, c, 2);
    }
  } else if (kind === 'mushroom') {
    put(d, 0, -1, hex('#efe6d6'), 2);
    for (let x = -1; x <= 1; x++) put(d, x, -2, hex('#d95b43'), 2);
  } else if (kind === 'lilySmall') {
    for (let x = -2; x <= 2; x++) put(d, x, 0, PALETTES.oak[x > 0 ? 3 : 1]!, 2);
  } else if (kind === 'bubble' || kind === 'starDust' || kind === 'emberRock') {
    const c = kind === 'bubble' ? hex('#b8f5a8') : kind === 'starDust' ? hex('#d4e4ff') : hex('#ff8a3d');
    put(d, 0, -1, c, 3);
    put(d, 1, 0, c, 3);
  } else if (kind === 'iceShard' || kind === 'miniCrystal') {
    const c = kind === 'iceShard' ? PALETTES.iceCrys[4]! : PALETTES.starLeaf[4]!;
    put(d, 0, -1, c, 3);
    put(d, 0, -2, c, 3);
  } else {
    for (let i = -1; i <= 1; i++) {
      put(d, i, -1, PALETTES.oak[2]!, 1);
      if (rng() < 0.5) put(d, i, -2, PALETTES.oak[3]!, 1);
    }
  }
}

/**
 * 将引擎输出的 ResolvedSlot 烘焙为可交互的像素精灵对象
 */
export function buildSpriteFromSlot(
  slot: ResolvedSlot,
  bx: number,
  by: number,
  depth: number,
  ambTone: (c: RGB) => RGB,
): PixelSprite {
  const rng = createRng(slot.subSeed);
  const draft: DraftSprite = { map: new Map(), glows: [] };
  let kind: PixelSprite['kind'] = 'plant';
  let crownR = 4;

  if (slot.role === 'tuft') {
    kind = 'tuft';
    genTuft(rng, draft, slot.species);
  } else if (slot.role === 'building' || slot.role === 'landmark') {
    if (slot.species === 'ancient') {
      kind = 'plant';
      crownR = genBranchTree(rng, draft, 1.05, PALETTES.oak);
    } else {
      kind = 'building';
      genBuilding(draft, slot.currentSize, slot.species);
    }
  } else {
    kind = 'plant';
    const sz = slot.currentSize;
    switch (slot.species) {
      case 'oak': crownR = genBranchTree(rng, draft, sz, PALETTES.oak); break;
      case 'sakura': crownR = genBranchTree(rng, draft, sz, PALETTES.sakura); break;
      case 'maple': crownR = genBranchTree(rng, draft, sz, PALETTES.maple); break;
      case 'fireMaple': crownR = genBranchTree(rng, draft, sz, PALETTES.fireLeaf, PALETTES.charBark, { ragged: 0.5 }); break;
      case 'willow': crownR = genBranchTree(rng, draft, sz, PALETTES.willow, PALETTES.bark, { droop: true }); break;
      case 'starWillow': crownR = genBranchTree(rng, draft, sz, PALETTES.starLeaf, PALETTES.silverB, { droop: true, glow: true }); break;
      case 'deadTree': crownR = genBranchTree(rng, draft, sz, PALETTES.shroom, PALETTES.charBark, { dead: true }); break;
      case 'desertTree': crownR = genBranchTree(rng, draft, sz * 0.8, PALETTES.maple); break;
      case 'pine': crownR = genPineTree(rng, draft, sz, PALETTES.pine); break;
      case 'snowPine': crownR = genPineTree(rng, draft, sz, PALETTES.snowPine); break;
      case 'palm': crownR = genPalm(rng, draft, sz); break;
      case 'bush': crownR = genBush(rng, draft, sz, PALETTES.bush); break;
      case 'tea': crownR = genBush(rng, draft, sz, PALETTES.tea); break;
      case 'sporeBush': crownR = genBush(rng, draft, sz, PALETTES.shroom); break;
      case 'emberFern': crownR = genBush(rng, draft, sz, PALETTES.fireLeaf); break;
      case 'dryBush': crownR = genBush(rng, draft, sz, PALETTES.maple); break;
      case 'frostBush': crownR = genBush(rng, draft, sz, PALETTES.snowPine); break;
      case 'starVine': crownR = genBush(rng, draft, sz, PALETTES.starLeaf); break;
      case 'sandbar': crownR = genSandbar(draft, sz); break;
      case 'sailboat': crownR = genSailboat(draft, sz); break;
      case 'buoy': crownR = genBuoy(draft); break;
      case 'lily': crownR = genLily(draft, sz); break;
      case 'coral': crownR = genCoral(rng, draft, sz); break;
      case 'reed': crownR = genReed(rng, draft, sz); break;
      case 'obsidian': crownR = genCrystal(draft, sz, PALETTES.obsidian, false); break;
      case 'starCrystal': crownR = genCrystal(draft, sz, PALETTES.starLeaf, true); break;
      case 'iceCrystal': crownR = genCrystal(draft, sz, PALETTES.iceCrys, false); break;
      case 'giantShroom': crownR = genGiantShroom(rng, draft, sz); break;
      case 'cactus': crownR = genCactus(draft, sz); break;
      default: crownR = genBush(rng, draft, sz, PALETTES.bush); break;
    }
  }

  const arr = [...draft.map.values()];
  let minY = 0;
  for (const p of arr) if (p.y < minY) minY = p.y;
  const hgt = Math.max(1, -minY);
  let cx = 0;
  let cy = 0;
  let nl = 0;
  for (const p of arr) {
    if (p.tag === 1) {
      cx += p.x;
      cy += p.y;
      nl++;
    }
  }
  const fcx = nl ? cx / nl : 0;
  const fcy = nl ? cy / nl : -hgt / 2;
  let maxD = 1;
  for (const p of arr) if (p.tag === 1) maxD = Math.max(maxD, Math.hypot(p.x - fcx, p.y - fcy));

  const n = arr.length;
  const px = new Int16Array(n);
  const py = new Int16Array(n);
  const col = new Uint32Array(n);
  const hf = new Float32Array(n);
  const leaf = new Uint8Array(n);
  const alive = new Uint8Array(n).fill(1);
  const edge = new Uint8Array(n);

  arr.forEach((p, i) => {
    px[i] = p.x;
    py[i] = p.y;
    col[i] = pack(p.tag === 3 ? p.c : ambTone(p.c));
    hf[i] = Math.pow(Math.max(0, -p.y) / hgt, 1.5);
    leaf[i] = p.tag === 1 ? 1 : 0;
    if (
      p.tag === 1 &&
      (!draft.map.has(`${p.x + 1},${p.y}`) || !draft.map.has(`${p.x - 1},${p.y}`) || !draft.map.has(`${p.x},${p.y - 1}`))
    ) {
      edge[i] = 1;
    }
  });

  const stiffSpecies = new Set(['obsidian', 'iceCrystal', 'starCrystal', 'cactus', 'lily', 'sandbar', 'buoy']);
  return {
    bx,
    by,
    depth,
    kind,
    species: slot.species,
    flex: kind === 'plant' && !stiffSpecies.has(slot.species) ? 0.35 + crownR * 0.05 : 0,
    shakePos: 0,
    shakeVel: 0,
    shakes: 0,
    cx: fcx,
    cy: fcy,
    maxD,
    height: hgt,
    n,
    px,
    py,
    col,
    hf,
    leaf,
    alive,
    edge,
    glows: draft.glows,
  };
}
