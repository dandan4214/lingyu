import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers.js';
import { HOURLY_HARD_CAP, MIN_ACTIVE_TOKENS } from '@lingyu/engine';
import { shiftCalendarDate, type CollectorToolId } from '@lingyu/collector';
import {
  PLANET_CODE_KEY_PREFIX,
  SHORT_PLANET_CODE_ALPHABET,
  SHORT_PLANET_CODE_BODY_LENGTH,
  SHORT_PLANET_CODE_TOTAL_LENGTH,
  UPLOAD_TOKEN_PREFIX,
  isValidPairId,
  isValidUploadToken,
  parsePlanetReceiptInput,
  type PlanetCodeReceiptPayload,
} from '../lib/planetCodeBridge.ts';
import {
  CloudError,
  cloudEnabled,
  createCloudAnonClient,
  createCloudClient,
  resolveDefaultCloudZone,
  sanitizeUsageInsights,
} from './cloud.ts';
import { getLogicalDate, type IncomingHourlyBucket } from './store.ts';

export const PLANET_CODE_BROWSER_COOKIE = 'lingyu_pc_redeem';
export const PLANET_CODE_UPLOAD_HEADER = 'x-lingyu-upload-token';
export const PLANET_CODE_MAX_UPLOAD_BYTES = 64 * 1024; // 64 KiB
export const PLANET_CODE_MAX_REDEEM_BYTES = 4 * 1024; // 4 KiB
export const PLANET_CODE_MAX_CLAIM_BYTES = 2 * 1024; // 2 KiB

const KNOWN_TOOL_IDS = new Set<CollectorToolId>([
  'claude-code',
  'codex',
  'antigravity',
  'workbuddy',
  'gemini-cli',
  'opencode',
  'cline',
]);

const SAFE_MODEL_FAMILY_RE = /^[a-z0-9][a-z0-9._/-]{0,23}$/;

function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function resolvePlanetCodeTtlSeconds(override?: number): number {
  const raw = override ?? Number(process.env.LINGYU_PLANET_CODE_TTL_SECONDS || 600);
  if (!Number.isFinite(raw)) return 600;
  const minTtl = process.env.VERCEL === '1' ? 60 : 2;
  return Math.max(minTtl, Math.min(1800, Math.round(raw)));
}

/**
 * 生成固定 19 字符短回执码：LY-KEY- + 12 位无歧义大写 Crockford Base32。
 * 使用 node:crypto.randomBytes(12)，每字节取低 5 位（256 % 32 === 0，零取模偏差），精确 60 bits 密码学随机熵。
 */
export function generateShortPlanetReceiptKey(): string {
  const bytes = randomBytes(SHORT_PLANET_CODE_BODY_LENGTH);
  let body = '';
  for (let i = 0; i < SHORT_PLANET_CODE_BODY_LENGTH; i++) {
    body += SHORT_PLANET_CODE_ALPHABET[bytes[i]! & 31]!;
  }
  const key = `${PLANET_CODE_KEY_PREFIX}${body}`;
  if (key.length !== SHORT_PLANET_CODE_TOTAL_LENGTH) {
    throw new Error('Unexpected short receipt key length');
  }
  return key;
}

export function generateServerPairId(): string {
  return `lyp_${randomBytes(8).toString('hex')}`;
}

export function generateUploadChallenge(): string {
  return `${UPLOAD_TOKEN_PREFIX}${randomBytes(18).toString('base64url')}`;
}

export function generateRedeemNonce(): string {
  return randomBytes(16).toString('base64url');
}

export function generateBrowserCookieSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRedeemSecret(cookieSecret: string, redeemNonce: string): string {
  return sha256Hex(`redeem:${cookieSecret}:${redeemNonce}`);
}

export function hashPlanetCodeClientBucket(req: Request, scope: 'session' | 'upload' | 'redeem'): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const clientIp = (forwarded || realIp || 'local').slice(0, 64);
  return sha256Hex(`pc-rl:${scope}:${clientIp}`);
}

