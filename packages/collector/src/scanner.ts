import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {
  aggregateUsageEntries,
  summarizeUsageInsights,
  type CollectorToolId,
  type DailyHourlySummary,
  type RawUsageEntry,
  type UsageInsightsSummary,
} from './parser.ts';

export interface DetectedHarnessSubtypes {
  antigravityApp: boolean;
  antigravityKettuCli: boolean;
  workbuddyDesktop: boolean;
  workbuddyCodeCli: boolean;
  opencodeSqlite: boolean;
  opencodeLegacyJson: boolean;
  clineExtension: boolean;
  rooCodeExtension: boolean;
}

export interface ScanOptions {
  /** 仅扫描最近 N 天（默认 30 天） */
  days?: number;
  /** 自定义 Claude Code 日志根目录（默认 ~/.claude/projects） */
  claudeDir?: string;
  /** 自定义 Codex 日志根目录（默认 ~/.codex/sessions） */
  codexDir?: string;
  /** 自定义 Antigravity / Kettu 单个 brain 目录（便于单测） */
  antigravityDir?: string;
  /** 自定义 Antigravity / Kettu 多个 brain 目录（默认 ~/.gemini/antigravity-cli/brain 与 ~/.gemini/antigravity/brain） */
  antigravityDirs?: string[];
  /** 自定义 WorkBuddy 日志根目录（默认 ~/.workbuddy-ai/projects 与 ~/.codebuddy/projects） */
  workbuddyDir?: string;
  /** 自定义 WorkBuddy 多个日志根目录（便于区分桌面端与 WorkBuddy Code CLI） */
  workbuddyDirs?: string[];
  /** 自定义 Gemini CLI 日志根目录（默认 ~/.gemini/tmp） */
  geminiDir?: string;
  /** 自定义 OpenCode 历史消息 JSON 目录（默认 ~/.local/share/opencode/storage/message） */
  opencodeDir?: string;
  /** 自定义 OpenCode SQLite 数据库路径（默认 ~/.local/share/opencode/opencode.db，严格只读） */
  opencodeDbPath?: string;
  /** 自定义 Cline / Roo Code 单个任务目录（便于单测） */
  clineDir?: string;
  /** 自定义 Cline / Roo Code 多个任务目录 */
  clineDirs?: string[];
  /** 可选当前时间（用于确定性计算燃烧速率与今日逻辑日） */
  now?: Date;
  /** 可选账号 IANA 时区（如 Asia/Shanghai；跨时区设备严格按账号时区 04:00 切日） */
  timeZone?: string;
}

/**
 * 与星球码 / sync-script / 桌面端共享的稳定匿名设备指纹（仅对主机特征单向 SHA-256 截断 12 位，不含任何隐私明文）
 */
export function computeStableMachineHash(opts?: {
  hostname?: string;
  homedir?: string;
  platform?: string;
  arch?: string;
}): string {
  const raw = [
    opts?.hostname ?? os.hostname(),
    opts?.homedir ?? os.homedir(),
    opts?.platform ?? os.platform(),
    opts?.arch ?? os.arch(),
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
}

/**
 * 同一机器在桌面采集、Harness 运行时与星球码入口共享的规范设备标识（machine:<12hex>）
 */
export function computeStableMachineDeviceId(opts?: {
  hostname?: string;
  homedir?: string;
  platform?: string;
  arch?: string;
}): string {
  const explicit = process.env.LINGYU_DEVICE_ID?.trim();
  if (explicit) {
    const cleaned = explicit.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 48);
    if (cleaned.length >= 4) return cleaned;
  }
  return `machine:${computeStableMachineHash(opts)}`;
}

export interface ScanDiagnosticSummary {
  readErrors: number;
  parseErrors: number;
  sqliteErrors: number;
  unreadableDirs: number;
  affectedTools: CollectorToolId[];
  filesExamined: number;
}

export interface ScanResult {
  buckets: DailyHourlySummary[];
  claudeFilesScanned: number;
  codexFilesScanned: number;
  antigravityFilesScanned: number;
  workbuddyFilesScanned: number;
  geminiFilesScanned: number;
  opencodeFilesScanned: number;
  opencodeSqliteRowsScanned?: number;
  clineFilesScanned: number;
  rawEntriesFound: number;
  totalEffectiveTokens: number;
  /** 命中 mtime + size 增量缓存而跳过磁盘重读的文件数 */
  cacheHits: number;
  /** 子形态/存储来源探测标记（区分 Kettu CLI vs Antigravity App、WorkBuddy 桌面 vs CLI、OpenCode SQLite vs 旧 JSON、Cline vs Roo） */
  harnessSubtypes?: DetectedHarnessSubtypes;
  /** 仅含计数的非敏感读取/解析诊断摘要（不含任何路径、堆栈或原文） */
  diagnostics?: ScanDiagnosticSummary;
  /** 多工具/模型族/速率/费用看板摘要（纯本地统计，绝不影响地皮成长） */
  insights: UsageInsightsSummary;
}

interface FileMeta {
  filePath: string;
  mtimeMs: number;
  size: number;
}

interface ClaudeCachedFile {
  mtimeMs: number;
  size: number;
  readErrors?: number;
  parseErrors?: number;
  anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }>;
  byMsgId: Array<{ key: string; ms: number; entry: RawUsageEntry }>;
}

interface SimpleCachedFile {
  mtimeMs: number;
  size: number;
  readErrors?: number;
  parseErrors?: number;
  entries: Array<{ ms: number; entry: RawUsageEntry }>;
}

interface KeyedCachedFile {
  mtimeMs: number;
  size: number;
  readErrors?: number;
  parseErrors?: number;
  anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }>;
  byKey: Array<{ key: string; ms: number; entry: RawUsageEntry }>;
}

interface SqliteCachedDb {
  fingerprint: string;
  cutoffBucketMs: number;
  rowsScanned: number;
  parseErrors?: number;
  anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }>;
  byKey: Array<{ key: string; ms: number; entry: RawUsageEntry }>;
}

const claudeFileCache = new Map<string, ClaudeCachedFile>();
const codexFileCache = new Map<string, SimpleCachedFile>();
const antigravityFileCache = new Map<string, SimpleCachedFile>();
const workbuddyFileCache = new Map<string, KeyedCachedFile>();
const geminiFileCache = new Map<string, SimpleCachedFile>();
const opencodeFileCache = new Map<string, KeyedCachedFile>();
const opencodeSqliteCache = new Map<string, SqliteCachedDb>();
const clineFileCache = new Map<string, SimpleCachedFile>();

/** 清空增量扫描缓存（主要用于测试隔离或手动强制全量重扫） */
export function clearScanCache(): void {
  claudeFileCache.clear();
  codexFileCache.clear();
  antigravityFileCache.clear();
  workbuddyFileCache.clear();
  geminiFileCache.clear();
  opencodeFileCache.clear();
  opencodeSqliteCache.clear();
  clineFileCache.clear();
}

