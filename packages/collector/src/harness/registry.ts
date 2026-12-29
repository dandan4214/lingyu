import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { CollectorToolId } from '../parser.ts';

export type HarnessTriggerMode =
  | 'hook-signal+local-collector'
  | 'log-watch+optional-hook-or-app-server'
  | 'plugin-signal+sqlite-readonly'
  | 'local-collector-scan+optional-hook';

export interface HarnessSubModeSpec {
  subId: string;
  label: string;
  hookEvent: string | null;
  hookConfigHint: string | null;
  storageFormat: string;
  storagePaths: string[];
  requiresLocalCollector: boolean;
  notes: string;
}

export interface HarnessAdapterSpec {
  id: CollectorToolId;
  displayName: string;
  triggerMode: HarnessTriggerMode;
  officialEvents: string[];
  primaryStorageFormat: string;
  requiresLocalCollector: boolean;
  nonBlockingContract: string;
  subModes: HarnessSubModeSpec[];
}

export interface HarnessLiveProbe {
  id: CollectorToolId;
  displayName: string;
  installed: boolean;
  detectedVersion: string | null;
  detectedStorage: boolean;
  subModesDetected: Record<string, boolean>;
  hookSupported: boolean;
  requiresLocalCollector: boolean;
  notes: string;
}

/**
 * 七类 Harness 统一适配矩阵（只读元信息，不含任何隐私路径内容）
 */