export function hashPlanetCodePairBucket(pairId: string, scope: 'upload' | 'redeem'): string {
  return sha256Hex(`pc-pair:${scope}:${pairId.trim().toLowerCase()}`);
}

/**
 * 严格按字节数读取并解析 JSON 请求体，超出上限立即拒绝（413），防止超大载荷攻击。
 */
export async function readJsonBodyWithLimit<T>(
  req: Request,
  maxBytes: number,
): Promise<T> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new CloudError('请求载荷过大，已拒绝接收', 413, 'PAYLOAD_TOO_LARGE');
    }
  }

  let rawBytes: Uint8Array;
  if (req.body) {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new CloudError('请求载荷过大，已拒绝接收', 413, 'PAYLOAD_TOO_LARGE');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    rawBytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      rawBytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const text = await req.text();
    const buf = Buffer.from(text, 'utf8');
    if (buf.byteLength > maxBytes) {
      throw new CloudError('请求载荷过大，已拒绝接收', 413, 'PAYLOAD_TOO_LARGE');
    }
    rawBytes = new Uint8Array(buf);
  }

  const decoded = new TextDecoder().decode(rawBytes).trim();
  if (!decoded) {
    return {} as T;
  }
  try {
    const parsed = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new CloudError('请求体必须为 JSON 对象', 400, 'INVALID_PAYLOAD');
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof CloudError) throw err;
    throw new CloudError('请求体 JSON 格式错误', 400, 'INVALID_PAYLOAD');
  }
}

/**
 * 严格白名单校验并重建本地脚本上传的匿名结构化聚合载荷：
 * - 仅保留 v、pairId、machineHash、generatedAt、detectedTools、todayTokens、pastActiveDays、buckets、usageInsights；
 * - 严禁携带任何路径、命令原文、提示词、凭证或任意自由文本；
 * - 保留最多 30 个过往有效活跃日（≥ 1,000 Token）与当天全部小时桶，每小时上限严格锁定 20M。
 */