/**
 * 读取可选非负数值：所有候选字段均缺失时严格返回 undefined，避免把缺字段误判为 0。
 */
function readOptionalNonNegNumber(...values: unknown[]): number | undefined {
  for (const val of values) {
    if (val === undefined || val === null || val === '') continue;
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

interface SqliteDatabaseLike {
  prepare(sql: string): { all(...params: unknown[]): Array<Record<string, unknown>> };
  close(): void;
}

interface NodeSqliteModuleLike {
  DatabaseSync: new (path: string, options?: { readOnly?: boolean; open?: boolean }) => SqliteDatabaseLike;
}

const requireFromHere = createRequire(import.meta.url);
let cachedSqliteModule: NodeSqliteModuleLike | null | undefined;

function loadNodeSqliteSync(): NodeSqliteModuleLike | null {
  if (cachedSqliteModule !== undefined) return cachedSqliteModule;
  try {
    const mod = requireFromHere('node:sqlite') as NodeSqliteModuleLike;
    cachedSqliteModule = mod && typeof mod.DatabaseSync === 'function' ? mod : null;
  } catch {
    cachedSqliteModule = null;
  }
  return cachedSqliteModule;
}

function collectFilesByPredicate(
  rootDir: string,
  cutoffMs: number,
  predicate: (fileName: string, fullPath: string) => boolean,
  onError?: (kind: 'dir' | 'file') => void,
): FileMeta[] {
  if (!rootDir || !fs.existsSync(rootDir)) return [];
  const results: FileMeta[] = [];
  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      onError?.('dir');
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && predicate(ent.name, full)) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs >= cutoffMs) {
            results.push({ filePath: full, mtimeMs: st.mtimeMs, size: st.size });
          }
        } catch {
          onError?.('file');
        }
      }
    }
  }
  return results;
}

function toTimestampInfo(raw: unknown, fallbackMs: number): { ts: string; ms: number } | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return { ts: new Date(ms).toISOString(), ms };
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return { ts: new Date(ms).toISOString(), ms };
  }
  if (Number.isFinite(fallbackMs) && fallbackMs > 0) {
    return { ts: new Date(fallbackMs).toISOString(), ms: fallbackMs };
  }
  return null;
}

function parseClaudeFileForCache(meta: FileMeta): ClaudeCachedFile {
  const anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }> = [];
  const localByMsgId = new Map<string, { ms: number; entry: RawUsageEntry }>();
  let parseErrors = 0;
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byMsgId: [] };
  }

  for (const line of content.split('\n')) {
    if (!line || !line.includes('usage')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      parseErrors += 1;
      continue;
    }
    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;

    const msg = obj.message as Record<string, unknown> | undefined;
    const usage = (msg?.usage ?? obj.usage) as Record<string, unknown> | undefined;
    if (!usage || typeof usage !== 'object') continue;

    const model =
      typeof msg?.model === 'string'
        ? msg.model
        : typeof obj.model === 'string'
          ? obj.model
          : undefined;

    const cacheReadOpt = readOptionalNonNegNumber(usage.cache_read_input_tokens);
    const entry: RawUsageEntry = {
      timestamp: ts,
      source: 'claude_code',
      model,
      inputTokens: Number(usage.input_tokens ?? 0) || 0,
      outputTokens: Number(usage.output_tokens ?? 0) || 0,
      cacheCreationTokens: Number(usage.cache_creation_input_tokens ?? 0) || 0,
      // 严格排除 cache_read_input_tokens（仅保留用于看板诊断；缺字段保持 undefined）
      ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
    };

    const msgId = typeof msg?.id === 'string' ? msg.id : null;
    const reqId = typeof obj.requestId === 'string' ? obj.requestId : null;
    const dedupKey = msgId ? `msg:${msgId}` : reqId ? `req:${reqId}` : null;
    if (dedupKey) {
      const prev = localByMsgId.get(dedupKey);
      const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
      const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) localByMsgId.set(dedupKey, { ms, entry });
    } else {
      anonymousEntries.push({ ms, entry });
    }
  }

  return {
    mtimeMs: meta.mtimeMs,
    size: meta.size,
    readErrors: 0,
    parseErrors,
    anonymousEntries,
    byMsgId: Array.from(localByMsgId.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
  };
}

function parseCodexFileForCache(meta: FileMeta): SimpleCachedFile {
  const out: Array<{ ms: number; entry: RawUsageEntry }> = [];
  let parseErrors = 0;
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
  }

  // P1-1：跟踪上一条 total_token_usage，过滤 Codex 重复广播的相同 token_count 事件
  let prevTotal: { input: number; cached: number; output: number; total: number } | null = null;
  let currentModel: string | undefined;

  for (const line of content.split('\n')) {
    if (!line) continue;
    if (!line.includes('token') && !line.includes('usage') && !line.includes('model')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      parseErrors += 1;
      continue;
    }

    const payload = obj.payload as Record<string, unknown> | undefined;
    const info = payload?.info as Record<string, unknown> | undefined;
    const candidateModel =
      (typeof info?.model === 'string' && info.model) ||
      (typeof payload?.model === 'string' && payload.model) ||
      (typeof obj.model === 'string' && obj.model) ||
      undefined;
    if (candidateModel) currentModel = candidateModel;

    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;

    const totalUsage = info?.total_token_usage as Record<string, unknown> | undefined;
    const lastUsage = (info?.last_token_usage ?? payload?.usage ?? obj.usage) as Record<string, unknown> | undefined;

    if (totalUsage && typeof totalUsage === 'object') {
      const hasCachedField =
        readOptionalNonNegNumber(totalUsage.cached_input_tokens, totalUsage.cache_read_input_tokens) !== undefined;
      const curTotal = {
        input: Number(totalUsage.input_tokens ?? 0) || 0,
        cached: Number(totalUsage.cached_input_tokens ?? totalUsage.cache_read_input_tokens ?? 0) || 0,
        output: Number(totalUsage.output_tokens ?? 0) || 0,
        total: Number(totalUsage.total_tokens ?? 0) || 0,
      };

      if (
        prevTotal &&
        curTotal.input === prevTotal.input &&
        curTotal.cached === prevTotal.cached &&
        curTotal.output === prevTotal.output &&
        curTotal.total === prevTotal.total
      ) {
        continue;
      }

      let rawInput: number;
      let cachedInput: number | undefined;
      let output: number;
      if (
        prevTotal &&
        curTotal.input >= prevTotal.input &&
        curTotal.cached >= prevTotal.cached &&
        curTotal.output >= prevTotal.output
      ) {
        rawInput = curTotal.input - prevTotal.input;
        cachedInput = hasCachedField ? curTotal.cached - prevTotal.cached : undefined;
        output = curTotal.output - prevTotal.output;
      } else if (lastUsage && typeof lastUsage === 'object') {
        rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
        cachedInput = readOptionalNonNegNumber(lastUsage.cached_input_tokens, lastUsage.cache_read_input_tokens);
        output = Number(lastUsage.output_tokens ?? 0) || 0;
      } else {
        rawInput = curTotal.input;
        cachedInput = hasCachedField ? curTotal.cached : undefined;
        output = curTotal.output;
      }

      prevTotal = curTotal;
      const effectiveInput = Math.max(0, rawInput - (cachedInput ?? 0));
      if (effectiveInput + output <= 0 && (cachedInput ?? 0) <= 0) continue;

      out.push({
        ms,
        entry: {
          timestamp: ts,
          source: 'codex',
          model: currentModel,
          inputTokens: effectiveInput,
          outputTokens: output,
          ...(cachedInput !== undefined ? { cacheReadTokens: cachedInput } : {}),
        },
      });
      continue;
    }

    if (!lastUsage || typeof lastUsage !== 'object') continue;

    const rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
    const cachedInput = readOptionalNonNegNumber(lastUsage.cached_input_tokens, lastUsage.cache_read_input_tokens);
    const effectiveInput = Math.max(0, rawInput - (cachedInput ?? 0));
    const output = Number(lastUsage.output_tokens ?? 0) || 0;
    if (effectiveInput + output <= 0 && (cachedInput ?? 0) <= 0) continue;

    out.push({
      ms,
      entry: {
        timestamp: ts,
        source: 'codex',
        model: currentModel,
        inputTokens: effectiveInput,
        outputTokens: output,
        ...(cachedInput !== undefined ? { cacheReadTokens: cachedInput } : {}),
      },
    });
  }

  return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors, entries: out };
}

