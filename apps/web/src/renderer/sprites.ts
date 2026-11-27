import { clamp, createRng, valueNoise2, type ResolvedSlot } from '@lingyu/engine';
import { hex, pack, PALETTES, type RGB } from './palettes.ts';

interface RawPixel {
  x: number;
  y: number;
  c: RGB;
  tag: number; // 1=leaf/swayable, 2=solid, 3=emissive
}

export interface PixelSprite {
  bx: number;
  by: number;
  depth: number;
  kind: 'plant' | 'building' | 'tuft';
  species: string;
  /** 仅真正带叶树木允许点击落叶，章鱼/鲸鱼/毒沼触须绝不消散！ */
  sheddable: boolean;
  flex: number;
  shakePos: number;
  shakeVel: number;
  shakes: number;
  jumpY: number;
  jumpVel: number;
  lightOn: boolean;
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
  /** 脱落叶子复原时间戳（秒），0 表示无需复原 */
  regrowAt: Float32Array;
  edge: Uint8Array;
  glows: Array<{ x: number; y: number; c: RGB; isBeacon?: boolean }>;
}

interface DraftSprite {
  map: Map<string, RawPixel>;
  glows: Array<{ x: number; y: number; c: RGB; isBeacon?: boolean }>;
}

function put(d: DraftSprite, x: number, y: number, c: RGB, tag = 2): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  d.map.set(`${ix},${iy}`, { x: ix, y: iy, c, tag });
}

function thickLine(d: DraftSprite, x0: number, y0: number, x1: number, y1: number, w: number, pal: RGB[], tag = 2): void {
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
        put(d, x + dx, y + dy, pal[Math.min(pal.length - 1, tone)]!, tag);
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

// ============ 1. 陆地植物与建筑 ============
function genBranchTree(
  rng: () => number,
  d: DraftSprite,
  size: number,
  pal: RGB[],
  barkPal: RGB[] = PALETTES.bark,
  dead = false,
): number {
  const Ht = 12 + size * 36;
  const tips: Array<[number, number]> = [];
  const maxDepth = size > 0.55 ? 3 : 2;
  const lean = (rng() - 0.5) * 0.28;
  const br = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const x1 = x + Math.cos(ang) * len;
    const y1 = y + Math.sin(ang) * len;
    thickLine(d, x, y, x1, y1, w, barkPal);
    if (depth >= maxDepth || len < 2.5) { tips.push([x1, y1]); return; }
    if (depth >= 1) tips.push([(x + x1) / 2, (y + y1) / 2]);
    const kids = depth === 0 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      br(x1, y1, ang + (0.38 + rng() * 0.35) * (k - (kids - 1) / 2) * 1.45 + (rng() - 0.5) * 0.2, len * (0.64 + rng() * 0.14), w * 0.64, depth + 1);
    }
  };
  br(0, 0, -Math.PI / 2 + lean, Ht * 0.36, 1.1 + size * 1.6, 0);
  if (dead) return 8;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of tips) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const crown = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, r: Math.max(6, (maxX - minX) / 2 + 5) };
  const brR = 2.6 + size * 4.5;
  const sn = rng() * 999;
  for (const [x, y] of tips) leafBlob(d, rng, x, y - 1, brR * (0.8 + rng() * 0.35), pal, crown, sn, 0.38, 0.22, 1);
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
    for (let k = -2; k <= 2; k++) leafBlob(d, rng, k * (w / 2.3) + (rng() - 0.5) * 1.8, y + Math.abs(k), Math.max(2, w / 2.5 + 1), pal, crown, sn, 0.42, 0.1);
  }
  return crown.r;
}

function genBush(rng: () => number, d: DraftSprite, size: number, pal: RGB[]): number {
  const w = 6 + size * 16, h = 4 + size * 10, crown = { x: 0, y: -h * 0.5, r: w * 0.55 }, sn = rng() * 999;
  for (let i = 0; i < 4 + Math.round(size * 5); i++) {
    const a = Math.PI * (0.08 + 0.84 * rng());
    leafBlob(d, rng, Math.cos(a) * w * 0.36, -Math.sin(a) * h * 0.55 - 1, 2 + size * 3.5, pal, crown, sn, 0.42, 0.1);
  }
  return crown.r;
}

function genWindmill(d: DraftSprite, size: number): void {
  const h = Math.round(14 + size * 10);
  // 石基座 + 锥形磨坊塔身
  for (let y = 0; y <= h; y++) {
    const hw = Math.max(2, Math.round(5.5 - (y / h) * 2.2));
    for (let x = -hw; x <= hw; x++) put(d, x, -y, (y < 4 ? PALETTES.stone : PALETTES.whiteW)[x > 0 ? 3 : 1]!, 2);
  }
  for (let y = 0; y < 4; y++) for (let x = -(4 - y); x <= 4 - y; x++) put(d, x, -h - 1 - y, PALETTES.roofF[x > 0 ? 3 : 1]!, 2);
  put(d, 0, -5, hex('#ffd27a'), 3); put(d, 1, -5, hex('#ffd27a'), 3);
  d.glows.push({ x: 0, y: -5, c: hex('#ffd27a') });
  // 四叶风车扇叶
  const cy = -h + 2;
  for (let k = 1; k <= Math.round(7 + size * 5); k++) {
    put(d, k, cy - k, PALETTES.wood[3]!, 2); put(d, k + 1, cy - k, PALETTES.sandB[3]!, 2);
    put(d, -k, cy + k, PALETTES.wood[1]!, 2); put(d, -k - 1, cy + k, PALETTES.sandB[2]!, 2);
    put(d, -k, cy - k, PALETTES.wood[2]!, 2); put(d, -k, cy - k - 1, PALETTES.sandB[3]!, 2);
    put(d, k, cy + k, PALETTES.wood[1]!, 2); put(d, k, cy + k + 1, PALETTES.sandB[2]!, 2);
  }
}

function genStandingStone(d: DraftSprite, size: number): void {
  const h = Math.round(7 + size * 9);
  for (let y = 0; y <= h; y++) {
    const hw = y > h - 2 ? 1 : 2;
    for (let x = -hw; x <= hw; x++) put(d, x, -y, PALETTES.stone[x > 0 ? 3 : y % 3 === 0 ? 0 : 1]!, 2);
  }
  // 顶部青苔与发光符文
  put(d, 0, -h - 1, PALETTES.oak[3]!, 2);
  put(d, 0, -Math.round(h * 0.55), hex('#9be8ff'), 3);
  d.glows.push({ x: 0, y: -Math.round(h * 0.55), c: hex('#9be8ff') });
}

function genStoneLantern(d: DraftSprite): void {
  for (let x = -2; x <= 2; x++) put(d, x, 0, PALETTES.stone[1]!, 2);
  for (let y = 1; y <= 4; y++) put(d, 0, -y, PALETTES.stone[2]!, 2);
  put(d, -1, -5, hex('#ffd27a'), 3); put(d, 0, -5, hex('#fff2b2'), 3); put(d, 1, -5, hex('#ffd27a'), 3);
  for (let x = -2; x <= 2; x++) put(d, x, -6, PALETTES.stone[x > 0 ? 3 : 1]!, 2);
  put(d, 0, -7, PALETTES.stone[3]!, 2);
  d.glows.push({ x: 0, y: -5, c: hex('#ffd27a') });
}

function genWhiteDeer(d: DraftSprite): void {
  // 稀有彩蛋：发光森之白鹿
  const w = PALETTES.whiteW;
  for (let x = -4; x <= 3; x++) for (let y = -5; y <= -3; y++) put(d, x, y, w[x > 0 ? 3 : 2]!, 3);
  for (let y = -2; y <= 0; y++) { put(d, -3, y, w[2]!, 2); put(d, -1, y, w[1]!, 2); put(d, 2, y, w[2]!, 2); put(d, 3, y, w[3]!, 2); }
  for (let y = -8; y <= -5; y++) { put(d, 3, y, w[3]!, 3); put(d, 4, y, w[3]!, 3); }
  put(d, 5, -8, w[3]!, 3);
  // 发光鹿角
  put(d, 3, -9, hex('#ffe999'), 3); put(d, 2, -10, hex('#ffe999'), 3); put(d, 4, -10, hex('#ffe999'), 3); put(d, 5, -11, hex('#fff7cc'), 3);
  d.glows.push({ x: 4, y: -10, c: hex('#ffe999') });
}