export function sanitizePlanetCodeUploadPayload(
  raw: unknown,
  expectedPairId: string,
  now = new Date(),
): PlanetCodeReceiptPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CloudError('上传载荷无效', 400, 'INVALID_PAYLOAD');
  }
  const rec = raw as Record<string, unknown>;
  if (rec.v !== 1) {
    throw new CloudError('不支持的星球码载荷版本', 400, 'INVALID_PAYLOAD');
  }

  const pairId = typeof rec.pairId === 'string' ? rec.pairId.trim().toLowerCase() : '';
  if (!isValidPairId(pairId) || pairId !== expectedPairId.trim().toLowerCase()) {
    throw new CloudError('配对号不匹配', 400, 'INVALID_PAYLOAD');
  }

  const machineHash = typeof rec.machineHash === 'string' ? rec.machineHash.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{12}$/.test(machineHash)) {
    throw new CloudError('缺少有效的匿名设备指纹', 400, 'INVALID_PAYLOAD');
  }

  const rawGenMs = typeof rec.generatedAt === 'string' ? Date.parse(rec.generatedAt) : NaN;
  const generatedAt =
    Number.isFinite(rawGenMs) && Math.abs(now.getTime() - rawGenMs) <= 24 * 3_600_000
      ? new Date(rawGenMs).toISOString()
      : now.toISOString();

  const detectedTools = Array.isArray(rec.detectedTools)
    ? [
        ...new Set(
          rec.detectedTools.filter(
            (t): t is CollectorToolId => typeof t === 'string' && KNOWN_TOOL_IDS.has(t as CollectorToolId),
          ),
        ),
      ]
    : [];

  const zone = resolveDefaultCloudZone();
  const fallbackToday = getLogicalDate(now, zone);
  const sanitizedInsights = sanitizeUsageInsights(rec.usageInsights, now, zone);
  if (sanitizedInsights) {
    // 严格清洗 byModel 中的 modelFamily，杜绝借模型名夹带任意文本
    sanitizedInsights.byModel = sanitizedInsights.byModel
      .map((item) => {
        const cleanFamily = item.modelFamily.trim().toLowerCase();
        return SAFE_MODEL_FAMILY_RE.test(cleanFamily)
          ? { ...item, modelFamily: cleanFamily }
          : { ...item, modelFamily: 'other' };
      })
      .slice(0, 24);
  }

  const rawTodayDate = sanitizedInsights?.todayLogicalDate;
  const oldestAllowedDate = shiftCalendarDate(fallbackToday, -65);
  const newestAllowedDate = shiftCalendarDate(fallbackToday, 1);
  const todayLogicalDate =
    rawTodayDate && rawTodayDate >= shiftCalendarDate(fallbackToday, -1) && rawTodayDate <= newestAllowedDate
      ? rawTodayDate
      : fallbackToday;

  const rawBuckets = Array.isArray(rec.buckets) ? rec.buckets : [];
  if (rawBuckets.length > 2000) {
    throw new CloudError('上传的小时桶数量超出限制', 400, 'INVALID_PAYLOAD');
  }

  const dedupedMap = new Map<string, IncomingHourlyBucket>();
  for (const item of rawBuckets) {
    let logicalDate = '';
    let hour = -1;
    let tokens = -1;
    if (Array.isArray(item) && item.length >= 3) {
      logicalDate = typeof item[0] === 'string' ? item[0].trim() : '';
      hour = Number(item[1]);
      tokens = Number(item[2]);
    } else if (item && typeof item === 'object') {
      const bRec = item as Record<string, unknown>;
      logicalDate = typeof bRec.logicalDate === 'string' ? bRec.logicalDate.trim() : '';
      hour = Number(bRec.hour);
      tokens = Number(bRec.tokens);
    } else {
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logicalDate)) continue;
    if (logicalDate < oldestAllowedDate || logicalDate > newestAllowedDate) continue;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!Number.isFinite(tokens) || tokens <= 0) continue;
    const clamped = Math.min(HOURLY_HARD_CAP, Math.round(tokens));
    const key = `${logicalDate}#${hour}`;
    const prev = dedupedMap.get(key);
    if (!prev || clamped > prev.tokens) {
      dedupedMap.set(key, { logicalDate, hour, tokens: clamped });
    }
  }

  // 严格保留最近最多 30 个过往有效活跃日（≥ 1,000 Token）的全部小时桶 + 当天全部小时桶
  const todayBuckets: IncomingHourlyBucket[] = [];
  const pastByDate = new Map<string, { total: number; items: IncomingHourlyBucket[] }>();
  for (const bucket of dedupedMap.values()) {
    if (bucket.logicalDate >= todayLogicalDate) {
      todayBuckets.push(bucket);
    } else {
      const cur = pastByDate.get(bucket.logicalDate) ?? { total: 0, items: [] };
      cur.total += bucket.tokens;
      cur.items.push(bucket);
      pastByDate.set(bucket.logicalDate, cur);
    }
  }

  const selectedPastDates = [...pastByDate.entries()]
    .filter(([, group]) => group.total >= MIN_ACTIVE_TOKENS)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30);

  const selectedPastBuckets: IncomingHourlyBucket[] = [];
  for (const [, group] of selectedPastDates) {
    for (const item of group.items) {
      selectedPastBuckets.push(item);
    }
  }

  const buckets = [...selectedPastBuckets, ...todayBuckets].sort((a, b) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate),
  );

  const computedTodayTokens = todayBuckets.reduce((sum, b) => sum + b.tokens, 0);
  const rawTodayTokens =
    typeof rec.todayTokens === 'number' && Number.isFinite(rec.todayTokens) && rec.todayTokens >= 0
      ? Math.min(HOURLY_HARD_CAP * 24, Math.round(rec.todayTokens))
      : computedTodayTokens;
  const todayTokens = computedTodayTokens > 0 ? computedTodayTokens : rawTodayTokens;
  const pastActiveDays = selectedPastDates.length;

  return {
    v: 1,
    pairId,
    machineHash,
    generatedAt,
    detectedTools,
    todayTokens,
    pastActiveDays,
    buckets,
    usageInsights: sanitizedInsights,
  };
}