export const HARNESS_ADAPTER_SPECS: ReadonlyArray<HarnessAdapterSpec> = [
  {
    id: 'claude-code',
    displayName: 'Claude Code',
    triggerMode: 'hook-signal+local-collector',
    officialEvents: ['Stop'],
    primaryStorageFormat: 'JSONL (~/.claude/projects/**/*.jsonl)',
    requiresLocalCollector: true,
    nonBlockingContract: 'Stop hook 仅写本地轻量信号文件并立即返回 {} 退出 0，不在宿主关键路径做网络请求或注入提示词',
    subModes: [
      {
        subId: 'claude-code-cli',
        label: 'Claude Code CLI',
        hookEvent: 'Stop',
        hookConfigHint: 'settings.json -> hooks.Stop',
        storageFormat: 'JSONL (message.usage, 按 message.id 跨文件去重)',
        storagePaths: ['~/.claude/projects'],
        requiresLocalCollector: true,
        notes: '支持 Stop 钩子触发信号；若未安装钩子仍可由统一本地采集进程增量扫描。',
      },
    ],
  },
  {
    id: 'codex',
    displayName: 'Codex',
    triggerMode: 'log-watch+optional-hook-or-app-server',
    officialEvents: ['Stop (config.toml hooks)', 'app-server turn/completed & token_count'],
    primaryStorageFormat: 'JSONL (~/.codex/sessions/**/*.jsonl)',
    requiresLocalCollector: true,
    nonBlockingContract: '优先监听本机 sessions JSONL 或 App Server 通知；可选 Stop 钩子仅发信号不阻塞',
    subModes: [
      {
        subId: 'codex-cli-logs',
        label: 'Codex CLI / Sessions 日志',
        hookEvent: 'Stop (需 [features] hooks = true 与 hook trust)',
        hookConfigHint: 'config.toml -> [[hooks.Stop]]',
        storageFormat: 'JSONL (total_token_usage 增量差值防重复广播 + last_token_usage 兜底)',
        storagePaths: ['~/.codex/sessions'],
        requiresLocalCollector: true,
        notes: '本机已安装 codex-cli；默认可由统一本地采集进程零配置增量扫描，亦可叠加 Stop 钩子或 App Server 事件。',
      },
      {
        subId: 'codex-app-server',
        label: 'Codex App Server 事件流',
        hookEvent: 'turn/completed / token_count (JSON-RPC notification)',
        hookConfigHint: 'codex app-server 事件桥接输入',
        storageFormat: 'JSON-RPC 通知信号 + sessions JSONL 权威落盘对账',
        storagePaths: ['~/.codex/sessions'],
        requiresLocalCollector: true,
        notes: '事件流仅作低延迟唤醒信号，权威计数仍走统一规则引擎解析落盘日志，避免重复计数。',
      },
    ],
  },
  {
    id: 'antigravity',
    displayName: 'Antigravity / Kettu',
    triggerMode: 'hook-signal+local-collector',
    officialEvents: ['PostInvocation', 'Stop'],
    primaryStorageFormat: 'JSONL (transcript.jsonl，严格跳过 transcript_full.jsonl)',
    requiresLocalCollector: true,
    nonBlockingContract: 'hooks.json 钩子按 protojson 严格输出 {}，仅发本地信号，绝不返回 injectSteps 或 force_continue',
    subModes: [
      {
        subId: 'antigravity-app',
        label: 'Antigravity 桌面版',
        hookEvent: 'Stop / PostInvocation',
        hookConfigHint: 'hooks.json (flat handler list)',
        storageFormat: 'JSONL (~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl)',
        storagePaths: ['~/.gemini/antigravity/brain'],
        requiresLocalCollector: true,
        notes: 'Antigravity 2.x 桌面应用日志目录；严格排除 transcript_full.jsonl。',
      },
      {
        subId: 'antigravity-kettu-cli',
        label: 'Antigravity CLI (agy) / Kettu 子模式',
        hookEvent: 'Stop / PostInvocation',
        hookConfigHint: 'hooks.json (flat handler list)',
        storageFormat: 'JSONL (~/.gemini/antigravity-cli/brain/**/.system_generated/logs/transcript.jsonl)',
        storagePaths: ['~/.gemini/antigravity-cli/brain'],
        requiresLocalCollector: true,
        notes: 'Kettu 与 agy CLI 共用 antigravity-cli/brain 目录；单独标注覆盖，避免与 Antigravity App 混淆。',
      },
    ],
  },
  {
    id: 'workbuddy',
    displayName: 'WorkBuddy',
    triggerMode: 'local-collector-scan+optional-hook',
    officialEvents: ['Stop (仅 WorkBuddy / CodeBuddy Code CLI)'],
    primaryStorageFormat: 'JSONL (~/.workbuddy-ai/projects/**/*.jsonl 与 ~/.codebuddy/projects/**/*.jsonl)',
    requiresLocalCollector: true,
    nonBlockingContract: 'WorkBuddy Code CLI 可选 Stop 信号钩子；个人桌面版 WorkBuddy AI.app 无公开 CLI Stop 钩子，必须由统一本地采集进程增量扫描 JSONL（绝不触碰 SQLite）',
    subModes: [
      {
        subId: 'workbuddy-desktop',
        label: 'WorkBuddy AI 个人桌面版',
        hookEvent: null,
        hookConfigHint: null,
        storageFormat: 'JSONL (~/.workbuddy-ai/projects/**/*.jsonl，绝不读取私有 SQLite)',
        storagePaths: ['~/.workbuddy-ai/projects'],
        requiresLocalCollector: true,
        notes: '桌面版没有公开 CLI Stop 钩子，必须依赖统一已授权本地采集进程增量扫描 JSONL。',
      },
      {
        subId: 'workbuddy-code-cli',
        label: 'WorkBuddy / CodeBuddy Code CLI',
        hookEvent: 'Stop',
        hookConfigHint: '.codebuddy/settings.json -> hooks.Stop',
        storageFormat: 'JSONL (~/.codebuddy/projects/**/*.jsonl)',
        storagePaths: ['~/.codebuddy/projects'],
        requiresLocalCollector: true,
        notes: 'CLI 的 Stop 钩子能力仅覆盖 Code CLI，不代表个人桌面版。',
      },
    ],
  },
  {
    id: 'gemini-cli',
    displayName: 'Gemini CLI',
    triggerMode: 'hook-signal+local-collector',
    officialEvents: ['AfterAgent'],
    primaryStorageFormat: 'JSON (~/.gemini/tmp/<hash>/chats/session-*.json)',
    requiresLocalCollector: true,
    nonBlockingContract: 'AfterAgent 钩子对齐本轮结束，仅写信号并向 stdout 输出 {} 退出 0（绝不退出 2 触发模型重试）',
    subModes: [
      {
        subId: 'gemini-cli',
        label: 'Gemini CLI',
        hookEvent: 'AfterAgent',
        hookConfigHint: '.gemini/settings.json -> hooks.AfterAgent',
        storageFormat: 'JSON (messages[].tokens / usageMetadata)',
        storagePaths: ['~/.gemini/tmp'],
        requiresLocalCollector: true,
        notes: '若本机未安装 Gemini CLI，仅作 fixture 验证，不计入实机通过。',
      },
    ],
  },
  {
    id: 'opencode',
    displayName: 'OpenCode',
    triggerMode: 'plugin-signal+sqlite-readonly',
    officialEvents: ['session.idle', 'message.updated (plugin)'],
    primaryStorageFormat: 'SQLite 只读 (~/.local/share/opencode/opencode.db) + 历史 JSON (storage/message/**/*.json)',
    requiresLocalCollector: true,
    nonBlockingContract: '只读打开 opencode.db（绝不写入或绕过私有存储），与旧 JSON 按消息 ID 去重；可选插件仅在 session.idle 发轻量信号',
    subModes: [
      {
        subId: 'opencode-sqlite',
        label: 'OpenCode 新版 SQLite (v1.x)',
        hookEvent: 'session.idle (plugin)',
        hookConfigHint: '.opencode/plugins/lingyu-signal.js',
        storageFormat: 'SQLite readonly (message 表 JSON data.tokens)',
        storagePaths: ['~/.local/share/opencode/opencode.db'],
        requiresLocalCollector: true,
        notes: '新版 OpenCode.app 1.4.x 已迁移至 SQLite opencode.db，旧 storage/message 目录可能不存在。',
      },
      {
        subId: 'opencode-legacy-json',
        label: 'OpenCode 历史 JSON 存储',
        hookEvent: null,
        hookConfigHint: null,
        storageFormat: 'JSON (~/.local/share/opencode/storage/message/<session>/<msg>.json)',
        storagePaths: ['~/.local/share/opencode/storage/message'],
        requiresLocalCollector: true,
        notes: '兼容历史版本；若与 SQLite 同时存在，按 message.id 全局去重绝不双计。',
      },
    ],
  },
  {
    id: 'cline',
    displayName: 'Cline / Roo Code',
    triggerMode: 'local-collector-scan+optional-hook',
    officialEvents: ['TaskComplete (optional hook)'],
    primaryStorageFormat: 'JSON (tasks/<id>/ui_messages.json 优先，api_conversation_history.json 兜底)',
    requiresLocalCollector: true,
    nonBlockingContract: '沿用现有任务日志回退扫描；可选 TaskComplete 钩子仅发信号。Cline 与 Roo Code 扩展分别核查与区分',
    subModes: [
      {
        subId: 'cline-extension',
        label: 'Cline (saoudrizwan.claude-dev)',
        hookEvent: 'TaskComplete (optional)',
        hookConfigHint: 'Cline hooks/TaskComplete',
        storageFormat: 'JSON (VS Code / Cursor globalStorage/saoudrizwan.claude-dev/tasks)',
        storagePaths: [
          '~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/tasks',
          '~/Library/Application Support/Cursor/User/globalStorage/saoudrizwan.claude-dev/tasks',
        ],
        requiresLocalCollector: true,
        notes: '按 task 目录优先读 ui_messages.json，避免与 api_conversation_history.json 双计。',
      },
      {
        subId: 'roo-code-extension',
        label: 'Roo Code (rooveterinaryinc.roo-cline)',
        hookEvent: null,
        hookConfigHint: null,
        storageFormat: 'JSON (VS Code / Cursor globalStorage/rooveterinaryinc.roo-cline/tasks)',
        storagePaths: [
          '~/Library/Application Support/Code/User/globalStorage/rooveterinaryinc.roo-cline/tasks',
          '~/Library/Application Support/Cursor/User/globalStorage/rooveterinaryinc.roo-cline/tasks',
        ],
        requiresLocalCollector: true,
        notes: '独立区分于 Cline，未安装扩展时仅走 fixture 验收。',
      },
    ],
  },
];

