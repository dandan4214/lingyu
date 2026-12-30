import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  aggregateHourlyBuckets,
  computeRichness,
  computeSurpriseProbability,
  generateAdoptionCandidates,
  generatePlanet,
  hashString,
  HOURLY_HARD_CAP,
  inferAmbienceFromHours,
  MIN_ACTIVE_TOKENS,
  TILES_PER_PLANET,
  type AmbienceType,
  type HourlyTokenBucket,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';

import {
  getLogicalDateForTime,
  getZonedDateTimeParts,
  isValidTimeZone,
  shiftCalendarDate,
  type UsageInsightsSummary,
} from '@lingyu/collector';
import { generateArchivedPlanet } from '../lib/archivedPlanet.ts';
import type { AdoptionDraw } from '../lib/adoptionDraw.ts';

import {
  selectLandmarkForTile,
  type LandmarkRegistry,
} from '../renderer/landmarkLibrary.ts';

export type { UsageInsightsSummary };

let cachedServerRegistry: { filePath: string; mtimeMs: number; data: LandmarkRegistry } | null = null;

function loadServerLandmarkRegistry(): LandmarkRegistry | null {
  const candidates = [
    path.resolve(process.cwd(), 'public/assets/landmarks/registry.json'),
    path.resolve(process.cwd(), 'apps/web/public/assets/landmarks/registry.json'),
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    try {
      const stat = fs.statSync(p);
      if (
        cachedServerRegistry &&
        cachedServerRegistry.filePath === p &&
        cachedServerRegistry.mtimeMs === stat.mtimeMs
      ) {
        return cachedServerRegistry.data;
      }
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as LandmarkRegistry;
      cachedServerRegistry = { filePath: p, mtimeMs: stat.mtimeMs, data: parsed };
      return parsed;
    } catch {
      // 解析失败时不缓存 null，下次可重试
    }
  }
  return null;
}

export class PlanetSettingsLockedError extends Error {
  readonly statusCode = 409;
  constructor(message = '当前星球已有已点亮地块，种子与母题已锁定以防换芯；如需尝试其他星球请切换至沙盒模式') {
    super(message);
    this.name = 'PlanetSettingsLockedError';
  }
}

export class PlanetNameLockedError extends Error {
  readonly statusCode = 409;
  constructor(message = '这颗星球的专属星名已定格锁定，不可再次更改') {
    super(message);
    this.name = 'PlanetNameLockedError';
  }
}

export class PlanetAdoptionConflictError extends Error {
  readonly statusCode = 409;
}

export interface DailyTileUsage {
  /** 逻辑日 YYYY-MM-DD（凌晨 04:00 切日） */
  logicalDate: string;
  /** 已分配到的地皮序号 0..29（未满 1k 有效门槛时为 null） */
  tileIndex: number | null;
  /** 首次点亮时永久锁定的奇观主景 ID，防止奇观池扩容或重排导致历史星球漂移 */
  landmarkId?: string | null;
  /** 0..23 小时桶 */
  hourly: Record<string, number>;
  /** 当日是否包含手动录入数据（用于在真实模式及分享卡上透明标注） */
  hasManualEntry?: boolean;
  /** 用户当日选填的一句话足迹记录（记录今天干了什么、Token 主要用在哪些方面，最多 120 字） */
  dailyNote?: string | null;
  /** 后台判定并锁定的隐藏彩蛋 */
  easterEggUnlocked: boolean;
  /** 是否已在次日 04:00 定格 */
  frozen: boolean;
  updatedAt: string;
}

export interface ArchivedPlanetRecord {
  id: string;
  planetNumber: number;
  /** 是否为首次同步历史日志凝结的 0 号「回忆星球」 */
  isMemoryPlanet?: boolean;
  /** 是否为多星球展柜演示样板（非用户真实封存） */
  isDemoSample?: boolean;
  /** 该星球是否包含手动录入数据 */
  hasManualEntries?: boolean;
  planetSeed: string;
  planetName: string;
  theme: PlanetTheme;
  themeOverride?: PlanetTheme | 'auto';
  startedAt: string;
  sealedAt: string;
  litDays: number;
  totalTokens: number;
  peakDayTokens: number;
  dominantAmbience: AmbienceType;
  mediumCounts: Partial<Record<MediumType, number>>;
  tiles: HydratedTileRecord[];
}

export interface StoredPlanetProfile {
  deviceId: string;
  planetSeed: string;
  themeOverride: PlanetTheme | 'auto';
  /** 首次领养星球时用户自定义的专属名称（命名后锁定） */
  customPlanetName?: string | null;
  /** 星球名称是否已锁定（首次领养命名完成后置为 true） */
  planetNameLocked?: boolean;
  adoptionDraw?: AdoptionDraw;
  createdAt: string;
  /** 当前星球起始水位线（YYYY-MM-DD），早于此逻辑日的同步桶直接丢弃 */
  planetStartDate?: string | null;
  /** 所有已归档星球（含 0 号回忆星球）已消耗过的逻辑日，防止重复同步刷星 */
  archivedDates?: string[];
  /** 是否已完成首次同步回忆星球分流检查 */
  memoryPlanetChecked?: boolean;
  /** 用户是否已响应过「0 号回忆星」凝结引导弹窗（选凝结或从零开始后均置 true） */
  memoryPlanetOfferDismissed?: boolean;
  days: Record<string, DailyTileUsage>;
  archivedPlanets: ArchivedPlanetRecord[];
  /** 本地多工具 AI 用量看板指标摘要（仅用于看板展示，绝不影响地皮成长计算） */
  usageInsights?: UsageInsightsSummary | null;
  /** 最近一次同步到达时间 ISO（用于云端网页搭桥实时感知） */
  lastSyncAt?: string | null;
  /** 云端网页搭桥回传的早于今日的历史小时桶，用于公网凝结「0 号回忆星」（确认或跳过后即清空） */
  bridgePastBuckets?: IncomingHourlyBucket[];
}

export interface HydratedTileRecord {
  tileIndex: number;
  logicalDate: string | null;
  lit: boolean;
  frozen: boolean;
  tokens: number;
  ambience: AmbienceType;
  easterEggUnlocked: boolean;
  /** 该地皮当日是否包含手动录入数据 */
  hasManualEntry?: boolean;
  /** 用户选填的当日一句话记录（今天干了什么、Token 用在哪） */
  dailyNote?: string | null;
  /** 首次点亮时锁定的奇观主景 ID（历史旧数据可能为空，渲染端自动走 HRW 兜底） */
  landmarkId?: string | null;
  hourly: Record<string, number>;
}

export type CloudBindingEvidenceSource =
  | 'active_device'
  | 'synced_history'
  | 'adopted_legacy';

export interface CloudBindingEvidence {
  /** 服务端权威判定：当前账号是否已完成有效本机绑定（含一次性导入或活跃设备，绝不凭今日 Token=0 否认已绑） */
  hasBinding: boolean;
  /** 当前活跃未撤销的云端采集设备数（仅真实设备级凭证，不含一次性星球码） */
  activeDeviceCount: number;
  /** 活跃采集设备最近一次真实上报时间（ISO 字符串；无活跃设备或未曾上报时为 null） */
  lastDeviceReportAt: string | null;
  /** 是否存在已撤销且无其他活跃设备的授权 */
  hasRevokedDeviceOnly: boolean;
  /** 绑定权威证据来源 */
  sources: CloudBindingEvidenceSource[];
}