// ============ 2. 纯水域（不规则随机岛屿 + 帆船 + 礁石拱门 + 巨型乌贼/蓝鲸彩蛋） ============
function genIrregularIsland(rng: () => number, d: DraftSprite, size: number): number {
  const baseRx = 6 + size * 14 * (0.65 + rng() * 0.7);
  const baseRy = baseRx * (0.4 + rng() * 0.22);
  const p1 = rng() * 6.28, p2 = rng() * 6.28, p3 = rng() * 6.28;
  const amp1 = 0.22 + rng() * 0.16, amp2 = 0.14 + rng() * 0.12;
  const maxR = Math.ceil(baseRx * 1.45);
  for (let dy = -Math.ceil(baseRy * 1.5); dy <= Math.ceil(baseRy * 1.5); dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      const ang = Math.atan2(dy / baseRy, dx / baseRx);
      const warp = 1 + Math.sin(ang * 2 + p1) * amp1 + Math.cos(ang * 3 + p2) * amp2 + Math.sin(ang * 5 + p3) * 0.08;
      const dist = Math.hypot(dx / baseRx, dy / baseRy) / warp;
      if (dist > 1.15) continue;
      if (dist > 0.94) put(d, dx, dy, hex('#d4f2fc'), 2); // 不规则浪花白边
      else if (dist > 0.55) put(d, dx, dy, PALETTES.sandB[dx - dy > 1 ? 3 : 1]!, 2); // 金沙海岸
      else {
        // 中央低矮礁石与草苔（绝不长陆地大树）
        const rock = valueNoise2(dx, dy, p1 * 10) > 0.6;
        put(d, dx, dy - (dist < 0.3 ? 1 : 0), rock ? PALETTES.stone[dx > 0 ? 2 : 1]! : PALETTES.oak[dx > 0 ? 3 : 2]!, 2);
      }
    }
  }
  return baseRx;
}

function genSeaArch(d: DraftSprite, size: number): void {
  const rx = Math.round(8 + size * 7), h = Math.round(9 + size * 8);
  for (let x = -rx; x <= rx; x++) {
    for (let y = 0; y <= h; y++) {
      const archHole = Math.abs(x) < rx * 0.45 && y < h * 0.58;
      const outer = (x * x) / (rx * rx) + (y * y) / (h * h * 1.15) <= 1.0;
      if (!outer || archHole) continue;
      put(d, x, -y, PALETTES.stone[x > 2 ? 3 : y > h * 0.7 ? 2 : 0]!, 2);
    }
  }
  // 底部浪花
  for (let x = -rx - 1; x <= rx + 1; x++) if (Math.abs(x) > rx * 0.4) put(d, x, 0, hex('#d8f4ff'), 2);
}

function genReefRock(rng: () => number, d: DraftSprite, size: number): number {
  const w = Math.round(4 + size * 6), h = Math.round(3 + size * 5);
  for (let x = -w; x <= w; x++) {
    const colH = Math.round(h * (1 - Math.abs(x) / (w + 1)) * (0.7 + rng() * 0.45));
    for (let y = 0; y <= colH; y++) put(d, x, -y, PALETTES.stone[x > 0 ? 2 : 0]!, 2);
    put(d, x, 1, hex('#d0effa'), 2);
  }
  return w;
}

function genGiantSquid(d: DraftSprite, size: number): void {
  // 稀有大彩蛋：巨型深海乌贼（巨大红紫头部 + 发光黄眼 + 6 条破水卷曲触手！）
  const body = [hex('#6e1d36'), hex('#9e2b4d'), hex('#cc456b'), hex('#f07898')];
  const h = Math.round(14 + size * 8);
  // 头部破水
  for (let y = 0; y <= h; y++) {
    const w = Math.round(Math.sin((y / h) * Math.PI) * (5 + size * 3) + 1.5);
    for (let x = -w; x <= w; x++) put(d, x, -y, body[x > 1 ? 3 : x < -2 ? 0 : 2]!, 2);
  }
  // 巨大发光黄眼
  put(d, -2, -4, hex('#ffe46b'), 3); put(d, -1, -4, hex('#18181b'), 2);
  put(d, 2, -4, hex('#ffe46b'), 3); put(d, 3, -4, hex('#18181b'), 2);
  d.glows.push({ x: 0, y: -4, c: hex('#ffe46b') });
  // 周围破水的弯曲巨型触手
  const tents = [[-13, -10], [-8, -14], [9, -15], [14, -9]];
  for (const [tx, ty] of tents) {
    for (let s = 0; s <= 16; s++) {
      const t = s / 16;
      const x = tx * (0.6 + t * 0.4) + Math.sin(t * 4.5) * 3.2;
      const y = ty * t;
      const w = Math.max(0.8, (1 - t) * 2.2);
      for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) put(d, x + dx, y, body[dx > 0 ? 2 : 0]!, 1);
      if (s % 4 === 0) put(d, x - 1, y, body[3]!, 1); // 吸盘
    }
    for (let dx = -2; dx <= 2; dx++) put(d, tx * 0.6 + dx, 0, hex('#dcf5ff'), 2); // 破水白浪
  }
}

function genGiantWhale(d: DraftSprite, size: number): void {
  // 稀有大彩蛋：巨型蓝鲸跃水 + 白色喷水柱 + 高翘尾鳍
  const wPal = [hex('#1c385c'), hex('#2c5585'), hex('#4578b0'), hex('#7baad6')];
  const len = Math.round(14 + size * 8);
  // 拱起鲸背
  for (let x = -len; x <= len * 0.7; x++) {
    const t = (x + len) / (len * 1.7);
    const arch = Math.sin(t * Math.PI) * (7 + size * 3);
    for (let y = 0; y <= arch; y++) put(d, x, -y, wPal[y > arch * 0.6 ? 3 : x > 0 ? 2 : 0]!, 2);
    put(d, x, 1, hex('#dcf5ff'), 2);
  }
  // 高翘巨大尾鳍
  const tx = Math.round(len * 0.85);
  for (let y = 0; y <= 9; y++) { put(d, tx, -y, wPal[1]!, 2); put(d, tx + 1, -y, wPal[2]!, 2); }
  for (let dx = -5; dx <= 5; dx++) { put(d, tx + dx, -9 - Math.abs(dx >> 1), wPal[dx > 0 ? 3 : 1]!, 2); put(d, tx + dx, -10 - Math.abs(dx >> 1), wPal[2]!, 2); }
  // 喷水柱！
  const bx = -Math.round(len * 0.45);
  for (let y = 6; y <= 16; y++) put(d, bx, -y, hex('#e8f9ff'), 1);
  for (let dx = -3; dx <= 3; dx++) put(d, bx + dx, -17 + Math.abs(dx), hex('#ffffff'), 1);
}

// ============ 3. 岩浆（火山锥 / 喷发柱 / 金矿石块 / 玄武岩柱 / 熔岩巨像） ============
function genVolcanoMount(d: DraftSprite, size: number): void {
  const h = Math.round(13 + size * 10), baseW = Math.round(11 + size * 8);
  for (let y = 0; y <= h; y++) {
    const hw = Math.max(3, Math.round(baseW * (1 - (y / h) * 0.72)));
    for (let x = -hw; x <= hw; x++) {
      const lavaFlow = Math.abs(x + Math.sin(y * 0.5) * 1.6) < 1.3 && y > 3;
      put(d, x, -y, lavaFlow ? hex('#ff7b29') : PALETTES.basalt[x > hw * 0.3 ? 3 : x < -hw * 0.4 ? 0 : 1]!, lavaFlow ? 3 : 2);
    }
  }
  // 火山口熔岩亮芯
  for (let x = -2; x <= 2; x++) { put(d, x, -h - 1, hex('#ffe47a'), 3); put(d, x, -h, hex('#ff6a22'), 3); }
  d.glows.push({ x: 0, y: -h - 1, c: hex('#ff8c38') });
}

function genEruptionPillar(d: DraftSprite, size: number): void {
  genVolcanoMount(d, size * 0.85);
  const topY = -Math.round(13 + size * 8.5);
  // 冲天岩浆喷发柱 + 飞溅火球
  const ph = Math.round(14 + size * 10);
  for (let y = 0; y < ph; y++) {
    const hw = Math.max(1, Math.round(2.5 - (y / ph) * 1.2 + Math.sin(y * 0.7) * 0.8));
    for (let x = -hw; x <= hw; x++) put(d, x, topY - y, Math.abs(x) === 0 ? hex('#fff3a6') : hex('#ff6a22'), 3);
  }
  for (const [fx, fy] of [[-6, topY - ph + 4], [7, topY - ph + 2], [-4, topY - ph - 3], [5, topY - ph - 2]]) {
    put(d, fx, fy, hex('#ffe07a'), 3); put(d, fx + 1, fy + 1, hex('#ff6a22'), 3);
  }
  d.glows.push({ x: 0, y: topY - Math.round(ph * 0.6), c: hex('#ff9c42') });
}