/**
 * 解析 Gemini CLI 本地会话 JSON（~/.gemini/tmp/<hash>/chats/session-*.json 等）
 * 仅提取时间戳、模型名与 token 数值，绝不读取对话文本。
 */
function parseGeminiFileForCache(meta: FileMeta): SimpleCachedFile {
  const out: Array<{ ms: number; entry: RawUsageEntry }> = [];
  let text: string;
  try {
    text = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, entries: [] };
  }

  const rootObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const fallbackModel = typeof rootObj?.model === 'string' ? rootObj.model : undefined;
  const messages: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(rootObj?.messages)
      ? (rootObj.messages as unknown[])
      : Array.isArray(rootObj?.history)
        ? (rootObj.history as unknown[])
        : rootObj && (rootObj.tokens || rootObj.usageMetadata)
          ? [rootObj]
          : [];

  const seenIds = new Set<string>();
  for (const item of messages) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id === 'string' && rec.id) {
      if (seenIds.has(rec.id)) continue;
      seenIds.add(rec.id);
    }

    const tokensObj = (rec.tokens ?? rec.usageMetadata ?? rec.usage) as Record<string, unknown> | undefined;
    if (!tokensObj || typeof tokensObj !== 'object') continue;

    const rawInput = Number(tokensObj.input ?? tokensObj.promptTokenCount ?? tokensObj.input_tokens ?? 0) || 0;
    const cachedOpt = readOptionalNonNegNumber(
      tokensObj.cached,
      tokensObj.cachedContentTokenCount,
      tokensObj.cache_read_input_tokens,
    );
    const rawOut =
      Number(tokensObj.output ?? tokensObj.candidatesTokenCount ?? tokensObj.output_tokens ?? 0) || 0;
    const thoughts = Number(tokensObj.thoughts ?? tokensObj.thoughtsTokenCount ?? 0) || 0;
    const toolTok = Number(tokensObj.tool ?? tokensObj.toolUsePromptTokenCount ?? 0) || 0;
    const effectiveInput = Math.max(0, rawInput - (cachedOpt ?? 0));
    const effectiveOutput = Math.max(0, rawOut + thoughts + toolTok);
    if (effectiveInput + effectiveOutput <= 0 && (cachedOpt ?? 0) <= 0) continue;

    const tsInfo = toTimestampInfo(
      rec.timestamp ?? rec.createdAt ?? rootObj?.lastUpdated ?? rootObj?.startTime,
      meta.mtimeMs,
    );
    if (!tsInfo) continue;

    const model = typeof rec.model === 'string' ? rec.model : fallbackModel;
    out.push({
      ms: tsInfo.ms,
      entry: {
        timestamp: tsInfo.ts,
        source: 'gemini_cli',
        model,
        inputTokens: effectiveInput,
        outputTokens: effectiveOutput,
        ...(cachedOpt !== undefined ? { cacheReadTokens: cachedOpt } : {}),
      },
    });
  }

  return { mtimeMs: meta.mtimeMs, size: meta.size, entries: out };
}

/**
 * 解析单条 OpenCode 消息对象（兼容历史 JSON 文件与新版 opencode.db SQLite message.data）。
 * 仅提取消息 ID、时间戳、modelID 与 tokens 数值，绝不读取消息正文或文件路径。
 */
function parseOpenCodeMessageRecord(
  rec: Record<string, unknown>,
  fallbackId: string | null,
  fallbackMs: number,
): { key: string | null; ms: number; entry: RawUsageEntry } | null {
  const tokensObj = (rec.tokens ?? rec.usage) as Record<string, unknown> | undefined;
  if (!tokensObj || typeof tokensObj !== 'object') return null;

  const cacheObj = tokensObj.cache as Record<string, unknown> | undefined;
  const input = Number(tokensObj.input ?? tokensObj.input_tokens ?? 0) || 0;
  const output = Number(tokensObj.output ?? tokensObj.output_tokens ?? 0) || 0;
  const reasoning = Number(tokensObj.reasoning ?? tokensObj.reasoning_tokens ?? 0) || 0;
  const cacheWrite =
    Number(cacheObj?.write ?? tokensObj.cacheWrite ?? tokensObj.cache_creation_input_tokens ?? 0) || 0;
  const cacheReadOpt = readOptionalNonNegNumber(
    cacheObj?.read,
    tokensObj.cacheRead,
    tokensObj.cache_read_input_tokens,
  );

  if (input + output + reasoning + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0) return null;

  const timeObj = rec.time as Record<string, unknown> | undefined;
  const tsInfo = toTimestampInfo(
    timeObj?.completed ?? timeObj?.created ?? rec.timestamp ?? rec.createdAt,
    fallbackMs,
  );
  if (!tsInfo) return null;

  const model =
    typeof rec.modelID === 'string'
      ? rec.modelID
      : typeof rec.model === 'string'
        ? rec.model
        : undefined;

  const msgId =
    typeof rec.id === 'string' && rec.id.trim()
      ? rec.id.trim()
      : fallbackId && fallbackId.trim()
        ? fallbackId.trim()
        : null;

  return {
    key: msgId ? `oc:${msgId}` : null,
    ms: tsInfo.ms,
    entry: {
      timestamp: tsInfo.ts,
      source: 'opencode',
      ...(msgId ? { entryId: `oc:${msgId}` } : {}),
      model,
      inputTokens: input,
      outputTokens: output + reasoning,
      cacheCreationTokens: cacheWrite,
      ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
    },
  };
}

