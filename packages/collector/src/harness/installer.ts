import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CollectorToolId } from '../parser.ts';
import {
  bindHarnessCollector,
  inspectRuntimeLock,
  loadBindingConfig,
  resolveHarnessHomeDir,
} from './runtime.ts';
import { computeStableMachineDeviceId } from '../scanner.ts';

export const COLLECTOR_BUNDLE_VERSION = '0.2.1';
export const LINGYU_HOOK_MARKER = 'lingyu-collector';
const TOML_BLOCK_START = '# >>> lingyu-collector-hook >>>';
const TOML_BLOCK_END = '# <<< lingyu-collector-hook <<<';
const PENDING_ENROLLMENT_FILE = 'pending-enrollment.json';
const INSTALL_MANIFEST_FILE = 'install-manifest.json';

export interface PendingEnrollmentRecord {
  version: 1;
  endpoint: string;
  pairId: string;
  claimSecret: string;
  deviceId: string;
  deviceLabel: string;
  collectorVersion: string;
  expiresAt: string;
  createdAt: string;
}

export interface InstalledHostHookRecord {
  harness: CollectorToolId;
  subMode: string;
  configPath: string;
  triggerEvent: string;
  format: 'json_claude_hooks' | 'toml_codex_hooks' | 'json_antigravity_hooks' | 'json_gemini_hooks' | 'opencode_plugin' | 'cline_hook_script';
  installedAt: string;
}

export interface CollectorInstallManifest {
  version: string;
  collectorBinPath: string;
  collectorHomeDir: string;
  hostHomeDir: string;
  installedAt: string;
  installedHooks: InstalledHostHookRecord[];
  skippedHosts: Array<{ harness: CollectorToolId; reason: string }>;
}

function writeAtomicPrivateJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, filePath);
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
}

function writeAtomicText(filePath: string, content: string, mode = 0o644): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, { encoding: 'utf8', mode });
  fs.renameSync(tmp, filePath);
  try {
    fs.chmodSync(filePath, mode);
  } catch {
    // ignore
  }
}

function getPendingEnrollmentPath(harnessHome?: string): string {
  return path.join(resolveHarnessHomeDir(harnessHome), PENDING_ENROLLMENT_FILE);
}

function getInstallManifestPath(harnessHome?: string): string {
  return path.join(resolveHarnessHomeDir(harnessHome), INSTALL_MANIFEST_FILE);
}

function normalizeEndpoint(raw: string): string {
  const parsed = new URL(raw.trim());
  const isLoopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    throw new Error('仅允许 HTTPS 云端地址或本机回环地址');
  }
  return parsed.origin;
}

function normalizeDeviceId(raw?: string): string {
  const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9._:-]/g, '');
  if (cleaned.length >= 4 && cleaned.length <= 64) return cleaned;
  return computeStableMachineDeviceId();
}

export function savePendingEnrollment(
  record: PendingEnrollmentRecord,
  harnessHome?: string,
): void {
  const endpoint = normalizeEndpoint(record.endpoint);
  if (!/^lyp_[0-9a-f]{16}$/i.test(record.pairId)) {
    throw new Error('无效的配对号');
  }
  if (!record.claimSecret || record.claimSecret.length < 20 || /\s/.test(record.claimSecret)) {
    throw new Error('无效的本地入网凭证');
  }
  writeAtomicPrivateJson(getPendingEnrollmentPath(harnessHome), {
    ...record,
    endpoint,
    pairId: record.pairId.toLowerCase(),
    deviceId: normalizeDeviceId(record.deviceId),
  });
}

export function loadPendingEnrollment(harnessHome?: string): PendingEnrollmentRecord | null {
  const filePath = getPendingEnrollmentPath(harnessHome);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PendingEnrollmentRecord>;
    if (
      raw?.version !== 1 ||
      typeof raw.endpoint !== 'string' ||
      typeof raw.pairId !== 'string' ||
      typeof raw.claimSecret !== 'string' ||
      typeof raw.deviceId !== 'string' ||
      typeof raw.expiresAt !== 'string'
    ) {
      return null;
    }
    return {
      version: 1,
      endpoint: raw.endpoint,
      pairId: raw.pairId,
      claimSecret: raw.claimSecret,
      deviceId: raw.deviceId,
      deviceLabel: typeof raw.deviceLabel === 'string' && raw.deviceLabel ? raw.deviceLabel : os.hostname() || 'Local Device',
      collectorVersion: typeof raw.collectorVersion === 'string' ? raw.collectorVersion : COLLECTOR_BUNDLE_VERSION,
      expiresAt: raw.expiresAt,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearPendingEnrollment(harnessHome?: string): void {
  const filePath = getPendingEnrollmentPath(harnessHome);
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore
  }
}

export function loadInstallManifest(harnessHome?: string): CollectorInstallManifest | null {
  const filePath = getInstallManifestPath(harnessHome);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as CollectorInstallManifest;
  } catch {
    return null;
  }
}