export async function getOrIssueBrowserRedeemCookieSecret(): Promise<{
  secret: string;
  isNew: boolean;
}> {
  const jar = await cookies();
  const existing = jar.get(PLANET_CODE_BROWSER_COOKIE)?.value?.trim();
  if (existing && /^[A-Za-z0-9_-]{32,128}$/.test(existing)) {
    return { secret: existing, isNew: false };
  }
  return { secret: generateBrowserCookieSecret(), isNew: true };
}

export async function readExistingBrowserRedeemCookieSecret(): Promise<string | null> {
  const jar = await cookies();
  const existing = jar.get(PLANET_CODE_BROWSER_COOKIE)?.value?.trim();
  if (existing && /^[A-Za-z0-9_-]{32,128}$/.test(existing)) {
    return existing;
  }
  return null;
}

export function buildBrowserRedeemCookieOptions() {
  return {
    name: PLANET_CODE_BROWSER_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/api',
    maxAge: 24 * 3600,
    ...(process.env.VERCEL === '1' ? { secure: true } : {}),
  };
}

/**
 * 1. 创建短回执星球码会话（浏览器调用；返回 pairId、uploadToken、redeemNonce 与 expiresAt；
 *    cookieSecret 仅写 HttpOnly Cookie，绝不回传给脚本或暴露于前端 JS）
 */
export async function createPlanetCodeSession(
  req: Request,
  options: { now?: Date; ttlSeconds?: number } = {},
): Promise<{
  pairId: string;
  uploadToken: string;
  redeemNonce: string;
  expiresAt: string;
  ttlSeconds: number;
  cookieSecretToSet: string | null;
}> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const now = options.now ?? new Date();
  const ttlSeconds = resolvePlanetCodeTtlSeconds(options.ttlSeconds);
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();
  const { secret: cookieSecret, isNew } = await getOrIssueBrowserRedeemCookieSecret();
  const redeemNonce = generateRedeemNonce();
  const uploadToken = generateUploadChallenge();
  const ipBucketKey = hashPlanetCodeClientBucket(req, 'session');

  const client = await createCloudClient();
  // 若已登录则确保会话 JWT 就绪，使 Postgres auth.uid() 绑定到当前用户
  await client.auth.getUser().catch(() => null);

  for (let attempt = 0; attempt < 5; attempt++) {
    const pairId = generateServerPairId();
    const { data, error } = await client.rpc('lingyu_planet_code_create_session', {
      p_pair_id: pairId,
      p_upload_token_hash: sha256Hex(uploadToken),
      p_redeem_secret_hash: hashRedeemSecret(cookieSecret, redeemNonce),
      p_expires_at: expiresAt,
      p_ip_bucket_key: ipBucketKey,
    });
    if (error) {
      throw new CloudError('暂时无法创建星球码会话，请稍后重试', 503, 'SESSION_CREATE_FAILED');
    }
    const res = (data ?? {}) as { status?: string; pair_id?: string; expires_at?: string };
    if (res.status === 'ok') {
      return {
        pairId: res.pair_id ?? pairId,
        uploadToken,
        redeemNonce,
        expiresAt: res.expires_at ?? expiresAt,
        ttlSeconds,
        cookieSecretToSet: isNew ? cookieSecret : null,
      };
    }
    if (res.status === 'collision') {
      continue;
    }
    if (res.status === 'rate_limited') {
      throw new CloudError('获取星球码过于频繁，请稍候片刻再试', 429, 'RATE_LIMITED');
    }
    if (res.status === 'capacity_exceeded') {
      throw new CloudError('当前绑定人数较多，请稍候几分钟后重试', 503, 'CAPACITY_EXCEEDED');
    }
    throw new CloudError('暂时无法创建星球码会话，请稍后重试', 503, 'SESSION_CREATE_FAILED');
  }
  throw new CloudError('生成星球码失败，请重试', 503, 'SESSION_CREATE_FAILED');
}

