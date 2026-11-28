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
}

function collectJsonlFiles(rootDir: string, cutoffMs: number): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: string[] = [];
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
          if (st.mtimeMs >= cutoffMs) results.push(full);
        } catch {
          // ignore unreadable file
        }
      }
    }
  }
  return results;
}

function parseClaudeJsonlFile(filePath: string, cutoffMs: number): RawUsageEntry[] {
  const byMsgId = new Map<string, RawUsageEntry>();
  const anonymousEntries: RawUsageEntry[] = [];
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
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
    if (!Number.isFinite(ms) || ms < cutoffMs) continue;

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

    const msgId = typeof msg?.id === 'string' ? msg.id : typeof obj.requestId === 'string' ? obj.requestId : null;
    if (msgId) {
      // 同一次流式回复只保留最终最大计数，杜绝重复累加
      const prev = byMsgId.get(msgId);
      const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
      const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) byMsgId.set(msgId, entry);
    } else {
      anonymousEntries.push(entry);
    }
  }

  return [...byMsgId.values(), ...anonymousEntries];
}

function parseCodexJsonlFile(filePath: string, cutoffMs: number): RawUsageEntry[] {
  const out: RawUsageEntry[] = [];
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }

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
    if (!Number.isFinite(ms) || ms < cutoffMs) continue;

    const payload = obj.payload as Record<string, unknown> | undefined;
    const info = payload?.info as Record<string, unknown> | undefined;
    const usage = (info?.last_token_usage ?? payload?.usage ?? obj.usage) as Record<string, unknown> | undefined;
    if (!usage || typeof usage !== 'object') continue;

    // Codex cached_input_tokens 属于 cache read，需从 input_tokens 中扣除（若 input_tokens 已含 cached）
    const rawInput = Number(usage.input_tokens ?? 0) || 0;
    const cachedInput = Number(usage.cached_input_tokens ?? usage.cache_read_input_tokens ?? 0) || 0;
    const effectiveInput = Math.max(0, rawInput - cachedInput);
    const output = Number(usage.output_tokens ?? 0) || 0;
    if (effectiveInput + output <= 0) continue;

    out.push({
      timestamp: ts,
      source: 'codex',
      inputTokens: effectiveInput,
      outputTokens: output,
      cacheReadTokens: cachedInput,
    });
  }

  return out;
}

/**
 * 本地扫描 Claude Code 与 Codex 日志并聚合为纯匿名小时桶（绝不读取/上传任何提示词或路径）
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

  for (const f of claudeFiles) {
    allEntries.push(...parseClaudeJsonlFile(f, cutoffMs));
  }
  for (const f of codexFiles) {
    allEntries.push(...parseCodexJsonlFile(f, cutoffMs));
  }

  const buckets = aggregateUsageEntries(allEntries);
  const totalEffectiveTokens = buckets.reduce((acc, b) => acc + b.tokens, 0);

  return {
    buckets,
    claudeFilesScanned: claudeFiles.length,
    codexFilesScanned: codexFiles.length,
    rawEntriesFound: allEntries.length,
    totalEffectiveTokens,
  };
}