function genGoldOreRock(d: DraftSprite, size: number): number {
  const w = Math.round(5 + size * 6), h = Math.round(6 + size * 8);
  for (let y = 0; y <= h; y++) {
    const hw = Math.max(2, Math.round(w * (1 - (y / h) * 0.55)));
    for (let x = -hw; x <= hw; x++) {
      const goldVein = ((x + y * 2) % 5 === 0) && valueNoise2(x, y, 7) > 0.45;
      put(d, x, -y, goldVein ? hex('#ffd95c') : PALETTES.basalt[x > 1 ? 3 : 1]!, goldVein ? 3 : 2);
    }
  }
  d.glows.push({ x: 0, y: -Math.round(h * 0.5), c: hex('#ffd95c') });
  return w;
}

function genBasaltSpire(d: DraftSprite, size: number): number {
  const cols = [-4, -1, 2, 5];
  cols.forEach((cx, i) => {
    const h = Math.round((6 + size * 12) * (i === 1 ? 1.1 : i === 2 ? 0.9 : 0.65));
    for (let y = 0; y <= h; y++) {
      put(d, cx, -y, PALETTES.basalt[1]!, 2);
      put(d, cx + 1, -y, PALETTES.basalt[3]!, 2);
    }
    put(d, cx, -h - 1, PALETTES.basalt[2]!, 2);
  });
  return 6;
}

function genLavaGeyser(d: DraftSprite, size: number): number {
  for (let x = -4; x <= 4; x++) put(d, x, 0, PALETTES.basalt[1]!, 2);
  const h = Math.round(7 + size * 10);
  for (let y = 1; y <= h; y++) {
    put(d, 0, -y, hex('#fff099'), 3);
    if (y < h * 0.7) { put(d, -1, -y, hex('#ff6a22'), 3); put(d, 1, -y, hex('#ff6a22'), 3); }
  }
  d.glows.push({ x: 0, y: -Math.round(h * 0.5), c: hex('#ff8a3d') });
  return 4;
}

function genMagmaColossus(d: DraftSprite, size: number): void {
  const h = Math.round(16 + size * 8);
  for (let y = 0; y <= h; y++) {
    const hw = y > h - 4 ? 3 : y > h * 0.4 ? 6 : 4;
    for (let x = -hw; x <= hw; x++) {
      const crack = Math.abs(x) === 0 && y > 4 && y < h - 4;
      put(d, x, -y, crack ? hex('#ff7b29') : PALETTES.basalt[x > 2 ? 3 : 0]!, crack ? 3 : 2);
    }
  }
  put(d, -2, -h + 2, hex('#ffe46b'), 3); put(d, 2, -h + 2, hex('#ffe46b'), 3);
  d.glows.push({ x: 0, y: -h + 2, c: hex('#ff8c38') });
}

/**
 * 2:1 等距立方体建筑绘制原语（Into the Breach / OpenTTD 同款真等距投影）：
 * 底部严格呈 2:1 V 字菱形（x=0 为最前尖角 y=0，向左右两侧每 2px 抬升 1px），
 * 左墙受阴影、右墙受光照，顶部自动补齐 2:1 等距菱形屋面，并自带 2px 嵌入式地基脚吃进地表。
 */
function putIsoBox(
  d: DraftSprite,
  hw: number,
  h: number,
  yOff: number,
  wallL: RGB,
  wallR: RGB,
  roof: RGB,
  plinth?: RGB,
): void {
  for (let x = -hw; x <= hw; x++) {
    const baseY = yOff - Math.floor(Math.abs(x) * 0.5);
    const col = x < 0 ? wallL : wallR;
    for (let y = 0; y <= h; y++) {
      put(d, x, baseY - y, col, 2);
    }
    if (plinth) {
      put(d, x, baseY + 1, plinth, 2);
      if (Math.abs(x) <= hw - 1) put(d, x, baseY + 2, plinth, 2);
    }
  }
  const roofH = Math.floor(hw * 0.5);
  for (let ry = 0; ry <= roofH * 2; ry++) {
    const distFromMid = Math.abs(ry - roofH);
    const span = Math.max(0, hw - distFromMid * 2);
    for (let x = -span; x <= span; x++) {
      put(d, x, yOff - h - ry, roof, 2);
    }
  }
}

// ============ 4. 沙漠（真 2:1 等距阶梯金字塔 / 沙漠穹顶宫殿 / 巨兽头骨 / 沙丘 / 狮身像） ============
function genPyramid(d: DraftSprite, size: number): void {
  const h = Math.round(11 + size * 10);
  const baseHw = Math.max(6, Math.round(h * 0.92));
  // 2px 嵌入式等距 V 底沙石基座
  for (let x = -baseHw; x <= baseHw; x++) {
    const by = -Math.floor(Math.abs(x) * 0.5);
    put(d, x, by + 1, PALETTES.sandB[0]!, 2);
    if (Math.abs(x) <= baseHw - 1) put(d, x, by + 2, PALETTES.sandB[0]!, 2);
  }
  // 逐层向上收窄的真 2:1 等距四面体阶梯金字塔（左背光面 + 右受光面沿中脊 x=0 交汇）
  for (let y = 0; y <= h; y++) {
    const stepY = Math.floor(y / 2) * 2;
    const hw = Math.max(1, Math.round((h - stepY) * 0.92));
    for (let x = -hw; x <= hw; x++) {
      const isoY = -y - Math.floor(Math.abs(x) * 0.5);
      const isLit = x >= 0;
      const c = isLit
        ? PALETTES.sandB[y % 2 === 0 ? 3 : 2]!
        : PALETTES.sandB[y % 2 === 0 ? 1 : 0]!;
      put(d, x, isoY, c, 2);
    }
  }
  // 塔尖镀金
  put(d, 0, -h - 1, hex('#ffe27a'), 3);
  put(d, 0, -h, hex('#efc247'), 3);
  d.glows.push({ x: 0, y: -h - 1, c: hex('#ffe27a') });
}

function genDesertPalace(d: DraftSprite, size: number): void {
  const hw = Math.round(10 + size * 6);
  const h = Math.round(7 + size * 4);
  // 真 2:1 等距主殿：V 字底边严格平行地皮斜边 + 2px 嵌入式基座
  putIsoBox(d, hw, h, 0, PALETTES.sandB[1]!, PALETTES.sandB[3]!, PALETTES.sandB[4]!, PALETTES.sandB[0]!);
  // 右受光墙上的等距拱形正门（沿 2:1 斜率紧贴墙脚）
  for (let x = 2; x <= 6; x++) {
    const by = -Math.floor(x * 0.5);
    for (let y = 0; y <= 3; y++) {
      if (y === 3 && (x === 2 || x === 6)) continue;
      put(d, x, by - y, hex('#4a301d'), 2);
    }
  }
  // 左阴影墙小窗点缀
  for (let x = -5; x <= -3; x++) {
    const by = -Math.floor(Math.abs(x) * 0.5);
    put(d, x, by - 3, hex('#5e3d24'), 2);
    put(d, x, by - 2, hex('#ffcf7a'), 3);
  }
  // 中央金色洋葱圆顶（坐落在等距菱形屋顶正中央）
  const roofMidY = -h - Math.floor(hw * 0.5);
  const dr = Math.round(4 + size * 3);
  for (let dy = -dr; dy <= 0; dy++) {
    for (let dx = -dr; dx <= dr; dx++) {
      if (dx * dx + dy * dy > dr * dr) continue;
      put(d, dx, roofMidY + dy, PALETTES.gold[dx - dy > 2 ? 4 : 2]!, 2);
    }
  }
  put(d, 0, roofMidY - dr - 1, hex('#fff0a0'), 3);
  // 左右两角等距宣礼小尖塔
  for (const sx of [-hw + 2, hw - 2]) {
    const cornerY = -h - Math.floor(Math.abs(sx) * 0.5);
    for (let y = 1; y <= 6; y++) {
      put(d, sx, cornerY - y, PALETTES.sandB[2]!, 2);
      put(d, sx + (sx < 0 ? 1 : -1), cornerY - y, PALETTES.sandB[3]!, 2);
    }
    put(d, sx, cornerY - 7, hex('#ffe27a'), 3);
  }
  d.glows.push({ x: 0, y: roofMidY - dr - 1, c: hex('#ffe27a') });
}