export interface PlanetSnapshotResponse {
  deviceId: string;
  planetNumber: number;
  planetSeed: string;
  /** 当前星球生效名称（优先用户自定义名，否则为引擎生成默认名） */
  planetName: string;
  /** 用户自定义的专属星名（未命名时为 null） */
  customPlanetName: string | null;
  /** 当前星球名称是否已定格锁定（首次领养命名后锁定不可改） */
  planetNameLocked: boolean;
  themeOverride: PlanetTheme | 'auto';
  planetStartDate: string | null;
  /** 当前星球是否已破土（破土后真实模式锁定种子与母题，防止换芯） */
  settingsLocked: boolean;
  /** 当前培育星球是否包含手动录入记录 */
  hasManualEntries: boolean;
  currentLogicalDate: string;
  nextFreezeIso: string;
  litDays: number;
  /** 满 30 块待封存期间暂存给下一颗星球的有效天数 */
  pendingOverflowDays: number;
  todayTokens: number;
  todayTileIndex: number | null;
  totalTokens: number;
  tiles: HydratedTileRecord[];
  archivedPlanets: ArchivedPlanetRecord[];
  /** 是否尚未处理过「0 号回忆星」凝结引导（用于前端决定是否探测本机历史日志） */
  memoryPlanetOfferPending?: boolean;
  /** 本地多工具 AI 用量看板指标摘要（旧存档缺省时为 null） */
  usageInsights?: UsageInsightsSummary | null;
  /** 最近一次同步到达时间 ISO（用于云端网页搭桥实时感知） */
  lastSyncAt?: string | null;
  /** 历史已体验地貌列表（含重复项以保留频次，用于新星领养未探索地貌优先权重） */
  seenMedia?: MediumType[];
  /** 云端账号的服务端权威绑定证据（用于登录后统一路由判定，避免依赖浏览器 localStorage） */
  bindingEvidence?: CloudBindingEvidence;
}

export interface IncomingHourlyBucket {
  logicalDate: string;
  hour: number;
  tokens: number;
}

/**
 * 按凌晨 04:00 切日规则计算逻辑日 YYYY-MM-DD（支持显式账号 IANA 时区）
 */
export function getLogicalDate(now = new Date(), timeZone?: string): string {
  return getLogicalDateForTime(now, timeZone);
}

/**
 * 计算距离下一次凌晨 04:00 定格的 ISO 时间戳（支持显式账号 IANA 时区）
 */
export function getNextFreezeDate(now = new Date(), timeZone?: string): Date {
  if (!timeZone || !isValidTimeZone(timeZone)) {
    const next = new Date(now);
    next.setHours(4, 0, 0, 0);
    if (now.getHours() >= 4) {
      next.setDate(next.getDate() + 1);
    }
    return next;
  }
  const cur = getZonedDateTimeParts(now, timeZone);
  const baseDate = `${cur.year}-${String(cur.month).padStart(2, '0')}-${String(cur.day).padStart(2, '0')}`;
  const targetDate = cur.hour >= 4 ? shiftCalendarDate(baseDate, 1) : baseDate;
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const targetWallMs = Date.UTC(ty!, tm! - 1, td!, 4, 0, 0);
  let guess = targetWallMs;
  for (let i = 0; i < 3; i++) {
    const p = getZonedDateTimeParts(new Date(guess), timeZone);
    const actualWallMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0);
    const diff = targetWallMs - actualWallMs;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export const DEFAULT_ACCOUNT_ID = 'default';

export function sanitizeAccountId(accountId?: string | null): string {
  if (!accountId || accountId === DEFAULT_ACCOUNT_ID) return DEFAULT_ACCOUNT_ID;
  const cleaned = accountId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 48) : DEFAULT_ACCOUNT_ID;
}

export function resolveDataRootDir(customDir?: string): string {
  const dir = customDir ?? process.env.LINGYU_DATA_DIR ?? path.resolve(process.cwd(), '../../.lingyu-data');
  // 兼容 cwd 就在 monorepo 根目录或 apps/web 两种情况
  return dir.endsWith('.lingyu-data') && !fs.existsSync(path.dirname(dir))
    ? path.resolve(process.cwd(), '.lingyu-data')
    : dir;
}

function resolveDataFilePath(customDir?: string, accountId?: string): string {
  const root = resolveDataRootDir(customDir);
  const safeId = sanitizeAccountId(accountId);
  // default 账号继续使用根目录 state.json，100% 向后兼容已有数据；其他账号严格隔离在 accounts/<id>/state.json
  if (safeId === DEFAULT_ACCOUNT_ID) {
    return path.join(root, 'state.json');
  }
  return path.join(root, 'accounts', safeId, 'state.json');
}

function collectArchivedDates(
  archivedPlanets: ReadonlyArray<ArchivedPlanetRecord>,
  existing?: ReadonlyArray<string>,
): string[] {
  const set = new Set<string>();
  if (Array.isArray(existing)) {
    for (const d of existing) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
        set.add(d);
      }
    }
  }
  for (const pl of archivedPlanets) {
    if (!Array.isArray(pl.tiles)) continue;
    for (const t of pl.tiles) {
      if (t.lit && typeof t.logicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.logicalDate)) {
        set.add(t.logicalDate);
      }
    }
  }
  return [...set].sort();
}

function getNextFormalPlanetNumber(archivedPlanets: ReadonlyArray<ArchivedPlanetRecord>): number {
  const formalCount = archivedPlanets.filter((p) => !p.isMemoryPlanet && p.planetNumber > 0).length;
  return formalCount + 1;
}

function hasAssignedTiles(profile: StoredPlanetProfile): boolean {
  return Object.values(profile.days).some((day) => day.tileIndex !== null);
}

/**
 * 统计当前账号已封存星系与当前星球已点亮地皮中出现过的地貌列表（保留频次），
 * 供 generateAdoptionCandidates 做「未体验地貌优先」保鲜抽选。
 */
export function collectSeenMediaFromProfile(profile: StoredPlanetProfile): MediumType[] {
  const seen: MediumType[] = [];
  for (const arc of profile.archivedPlanets) {
    if (arc.isDemoSample) continue;
    if (arc.mediumCounts && Object.keys(arc.mediumCounts).length > 0) {
      for (const [m, count] of Object.entries(arc.mediumCounts)) {
        const n = Math.max(0, Math.round(Number(count) || 0));
        for (let i = 0; i < n; i++) {
          seen.push(m as MediumType);
        }
      }
    } else if (Array.isArray(arc.tiles) && arc.tiles.length > 0) {
      const arcPlanet = generateArchivedPlanet(arc);
      for (const t of arc.tiles) {
        if (!t.lit) continue;
        const m = arcPlanet.tiles[t.tileIndex]?.medium;
        if (m) seen.push(m);
      }
    }
  }
  const curPlanet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  for (const day of Object.values(profile.days)) {
    if (day.tileIndex === null || day.tileIndex < 0 || day.tileIndex >= TILES_PER_PLANET) continue;
    const total = aggregateHourlyBuckets(hourlyRecordToBuckets(day.hourly));
    if (total < MIN_ACTIVE_TOKENS) continue;
    const m = curPlanet.tiles[day.tileIndex]?.medium;
    if (m) seen.push(m);
  }
  return seen;
}

