import { createHash, createHmac, randomBytes } from 'node:crypto';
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
  canonicalizeCloudDeviceId,
  cloudEnabled,
  createCloudAnonClient,
  createCloudClient,
  hasSupabaseAuthCookie,
  resolveCloudAccountFromClient,
  resolveDefaultCloudZone,
  sanitizeUsageInsights,
  withCloudStateUsingClient,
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

export function hashPlanetCodeClientBucket(req: Request, scope: 'session' | 'upload' | 'redeem' | 'enroll'): string {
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

  const autoSyncPrepared = rec.autoSyncPrepared === true;
  const preparedHooks = Array.isArray(rec.preparedHooks)
    ? [...new Set(rec.preparedHooks.filter((t): t is CollectorToolId => typeof t === 'string' && KNOWN_TOOL_IDS.has(t as CollectorToolId)))]
    : [];
  const collectorVersion =
    typeof rec.collectorVersion === 'string' && /^[0-9a-zA-Z._-]{1,32}$/.test(rec.collectorVersion.trim())
      ? rec.collectorVersion.trim()
      : null;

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
    ...(autoSyncPrepared ? { autoSyncPrepared: true } : {}),
    ...(preparedHooks.length > 0 ? { preparedHooks } : {}),
    ...(collectorVersion ? { collectorVersion } : {}),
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
 * 为匿名/已登录均可调用的星球码 RPC（create_session / redeem）解析最安全的 Supabase 客户端：
 * - 无 Supabase 会话 Cookie 时直接返回纯 anon 客户端，免除多余 Auth 往返；
 * - 携带会话 Cookie 时先经 resolveCloudAccountFromClient 核验/续期：
 *   - 会话有效或无感续期成功：返回已认证客户端，使 Postgres auth.uid() 绑定当前账号；
 *   - 会话已过期/撤销/无效（401）：已清理死 Cookie，回落到纯 anon 客户端，
 *     避免向 PostgREST 发送失效 Authorization JWT 触发 PGRST301 导致 503 阻断首次注册。
 */
export async function resolvePlanetCodeRpcClient(deps?: {
  hasAuthCookie?: boolean;
  createAuthClient?: typeof createCloudClient;
  createAnonClient?: typeof createCloudAnonClient;
}) {
  const hasAuthCookie =
    typeof deps?.hasAuthCookie === 'boolean'
      ? deps.hasAuthCookie
      : hasSupabaseAuthCookie((await cookies()).getAll());
  const makeAnon = deps?.createAnonClient ?? createCloudAnonClient;
  if (!hasAuthCookie) {
    return makeAnon();
  }
  const makeAuth = deps?.createAuthClient ?? createCloudClient;
  const authClient = await makeAuth();
  try {
    await resolveCloudAccountFromClient(authClient, { hasAuthCookie: true });
    return authClient;
  } catch (error) {
    if (error instanceof CloudError && error.status === 401) {
      return makeAnon();
    }
    throw error;
  }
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

  const client = await resolvePlanetCodeRpcClient();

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
  enrollmentRegistered: boolean;
  enrollExpiresAt: string | null;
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

  // 解析可选的一步持续采集入网登记（仅含 claimSecretHash，绝不含明文凭证，也绝不提前写入任何账号或设备表）
  const rawEnroll = rec.enroll && typeof rec.enroll === 'object' && !Array.isArray(rec.enroll)
    ? (rec.enroll as Record<string, unknown>)
    : null;
  const enrollClaimSecretHash =
    rawEnroll && typeof rawEnroll.claimSecretHash === 'string' && /^[0-9a-f]{64}$/i.test(rawEnroll.claimSecretHash.trim())
      ? rawEnroll.claimSecretHash.trim().toLowerCase()
      : null;
  const enrollDeviceId = enrollClaimSecretHash
    ? canonicalizeCloudDeviceId(
        typeof rawEnroll?.deviceId === 'string' && rawEnroll.deviceId.trim()
          ? rawEnroll.deviceId.trim()
          : `machine:${sanitized.machineHash}`,
      )
    : null;
  const enrollDeviceLabel = '灵屿本机采集器';
  const enrollCollectorVersion =
    rawEnroll && typeof rawEnroll.collectorVersion === 'string' && /^[0-9a-zA-Z._-]{1,32}$/.test(rawEnroll.collectorVersion.trim())
      ? rawEnroll.collectorVersion.trim()
      : (sanitized.collectorVersion ?? '0.2.1');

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
      const expiresAt = res.expires_at ?? new Date(now.getTime() + 600_000).toISOString();
      let enrollmentRegistered = false;
      let enrollExpiresAt: string | null = null;
      if (enrollClaimSecretHash && enrollDeviceId) {
        const enrollTtlMs = Math.max(resolvePlanetCodeTtlSeconds() * 1000, 20 * 60 * 1000);
        const candidateEnrollExpiresAt = new Date(now.getTime() + enrollTtlMs).toISOString();
        const { data: enData, error: enErr } = await client.rpc('lingyu_planet_code_register_enrollment', {
          p_pair_id: pairId,
          p_upload_token_hash: uploadTokenHash,
          p_claim_secret_hash: enrollClaimSecretHash,
          p_device_id: enrollDeviceId,
          p_device_label: enrollDeviceLabel,
          p_collector_version: enrollCollectorVersion,
          p_enroll_expires_at: candidateEnrollExpiresAt,
        });
        const enRes = (enData ?? {}) as { status?: string; enroll_expires_at?: string };
        if (!enErr && enRes.status === 'ok') {
          enrollmentRegistered = true;
          enrollExpiresAt = enRes.enroll_expires_at ?? candidateEnrollExpiresAt;
        } else {
          throw new CloudError('采集组件入网准备失败，请重试原命令', 503, 'ENROLL_REGISTER_FAILED');
        }
      }
      return {
        receiptKey,
        expiresAt,
        enrollmentRegistered,
        enrollExpiresAt,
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

  const client = await resolvePlanetCodeRpcClient();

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
}): Promise<{
  ok: true;
  enrollmentStatus: 'approved' | 'already_exchanged' | 'no_enrollment' | 'expired';
  deviceId?: string | null;
}> {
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

  const redeemSecretHash = hashRedeemSecret(cookieSecret, redeemNonce);
  let enrollmentStatus: 'approved' | 'already_exchanged' | 'no_enrollment' | 'expired' = 'no_enrollment';
  let deviceId: string | null = null;

  // 若本会话登记了本机持续采集入网，凭同一浏览器 HttpOnly Cookie + redeemNonce + auth.uid() 原子批准设备归属
  try {
    const accountZone = await withCloudStateUsingClient(client, userData.user, (st) => st.zone, false);
    const bindingLogicalDate = getLogicalDate(new Date(), accountZone);
    const { data: appData, error: appErr } = await client.rpc('lingyu_planet_code_approve_enrollment', {
      p_pair_id: pairId,
      p_redeem_secret_hash: redeemSecretHash,
      p_binding_logical_date: bindingLogicalDate,
      p_account_zone: accountZone,
    });
    if (!appErr && appData && typeof appData === 'object') {
      const aRes = appData as { status?: string; device_id?: string };
      if (aRes.status === 'account_mismatch') {
        throw new CloudError('该回执码已归属其他账号', 403, 'ACCOUNT_MISMATCH');
      }
      if (aRes.status === 'session_mismatch') {
        throw new CloudError('浏览器会话不匹配', 403, 'SESSION_MISMATCH');
      }
      if (aRes.status === 'approved' || aRes.status === 'already_exchanged' || aRes.status === 'expired') {
        enrollmentStatus = aRes.status;
        deviceId = aRes.device_id ?? null;
      }
    }
  } catch (err) {
    if (err instanceof CloudError) throw err;
    // 兼容尚未执行 0009 迁移的旧库环境，不阻断原 claim 擦除
  }

  const { data, error } = await client.rpc('lingyu_planet_code_claim', {
    p_pair_id: pairId,
    p_redeem_secret_hash: redeemSecretHash,
  });
  if (error) {
    throw new CloudError('认领星球码会话失败', 503, 'CLAIM_FAILED');
  }
  const res = (data ?? {}) as { status?: string };
  if (res.status === 'ok' || res.status === 'not_found') {
    return { ok: true, enrollmentStatus, deviceId };
  }
  if (res.status === 'account_mismatch') {
    throw new CloudError('该回执码已归属其他账号', 403, 'ACCOUNT_MISMATCH');
  }
  if (res.status === 'session_mismatch') {
    throw new CloudError('浏览器会话不匹配', 403, 'SESSION_MISMATCH');
  }
  throw new CloudError('无法认领星球码会话', 400, 'CLAIM_FAILED');
}

const ENROLL_DEVICE_ACCESS_TTL_SEC = 7 * 24 * 3600;
const ENROLL_DEVICE_REFRESH_TTL_SEC = 90 * 24 * 3600;

/**
 * 6. 本机采集组件凭 0600 落盘的 claimSecret 兑换仅限 usage:write 的设备级凭证（单次消费、绝不泄漏登录态）
 */
export async function exchangePlanetCodeEnrollment(
  req: Request,
  input: {
    pairId: string;
    claimSecret: string;
    deviceId?: string;
    deviceLabel?: string;
  },
  options: { now?: Date } = {},
): Promise<
  | { status: 'pending_approval' }
  | {
      status: 'ok';
      deviceId: string;
      accessToken: string;
      accessExpiresAt: string;
      refreshToken: string;
      refreshExpiresAt: string;
      bindingLogicalDate: string;
      accountZone: string;
      scope: 'usage:write';
    }
> {
  if (!cloudEnabled()) {
    throw new CloudError('当前未启用云端服务', 503, 'CLOUD_UNAVAILABLE');
  }
  const pairId = (input.pairId ?? '').trim().toLowerCase();
  const claimSecret = (input.claimSecret ?? '').trim();
  if (!isValidPairId(pairId) || claimSecret.length < 20 || claimSecret.length > 128 || /\s/.test(claimSecret)) {
    throw new CloudError('入网凭证参数无效', 400, 'INVALID_PAYLOAD');
  }

  const now = options.now ?? new Date();
  // The same short-lived claim can recover a lost response without rotating device credentials.
  const accessToken = `lyd_at_${createHmac('sha256', claimSecret).update(`lingyu:enroll:access:${pairId}`).digest('base64url')}`;
  const refreshToken = `lyd_rt_${createHmac('sha256', claimSecret).update(`lingyu:enroll:refresh:${pairId}`).digest('base64url')}`;
  const accessExpiresAt = new Date(now.getTime() + ENROLL_DEVICE_ACCESS_TTL_SEC * 1000).toISOString();
  const refreshExpiresAt = new Date(now.getTime() + ENROLL_DEVICE_REFRESH_TTL_SEC * 1000).toISOString();
  const canonicalDeviceId = input.deviceId ? canonicalizeCloudDeviceId(input.deviceId) : '';
  const deviceLabel = '灵屿本机采集器';

  const client = createCloudAnonClient();
  const { data, error } = await client.rpc('lingyu_planet_code_exchange_enrollment', {
    p_pair_id: pairId,
    p_claim_secret_hash: sha256Hex(claimSecret),
    p_device_id: canonicalDeviceId || null,
    p_device_label: deviceLabel,
    p_access_hash: sha256Hex(accessToken),
    p_access_expires_at: accessExpiresAt,
    p_refresh_hash: sha256Hex(refreshToken),
    p_refresh_expires_at: refreshExpiresAt,
    p_ip_bucket_key: hashPlanetCodeClientBucket(req, 'enroll'),
  });
  if (error) {
    throw new CloudError('入网换证服务暂不可用，请稍后重试', 503, 'ENROLL_EXCHANGE_FAILED');
  }

  const res = (data ?? {}) as {
    status?: string;
    device_id?: string;
    binding_logical_date?: string;
    account_zone?: string;
    access_expires_at?: string;
    refresh_expires_at?: string;
  };
  if (res.status === 'pending_approval') {
    return { status: 'pending_approval' };
  }
  if (res.status === 'ok' && res.device_id) {
    return {
      status: 'ok',
      deviceId: res.device_id,
      accessToken,
      accessExpiresAt: res.access_expires_at ?? accessExpiresAt,
      refreshToken,
      refreshExpiresAt: res.refresh_expires_at ?? refreshExpiresAt,
      bindingLogicalDate: res.binding_logical_date ?? getLogicalDate(now, resolveDefaultCloudZone()),
      accountZone: res.account_zone ?? resolveDefaultCloudZone(),
      scope: 'usage:write',
    };
  }
  if (res.status === 'expired') {
    throw new CloudError('入网授权已过期，请在灵屿网页重新发起绑定', 410, 'CODE_EXPIRED');
  }
  if (res.status === 'already_exchanged') {
    throw new CloudError('该入网会话已完成换证，不可重复兑换', 410, 'ENROLL_ALREADY_EXCHANGED');
  }
  if (res.status === 'rate_limited') {
    throw new CloudError('入网轮询过于频繁，请稍后重试', 429, 'RATE_LIMITED');
  }
  throw new CloudError('入网凭证校验未通过', 403, 'ENROLL_SECRET_INVALID');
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