/**
 * 2. 本机脚本上传匿名聚合数据并换取 19 位固定长度短回执码（无网页会话，凭 uploadToken 鉴权）
 */
export async function uploadPlanetCodeReceipt(
  req: Request,
  rawBody: unknown,
  uploadToken: string,
  options: { now?: Date } = {},
): Promise<{
  receiptKey: string;
  expiresAt: string;
}> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const cleanUploadToken = uploadToken.trim();
  if (!isValidUploadToken(cleanUploadToken)) {
    throw new CloudError('上传凭证无效，请回到灵屿网页点击「换一个码」重新复制命令', 401, 'INVALID_UPLOAD_TOKEN');
  }
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new CloudError('上传载荷无效', 400, 'INVALID_PAYLOAD');
  }
  const rec = rawBody as Record<string, unknown>;
  const pairId = typeof rec.pairId === 'string' ? rec.pairId.trim().toLowerCase() : '';
  if (!isValidPairId(pairId)) {
    throw new CloudError('配对号格式无效，请重新复制星球码命令', 400, 'INVALID_PAYLOAD');
  }

  const now = options.now ?? new Date();
  const sanitized = sanitizePlanetCodeUploadPayload(rawBody, pairId, now);
  const uploadTokenHash = sha256Hex(cleanUploadToken);
  const ipBucketKey = hashPlanetCodeClientBucket(req, 'upload');
  const pairBucketKey = hashPlanetCodePairBucket(pairId, 'upload');
  const client = createCloudAnonClient();

  for (let attempt = 0; attempt < 5; attempt++) {
    const receiptKey = generateShortPlanetReceiptKey();
    const { data, error } = await client.rpc('lingyu_planet_code_upload', {
      p_pair_id: pairId,
      p_upload_token_hash: uploadTokenHash,
      p_short_code_hash: sha256Hex(receiptKey),
      p_payload: sanitized,
      p_ip_bucket_key: ipBucketKey,
      p_pair_bucket_key: pairBucketKey,
    });
    if (error) {
      throw new CloudError('临时上传服务暂不可用，请稍后重试', 503, 'UPLOAD_FAILED');
    }
    const res = (data ?? {}) as { status?: string; expires_at?: string };
    if (res.status === 'ok') {
      return {
        receiptKey,
        expiresAt: res.expires_at ?? new Date(now.getTime() + 600_000).toISOString(),
      };
    }
    if (res.status === 'collision') {
      continue;
    }
    if (res.status === 'expired') {
      throw new CloudError('该星球码已超过 10 分钟有效期，请回到灵屿网页点击「换一个码」', 410, 'CODE_EXPIRED');
    }
    if (res.status === 'not_found' || res.status === 'unauthorized') {
      throw new CloudError('星球码凭证无效或已失效，请回到灵屿网页点击「换一个码」', 401, 'INVALID_UPLOAD_TOKEN');
    }
    if (res.status === 'already_redeemed') {
      throw new CloudError('该星球码已被使用，如需再次同步请在灵屿网页点击「换一个码」', 409, 'CODE_ALREADY_USED');
    }
    if (res.status === 'rate_limited') {
      throw new CloudError('上传次数过多，请稍后重试或点击「换一个码」', 429, 'RATE_LIMITED');
    }
    throw new CloudError('上传数据校验未通过，请重试', 400, 'INVALID_PAYLOAD');
  }
  throw new CloudError('生成短回执码冲突，请重新运行命令', 503, 'UPLOAD_FAILED');
}

/**
 * 3. 原浏览器提交 pairId + 19 位短码 + redeemNonce（搭配 HttpOnly Cookie）兑换临时聚合数据
 */