export function createDefaultProfile(): StoredPlanetProfile {
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return {
    deviceId: `dev_${crypto.randomBytes(8).toString('hex')}`,
    planetSeed: `LY-2026-${randSuffix}`,
    themeOverride: 'auto',
    customPlanetName: null,
    planetNameLocked: false,
    createdAt: new Date().toISOString(),
    planetStartDate: null,
    archivedDates: [],
    memoryPlanetChecked: false,
    days: {},
    archivedPlanets: [],
    usageInsights: null,
  };
}

export function loadProfile(customDir?: string, accountId?: string): StoredPlanetProfile {
  const filePath = resolveDataFilePath(customDir, accountId);
  if (!fs.existsSync(filePath)) {
    const initial = createDefaultProfile();
    saveProfile(initial, customDir, accountId);
    return initial;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPlanetProfile>;
    if (!parsed || typeof parsed.planetSeed !== 'string' || !parsed.days || typeof parsed.days !== 'object' || Array.isArray(parsed.days)) {
      throw new Error('Invalid state file');
    }
    const archivedPlanets = Array.isArray(parsed.archivedPlanets) ? parsed.archivedPlanets : [];
    const days = parsed.days ?? {};
    return {
      deviceId: parsed.deviceId || `dev_${crypto.randomBytes(8).toString('hex')}`,
      planetSeed: parsed.planetSeed,
      themeOverride: parsed.themeOverride ?? 'auto',
      customPlanetName:
        typeof parsed.customPlanetName === 'string' && parsed.customPlanetName.trim()
          ? parsed.customPlanetName.trim().slice(0, 24)
          : null,
      planetNameLocked: Boolean(parsed.planetNameLocked),
      adoptionDraw: typeof parsed.adoptionDraw?.roundId === 'string' && /^[a-f0-9]{16}$/.test(parsed.adoptionDraw.roundId)
        ? {
            roundId: parsed.adoptionDraw.roundId,
            refreshed: Boolean(parsed.adoptionDraw.refreshed),
            ...(parsed.adoptionDraw.basis ? { basis: parsed.adoptionDraw.basis } : {}),
          }
        : undefined,
      createdAt: parsed.createdAt ?? new Date().toISOString(),
      planetStartDate:
        typeof parsed.planetStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.planetStartDate)
          ? parsed.planetStartDate
          : null,
      archivedDates: collectArchivedDates(archivedPlanets, parsed.archivedDates),
      memoryPlanetChecked:
        typeof parsed.memoryPlanetChecked === 'boolean'
          ? parsed.memoryPlanetChecked
          : archivedPlanets.length > 0 || Object.keys(days).length > 0,
      memoryPlanetOfferDismissed:
        typeof parsed.memoryPlanetOfferDismissed === 'boolean'
          ? parsed.memoryPlanetOfferDismissed
          : archivedPlanets.some((p) => p.isMemoryPlanet),
      days,
      archivedPlanets,
      usageInsights:
        parsed.usageInsights &&
        typeof parsed.usageInsights === 'object' &&
        Array.isArray(parsed.usageInsights.byTool)
          ? parsed.usageInsights
          : null,
    };
  } catch {
    const fallback = createDefaultProfile();
    saveProfile(fallback, customDir, accountId);
    return fallback;
  }
}

const accountWriteQueues = new Map<string, Promise<unknown>>();

/**
 * 进程内按账号存档路径隔离的串行写队列锁（P1-7）：
 * 防止采集器同步、手动录入与封存并发读写同一份 state.json 导致丢更新。
 */
export async function withAccountWriteLock<T>(
  fn: () => T | Promise<T>,
  customDir?: string,
  accountId?: string,
): Promise<T> {
  const key = resolveDataFilePath(customDir, accountId);
  const prev = accountWriteQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  accountWriteQueues.set(key, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (accountWriteQueues.get(key) === chained) {
      accountWriteQueues.delete(key);
    }
  }
}