function genSandDune(d: DraftSprite, size: number): number {
  const w = Math.round(9 + size * 9), h = Math.round(4 + size * 5);
  for (let x = -w; x <= w; x++) {
    const ch = Math.round(Math.cos((x / w) * Math.PI * 0.5) * h);
    for (let y = 0; y <= ch; y++) put(d, x, -y, PALETTES.sandB[x > 0 ? 3 : 1]!, 2);
  }
  return w;
}

function genDesertSkull(d: DraftSprite): number {
  const b = hex('#f2eadc'), bd = hex('#cbbba0');
  for (let x = -3; x <= 3; x++) for (let y = -3; y <= 0; y++) put(d, x, y, x > 0 ? b : bd, 2);
  put(d, -1, -2, hex('#3a2a1e'), 2); put(d, 2, -2, hex('#3a2a1e'), 2);
  // 弯角
  put(d, -4, -3, b, 2); put(d, -5, -4, b, 2); put(d, -4, -5, b, 2);
  put(d, 4, -3, b, 2); put(d, 5, -4, b, 2); put(d, 4, -5, b, 2);
  return 5;
}

function genWindRock(d: DraftSprite, size: number): number {
  const h = Math.round(8 + size * 9);
  for (let y = 0; y <= h; y++) {
    const hw = y > h * 0.55 ? Math.round(4 + size * 3) : Math.round(2 + size * 1.5);
    for (let x = -hw; x <= hw; x++) put(d, x, -y, PALETTES.sandB[x > 1 ? 2 : 0]!, 2);
  }
  return 5;
}

function genGoldenSphinx(d: DraftSprite): void {
  for (let x = -8; x <= 7; x++) for (let y = 0; y <= 5; y++) put(d, x, -y, PALETTES.gold[x > 0 ? 3 : 1]!, 2);
  for (let x = 2; x <= 6; x++) for (let y = 6; y <= 11; y++) put(d, x, -y, PALETTES.gold[x > 4 ? 4 : 2]!, 2);
  put(d, 5, -9, hex('#5ce1e6'), 3);
  d.glows.push({ x: 5, y: -9, c: hex('#ffe47a') });
}

// ============ 5. 毒沼（《饥荒》风扭曲触手 + 冒泡毒水洼 + 炼金大锅） ============
function genTentacle(rng: () => number, d: DraftSprite, size: number, king = false): number {
  const count = king ? 3 : 1;
  const pal = [hex('#3b1e54'), hex('#5d3182'), hex('#8a4db8'), hex('#c285ed')];
  for (let k = 0; k < count; k++) {
    const ox = king ? (k - 1) * 7 : 0;
    const h = Math.round((12 + size * 16) * (k === 1 || !king ? 1 : 0.78));
    const phase = rng() * 6.28;
    for (let y = 0; y <= h; y++) {
      const t = y / h;
      const x = ox + Math.sin(t * 4.2 + phase) * (2.6 + size * 2);
      const w = Math.max(0.7, (1 - t * 0.75) * (2.1 + size * 1.2));
      for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) put(d, x + dx, -y, pal[dx > 0 ? 2 : 0]!, 1);
      // 《饥荒》特色小尖刺与淡紫吸盘
      if (y % 4 === 2 && y < h - 2) {
        put(d, x + Math.ceil(w) + 1, -y, pal[3]!, 1);
        put(d, x - Math.ceil(w) - 1, -y, hex('#a6f07a'), 3);
      }
    }
  }
  return 7;
}

function genToxicPool(d: DraftSprite, size: number): number {
  const rx = Math.round(6 + size * 8), ry = Math.round(rx * 0.45);
  for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
    put(d, dx, dy, (dx * dx + dy * dy < rx * rx * 0.3) ? hex('#a8f56c') : hex('#549e38'), 3);
  }
  // 冒出的毒泡
  put(d, -2, -2, hex('#d4ff9e'), 3); put(d, 3, -1, hex('#d4ff9e'), 3);
  d.glows.push({ x: 0, y: -1, c: hex('#8ce655') });
  return rx;
}

function genAlchemyCauldron(d: DraftSprite, size: number): void {
  const r = Math.round(5 + size * 3);
  for (let dy = -r; dy <= 0; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r) continue;
    put(d, dx, dy, PALETTES.basalt[dx > 1 ? 3 : 0]!, 2);
  }
  for (let x = -r + 1; x <= r - 1; x++) put(d, x, -r, hex('#9bf55b'), 3);
  put(d, -1, -r - 2, hex('#b8ff85'), 3); put(d, 2, -r - 3, hex('#b8ff85'), 3);
  d.glows.push({ x: 0, y: -r - 1, c: hex('#9bf55b') });
}

// ============ 6. 冰海（尖峰大冰山 / 浮冰 / 企鹅群 / 冰拱 / 独角鲸） ============
function genIceberg(d: DraftSprite, size: number): number {
  const h = Math.round(13 + size * 13), w = Math.round(9 + size * 8);
  for (let y = 0; y <= h; y++) {
    const t = y / h;
    const hwL = Math.round(w * (1 - t * 0.85));
    const hwR = Math.round(w * (1 - t * 0.65));
    for (let x = -hwL; x <= hwR; x++) {
      const c = x > 0 ? PALETTES.iceCrys[y > h * 0.5 ? 4 : 3]! : PALETTES.iceCrys[y > h * 0.5 ? 2 : 1]!;
      put(d, x, -y, c, 2);
    }
  }
  return w;
}

function genIceFloe(d: DraftSprite, size: number): number {
  const rx = Math.round(6 + size * 7), ry = Math.round(rx * 0.45);
  for (let dy = -ry; dy <= ry + 2; dy++) for (let dx = -rx; dx <= rx; dx++) {
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1.05) continue;
    put(d, dx, dy, dy > 0 ? PALETTES.iceCrys[1]! : PALETTES.iceCrys[dx > 0 ? 4 : 3]!, 2);
  }
  return rx;
}

function genPenguins(d: DraftSprite): number {
  for (const ox of [-4, 1, 5]) {
    for (let y = 0; y <= 4; y++) { put(d, ox, -y, hex('#1f2937'), 2); put(d, ox + 1, -y, y < 3 ? hex('#f8fafc') : hex('#1f2937'), 2); }
    put(d, ox + 2, -4, hex('#fb923c'), 2); // 小橙嘴
  }
  return 6;
}

function genIceArch(d: DraftSprite, size: number): void {
  const rx = Math.round(9 + size * 6), h = Math.round(11 + size * 7);
  for (let x = -rx; x <= rx; x++) for (let y = 0; y <= h; y++) {
    const hole = Math.abs(x) < rx * 0.48 && y < h * 0.62;
    const outer = (x * x) / (rx * rx) + (y * y) / (h * h * 1.1) <= 1;
    if (!outer || hole) continue;
    put(d, x, -y, PALETTES.iceCrys[x > 0 ? 4 : 2]!, 2);
  }
  d.glows.push({ x: 0, y: -h, c: hex('#a8f0ff') });
}

function genNarwhal(d: DraftSprite): void {
  const c = [hex('#4a7491'), hex('#7ba8c7'), hex('#c2e2f5')];
  for (let x = -7; x <= 5; x++) for (let y = -4; y <= 0; y++) put(d, x, y, c[y < -2 ? 2 : 1]!, 2);
  // 标志性螺旋长角！
  for (let k = 1; k <= 9; k++) put(d, 5 + k, -2 - Math.round(k * 0.35), k % 2 === 0 ? hex('#fff8dc') : hex('#e6d5a3'), 3);
  d.glows.push({ x: 12, y: -5, c: hex('#fff8dc') });
}

