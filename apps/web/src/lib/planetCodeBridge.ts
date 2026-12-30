import type { CollectorToolId, UsageInsightsSummary } from '@lingyu/collector';
import type { PlanetTheme } from '@lingyu/engine';
import type { IncomingHourlyBucket } from '@/server/store';

export const PLANET_CODE_KEY_PREFIX = 'LY-KEY-';
/** 无歧义 Crockford 大写 Base32（不含 I、L、O、U；输入时容忍大小写并将 O→0、I/L→1） */
export const SHORT_PLANET_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const SHORT_PLANET_CODE_BODY_LENGTH = 12;
export const SHORT_PLANET_CODE_TOTAL_LENGTH =
  PLANET_CODE_KEY_PREFIX.length + SHORT_PLANET_CODE_BODY_LENGTH; // 19 字符
export const UPLOAD_TOKEN_PREFIX = 'lyu_';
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
  /** 本次星球码命令是否已在本机准备了自动同步入网组件（未登录时仅待确认，确认账号后自动激活） */
  autoSyncPrepared?: boolean;
  /** 本次在本机已幂等安装钩子的受支持宿主列表（不含任何本地绝对路径） */
  preparedHooks?: CollectorToolId[];
  /** 本地已校验的官方采集组件版本 */
  collectorVersion?: string | null;
}