/**
 * 解析 OpenCode 本地消息 JSON（~/.local/share/opencode/storage/message/<session>/<msg>.json）
 * 仅提取时间戳、modelID 与 tokens，绝不读取消息正文。
 */
function parseOpenCodeFileForCache(meta: FileMeta): KeyedCachedFile {
  const anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }> = [];
  const localByKey = new Map<string, { ms: number; entry: RawUsageEntry }>();
  let text: string;
  try {
    text = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byKey: [] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, anonymousEntries: [], byKey: [] };
  }

  const items: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Array.isArray((raw as Record<string, unknown>).messages)
        ? ((raw as Record<string, unknown>).messages as unknown[])
        : [raw]
      : [];

  const fileBaseId = path.basename(meta.filePath, '.json');
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const parsed = parseOpenCodeMessageRecord(
      item as Record<string, unknown>,
      items.length === 1 ? fileBaseId : null,
      meta.mtimeMs,
    );
    if (!parsed) continue;
    if (parsed.key) {
      const prev = localByKey.get(parsed.key);
      const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
      const curSum = (parsed.entry.inputTokens ?? 0) + (parsed.entry.outputTokens ?? 0) + (parsed.entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) localByKey.set(parsed.key, { ms: parsed.ms, entry: parsed.entry });
    } else {
      anonymousEntries.push({ ms: parsed.ms, entry: parsed.entry });
    }
  }

  return {
    mtimeMs: meta.mtimeMs,
    size: meta.size,
    anonymousEntries,
    byKey: Array.from(localByKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
  };
}

/**
 * 严格只读解析新版 OpenCode SQLite（~/.local/share/opencode/opencode.db -> message 表）。
 * 绝不写入、绝不尝试绕过加密或私有受限存储；若运行环境不支持 node:sqlite 或库不可读则静默降级。
 */
function parseOpenCodeSqliteForCache(
  dbPath: string,
  cutoffMs: number,
): { cached: SqliteCachedDb; cacheHit: boolean; sqliteError?: boolean; sqliteUnavailable?: boolean } | null {
  if (!dbPath || !fs.existsSync(dbPath)) return null;
  let dbStat: fs.Stats;
  try {
    dbStat = fs.statSync(dbPath);
    if (!dbStat.isFile()) return null;
  } catch {
    return {
      cached: { fingerprint: '', cutoffBucketMs: 0, rowsScanned: 0, anonymousEntries: [], byKey: [] },
      cacheHit: false,
      sqliteError: true,
    };
  }

  let walSig = 'nowal';
  try {
    const walStat = fs.statSync(`${dbPath}-wal`);
    walSig = `${walStat.mtimeMs}:${walStat.size}`;
  } catch {
    // ignore missing wal
  }
  const fingerprint = `${dbStat.mtimeMs}:${dbStat.size}:${walSig}`;
  // 按小时对齐 cutoff 缓存键，避免每毫秒都令 SQLite 查询缓存失效
  const cutoffBucketMs = Math.floor(cutoffMs / 3_600_000) * 3_600_000;
  const prev = opencodeSqliteCache.get(dbPath);
  if (prev && prev.fingerprint === fingerprint && prev.cutoffBucketMs <= cutoffBucketMs) {
    return { cached: prev, cacheHit: true };
  }

  const sqlite = loadNodeSqliteSync();
  if (!sqlite) {
    return {
      cached: { fingerprint, cutoffBucketMs, rowsScanned: 0, anonymousEntries: [], byKey: [] },
      cacheHit: false,
      sqliteUnavailable: true,
    };
  }

  const anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }> = [];
  const byKey = new Map<string, { ms: number; entry: RawUsageEntry }>();
  let rowsScanned = 0;
  let parseErrors = 0;
  let db: SqliteDatabaseLike | null = null;
  try {
    db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
    // 兼容毫秒与秒两种时间戳存储
    const cutoffSec = Math.floor(cutoffBucketMs / 1000);
    const rows = db
      .prepare(
        `SELECT id, time_created, time_updated, data
         FROM message
         WHERE (time_updated >= ? OR time_created >= ? OR (time_updated < 1000000000000 AND time_updated >= ?))
           AND data LIKE '%tokens%'`,
      )
      .all(cutoffBucketMs, cutoffBucketMs, cutoffSec);

    rowsScanned = rows.length;
    for (const row of rows) {
      const dataStr = typeof row.data === 'string' ? row.data : null;
      if (!dataStr) continue;
      let parsedData: Record<string, unknown>;
      try {
        parsedData = JSON.parse(dataStr) as Record<string, unknown>;
      } catch {
        parseErrors += 1;
        continue;
      }
      const fallbackRawTs = row.time_updated ?? row.time_created;
      const fallbackInfo = toTimestampInfo(fallbackRawTs, dbStat.mtimeMs);
      const fallbackMs = fallbackInfo?.ms ?? dbStat.mtimeMs;
      const rowId = typeof row.id === 'string' ? row.id : null;
      const parsed = parseOpenCodeMessageRecord(parsedData, rowId, fallbackMs);
      if (!parsed) continue;
      if (parsed.key) {
        const cur = byKey.get(parsed.key);
        const prevSum = (cur?.entry.inputTokens ?? 0) + (cur?.entry.outputTokens ?? 0) + (cur?.entry.cacheCreationTokens ?? 0);
        const curSum = (parsed.entry.inputTokens ?? 0) + (parsed.entry.outputTokens ?? 0) + (parsed.entry.cacheCreationTokens ?? 0);
        if (!cur || curSum >= prevSum) byKey.set(parsed.key, { ms: parsed.ms, entry: parsed.entry });
      } else {
        anonymousEntries.push({ ms: parsed.ms, entry: parsed.entry });
      }
    }
  } catch {
    return {
      cached: { fingerprint, cutoffBucketMs, rowsScanned: 0, parseErrors, anonymousEntries: [], byKey: [] },
      cacheHit: false,
      sqliteError: true,
    };
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close error
    }
  }

  const cached: SqliteCachedDb = {
    fingerprint,
    cutoffBucketMs,
    rowsScanned,
    parseErrors,
    anonymousEntries,
    byKey: Array.from(byKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
  };
  opencodeSqliteCache.set(dbPath, cached);
  return { cached, cacheHit: false };
}

/**
 * 解析 Cline / Roo Code 任务文件（ui_messages.json 或 api_conversation_history.json）
 * 仅提取 api_req_started / usage 数值字段，绝不读取提示词与代码。
 */
