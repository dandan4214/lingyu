import type { CollectorToolId, UsageInsightsSummary } from '@lingyu/collector';
import type { PlanetTheme } from '@lingyu/engine';
import type { IncomingHourlyBucket } from '@/server/store';

export const PLANET_CODE_KEY_PREFIX = 'LY-KEY-';
export const PENDING_PLANET_CODE_STORAGE_KEY = 'lingyu-pending-planet-code-sync';

const KNOWN_TOOL_IDS = new Set<CollectorToolId>([
  'claude-code',
  'codex',
  'antigravity',
  'workbuddy',
  'gemini-cli',
  'opencode',
  'cline',
]);

export interface PlanetCodeReceiptPayload {
  v: 1;
  pairId: string;
  machineHash: string;
  generatedAt: string;
  detectedTools: CollectorToolId[];
  todayTokens: number;
  buckets: IncomingHourlyBucket[];
  pastActiveDays: number;
  usageInsights?: UsageInsightsSummary | null;
}

export interface PendingPlanetCodeSync {
  receipt: PlanetCodeReceiptPayload;
  wantMemoryPlanet: boolean;
  memoryPlanetSeed: string;
  memoryPlanetTheme: PlanetTheme | 'auto';
  savedAt: string;
}

export interface CuratedMemoryPlanetPreset {
  seed: string;
  theme: PlanetTheme | 'auto';
  label: string;
}

/**
 * 精选高颜值多地貌/带星环的「零号回忆星」候选池（按 machineHash 确定性抽取）
 */
export const CURATED_MEMORY_PLANET_POOL: readonly CuratedMemoryPlanetPreset[] = [
  { seed: 'LY-MEM-STAR-01', theme: 'astral_sea', label: '星海环流' },
  { seed: 'LY-MEM-TERR-02', theme: 'terran', label: '碧落群陆' },
  { seed: 'LY-MEM-ARCH-03', theme: 'archipelago', label: '珊瑚列岛' },
  { seed: 'LY-MEM-ICEFIRE-04', theme: 'ice_fire', label: '冰火双极' },
  { seed: 'LY-MEM-DUNE-05', theme: 'desert_oasis', label: '流沙绿洲' },
  { seed: 'LY-MEM-FROST-06', theme: 'frost_tundra', label: '极光冰海' },
  { seed: 'LY-MEM-VOLC-07', theme: 'volcanic', label: '熔岩星环' },
  { seed: 'LY-MEM-MIRE-08', theme: 'toxic_mire', label: '荧光秘沼' },
] as const;

export function getClientLogicalDate(now = new Date()): string {
  const shifted = new Date(now.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * 严格按凌晨 04:00 切日的逻辑日拆分小时桶：
 * - todayBuckets（logicalDate >= todayLogicalDate）：仅用于点亮第 1 颗正式新星今天的第 1 块地皮；
 * - historyBuckets（logicalDate < todayLogicalDate）：绝不写入正式新星，仅在用户勾选时用于锻造 0 号回忆星。
 */
export function splitPlanetCodeBucketsByToday(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  todayLogicalDate: string = getClientLogicalDate(),
): {
  todayBuckets: IncomingHourlyBucket[];
  historyBuckets: IncomingHourlyBucket[];
} {
  const todayBuckets: IncomingHourlyBucket[] = [];
  const historyBuckets: IncomingHourlyBucket[] = [];
  for (const b of buckets) {
    if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.logicalDate)) continue;
    if (b.logicalDate >= todayLogicalDate) {
      todayBuckets.push(b);
    } else {
      historyBuckets.push(b);
    }
  }
  return { todayBuckets, historyBuckets };
}

export function generatePairId(): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `lyp_${hex}`;
}

export function isValidPairId(pairId: string): boolean {
  return /^lyp_[0-9a-f]{16}$/i.test(pairId.trim());
}

/**
 * 按本机匿名指纹 machineHash 确定性抽取 1 颗精选高颜值零号回忆星
 */
export function pickMemoryPlanetForMachine(machineHash: string): CuratedMemoryPlanetPreset {
  let hash = 2166136261;
  const input = (machineHash || 'default').trim().toLowerCase();
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % CURATED_MEMORY_PLANET_POOL.length;
  return CURATED_MEMORY_PLANET_POOL[idx]!;
}