export function saveProfile(profile: StoredPlanetProfile, customDir?: string, accountId?: string): void {
  const filePath = resolveDataFilePath(customDir, accountId);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(profile, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function hourlyRecordToBuckets(hourly?: Record<string, number> | null): HourlyTokenBucket[] {
  if (!hourly || typeof hourly !== 'object') return [];
  const out: HourlyTokenBucket[] = [];
  for (const [hStr, tokens] of Object.entries(hourly)) {
    const hour = Number(hStr);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!Number.isFinite(tokens) || tokens <= 0) continue;
    out.push({ hour, tokens });
  }
  return out;
}

function buildMemoryPlanetRecord(
  profile: StoredPlanetProfile,
  pastBuckets: ReadonlyArray<IncomingHourlyBucket>,
  now: Date,
  landmarkRegistry: LandmarkRegistry | null,
  options?: { seedOverride?: string; themeOverride?: PlanetTheme | 'auto'; minDays?: number },
): { archived: ArchivedPlanetRecord; consumedDates: string[] } | null {
  const byDate = new Map<string, Record<string, number>>();
  for (const b of pastBuckets) {
    const safeTokens = Math.min(Math.max(0, Math.round(Number(b.tokens) || 0)), HOURLY_HARD_CAP);
    if (safeTokens <= 0) continue;
    let hourly = byDate.get(b.logicalDate);
    if (!hourly) {
      hourly = {};
      byDate.set(b.logicalDate, hourly);
    }
    hourly[String(b.hour)] = safeTokens;
  }

  const activeDates: Array<{ logicalDate: string; hourly: Record<string, number>; tokens: number }> = [];
  for (const logicalDate of [...byDate.keys()].sort()) {
    const hourly = byDate.get(logicalDate)!;
    const tokens = aggregateHourlyBuckets(hourlyRecordToBuckets(hourly));
    if (tokens >= MIN_ACTIVE_TOKENS) {
      activeDates.push({ logicalDate, hourly, tokens });
    }
  }

  const minDays = options?.minDays ?? 2;
  if (activeDates.length < minDays) return null;

  const selected = activeDates.slice(-TILES_PER_PLANET);
  const memHash = hashString(`MEM:${profile.deviceId}:${selected[0]!.logicalDate}:${selected.length}`)
    .toString(16)
    .toUpperCase()
    .slice(0, 4)
    .padStart(4, '0');
  const memSeed = options?.seedOverride?.trim() || `LY-MEM-${memHash}`;
  const memPlanet = generatePlanet(
    memSeed,
    options?.themeOverride && options.themeOverride !== 'auto'
      ? { themeOverride: options.themeOverride }
      : {},
  );
  const revealQueue = [...memPlanet.tiles]
    .sort((a, b) => a.revealOrder - b.revealOrder)
    .map((t) => t.index);

  const byTileIndex = new Map<
    number,
    { logicalDate: string; hourly: Record<string, number>; tokens: number; landmarkId: string | null; easterEggUnlocked: boolean }
  >();
  const usedLandmarks = new Set<string>();
  const mediumCounts: Partial<Record<MediumType, number>> = {};
  const allBuckets: HourlyTokenBucket[] = [];
  let totalTokens = 0;
  let peakDayTokens = 0;

  selected.forEach((entry, idx) => {
    const tileIndex = revealQueue[idx];
    if (tileIndex === undefined) return;
    const tileMeta = memPlanet.tiles[tileIndex];
    const buckets = hourlyRecordToBuckets(entry.hourly);
    totalTokens += entry.tokens;
    if (entry.tokens > peakDayTokens) peakDayTokens = entry.tokens;
    allBuckets.push(...buckets);
    const medium = tileMeta?.medium ?? 'land';
    mediumCounts[medium] = (mediumCounts[medium] ?? 0) + 1;

    let landmarkId: string | null = null;
    if (tileMeta && landmarkRegistry) {
      const picked = selectLandmarkForTile(landmarkRegistry, tileMeta.medium, tileMeta.seed, 'auto', {
        excludeIds: usedLandmarks,
      });
      if (picked) {
        landmarkId = picked.id;
        usedLandmarks.add(picked.id);
      }
    }

    const richness = computeRichness(entry.tokens);
    const prob = computeSurpriseProbability(richness);
    const roll = (hashString(`EGG:${profile.deviceId}:${memSeed}:${entry.logicalDate}`) % 10_000) / 10_000;

    byTileIndex.set(tileIndex, {
      logicalDate: entry.logicalDate,
      hourly: entry.hourly,
      tokens: entry.tokens,
      landmarkId,
      easterEggUnlocked: roll < prob,
    });
  });

  const tiles: HydratedTileRecord[] = Array.from({ length: TILES_PER_PLANET }, (_, tileIndex) => {
    const rec = byTileIndex.get(tileIndex);
    if (!rec) {
      return {
        tileIndex,
        logicalDate: null,
        lit: false,
        frozen: true,
        tokens: 0,
        ambience: 'noon',
        easterEggUnlocked: false,
        landmarkId: null,
        hourly: {},
      };
    }
    return {
      tileIndex,
      logicalDate: rec.logicalDate,
      lit: true,
      frozen: true,
      tokens: rec.tokens,
      ambience: inferAmbienceFromHours(hourlyRecordToBuckets(rec.hourly)),
      easterEggUnlocked: rec.easterEggUnlocked,
      landmarkId: rec.landmarkId,
      hourly: rec.hourly,
    };
  });

  const archived: ArchivedPlanetRecord = {
    id: `pl_mem_${crypto.randomBytes(5).toString('hex')}`,
    planetNumber: 0,
    isMemoryPlanet: true,
    planetSeed: memSeed,
    planetName: `回忆星 · ${memPlanet.name}`,
    theme: memPlanet.theme,
    themeOverride: 'auto',
    startedAt: selected[0]!.logicalDate,
    sealedAt: now.toISOString(),
    litDays: selected.length,
    totalTokens,
    peakDayTokens,
    dominantAmbience: inferAmbienceFromHours(allBuckets),
    mediumCounts,
    tiles,
  };

  return {
    archived,
    consumedDates: [...byDate.keys()].sort(),
  };
}

/**
 * 确定性分配并更新每日地皮状态：
 * - 严格按 revealOrder 依次点亮 30 块地皮
 * - 单小时超过 20M 自动硬截断防刷
 * - 早于 currentLogicalDate 的日期自动定格（frozen = true）
 * - 严格遵循 planetStartDate 水位线与 archivedDates 排除集，封存后重复同步不会重复点亮新星
 * - 全新用户首次同步存在 >=2 天历史记录时，自动将历史足迹凝结为 0 号「回忆星球」并从今天起开启第 1 颗正式星球
 */
type IngestOptions = {
  mode?: 'set' | 'add';
  now?: Date;
  timeZone?: string;
  enableMemoryPlanet?: boolean;
  deferUntilAdopted?: boolean;
  source?: 'collector' | 'manual';
  usageInsights?: UsageInsightsSummary | null;
};

export function ingestHourlyUsage(
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  options: IngestOptions & { customDir?: string; accountId?: string } = {},
) {
  const profile = loadProfile(options.customDir, options.accountId);
  const result = applyHourlyUsage(profile, buckets, options);
  saveProfile(profile, options.customDir, options.accountId);
  return result;
}

export function applyHourlyUsage(
  profile: StoredPlanetProfile,
  buckets: ReadonlyArray<IncomingHourlyBucket>,
  options: IngestOptions = {},
) {
  const mode = options.mode ?? 'set';
  const now = options.now ?? new Date();
  const timeZone = options.timeZone;
  const currentLogicalDate = getLogicalDate(now, timeZone);
  const landmarkRegistry = loadServerLandmarkRegistry();
  const deferTiles = options.deferUntilAdopted && !profile.planetNameLocked && !hasAssignedTiles(profile);

  // 按时间先后归类，确保最早的有效使用日先分到 revealOrder=0 的第一块地皮
  const sorted = [...buckets]
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.logicalDate) && Number.isInteger(b.hour) && b.hour >= 0 && b.hour <= 23)
    .sort((a, b) => (a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate)));

  let memoryPlanetCreated: ArchivedPlanetRecord | null = null;

  // P0-2：全新空档案首次全量同步时，若包含 >=2 天历史有效日志，先凝结为 0 号「回忆星球」，保护未来 30 天旅程
  const isFreshProfile =
    options.enableMemoryPlanet !== false &&
    mode === 'set' &&
    !profile.memoryPlanetChecked &&
    profile.archivedPlanets.length === 0 &&
    Object.keys(profile.days).length === 0 &&
    !profile.planetStartDate;

  if (isFreshProfile && sorted.length > 0) {
    const pastBuckets = sorted.filter((b) => b.logicalDate < currentLogicalDate);
    const memoryRes = buildMemoryPlanetRecord(profile, pastBuckets, now, landmarkRegistry);
    if (memoryRes) {
      memoryPlanetCreated = memoryRes.archived;
      profile.archivedPlanets = [memoryRes.archived, ...profile.archivedPlanets];
      profile.archivedDates = collectArchivedDates(profile.archivedPlanets, [
        ...(profile.archivedDates ?? []),
        ...memoryRes.consumedDates,
      ]);
      profile.planetStartDate = currentLogicalDate;
      profile.memoryPlanetChecked = true;
    } else if (sorted.some((b) => Math.round(Number(b.tokens) || 0) >= MIN_ACTIVE_TOKENS)) {
      profile.memoryPlanetChecked = true;
    }
  }

  const planet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  // 按 revealOrder 排序的地皮索引队列
  const revealQueue = [...planet.tiles]
    .sort((a, b) => a.revealOrder - b.revealOrder)
    .map((t) => t.index);

  const usedTileIndices = new Set<number>();
  const usedLandmarkIds = new Set<string>();
  for (const day of Object.values(profile.days)) {
    if (day.tileIndex !== null && day.tileIndex >= 0 && day.tileIndex < TILES_PER_PLANET) {
      usedTileIndices.add(day.tileIndex);
    }
    if (day.landmarkId) {
      usedLandmarkIds.add(day.landmarkId);
    }
  }

  // P0-1：按水位线与已归档日期集合硬过滤，阻止历史或已封存日期重复点亮新星球
  const archivedDateSet = new Set(profile.archivedDates ?? []);
  const startDateWatermark = profile.planetStartDate ?? null;

  const updatedDatesSet = new Set<string>();
  let newlyLitCount = 0;
  let skippedArchivedCount = 0;

  for (const b of sorted) {
    if (archivedDateSet.has(b.logicalDate) || (startDateWatermark && b.logicalDate < startDateWatermark)) {
      skippedArchivedCount += 1;
      continue;
    }

    const safeTokens = Math.min(Math.max(0, Math.round(Number(b.tokens) || 0)), HOURLY_HARD_CAP);
    if (safeTokens <= 0 && mode === 'add') continue;

    let day = profile.days[b.logicalDate];
    if (!day) {
      day = {
        logicalDate: b.logicalDate,
        tileIndex: null,
        hourly: {},
        easterEggUnlocked: false,
        frozen: b.logicalDate < currentLogicalDate,
        updatedAt: now.toISOString(),
      };
      profile.days[b.logicalDate] = day;
    }

    const hourKey = String(b.hour);
    const prevVal = day.hourly[hourKey] ?? 0;
    const nextVal = mode === 'add' ? Math.min(HOURLY_HARD_CAP, prevVal + safeTokens) : safeTokens;
    if (nextVal > 0) day.hourly[hourKey] = nextVal;
    else delete day.hourly[hourKey];
    if (options.source === 'manual' && safeTokens > 0) {
      day.hasManualEntry = true;
    }

    day.updatedAt = now.toISOString();
    updatedDatesSet.add(b.logicalDate);
  }

  // 统一按日期先后检查破土点亮、彩蛋判定与 04:00 定格
  for (const logicalDate of Object.keys(profile.days).sort()) {
    const day = profile.days[logicalDate]!;
    day.frozen = logicalDate < currentLogicalDate;
    const total = aggregateHourlyBuckets(hourlyRecordToBuckets(day.hourly));

    if (!deferTiles && day.tileIndex === null && total >= MIN_ACTIVE_TOKENS) {
      const nextTile = revealQueue.find((idx) => !usedTileIndices.has(idx));
      if (nextTile !== undefined) {
        day.tileIndex = nextTile;
        usedTileIndices.add(nextTile);
        newlyLitCount += 1;
      }
    }

    // 首次点亮（或旧档案尚未写入 landmarkId）时永久锁定奇观主景 ID，同星球内尽量不重复
    if (day.tileIndex !== null && !day.landmarkId && total >= MIN_ACTIVE_TOKENS && landmarkRegistry) {
      const tileMeta = planet.tiles[day.tileIndex];
      if (tileMeta) {
        const picked = selectLandmarkForTile(landmarkRegistry, tileMeta.medium, tileMeta.seed, 'auto', {
          excludeIds: usedLandmarkIds,
        });
        if (picked) {
          day.landmarkId = picked.id;
          usedLandmarkIds.add(picked.id);
        }
      }
    }

    if (day.tileIndex !== null && !day.easterEggUnlocked && total >= MIN_ACTIVE_TOKENS) {
      const richness = computeRichness(total);
      const prob = computeSurpriseProbability(richness);
      const roll = (hashString(`EGG:${profile.deviceId}:${profile.planetSeed}:${logicalDate}`) % 10_000) / 10_000;
      if (roll < prob) {
        day.easterEggUnlocked = true;
      }
    }
  }

  if (options.usageInsights && typeof options.usageInsights === 'object') {
    profile.usageInsights = options.usageInsights;
  }

  return {
    snapshot: buildPlanetSnapshot(profile, now, timeZone),
    newlyLitCount,
    updatedDates: [...updatedDatesSet].sort(),
    skippedArchivedCount,
    memoryPlanetCreated,
  };
}