// ============ 7. 液态星光（星环浑天仪 / 悬浮星碑 / 星光拱门 / 星海巨水母） ============
function genOrrery(d: DraftSprite, size: number): void {
  const cy = -Math.round(12 + size * 8), r = Math.round(6 + size * 4);
  // 底座
  for (let x = -5; x <= 5; x++) put(d, x, 0, PALETTES.silverB[1]!, 2);
  for (let y = 1; y <= 5; y++) put(d, 0, -y, PALETTES.silverB[2]!, 2);
  // 倾斜发光星环
  for (let a = 0; a < 36; a++) {
    const th = (a / 36) * Math.PI * 2;
    put(d, Math.cos(th) * r * 1.3, cy + Math.sin(th) * r * 0.45, PALETTES.starLeaf[3]!, 3);
    put(d, Math.cos(th) * r * 0.55, cy + Math.sin(th) * r * 1.1, PALETTES.starLeaf[4]!, 3);
  }
  // 发光核心
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (dx * dx + dy * dy <= 4) put(d, dx, cy + dy, hex('#ffffff'), 3);
  d.glows.push({ x: 0, y: cy, c: hex('#b2ccff') });
}

function genFloatingMonolith(d: DraftSprite, size: number): number {
  const h = Math.round(9 + size * 9);
  for (let y = 4; y <= 4 + h; y++) {
    const hw = y > 4 + h - 2 ? 1 : 2;
    for (let x = -hw; x <= hw; x++) put(d, x, -y, PALETTES.starLeaf[x > 0 ? 4 : 1]!, 3);
  }
  d.glows.push({ x: 0, y: -4 - Math.round(h / 2), c: hex('#9bb8ff') });
  return 5;
}

// ============ 8. 通用建筑与小物件（仅归属对应地形） ============
function genPalm(rng: () => number, d: DraftSprite, size: number): number {
  const Ht = 14 + size * 28, curve = (rng() < 0.5 ? -1 : 1) * (3 + size * 6);
  for (let s = 0; s <= 18; s++) { const t = s / 18; put(d, curve * t * t, -Ht * t, PALETTES.bark[s % 2 === 0 ? 2 : 1]!, 2); put(d, curve * t * t + 1, -Ht * t, PALETTES.bark[3]!, 2); }
  for (let f = 0; f < 5; f++) { const a = -Math.PI + f * 0.78 + 0.15, len = 5 + size * 9; for (let k = 0; k < len; k++) { const fx = curve + Math.cos(a) * k, fy = -Ht + Math.sin(a) * k * 0.55 + k * k * 0.06; put(d, fx, fy, PALETTES.palm[k > len * 0.6 ? 4 : 2]!, 1); put(d, fx, fy + 1, PALETTES.palm[1]!, 1); } }
  return 8;
}

function genSailboat(d: DraftSprite, size: number): number {
  const w = Math.round(6 + size * 6);
  for (let dx = -w; dx <= w; dx++) { put(d, dx, 0, PALETTES.wood[1]!, 2); if (Math.abs(dx) <= w - 1) put(d, dx, -1, PALETTES.wood[2]!, 2); }
  const mh = Math.round(9 + size * 9);
  for (let y = 1; y <= mh; y++) put(d, 0, -y, PALETTES.bark[2]!, 2);
  for (let y = 3; y <= mh - 1; y++) { const sw = Math.max(1, Math.round((1 - (y - 3) / (mh - 3)) * (4 + size * 5))); for (let dx = 1; dx <= sw; dx++) put(d, dx, -y, PALETTES.whiteW[dx > sw * 0.5 ? 3 : 2]!, 1); }
  put(d, 0, -mh - 1, PALETTES.wallL[2]!, 1); put(d, 1, -mh - 1, PALETTES.wallL[3]!, 1);
  return w;
}

function genBuoy(d: DraftSprite): number {
  for (let dx = -2; dx <= 2; dx++) put(d, dx, 0, PALETTES.wallL[dx > 0 ? 3 : 1]!, 2);
  for (let y = 1; y <= 4; y++) put(d, 0, -y, PALETTES.whiteW[2]!, 2);
  put(d, 0, -5, hex('#ffe47a'), 3); d.glows.push({ x: 0, y: -5, c: hex('#ffe47a') });
  return 4;
}

function genLighthouse(d: DraftSprite, size: number): void {
  const h = Math.round(18 + size * 13);
  for (let x = -6; x <= 6; x++) for (let y = 0; y <= 2; y++) put(d, x, -y, PALETTES.stone[x > 0 ? 2 : 0]!, 2);
  for (let y = 3; y <= h; y++) {
    const hw = Math.max(2, Math.round(4.5 - (y / h) * 2.2));
    const stripe = (y >> 2) % 2 === 1;
    for (let x = -hw; x <= hw; x++) put(d, x, -y, (stripe ? PALETTES.wallL : PALETTES.whiteW)[x > 0 ? 3 : 1]!, 2);
  }
  for (let x = -2; x <= 2; x++) for (let y = h + 1; y <= h + 4; y++) put(d, x, -y, hex('#fff099'), 3);
  for (let x = -3; x <= 3; x++) put(d, x, -h - 5, PALETTES.wallL[1]!, 2);
  d.glows.push({ x: 0, y: -h - 2, c: hex('#fff099'), isBeacon: true });
}

function genCrystal(d: DraftSprite, size: number, pal: RGB[], glow = false): number {
  const n = 2 + Math.round(size * 3), tag = glow ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const bx = (i - (n - 1) / 2) * (2 + size * 2.5), h = 6 + size * 17 * (i === Math.floor(n / 2) ? 1 : 0.65), tilt = (i - (n - 1) / 2) * 1.4;
    for (let y = 0; y < h; y++) { const w = Math.max(0.5, (1 - y / h) * (1.5 + size * 2)); for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) put(d, bx + tilt * (y / h) + dx, -y, pal[dx > 0 ? 4 : y > h * 0.6 ? 3 : 1]!, tag); }
  }
  if (glow) d.glows.push({ x: 0, y: -Math.round(6 + size * 10), c: pal[4]! });
  return 8;
}

function genGiantShroom(rng: () => number, d: DraftSprite, size: number): number {
  const h = 6 + size * 16, rx = 4 + size * 9, ry = 3 + size * 5;
  thickLine(d, 0, 0, (rng() - 0.5) * 3, -h, 1.2 + size * 1.4, PALETTES.whiteW);
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry * 0.4); dy++) for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
    const spot = valueNoise2(dx, dy, 11) > 0.88;
    put(d, dx, -h + dy, spot ? PALETTES.shroom[4]! : PALETTES.shroom[dx - dy > 1 ? 3 : dx < -rx * 0.4 ? 0 : 2]!, spot ? 3 : 1);
  }
  d.glows.push({ x: 0, y: -Math.round(h), c: PALETTES.shroom[4]! });
  return rx;
}

function genCactus(d: DraftSprite, size: number): number {
  const h = 7 + size * 17; thickLine(d, 0, 0, 0, -h, 1.5 + size * 1.3, PALETTES.cactus);
  if (size > 0.3) { const ay = -h * 0.5; thickLine(d, 0, ay, -3 - size * 3, ay, 1 + size * 0.8, PALETTES.cactus); thickLine(d, -3 - size * 3, ay, -3 - size * 3, ay - 3 - size * 5, 1 + size * 0.8, PALETTES.cactus); }
  if (size > 0.55) { const ay = -h * 0.65; thickLine(d, 0, ay, 3 + size * 3, ay, 1 + size * 0.8, PALETTES.cactus); thickLine(d, 3 + size * 3, ay, 3 + size * 3, ay - 3 - size * 4, 1 + size * 0.8, PALETTES.cactus); }
  return 6;
}