export type CompleteEnrollmentResult =
  | { status: 'none' }
  | { status: 'already_bound'; deviceId: string }
  | { status: 'pending'; retryAfterMs: number }
  | { status: 'bound'; deviceId: string; bindingLogicalDate: string; accountZone: string }
  | { status: 'expired'; error: string }
  | { status: 'network_error'; error: string };

/**
 * 尝试把本机 0600 落盘的 pending-enrollment 兑换为正式受限设备凭证（usage:write）。
 * 凭证全程仅走 HTTPS 请求体与本地 0600 落盘，绝不出现在 stdout、Agent 对话或命令参数中。
 */
export async function tryCompletePendingEnrollment(options: {
  harnessHome?: string;
  fetchImpl?: typeof fetch;
  now?: Date;
} = {}): Promise<CompleteEnrollmentResult> {
  const harnessHome = resolveHarnessHomeDir(options.harnessHome);
  const existing = loadBindingConfig(harnessHome);
  const pending = loadPendingEnrollment(harnessHome);
  if (!pending) {
    if (existing) return { status: 'already_bound', deviceId: existing.deviceId };
    return { status: 'none' };
  }

  const now = options.now ?? new Date();
  const expMs = Date.parse(pending.expiresAt);
  if (Number.isFinite(expMs) && expMs <= now.getTime()) {
    clearPendingEnrollment(harnessHome);
    return { status: 'expired', error: '本地入网授权已过期，请在灵屿网页重新发起绑定' };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  let res: Response;
  try {
    res = await fetchFn(`${pending.endpoint}/api/planet-code/enroll-exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pairId: pending.pairId,
        claimSecret: pending.claimSecret,
        deviceId: pending.deviceId,
        deviceLabel: pending.deviceLabel,
      }),
      signal: AbortSignal.timeout(12_000),
      redirect: 'error',
    });
  } catch (err) {
    return {
      status: 'network_error',
      error: err instanceof Error ? err.message : '网络连接失败',
    };
  }

  const body = (await res.json().catch(() => null)) as {
    ok?: boolean;
    status?: string;
    code?: string;
    error?: string;
    deviceId?: string;
    accessToken?: string;
    accessExpiresAt?: string;
    refreshToken?: string;
    refreshExpiresAt?: string;
    bindingLogicalDate?: string;
    accountZone?: string;
  } | null;

  if (res.status === 202 || body?.status === 'pending_approval' || body?.code === 'ENROLL_PENDING_APPROVAL') {
    return { status: 'pending', retryAfterMs: 1800 };
  }

  if (res.ok && body?.ok && body.accessToken && body.refreshToken) {
    const saved = bindHarnessCollector({
      endpoint: pending.endpoint,
      syncToken: body.accessToken,
      accessToken: body.accessToken,
      accessExpiresAt: body.accessExpiresAt,
      refreshToken: body.refreshToken,
      refreshExpiresAt: body.refreshExpiresAt,
      bindingLogicalDate: body.bindingLogicalDate,
      accountZone: body.accountZone,
      deviceId: body.deviceId || pending.deviceId,
      deviceLabel: pending.deviceLabel,
      harnessHome,
      now,
    });
    clearPendingEnrollment(harnessHome);
    return {
      status: 'bound',
      deviceId: saved.deviceId,
      bindingLogicalDate: saved.bindingLogicalDate,
      accountZone: saved.accountZone,
    };
  }

  if (
    res.status === 410 ||
    res.status === 404 ||
    res.status === 403 ||
    body?.code === 'CODE_EXPIRED' ||
    body?.code === 'ENROLL_ALREADY_EXCHANGED' ||
    body?.code === 'ENROLL_SECRET_INVALID'
  ) {
    clearPendingEnrollment(harnessHome);
    return {
      status: 'expired',
      error: body?.error || '入网会话已失效或已被消费',
    };
  }

  return {
    status: 'network_error',
    error: body?.error || `HTTP ${res.status}`,
  };
}

function buildSignalCommand(
  collectorBinPath: string,
  collectorHomeDir: string,
  harness: CollectorToolId,
  event: string,
): string {
  const nodeBin = process.execPath || 'node';
  return `${JSON.stringify(nodeBin)} ${JSON.stringify(path.resolve(collectorBinPath))} signal --harness ${harness} --event ${event} --home ${JSON.stringify(path.resolve(collectorHomeDir))}`;
}

function isLingyuCommandString(cmd: unknown): boolean {
  return typeof cmd === 'string' && (cmd.includes(LINGYU_HOOK_MARKER) || cmd.includes('lingyu-collector.mjs'));
}

function readJsonObjectSafe(filePath: string): Record<string, unknown> {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`配置文件不是合法 JSON 对象: ${path.basename(filePath)}`);
  }
  return parsed as Record<string, unknown>;
}

/** 幂等写入 Claude Code / CodeBuddy 样式 hooks.<Event>（保留用户原有所有配置与钩子） */
function upsertClaudeStyleStopHook(
  settingsPath: string,
  command: string,
  eventName: 'Stop' = 'Stop',
): void {
  const root = readJsonObjectSafe(settingsPath);
  const hooksObj =
    root.hooks && typeof root.hooks === 'object' && !Array.isArray(root.hooks)
      ? ({ ...(root.hooks as Record<string, unknown>) })
      : {};
  const prevList = Array.isArray(hooksObj[eventName]) ? ([...(hooksObj[eventName] as unknown[])]) : [];

  // 先移除旧版 Lingyu 钩子项（保证完全幂等，不重复追加）
  const filtered = prevList.filter((item) => {
    if (!item || typeof item !== 'object') return true;
    const rec = item as { hooks?: unknown };
    if (!Array.isArray(rec.hooks)) return true;
    const onlyLingyu = rec.hooks.every(
      (h) => h && typeof h === 'object' && isLingyuCommandString((h as { command?: unknown }).command),
    );
    return !onlyLingyu;
  });

  filtered.push({
    matcher: '',
    hooks: [
      {
        type: 'command',
        command,
        timeout: 5,
      },
    ],
  });

  hooksObj[eventName] = filtered;
  root.hooks = hooksObj;
  writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}

function removeClaudeStyleStopHook(settingsPath: string, eventName: 'Stop' = 'Stop'): boolean {
  if (!fs.existsSync(settingsPath)) return false;
  const root = readJsonObjectSafe(settingsPath);
  if (!root.hooks || typeof root.hooks !== 'object' || Array.isArray(root.hooks)) return false;
  const hooksObj = { ...(root.hooks as Record<string, unknown>) };
  const prevList = Array.isArray(hooksObj[eventName]) ? (hooksObj[eventName] as unknown[]) : null;
  if (!prevList) return false;

  const filtered = prevList.filter((item) => {
    if (!item || typeof item !== 'object') return true;
    const rec = item as { hooks?: unknown };
    if (!Array.isArray(rec.hooks)) return true;
    return !rec.hooks.every(
      (h) => h && typeof h === 'object' && isLingyuCommandString((h as { command?: unknown }).command),
    );
  });

  if (filtered.length === prevList.length) return false;
  if (filtered.length === 0) delete hooksObj[eventName];
  else hooksObj[eventName] = filtered;
  if (Object.keys(hooksObj).length === 0) delete root.hooks;
  else root.hooks = hooksObj;
  writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
  return true;
}

/** 幂等写入 Gemini CLI AfterAgent 钩子 */
function upsertGeminiAfterAgentHook(settingsPath: string, command: string): void {
  const root = readJsonObjectSafe(settingsPath);
  const hooksObj =
    root.hooks && typeof root.hooks === 'object' && !Array.isArray(root.hooks)
      ? ({ ...(root.hooks as Record<string, unknown>) })
      : {};
  const prevList = Array.isArray(hooksObj.AfterAgent) ? ([...(hooksObj.AfterAgent as unknown[])]) : [];

  const filtered = prevList.filter((item) => {
    if (!item || typeof item !== 'object') return true;
    const rec = item as { hooks?: unknown };
    if (!Array.isArray(rec.hooks)) return true;
    return !rec.hooks.every(
      (h) =>
        h &&
        typeof h === 'object' &&
        ((h as { name?: unknown }).name === 'lingyu-usage-signal' ||
          isLingyuCommandString((h as { command?: unknown }).command)),
    );
  });

  filtered.push({
    matcher: '*',
    sequential: false,
    hooks: [
      {
        name: 'lingyu-usage-signal',
        type: 'command',
        command,
        timeout: 5000,
        description: 'Signal local Lingyu collector after turn completion (non-blocking, zero model call).',
      },
    ],
  });

  hooksObj.AfterAgent = filtered;
  root.hooks = hooksObj;
  writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}

function removeGeminiAfterAgentHook(settingsPath: string): boolean {
  if (!fs.existsSync(settingsPath)) return false;
  const root = readJsonObjectSafe(settingsPath);
  if (!root.hooks || typeof root.hooks !== 'object' || Array.isArray(root.hooks)) return false;
  const hooksObj = { ...(root.hooks as Record<string, unknown>) };
  const prevList = Array.isArray(hooksObj.AfterAgent) ? (hooksObj.AfterAgent as unknown[]) : null;
  if (!prevList) return false;

  const filtered = prevList.filter((item) => {
    if (!item || typeof item !== 'object') return true;
    const rec = item as { hooks?: unknown };
    if (!Array.isArray(rec.hooks)) return true;
    return !rec.hooks.every(
      (h) =>
        h &&
        typeof h === 'object' &&
        ((h as { name?: unknown }).name === 'lingyu-usage-signal' ||
          isLingyuCommandString((h as { command?: unknown }).command)),
    );
  });
  if (filtered.length === prevList.length) return false;
  if (filtered.length === 0) delete hooksObj.AfterAgent;
  else hooksObj.AfterAgent = filtered;
  if (Object.keys(hooksObj).length === 0) delete root.hooks;
  else root.hooks = hooksObj;
  writeAtomicText(settingsPath, JSON.stringify(root, null, 2) + '\n', 0o600);
  return true;
}

/** 幂等写入 Antigravity / Kettu hooks.json（仅操作 lingyu-usage-signal 键） */
function upsertAntigravityHook(hooksJsonPath: string, stopCmd: string, postCmd: string): void {
  const root = readJsonObjectSafe(hooksJsonPath);
  root['lingyu-usage-signal'] = {
    enabled: true,
    PostInvocation: [{ type: 'command', command: postCmd, timeout: 5 }],
    Stop: [{ type: 'command', command: stopCmd, timeout: 5 }],
  };
  writeAtomicText(hooksJsonPath, JSON.stringify(root, null, 2) + '\n', 0o600);
}

function removeAntigravityHook(hooksJsonPath: string): boolean {
  if (!fs.existsSync(hooksJsonPath)) return false;
  const root = readJsonObjectSafe(hooksJsonPath);
  if (!('lingyu-usage-signal' in root)) return false;
  delete root['lingyu-usage-signal'];
  writeAtomicText(hooksJsonPath, JSON.stringify(root, null, 2) + '\n', 0o600);
  return true;
}

/** 幂等写入 Codex CLI config.toml（使用显式起止标记块，绝不破坏用户原有 TOML 配置） */
function upsertCodexStopHook(configTomlPath: string, command: string): void {
  let content = fs.existsSync(configTomlPath) ? fs.readFileSync(configTomlPath, 'utf8') : '';
  const blockRe = new RegExp(`\\n?${TOML_BLOCK_START}[\\s\\S]*?${TOML_BLOCK_END}\\n?`, 'g');
  content = content.replace(blockRe, '\n').trimEnd();

  const blockLines = [
    TOML_BLOCK_START,
    '[[hooks.Stop]]',
    '[[hooks.Stop.hooks]]',
    'type = "command"',
    `command = ${JSON.stringify(command)}`,
    'timeout = 5',
    TOML_BLOCK_END,
  ];

  const next = (content ? `${content}\n\n` : '') + blockLines.join('\n') + '\n';
  writeAtomicText(configTomlPath, next, 0o600);
}

function removeCodexStopHook(configTomlPath: string): boolean {
  if (!fs.existsSync(configTomlPath)) return false;
  const prev = fs.readFileSync(configTomlPath, 'utf8');
  const blockRe = new RegExp(`\\n?${TOML_BLOCK_START}[\\s\\S]*?${TOML_BLOCK_END}\\n?`, 'g');
  let next = prev.replace(blockRe, '\n');
  next = next.replace(/^\s*hooks\s*=\s*true\s*#\s*lingyu-collector-hook\s*\n?/gm, '');
  next = next.replace(/\n{3,}/g, '\n\n').trimEnd();
  if (next === prev.trimEnd()) return false;
  writeAtomicText(configTomlPath, next ? `${next}\n` : '', 0o600);
  return true;
}

/**
 * 幂等安装受支持且本机已检测到的宿主信号钩子：
 * - 绝不静默向真实用户全局目录写入（测试必须传隔离 hostHomeDir，真实运行需显式 allowRealUserHome=true）；
 * - 仅写入用户已安装/存在目录的宿主，不强行创建无关目录；
 * - 完整记录 install-manifest.json 供 uninstall 一键可逆卸载。
 */
export function installHostHooks(options: {
  hostHomeDir: string;
  collectorHomeDir: string;
  collectorBinPath: string;
  allowRealUserHome?: boolean;
}): CollectorInstallManifest {
  const hostHome = path.resolve(options.hostHomeDir);
  const realHome = path.resolve(os.homedir());
  if (!options.allowRealUserHome && hostHome === realHome && process.env.LINGYU_ALLOW_HOST_HOOK_INSTALL !== '1') {
    throw new Error('安全拦截：默认禁止在未显式授权时修改真实用户主目录宿主配置，请传入隔离 hostHomeDir 或显式授权');
  }

  const collectorHome = path.resolve(options.collectorHomeDir);
  const binPath = path.resolve(options.collectorBinPath);
  const nowIso = new Date().toISOString();
  const installedHooks: InstalledHostHookRecord[] = [];
  const skippedHosts: Array<{ harness: CollectorToolId; reason: string }> = [];

  // 1. Claude Code (~/.claude)
  const claudeDir = path.join(hostHome, '.claude');
  if (fs.existsSync(claudeDir)) {
    const cfg = path.join(claudeDir, 'settings.json');
    try {
      upsertClaudeStyleStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'claude-code', 'Stop'), 'Stop');
      installedHooks.push({
        harness: 'claude-code',
        subMode: 'claude-code-cli',
        configPath: cfg,
        triggerEvent: 'Stop',
        format: 'json_claude_hooks',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'claude-code', reason: err instanceof Error ? err.message : '写入失败' });
    }
  } else {
    skippedHosts.push({ harness: 'claude-code', reason: '未检测到 .claude 目录' });
  }

  // 2. Codex CLI (~/.codex)
  const codexDir = path.join(hostHome, '.codex');
  if (fs.existsSync(codexDir)) {
    const cfg = path.join(codexDir, 'config.toml');
    try {
      upsertCodexStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'codex', 'Stop'));
      installedHooks.push({
        harness: 'codex',
        subMode: 'codex-cli-logs',
        configPath: cfg,
        triggerEvent: 'Stop',
        format: 'toml_codex_hooks',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'codex', reason: err instanceof Error ? err.message : '写入失败' });
    }
  } else {
    skippedHosts.push({ harness: 'codex', reason: '未检测到 .codex 目录' });
  }

  // 3. Antigravity App & Antigravity CLI / Kettu
  const agyDirs: Array<{ subMode: string; dir: string }> = [
    { subMode: 'antigravity-app', dir: path.join(hostHome, '.gemini', 'antigravity') },
    { subMode: 'antigravity-kettu-cli', dir: path.join(hostHome, '.gemini', 'antigravity-cli') },
  ];
  let anyAgy = false;
  for (const target of agyDirs) {
    if (!fs.existsSync(target.dir)) continue;
    anyAgy = true;
    const cfg = path.join(target.dir, 'hooks.json');
    try {
      upsertAntigravityHook(
        cfg,
        buildSignalCommand(binPath, collectorHome, 'antigravity', 'Stop'),
        buildSignalCommand(binPath, collectorHome, 'antigravity', 'PostInvocation'),
      );
      installedHooks.push({
        harness: 'antigravity',
        subMode: target.subMode,
        configPath: cfg,
        triggerEvent: 'Stop / PostInvocation',
        format: 'json_antigravity_hooks',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'antigravity', reason: err instanceof Error ? err.message : '写入失败' });
    }
  }
  if (!anyAgy) {
    skippedHosts.push({ harness: 'antigravity', reason: '未检测到 Antigravity/Kettu 目录' });
  }

  // 4. Gemini CLI (~/.gemini/tmp 或 ~/.gemini/settings.json)
  const geminiSettings = path.join(hostHome, '.gemini', 'settings.json');
  const geminiTmp = path.join(hostHome, '.gemini', 'tmp');
  if (fs.existsSync(geminiTmp) || fs.existsSync(geminiSettings)) {
    try {
      upsertGeminiAfterAgentHook(geminiSettings, buildSignalCommand(binPath, collectorHome, 'gemini-cli', 'AfterAgent'));
      installedHooks.push({
        harness: 'gemini-cli',
        subMode: 'gemini-cli',
        configPath: geminiSettings,
        triggerEvent: 'AfterAgent',
        format: 'json_gemini_hooks',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'gemini-cli', reason: err instanceof Error ? err.message : '写入失败' });
    }
  } else {
    skippedHosts.push({ harness: 'gemini-cli', reason: '未检测到 Gemini CLI 目录' });
  }

  // 5. WorkBuddy / CodeBuddy Code CLI (~/.codebuddy；桌面版 WorkBuddy AI.app 明确标为无 CLI Stop 钩子)
  const codebuddyDir = path.join(hostHome, '.codebuddy');
  if (fs.existsSync(codebuddyDir)) {
    const cfg = path.join(codebuddyDir, 'settings.json');
    try {
      upsertClaudeStyleStopHook(cfg, buildSignalCommand(binPath, collectorHome, 'workbuddy', 'Stop'), 'Stop');
      installedHooks.push({
        harness: 'workbuddy',
        subMode: 'workbuddy-code-cli',
        configPath: cfg,
        triggerEvent: 'Stop',
        format: 'json_claude_hooks',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'workbuddy', reason: err instanceof Error ? err.message : '写入失败' });
    }
  } else {
    skippedHosts.push({
      harness: 'workbuddy',
      reason: 'WorkBuddy 个人桌面版无公开 CLI Stop 钩子（仅 CodeBuddy CLI 支持钩子，桌面版需灵屿桌面端或采集器扫描）',
    });
  }

  // 6. OpenCode (~/.opencode)
  const opencodeDir = path.join(hostHome, '.opencode');
  if (fs.existsSync(opencodeDir)) {
    const pluginPath = path.join(opencodeDir, 'plugins', 'lingyu-signal.js');
    try {
      const pluginSrc = [
        `// ${LINGYU_HOOK_MARKER} v${COLLECTOR_BUNDLE_VERSION} signal-only plugin`,
        "import fs from 'node:fs';",
        "import path from 'node:path';",
        `const HARNESS_HOME = ${JSON.stringify(collectorHome)};`,
        'export const LingyuSignalPlugin = async () => ({',
        '  event: async ({ event }) => {',
        "    if (!event || (event.type !== 'session.idle' && event.type !== 'message.updated')) return;",
        '    try {',
        '      fs.mkdirSync(HARNESS_HOME, { recursive: true, mode: 0o700 });',
        "      fs.appendFileSync(path.join(HARNESS_HOME, 'signals.ndjson'), JSON.stringify({ harness: 'opencode', event: event.type, receivedAt: new Date().toISOString() }) + '\\n', { encoding: 'utf8', mode: 0o600 });",
        '    } catch {}',
        '  },',
        '});',
        '',
      ].join('\n');
      writeAtomicText(pluginPath, pluginSrc, 0o600);
      installedHooks.push({
        harness: 'opencode',
        subMode: 'opencode-plugin',
        configPath: pluginPath,
        triggerEvent: 'session.idle',
        format: 'opencode_plugin',
        installedAt: nowIso,
      });
    } catch (err) {
      skippedHosts.push({ harness: 'opencode', reason: err instanceof Error ? err.message : '写入失败' });
    }
  } else {
    skippedHosts.push({ harness: 'opencode', reason: '未检测到 .opencode 目录' });
  }

  // 7. Cline (~/Documents/Cline)
  const clineDir = path.join(hostHome, 'Documents', 'Cline');
  if (fs.existsSync(clineDir)) {
    const hookScript = path.join(clineDir, 'Hooks', 'TaskComplete');
    const existingScript = fs.existsSync(hookScript) ? fs.readFileSync(hookScript, 'utf8') : null;
    if (existingScript === null || existingScript.includes(LINGYU_HOOK_MARKER)) {
      try {
        const script = [
          '#!/usr/bin/env sh',
          `# ${LINGYU_HOOK_MARKER} v${COLLECTOR_BUNDLE_VERSION} TaskComplete signal hook`,
          `${buildSignalCommand(binPath, collectorHome, 'cline', 'TaskComplete')} >/dev/null 2>&1 || true`,
          'printf "{}\\n"',
          'exit 0',
          '',
        ].join('\n');
        writeAtomicText(hookScript, script, 0o755);
        installedHooks.push({
          harness: 'cline',
          subMode: 'cline-extension',
          configPath: hookScript,
          triggerEvent: 'TaskComplete',
          format: 'cline_hook_script',
          installedAt: nowIso,
        });
      } catch (err) {
        skippedHosts.push({ harness: 'cline', reason: err instanceof Error ? err.message : '写入失败' });
      }
    } else {
      skippedHosts.push({ harness: 'cline', reason: '已存在用户自定义 TaskComplete 钩子，已跳过不覆盖' });
    }
  } else {
    skippedHosts.push({ harness: 'cline', reason: '未检测到 Cline Hooks 目录' });
  }

  const manifest: CollectorInstallManifest = {
    version: COLLECTOR_BUNDLE_VERSION,
    collectorBinPath: binPath,
    collectorHomeDir: collectorHome,
    hostHomeDir: hostHome,
    installedAt: nowIso,
    installedHooks,
    skippedHosts,
  };
  writeAtomicPrivateJson(getInstallManifestPath(collectorHome), manifest);
  return manifest;
}