type PlanetSettings = { planetSeed?: string; themeOverride?: PlanetTheme | 'auto'; resetDays?: boolean };

export function updatePlanetSettings(
  patch: PlanetSettings,
  options: { now?: Date; customDir?: string; accountId?: string } = {},
): PlanetSnapshotResponse {
  const profile = loadProfile(options.customDir, options.accountId);
  const result = applyPlanetSettings(profile, patch, options.now);
  saveProfile(profile, options.customDir, options.accountId);
  return result;
}

export function applyPlanetSettings(profile: StoredPlanetProfile, patch: PlanetSettings, now = new Date()) {
  const nextSeed = patch.planetSeed && patch.planetSeed.trim().length > 0 ? patch.planetSeed.trim().slice(0, 48) : undefined;
  const nextTheme = patch.themeOverride;

  // P0-3：只要当前星球已有点亮记录且非显式重置，服务端强制拒绝修改种子与母题，守住生长锁定不变量
  if (!patch.resetDays && hasAssignedTiles(profile)) {
    const seedChanging = nextSeed !== undefined && nextSeed !== profile.planetSeed;
    const themeChanging = nextTheme !== undefined && nextTheme !== profile.themeOverride;
    if (seedChanging || themeChanging) {
      throw new PlanetSettingsLockedError();
    }
  }

  if (nextSeed !== undefined) {
    if (profile.planetSeed !== nextSeed) delete profile.adoptionDraw;
    profile.planetSeed = nextSeed;
  }
  if (nextTheme !== undefined) {
    profile.themeOverride = nextTheme;
  }
  if (patch.resetDays) {
    profile.days = {};
  }
  return buildPlanetSnapshot(profile, now);
}

/**
 * 首次领养星球时选定候选星（可选）并定格专属星名（命名完成后即永久锁定，不可再改）
 */
export function applyAdoptionDraw(profile: StoredPlanetProfile, refresh = false): AdoptionDraw {
  if (profile.planetNameLocked || hasAssignedTiles(profile)) {
    throw new PlanetAdoptionConflictError('当前星球已确定，请继续养成。');
  }
  const draw = profile.adoptionDraw;
  const keepRound = draw && (!refresh || draw.refreshed);
  if (keepRound && draw.basis) return draw;
  profile.adoptionDraw = {
    roundId: keepRound ? draw.roundId : crypto.randomBytes(8).toString('hex'),
    refreshed: keepRound ? draw.refreshed : Boolean(draw && refresh),
    basis: getAdoptionBasis(profile),
  };
  return profile.adoptionDraw;
}

function getAdoptionBasis(profile: StoredPlanetProfile): NonNullable<AdoptionDraw['basis']> {
  return {
    planetSeed: profile.planetSeed,
    planetNumber: getNextFormalPlanetNumber(profile.archivedPlanets),
    seenMedia: collectSeenMediaFromProfile(profile),
  };
}

type PlanetAdoptionOptions = {
  candidateIndex?: number;
  candidateSeed?: string;
  roundId?: string;
  timeZone?: string;
};

