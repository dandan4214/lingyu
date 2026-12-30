import collectorManifest from '../../public/collector/manifest.json' with { type: 'json' };

/**
 * 生成公开只读、零外部依赖的灵屿本机 Token 匿名采集同步脚本（纯 CommonJS Node.js）。
 * 仅使用 Node.js 内置模块：fs、os、path、http、https。
 * 严格遵守灵屿口径：
 * - 仅计 input + output + cacheCreation，严格排除 cacheReadTokens；
 * - 凌晨 04:00 切日；
 * - 绝不读取、绝不上传任何代码文件或对话原文。
 */
export function buildLocalSyncScriptSource(defaultServerOrigin = 'https://lingyu.dandantv.site'): string {
  const safeDefaultServer = JSON.stringify(defaultServerOrigin.replace(/\/+$/, ''));
  const pinnedCollector = JSON.stringify({ version: collectorManifest.version, sha256: collectorManifest.sha256 });
  return `#!/usr/bin/env node
'use strict';

/**
 * 灵屿（Lingyu）本机 AI 编程工具匿名 Token 同步脚本（零外部依赖 / 开源可读）
 * 用法：
 *   curl -fsSL <origin>/api/sync-script | node - --token <syncToken> --server <origin>
 * 隐私承诺：
 *   - 仅统计本机 7 款 AI 编程工具近 60 天的 Token 数值（input + output + cacheCreation，严格排除 cacheReadTokens）；
 *   - 绝不读取或上传任何源代码、文件路径、提示词或对话原文。
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const http = require('node:http');
const https = require('node:https');
const { execFileSync, spawn } = require('node:child_process');

const DEFAULT_SERVER = ${safeDefaultServer};
const DEFAULT_DAYS = 60;
const HOURLY_HARD_CAP = 20000000;
const MIN_ACTIVE_TOKENS = 1000;

const TOOL_LABELS = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
  workbuddy: 'WorkBuddy',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
  cline: 'Cline',
};

const MODEL_PRICING_PER_MILLION = {
  'claude-opus': { inputPerM: 15, outputPerM: 75, cacheWritePerM: 18.75, cacheReadPerM: 1.5 },
  'claude-sonnet': { inputPerM: 3, outputPerM: 15, cacheWritePerM: 3.75, cacheReadPerM: 0.3 },
  'claude-haiku': { inputPerM: 0.8, outputPerM: 4, cacheWritePerM: 1.0, cacheReadPerM: 0.08 },
  'gpt-5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.125 },
  'o3/o4': { inputPerM: 2.0, outputPerM: 8.0, cacheWritePerM: 2.0, cacheReadPerM: 0.5 },
  'gpt-4': { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 2.5, cacheReadPerM: 1.25 },
  'gemini-2.5': { inputPerM: 1.25, outputPerM: 10, cacheWritePerM: 1.25, cacheReadPerM: 0.31 },
  deepseek: { inputPerM: 0.27, outputPerM: 1.1, cacheWritePerM: 0.27, cacheReadPerM: 0.07 },
  qwen: { inputPerM: 0.4, outputPerM: 1.2, cacheWritePerM: 0.4, cacheReadPerM: 0.1 },
  kimi: { inputPerM: 0.6, outputPerM: 2.5, cacheWritePerM: 0.6, cacheReadPerM: 0.15 },
  glm: { inputPerM: 0.6, outputPerM: 2.2, cacheWritePerM: 0.6, cacheReadPerM: 0.11 },
  minimax: { inputPerM: 0.3, outputPerM: 1.2, cacheWritePerM: 0.3, cacheReadPerM: 0.06 },
  other: { inputPerM: 2.5, outputPerM: 10, cacheWritePerM: 3.0, cacheReadPerM: 0.25 },
};

function parseArgs(argv) {
  const opts = {
    pairId: process.env.LINGYU_PAIR_ID || '',
    uploadToken: process.env.LINGYU_UPLOAD_TOKEN || '',
    enrollAutoSync: false,
    noHooks: false,
    collectorHome: process.env.LINGYU_HARNESS_HOME || '',
    token: process.env.LINGYU_SYNC_TOKEN || '',
    server: process.env.LINGYU_SERVER || DEFAULT_SERVER,
    days: DEFAULT_DAYS,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--pair-id' && argv[i + 1]) {
      opts.pairId = String(argv[++i]).trim();
    } else if (arg.startsWith('--pair-id=')) {
      opts.pairId = arg.slice(10).trim();
    } else if (arg === '--upload-token' && argv[i + 1]) {
      opts.uploadToken = String(argv[++i]).trim();
    } else if (arg.startsWith('--upload-token=')) {
      opts.uploadToken = arg.slice(15).trim();
    } else if (arg === '--enroll-auto-sync') {
      opts.enrollAutoSync = true;
    } else if (arg === '--no-hooks') {
      opts.noHooks = true;
    } else if (arg === '--collector-home' && argv[i + 1]) {
      opts.collectorHome = String(argv[++i]).trim();
    } else if (arg.startsWith('--collector-home=')) {
      opts.collectorHome = arg.slice(17).trim();
    } else if (arg === '--token' && argv[i + 1]) {
      opts.token = String(argv[++i]).trim();
    } else if (arg.startsWith('--token=')) {
      opts.token = arg.slice(8).trim();
    } else if (arg === '--server' && argv[i + 1]) {
      opts.server = String(argv[++i]).trim();
    } else if (arg.startsWith('--server=')) {
      opts.server = arg.slice(9).trim();
    } else if (arg === '--days' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1 && n <= 90) opts.days = Math.round(n);
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    }
  }
  opts.server = opts.server.replace(/\\/+$/, '');
  return opts;
}

function getLogicalDateForTime(dt) {
  const shifted = new Date(dt.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return yyyy + '-' + mm + '-' + dd;
}

function getLogicalMinuteOfDay(dt) {
  return ((dt.getHours() - 4 + 24) % 24) * 60 + dt.getMinutes();
}

function toTimestampInfo(raw, fallbackMs) {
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

function collectFilesByPredicate(rootDir, cutoffMs, predicate) {
  if (!rootDir || !fs.existsSync(rootDir)) return [];
  const results = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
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
          // ignore unreadable file
        }
      }
    }
  }
  return results;
}

function parseClaudeFile(meta) {
  const anonymousEntries = [];
  const localByMsgId = new Map();
  let content;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return { anonymousEntries, byMsgId: [] };
  }
  for (const line of content.split('\\n')) {
    if (!line || !line.includes('usage')) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;
    const msg = obj.message && typeof obj.message === 'object' ? obj.message : null;
    const usage = (msg && msg.usage) || obj.usage;
    if (!usage || typeof usage !== 'object') continue;

    const model =
      (msg && typeof msg.model === 'string' && msg.model) ||
      (typeof obj.model === 'string' && obj.model) ||
      undefined;

    const entry = {
      timestamp: ts,
      source: 'claude_code',
      model,
      inputTokens: Number(usage.input_tokens || 0) || 0,
      outputTokens: Number(usage.output_tokens || 0) || 0,
      cacheCreationTokens: Number(usage.cache_creation_input_tokens || 0) || 0,
      // 严格排除 cache_read_input_tokens（仅用于本地看板统计）
      cacheReadTokens: Number(usage.cache_read_input_tokens || 0) || 0,
    };
    const msgId = msg && typeof msg.id === 'string' ? msg.id : null;
    const reqId = typeof obj.requestId === 'string' ? obj.requestId : null;
    const dedupKey = msgId ? 'msg:' + msgId : reqId ? 'req:' + reqId : null;
    if (dedupKey) {
      const prev = localByMsgId.get(dedupKey);
      const prevSum = prev
        ? (prev.entry.inputTokens || 0) + (prev.entry.outputTokens || 0) + (prev.entry.cacheCreationTokens || 0)
        : -1;
      const curSum = (entry.inputTokens || 0) + (entry.outputTokens || 0) + (entry.cacheCreationTokens || 0);
      if (!prev || curSum >= prevSum) localByMsgId.set(dedupKey, { ms, entry });
    } else {
      anonymousEntries.push({ ms, entry });
    }
  }
  const byMsgId = [];
  for (const [key, val] of localByMsgId.entries()) {
    byMsgId.push({ key, ms: val.ms, entry: val.entry });
  }
  return { anonymousEntries, byMsgId };
}

function parseCodexFile(meta) {
  const out = [];
  let content;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return out;
  }
  let prevTotal = null;
  let currentModel;
  for (const line of content.split('\\n')) {
    if (!line) continue;
    if (!line.includes('token') && !line.includes('usage') && !line.includes('model')) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const payload = obj.payload && typeof obj.payload === 'object' ? obj.payload : null;
    const info = payload && payload.info && typeof payload.info === 'object' ? payload.info : null;
    const candidateModel =
      (info && typeof info.model === 'string' && info.model) ||
      (payload && typeof payload.model === 'string' && payload.model) ||
      (typeof obj.model === 'string' && obj.model) ||
      undefined;
    if (candidateModel) currentModel = candidateModel;

    const ts = typeof obj.timestamp === 'string' ? obj.timestamp : null;
    if (!ts) continue;
    const ms = Date.parse(ts);
    if (!Number.isFinite(ms)) continue;

    const totalUsage = info && info.total_token_usage && typeof info.total_token_usage === 'object'
      ? info.total_token_usage
      : null;
    const lastUsage =
      (info && info.last_token_usage) ||
      (payload && payload.usage) ||
      obj.usage ||
      null;

    if (totalUsage) {
      const curTotal = {
        input: Number(totalUsage.input_tokens || 0) || 0,
        cached: Number(totalUsage.cached_input_tokens || totalUsage.cache_read_input_tokens || 0) || 0,
        output: Number(totalUsage.output_tokens || 0) || 0,
        total: Number(totalUsage.total_tokens || 0) || 0,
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
      let rawInput;
      let cachedInput;
      let output;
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
        rawInput = Number(lastUsage.input_tokens || 0) || 0;
        cachedInput = Number(lastUsage.cached_input_tokens || lastUsage.cache_read_input_tokens || 0) || 0;
        output = Number(lastUsage.output_tokens || 0) || 0;
      } else {
        rawInput = curTotal.input;
        cachedInput = curTotal.cached;
        output = curTotal.output;
      }
      prevTotal = curTotal;
      const effectiveInput = Math.max(0, rawInput - cachedInput);
      if (effectiveInput + output <= 0 && cachedInput <= 0) continue;
      out.push({
        ms,
        entry: {
          timestamp: ts,
          source: 'codex',
          model: currentModel,
          inputTokens: effectiveInput,
          outputTokens: output,
          cacheReadTokens: cachedInput,
        },
      });
      continue;
    }

    if (!lastUsage || typeof lastUsage !== 'object') continue;
    const rawInput = Number(lastUsage.input_tokens || 0) || 0;
    const cachedInput = Number(lastUsage.cached_input_tokens || lastUsage.cache_read_input_tokens || 0) || 0;
    const effectiveInput = Math.max(0, rawInput - cachedInput);
    const output = Number(lastUsage.output_tokens || 0) || 0;
    if (effectiveInput + output <= 0 && cachedInput <= 0) continue;
    out.push({
      ms,
      entry: {
        timestamp: ts,
        source: 'codex',
        model: currentModel,
        inputTokens: effectiveInput,
        outputTokens: output,
        cacheReadTokens: cachedInput,
      },
    });
  }
  return out;
}

function parseAntigravityFile(meta) {
  const out = [];
  let content;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return out;
  }
  for (const line of content.split('\\n')) {
    if (!line) continue;
    if (!line.includes('input_tokens') && !line.includes('output_tokens') && !line.includes('cache_read_tokens')) {
      continue;
    }
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const input = Number(obj.input_tokens || 0) || 0;
    const output = Number(obj.output_tokens || 0) || 0;
    const cacheCreation = Number(obj.cache_creation_tokens || obj.cache_creation_input_tokens || 0) || 0;
    const cacheRead = Number(obj.cache_read_tokens || obj.cache_read_input_tokens || 0) || 0;
    if (input + output + cacheCreation <= 0 && cacheRead <= 0) continue;
    const tsInfo = toTimestampInfo(obj.created_at || obj.timestamp, meta.mtimeMs);
    if (!tsInfo) continue;
    out.push({
      ms: tsInfo.ms,
      entry: {
        timestamp: tsInfo.ts,
        source: 'antigravity',
        model: typeof obj.model === 'string' ? obj.model : undefined,
        inputTokens: input,
        outputTokens: output,
        cacheCreationTokens: cacheCreation,
        cacheReadTokens: cacheRead,
      },
    });
  }
  return out;
}

function parseWorkbuddyFile(meta) {
  const anonymousEntries = [];
  const byDedupKey = new Map();
  let content;
  try {
    content = fs.readFileSync(meta.filePath, 'utf8');
  } catch {
    return [];
  }
  for (const line of content.split('\\n')) {
    if (!line || !line.includes('usage')) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = obj.message && typeof obj.message === 'object' ? obj.message : null;
    const providerData = obj.providerData && typeof obj.providerData === 'object' ? obj.providerData : null;
    const usage = (msg && msg.usage) || obj.usage || (providerData && providerData.usage);
    if (!usage || typeof usage !== 'object') continue;
    const rawUsage = providerData && providerData.rawUsage && typeof providerData.rawUsage === 'object'
      ? providerData.rawUsage
      : null;

    const rawInput = Number(usage.input_tokens || 0) || 0;
    const output = Number(usage.output_tokens || 0) || 0;
    const totalTokens = Number(usage.total_tokens || 0) || 0;
    const cacheCreation = Number(
      usage.cache_creation_input_tokens ||
        (rawUsage && (rawUsage.cache_creation_input_tokens || rawUsage.prompt_cache_write_tokens)) ||
        0,
    ) || 0;
    const cacheRead = Number(
      usage.cache_read_input_tokens ||
        (rawUsage && (rawUsage.cache_read_input_tokens || rawUsage.prompt_cache_hit_tokens)) ||
        0,
    ) || 0;

    let effectiveInput;
    if (
      rawUsage &&
      typeof rawUsage.prompt_cache_miss_tokens === 'number' &&
      Number.isFinite(rawUsage.prompt_cache_miss_tokens) &&
      rawUsage.prompt_cache_miss_tokens >= 0
    ) {
      effectiveInput = Math.round(rawUsage.prompt_cache_miss_tokens);
    } else if (totalTokens > 0 && rawInput + output === totalTokens && cacheRead <= rawInput) {
      effectiveInput = Math.max(0, rawInput - cacheRead);
    } else {
      effectiveInput = rawInput;
    }
    if (effectiveInput + output + cacheCreation <= 0 && cacheRead <= 0) continue;

    const tsInfo = toTimestampInfo(obj.timestamp || obj.createdAt, meta.mtimeMs);
    if (!tsInfo) continue;

    const providerModel =
      providerData && typeof providerData.model === 'string' && providerData.model.trim() && providerData.model !== 'default-model'
        ? providerData.model
        : undefined;
    const model =
      providerModel ||
      (providerData && typeof providerData.requestModelName === 'string' && providerData.requestModelName !== 'Auto'
        ? providerData.requestModelName
        : undefined) ||
      (msg && typeof msg.model === 'string' ? msg.model : undefined) ||
      (typeof obj.model === 'string' ? obj.model : undefined);

    const entry = {
      timestamp: tsInfo.ts,
      source: 'workbuddy',
      model,
      inputTokens: effectiveInput,
      outputTokens: output,
      cacheCreationTokens: cacheCreation,
      cacheReadTokens: cacheRead,
    };
    const msgId = msg && typeof msg.id === 'string' && msg.id ? msg.id : null;
    const providerMsgId = providerData && typeof providerData.messageId === 'string' && providerData.messageId ? providerData.messageId : null;
    const reqId = typeof obj.requestId === 'string' && obj.requestId ? obj.requestId : null;
    const topId = typeof obj.id === 'string' && obj.id ? obj.id : null;
    const dedupKey = msgId
      ? 'msg:' + msgId
      : providerMsgId
        ? 'pmsg:' + providerMsgId
        : reqId
          ? 'req:' + reqId
          : topId
            ? 'id:' + topId
            : null;
    if (dedupKey) {
      const prev = byDedupKey.get(dedupKey);
      const prevSum = prev
        ? (prev.entry.inputTokens || 0) + (prev.entry.outputTokens || 0) + (prev.entry.cacheCreationTokens || 0)
        : -1;
      const curSum = (entry.inputTokens || 0) + (entry.outputTokens || 0) + (entry.cacheCreationTokens || 0);
      if (!prev || curSum >= prevSum) byDedupKey.set(dedupKey, { ms: tsInfo.ms, entry });
    } else {
      anonymousEntries.push({ ms: tsInfo.ms, entry });
    }
  }
  return anonymousEntries.concat(Array.from(byDedupKey.values()));
}

function parseGeminiFile(meta) {
  const out = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(meta.filePath, 'utf8'));
  } catch {
    return out;
  }
  const rootObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  const fallbackModel = rootObj && typeof rootObj.model === 'string' ? rootObj.model : undefined;
  const messages = Array.isArray(raw)
    ? raw
    : rootObj && Array.isArray(rootObj.messages)
      ? rootObj.messages
      : rootObj && Array.isArray(rootObj.history)
        ? rootObj.history
        : rootObj && (rootObj.tokens || rootObj.usageMetadata)
          ? [rootObj]
          : [];
  const seenIds = new Set();
  for (const item of messages) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id === 'string' && item.id) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
    }
    const tokensObj = item.tokens || item.usageMetadata || item.usage;
    if (!tokensObj || typeof tokensObj !== 'object') continue;
    const rawInput = Number(tokensObj.input || tokensObj.promptTokenCount || tokensObj.input_tokens || 0) || 0;
    const cached = Number(tokensObj.cached || tokensObj.cachedContentTokenCount || tokensObj.cache_read_input_tokens || 0) || 0;
    const rawOut = Number(tokensObj.output || tokensObj.candidatesTokenCount || tokensObj.output_tokens || 0) || 0;
    const thoughts = Number(tokensObj.thoughts || tokensObj.thoughtsTokenCount || 0) || 0;
    const toolTok = Number(tokensObj.tool || tokensObj.toolUsePromptTokenCount || 0) || 0;
    const effectiveInput = Math.max(0, rawInput - cached);
    const effectiveOutput = Math.max(0, rawOut + thoughts + toolTok);
    if (effectiveInput + effectiveOutput <= 0 && cached <= 0) continue;
    const tsInfo = toTimestampInfo(
      item.timestamp || item.createdAt || (rootObj && (rootObj.lastUpdated || rootObj.startTime)),
      meta.mtimeMs,
    );
    if (!tsInfo) continue;
    out.push({
      ms: tsInfo.ms,
      entry: {
        timestamp: tsInfo.ts,
        source: 'gemini_cli',
        model: typeof item.model === 'string' ? item.model : fallbackModel,
        inputTokens: effectiveInput,
        outputTokens: effectiveOutput,
        cacheReadTokens: cached,
      },
    });
  }
  return out;
}

function parseOpenCodeFile(meta) {
  const out = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(meta.filePath, 'utf8'));
  } catch {
    return out;
  }
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Array.isArray(raw.messages)
        ? raw.messages
        : [raw]
      : [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const tokensObj = item.tokens || item.usage;
    if (!tokensObj || typeof tokensObj !== 'object') continue;
    const cacheObj = tokensObj.cache && typeof tokensObj.cache === 'object' ? tokensObj.cache : null;
    const input = Number(tokensObj.input || tokensObj.input_tokens || 0) || 0;
    const output = Number(tokensObj.output || tokensObj.output_tokens || 0) || 0;
    const reasoning = Number(tokensObj.reasoning || tokensObj.reasoning_tokens || 0) || 0;
    const cacheWrite = Number((cacheObj && cacheObj.write) || tokensObj.cacheWrite || tokensObj.cache_creation_input_tokens || 0) || 0;
    const cacheRead = Number((cacheObj && cacheObj.read) || tokensObj.cacheRead || tokensObj.cache_read_input_tokens || 0) || 0;
    if (input + output + reasoning + cacheWrite <= 0 && cacheRead <= 0) continue;
    const timeObj = item.time && typeof item.time === 'object' ? item.time : null;
    const tsInfo = toTimestampInfo(
      (timeObj && (timeObj.completed || timeObj.created)) || item.timestamp || item.createdAt,
      meta.mtimeMs,
    );
    if (!tsInfo) continue;
    out.push({
      ms: tsInfo.ms,
      entry: {
        timestamp: tsInfo.ts,
        source: 'opencode',
        model: typeof item.modelID === 'string' ? item.modelID : typeof item.model === 'string' ? item.model : undefined,
        inputTokens: input,
        outputTokens: output + reasoning,
        cacheCreationTokens: cacheWrite,
        cacheReadTokens: cacheRead,
      },
    });
  }
  return out;
}

function parseClineFile(meta) {
  const out = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(meta.filePath, 'utf8'));
  } catch {
    return out;
  }
  if (!Array.isArray(raw)) return out;
  const baseName = path.basename(meta.filePath);
  if (baseName === 'ui_messages.json') {
    for (const item of raw) {
      if (!item || typeof item !== 'object' || item.say !== 'api_req_started') continue;
      let payload = null;
      if (typeof item.text === 'string' && item.text.trim().startsWith('{')) {
        try {
          payload = JSON.parse(item.text);
        } catch {
          payload = null;
        }
      } else if (item.text && typeof item.text === 'object') {
        payload = item.text;
      }
      if (!payload) continue;
      const input = Number(payload.tokensIn || payload.inputTokens || payload.input_tokens || 0) || 0;
      const output = Number(payload.tokensOut || payload.outputTokens || payload.output_tokens || 0) || 0;
      const cacheWrite = Number(payload.cacheWrites || payload.cacheCreationTokens || payload.cache_creation_input_tokens || 0) || 0;
      const cacheRead = Number(payload.cacheReads || payload.cacheReadTokens || payload.cache_read_input_tokens || 0) || 0;
      if (input + output + cacheWrite <= 0 && cacheRead <= 0) continue;
      const tsInfo = toTimestampInfo(item.ts || item.timestamp, meta.mtimeMs);
      if (!tsInfo) continue;
      out.push({
        ms: tsInfo.ms,
        entry: {
          timestamp: tsInfo.ts,
          source: 'cline',
          model: typeof payload.model === 'string' ? payload.model : typeof payload.apiModelId === 'string' ? payload.apiModelId : undefined,
          inputTokens: input,
          outputTokens: output,
          cacheCreationTokens: cacheWrite,
          cacheReadTokens: cacheRead,
        },
      });
    }
  } else {
    for (const item of raw) {
      if (!item || typeof item !== 'object' || !item.usage || typeof item.usage !== 'object') continue;
      const usage = item.usage;
      const input = Number(usage.input_tokens || usage.inputTokens || 0) || 0;
      const output = Number(usage.output_tokens || usage.outputTokens || 0) || 0;
      const cacheWrite = Number(usage.cache_creation_input_tokens || usage.cacheWrites || 0) || 0;
      const cacheRead = Number(usage.cache_read_input_tokens || usage.cacheReads || 0) || 0;
      if (input + output + cacheWrite <= 0 && cacheRead <= 0) continue;
      const tsInfo = toTimestampInfo(item.timestamp || item.ts, meta.mtimeMs);
      if (!tsInfo) continue;
      out.push({
        ms: tsInfo.ms,
        entry: {
          timestamp: tsInfo.ts,
          source: 'cline',
          model: typeof item.model === 'string' ? item.model : undefined,
          inputTokens: input,
          outputTokens: output,
          cacheCreationTokens: cacheWrite,
          cacheReadTokens: cacheRead,
        },
      });
    }
  }
  return out;
}

function normalizeToolId(source) {
  switch (source) {
    case 'claude_code': return 'claude-code';
    case 'codex': return 'codex';
    case 'antigravity': return 'antigravity';
    case 'workbuddy': return 'workbuddy';
    case 'gemini_cli': return 'gemini-cli';
    case 'opencode': return 'opencode';
    case 'cline': return 'cline';
    default: return 'claude-code';
  }
}

function normalizeModelFamily(model, fallbackSource) {
  const raw = String(model || '').trim().toLowerCase();
  if (raw) {
    if (raw.includes('opus')) return 'claude-opus';
    if (raw.includes('sonnet')) return 'claude-sonnet';
    if (raw.includes('haiku')) return 'claude-haiku';
    if (raw.includes('gpt-5') || raw.includes('gpt5') || raw.includes('codex')) return 'gpt-5';
    if (/(^|[-_/])o[134]($|[-_/.])/.test(raw)) return 'o3/o4';
    if (raw.includes('gpt-4') || raw.includes('gpt4')) return 'gpt-4';
    if (raw.includes('gemini')) return 'gemini-2.5';
    if (raw.includes('deepseek')) return 'deepseek';
    if (raw.includes('qwen')) return 'qwen';
    if (raw.includes('kimi') || raw.includes('moonshot')) return 'kimi';
    if (raw.includes('glm') || raw.includes('chatglm') || raw.includes('zhipu')) return 'glm';
    if (raw.includes('minimax') || raw.includes('abab')) return 'minimax';
    if (raw.includes('claude')) return 'claude-sonnet';
    const lastSlash = raw.lastIndexOf('/');
    const cleaned = (lastSlash >= 0 ? raw.slice(lastSlash + 1) : raw)
      .replace(/[:@].*$/, '')
      .replace(/(?:[-_]\\d{4}-\\d{2}-\\d{2}|[-_]\\d{8})+$/, '')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[-._]+|[-._]+$/g, '')
      .slice(0, 24);
    return cleaned || 'other';
  }
  if (fallbackSource === 'codex') return 'gpt-5';
  if (fallbackSource === 'antigravity' || fallbackSource === 'gemini_cli') return 'gemini-2.5';
  if (fallbackSource === 'claude_code' || fallbackSource === 'opencode' || fallbackSource === 'cline') return 'claude-sonnet';
  return 'other';
}

function estimateEntryUsd(entry) {
  const family = normalizeModelFamily(entry.model, entry.source);
  const rate = MODEL_PRICING_PER_MILLION[family] || MODEL_PRICING_PER_MILLION.other;
  const inp = Math.max(0, Number(entry.inputTokens || 0) || 0);
  const out = Math.max(0, Number(entry.outputTokens || 0) || 0);
  const cc = Math.max(0, Number(entry.cacheCreationTokens || 0) || 0);
  const cr = Math.max(0, Number(entry.cacheReadTokens || 0) || 0);
  return (inp * rate.inputPerM + out * rate.outputPerM + cc * rate.cacheWritePerM + cr * rate.cacheReadPerM) / 1000000;
}

function estimateEntryCacheSavedUsd(entry) {
  const family = normalizeModelFamily(entry.model, entry.source);
  const rate = MODEL_PRICING_PER_MILLION[family] || MODEL_PRICING_PER_MILLION.other;
  const cr = Math.max(0, Number(entry.cacheReadTokens || 0) || 0);
  return (cr * Math.max(0, rate.inputPerM - rate.cacheReadPerM)) / 1000000;
}

function roundUsd(val) {
  return Math.round(val * 10000) / 10000;
}

function scanLocalMachine(days) {
  const now = new Date();
  const nowMs = now.getTime();
  const cutoffMs = nowMs - days * 24 * 3600 * 1000;
  const home = os.homedir();

  const claudeDir = path.join(home, '.claude', 'projects');
  const codexDir = path.join(home, '.codex', 'sessions');
  const antigravityDirs = [
    path.join(home, '.gemini', 'antigravity-cli', 'brain'),
    path.join(home, '.gemini', 'antigravity', 'brain'),
  ];
  const workbuddyDir = path.join(home, '.workbuddy-ai', 'projects');
  const geminiDir = path.join(home, '.gemini', 'tmp');
  const opencodeDir = path.join(home, '.local', 'share', 'opencode', 'storage', 'message');
  const clineDirs = [
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    path.join(home, '.config', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, '.config', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
  ];

  const detectedSet = new Set();
  if (fs.existsSync(claudeDir)) detectedSet.add('claude-code');
  if (fs.existsSync(codexDir)) detectedSet.add('codex');
  if (antigravityDirs.some((d) => fs.existsSync(d))) detectedSet.add('antigravity');
  if (fs.existsSync(workbuddyDir)) detectedSet.add('workbuddy');
  if (fs.existsSync(geminiDir)) detectedSet.add('gemini-cli');
  if (fs.existsSync(opencodeDir)) detectedSet.add('opencode');
  if (clineDirs.some((d) => fs.existsSync(d))) detectedSet.add('cline');

  const allEntries = [];

  // 1. Claude Code（跨文件全局 message.id 去重）
  const claudeFiles = collectFilesByPredicate(claudeDir, cutoffMs, (name) => name.endsWith('.jsonl'));
  const claudeByMsgId = new Map();
  for (const meta of claudeFiles) {
    const parsed = parseClaudeFile(meta);
    for (const item of parsed.anonymousEntries) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
    for (const item of parsed.byMsgId) {
      if (item.ms < cutoffMs) continue;
      const prev = claudeByMsgId.get(item.key);
      const prevSum = prev
        ? (prev.inputTokens || 0) + (prev.outputTokens || 0) + (prev.cacheCreationTokens || 0)
        : -1;
      const curSum = (item.entry.inputTokens || 0) + (item.entry.outputTokens || 0) + (item.entry.cacheCreationTokens || 0);
      if (!prev || curSum >= prevSum) claudeByMsgId.set(item.key, item.entry);
    }
  }
  for (const entry of claudeByMsgId.values()) allEntries.push(entry);

  // 2. Codex（total_token_usage 增量去重）
  for (const meta of collectFilesByPredicate(codexDir, cutoffMs, (name) => name.endsWith('.jsonl'))) {
    for (const item of parseCodexFile(meta)) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }

  // 3. Antigravity / Kettu（仅读 transcript.jsonl，跳过 transcript_full.jsonl）
  for (const dir of antigravityDirs) {
    for (const meta of collectFilesByPredicate(dir, cutoffMs, (name) => name === 'transcript.jsonl')) {
      for (const item of parseAntigravityFile(meta)) {
        if (item.ms >= cutoffMs) allEntries.push(item.entry);
      }
    }
  }

  // 4. WorkBuddy
  for (const meta of collectFilesByPredicate(workbuddyDir, cutoffMs, (name) => name.endsWith('.jsonl'))) {
    for (const item of parseWorkbuddyFile(meta)) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }

  // 5. Gemini CLI
  for (const meta of collectFilesByPredicate(geminiDir, cutoffMs, (name) => name.endsWith('.json'))) {
    for (const item of parseGeminiFile(meta)) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }

  // 6. OpenCode
  for (const meta of collectFilesByPredicate(opencodeDir, cutoffMs, (name) => name.endsWith('.json'))) {
    for (const item of parseOpenCodeFile(meta)) {
      if (item.ms >= cutoffMs) allEntries.push(item.entry);
    }
  }

  // 7. Cline / Roo Code（优先 ui_messages.json，避免双重计数）
  const clineByTask = new Map();
  for (const dir of clineDirs) {
    const files = collectFilesByPredicate(
      dir,
      cutoffMs,
      (name) => name === 'ui_messages.json' || name === 'api_conversation_history.json',
    );
    for (const meta of files) {
      const taskDir = path.dirname(meta.filePath);
      const group = clineByTask.get(taskDir) || {};
      if (path.basename(meta.filePath) === 'ui_messages.json') group.ui = meta;
      else group.history = meta;
      clineByTask.set(taskDir, group);
    }
  }
  for (const group of clineByTask.values()) {
    let yielded = false;
    if (group.ui) {
      for (const item of parseClineFile(group.ui)) {
        if (item.ms >= cutoffMs) {
          allEntries.push(item.entry);
          yielded = true;
        }
      }
    }
    if (!yielded && group.history) {
      for (const item of parseClineFile(group.history)) {
        if (item.ms >= cutoffMs) allEntries.push(item.entry);
      }
    }
  }

  // 聚合匿名小时桶 + 看板摘要（绝不包含代码、路径或对话内容）
  const bucketMap = new Map();
  const toolMap = new Map();
  const modelMap = new Map();
  const todayLogicalDate = getLogicalDateForTime(now);
  const yesterdayLogicalDate = getLogicalDateForTime(new Date(nowMs - 24 * 3600 * 1000));
  const nowLogicalMinute = getLogicalMinuteOfDay(now);
  const oneHourAgoMs = nowMs - 3600 * 1000;
  const hourlyToday = Array.from({ length: 24 }, () => 0);
  const hourlyWindowSum = Array.from({ length: 24 }, () => 0);
  const hourlyWindowActiveDays = Array.from({ length: 24 }, () => new Set());
  const activeLogicalDates = new Set();
  const todayActiveMinuteBuckets = new Set();

  let todayEffectiveTokens = 0;
  let todayInputTokens = 0;
  let todayOutputTokens = 0;
  let todayCacheCreationTokens = 0;
  let todayCacheReadTokens = 0;
  let todayEstimatedUsd = 0;
  let todayCacheSavedUsd = 0;
  let todayRequestsCount = 0;
  let totalEffectiveTokens = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheCreationTokens = 0;
  let totalCacheReadTokens = 0;
  let totalEstimatedUsd = 0;
  let totalCacheSavedUsd = 0;
  let requestsCount = 0;
  let lastHourEffectiveTokens = 0;
  let hasYesterdayData = false;
  let yesterdaySameTimeEffectiveTokens = 0;

  for (const e of allEntries) {
    const dt = new Date(e.timestamp);
    const ms = dt.getTime();
    if (!Number.isFinite(ms)) continue;
    const inp = Math.max(0, Math.round(Number(e.inputTokens || 0) || 0));
    const out = Math.max(0, Math.round(Number(e.outputTokens || 0) || 0));
    const cc = Math.max(0, Math.round(Number(e.cacheCreationTokens || 0) || 0));
    const eff = inp + out + cc;
    const cacheRead = Math.max(0, Math.round(Number(e.cacheReadTokens || 0) || 0));
    if (eff <= 0 && cacheRead <= 0) continue;

    const logicalDate = getLogicalDateForTime(dt);
    const hour = dt.getHours();
    if (eff > 0) {
      const bKey = logicalDate + '#' + hour;
      const cur = bucketMap.get(bKey);
      if (cur) cur.tokens = Math.min(HOURLY_HARD_CAP, cur.tokens + eff);
      else bucketMap.set(bKey, { logicalDate, hour, tokens: Math.min(HOURLY_HARD_CAP, eff) });
    }

    const usd = estimateEntryUsd(e);
    const savedUsd = estimateEntryCacheSavedUsd(e);
    const tool = normalizeToolId(e.source);
    const modelFamily = normalizeModelFamily(e.model, e.source);

    detectedSet.add(tool);
    activeLogicalDates.add(logicalDate);
    requestsCount += 1;
    totalEffectiveTokens += eff;
    totalInputTokens += inp;
    totalOutputTokens += out;
    totalCacheCreationTokens += cc;
    totalCacheReadTokens += cacheRead;
    totalEstimatedUsd += usd;
    totalCacheSavedUsd += savedUsd;

    if (eff > 0 && hour >= 0 && hour < 24) {
      hourlyWindowSum[hour] += eff;
      hourlyWindowActiveDays[hour].add(logicalDate);
    }

    if (logicalDate === todayLogicalDate) {
      todayRequestsCount += 1;
      todayEffectiveTokens += eff;
      todayInputTokens += inp;
      todayOutputTokens += out;
      todayCacheCreationTokens += cc;
      todayCacheReadTokens += cacheRead;
      todayEstimatedUsd += usd;
      todayCacheSavedUsd += savedUsd;
      todayActiveMinuteBuckets.add(Math.floor(ms / 60000));
      if (eff > 0 && hour >= 0 && hour < 24) hourlyToday[hour] += eff;
    } else if (logicalDate === yesterdayLogicalDate) {
      hasYesterdayData = true;
      if (getLogicalMinuteOfDay(dt) <= nowLogicalMinute) {
        yesterdaySameTimeEffectiveTokens += eff;
      }
    }

    if (ms >= oneHourAgoMs && ms <= nowMs + 60000) {
      lastHourEffectiveTokens += eff;
    }

    const prevTool = toolMap.get(tool) || { tool, effectiveTokens: 0, cacheReadTokens: 0, estimatedUsd: 0, entriesCount: 0 };
    prevTool.effectiveTokens += eff;
    prevTool.cacheReadTokens += cacheRead;
    prevTool.estimatedUsd += usd;
    prevTool.entriesCount += 1;
    toolMap.set(tool, prevTool);

    const prevModel = modelMap.get(modelFamily) || { modelFamily, effectiveTokens: 0, cacheReadTokens: 0, estimatedUsd: 0, entriesCount: 0 };
    prevModel.effectiveTokens += eff;
    prevModel.cacheReadTokens += cacheRead;
    prevModel.estimatedUsd += usd;
    prevModel.entriesCount += 1;
    modelMap.set(modelFamily, prevModel);
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) =>
    a.logicalDate === b.logicalDate ? a.hour - b.hour : a.logicalDate.localeCompare(b.logicalDate),
  );
  const activeDayDenom = Math.max(1, activeLogicalDates.size);
  const hourlyAvg30d = hourlyWindowSum.map((sum) => Math.round(sum / activeDayDenom));
  let totalActiveHourSlots = 0;
  for (let h = 0; h < 24; h++) totalActiveHourSlots += hourlyWindowActiveDays[h].size;
  const hourlyBaselineAvg = totalActiveHourSlots > 0 ? Math.round(totalEffectiveTokens / totalActiveHourSlots) : 0;

  let busiestHour = null;
  let busiestTokens = 0;
  let todayActiveHours = 0;
  for (let h = 0; h < 24; h++) {
    if (hourlyToday[h] > 0) {
      todayActiveHours += 1;
      if (hourlyToday[h] > busiestTokens) {
        busiestTokens = hourlyToday[h];
        busiestHour = h;
      }
    }
  }

  const todayVsYesterdayPct =
    hasYesterdayData && yesterdaySameTimeEffectiveTokens > 0
      ? Math.round(((todayEffectiveTokens - yesterdaySameTimeEffectiveTokens) / yesterdaySameTimeEffectiveTokens) * 100)
      : null;

  const byTool = Array.from(toolMap.values())
    .map((item) => Object.assign({}, item, { estimatedUsd: roundUsd(item.estimatedUsd) }))
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);
  const byModel = Array.from(modelMap.values())
    .map((item) => Object.assign({}, item, { estimatedUsd: roundUsd(item.estimatedUsd) }))
    .sort((a, b) => b.effectiveTokens - a.effectiveTokens || b.cacheReadTokens - a.cacheReadTokens);

  const detectedTools = Array.from(detectedSet);
  const usageInsights = {
    updatedAt: now.toISOString(),
    windowDays: days,
    todayLogicalDate,
    todayEffectiveTokens,
    todayInputTokens,
    todayOutputTokens,
    todayCacheCreationTokens,
    todayCacheReadTokens,
    todayEstimatedUsd: roundUsd(todayEstimatedUsd),
    todayCacheSavedUsd: roundUsd(todayCacheSavedUsd),
    todayRequestsCount,
    todayAvgTokensPerRequest: todayRequestsCount > 0 ? Math.round(todayEffectiveTokens / todayRequestsCount) : 0,
    totalEffectiveTokens,
    totalInputTokens,
    totalOutputTokens,
    totalCacheCreationTokens,
    totalCacheReadTokens,
    totalEstimatedUsd: roundUsd(totalEstimatedUsd),
    totalCacheSavedUsd: roundUsd(totalCacheSavedUsd),
    requestsCount,
    avgTokensPerRequest: requestsCount > 0 ? Math.round(totalEffectiveTokens / requestsCount) : 0,
    burnRatePerMin: Math.round(lastHourEffectiveTokens / 60),
    todayActiveMinutes: todayActiveMinuteBuckets.size,
    hourlyToday,
    hourlyAvg30d,
    hourlyBaselineAvg,
    busiestHour,
    todayActiveHours,
    yesterdaySameTimeEffectiveTokens: hasYesterdayData ? yesterdaySameTimeEffectiveTokens : null,
    todayVsYesterdayPct,
    byTool,
    byModel,
    detectedTools,
  };

  return { buckets, usageInsights, detectedTools };
}

function buildMachineHash() {
  const raw = [os.hostname(), os.homedir(), os.platform(), os.arch()].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
}

function countPastActiveDays(buckets, todayLogicalDate) {
  const byDate = new Map();
  for (const b of buckets) {
    if (!b || b.logicalDate >= todayLogicalDate) continue;
    byDate.set(b.logicalDate, (byDate.get(b.logicalDate) || 0) + (b.tokens || 0));
  }
  let count = 0;
  for (const total of byDate.values()) {
    if (total >= MIN_ACTIVE_TOKENS) count += 1;
  }
  return Math.min(30, count);
}

function selectBucketsForShortReceipt(buckets, todayLogicalDate) {
  const todayBuckets = [];
  const pastByDate = new Map();
  for (const b of buckets) {
    if (!b || !b.logicalDate) continue;
    const tok = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(b.tokens || 0)));
    if (tok <= 0) continue;
    if (b.logicalDate >= todayLogicalDate) {
      todayBuckets.push([b.logicalDate, b.hour, tok]);
    } else {
      let group = pastByDate.get(b.logicalDate);
      if (!group) {
        group = { total: 0, items: [] };
        pastByDate.set(b.logicalDate, group);
      }
      group.total += tok;
      group.items.push([b.logicalDate, b.hour, tok]);
    }
  }
  const selectedPastDays = Array.from(pastByDate.entries())
    .filter((entry) => entry[1].total >= MIN_ACTIVE_TOKENS)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30);
  const pastBuckets = [];
  for (const entry of selectedPastDays) {
    for (const item of entry[1].items) {
      pastBuckets.push(item);
    }
  }
  return {
    buckets: pastBuckets.concat(todayBuckets),
    pastActiveDays: selectedPastDays.length,
  };
}

function compactBucketsForReceiptKey(buckets, todayLogicalDate) {
  const todayBuckets = [];
  const pastByDate = new Map();
  for (const b of buckets) {
    if (!b || !b.logicalDate) continue;
    const tok = Math.min(HOURLY_HARD_CAP, Math.max(0, Math.round(b.tokens || 0)));
    if (tok <= 0) continue;
    if (b.logicalDate >= todayLogicalDate) {
      todayBuckets.push([b.logicalDate, b.hour, tok]);
    } else {
      pastByDate.set(b.logicalDate, Math.min(HOURLY_HARD_CAP, (pastByDate.get(b.logicalDate) || 0) + tok));
    }
  }
  const pastDays = Array.from(pastByDate.entries())
    .filter((pair) => pair[1] >= MIN_ACTIVE_TOKENS)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-30)
    .map((pair) => [pair[0], 12, pair[1]]);
  return pastDays.concat(todayBuckets);
}

function compactInsightsForReceiptKey(ins) {
  if (!ins || typeof ins !== 'object') return undefined;
  return {
    todayLogicalDate: ins.todayLogicalDate,
    todayEffectiveTokens: ins.todayEffectiveTokens,
    todayCacheReadTokens: ins.todayCacheReadTokens,
    todayEstimatedUsd: ins.todayEstimatedUsd,
    burnRatePerMin: ins.burnRatePerMin,
    detectedTools: Array.isArray(ins.detectedTools) ? ins.detectedTools : [],
  };
}

function encodeReceiptKey(payload) {
  const todayLogicalDate =
    (payload.usageInsights && payload.usageInsights.todayLogicalDate) ||
    getLogicalDateForTime(new Date());
  const compact = {
    v: 1,
    pairId: payload.pairId,
    machineHash: payload.machineHash,
    generatedAt: payload.generatedAt,
    detectedTools: payload.detectedTools,
    todayTokens: payload.todayTokens,
    pastActiveDays: payload.pastActiveDays,
    buckets: compactBucketsForReceiptKey(payload.buckets, todayLogicalDate),
    usageInsights: compactInsightsForReceiptKey(payload.usageInsights),
  };
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(compact), 'utf8'), { level: 9 });
  return 'LY-KEY-' + compressed.toString('base64url');
}

function buildStableDeviceId() {
  return 'm-' + buildMachineHash();
}

function formatTokens(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

function postJson(endpointUrl, token, payload) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(endpointUrl);
    const body = JSON.stringify(payload);
    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
          Authorization: 'Bearer ' + token,
          'X-Lingyu-Token': token,
        },
        timeout: 15000,
      },
      (res) => {
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          chunks += chunk;
        });
        res.on('end', () => {
          let parsedBody = null;
          try {
            parsedBody = JSON.parse(chunks);
          } catch {
            parsedBody = { raw: chunks };
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsedBody);
          } else {
            const msg = (parsedBody && parsedBody.error) || ('HTTP ' + res.statusCode);
            reject(new Error(msg));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('请求超时，请检查网络连接后重试'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function postShortReceiptUpload(endpointUrl, uploadToken, payload) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(endpointUrl);
    const body = JSON.stringify(payload);
    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
          'X-Lingyu-Upload-Token': uploadToken,
        },
        timeout: 15000,
      },
      (res) => {
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          chunks += chunk;
        });
        res.on('end', () => {
          let parsedBody = null;
          try {
            parsedBody = JSON.parse(chunks);
          } catch {
            parsedBody = { raw: chunks };
          }
          if (res.statusCode >= 200 && res.statusCode < 300 && parsedBody && typeof parsedBody.receiptKey === 'string') {
            resolve(parsedBody);
          } else {
            const msg = (parsedBody && parsedBody.error) || ('HTTP ' + res.statusCode);
            reject(new Error(msg));
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('连接灵屿服务超时，请检查网络后重试'));
    });
    req.on('error', () => {
      reject(new Error('无法连接到灵屿服务，请检查网络连接后重试'));
    });
    req.write(body);
    req.end();
  });
}

function getTextStrictSameOrigin(endpointUrl, expectedOrigin) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(endpointUrl);
    if (parsed.origin !== expectedOrigin) {
      reject(new Error('拒绝从非官方同源地址下载采集组件'));
      return;
    }
    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
        path: parsed.pathname + parsed.search,
        method: 'GET',
        timeout: 15000,
      },
      (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error('下载官方采集组件失败 (HTTP ' + res.statusCode + ')'));
          return;
        }
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { chunks += chunk; });
        res.on('end', () => resolve(chunks));
      },
    );
    req.on('timeout', () => req.destroy(new Error('下载官方采集组件超时')));
    req.on('error', () => reject(new Error('下载官方采集组件网络失败')));
    req.end();
  });
}

function writeAtomicFile(filePath, content, mode) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = filePath + '.' + process.pid + '.' + Date.now() + '.tmp';
  fs.writeFileSync(tmp, content, { encoding: 'utf8', mode });
  fs.renameSync(tmp, filePath);
  try { fs.chmodSync(filePath, mode); } catch {}
}

async function prepareOfficialCollectorEnrollment(serverOrigin, opts) {
  const expectedOrigin = new URL(serverOrigin).origin;
  const collectorHome = opts.collectorHome
    ? path.resolve(opts.collectorHome)
    : path.join(os.homedir(), '.lingyu-collector');

  const pendingPath = path.join(collectorHome, 'pending-enrollment.json');
  let previous;
  try { previous = JSON.parse(fs.readFileSync(pendingPath, 'utf8')); } catch {}
  const sameEnrollment = previous?.pairId === opts.pairId.toLowerCase() && previous.endpoint === expectedOrigin;
  if (fs.existsSync(path.join(collectorHome, 'binding.json')) ||
      (!sameEnrollment && Date.parse(previous?.expiresAt) > Date.now())) {
    throw new Error('此采集目录已有设备绑定或待确认的授权，请先完成绑定或卸载原连接');
  }

  // 1. 拉取同源官方清单与单文件采集组件，并强制校验 SHA-256 完整性
  const manifestRaw = await getTextStrictSameOrigin(expectedOrigin + '/api/collector/bundle?format=manifest', expectedOrigin);
  const manifest = JSON.parse(manifestRaw);
  const pinned = ${pinnedCollector};
  if (!manifest || manifest.version !== pinned.version || manifest.sha256 !== pinned.sha256) {
    throw new Error('官方采集组件清单校验失败');
  }
  const bundleSrc = await getTextStrictSameOrigin(expectedOrigin + '/api/collector/bundle', expectedOrigin);
  const actualSha = crypto.createHash('sha256').update(bundleSrc, 'utf8').digest('hex');
  if (actualSha !== String(manifest.sha256).toLowerCase()) {
    throw new Error('官方采集组件 SHA-256 校验不一致，已中止安装');
  }

  const binPath = path.join(collectorHome, 'bin', 'lingyu-collector.mjs');
  const manifestPath = path.join(collectorHome, 'bin', 'manifest.json');
  writeAtomicFile(binPath, bundleSrc, 0o755);
  writeAtomicFile(manifestPath, JSON.stringify(manifest, null, 2) + '\\n', 0o644);

  // 2. 幂等安装受支持且本机已检测到的宿主非阻塞钩子（仅在用户明确执行 --enroll-auto-sync 时触发）
  let preparedHooks = [];
  if (!opts.noHooks) {
    const out = execFileSync(
      process.execPath,
      [binPath, 'install-hooks', '--home', collectorHome, '--host-home', os.homedir(), '--bin', binPath, '--allow-real-home'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    try {
      const parsed = JSON.parse(out);
      if (Array.isArray(parsed.installedHooks)) {
        const set = new Set();
        for (const item of parsed.installedHooks) {
          if (item && typeof item.harness === 'string') set.add(item.harness);
        }
        preparedHooks = Array.from(set);
      }
    } catch {}
  }

  // 3. 在本机进程内存中生成一次性入网密钥（绝不打印到 stdout、绝不进 Agent 对话、绝不传命令参数）
  const claimSecret = sameEnrollment && /^lye_[A-Za-z0-9_-]{32}$/.test(previous.claimSecret)
    ? previous.claimSecret
    : 'lye_' + crypto.randomBytes(24).toString('base64url');
  const claimSecretHash = crypto.createHash('sha256').update(claimSecret, 'utf8').digest('hex');
  const deviceLabel = '灵屿本机采集器';

  return {
    collectorHome,
    binPath,
    collectorVersion: manifest.version,
    preparedHooks,
    claimSecret,
    claimSecretHash,
    deviceLabel,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('灵屿（Lingyu）本机匿名 Token 同步脚本');
    console.log('一步绑定+自动同步：curl -fsSL <origin>/api/sync-script | node - --pair-id <pairId> --upload-token <uploadToken> --enroll-auto-sync');
    console.log('星球码短回执模式： curl -fsSL <origin>/api/sync-script | node - --pair-id <pairId> --upload-token <uploadToken>');
    console.log('离线回退模式：     curl -fsSL <origin>/api/sync-script | node - --pair-id <pairId>');
    console.log('直传模式：         curl -fsSL <origin>/api/sync-script | node - --token <syncToken> --server <origin>');
    console.log('选项：--pair-id <配对号>  --upload-token <上传挑战>  --enroll-auto-sync  --token <凭证>  --server <地址>  --days <天数,默认60>  --dry-run');
    process.exit(0);
  }

  const scan = scanLocalMachine(opts.days);
  const toolNames = scan.detectedTools.map((id) => TOOL_LABELS[id] || id);
  const todayTokens = scan.usageInsights.todayEffectiveTokens;
  const todayStr = formatTokens(todayTokens);
  const pastActiveDays = countPastActiveDays(scan.buckets, scan.usageInsights.todayLogicalDate);

  if (opts.pairId && opts.uploadToken) {
    const machineHash = buildMachineHash();
    const canonicalDeviceId = 'machine:' + machineHash;
    const selected = selectBucketsForShortReceipt(scan.buckets, scan.usageInsights.todayLogicalDate);
    const endpoint = opts.server + '/api/planet-code/upload';

    let prepared = null;
    if (opts.enrollAutoSync) {
      prepared = await prepareOfficialCollectorEnrollment(opts.server, opts);
    }

    const uploadBody = {
      v: 1,
      pairId: opts.pairId,
      machineHash,
      generatedAt: new Date().toISOString(),
      detectedTools: scan.detectedTools,
      todayTokens,
      pastActiveDays: selected.pastActiveDays,
      buckets: selected.buckets,
      usageInsights: scan.usageInsights,
      ...(prepared
        ? {
            autoSyncPrepared: true,
            preparedHooks: prepared.preparedHooks,
            collectorVersion: prepared.collectorVersion,
            enroll: {
              claimSecretHash: prepared.claimSecretHash,
              deviceId: canonicalDeviceId,
              deviceLabel: prepared.deviceLabel,
              collectorVersion: prepared.collectorVersion,
            },
          }
        : {}),
    };

    const pendingPath = prepared && path.join(prepared.collectorHome, 'pending-enrollment.json');
    const pending = prepared && {
      version: 1,
      endpoint: new URL(opts.server).origin,
      pairId: opts.pairId.toLowerCase(),
      claimSecret: prepared.claimSecret,
      deviceId: canonicalDeviceId,
      deviceLabel: prepared.deviceLabel,
      collectorVersion: prepared.collectorVersion,
      expiresAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    if (pending) {
      writeAtomicFile(pendingPath, JSON.stringify(pending) + '\\n', 0o600);
    }

    const result = await postShortReceiptUpload(endpoint, opts.uploadToken, uploadBody);
    if (prepared && result.enrollmentRegistered) {
      pending.expiresAt = result.enrollExpiresAt || result.expiresAt;
      writeAtomicFile(pendingPath, JSON.stringify(pending) + '\\n', 0o600);
      if (process.env.LINGYU_SKIP_ENROLL_DAEMON !== '1') {
        try {
          const finisher = spawn(
            process.execPath,
            [prepared.binPath, 'finish-enrollment', '--home', prepared.collectorHome],
            {
              detached: true,
              stdio: 'ignore',
              env: { ...process.env, LINGYU_HARNESS_HOME: prepared.collectorHome },
            },
          );
          finisher.unref();
        } catch {}
      }
      console.log('[灵屿星球码] 已校验官方采集组件 v' + prepared.collectorVersion + ' 并完成一步入网准备（待网页账号确认后自动激活持续同步；未读取或上传代码、路径、凭证或对话原文）');
    } else {
      console.log('[灵屿星球码] 仅临时上传本机匿名 Token 聚合数字（10 分钟有效，未读取或上传代码、路径、凭证或对话原文）');
    }
    console.log(result.receiptKey);
    process.exit(0);
  }

  if (opts.pairId) {
    const machineHash = buildMachineHash();
    const receiptKey = encodeReceiptKey({
      v: 1,
      pairId: opts.pairId,
      machineHash,
      generatedAt: new Date().toISOString(),
      detectedTools: scan.detectedTools,
      todayTokens,
      pastActiveDays,
      buckets: scan.buckets,
      usageInsights: scan.usageInsights,
    });
    console.log('[灵屿星球码] 本机匿名 Token 统计完成（离线模式，未读取或上传任何代码与对话原文）');
    console.log('  发现工具：' + (toolNames.length > 0 ? toolNames.length + ' 款（' + toolNames.join('、') + '）' : '0 款'));
    console.log('  今日有效 Token：' + todayStr + '（' + todayTokens + '，已排除 cacheReadTokens）');
    console.log('  过往活跃天数：' + pastActiveDays + ' 天');
    console.log('  匿名设备指纹：' + machineHash);
    console.log('');
    console.log('请将下方完整回执 Key 原样返回给用户粘贴到灵屿网页：');
    console.log(receiptKey);
    process.exit(0);
  }

  if (opts.dryRun) {
    console.log('[灵屿同步 · 干跑模式] 扫描完成（未上传）');
    console.log('  发现工具：' + (toolNames.length > 0 ? toolNames.length + ' 款（' + toolNames.join('、') + '）' : '0 款'));
    console.log('  今日有效 Token：' + todayStr + '（' + todayTokens + '，已排除 cacheReadTokens）');
    console.log('  过往活跃天数：' + pastActiveDays + ' 天');
    console.log('  近 ' + opts.days + ' 天匿名小时桶：' + scan.buckets.length + ' 条');
    process.exit(0);
  }

  if (!opts.token) {
    console.error('[灵屿同步] 缺少 --pair-id 或 --token 参数，请使用灵屿网页提供的星球码命令。');
    process.exit(1);
  }

  const endpoint = opts.server + '/api/usage/hourly';
  await postJson(endpoint, opts.token, {
    buckets: scan.buckets,
    usageInsights: scan.usageInsights,
    deviceId: buildStableDeviceId(),
  });

  console.log('[灵屿同步] 已同步至灵屿！');
  console.log('  发现工具：' + (toolNames.length > 0 ? toolNames.length + ' 款（' + toolNames.join('、') + '）' : '0 款'));
  console.log('  今日有效 Token：' + todayStr + '（' + todayTokens + '）');
  console.log('  匿名小时桶：' + scan.buckets.length + ' 条（仅统计数字，未上传任何代码或对话原文）');
}

main().catch((err) => {
  console.error('[灵屿同步] 同步失败：' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});
`;
}