function genHut(d: DraftSprite, size: number, style: 'beachHut' | 'stiltHouse' | 'teahouse' | 'pagoda' | 'igloo'): void {
  if (style === 'igloo') {
    const rx = 6 + size * 5, ry = 5 + size * 4;
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      const baseY = -Math.floor(Math.abs(dx) * 0.25);
      // 嵌入式雪基
      put(d, dx, baseY + 1, PALETTES.whiteW[1]!, 2);
      for (let dy = -Math.ceil(ry); dy <= 0; dy++) {
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
        put(d, dx, baseY + dy, PALETTES.whiteW[dx - dy > 2 ? 3 : 2]!, 2);
      }
    }
    for (let x = 0; x <= 3; x++) for (let y = -3; y <= 0; y++) put(d, x, y - Math.floor(x * 0.25), hex('#ffd27a'), 3);
    d.glows.push({ x: 1, y: -2, c: hex('#ffd27a') });
    return;
  }
  if (style === 'teahouse' || style === 'pagoda') {
    const tiers = style === 'pagoda' ? 3 : 1;
    let base = 0;
    let hw = Math.round(6 + size * 4);
    for (let t = 0; t < tiers; t++) {
      const h = Math.round(5 + size * 2.5);
      putIsoBox(d, hw, h, -base, PALETTES.wallL[1]!, PALETTES.wallL[3]!, PALETTES.roofL[2]!, t === 0 ? PALETTES.stone[1]! : undefined);
      // 暖光窗（沿右侧受光墙）
      for (let x = 1; x <= Math.min(3, hw - 1); x++) {
        const by = -base - Math.floor(x * 0.5);
        for (let y = 1; y <= Math.max(2, h - 2); y++) put(d, x, by - y, hex('#ffcf7a'), 3);
      }
      // 等距飞檐屋顶
      const eaveHw = hw + 2;
      for (let x = -eaveHw; x <= eaveHw; x++) {
        const ey = -base - h - Math.floor(Math.abs(x) * 0.5);
        const lift = Math.abs(x) >= eaveHw - 1 ? 1 : 0;
        put(d, x, ey - lift, PALETTES.roofL[x >= 0 ? 3 : 1]!, 2);
        put(d, x, ey - 1 - lift, PALETTES.roofL[x >= 0 ? 2 : 0]!, 2);
      }
      for (const lx of [-eaveHw + 1, eaveHw - 1]) {
        const ly = -base - h - Math.floor(Math.abs(lx) * 0.5);
        put(d, lx, ly + 1, hex('#ff5a3a'), 3);
        put(d, lx, ly + 2, hex('#ffd27a'), 3);
        d.glows.push({ x: lx, y: ly + 2, c: hex('#ff9d5c') });
      }
      base += h + 3;
      hw = Math.max(3, Math.round(hw * 0.78));
    }
    return;
  }
  const lift = style === 'stiltHouse' ? 4 : 0;
  const hw = Math.round(5 + size * 4);
  const h = Math.round(5 + size * 3);
  if (lift > 0) {
    for (const sx of [-hw + 1, 0, hw - 1]) {
      const by = -Math.floor(Math.abs(sx) * 0.5);
      for (let y = -1; y <= lift; y++) put(d, sx, by - y, PALETTES.bark[sx >= 0 ? 2 : 1]!, 2);
    }
  }
  const rPal = style === 'beachHut' ? PALETTES.sandB : PALETTES.roofF;
  putIsoBox(d, hw, h, -lift, PALETTES.wood[1]!, PALETTES.wood[3]!, rPal[2]!, lift === 0 ? PALETTES.wood[0]! : undefined);
  // 2:1 等距尖顶草棚/坡屋顶
  const rh = Math.round(3 + size * 3);
  for (let y = 0; y <= rh; y++) {
    const span = Math.max(0, hw + 1 - Math.round((y * (hw + 1)) / Math.max(1, rh)));
    for (let x = -span; x <= span; x++) {
      const ry = -lift - h - y - Math.floor(Math.abs(x) * 0.5);
      put(d, x, ry, rPal[x >= 0 ? 3 : 1]!, 2);
    }
  }
  for (let x = 1; x <= Math.min(3, hw - 1); x++) {
    const by = -lift - Math.floor(x * 0.5);
    for (let y = 1; y <= 3; y++) put(d, x, by - y, hex('#ffd27a'), 3);
  }
  d.glows.push({ x: 2, y: -lift - 3, c: hex('#ffd27a') });
}

function genBeachUmbrella(d: DraftSprite): number {
  for (let y = 0; y <= 7; y++) put(d, 0, -y, PALETTES.wood[2]!, 2);
  for (let x = -5; x <= 5; x++) put(d, x, -8 + Math.floor(Math.abs(x) / 3), Math.abs(x) % 2 === 0 ? PALETTES.wallL[3]! : PALETTES.whiteW[3]!, 2);
  return 5;
}

function genGiantTurtle(d: DraftSprite, size: number): void {
  // 独立稀有彩蛋：真正的像素巨型海龟（墨绿龟壳 + 金黄壳边 + 四肢划水 + 小脑袋）
  const shellD = hex('#244f2c'), shellM = hex('#397542'), shellL = hex('#58a35c'), rim = hex('#d9b86c'), skin = hex('#6eb874');
  const rx = Math.round(7 + size * 3), ry = Math.round(5 + size * 2);
  // 周围白浪
  for (let dy = -ry - 1; dy <= ry + 1; dy++) for (let dx = -rx - 1; dx <= rx + 1; dx++) {
    const dist = (dx * dx) / ((rx + 1) * (rx + 1)) + (dy * dy) / ((ry + 1) * (ry + 1));
    if (dist > 0.85 && dist <= 1.05) put(d, dx, dy, hex('#dcf5ff'), 2);
  }
  // 龟壳
  for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
    const dist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    if (dist > 1) continue;
    if (dist > 0.78) put(d, dx, dy - 1, rim, 2);
    else {
      const hexPat = ((Math.abs(dx) + Math.abs(dy) * 2) % 4) === 0;
      put(d, dx, dy - 2, hexPat ? shellD : dx - dy > 1 ? shellL : shellM, 2);
    }
  }
  // 四肢脚蹼与前伸龟头
  for (const [fx, fy] of [[-rx - 1, -2], [-rx - 2, -3], [rx - 2, -ry - 1], [rx - 1, ry + 1], [-rx + 1, ry + 1]]) {
    put(d, fx, fy, skin, 2); put(d, fx + 1, fy, skin, 2);
  }
  for (let dx = rx; dx <= rx + 4; dx++) for (let dy = -2; dy <= 0; dy++) put(d, dx, dy - 1, skin, 2);
  put(d, rx + 3, -2, hex('#18181b'), 2); // 小眼睛
}

function genAstralJelly(d: DraftSprite, size: number): void {
  // 独立稀有彩蛋：漂浮星海巨水母
  const r = Math.round(6 + size * 3), cy = -15;
  for (let dy = -r; dy <= 1; dy++) for (let dx = -r; dx <= r; dx++) {
    if ((dx * dx) / (r * r) + (dy * dy) / (r * r * 0.8) > 1) continue;
    put(d, dx, cy + dy, dy < -r * 0.4 ? hex('#eef6ff') : dx > 0 ? hex('#b8ccff') : hex('#7c9bf0'), 3);
  }
  for (let k = -4; k <= 4; k += 2) {
    for (let y = 2; y <= 11; y++) put(d, k + Math.round(Math.sin(y * 0.7 + k) * 1.1), cy + y, y % 2 === 0 ? hex('#d4e4ff') : hex('#8aa8f5'), 3);
  }
  d.glows.push({ x: 0, y: cy - 2, c: hex('#b8ccff') });
}

function genBigTreeIsland(rng: () => number, d: DraftSprite, size: number): number {
  // 巨大不规则海心岛 + 岛上长出 1~2 棵棕榈或海岛树，层次自然不突兀
  const r = genIrregularIsland(rng, d, Math.max(0.95, size * 1.25));
  const palmDraft: DraftSprite = { map: new Map(), glows: [] };
  genPalm(rng, palmDraft, 0.55 + size * 0.35);
  for (const p of palmDraft.map.values()) put(d, p.x - 2, p.y - 2, p.c, p.tag);
  if (size > 0.6) {
    const bushDraft: DraftSprite = { map: new Map(), glows: [] };
    genBush(rng, bushDraft, 0.45, PALETTES.bush);
    for (const p of bushDraft.map.values()) put(d, p.x + 5, p.y - 1, p.c, p.tag);
  }
  return r;
}

function genObsidianArch(d: DraftSprite, size: number): void {
  const rx = Math.round(9 + size * 6), h = Math.round(10 + size * 7);
  for (let x = -rx; x <= rx; x++) for (let y = 0; y <= h; y++) {
    const hole = Math.abs(x) < rx * 0.48 && y < h * 0.58;
    const outer = (x * x) / (rx * rx) + (y * y) / (h * h * 1.1) <= 1;
    if (!outer || hole) continue;
    put(d, x, -y, PALETTES.obsidian[x > 2 ? 3 : y > h * 0.65 ? 2 : 0]!, 2);
  }
  put(d, 0, -h, hex('#d1b5ff'), 3);
  d.glows.push({ x: 0, y: -h, c: hex('#b48cff') });
}

function genSulfurVent(d: DraftSprite, size: number): number {
  const w = Math.round(4 + size * 4), h = Math.round(4 + size * 5);
  for (let y = 0; y <= h; y++) {
    const hw = Math.max(2, Math.round(w * (1 - (y / h) * 0.5)));
    for (let x = -hw; x <= hw; x++) put(d, x, -y, y === h ? hex('#e6d94c') : PALETTES.basalt[x > 0 ? 2 : 0]!, y === h ? 3 : 2);
  }
  // 升腾硫磺黄烟
  for (let y = 1; y <= 6; y++) put(d, Math.round(Math.sin(y) * 1.5), -h - y, hex('#f0e68c'), 3);
  return w;
}