export function applyPlanetName(
  profile: StoredPlanetProfile,
  rawName: string,
  now = new Date(),
  options: PlanetAdoptionOptions = {},
): PlanetSnapshotResponse {
  const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 24);
  const { candidateIndex, candidateSeed, roundId, timeZone } = options;
  if (profile.planetNameLocked) {
    // A response can be lost after the winning adoption has been saved. Only
    // replay the exact pick encoded in the saved seed; other picks stay locked.
    if (candidateSeed === profile.planetSeed && cleaned === profile.customPlanetName &&
        typeof roundId === 'string' && /^[0-9a-f]{16}$/.test(roundId) &&
        candidateIndex !== undefined && Number.isInteger(candidateIndex) && candidateIndex >= 0 && candidateIndex <= 2 &&
        new RegExp(`-R${roundId}-P\\d+C${candidateIndex + 1}(?:X\\d+)?$`).test(candidateSeed)) {
      return buildPlanetSnapshot(profile, now, timeZone);
    }
    throw new PlanetNameLockedError();
  }
  if (!cleaned) {
    throw new Error('请为你的星球起一个名字（1–24 字）');
  }
  if ((roundId !== undefined || candidateSeed !== undefined) &&
      (typeof roundId !== 'string' || !/^[0-9a-f]{16}$/.test(roundId) ||
        typeof candidateSeed !== 'string' || !candidateSeed || candidateIndex === undefined)) {
    throw new Error('候选星球信息无效，请重新寻星');
  }
  if (profile.adoptionDraw && !hasAssignedTiles(profile) && profile.adoptionDraw.roundId !== roundId) {
    throw new PlanetAdoptionConflictError('候选批次已更新，请刷新后再选择。');
  }
  if (candidateIndex !== undefined) {
    if (!Number.isInteger(candidateIndex) || candidateIndex < 0 || candidateIndex > 2) {
      throw new Error('候选星球序号无效，请从 0、1、2 中选择');
    }
    if (hasAssignedTiles(profile)) {
      throw new PlanetAdoptionConflictError('这颗星球已有点亮地块。请刷新，继续为当前星球命名。');
    }
    const { planetSeed, planetNumber, seenMedia } = profile.adoptionDraw?.basis ?? getAdoptionBasis(profile);
    const chosen = generateAdoptionCandidates(planetSeed, planetNumber, seenMedia, roundId)[candidateIndex as 0 | 1 | 2];
    if (candidateSeed !== undefined && chosen.seed !== candidateSeed) {
      throw new PlanetAdoptionConflictError('候选星球已变更，请刷新或换一批后再选择。');
    }
    profile.planetSeed = chosen.seed;
    profile.themeOverride = 'auto';
  }
  profile.customPlanetName = cleaned;
  profile.planetNameLocked = true;
  delete profile.adoptionDraw;
  return applyHourlyUsage(profile, [], { now, timeZone, enableMemoryPlanet: false }).snapshot;
}

export function lockPlanetName(
  rawName: string,
  options: PlanetAdoptionOptions & { customDir?: string; now?: Date; accountId?: string } = {},
): PlanetSnapshotResponse {
  const profile = loadProfile(options.customDir, options.accountId);
  const snap = applyPlanetName(profile, rawName, options.now ?? new Date(), {
    candidateIndex: options.candidateIndex,
    candidateSeed: options.candidateSeed,
    roundId: options.roundId,
  });
  saveProfile(profile, options.customDir, options.accountId);
  return snap;
}

/**
 * 为已点亮的某块地皮（或当日地皮）保存/更新一句话记录（今天干了什么、Token 用在哪些方面）
 */
export function applyTileDailyNote(
  profile: StoredPlanetProfile,
  input: { logicalDate?: string | null; tileIndex?: number | null; note: string },
  now = new Date(),
): PlanetSnapshotResponse {
  const cleanedNote = input.note.trim().replace(/\s+/g, ' ').slice(0, 120);
  let targetDay: DailyTileUsage | undefined;
  if (input.logicalDate && profile.days[input.logicalDate]) {
    targetDay = profile.days[input.logicalDate];
  } else if (typeof input.tileIndex === 'number' && Number.isInteger(input.tileIndex)) {
    targetDay = Object.values(profile.days).find((d) => d.tileIndex === input.tileIndex);
  } else {
    const today = getLogicalDate(now);
    targetDay = profile.days[today];
  }
  if (!targetDay) {
    throw new Error('这块地块还没有点亮记录，等今天破土后再来写一句话吧');
  }
  targetDay.dailyNote = cleanedNote || null;
  targetDay.updatedAt = now.toISOString();
  return buildPlanetSnapshot(profile, now);
}

export function saveTileDailyNote(
  input: { logicalDate?: string | null; tileIndex?: number | null; note: string },
  options: { customDir?: string; now?: Date; accountId?: string } = {},
): PlanetSnapshotResponse {
  const profile = loadProfile(options.customDir, options.accountId);
  const snap = applyTileDailyNote(profile, input, options.now ?? new Date());
  saveProfile(profile, options.customDir, options.accountId);
  return snap;
}

/**
 * 封存当前星球至个人星系，并生成下一颗全新星球开启新 30 天周期
 */
type SealOptions = { now?: Date; timeZone?: string; nextSeed?: string; force?: boolean; deferUntilAdopted?: boolean };

export function sealCurrentPlanetAndStartNext(
  options: SealOptions & { customDir?: string; accountId?: string } = {},
): { archived: ArchivedPlanetRecord; snapshot: PlanetSnapshotResponse } {
  const profile = loadProfile(options.customDir, options.accountId);
  const result = sealPlanet(profile, options);
  saveProfile(profile, options.customDir, options.accountId);
  return result;
}