export async function redeemPlanetCodeShortReceipt(
  req: Request,
  input: { pairId: string; receiptKey: string; redeemNonce: string },
): Promise<{
  payload: PlanetCodeReceiptPayload;
  idempotentRetry: boolean;
  expiresAt: string;
}> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const pairId = (input.pairId ?? '').trim().toLowerCase();
  const redeemNonce = (input.redeemNonce ?? '').trim();
  if (!isValidPairId(pairId) || !/^[A-Za-z0-9_-]{16,128}$/.test(redeemNonce)) {
    throw new CloudError('当前页面的星球码会话无效，请点「换一个码」重新生成', 400, 'SESSION_MISMATCH');
  }

  const parsedInput = parsePlanetReceiptInput(input.receiptKey ?? '');
  if (parsedInput.kind !== 'short_code') {
    const errMsg =
      parsedInput.kind === 'error'
        ? parsedInput.error
        : '该回执属于旧版长回执格式，请直接使用页面校验';
    throw new CloudError(errMsg, 400, 'INVALID_SHORT_CODE');
  }

  const cookieSecret = await readExistingBrowserRedeemCookieSecret();
  if (!cookieSecret) {
    throw new CloudError(
      '回执码与当前浏览器会话不匹配（可能来自其他浏览器或清除了 Cookie）。请点「换一个码」在本页重新获取。',
      403,
      'SESSION_MISMATCH',
    );
  }

  const client = await createCloudClient();
  await client.auth.getUser().catch(() => null);

  const { data, error } = await client.rpc('lingyu_planet_code_redeem', {
    p_pair_id: pairId,
    p_short_code_hash: sha256Hex(parsedInput.canonicalKey),
    p_redeem_secret_hash: hashRedeemSecret(cookieSecret, redeemNonce),
    p_ip_bucket_key: hashPlanetCodeClientBucket(req, 'redeem'),
    p_pair_bucket_key: hashPlanetCodePairBucket(pairId, 'redeem'),
  });

  if (error) {
    throw new CloudError('校验短回执码时服务暂不可用，请稍后点「重试绑定」', 503, 'REDEEM_FAILED');
  }

  const res = (data ?? {}) as {
    status?: string;
    idempotent_retry?: boolean;
    payload?: PlanetCodeReceiptPayload;
    expires_at?: string;
  };

  if (res.status === 'ok' && res.payload) {
    return {
      payload: res.payload,
      idempotentRetry: Boolean(res.idempotent_retry),
      expiresAt: res.expires_at ?? new Date().toISOString(),
    };
  }
  if (res.status === 'expired') {
    throw new CloudError(
      '这个短回执码已超过 10 分钟有效期。请点「换一个码」生成新的星球码命令并重新运行。',
      410,
      'CODE_EXPIRED',
    );
  }
  if (res.status === 'session_mismatch') {
    throw new CloudError(
      '这个回执码不属于当前浏览器页面（可能来自另一个浏览器、已刷新页面或已更换过星球码）。请点「换一个码」在本页重新获取。',
      403,
      'SESSION_MISMATCH',
    );
  }
  if (res.status === 'account_mismatch') {
    throw new CloudError(
      '这个回执码已归属其他灵屿账号，不能转移到当前账号。请点「换一个码」为当前账号重新生成。',
      403,
      'ACCOUNT_MISMATCH',
    );
  }
  if (res.status === 'already_claimed') {
    throw new CloudError(
      '这个短回执码已经完成绑定并归档，不能重复使用。如需再次同步，请点「换一个码」。',
      409,
      'CODE_ALREADY_USED',
    );
  }
  if (res.status === 'rate_limited') {
    throw new CloudError('校验次数过于频繁，请稍候片刻后再点「重试绑定」或「换一个码」。', 429, 'RATE_LIMITED');
  }
  throw new CloudError(
    '未找到这个回执码，请核对是否贴错或漏复制字符，或确认本地命令已运行成功。修正后可点「重试绑定」，也可「换一个码」。',
    404,
    'CODE_NOT_FOUND',
  );
}

/**
 * 4. 账号完成落档后认领并擦除临时 payload（锁定归属账号，防止再次使用或转移到其他账号）
 */