function genMagmaPool(d: DraftSprite, size: number): number {
  const rx = Math.round(6 + size * 7), ry = Math.round(rx * 0.45);
  for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
    const dist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    if (dist > 1.15) continue;
    if (dist > 0.88) put(d, dx, dy, PALETTES.basalt[1]!, 2);
    else put(d, dx, dy, dist < 0.35 ? hex('#fff099') : hex('#f56b22'), 3);
  }
  d.glows.push({ x: 0, y: 0, c: hex('#ff8a3d') });
  return rx;
}

function genCamelCaravan(d: DraftSprite): number {
  const c = PALETTES.sandB;
  for (const ox of [-6, 4]) {
    for (let x = -2; x <= 2; x++) for (let y = -4; y <= -2; y++) put(d, ox + x, y, c[x > 0 ? 2 : 1]!, 2);
    put(d, ox, -5, c[2]!, 2); // 驼峰
    put(d, ox - 2, -1, c[0]!, 2); put(d, ox - 2, 0, c[0]!, 2);
    put(d, ox + 2, -1, c[1]!, 2); put(d, ox + 2, 0, c[1]!, 2);
    put(d, ox + 3, -4, c[2]!, 2); put(d, ox + 4, -5, c[3]!, 2); // 驼颈与头
  }
  return 9;
}

function genSandCastle(d: DraftSprite, size: number): void {
  const hw = Math.round(7 + size * 5);
  const h = Math.round(6 + size * 4);
  putIsoBox(d, hw, h, 0, PALETTES.sandB[1]!, PALETTES.sandB[3]!, PALETTES.sandB[4]!, PALETTES.sandB[0]!);
  // 2:1 等距城垛
  for (let x = -hw; x <= hw; x += 2) {
    const ty = -h - Math.floor(Math.abs(x) * 0.5) - 1;
    put(d, x, ty, PALETTES.sandB[x >= 0 ? 3 : 1]!, 2);
  }
  for (let x = 2; x <= 4; x++) {
    const by = -Math.floor(x * 0.5);
    for (let y = 0; y <= 3; y++) put(d, x, by - y, hex('#593e24'), 2);
  }
}

function genSandstoneArch(d: DraftSprite, size: number): void {
  const rx = Math.round(8 + size * 5), h = Math.round(8 + size * 5);
  for (let x = -rx; x <= rx; x++) {
    const baseY = -Math.floor(Math.abs(x) * 0.35);
    for (let y = 0; y <= h; y++) {
      const hole = Math.abs(x) < rx * 0.48 && y < h * 0.58;
      const outer = (x * x) / (rx * rx) + (y * y) / (h * h * 1.1) <= 1;
      if (!outer || hole) continue;
      put(d, x, baseY - y, PALETTES.maple[x >= 0 ? 3 : 1]!, 2);
    }
    if (Math.abs(x) >= rx * 0.48) put(d, x, baseY + 1, PALETTES.maple[0]!, 2);
  }
}

function genSunDial(d: DraftSprite): number {
  for (let x = -5; x <= 5; x++) for (let y = -1; y <= 1; y++) put(d, x, y, PALETTES.sandB[x > 0 ? 3 : 1]!, 2);
  for (let y = 1; y <= 5; y++) put(d, Math.round(y * 0.4), -y, PALETTES.gold[3]!, 3);
  return 5;
}

function genPolarBear(d: DraftSprite): number {
  const w = PALETTES.whiteW;
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= -1; y++) put(d, x, y, w[y < -2 ? 3 : 2]!, 2);
  put(d, -3, 0, w[1]!, 2); put(d, 3, 0, w[2]!, 2);
  put(d, 5, -3, w[3]!, 2); put(d, 5, -2, hex('#18181b'), 2); // 黑鼻子
  return 6;
}

function genFrozenShip(d: DraftSprite, size: number): void {
  const w = Math.round(8 + size * 6);
  // 倾斜冰封船体
  for (let x = -w; x <= w; x++) {
    const tilt = Math.round(x * 0.15);
    put(d, x, tilt, PALETTES.wood[0]!, 2);
    put(d, x, tilt - 1, PALETTES.wood[1]!, 2);
    put(d, x, tilt - 2, PALETTES.iceCrys[3]!, 2); // 覆冰
  }
  for (let y = 1; y <= 11; y++) put(d, -1, -y, PALETTES.wood[1]!, 2);
  for (let x = -5; x <= 4; x++) put(d, x, -7, PALETTES.iceCrys[4]!, 2); // 结冰帆桁
}

function genGlacierWall(d: DraftSprite, size: number): void {
  const w = Math.round(10 + size * 7), h = Math.round(10 + size * 8);
  for (let x = -w; x <= w; x++) {
    const stepH = Math.round(h * (0.55 + 0.45 * Math.cos((x / w) * 1.4)));
    for (let y = 0; y <= stepH; y++) {
      put(d, x, -y, PALETTES.iceCrys[y > stepH - 2 ? 4 : x > 1 ? 3 : 1]!, 2);
    }
  }
}

