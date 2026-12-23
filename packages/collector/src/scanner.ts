import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aggregateUsageEntries, type DailyHourlySummary, type RawUsageEntry } from './parser.ts';

export interface ScanOptions {
  /** 仅扫描最近 N 天（默认 30 天） */
  days?: number;
  /** 自定义 Claude Code 日志根目录（默认 ~/.claude/projects） */
  claudeDir?: string;
  /** 自定义 Codex 日志根目录（默认 ~/.codex/sessions） */
  codexDir?: string;
}

export interface ScanResult {
  buckets: DailyHourlySummary[];
  claudeFilesScanned: number;
  codexFilesScanned: number;
  rawEntriesFound: number;
  totalEffectiveTokens: number;
  /** 命中 mtime + size 增量缓存而跳过磁盘重读的文件数 */
  cacheHits: number;
}

interface JsonlFileMeta {
  filePath: string;
  mtimeMs: number;
  size: number;
}

interface ClaudeCachedFile {
  mtimeMs: number;
  size: number;
  anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }>;
  byMsgId: Array<{ key: string; ms: number; entry: RawUsageEntry }>;
}

interface CodexCachedFile {
  mtimeMs: number;
  size: number;
  entries: Array<{ ms: number; entry: RawUsageEntry }>;
}

const claudeFileCache = new Map<string, ClaudeCachedFile>();
const codexFileCache = new Map<string, CodexCachedFile>();

/** 清空增量扫描缓存（主要用于测试隔离或手动强制全量重扫） */
export function clearScanCache(): void {
  claudeFileCache.clear();
  codexFileCache.clear();
}

function collectJsonlFiles(rootDir: string, cutoffMs: number): JsonlFileMeta[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: JsonlFileMeta[] = [];
  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && ent.name.endsWith('.jsonl')) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs >= cutoffMs) {
            results.push({ filePath: full, mtimeMs: st.mtimeMs, size: st.size });
          }
        } catch {
          // ignore unreadable file
        }
      }
    }
  }
  return results;
}