export async function claimPlanetCodeSession(input: {
  pairId: string;
  redeemNonce: string;
}): Promise<{ ok: true }> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const pairId = (input.pairId ?? '').trim().toLowerCase();
  const redeemNonce = (input.redeemNonce ?? '').trim();
  if (!isValidPairId(pairId) || !/^[A-Za-z0-9_-]{16,128}$/.test(redeemNonce)) {
    throw new CloudError('配对会话参数无效', 400, 'INVALID_PAYLOAD');
  }
  const cookieSecret = await readExistingBrowserRedeemCookieSecret();
  if (!cookieSecret) {
    throw new CloudError('浏览器会话校验未通过', 403, 'SESSION_MISMATCH');
  }

  const client = await createCloudClient();
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    throw new CloudError('请先登录灵屿云端账号', 401, 'UNAUTHORIZED');
  }

  const { data, error } = await client.rpc('lingyu_planet_code_claim', {
    p_pair_id: pairId,
    p_redeem_secret_hash: hashRedeemSecret(cookieSecret, redeemNonce),
  });
  if (error) {
    throw new CloudError('认领星球码会话失败', 503, 'CLAIM_FAILED');
  }
  const res = (data ?? {}) as { status?: string };
  if (res.status === 'ok' || res.status === 'not_found') {
    return { ok: true };
  }
  if (res.status === 'account_mismatch') {
    throw new CloudError('该回执码已归属其他账号', 403, 'ACCOUNT_MISMATCH');
  }
  if (res.status === 'session_mismatch') {
    throw new CloudError('浏览器会话不匹配', 403, 'SESSION_MISMATCH');
  }
  throw new CloudError('无法认领星球码会话', 400, 'CLAIM_FAILED');
}

/**
 * 5. 首次注册服务端门控核验：确认当前浏览器已完成有效的短码兑换（status = 'redeemed'、未过期、未认领、匹配 HttpOnly Cookie）
 */
export async function verifyPlanetCodeBindingForRegistration(input: {
  pairId?: unknown;
  redeemNonce?: unknown;
} | null | undefined): Promise<{ ok: true; pairId: string }> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const pairId = typeof input?.pairId === 'string' ? input.pairId.trim().toLowerCase() : '';
  const redeemNonce = typeof input?.redeemNonce === 'string' ? input.redeemNonce.trim() : '';
  if (!isValidPairId(pairId) || !/^[A-Za-z0-9_-]{16,128}$/.test(redeemNonce)) {
    throw new CloudError('请先完成本机星球码绑定，再创建灵屿账号。', 403, 'BINDING_REQUIRED');
  }
  const cookieSecret = await readExistingBrowserRedeemCookieSecret();
  if (!cookieSecret) {
    throw new CloudError(
      '当前浏览器缺少有效的本机绑定凭证，请先完成星球码绑定后再注册。',
      403,
      'BINDING_REQUIRED',
    );
  }
  const client = createCloudAnonClient();
  const { data, error } = await client.rpc('lingyu_planet_code_verify_binding', {
    p_pair_id: pairId,
    p_redeem_secret_hash: hashRedeemSecret(cookieSecret, redeemNonce),
  });
  if (error) {
    throw new CloudError('核验本机绑定状态失败，请稍后重试', 503, 'BINDING_VERIFY_FAILED');
  }
  const res = (data ?? {}) as { status?: string; pair_id?: string };
  if (res.status === 'ok') {
    return { ok: true, pairId: res.pair_id ?? pairId };
  }
  if (res.status === 'expired') {
    throw new CloudError(
      '上次本机绑定凭证已超过 10 分钟有效期，请返回绑定步骤点「换一个码」重新验证后再注册。',
      410,
      'BINDING_EXPIRED',
    );
  }
  if (res.status === 'already_claimed') {
    throw new CloudError(
      '该本机绑定凭证已被其他账号使用，请返回绑定步骤点「换一个码」重新生成。',
      409,
      'BINDING_ALREADY_USED',
    );
  }
  throw new CloudError(
    '请先在当前浏览器完成本机星球码绑定（校验 19 位短回执码），再创建灵屿账号。',
    403,
    'BINDING_REQUIRED',
  );
}