/**
 * 可逆卸载：只清理 Lingyu 写入的钩子条目、本地入网凭证与组件本体，绝不损伤用户其他宿主配置。
 */
export function uninstallCollector(options: {
  collectorHomeDir?: string;
  hostHomeDir?: string;
  keepBin?: boolean;
} = {}): {
  removedHooks: string[];
  stoppedDaemonPid: number | null;
  removedFiles: string[];
} {
  const collectorHome = resolveHarnessHomeDir(options.collectorHomeDir);
  const manifest = loadInstallManifest(collectorHome);
  const removedHooks: string[] = [];
  const removedFiles: string[] = [];

  // 1. 停止当前归属本采集目录的守护进程（若存活）
  let stoppedDaemonPid: number | null = null;
  const lock = inspectRuntimeLock(collectorHome);
  if (lock.alive && lock.lock?.pid && lock.lock.pid !== process.pid) {
    try {
      process.kill(lock.lock.pid, 'SIGTERM');
      stoppedDaemonPid = lock.lock.pid;
    } catch {
      // ignore
    }
  }

  // 2. 按安装清单逐个清理 Lingyu 自身钩子条目
  for (const h of manifest?.installedHooks ?? []) {
    try {
      let removed = false;
      if (h.format === 'json_claude_hooks') removed = removeClaudeStyleStopHook(h.configPath, 'Stop');
      else if (h.format === 'toml_codex_hooks') removed = removeCodexStopHook(h.configPath);
      else if (h.format === 'json_antigravity_hooks') removed = removeAntigravityHook(h.configPath);
      else if (h.format === 'json_gemini_hooks') removed = removeGeminiAfterAgentHook(h.configPath);
      else if (h.format === 'opencode_plugin' || h.format === 'cline_hook_script') {
        if (fs.existsSync(h.configPath)) {
          const text = fs.readFileSync(h.configPath, 'utf8');
          if (text.includes(LINGYU_HOOK_MARKER)) {
            fs.unlinkSync(h.configPath);
            removed = true;
          }
        }
      }
      if (removed) removedHooks.push(`${h.harness}:${h.configPath}`);
    } catch {
      // best effort per host
    }
  }

  // 3. 清理本地凭证、暂存入网记录与安装清单
  const filesToDelete = [
    path.join(collectorHome, 'binding.json'),
    getPendingEnrollmentPath(collectorHome),
    getInstallManifestPath(collectorHome),
    path.join(collectorHome, 'signal-wake.ts'),
  ];
  if (!options.keepBin) {
    filesToDelete.push(path.join(collectorHome, 'bin', 'lingyu-collector.mjs'));
    filesToDelete.push(path.join(collectorHome, 'bin', 'manifest.json'));
  }
  for (const f of filesToDelete) {
    try {
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
        removedFiles.push(f);
      }
    } catch {
      // ignore
    }
  }

  return { removedHooks, stoppedDaemonPid, removedFiles };
}