function tryReadCommandVersion(cmd: string, args: string[] = ['--version']): string | null {
  try {
    const out = execFileSync(cmd, args, {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const first = out.trim().split('\n')[0]?.trim();
    return first || null;
  } catch {
    return null;
  }
}

function tryReadMacAppVersion(appPath: string): string | null {
  const plist = path.join(appPath, 'Contents', 'Info.plist');
  if (!fs.existsSync(plist)) return null;
  try {
    const out = execFileSync('defaults', ['read', plist, 'CFBundleShortVersionString'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out.trim() || null;
  } catch {
    return 'installed';
  }
}

function findExtensionVersion(extDirs: string[], prefix: string): string | null {
  for (const dir of extDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const match = fs
        .readdirSync(dir)
        .filter((name) => name.toLowerCase().startsWith(prefix.toLowerCase()))
        .sort()
        .pop();
      if (match) return match.slice(prefix.length).replace(/^-/, '') || 'installed';
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * 只读探测本机 7 类 Harness 的安装版本与日志可用性（不读取日志正文，不修改任何配置，不调用模型）
 */
export function probeLocalHarnesses(home = os.homedir()): HarnessLiveProbe[] {
  const claudeVer = tryReadCommandVersion('claude');
  const codexVer = tryReadCommandVersion('codex');
  const agyVer = tryReadCommandVersion('agy');
  const geminiVer = tryReadCommandVersion('gemini');
  const opencodeCliVer = tryReadCommandVersion('opencode');
  const workbuddyCliVer = tryReadCommandVersion('codebuddy') ?? tryReadCommandVersion('workbuddy');

  const antigravityAppVer = tryReadMacAppVersion('/Applications/Antigravity.app');
  const kettuAppVer = tryReadMacAppVersion('/Applications/Kettu.app');
  const workbuddyAppVer = tryReadMacAppVersion('/Applications/WorkBuddy AI.app');
  const opencodeAppVer = tryReadMacAppVersion('/Applications/OpenCode.app');

  const extDirs = [path.join(home, '.vscode', 'extensions'), path.join(home, '.cursor', 'extensions')];
  const clineExtVer = findExtensionVersion(extDirs, 'saoudrizwan.claude-dev');
  const rooExtVer = findExtensionVersion(extDirs, 'rooveterinaryinc.roo-cline');

  const hasClaudeDir = fs.existsSync(path.join(home, '.claude', 'projects'));
  const hasCodexDir = fs.existsSync(path.join(home, '.codex', 'sessions'));
  const hasAntigravityAppDir = fs.existsSync(path.join(home, '.gemini', 'antigravity', 'brain'));
  const hasKettuCliDir = fs.existsSync(path.join(home, '.gemini', 'antigravity-cli', 'brain'));
  const hasWorkbuddyDesktopDir = fs.existsSync(path.join(home, '.workbuddy-ai', 'projects'));
  const hasWorkbuddyCliDir = fs.existsSync(path.join(home, '.codebuddy', 'projects'));
  const hasGeminiDir = fs.existsSync(path.join(home, '.gemini', 'tmp'));
  const hasOpencodeSqlite = fs.existsSync(path.join(home, '.local', 'share', 'opencode', 'opencode.db'));
  const hasOpencodeLegacy = fs.existsSync(path.join(home, '.local', 'share', 'opencode', 'storage', 'message'));
  const hasClineTasks = [
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks'),
  ].some((d) => fs.existsSync(d));
  const hasRooTasks = [
    path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
    path.join(home, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'tasks'),
  ].some((d) => fs.existsSync(d));

  const agParts: string[] = [];
  if (antigravityAppVer) agParts.push(`Antigravity.app ${antigravityAppVer}`);
  if (agyVer) agParts.push(`agy ${agyVer}`);
  if (kettuAppVer) agParts.push(`Kettu.app ${kettuAppVer}`);

  const wbParts: string[] = [];
  if (workbuddyAppVer) wbParts.push(`WorkBuddy AI.app ${workbuddyAppVer}`);
  if (workbuddyCliVer) wbParts.push(`Code CLI ${workbuddyCliVer}`);

  const ocParts: string[] = [];
  if (opencodeAppVer) ocParts.push(`OpenCode.app ${opencodeAppVer}`);
  if (opencodeCliVer) ocParts.push(`opencode CLI ${opencodeCliVer}`);

  const clineParts: string[] = [];
  if (clineExtVer) clineParts.push(`Cline ${clineExtVer}`);
  if (rooExtVer) clineParts.push(`Roo Code ${rooExtVer}`);

  return [
    {
      id: 'claude-code',
      displayName: 'Claude Code',
      installed: Boolean(claudeVer || hasClaudeDir),
      detectedVersion: claudeVer,
      detectedStorage: hasClaudeDir,
      subModesDetected: { 'claude-code-cli': Boolean(claudeVer || hasClaudeDir) },
      hookSupported: true,
      requiresLocalCollector: true,
      notes: claudeVer ? '支持 Stop 轻量信号钩子与本地 JSONL 增量扫描' : '未探测到 claude CLI',
    },
    {
      id: 'codex',
      displayName: 'Codex',
      installed: Boolean(codexVer || hasCodexDir),
      detectedVersion: codexVer,
      detectedStorage: hasCodexDir,
      subModesDetected: { 'codex-cli-logs': hasCodexDir, 'codex-app-server': Boolean(codexVer) },
      hookSupported: true,
      requiresLocalCollector: true,
      notes: codexVer ? '支持本地 sessions JSONL 增量扫描、Stop 钩子及 App Server 事件信号' : '未探测到 codex CLI',
    },
    {
      id: 'antigravity',
      displayName: 'Antigravity / Kettu',
      installed: agParts.length > 0 || hasAntigravityAppDir || hasKettuCliDir,
      detectedVersion: agParts.length > 0 ? agParts.join(' · ') : null,
      detectedStorage: hasAntigravityAppDir || hasKettuCliDir,
      subModesDetected: {
        'antigravity-app': Boolean(antigravityAppVer || hasAntigravityAppDir),
        'antigravity-kettu-cli': Boolean(agyVer || kettuAppVer || hasKettuCliDir),
      },
      hookSupported: true,
      requiresLocalCollector: true,
      notes: '支持 hooks.json (Stop / PostInvocation) 信号与 transcript.jsonl 只读扫描（自动跳过 transcript_full.jsonl）',
    },
    {
      id: 'workbuddy',
      displayName: 'WorkBuddy',
      installed: wbParts.length > 0 || hasWorkbuddyDesktopDir || hasWorkbuddyCliDir,
      detectedVersion: wbParts.length > 0 ? wbParts.join(' · ') : null,
      detectedStorage: hasWorkbuddyDesktopDir || hasWorkbuddyCliDir,
      subModesDetected: {
        'workbuddy-desktop': Boolean(workbuddyAppVer || hasWorkbuddyDesktopDir),
        'workbuddy-code-cli': Boolean(workbuddyCliVer || hasWorkbuddyCliDir),
      },
      hookSupported: Boolean(workbuddyCliVer),
      requiresLocalCollector: true,
      notes: workbuddyCliVer
        ? '已探测到 Code CLI（支持 Stop 钩子）与桌面日志'
        : '本机仅安装 WorkBuddy AI 个人桌面版（无公开 CLI Stop 钩子），由统一本地采集进程增量扫描 JSONL',
    },
    {
      id: 'gemini-cli',
      displayName: 'Gemini CLI',
      installed: Boolean(geminiVer || hasGeminiDir),
      detectedVersion: geminiVer,
      detectedStorage: hasGeminiDir,
      subModesDetected: { 'gemini-cli': Boolean(geminiVer || hasGeminiDir) },
      hookSupported: true,
      requiresLocalCollector: true,
      notes: geminiVer ? '支持 AfterAgent 钩子与 session-*.json 扫描' : '本机未安装 Gemini CLI（原型仅以 fixture 验证）',
    },
    {
      id: 'opencode',
      displayName: 'OpenCode',
      installed: ocParts.length > 0 || hasOpencodeSqlite || hasOpencodeLegacy,
      detectedVersion: ocParts.length > 0 ? ocParts.join(' · ') : null,
      detectedStorage: hasOpencodeSqlite || hasOpencodeLegacy,
      subModesDetected: {
        'opencode-sqlite': hasOpencodeSqlite,
        'opencode-legacy-json': hasOpencodeLegacy,
      },
      hookSupported: true,
      requiresLocalCollector: true,
      notes: hasOpencodeSqlite
        ? '已探测新版 opencode.db（只读 SQLite 解析 + 可选插件 session.idle 信号）'
        : hasOpencodeLegacy
          ? '已探测历史 storage/message JSON 目录'
          : '未探测到 OpenCode 日志',
    },
    {
      id: 'cline',
      displayName: 'Cline / Roo Code',
      installed: clineParts.length > 0 || hasClineTasks || hasRooTasks,
      detectedVersion: clineParts.length > 0 ? clineParts.join(' · ') : null,
      detectedStorage: hasClineTasks || hasRooTasks,
      subModesDetected: {
        'cline-extension': Boolean(clineExtVer || hasClineTasks),
        'roo-code-extension': Boolean(rooExtVer || hasRooTasks),
      },
      hookSupported: false,
      requiresLocalCollector: true,
      notes: clineParts.length > 0
        ? '已探测扩展，支持任务日志回退扫描与可选 TaskComplete 信号'
        : '本机 VS Code/Cursor 未安装 Cline 或 Roo Code 扩展（原型仅以 fixture 验证）',
    },
  ];
}

export interface GeneratedHarnessConfigFile {
  harness: CollectorToolId;
  subMode: string;
  relativePath: string;
  absolutePath: string;
  triggerEvent: string;
  note: string;
}

function isProtectedUserGlobalDir(targetDir: string, home = os.homedir()): boolean {
  const resolved = path.resolve(targetDir);
  const protectedRoots = [
    path.join(home, '.claude'),
    path.join(home, '.codex'),
    path.join(home, '.gemini'),
    path.join(home, '.codebuddy'),
    path.join(home, '.workbuddy-ai'),
    path.join(home, '.opencode'),
    path.join(home, '.config', 'opencode'),
    path.join(home, 'Library', 'Application Support', 'Code'),
    path.join(home, 'Library', 'Application Support', 'Cursor'),
  ].map((p) => path.resolve(p));

  return (
    resolved === path.resolve(home) ||
    protectedRoots.some((root) => resolved === root || resolved.startsWith(`${root}${path.sep}`))
  );
}

/**
 * 仅向显式隔离目录生成七类 Harness 的信号型配置模板（绝不修改用户正在使用的全局宿主配置）。
 * 所有钩子/插件均严格遵循：仅发本地信号、零网络阻塞、零提示词注入、零模型调用。
 */
export function generateIsolatedHarnessConfigs(options: {
  sandboxDir: string;
  signalCommandPrefix: string;
  harnessHomeDir: string;
  homeDirForGuard?: string;
}): GeneratedHarnessConfigFile[] {
  const { sandboxDir, signalCommandPrefix, harnessHomeDir } = options;
  if (!sandboxDir || !sandboxDir.trim()) {
    throw new Error('sandboxDir 不能为空');
  }
  if (isProtectedUserGlobalDir(sandboxDir, options.homeDirForGuard)) {
    throw new Error('安全拦截：原型阶段禁止向用户真实全局宿主配置目录写入文件，请指定独立隔离目录');
  }

  fs.mkdirSync(sandboxDir, { recursive: true });
  const root = fs.realpathSync(sandboxDir);
  if (isProtectedUserGlobalDir(root, options.homeDirForGuard)) {
    throw new Error('安全拦截：隔离目录指向真实全局配置目录');
  }

  const envPrefix = `LINGYU_HARNESS_HOME=${JSON.stringify(path.resolve(harnessHomeDir))}`;
  const mkSignalCmd = (harness: CollectorToolId, event: string) =>
    `${envPrefix} ${signalCommandPrefix} signal --harness ${harness} --event ${event}`;

  const written: GeneratedHarnessConfigFile[] = [];
  const writeArtifact = (
    harness: CollectorToolId,
    subMode: string,
    relativePath: string,
    triggerEvent: string,
    note: string,
    content: string,
  ) => {
    const abs = path.join(root, relativePath);
    let dir = root;
    for (const segment of path.dirname(relativePath).split(path.sep)) {
      dir = path.join(dir, segment);
      fs.mkdirSync(dir, { recursive: true });
      if (fs.realpathSync(dir) !== dir) {
        throw new Error('安全拦截：配置模板目录不能通过符号链接写入');
      }
    }
    const flags = fs.constants.O_CREAT | fs.constants.O_WRONLY |
      fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW;
    const fd = fs.openSync(abs, flags, 0o600);
    try {
      fs.writeFileSync(fd, content, 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    written.push({ harness, subMode, relativePath, absolutePath: abs, triggerEvent, note });
  };

  // 1. Claude Code Stop hook
  writeArtifact(
    'claude-code',
    'claude-code-cli',
    'claude-code/.claude/settings.json',
    'Stop',
    'Claude Code Stop 信号钩子（仅写信号队列，stdout 输出 {}，退出 0，不阻塞网络）',
    JSON.stringify(
      {
        hooks: {
          Stop: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: mkSignalCmd('claude-code', 'Stop'),
                  timeout: 5,
                },
              ],
            },
          ],
        },
      },
      null,
      2,
    ) + '\n',
  );

  // 2. Codex CLI Stop hook (config.toml fragment; log-watch & app-server also supported)
  writeArtifact(
    'codex',
    'codex-cli-logs',
    'codex/.codex/config.toml',
    'Stop',
    'Codex CLI Stop 信号钩子片段（需信任钩子；未启用时亦可由统一本地采集进程直接扫 ~/.codex/sessions 或接收 app-server 事件）',
    [
      '# Lingyu isolated prototype Codex hook config (signal-only, non-blocking)',
      '[features]',
      'hooks = true',
      '',
      '[[hooks.Stop]]',
      'matcher = ".*"',
      '[[hooks.Stop.hooks]]',
      'type = "command"',
      `command = ${JSON.stringify(mkSignalCmd('codex', 'Stop'))}`,
      'timeout = 5',
      '',
    ].join('\n'),
  );

  // 3. Antigravity / Kettu hooks.json (Stop + optional PostInvocation, strict protojson {})
  writeArtifact(
    'antigravity',
    'antigravity-app+kettu-cli',
    'antigravity/.agents/hooks.json',
    'Stop / PostInvocation',
    'Antigravity 与 Kettu/agy 统一 hooks.json（仅输出 {}，不注入 injectSteps、不 force_continue）',
    JSON.stringify(
      {
        'lingyu-usage-signal': {
          enabled: true,
          PostInvocation: [
            {
              type: 'command',
              command: mkSignalCmd('antigravity', 'PostInvocation'),
              timeout: 5,
            },
          ],
          Stop: [
            {
              type: 'command',
              command: mkSignalCmd('antigravity', 'Stop'),
              timeout: 5,
            },
          ],
        },
      },
      null,
      2,
    ) + '\n',
  );

  // 4. WorkBuddy Code CLI Stop hook (explicitly noting desktop app uses collector polling)
  writeArtifact(
    'workbuddy',
    'workbuddy-code-cli',
    'workbuddy/.codebuddy/settings.json',
    'Stop (仅 Code CLI；个人桌面版走统一采集器增量扫描)',
    'WorkBuddy / CodeBuddy Code CLI Stop 钩子；WorkBuddy AI 个人桌面版无公开 CLI Stop 钩子，需统一本地采集进程增量扫描 JSONL',
    JSON.stringify(
      {
        hooks: {
          Stop: [
            {
              matcher: '',
              hooks: [
                {
                  type: 'command',
                  command: mkSignalCmd('workbuddy', 'Stop'),
                  timeout: 5,
                },
              ],
            },
          ],
        },
      },
      null,
      2,
    ) + '\n',
  );

  // 5. Gemini CLI AfterAgent hook
  writeArtifact(
    'gemini-cli',
    'gemini-cli',
    'gemini-cli/.gemini/settings.json',
    'AfterAgent',
    'Gemini CLI AfterAgent 回合结束钩子（stdout 输出 {}，退出 0，绝不返回 exit 2 触发重试）',
    JSON.stringify(
      {
        hooks: {
          AfterAgent: [
            {
              matcher: '*',
              sequential: false,
              hooks: [
                {
                  name: 'lingyu-usage-signal',
                  type: 'command',
                  command: mkSignalCmd('gemini-cli', 'AfterAgent'),
                  timeout: 5000,
                  description: 'Signal local Lingyu collector after turn completion (non-blocking, zero model call).',
                },
              ],
            },
          ],
        },
      },
      null,
      2,
    ) + '\n',
  );

  // 6. OpenCode lightweight signal-only plugin
  writeArtifact(
    'opencode',
    'opencode-sqlite+plugin',
    'opencode/.opencode/plugins/lingyu-signal.js',
    'session.idle',
    'OpenCode 轻量信号插件（仅监听 session.idle 写本地信号文件，不阻塞关键路径；权威统计走只读 SQLite opencode.db）',
    [
      "import fs from 'node:fs';",
      "import path from 'node:path';",
      '',
      `const HARNESS_HOME = ${JSON.stringify(path.resolve(harnessHomeDir))};`,
      '',
      'export const LingyuSignalPlugin = async () => ({',
      '  event: async ({ event }) => {',
      "    if (!event || (event.type !== 'session.idle' && event.type !== 'message.updated')) return;",
      '    try {',
      '      fs.mkdirSync(HARNESS_HOME, { recursive: true, mode: 0o700 });',
      "      const line = JSON.stringify({ harness: 'opencode', event: event.type, receivedAt: new Date().toISOString() }) + '\\n';",
      "      fs.appendFileSync(path.join(HARNESS_HOME, 'signals.ndjson'), line, { encoding: 'utf8', mode: 0o600 });",
      '    } catch {',
      '      // Never disrupt host critical path',
      '    }',
      '  },',
      '});',
      '',
    ].join('\n'),
  );

  // 7. Cline TaskComplete. Roo Code uses the task log scanner.
  for (const variant of [
    { subMode: 'cline-extension', rel: 'cline/cline-hooks/TaskComplete' },
  ]) {
    writeArtifact(
      'cline',
      variant.subMode,
      variant.rel,
      'TaskComplete (optional; fallback: ui_messages.json scan)',
      `${variant.subMode} 可选 TaskComplete 信号脚本；无钩子时由统一本地采集进程增量扫描任务日志`,
      [
        '#!/usr/bin/env sh',
        `${mkSignalCmd('cline', 'TaskComplete')} >/dev/null 2>&1 || true`,
        'printf "{}\\n"',
        'exit 0',
        '',
      ].join('\n'),
    );
    try {
      fs.chmodSync(path.join(root, variant.rel), 0o755);
    } catch {
      // ignore chmod errors on unsupported fs
    }
  }

  return written;
}
