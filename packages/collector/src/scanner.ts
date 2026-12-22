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

function parseClaudeJsonlFile(
  filePath: string,
  cutoffMs: number,
  sharedByMsgId: Map<string, RawUsageEntry>,
): RawUsageEntry[] {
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

    // P1-2：跨文件全局按 message.id / requestId 去重，避免 --resume 与分叉会话重复计数
    const msgId = typeof msg?.id === 'string' ? msg.id : null;
    const reqId = typeof obj.requestId === 'string' ? obj.requestId : null;
    const dedupKey = msgId ? `msg:${msgId}` : reqId ? `req:${reqId}` : null;
    if (dedupKey) {
      // 同一次回复（无论同文件流式或跨文件复制）只保留最终最大有效计数
      const prev = sharedByMsgId.get(dedupKey);
      const prevSum = (prev?.inputTokens ?? 0) + (prev?.outputTokens ?? 0) + (prev?.cacheCreationTokens ?? 0);
      const curSum = (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0) + (entry.cacheCreationTokens ?? 0);
      if (!prev || curSum >= prevSum) sharedByMsgId.set(dedupKey, entry);
    } else {
      anonymousEntries.push(entry);
    }
  }

  return anonymousEntries;
}

function parseCodexJsonlFile(filePath: string, cutoffMs: number): RawUsageEntry[] {
  const out: RawUsageEntry[] = [];
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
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
    if (!Number.isFinite(ms) || ms < cutoffMs) continue;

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

      // 与上一条累计值完全一致 → 属于 Codex 重复状态广播，直接跳过
      if (
        prevTotal &&
        curTotal.input === prevTotal.input &&
        curTotal.cached === prevTotal.cached &&
        curTotal.output === prevTotal.output &&
        curTotal.total === prevTotal.total
      ) {
        continue;
      }

      // 优先使用相邻 total_token_usage 的单调增量；若出现会话重置则回退到 last_token_usage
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
        timestamp: ts,
        source: 'codex',
        inputTokens: effectiveInput,
        outputTokens: output,
        cacheReadTokens: cachedInput,
      });
      continue;
    }

    if (!lastUsage || typeof lastUsage !== 'object') continue;

    // 兼容仅含 last_token_usage / usage 的旧格式日志
    const rawInput = Number(lastUsage.input_tokens ?? 0) || 0;
    const cachedInput = Number(lastUsage.cached_input_tokens ?? lastUsage.cache_read_input_tokens ?? 0) || 0;
    const effectiveInput = Math.max(0, rawInput - cachedInput);
    const output = Number(lastUsage.output_tokens ?? 0) || 0;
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
  const claudeByMsgId = new Map<string, RawUsageEntry>();

  for (const f of claudeFiles) {
    allEntries.push(...parseClaudeJsonlFile(f, cutoffMs, claudeByMsgId));
  }
  allEntries.push(...claudeByMsgId.values());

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