function parseClineFileForCache(meta: FileMeta): SimpleCachedFile {
  const out: Array<{ ms: number; entry: RawUsageEntry }> = [];
  let text: string;
  try {
    text = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 1, entries: [] };
  }
  if (!Array.isArray(raw)) {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors: 0, entries: [] };
  }

  const baseName = path.basename(meta.filePath);
  if (baseName === 'ui_messages.json') {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (rec.say !== 'api_req_started') continue;
      let payload: Record<string, unknown> | null = null;
      if (typeof rec.text === 'string' && rec.text.trim().startsWith('{')) {
        try {
          payload = JSON.parse(rec.text) as Record<string, unknown>;
        } catch {
          payload = null;
        }
      } else if (rec.text && typeof rec.text === 'object') {
        payload = rec.text as Record<string, unknown>;
      }
      if (!payload) continue;

      const input = Number(payload.tokensIn ?? payload.inputTokens ?? payload.input_tokens ?? 0) || 0;
      const output = Number(payload.tokensOut ?? payload.outputTokens ?? payload.output_tokens ?? 0) || 0;
      const cacheWrite =
        Number(payload.cacheWrites ?? payload.cacheCreationTokens ?? payload.cache_creation_input_tokens ?? 0) || 0;
      const cacheReadOpt = readOptionalNonNegNumber(
        payload.cacheReads,
        payload.cacheReadTokens,
        payload.cache_read_input_tokens,
      );
      if (input + output + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0) continue;

      const tsInfo = toTimestampInfo(rec.ts ?? rec.timestamp, meta.mtimeMs);
      if (!tsInfo) continue;

      const model =
        typeof payload.model === 'string'
          ? payload.model
          : typeof payload.apiModelId === 'string'
            ? payload.apiModelId
            : undefined;

      out.push({
        ms: tsInfo.ms,
        entry: {
          timestamp: tsInfo.ts,
          source: 'cline',
          model,
          inputTokens: input,
          outputTokens: output,
          cacheCreationTokens: cacheWrite,
          ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
        },
      });
    }
  } else {
    // api_conversation_history.json 兜底解析
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const usage = rec.usage as Record<string, unknown> | undefined;
      if (!usage || typeof usage !== 'object') continue;

      const input = Number(usage.input_tokens ?? usage.inputTokens ?? 0) || 0;
      const output = Number(usage.output_tokens ?? usage.outputTokens ?? 0) || 0;
      const cacheWrite = Number(usage.cache_creation_input_tokens ?? usage.cacheWrites ?? 0) || 0;
      const cacheReadOpt = readOptionalNonNegNumber(
        usage.cache_read_input_tokens,
        usage.cacheReads,
      );
      if (input + output + cacheWrite <= 0 && (cacheReadOpt ?? 0) <= 0) continue;

      const tsInfo = toTimestampInfo(rec.timestamp ?? rec.ts, meta.mtimeMs);
      if (!tsInfo) continue;

      out.push({
        ms: tsInfo.ms,
        entry: {
          timestamp: tsInfo.ts,
          source: 'cline',
          model: typeof rec.model === 'string' ? rec.model : undefined,
          inputTokens: input,
          outputTokens: output,
          cacheCreationTokens: cacheWrite,
          ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
        },
      });
    }
  }

  return { mtimeMs: meta.mtimeMs, size: meta.size, entries: out };
}

/**
 * 解析 Antigravity / Kettu 本地对话日志（~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl 等）
 * 仅提取时间戳、模型名与 token 数值字段，绝不读取或透传对话内容；
 * 调用方严格仅传入 transcript.jsonl（跳过 transcript_full.jsonl）防止双重计数。
 */
function parseAntigravityFileForCache(meta: FileMeta): SimpleCachedFile {
  const out: Array<{ ms: number; entry: RawUsageEntry }> = [];
  let parseErrors = 0;
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, entries: [] };
  }

  for (const line of content.split('\n')) {
    if (!line) continue;
    if (!line.includes('input_tokens') && !line.includes('output_tokens') && !line.includes('cache_read_tokens')) {
      continue;
    }
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      parseErrors += 1;
      continue;
    }

    // Antigravity transcript.jsonl 中 input_tokens 已为非缓存增量输入，cache_read_tokens 单独计数
    const input = Number(obj.input_tokens ?? 0) || 0;
    const output = Number(obj.output_tokens ?? 0) || 0;
    const cacheCreation = Number(obj.cache_creation_tokens ?? obj.cache_creation_input_tokens ?? 0) || 0;
    const cacheReadOpt = readOptionalNonNegNumber(obj.cache_read_tokens, obj.cache_read_input_tokens);
    if (input + output + cacheCreation <= 0 && (cacheReadOpt ?? 0) <= 0) continue;

    const tsInfo = toTimestampInfo(obj.created_at ?? obj.timestamp, meta.mtimeMs);
    if (!tsInfo) continue;

    const model = typeof obj.model === 'string' ? obj.model : undefined;
    out.push({
      ms: tsInfo.ms,
      entry: {
        timestamp: tsInfo.ts,
        source: 'antigravity',
        model,
        inputTokens: input,
        outputTokens: output,
        cacheCreationTokens: cacheCreation,
        ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
      },
    });
  }

  return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 0, parseErrors, entries: out };
}

/**
 * 解析 WorkBuddy 本地 JSONL 日志（~/.workbuddy-ai/projects/<project>/<session>.jsonl，绝不触碰 SQLite）
 * 仅提取时间戳、模型名、去重键与 token 数值字段，绝不读取或透传对话原文；
 * 当 input_tokens + output_tokens === total_tokens（或含 prompt_cache_miss_tokens）时，
 * 精确扣除 cache_read_input_tokens，严格满足地皮成长口径红线。
 */