export function normalizeBridgeOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  return trimmed || 'https://lingyu.dandantv.site';
}

export function buildPlanetCodeCommand(origin: string, pairId: string): string {
  const base = normalizeBridgeOrigin(origin);
  return `curl -fsSL ${base}/api/sync-script | node - --pair-id ${pairId}`;
}

export function buildPlanetCodeAgentPrompt(origin: string, pairId: string): string {
  const cmd = buildPlanetCodeCommand(origin, pairId);
  return [
    '请帮我绑定灵屿（Lingyu）的本机 Token 统计。',
    '这条公开零依赖脚本仅统计本机 7 款 AI 编程工具近 60 天的有效 Token 数字（严格排除 cacheReadTokens），绝不读取或上传任何代码与对话原文。',
    '请直接帮我运行下面这条命令，并原样完整输出终端打印的那一行 LY-KEY-...，不要省略或改写任何字符：',
    cmd,
  ].join('\n');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64url');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(normalized + pad, 'base64'));
  }
  const binary = atob(normalized + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function gzipCompress(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== 'undefined' && typeof Blob !== 'undefined') {
    const stream = new Blob([new Uint8Array(input)]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error('当前环境不支持 gzip 压缩');
}

async function gzipDecompress(input: Uint8Array): Promise<Uint8Array> {
  // 兼容未压缩纯 JSON（以 '{' 开头）
  if (input.length > 0 && input[0] === 0x7b) {
    return input;
  }
  if (typeof DecompressionStream !== 'undefined' && typeof Blob !== 'undefined') {
    const stream = new Blob([new Uint8Array(input)]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error('当前浏览器不支持解压回执 Key');
}

/**
 * 编码为紧凑回执 Key：LY-KEY-<base64url(gzip(json))>
 */
export async function encodePlanetReceiptKey(payload: PlanetCodeReceiptPayload): Promise<string> {
  const compact = {
    v: 1,
    pairId: payload.pairId,
    machineHash: payload.machineHash,
    generatedAt: payload.generatedAt,
    detectedTools: payload.detectedTools,
    todayTokens: Math.max(0, Math.round(payload.todayTokens)),
    pastActiveDays: Math.max(0, Math.round(payload.pastActiveDays)),
    buckets: payload.buckets.map((b) => [b.logicalDate, b.hour, Math.max(0, Math.round(b.tokens))]),
    ...(payload.usageInsights ? { usageInsights: payload.usageInsights } : {}),
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(compact));
  const compressed = await gzipCompress(jsonBytes);
  return `${PLANET_CODE_KEY_PREFIX}${bytesToBase64Url(compressed)}`;
}

export type DecodePlanetKeyResult =
  | { ok: true; payload: PlanetCodeReceiptPayload }
  | { ok: false; error: string };

/**
 * 解码并严格校验本地 Agent 返回的回执 Key（LY-KEY-...）：
 * 1. 自动从粘贴文本中提取 LY-KEY-...（容忍折行换行符、回车、空格与 Markdown 反引号）；
 * 2. 校验压缩包完整性与 v === 1；
 * 3. 严格核对 pairId === expectedPairId，彻底防并发串码与旧码误贴。
 */
export async function decodePlanetReceiptKey(
  rawInput: string,
  expectedPairId: string,
): Promise<DecodePlanetKeyResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴本地 Agent 返回的回执 Key（以 LY-KEY- 开头）' };
  }
  const cleanedInput = trimmed.replace(/`/g, '');
  const prefixIdx = cleanedInput.indexOf(PLANET_CODE_KEY_PREFIX);
  if (prefixIdx < 0) {
    return { ok: false, error: '回执 Key 格式不正确，应以 LY-KEY- 开头，请检查是否完整复制' };
  }
  const afterPrefix = cleanedInput.slice(prefixIdx + PLANET_CODE_KEY_PREFIX.length);
  const rawMatch = afterPrefix.match(/^([A-Za-z0-9_-\s]+)/);
  const payloadB64 = rawMatch ? rawMatch[1]!.replace(/\s+/g, '') : '';
  if (payloadB64.length < 12) {
    return { ok: false, error: '回执 Key 格式不正确，应以 LY-KEY- 开头，请检查是否完整复制' };
  }

  let parsed: Record<string, unknown>;
  try {
    const bytes = base64UrlToBytes(payloadB64);
    const inflated = await gzipDecompress(bytes);
    const jsonText = new TextDecoder().decode(inflated);
    const rawObj = JSON.parse(jsonText);
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return { ok: false, error: '回执 Key 内容已损坏，请重新运行星球码命令' };
    }
    parsed = rawObj as Record<string, unknown>;
  } catch {
    return { ok: false, error: '回执 Key 解码失败或已损坏，请检查是否漏复制了字符' };
  }

  if (parsed.v !== 1) {
    return { ok: false, error: '回执 Key 版本不兼容，请刷新页面重新获取星球码' };
  }

  const pairId = typeof parsed.pairId === 'string' ? parsed.pairId.trim() : '';
  if (!pairId || pairId !== expectedPairId.trim()) {
    return {
      ok: false,
      error: '回执 Key 与当前页面的星球码不匹配，请使用本页面最新复制的星球码重新生成',
    };
  }

  const machineHash = typeof parsed.machineHash === 'string' ? parsed.machineHash.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{12}$/.test(machineHash)) {
    return { ok: false, error: '回执 Key 缺少有效的设备匿名指纹，请重新生成' };
  }

  const generatedAt =
    typeof parsed.generatedAt === 'string' && Number.isFinite(Date.parse(parsed.generatedAt))
      ? parsed.generatedAt
      : new Date().toISOString();

  const detectedTools = Array.isArray(parsed.detectedTools)
    ? [...new Set(parsed.detectedTools.filter((t): t is CollectorToolId => typeof t === 'string' && KNOWN_TOOL_IDS.has(t as CollectorToolId)))]
    : [];

  const rawBuckets = Array.isArray(parsed.buckets) ? parsed.buckets : [];
  const buckets: IncomingHourlyBucket[] = [];
  for (const item of rawBuckets) {
    if (Array.isArray(item) && item.length >= 3) {
      const logicalDate = String(item[0] ?? '').trim();
      const hour = Number(item[1]);
      const tokens = Number(item[2]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(logicalDate) && Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isFinite(tokens) && tokens >= 0) {
        buckets.push({ logicalDate, hour, tokens: Math.round(tokens) });
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const logicalDate = typeof rec.logicalDate === 'string' ? rec.logicalDate.trim() : '';
      const hour = Number(rec.hour);
      const tokens = Number(rec.tokens);
      if (/^\d{4}-\d{2}-\d{2}$/.test(logicalDate) && Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isFinite(tokens) && tokens >= 0) {
        buckets.push({ logicalDate, hour, tokens: Math.round(tokens) });
      }
    }
  }

  const todayTokens =
    typeof parsed.todayTokens === 'number' && Number.isFinite(parsed.todayTokens) && parsed.todayTokens >= 0
      ? Math.round(parsed.todayTokens)
      : 0;

  const pastActiveDays =
    typeof parsed.pastActiveDays === 'number' && Number.isFinite(parsed.pastActiveDays) && parsed.pastActiveDays >= 0
      ? Math.min(30, Math.round(parsed.pastActiveDays))
      : 0;

  const usageInsights =
    parsed.usageInsights && typeof parsed.usageInsights === 'object' && !Array.isArray(parsed.usageInsights)
      ? (parsed.usageInsights as UsageInsightsSummary)
      : null;

  return {
    ok: true,
    payload: {
      v: 1,
      pairId,
      machineHash,
      generatedAt,
      detectedTools,
      todayTokens,
      buckets,
      pastActiveDays,
      usageInsights,
    },
  };
}

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function savePendingPlanetCodeSync(
  storage: SessionStorageLike | null | undefined,
  pending: PendingPlanetCodeSync,
): void {
  if (!storage) return;
  try {
    storage.setItem(PENDING_PLANET_CODE_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // ignore storage quota / privacy restrictions
  }
}

export function loadPendingPlanetCodeSync(
  storage: SessionStorageLike | null | undefined,
): PendingPlanetCodeSync | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PENDING_PLANET_CODE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPlanetCodeSync;
    if (!parsed || typeof parsed !== 'object' || !parsed.receipt || parsed.receipt.v !== 1) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingPlanetCodeSync(storage: SessionStorageLike | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(PENDING_PLANET_CODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