export function sealPlanet(profile: StoredPlanetProfile, options: SealOptions = {}) {
  const now = options.now ?? new Date();
  const timeZone = options.timeZone;
  const snap = buildPlanetSnapshot(profile, now, timeZone);

  if (!options.force && snap.litDays < TILES_PER_PLANET) {
    throw new Error(`当前仅点亮 ${snap.litDays}/${TILES_PER_PLANET} 块地块，需 30 天全亮后才可正式封存`);
  }

  const planet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  const mediumCounts: Partial<Record<MediumType, number>> = {};
  let peakDayTokens = 0;
  const allBuckets: HourlyTokenBucket[] = [];
  const dates: string[] = [];

  for (const t of snap.tiles) {
    if (t.lit) {
      const m = planet.tiles[t.tileIndex]?.medium ?? 'land';
      mediumCounts[m] = (mediumCounts[m] ?? 0) + 1;
      if (t.tokens > peakDayTokens) peakDayTokens = t.tokens;
      if (t.logicalDate) dates.push(t.logicalDate);
      allBuckets.push(...hourlyRecordToBuckets(t.hourly));
    }
  }
  dates.sort();

  const landmarkRegistry = loadServerLandmarkRegistry();
  const sealedUsedLandmarks = new Set<string>();
  for (const t of snap.tiles) {
    if (t.landmarkId) sealedUsedLandmarks.add(t.landmarkId);
  }
  const sealedTiles: HydratedTileRecord[] = snap.tiles.map((t) => {
    let landmarkId = t.landmarkId ?? null;
    if (t.lit && !landmarkId && landmarkRegistry) {
      const tileMeta = planet.tiles[t.tileIndex];
      if (tileMeta) {
        const picked = selectLandmarkForTile(landmarkRegistry, tileMeta.medium, tileMeta.seed, 'auto', {
          excludeIds: sealedUsedLandmarks,
        });
        if (picked) {
          landmarkId = picked.id;
          sealedUsedLandmarks.add(picked.id);
        }
      }
    }
    return { ...t, landmarkId, frozen: true };
  });

  const archived: ArchivedPlanetRecord = {
    id: `pl_${crypto.randomBytes(6).toString('hex')}`,
    planetNumber: getNextFormalPlanetNumber(profile.archivedPlanets),
    hasManualEntries: snap.hasManualEntries,
    planetSeed: profile.planetSeed,
    planetName: profile.customPlanetName?.trim() || planet.name,
    theme: planet.theme,
    themeOverride: profile.themeOverride,
    startedAt: dates[0] ?? getLogicalDate(new Date(profile.createdAt), timeZone),
    sealedAt: now.toISOString(),
    litDays: snap.litDays,
    totalTokens: snap.totalTokens,
    peakDayTokens,
    dominantAmbience: inferAmbienceFromHours(allBuckets),
    mediumCounts,
    tiles: sealedTiles,
  };

  const sealedDateSet = new Set(dates);
  // P1-5：满 30 块待封存期间产生的新有效日期，暂存并自动结转至下一颗新星球，绝不丢失
  const overflowBuckets: IncomingHourlyBucket[] = [];
  const overflowDates: string[] = [];
  for (const [logicalDate, day] of Object.entries(profile.days).sort(([a], [b]) => a.localeCompare(b))) {
    if (day.tileIndex !== null || sealedDateSet.has(logicalDate)) continue;
    const buckets = hourlyRecordToBuckets(day.hourly);
    if (aggregateHourlyBuckets(buckets) < MIN_ACTIVE_TOKENS) continue;
    overflowDates.push(logicalDate);
    for (const b of buckets) {
      overflowBuckets.push({ logicalDate, hour: b.hour, tokens: b.tokens });
    }
  }

  profile.archivedPlanets = [archived, ...profile.archivedPlanets];
  profile.archivedDates = collectArchivedDates(profile.archivedPlanets, [
    ...(profile.archivedDates ?? []),
    ...dates,
  ]);
  profile.planetStartDate = overflowDates[0] ?? getLogicalDate(now, timeZone);
  profile.memoryPlanetChecked = true;
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  profile.planetSeed = options.nextSeed?.trim() || `LY-2026-${randSuffix}`;
  profile.themeOverride = 'auto';
  profile.customPlanetName = null;
  profile.planetNameLocked = false;
  delete profile.adoptionDraw;
  profile.createdAt = now.toISOString();
  profile.days = {};

  if (overflowBuckets.length > 0) {
    const carried = applyHourlyUsage(profile, overflowBuckets, {
      mode: 'set',
      now,
      timeZone,
      enableMemoryPlanet: false,
      deferUntilAdopted: options.deferUntilAdopted,
    });
    return {
      archived,
      snapshot: carried.snapshot,
    };
  }
  return {
    archived,
    snapshot: buildPlanetSnapshot(profile, now, timeZone),
  };
}

function projectUsageInsightsForLogicalDate(
  insights: UsageInsightsSummary | null | undefined,
  currentLogicalDate: string,
): UsageInsightsSummary | null {
  if (!insights) return null;
  if (insights.todayLogicalDate === currentLogicalDate) return insights;
  // 跨 04:00 新逻辑日尚未有新上传时，绝不把昨日 today 诊断数据污染到今日视图
  return {
    ...insights,
    todayLogicalDate: currentLogicalDate,
    todayEffectiveTokens: 0,
    todayInputTokens: 0,
    todayOutputTokens: 0,
    todayCacheCreationTokens: 0,
    todayCacheReadTokens: 0,
    todayEstimatedUsd: 0,
    todayCacheSavedUsd: 0,
    todayRequestsCount: 0,
    todayAvgTokensPerRequest: 0,
    todayCacheReadReportedEntries: 0,
    todayCacheReadMissingEntries: 0,
    burnRatePerMin: 0,
    todayActiveMinutes: 0,
    hourlyToday: Array.from({ length: 24 }, () => 0),
    busiestHour: null,
    todayActiveHours: 0,
    yesterdaySameTimeEffectiveTokens: null,
    todayVsYesterdayPct: null,
  };
}

export function buildPlanetSnapshot(
  profile: StoredPlanetProfile,
  now = new Date(),
  timeZone?: string,
): PlanetSnapshotResponse {
  const currentLogicalDate = getLogicalDate(now, timeZone);
  const byTileIndex = new Map<number, DailyTileUsage>();
  let totalTokens = 0;

  for (const day of Object.values(profile.days)) {
    const dayTokens = aggregateHourlyBuckets(hourlyRecordToBuckets(day.hourly));
    totalTokens += dayTokens;
    if (day.tileIndex !== null && day.tileIndex >= 0 && day.tileIndex < TILES_PER_PLANET) {
      byTileIndex.set(day.tileIndex, day);
    }
  }

  const tiles: HydratedTileRecord[] = Array.from({ length: TILES_PER_PLANET }, (_, tileIndex) => {
    const day = byTileIndex.get(tileIndex);
    if (!day) {
      return {
        tileIndex,
        logicalDate: null,
        lit: false,
        frozen: false,
        tokens: 0,
        ambience: 'noon',
        easterEggUnlocked: false,
        landmarkId: null,
        hourly: {},
      };
    }
    const buckets = hourlyRecordToBuckets(day.hourly);
    const tokens = aggregateHourlyBuckets(buckets);
    return {
      tileIndex,
      logicalDate: day.logicalDate,
      lit: tokens >= MIN_ACTIVE_TOKENS,
      frozen: day.logicalDate < currentLogicalDate,
      tokens,
      ambience: inferAmbienceFromHours(buckets),
      easterEggUnlocked: day.easterEggUnlocked,
      hasManualEntry: Boolean(day.hasManualEntry),
      dailyNote: day.dailyNote ?? null,
      landmarkId: day.landmarkId ?? null,
      hourly: day.hourly,
    };
  });

  const todayDay = profile.days[currentLogicalDate];
  const todayTokens = todayDay ? aggregateHourlyBuckets(hourlyRecordToBuckets(todayDay.hourly)) : 0;
  const litDays = tiles.filter((t) => t.lit).length;
  const hasManualEntries = Object.values(profile.days).some((d) => Boolean(d.hasManualEntry));
  const pendingOverflowDays =
    litDays >= TILES_PER_PLANET
      ? Object.values(profile.days).filter(
          (d) =>
            d.tileIndex === null &&
            aggregateHourlyBuckets(hourlyRecordToBuckets(d.hourly)) >= MIN_ACTIVE_TOKENS,
        ).length
      : 0;

  const generatedPlanet = generatePlanet(
    profile.planetSeed,
    profile.themeOverride === 'auto' ? {} : { themeOverride: profile.themeOverride },
  );
  const customPlanetName = profile.customPlanetName?.trim() || null;

  return {
    deviceId: profile.deviceId,
    planetNumber: getNextFormalPlanetNumber(profile.archivedPlanets),
    planetSeed: profile.planetSeed,
    planetName: customPlanetName || generatedPlanet.name,
    customPlanetName,
    planetNameLocked: Boolean(profile.planetNameLocked),
    themeOverride: profile.themeOverride,
    planetStartDate: profile.planetStartDate ?? null,
    settingsLocked: litDays > 0 || hasAssignedTiles(profile),
    hasManualEntries,
    currentLogicalDate,
    nextFreezeIso: getNextFreezeDate(now, timeZone).toISOString(),
    litDays,
    pendingOverflowDays,
    todayTokens,
    todayTileIndex: todayDay?.tileIndex ?? null,
    totalTokens,
    tiles,
    archivedPlanets: profile.archivedPlanets,
    memoryPlanetOfferPending:
      !profile.memoryPlanetOfferDismissed &&
      !profile.archivedPlanets.some((p) => p.isMemoryPlanet),
    usageInsights: projectUsageInsightsForLogicalDate(profile.usageInsights, currentLogicalDate),
    lastSyncAt: profile.lastSyncAt ?? profile.usageInsights?.updatedAt ?? null,
    seenMedia: collectSeenMediaFromProfile(profile),
  };
}