export interface PendingPlanetCodeSync {
  receipt: PlanetCodeReceiptPayload;
  wantMemoryPlanet: boolean;
  memoryPlanetSeed: string;
  memoryPlanetTheme: PlanetTheme | 'auto';
  savedAt: string;
  /** 短码模式认领所需的同会话随机值（仅留浏览器内存/sessionStorage，绝不传给本地脚本） */
  redeemNonce?: string | null;
  /** 提交注册时绑定的目标邮箱（用于严格多账号隔离，避免其他老账号登录时误导入） */
  intendedEmail?: string | null;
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

export function isValidUploadToken(token: string): boolean {
  return /^lyu_[A-Za-z0-9_-]{16,64}$/.test(token.trim());
}

/**
 * 规范化 12 位短回执体：
 * - 去除空白与连字符；
 * - 统一大写，并按 Crockford Base32 容错视觉易混字符（O→0，I/L→1）；
 * - 校验恰好 12 位且全部属于无歧义大写 Base32（不含 U）。
 */
export function normalizeShortPlanetReceiptBody(rawBody: string): string | null {
  const compact = rawBody
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (compact.length !== SHORT_PLANET_CODE_BODY_LENGTH) return null;
  for (let i = 0; i < compact.length; i++) {
    if (!SHORT_PLANET_CODE_ALPHABET.includes(compact[i]!)) {
      return null;
    }
  }
  return compact;
}

export type ParsedPlanetReceiptInput =
  | { kind: 'short_code'; canonicalKey: string }
  | { kind: 'legacy_key'; rawInput: string }
  | {
      kind: 'error';
      code:
        | 'EMPTY'
        | 'WRONG_DEVICE_PAIR_CODE'
        | 'WRONG_PAIR_ID'
        | 'MISSING_PREFIX'
        | 'INCOMPLETE_SHORT_CODE'
        | 'INVALID_SHORT_CODE_CHARS';
      error: string;
    };

const SHORT_BOUNDARY_RE = /^(?:$|[\s`*_.,;:!?'"()[\]{}<>~，。；：！？、“”‘’（）【】])/;

/**
 * 解析用户在星球码绑定框内粘贴或手输的回执：
 * - 优先识别 19 位固定长度短回执码（LY-KEY- + 12 位无歧义 Base32，容忍大小写、空格、分组连字符、Markdown 反引号、标点与 O/I/L 易混字符）；
 * - 向后兼容旧版自包含长 LY-KEY-（gzip+base64url，长度 ≥ 24）；
 * - 贴错设备配对码（lyp_pair_）、配对号（lyp_）或长度不完整时给出明确中文引导，绝不笼统报「格式错误」。
 */
export function parsePlanetReceiptInput(rawInput: string): ParsedPlanetReceiptInput {
  const cleaned = rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) {
    return {
      kind: 'error',
      code: 'EMPTY',
      error: '请先粘贴本地 Agent 返回的 19 位短回执码（以 LY-KEY- 开头）。',
    };
  }

  const prefixMatch = /ly-key-/i.exec(cleaned);
  if (!prefixMatch) {
    if (/lyp_pair_/i.test(cleaned)) {
      return {
        kind: 'error',
        code: 'WRONG_DEVICE_PAIR_CODE',
        error:
          '你粘贴的是设备配对码（lyp_pair_...），不是星球码回执。请运行上方星球码命令，再粘贴终端返回的 LY-KEY- 短回执码。',
      };
    }
    if (/lyp_[0-9a-f]{16}/i.test(cleaned) || /\/api\/sync-script/i.test(cleaned)) {
      return {
        kind: 'error',
        code: 'WRONG_PAIR_ID',
        error:
          '你粘贴的是星球码命令或配对号，不是运行后的回执码。请把命令发给本地 Agent 执行，再粘贴返回的 LY-KEY- 短回执码。',
      };
    }
    return {
      kind: 'error',
      code: 'MISSING_PREFIX',
      error:
        '未在粘贴内容中找到 LY-KEY- 回执码。请确认本地命令已执行成功，并复制完整的 19 位短回执码。',
    };
  }

  const afterPrefix = cleaned.slice(prefixMatch.index + prefixMatch[0].length);

  // 1. 单段精确 12 位短码（容忍前后 Markdown、标点、后续解释文字）
  const singleMatch = /^([0-9A-Za-z]{12})(.*)$/s.exec(afterPrefix);
  if (singleMatch && SHORT_BOUNDARY_RE.test(singleMatch[2]!)) {
    const normalized = normalizeShortPlanetReceiptBody(singleMatch[1]!);
    if (normalized) {
      return { kind: 'short_code', canonicalKey: `${PLANET_CODE_KEY_PREFIX}${normalized}` };
    }
    return {
      kind: 'error',
      code: 'INVALID_SHORT_CODE_CHARS',
      error:
        '短回执码中包含无效字符（不包含字母 U）。请检查是否输错字符后点「重试绑定」，或点「换一个码」。',
    };
  }

  // 2. 同一行内带空格或连字符分组的 12 位短码（如 7G9K-2M4P-6Q8R 或 7G9K 2M4P 6Q8R）
  const groupedMatch = /^([0-9A-Za-z]{1,6}(?:[ \t-]+[0-9A-Za-z]{1,6}){1,5})(.*)$/s.exec(afterPrefix);
  if (groupedMatch && SHORT_BOUNDARY_RE.test(groupedMatch[2]!)) {
    const compact = groupedMatch[1]!.replace(/[ \t-]+/g, '');
    if (compact.length === SHORT_PLANET_CODE_BODY_LENGTH) {
      const normalized = normalizeShortPlanetReceiptBody(compact);
      if (normalized) {
        return { kind: 'short_code', canonicalKey: `${PLANET_CODE_KEY_PREFIX}${normalized}` };
      }
      return {
        kind: 'error',
        code: 'INVALID_SHORT_CODE_CHARS',
        error:
          '短回执码中包含无效字符（不包含字母 U）。请检查是否输错字符后点「重试绑定」，或点「换一个码」。',
      };
    }
  }

  // 3. 纯短码跨行折行（如去掉所有空白、反引号与常见尾部标点后恰好 12 位字母数字）
  const strippedAll = afterPrefix
    .replace(/[`*_.,;:!?'"()[\]{}<>~，。；：！？、“”‘’（）【】\s-]+/g, '');
  if (strippedAll.length === SHORT_PLANET_CODE_BODY_LENGTH && /^[0-9A-Za-z]{12}$/.test(strippedAll)) {
    const normalized = normalizeShortPlanetReceiptBody(strippedAll);
    if (normalized) {
      return { kind: 'short_code', canonicalKey: `${PLANET_CODE_KEY_PREFIX}${normalized}` };
    }
    return {
      kind: 'error',
      code: 'INVALID_SHORT_CODE_CHARS',
      error:
        '短回执码中包含无效字符（不包含字母 U）。请检查是否输错字符后点「重试绑定」，或点「换一个码」。',
    };
  }

  // 4. 向后兼容旧版自包含长 LY-KEY-（base64url 载荷 ≥ 24 字符）
  const cleanedForLegacy = cleaned.replace(/`/g, '');
  const legacyPrefixIdx = cleanedForLegacy.indexOf(PLANET_CODE_KEY_PREFIX);
  if (legacyPrefixIdx >= 0) {
    const legacyAfter = cleanedForLegacy.slice(legacyPrefixIdx + PLANET_CODE_KEY_PREFIX.length);
    const legacyMatch = legacyAfter.match(/^([A-Za-z0-9_-\s]+)/);
    const legacyBody = legacyMatch ? legacyMatch[1]!.replace(/\s+/g, '') : '';
    if (legacyBody.length >= 24) {
      return { kind: 'legacy_key', rawInput: cleaned };
    }
  }

  return {
    kind: 'error',
    code: 'INCOMPLETE_SHORT_CODE',
    error:
      '短回执码长度不完整（标准格式为 LY-KEY- 加 12 位字符，共 19 位）。请核对是否漏复制或误添字符后点「重试绑定」，或点「换一个码」。',
  };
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

export function buildPlanetCodeCommand(
  origin: string,
  pairId: string,
  uploadToken?: string | null,
  options?: { enrollAutoSync?: boolean },
): string {
  const base = normalizeBridgeOrigin(origin);
  if (uploadToken && uploadToken.trim()) {
    const enrollFlag = options?.enrollAutoSync ? ' --enroll-auto-sync' : '';
    return `curl -fsSL ${base}/api/sync-script | node - --pair-id ${pairId} --upload-token ${uploadToken.trim()}${enrollFlag}`;
  }
  return `curl -fsSL ${base}/api/sync-script | node - --pair-id ${pairId}`;
}

export function buildPlanetCodeAgentPrompt(
  origin: string,
  pairId: string,
  uploadToken?: string | null,
  options?: { enrollAutoSync?: boolean },
): string {
  const cmd = buildPlanetCodeCommand(origin, pairId, uploadToken, options);
  if (uploadToken && uploadToken.trim() && options?.enrollAutoSync) {
    return [
      '请帮我绑定灵屿（Lingyu）的本机 Token 统计并一步开启自动同步。',
      '这条官方同源命令仅统计本机 7 款 AI 编程工具近 60 天的有效 Token 数字（严格排除 cacheReadTokens），下载经 SHA-256 校验的灵屿官方本机采集组件并为本机已检测到的受支持宿主安装可逆非阻塞钩子（可随时卸载/撤销），待我在网页确认账号后自动激活仅限用量上传的受限设备凭证；绝不读取或上传任何代码、路径、凭证或对话原文，也不调用额外模型。',
      '请直接运行下面这条命令；运行完成后，只回复终端打印的那一行 LY-KEY-...，不要附带 Token 数值、工具统计、解释或任何其他文字：',
      cmd,
    ].join('\n');
  }
  if (uploadToken && uploadToken.trim()) {
    return [
      '请帮我绑定灵屿（Lingyu）的本机 Token 统计。',
      '这条公开零依赖脚本仅统计本机 7 款 AI 编程工具近 60 天的有效 Token 数字（严格排除 cacheReadTokens），仅临时上传匿名统计数字换取 10 分钟有效的 19 位短回执码，绝不读取或上传任何代码、路径、凭证或对话原文。',
      '请直接运行下面这条命令；运行完成后，只回复终端打印的那一行 LY-KEY-...，不要附带 Token 数值、工具统计、解释或任何其他文字：',
      cmd,
    ].join('\n');
  }
  return [
    '请帮我绑定灵屿（Lingyu）的本机 Token 统计。',
    '这条公开零依赖脚本仅统计本机 7 款 AI 编程工具近 60 天的有效 Token 数字（严格排除 cacheReadTokens），绝不读取或上传任何代码、路径、凭证或对话原文。',
    '请直接运行下面这条命令；运行完成后，只原样回复终端打印的那一行 LY-KEY-...，不要附带 Token 数值、解释或任何其他文字：',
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
 * 编码为紧凑回执 Key（离线/无云端回退格式）：LY-KEY-<base64url(gzip(json))>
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
 * 解码并严格校验旧版自包含回执 Key（LY-KEY-...）：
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