function parseClaudeFileForCache(meta: JsonlFileMeta): ClaudeCachedFile {
  const anonymousEntries: Array<{ ms: number; entry: RawUsageEntry }> = [];
  const localByMsgId = new Map<string, { ms: number; entry: RawUsageEntry }>();
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, anonymousEntries: [], byMsgId: [] };
  }

  for (const line of content.split('\n')) {
    if (!line || !line.includes('usage')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;

    const msg = obj.message as Record<string, unknown> | undefined;
    const usage = (msg?.usage ?? obj.usage) as Record<string, unknown> | undefined;
    if (!usage || typeof usage !== 'object') continue;

    const entry: RawUsageEntry = {
      timestamp: ts,
      source: 'claude_code',
      inputTokens: Number(usage.input_tokens ?? 0) || 0,
      outputTokens: Number(usage.output_tokens ?? 0) || 0,
      cacheCreationTokens: Number(usage.cache_creation_input_tokens ?? 0) || 0,
      // 严格排除 cache_read_input_tokens
      cacheReadTokens: Number(usage.cache_read_input_tokens ?? 0) || 0,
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
    anonymousEntries,
    byMsgId: Array.from(localByMsgId.entries()).map(([key, v]) => ({ key, ms: v.ms, entry: v.entry })),
  };
}

function parseCodexFileForCache(meta: JsonlFileMeta): CodexCachedFile {
  const out: Array<{ ms: number; entry: RawUsageEntry }> = [];
  let content: string;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { mtimeMs: meta.mtimeMs, size: meta.size, entries: [] };
  }

  // P1-1：跟踪上一条 total_token_usage，过滤 Codex 重复广播的相同 token_count 事件
  let prevTotal: { input: number; cached: number; output: number; total: number } | null = null;

  for (const line of content.split('\n')) {
    if (!line || (!line.includes('token') && !line.includes('usage'))) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;

    const payload = obj.payload as Record<string, unknown> | undefined;
    const info = payload?.info as Record<string, unknown> | undefined;
    const totalUsage = info?.total_token_usage as Record<string, unknown> | undefined;
    const lastUsage = (info?.last_token_usage ?? payload?.usage ?? obj.usage) as Record<string, unknown> | undefined;

    if (totalUsage && typeof totalUsage === 'object') {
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
      let cachedInput: number;
      let output: number;
      if (
        prevTotal &&
        curTotal.input >= prevTotal.input &&
        curTotal.cached >= prevTotal.cached &&
        curTotal.output >= prevTotal.output
      ) {
        rawInput = curTotal.input - prevTotal.input;
        cachedInput = curTotal.cached - prevTotal.cached;
        output = curTotal.output - prevTotal.output;
      } else if (lastUsage && typeof lastUsage === 'object') {
        rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
        cachedInput = Number(lastUsage.cached_input_tokens ?? lastUsage.cache_read_input_tokens ?? 0) || 0;
        output = Number(lastUsage.output_tokens ?? 0) || 0;
      } else {
        rawInput = curTotal.input;
        cachedInput = curTotal.cached;
        output = curTotal.output;
      }

      prevTotal = curTotal;
      const effectiveInput = Math.max(0, rawInput - cachedInput);
      if (effectiveInput + output <= 0) continue;

      out.push({
        ms,
        entry: {
          timestamp: ts,
          source: 'codex',
          inputTokens: effectiveInput,
          outputTokens: output,
          cacheReadTokens: cachedInput,
        },
      });
      continue;
    }

    if (!lastUsage || typeof lastUsage !== 'object') continue;

    const rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
    const cachedInput = Number(lastUsage.cached_input_tokens ?? lastUsage.cache_read_input_tokens ?? 0) || 0;
    const effectiveInput = Math.max(0, rawInput - cachedInput);
    const output = Number(lastUsage.output_tokens ?? 0) || 0;
    if (effectiveInput + output <= 0) continue;

    out.push({
      ms,
      entry: {
        timestamp: ts,
        source: 'codex',
        inputTokens: effectiveInput,
        outputTokens: output,
        cacheReadTokens: cachedInput,
      },
    });
  }

  return { mtimeMs: meta.mtimeMs, size: meta.size, entries: out };
}

/**
 * 本地扫描 Claude Code 与 Codex 日志并聚合为纯匿名小时桶（绝不读取/上传任何提示词或路径）
 * 支持按文件 mtimeMs + size 自动增量缓存，未变更日志零磁盘重读。
 */
export function scanLocalUsage(options: ScanOptions = {}): ScanResult {
  const days = Math.max(1, Math.min(90, options.days ?? 30));
  const cutoffMs = Date.now() - days * 24 * 3600 * 1000;
  const home = os.homedir();
  const claudeDir = options.claudeDir ?? path.join(home, '.claude', 'projects');
  const codexDir = options.codexDir ?? path.join(home, '.codex', 'sessions');

  const claudeFiles = collectJsonlFiles(claudeDir, cutoffMs);
  const codexFiles = collectJsonlFiles(codexDir, cutoffMs);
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

  // 清理已过期/已删除文件的缓存条目，防止常驻内存增长
  for (const key of claudeFileCache.keys()) {
    if (key.startsWith(claudeDir) && !activeClaudePaths.has(key)) {
      claudeFileCache.delete(key);
    }
  }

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
    for (const item of parsed.entries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }

  for (const key of codexFileCache.keys()) {
    if (key.startsWith(codexDir) && !activeCodexPaths.has(key)) {
      codexFileCache.delete(key);
    }
  }

  const buckets = aggregateUsageEntries(allEntries);
  const totalEffectiveTokens = buckets.reduce((acc, b) => acc + b.tokens, 0);

  return {
    buckets,
    claudeFilesScanned: claudeFiles.length,
    codexFilesScanned: codexFiles.length,
    rawEntriesFound: allEntries.length,
    totalEffectiveTokens,
    cacheHits,
  };
}