export interface MemoryPlanetOfferSummary {
  eligible: boolean;
  pastDays: number;
  totalTokens: number;
  earliestDate: string | null;
  latestDate: string | null;
}

/**
 * 检查本机历史日志是否足够为当前账号凝结一颗「0 号回忆星」
 * 仅统计早于 today 且尚未归档的有效使用日（>= 1k Token），满 2 天即可凝结
 */
export function summarizePastHistoryForMemory(
  profile: StoredPlanetProfile,
  buckets: IncomingHourlyBucket[],
  now: Date = new Date(),
  timeZone?: string,
): MemoryPlanetOfferSummary {
  if (profile.memoryPlanetOfferDismissed || profile.archivedPlanets.some((p) => p.isMemoryPlanet)) {
    return { eligible: false, pastDays: 0, totalTokens: 0, earliestDate: null, latestDate: null };
  }
  const currentLogicalDate = getLogicalDate(now, timeZone);
  const archived = new Set(profile.archivedDates ?? []);
  const byDate = new Map<string, Record<string, number>>();
  for (const b of buckets) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.logicalDate) || !Number.isInteger(b.hour) || b.hour < 0 || b.hour > 23) continue;
    if (b.logicalDate >= currentLogicalDate || archived.has(b.logicalDate)) continue;
    const safeTokens = Math.min(Math.max(0, Math.round(Number(b.tokens) || 0)), HOURLY_HARD_CAP);
    if (safeTokens <= 0) continue;
    const hourly = byDate.get(b.logicalDate) ?? {};
    hourly[String(b.hour)] = safeTokens;
    byDate.set(b.logicalDate, hourly);
  }
  const activeDates: Array<{ date: string; tokens: number }> = [];
  for (const date of [...byDate.keys()].sort()) {
    const tokens = aggregateHourlyBuckets(hourlyRecordToBuckets(byDate.get(date)!));
    if (tokens >= MIN_ACTIVE_TOKENS) {
      activeDates.push({ date, tokens });
    }
  }
  if (activeDates.length < 2) {
    return { eligible: false, pastDays: activeDates.length, totalTokens: 0, earliestDate: null, latestDate: null };
  }
  const selected = activeDates.slice(-TILES_PER_PLANET);
  return {
    eligible: true,
    pastDays: selected.length,
    totalTokens: selected.reduce((sum, d) => sum + d.tokens, 0),
    earliestDate: selected[0]?.date ?? null,
    latestDate: selected[selected.length - 1]?.date ?? null,
  };
}

/**
 * 按用户主动确认，将早于今天的历史足迹凝结为「0 号回忆星」收入个人星系，
 * 同时保持第 1 颗正式星球从今天起算，绝不污染当前培育星。
 */
export function forgeMemoryPlanetForProfile(
  profile: StoredPlanetProfile,
  buckets: IncomingHourlyBucket[],
  now: Date = new Date(),
  options?: { seedOverride?: string; themeOverride?: PlanetTheme | 'auto'; timeZone?: string },
): { memoryPlanet: ArchivedPlanetRecord | null; snapshot: PlanetSnapshotResponse } {
  const timeZone = options?.timeZone;
  const existing = profile.archivedPlanets.find((p) => p.isMemoryPlanet) ?? null;
  if (existing) {
    profile.memoryPlanetChecked = true;
    profile.memoryPlanetOfferDismissed = true;
    delete profile.bridgePastBuckets;
    return { memoryPlanet: existing, snapshot: buildPlanetSnapshot(profile, now, timeZone) };
  }
  const currentLogicalDate = getLogicalDate(now, timeZone);
  const archived = new Set(profile.archivedDates ?? []);
  const pastBuckets = buckets.filter(
    (b) =>
      /^\d{4}-\d{2}-\d{2}$/.test(b.logicalDate) &&
      b.logicalDate < currentLogicalDate &&
      !archived.has(b.logicalDate),
  );
  const memoryRes = buildMemoryPlanetRecord(profile, pastBuckets, now, loadServerLandmarkRegistry(), {
    seedOverride: options?.seedOverride,
    themeOverride: options?.themeOverride,
    minDays: options?.seedOverride ? 1 : 2,
  });
  if (memoryRes) {
    profile.archivedPlanets = [memoryRes.archived, ...profile.archivedPlanets];
    profile.archivedDates = collectArchivedDates(profile.archivedPlanets, [
      ...(profile.archivedDates ?? []),
      ...memoryRes.consumedDates,
    ]);
    if (!profile.planetStartDate || (!hasAssignedTiles(profile) && profile.planetStartDate < currentLogicalDate)) {
      profile.planetStartDate = currentLogicalDate;
    }
  }
  profile.memoryPlanetChecked = true;
  profile.memoryPlanetOfferDismissed = true;
  delete profile.bridgePastBuckets;
  return {
    memoryPlanet: memoryRes?.archived ?? null,
    snapshot: buildPlanetSnapshot(profile, now, timeZone),
  };
}

export function dismissMemoryPlanetOfferForProfile(
  profile: StoredPlanetProfile,
  now: Date = new Date(),
  timeZone?: string,
): PlanetSnapshotResponse {
  const currentLogicalDate = getLogicalDate(now, timeZone);
  // 跳过 0 号回忆星后，立即将新星起始水位线锁定在今天，防止后续扫描将历史天数混入第 1 颗正式新星
  if (!profile.planetStartDate || (!hasAssignedTiles(profile) && profile.planetStartDate < currentLogicalDate)) {
    profile.planetStartDate = currentLogicalDate;
  }
  if (!hasAssignedTiles(profile)) {
    for (const dateKey of Object.keys(profile.days)) {
      if (dateKey < currentLogicalDate) delete profile.days[dateKey];
    }
  }
  profile.memoryPlanetChecked = true;
  profile.memoryPlanetOfferDismissed = true;
  delete profile.bridgePastBuckets;
  return buildPlanetSnapshot(profile, now, timeZone);
}

export function forgeMemoryPlanetLocal(
  buckets: IncomingHourlyBucket[],
  options: { customDir?: string; accountId?: string; now?: Date } = {},
): { memoryPlanet: ArchivedPlanetRecord | null; snapshot: PlanetSnapshotResponse } {
  const now = options.now ?? new Date();
  const profile = loadProfile(options.customDir, options.accountId);
  const res = forgeMemoryPlanetForProfile(profile, buckets, now);
  saveProfile(profile, options.customDir, options.accountId);
  return res;
}

export function dismissMemoryPlanetOfferLocal(
  options: { customDir?: string; accountId?: string; now?: Date } = {},
): PlanetSnapshotResponse {
  const now = options.now ?? new Date();
  const profile = loadProfile(options.customDir, options.accountId);
  const snapshot = dismissMemoryPlanetOfferForProfile(profile, now);
  saveProfile(profile, options.customDir, options.accountId);
  return snapshot;
}