function parseWorkbuddyFileForCache(meta: FileMeta): KeyedCachedFile {
  const anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }> = [];
  const byDedupKey = new Map<string, { ms: number; entry: RawUsageEntry }>();
  let parseErrors = 0;
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, readErrors: 1, parseErrors: 0, anonymousEntries: [], byKey: [] };
  }

  for (const line of content.split('\n')) {
    if (!line || !line.includes('usage')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      parseErrors += 1;
      continue;
    }

    const msg = obj.message && typeof obj.message === 'object' ? (obj.message as Record<string, unknown>) : undefined;
    const providerData =
      obj.providerData && typeof obj.providerData === 'object'
        ? (obj.providerData as Record<string, unknown>)
        : undefined;
    const usage = (msg?.usage ?? obj.usage ?? providerData?.usage) as Record<string, unknown> | undefined;
    if (!usage || typeof usage !== 'object') continue;

    const rawUsage =
      providerData?.rawUsage && typeof providerData.rawUsage === 'object'
        ? (providerData.rawUsage as Record<string, unknown>)
        : undefined;

    const rawInput = Number(usage.input_tokens ?? 0) || 0;
    const output = Number(usage.output_tokens ?? 0) || 0;
    const totalTokens = Number(usage.total_tokens ?? 0) || 0;
    const cacheCreation =
      Number(
        usage.cache_creation_input_tokens ??
          rawUsage?.cache_creation_input_tokens ??
          rawUsage?.prompt_cache_write_tokens ??
          0,
      ) || 0;
    const cacheReadOpt = readOptionalNonNegNumber(
      usage.cache_read_input_tokens,
      rawUsage?.cache_read_input_tokens,
      rawUsage?.prompt_cache_hit_tokens,
    );

    // 区分 OpenAI 风格（input_tokens 已含 cache_read）与 Anthropic 风格（input_tokens 已扣 cache_read）
    let effectiveInput: number;
    if (
      typeof rawUsage?.prompt_cache_miss_tokens === 'number' &&
      Number.isFinite(rawUsage.prompt_cache_miss_tokens) &&
      rawUsage.prompt_cache_miss_tokens >= 0
    ) {
      effectiveInput = Math.round(rawUsage.prompt_cache_miss_tokens);
    } else if (totalTokens > 0 && rawInput + output === totalTokens && (cacheReadOpt ?? 0) <= rawInput) {
      effectiveInput = Math.max(0, rawInput - (cacheReadOpt ?? 0));
    } else {
      effectiveInput = rawInput;
    }

    if (effectiveInput + output + cacheCreation <= 0 && (cacheReadOpt ?? 0) <= 0) continue;

    const tsInfo = toTimestampInfo(obj.timestamp ?? obj.createdAt, meta.mtimeMs);
    if (!tsInfo) continue;

    const providerModel =
      typeof providerData?.model === 'string' && providerData.model.trim() && providerData.model !== 'default-model'
        ? providerData.model
        : undefined;
    const model =
      providerModel ??
      (typeof providerData?.requestModelName === 'string' && providerData.requestModelName !== 'Auto'
        ? providerData.requestModelName
        : undefined) ??
      (typeof msg?.model === 'string' ? msg.model : undefined) ??
      (typeof obj.model === 'string' ? obj.model : undefined);

    const entry: RawUsageEntry = {
      timestamp: tsInfo.ts,
      source: 'workbuddy',
      model,
      inputTokens: effectiveInput,
      outputTokens: output,
      cacheCreationTokens: cacheCreation,
      ...(cacheReadOpt !== undefined ? { cacheReadTokens: cacheReadOpt } : {}),
    };

    const msgId = typeof msg?.id === 'string' && msg.id ? msg.id : null;
    const providerMsgId = typeof providerData?.messageId === 'string' && providerData.messageId ? providerData.messageId : null;
    const reqId = typeof obj.requestId === 'string' && obj.requestId ? obj.requestId : null;
    const topId = typeof obj.id === 'string' && obj.id ? obj.id : null;
    const dedupKey = msgId
      ? `msg:${msgId}`
      : providerMsgId
        ? `pmsg:${providerMsgId}`
        : reqId
          ? `req:${reqId}`
          : topId
            ? `id:${topId}`
            : null;

    if (dedupKey) {
      const prev = byDedupKey.get(dedupKey);
      const prevSum = (prev?.entry.inputTokens ?? 0) + (prev?.entry.outputTokens ?? 0) + (prev?.entry.cacheCreationTokens ?? 0);
      const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) byDedupKey.set(dedupKey, { ms: tsInfo.ms, entry });
    } else {
      anonymousEntries.push({ ms: tsInfo.ms, entry });
    }
  }

  return {
    mtimeMs: meta.mtimeMs,
    size: meta.size,
    readErrors: 0,
    parseErrors,
    anonymousEntries,
    byKey: Array.from(byDedupKey.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
  };
}

function defaultWorkbuddyDirs(home: string): string[] {
  return [
    path.join(home, '.workbuddy-ai', 'projects'),
    path.join(home, '.codebuddy', 'projects'),
  ];
}

function defaultAntigravityDirs(home: string): string[] {
  return [
    path.join(home, '.gemini', 'antigravity-cli', 'brain'),
    path.join(home, '.gemini', 'antigravity', 'brain'),
  ];
}