function genTuft(rng: () => number, d: DraftSprite, kind: string): void {
  if (kind === 'flower') { const c = [PALETTES.sakura[3]!, PALETTES.maple[4]!, hex('#ffffff'), hex('#c8b6ff')][Math.floor(rng() * 4)]!; for (let i = 0; i < 2; i++) { put(d, i * 2 - 1, -1, PALETTES.oak[2]!, 2); put(d, i * 2 - 1, -2, c, 2); } }
  else if (kind === 'mushroom') { put(d, 0, -1, hex('#efe6d6'), 2); for (let x = -1; x <= 1; x++) put(d, x, -2, hex('#d95b43'), 2); }
  else if (kind === 'seaFoam' || kind === 'ripple') { for (let x = -2; x <= 2; x++) put(d, x, 0, hex('#d8f4ff'), 2); }
  else if (kind === 'shell') { put(d, 0, 0, hex('#ffe4d4'), 2); put(d, 1, 0, hex('#f7c6b0'), 2); put(d, 0, -1, hex('#fff5ee'), 2); }
  else if (kind === 'bubble' || kind === 'starDust' || kind === 'emberRock') { const c = kind === 'bubble' ? hex('#b8f5a8') : kind === 'starDust' ? hex('#d4e4ff') : hex('#ff8a3d'); put(d, 0, -1, c, 3); put(d, 1, 0, c, 3); }
  else if (kind === 'iceShard' || kind === 'miniCrystal') { const c = kind === 'iceShard' ? PALETTES.iceCrys[4]! : PALETTES.starLeaf[4]!; put(d, 0, -1, c, 3); put(d, 0, -2, c, 3); }
  else if (kind === 'pebble' || kind === 'ashTuft') { put(d, 0, 0, PALETTES.stone[1]!, 2); put(d, 1, 0, PALETTES.stone[2]!, 2); }
  else { for (let i = -1; i <= 1; i++) { put(d, i, -1, PALETTES.oak[2]!, 1); if (rng() < 0.5) put(d, i, -2, PALETTES.oak[3]!, 1); } }
}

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
  const sz = slot.currentSize;

  if (slot.role === 'tuft') {
    kind = 'tuft';
    genTuft(rng, draft, slot.species);
  } else {
    switch (slot.species) {
      // 陆地
      case 'oak': crownR = genBranchTree(rng, draft, sz, PALETTES.oak); break;
      case 'sakura': crownR = genBranchTree(rng, draft, sz, PALETTES.sakura); break;
      case 'maple': crownR = genBranchTree(rng, draft, sz, PALETTES.maple); break;
      case 'goldenTree': crownR = genBranchTree(rng, draft, sz, PALETTES.gold); break;
      case 'ancient': crownR = genBranchTree(rng, draft, 1.05, PALETTES.oak); break;
      case 'pine': crownR = genPineTree(rng, draft, sz, PALETTES.pine); break;
      case 'bush': crownR = genBush(rng, draft, sz, PALETTES.bush); break;
      case 'tea': crownR = genBush(rng, draft, sz, PALETTES.tea); break;
      case 'standingStone': kind = 'building'; genStandingStone(draft, sz); break;
      case 'stoneLantern': kind = 'building'; genStoneLantern(draft); break;
      case 'windmill': kind = 'building'; genWindmill(draft, sz); break;
      case 'teahouse': kind = 'building'; genHut(draft, sz, 'teahouse'); break;
      case 'pagoda': kind = 'building'; genHut(draft, sz, 'pagoda'); break;
      case 'whiteDeer': kind = 'building'; genWhiteDeer(draft); break;
      // 滨海 & 纯水域
      case 'palm': crownR = genPalm(rng, draft, sz); break;
      case 'beachHut': kind = 'building'; genHut(draft, sz, 'beachHut'); break;
      case 'beachUmbrella': kind = 'building'; crownR = genBeachUmbrella(draft); break;
      case 'coastalRock': case 'reefRock': kind = 'building'; crownR = genReefRock(rng, draft, sz); break;
      case 'irregularIsland': kind = 'building'; crownR = genIrregularIsland(rng, draft, sz); break;
      case 'bigTreeIsland': kind = 'plant'; crownR = genBigTreeIsland(rng, draft, sz); break;
      case 'seaArch': kind = 'building'; genSeaArch(draft, sz); break;
      case 'sailboat': crownR = genSailboat(draft, sz); break;
      case 'buoy': kind = 'building'; crownR = genBuoy(draft); break;
      case 'lighthouse': kind = 'building'; genLighthouse(draft, sz); break;
      case 'giantSquid': crownR = 10; genGiantSquid(draft, sz); break;
      case 'giantWhale': kind = 'building'; genGiantWhale(draft, sz); break;
      case 'giantTurtle': kind = 'building'; genGiantTurtle(draft, sz); break;
      case 'treasureReef': kind = 'building'; genGoldOreRock(draft, sz); break;
      // 岩浆
      case 'obsidian': kind = 'building'; crownR = genCrystal(draft, sz, PALETTES.obsidian, false); break;
      case 'fireCrystal': kind = 'building'; crownR = genCrystal(draft, sz, PALETTES.fireLeaf, true); break;
      case 'goldOreRock': kind = 'building'; crownR = genGoldOreRock(draft, sz); break;
      case 'basaltSpire': kind = 'building'; crownR = genBasaltSpire(draft, sz); break;
      case 'obsidianArch': kind = 'building'; genObsidianArch(draft, sz); break;
      case 'sulfurVent': kind = 'building'; crownR = genSulfurVent(draft, sz); break;
      case 'magmaPool': kind = 'building'; crownR = genMagmaPool(draft, sz); break;
      case 'lavaGeyser': kind = 'building'; crownR = genLavaGeyser(draft, sz); break;
      case 'volcanoMount': kind = 'building'; genVolcanoMount(draft, sz); break;
      case 'eruptionPillar': case 'superVolcano': kind = 'building'; genEruptionPillar(draft, sz); break;
      case 'magmaColossus': kind = 'building'; genMagmaColossus(draft, sz); break;
      // 沙漠
      case 'cactus': kind = 'building'; crownR = genCactus(draft, sz); break;
      case 'sandDune': kind = 'building'; crownR = genSandDune(draft, sz); break;
      case 'desertSkull': kind = 'building'; crownR = genDesertSkull(draft); break;
      case 'windRock': kind = 'building'; crownR = genWindRock(draft, sz); break;
      case 'camelCaravan': kind = 'building'; crownR = genCamelCaravan(draft); break;
      case 'sandCastle': kind = 'building'; genSandCastle(draft, sz); break;
      case 'sandstoneArch': kind = 'building'; genSandstoneArch(draft, sz); break;
      case 'sunDial': kind = 'building'; crownR = genSunDial(draft); break;
      case 'pyramid': kind = 'building'; genPyramid(draft, sz); break;
      case 'desertPalace': kind = 'building'; genDesertPalace(draft, sz); break;
      case 'goldenSphinx': case 'sunObelisk': kind = 'building'; genGoldenSphinx(draft); break;
      // 毒沼
      case 'tentacle': crownR = genTentacle(rng, draft, sz, false); break;
      case 'tentacleKing': crownR = genTentacle(rng, draft, sz, true); break;
      case 'toxicPool': kind = 'building'; crownR = genToxicPool(draft, sz); break;
      case 'giantShroom': case 'luminousSpore': crownR = genGiantShroom(rng, draft, sz); break;
      case 'deadTree': crownR = genBranchTree(rng, draft, sz, PALETTES.shroom, PALETTES.charBark, true); break;
      case 'stiltHouse': kind = 'building'; genHut(draft, sz, 'stiltHouse'); break;
      case 'alchemyCauldron': kind = 'building'; genAlchemyCauldron(draft, sz); break;
      // 冰海
      case 'iceberg': kind = 'building'; crownR = genIceberg(draft, sz); break;
      case 'iceFloe': kind = 'building'; crownR = genIceFloe(draft, sz); break;
      case 'iceCrystal': case 'iceSpire': case 'auroraCrown': kind = 'building'; crownR = genCrystal(draft, sz, PALETTES.iceCrys, true); break;
      case 'penguins': kind = 'building'; crownR = genPenguins(draft); break;
      case 'polarBear': kind = 'building'; crownR = genPolarBear(draft); break;
      case 'frozenShip': kind = 'building'; genFrozenShip(draft, sz); break;
      case 'glacierWall': kind = 'building'; genGlacierWall(draft, sz); break;
      case 'igloo': kind = 'building'; genHut(draft, sz, 'igloo'); break;
      case 'iceArch': kind = 'building'; genIceArch(draft, sz); break;
      case 'narwhal': kind = 'building'; genNarwhal(draft); break;
      // 液态星光
      case 'starCrystal': kind = 'building'; crownR = genCrystal(draft, sz, PALETTES.starLeaf, true); break;
      case 'floatingMonolith': kind = 'building'; crownR = genFloatingMonolith(draft, sz); break;
      case 'starVine': crownR = genBush(rng, draft, sz, PALETTES.starLeaf); break;
      case 'starArch': kind = 'building'; genIceArch(draft, sz); break;
      case 'orrery': case 'galaxyRing': kind = 'building'; genOrrery(draft, sz); break;
      case 'astralJelly': kind = 'building'; genAstralJelly(draft, sz); break;
      default: crownR = genBush(rng, draft, sz, PALETTES.bush); break;
    }
  }

  const arr = [...draft.map.values()];
  let minY = 0;
  for (const p of arr) if (p.y < minY) minY = p.y;
  const hgt = Math.max(1, -minY);
  let cx = 0, cy = 0, nl = 0;
  for (const p of arr) if (p.tag === 1) { cx += p.x; cy += p.y; nl++; }
  const fcx = nl ? cx / nl : 0, fcy = nl ? cy / nl : -hgt / 2;
  let maxD = 1;
  for (const p of arr) if (p.tag === 1) maxD = Math.max(maxD, Math.hypot(p.x - fcx, p.y - fcy));

  const n = arr.length;
  const px = new Int16Array(n), py = new Int16Array(n), col = new Uint32Array(n), hf = new Float32Array(n);
  const leaf = new Uint8Array(n), alive = new Uint8Array(n).fill(1), edge = new Uint8Array(n);
  arr.forEach((p, i) => {
    px[i] = p.x; py[i] = p.y;
    col[i] = pack(p.tag === 3 ? p.c : ambTone(p.c));
    hf[i] = Math.pow(Math.max(0, -p.y) / hgt, 1.5);
    leaf[i] = p.tag === 1 ? 1 : 0;
    if (p.tag === 1 && (!draft.map.has(`${p.x + 1},${p.y}`) || !draft.map.has(`${p.x - 1},${p.y}`) || !draft.map.has(`${p.x},${p.y - 1}`))) edge[i] = 1;
  });

  const SHEDDABLE_TREES = new Set([
    'oak', 'sakura', 'maple', 'pine', 'bush', 'tea', 'palm', 'goldenTree', 'ancient', 'bigTreeIsland',
  ]);
  const regrowAt = new Float32Array(n);

  return {
    bx, by, depth, kind, species: slot.species,
    sheddable: SHEDDABLE_TREES.has(slot.species),
    flex: kind === 'plant' ? 0.35 + crownR * 0.05 : 0,
    shakePos: 0, shakeVel: 0, shakes: 0,
    jumpY: 0, jumpVel: 0, lightOn: true,
    cx: fcx, cy: fcy, maxD, height: hgt, n, px, py, col, hf, leaf, alive, regrowAt, edge, glows: draft.glows,
  };
}
