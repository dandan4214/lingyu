/**
 * FNV-1a 32-bit 确定性字符串哈希
 */
export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 确定性伪随机数生成器，返回 [0, 1)
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function valueNoise2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export function valueNoise3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.19) * 43758.5453;
  return n - Math.floor(n);
}

export function smoothNoise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = valueNoise2(xi, yi, seed);
  const b = valueNoise2(xi + 1, yi, seed);
  const c = valueNoise2(xi, yi + 1, seed);
  const d = valueNoise2(xi + 1, yi + 1, seed);
  const x0 = a + (b - a) * u;
  const x1 = c + (d - c) * u;
  return x0 + (x1 - x0) * v;
}

export function fbm2(x: number, y: number, seed: number): number {
  return (
    smoothNoise2(x, y, seed) * 0.54 +
    smoothNoise2(x * 2.1, y * 2.1, seed + 11) * 0.3 +
    smoothNoise2(x * 4.3, y * 4.3, seed + 23) * 0.16
  );
}

/**
 * 域扭曲分形噪声（Domain-warped fBm），用于有机岩浆河道、水体焦散与云雾
 */
export function warpedFbm2(x: number, y: number, seed: number): number {
  const qx = fbm2(x, y, seed);
  const qy = fbm2(x + 5.2, y + 1.3, seed + 31);
  return fbm2(x + 2.2 * qx, y + 2.2 * qy, seed + 67);
}

export function fbm3(x: number, y: number, z: number, seed: number): number {
  let v = 0;
  let amp = 0.5;
  let f = 1.6;
  for (let i = 0; i < 3; i++) {
    const xi = Math.floor(x * f);
    const yi = Math.floor(y * f);
    const zi = Math.floor(z * f);
    const xf = x * f - xi;
    const yf = y * f - yi;
    const zf = z * f - zi;
    const u = xf * xf * (3 - 2 * xf);
    const w = yf * yf * (3 - 2 * yf);
    const q = zf * zf * (3 - 2 * zf);
    const s = seed + i * 7;
    const c000 = valueNoise3(xi, yi, zi, s);
    const c100 = valueNoise3(xi + 1, yi, zi, s);
    const c010 = valueNoise3(xi, yi + 1, zi, s);
    const c110 = valueNoise3(xi + 1, yi + 1, zi, s);
    const c001 = valueNoise3(xi, yi, zi + 1, s);
    const c101 = valueNoise3(xi + 1, yi, zi + 1, s);
    const c011 = valueNoise3(xi, yi + 1, zi + 1, s);
    const c111 = valueNoise3(xi + 1, yi + 1, zi + 1, s);
    const x00 = c000 + (c100 - c000) * u;
    const x10 = c010 + (c110 - c010) * u;
    const x01 = c001 + (c101 - c001) * u;
    const x11 = c011 + (c111 - c011) * u;
    const y0 = x00 + (x10 - x00) * w;
    const y1 = x01 + (x11 - x01) * w;
    v += (y0 + (y1 - y0) * q) * amp;
    amp *= 0.5;
    f *= 2.05;
  }
  return v;
}

/**
 * 加权抽样工具（仅用于后台引擎生成，不向前端暴露权重）
 */
export function pickWeighted<T>(rng: () => number, items: ReadonlyArray<{ value: T; weight: number }>): T {
  let total = 0;
  for (const it of items) total += it.weight;
  let r = rng() * total;
  for (const it of items) {
    r -= it.weight;
    if (r <= 0) return it.value;
  }
  return items[items.length - 1]!.value;
}
