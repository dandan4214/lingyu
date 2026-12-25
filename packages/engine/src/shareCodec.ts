import type { AmbienceType, PlanetTheme } from './types.ts';

const AMBIENCES: readonly AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];
const VALID_THEMES = new Set<string>([
  'terran',
  'archipelago',
  'desert_oasis',
  'frost_tundra',
  'volcanic',
  'ice_fire',
  'toxic_mire',
  'astral_sea',
]);

export interface SharedTileCompact {
  tileIndex: number;
  tokens: number;
  ambience: AmbienceType;
  landmarkId?: string | null;
  easterEggUnlocked?: boolean;
}

export interface SharedPlanetPayload {
  ownerName?: string;
  planetName?: string;
  notesSummary?: string;
  planetNumber: number;
  planetSeed: string;
  themeOverride?: PlanetTheme | 'auto';
  totalTokens: number;
  peakDayTokens?: number;
  dominantAmbience: AmbienceType;
  hasManualEntries?: boolean;
  /** 是否开启隐私脱敏模式（隐藏具体 Token 数值，仅展示成长阶梯与点亮进度；旧链接缺省为 false） */
  hideMetrics?: boolean;
  tiles: SharedTileCompact[];
}

interface WireSharedPlanetV1 {
  v: 1;
  o?: string;
  pn?: string;
  ns?: string;
  no: number;
  s: string;
  th?: string;
  t: number;
  pk?: number;
  a: number;
  m?: 1;
  hm?: 1;
  d: Array<[number, number, number, (string | 0)?, 1?]>;
}

function utf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(token: string): string {
  const normalized = token.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * 将星球种子、30 块地皮档位与奇观 ID 编码为紧凑 URL-safe 字符串（零后端纯前端还原 3D 星球）
 */
export function encodeSharedPlanet(payload: SharedPlanetPayload): string {
  const ambIdx = Math.max(0, AMBIENCES.indexOf(payload.dominantAmbience));
  const compactTiles: WireSharedPlanetV1['d'] = [...payload.tiles]
    .filter((t) => Number.isInteger(t.tileIndex) && t.tileIndex >= 0 && t.tileIndex < 30 && t.tokens > 0)
    .sort((a, b) => a.tileIndex - b.tileIndex)
    .map((t) => {
      const aIdx = Math.max(0, AMBIENCES.indexOf(t.ambience));
      const row: [number, number, number, (string | 0)?, 1?] = [t.tileIndex, Math.round(t.tokens), aIdx];
      if (t.landmarkId) {
        row.push(t.landmarkId);
        if (t.easterEggUnlocked) row.push(1);
      } else if (t.easterEggUnlocked) {
        row.push(0, 1);
      }
      return row;
    });

  const wire: WireSharedPlanetV1 = {
    v: 1,
    no: Math.max(0, Math.round(payload.planetNumber)),
    s: payload.planetSeed.trim().slice(0, 48) || 'LY-2026-DEMO',
    t: Math.max(0, Math.round(payload.totalTokens)),
    a: ambIdx,
    d: compactTiles,
  };
  if (payload.ownerName && payload.ownerName.trim()) {
    wire.o = payload.ownerName.trim().slice(0, 24);
  }
  if (payload.planetName && payload.planetName.trim()) {
    wire.pn = payload.planetName.trim().slice(0, 28);
  }
  if (payload.notesSummary && payload.notesSummary.trim()) {
    wire.ns = payload.notesSummary.trim().slice(0, 96);
  }
  if (payload.themeOverride && payload.themeOverride !== 'auto' && VALID_THEMES.has(payload.themeOverride)) {
    wire.th = payload.themeOverride;
  }
  if (payload.peakDayTokens && payload.peakDayTokens > 0) {
    wire.pk = Math.round(payload.peakDayTokens);
  }
  if (payload.hasManualEntries) {
    wire.m = 1;
  }
  if (payload.hideMetrics) {
    wire.hm = 1;
  }

  return utf8ToBase64Url(JSON.stringify(wire));
}

/**
 * 从 URL hash (`#p=...`)、query (`?p=...`) 或原始编码串中安全解码只读星球数据
 */
export function decodeSharedPlanet(rawInput: string | null | undefined): SharedPlanetPayload | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let token = rawInput.trim();
  if (!token) return null;

  // 支持传入完整 URL、#p=... 或 ?p=...
  const hashIdx = token.indexOf('#');
  if (hashIdx >= 0) token = token.slice(hashIdx + 1);
  const queryIdx = token.indexOf('?');
  if (queryIdx >= 0 && !token.startsWith('p=')) token = token.slice(queryIdx + 1);
  if (token.includes('p=')) {
    const params = new URLSearchParams(token);
    token = params.get('p') ?? '';
  }
  token = token.trim();
  if (!token || token.length > 8192) return null;

  try {
    const parsed = JSON.parse(base64UrlToUtf8(token)) as Partial<WireSharedPlanetV1>;
    if (!parsed || parsed.v !== 1 || typeof parsed.s !== 'string' || !parsed.s.trim()) {
      return null;
    }
    const seed = parsed.s.trim().slice(0, 48);
    const themeOverride: PlanetTheme | 'auto' =
      typeof parsed.th === 'string' && VALID_THEMES.has(parsed.th) ? (parsed.th as PlanetTheme) : 'auto';
    const dominantAmbience = AMBIENCES[Number(parsed.a) || 0] ?? 'noon';
    const tiles: SharedTileCompact[] = [];
    const seen = new Set<number>();

    if (Array.isArray(parsed.d)) {
      for (const item of parsed.d) {
        if (!Array.isArray(item) || item.length < 2) continue;
        const tileIndex = Number(item[0]);
        const tokens = Math.max(0, Math.round(Number(item[1]) || 0));
        const aIdx = Number(item[2]) || 0;
        if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= 30 || seen.has(tileIndex)) continue;
        seen.add(tileIndex);
        const rawLm = item[3];
        const landmarkId = typeof rawLm === 'string' && rawLm.trim() ? rawLm.trim().slice(0, 64) : null;
        const easterEggUnlocked = item[4] === 1;
        tiles.push({
          tileIndex,
          tokens,
          ambience: AMBIENCES[aIdx] ?? 'noon',
          landmarkId,
          easterEggUnlocked,
        });
      }
    }

    const computedTotal = tiles.reduce((acc, t) => acc + t.tokens, 0);
    const computedPeak = tiles.reduce((mx, t) => (t.tokens > mx ? t.tokens : mx), 0);

    return {
      ownerName: typeof parsed.o === 'string' && parsed.o.trim() ? parsed.o.trim().slice(0, 24) : undefined,
      planetName: typeof parsed.pn === 'string' && parsed.pn.trim() ? parsed.pn.trim().slice(0, 28) : undefined,
      notesSummary: typeof parsed.ns === 'string' && parsed.ns.trim() ? parsed.ns.trim().slice(0, 96) : undefined,
      planetNumber: Math.max(0, Math.round(Number(parsed.no) || 0)),
      planetSeed: seed,
      themeOverride,
      totalTokens: Math.max(computedTotal, Math.round(Number(parsed.t) || 0)),
      peakDayTokens: Math.max(computedPeak, Math.round(Number(parsed.pk) || 0)),
      dominantAmbience,
      hasManualEntries: parsed.m === 1,
      hideMetrics: parsed.hm === 1,
      tiles,
    };
  } catch {
    return null;
  }
}

export function buildSharedPlanetUrl(payload: SharedPlanetPayload, origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/share#p=${encodeSharedPlanet(payload)}`;
}