function defaultClineTaskDirs(home: string): string[] {
  return [
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    path.join(home, '.config', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, '.config', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
  ];
}

function pruneCacheUnderRoot(cache: Map<string, unknown>, rootDir: string, activePaths: Set<string>): void {
  for (const key of cache.keys()) {
    if (key.startsWith(rootDir) && !activePaths.has(key)) {
      cache.delete(key);
    }
  }
}

/**
 * 本地扫描 Claude Code / Codex / Antigravity / Gemini CLI / OpenCode / Cline 日志并聚合为纯匿名小时桶与本地看板摘要
 * 绝不读取/上传任何提示词或代码原文；支持按文件 mtimeMs + size 自动增量缓存。
 */
export function scanLocalUsage(options: ScanOptions = {}): ScanResult {
  const days = Math.max(1, Math.min(90, options.days ?? 30));
  const now = options.now ?? new Date();
  const cutoffMs = now.getTime() - days * 24 * 3600 * 1000;
  const home = os.homedir();

  // 若调用方显式指定了任意自定义目录（如单测夹具），未指定的其他工具不扫描本机真实目录，保证严格隔离
  const hasCustomDirs =
    options.claudeDir !== undefined ||
    options.codexDir !== undefined ||
    options.antigravityDir !== undefined ||
    options.antigravityDirs !== undefined ||
    options.workbuddyDir !== undefined ||
    options.workbuddyDirs !== undefined ||
    options.geminiDir !== undefined ||
    options.opencodeDir !== undefined ||
    options.opencodeDbPath !== undefined ||
    options.clineDir !== undefined ||
    options.clineDirs !== undefined;

  const claudeDir = options.claudeDir ?? (hasCustomDirs ? '' : path.join(home, '.claude', 'projects'));
  const codexDir = options.codexDir ?? (hasCustomDirs ? '' : path.join(home, '.codex', 'sessions'));
  const antigravityDirs: string[] = options.antigravityDirs
    ? options.antigravityDirs
    : options.antigravityDir
      ? [options.antigravityDir]
      : hasCustomDirs
        ? []
        : defaultAntigravityDirs(home);
  const workbuddyDirs: string[] = options.workbuddyDirs
    ? options.workbuddyDirs
    : options.workbuddyDir
      ? [options.workbuddyDir]
      : hasCustomDirs
        ? []
        : defaultWorkbuddyDirs(home);
  const geminiDir = options.geminiDir ?? (hasCustomDirs ? '' : path.join(home, '.gemini', 'tmp'));
  const opencodeDir =
    options.opencodeDir ?? (hasCustomDirs ? '' : path.join(home, '.local', 'share', 'opencode', 'storage', 'message'));
  const opencodeDbPath =
    options.opencodeDbPath ?? (hasCustomDirs ? '' : path.join(home, '.local', 'share', 'opencode', 'opencode.db'));
  const clineDirs: string[] = options.clineDirs
    ? options.clineDirs
    : options.clineDir
      ? [options.clineDir]
      : hasCustomDirs
        ? []
        : defaultClineTaskDirs(home);

  const harnessSubtypes: DetectedHarnessSubtypes = {
    antigravityApp: antigravityDirs.some((d) => d && !d.includes('antigravity-cli') && fs.existsSync(d)),
    antigravityKettuCli: antigravityDirs.some((d) => d && d.includes('antigravity-cli') && fs.existsSync(d)),
    workbuddyDesktop: workbuddyDirs.some((d) => d && !d.includes('.codebuddy') && fs.existsSync(d)),
    workbuddyCodeCli: workbuddyDirs.some((d) => d && d.includes('.codebuddy') && fs.existsSync(d)),
    opencodeSqlite: Boolean(opencodeDbPath && fs.existsSync(opencodeDbPath)),
    opencodeLegacyJson: Boolean(opencodeDir && fs.existsSync(opencodeDir)),
    clineExtension: clineDirs.some((d) => d && !d.includes('roo-cline') && fs.existsSync(d)),
    rooCodeExtension: clineDirs.some((d) => d && d.includes('roo-cline') && fs.existsSync(d)),
  };

  const detectedTools: CollectorToolId[] = [];
  if (claudeDir && fs.existsSync(claudeDir)) detectedTools.push('claude-code');
  if (codexDir && fs.existsSync(codexDir)) detectedTools.push('codex');
  if (antigravityDirs.some((d) => d && fs.existsSync(d))) detectedTools.push('antigravity');
  if (workbuddyDirs.some((d) => d && fs.existsSync(d))) detectedTools.push('workbuddy');
  if (geminiDir && fs.existsSync(geminiDir)) detectedTools.push('gemini-cli');
  if (harnessSubtypes.opencodeSqlite || harnessSubtypes.opencodeLegacyJson) detectedTools.push('opencode');
  if (clineDirs.some((d) => d && fs.existsSync(d))) detectedTools.push('cline');

  let diagReadErrors = 0;
  let diagParseErrors = 0;
  let diagSqliteErrors = 0;
  let diagUnreadableDirs = 0;
  const diagAffectedTools = new Set<CollectorToolId>();
  const recordCollectError = (tool: CollectorToolId) => (kind: 'dir' | 'file') => {
    diagAffectedTools.add(tool);
    if (kind === 'dir') diagUnreadableDirs += 1;
    else diagReadErrors += 1;
  };
  const recordParsedDiagnostics = (
    tool: CollectorToolId,
    parsed: { readErrors?: number; parseErrors?: number },
  ) => {
    if (parsed.readErrors && parsed.readErrors > 0) {
      diagReadErrors += parsed.readErrors;
      diagAffectedTools.add(tool);
    }
    if (parsed.parseErrors && parsed.parseErrors > 0) {
      diagParseErrors += parsed.parseErrors;
      diagAffectedTools.add(tool);
    }
  };

  const claudeFiles = collectFilesByPredicate(claudeDir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('claude-code'));
  const codexFiles = collectFilesByPredicate(codexDir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('codex'));
  const antigravityFiles: FileMeta[] = [];
  for (const dir of antigravityDirs) {
    // 严格仅匹配 transcript.jsonl，跳过 transcript_full.jsonl 防止双重计数
    antigravityFiles.push(...collectFilesByPredicate(dir, cutoffMs, (name) => name === 'transcript.jsonl', recordCollectError('antigravity')));
  }
  const workbuddyFiles: FileMeta[] = [];
  for (const dir of workbuddyDirs) {
    workbuddyFiles.push(...collectFilesByPredicate(dir, cutoffMs, (name) => name.endsWith('.jsonl'), recordCollectError('workbuddy')));
  }
  const geminiFiles = collectFilesByPredicate(geminiDir, cutoffMs, (name) => name.endsWith('.json'), recordCollectError('gemini-cli'));
  const opencodeFiles = collectFilesByPredicate(opencodeDir, cutoffMs, (name) => name.endsWith('.json'), recordCollectError('opencode'));

  const clineRawFiles: FileMeta[] = [];
  for (const dir of clineDirs) {
    clineRawFiles.push(
      ...collectFilesByPredicate(
        dir,
        cutoffMs,
        (name) => name === 'ui_messages.json' || name === 'api_conversation_history.json',
        recordCollectError('cline'),
      ),
    );
  }

  const allEntries: RawUsageEntry[] = [];
  const claudeByMsgId = new Map<string, RawUsageEntry>();
  let cacheHits = 0;

  // 1. 增量解析并跨文件全局去重 Claude Code 日志
  const activeClaudePaths = new Set<string>();
  for (const meta of claudeFiles) {
    activeClaudePaths.add(meta.filePath);
    let parsed = claudeFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseClaudeFileForCache(meta);
      claudeFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('claude-code', parsed);

    for (const item of parsed.anonymousEntries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
    for (const item of parsed.byMsgId) {
      if (item.ms < cutoffMs) continue;
      const prev = claudeByMsgId.get(item.key);
      const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
      const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) claudeByMsgId.set(item.key, item.entry);
    }
  }
  allEntries.push(...claudeByMsgId.values());
  if (claudeDir) pruneCacheUnderRoot(claudeFileCache, claudeDir, activeClaudePaths);

  // 2. 增量解析 Codex 日志
  const activeCodexPaths = new Set<string>();
  for (const meta of codexFiles) {
    activeCodexPaths.add(meta.filePath);
    let parsed = codexFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseCodexFileForCache(meta);
      codexFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('codex', parsed);
    for (const item of parsed.entries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }
  if (codexDir) pruneCacheUnderRoot(codexFileCache, codexDir, activeCodexPaths);

  // 2.5 增量解析 Antigravity / Kettu 日志（仅 transcript.jsonl）
  const activeAntigravityPaths = new Set<string>();
  for (const meta of antigravityFiles) {
    activeAntigravityPaths.add(meta.filePath);
    let parsed = antigravityFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseAntigravityFileForCache(meta);
      antigravityFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('antigravity', parsed);
    for (const item of parsed.entries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }
  for (const dir of antigravityDirs) {
    if (dir) pruneCacheUnderRoot(antigravityFileCache, dir, activeAntigravityPaths);
  }

  // 2.6 增量解析并跨文件全局去重 WorkBuddy JSONL 日志（~/.workbuddy-ai/projects 与 ~/.codebuddy/projects）
  const activeWorkbuddyPaths = new Set<string>();
  const workbuddyByKey = new Map<string, RawUsageEntry>();
  for (const meta of workbuddyFiles) {
    activeWorkbuddyPaths.add(meta.filePath);
    let parsed = workbuddyFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseWorkbuddyFileForCache(meta);
      workbuddyFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('workbuddy', parsed);
    for (const item of parsed.anonymousEntries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
    for (const item of parsed.byKey) {
      if (item.ms < cutoffMs) continue;
      const prev = workbuddyByKey.get(item.key);
      const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
      const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) workbuddyByKey.set(item.key, item.entry);
    }
  }
  allEntries.push(...workbuddyByKey.values());
  for (const dir of workbuddyDirs) {
    if (dir) pruneCacheUnderRoot(workbuddyFileCache, dir, activeWorkbuddyPaths);
  }

  // 3. 增量解析 Gemini CLI 日志
  const activeGeminiPaths = new Set<string>();
  for (const meta of geminiFiles) {
    activeGeminiPaths.add(meta.filePath);
    let parsed = geminiFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseGeminiFileForCache(meta);
      geminiFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('gemini-cli', parsed);
    for (const item of parsed.entries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }
  if (geminiDir) pruneCacheUnderRoot(geminiFileCache, geminiDir, activeGeminiPaths);

  // 4. 增量解析 OpenCode 日志（同时支持新版只读 SQLite opencode.db 与历史 storage/message JSON，按消息 ID 全局去重防双计）
  const activeOpenCodePaths = new Set<string>();
  const opencodeByKey = new Map<string, RawUsageEntry>();
  let opencodeSqliteRowsScanned = 0;
  let opencodeSourcesScanned = opencodeFiles.length;

  for (const meta of opencodeFiles) {
    activeOpenCodePaths.add(meta.filePath);
    let parsed = opencodeFileCache.get(meta.filePath);
    if (parsed && parsed.mtimeMs === meta.mtimeMs && parsed.size === meta.size) {
      cacheHits += 1;
    } else {
      parsed = parseOpenCodeFileForCache(meta);
      opencodeFileCache.set(meta.filePath, parsed);
    }
    recordParsedDiagnostics('opencode', parsed);
    for (const item of parsed.anonymousEntries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
    for (const item of parsed.byKey) {
      if (item.ms < cutoffMs) continue;
      const prev = opencodeByKey.get(item.key);
      const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
      const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) opencodeByKey.set(item.key, item.entry);
    }
  }
  if (opencodeDir) pruneCacheUnderRoot(opencodeFileCache, opencodeDir, activeOpenCodePaths);

  if (opencodeDbPath) {
    const sqliteRes = parseOpenCodeSqliteForCache(opencodeDbPath, cutoffMs);
    if (sqliteRes) {
      opencodeSourcesScanned += 1;
      opencodeSqliteRowsScanned = sqliteRes.cached.rowsScanned;
      if (sqliteRes.cacheHit) cacheHits += 1;
      if (sqliteRes.sqliteError) {
        diagSqliteErrors += 1;
        diagAffectedTools.add('opencode');
      }
      if (sqliteRes.cached.parseErrors && sqliteRes.cached.parseErrors > 0) {
        diagParseErrors += sqliteRes.cached.parseErrors;
        diagAffectedTools.add('opencode');
      }
      for (const item of sqliteRes.cached.anonymousEntries) {
        if (item.ms >= cutoffMs) allEntries.push(item.entry);
      }
      for (const item of sqliteRes.cached.byKey) {
        if (item.ms < cutoffMs) continue;
        const prev = opencodeByKey.get(item.key);
        const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
        const curSum = (item.entry.inputTokens ?? 0) + (item.entry.outputTokens ?? 0) + (item.entry.cacheCreationTokens ?? 0);
        if (!prev || curSum >= prevSum) opencodeByKey.set(item.key, item.entry);
      }
    }
  }
  allEntries.push(...opencodeByKey.values());

  // 5. 增量解析 Cline / Roo Code 日志（同一 task 目录优先 ui_messages.json，避免与 api_conversation_history.json 双重计数）
  const activeClinePaths = new Set<string>();
  const clineByTaskDir = new Map<string, { ui?: FileMeta; history?: FileMeta }>();
  for (const meta of clineRawFiles) {
    const taskDir = path.dirname(meta.filePath);
    const group = clineByTaskDir.get(taskDir) ?? {};
    if (path.basename(meta.filePath) === 'ui_messages.json') group.ui = meta;
    else group.history = meta;
    clineByTaskDir.set(taskDir, group);
  }

  let clineFilesScanned = 0;
  for (const group of clineByTaskDir.values()) {
    let yieldedFromUi = false;
    if (group.ui) {
      clineFilesScanned += 1;
      activeClinePaths.add(group.ui.filePath);
      let parsed = clineFileCache.get(group.ui.filePath);
      if (parsed && parsed.mtimeMs === group.ui.mtimeMs && parsed.size === group.ui.size) {
        cacheHits += 1;
      } else {
        parsed = parseClineFileForCache(group.ui);
        clineFileCache.set(group.ui.filePath, parsed);
      }
      recordParsedDiagnostics('cline', parsed);
      for (const item of parsed.entries) {
        if (item.ms >= cutoffMs) {
          allEntries.push(item.entry);
          yieldedFromUi = true;
        }
      }
    }
    if (!yieldedFromUi && group.history) {
      clineFilesScanned += 1;
      activeClinePaths.add(group.history.filePath);
      let parsed = clineFileCache.get(group.history.filePath);
      if (parsed && parsed.mtimeMs === group.history.mtimeMs && parsed.size === group.history.size) {
        cacheHits += 1;
      } else {
        parsed = parseClineFileForCache(group.history);
        clineFileCache.set(group.history.filePath, parsed);
      }
      recordParsedDiagnostics('cline', parsed);
      for (const item of parsed.entries) {
        if (item.ms >= cutoffMs) allEntries.push(item.entry);
      }
    }
  }
  for (const dir of clineDirs) {
    if (dir) pruneCacheUnderRoot(clineFileCache, dir, activeClinePaths);
  }

  const buckets = aggregateUsageEntries(allEntries, { timeZone: options.timeZone });
  const totalEffectiveTokens = buckets.reduce((acc, b) => acc + b.tokens, 0);
  const insights = summarizeUsageInsights(allEntries, {
    now,
    windowDays: days,
    detectedTools,
    timeZone: options.timeZone,
  });

  const filesExamined =
    claudeFiles.length +
    codexFiles.length +
    antigravityFiles.length +
    workbuddyFiles.length +
    geminiFiles.length +
    opencodeSourcesScanned +
    clineFilesScanned;

  return {
    buckets,
    claudeFilesScanned: claudeFiles.length,
    codexFilesScanned: codexFiles.length,
    antigravityFilesScanned: antigravityFiles.length,
    workbuddyFilesScanned: workbuddyFiles.length,
    geminiFilesScanned: geminiFiles.length,
    opencodeFilesScanned: opencodeSourcesScanned,
    opencodeSqliteRowsScanned,
    clineFilesScanned,
    rawEntriesFound: allEntries.length,
    totalEffectiveTokens,
    cacheHits,
    harnessSubtypes,
    diagnostics: {
      readErrors: diagReadErrors,
      parseErrors: diagParseErrors,
      sqliteErrors: diagSqliteErrors,
      unreadableDirs: diagUnreadableDirs,
      affectedTools: [...diagAffectedTools],
      filesExamined,
    },
    insights,
  };
}
