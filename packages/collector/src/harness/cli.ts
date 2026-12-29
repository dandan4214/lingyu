#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startReadOnlyMcpStdioServer } from './mcpServer.ts';
import {
  HARNESS_ADAPTER_SPECS,
  generateIsolatedHarnessConfigs,
  probeLocalHarnesses,
} from './registry.ts';
import {
  DEFAULT_MERGE_WINDOW_MS,
  HarnessSyncEngine,
  bindHarnessCollector,
  loadBindingConfig,
  loadCursorState,
  parseCodexAppServerSignalLine,
  recordHookSignal,
  redactToken,
  resolveHarnessHomeDir,
  startHarnessDaemon,
} from './runtime.ts';

function readFlag(argv: string[], name: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const cur = argv[i]!;
    if (cur === name && argv[i + 1] !== undefined) return argv[i + 1];
    if (cur.startsWith(`${name}=`)) return cur.slice(name.length + 1);
  }
  return undefined;
}

function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(name);
}

async function drainStdinBriefly(timeoutMs = 80): Promise<string> {
  if (process.stdin.isTTY) return '';
  return new Promise((resolve) => {
    let done = false;
    let buf = '';
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.stdin.pause();
      resolve(buf);
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk: string) => {
      if (buf.length < 16_384) buf += chunk;
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
    process.stdin.resume();
  });
}

function printHelp(): void {
  console.log(`灵屿（Lingyu）七类 Harness 统一本地采集与只读 MCP 原型 CLI

用法:
  node packages/collector/src/harness/cli.ts <subcommand> [options]

子命令:
  bind          一次性写入隔离凭证（0600 权限，凭证绝不打印到日志）
                --endpoint <url> --token <syncToken> [--device-id <id>] [--home <dir>]
  init-configs  仅向独立隔离沙盒目录生成 7 类 Harness 信号钩子配置（禁止改写真实全局配置）
                --sandbox-dir <dir> [--home <dir>]
  signal        非阻塞钩子入口（仅写本地信号队列，零网络、零提示词注入，stdout 输出 {} 并退出 0）
                --harness <id> [--event <name>] [--codex-app-server] [--home <dir>]
  sync          执行一次统一规则引擎扫描 + 历史/今日分流 + 幂等上传
                [--force-flush] [--days 30] [--merge-window-ms 1800000] [--home <dir>]
  daemon        启动前台统一本地采集守护循环（不注册系统常驻任务）
                [--interval-ms 15000] [--merge-window-ms 1800000] [--home <dir>]
  mcp           启动本机 stdio 只读 MCP 查询服务（今日/近 30 天用量与状态，不含隐私内容）
                [--home <dir>]
  status        输出脱敏后的绑定状态、游标队列与本机 7 类 Harness 只读版本探测
                [--probe] [--home <dir>]
`);
}

async function main() {
  const argv = process.argv.slice(2);
  const sub = argv[0];
  const rest = argv.slice(1);
  const harnessHome = resolveHarnessHomeDir(readFlag(rest, '--home'));

  if (!sub || sub === '--help' || sub === '-h' || sub === 'help') {
    printHelp();
    return;
  }

  if (sub === 'signal') {
    const harness = readFlag(rest, '--harness') ?? 'claude-code';
    const event = readFlag(rest, '--event') ?? 'Stop';
    const codexAppServer = hasFlag(rest, '--codex-app-server');
    // 快速排空 stdin（丢弃任何提示词、路径、代码原文，绝不存储或透传）
    const rawInput = await drainStdinBriefly(60);
    if (codexAppServer) {
      for (const line of rawInput.split('\n')) {
        const parsed = parseCodexAppServerSignalLine(line);
        if (parsed) {
          recordHookSignal({ harness: parsed.harness, event: parsed.event, harnessHome });
        }
      }
    } else {
      recordHookSignal({ harness, event, harnessHome });
    }
    // 严格返回空 JSON 对象 {} 并退出 0，满足 Claude Code / Antigravity / Gemini CLI 非阻塞协议
    process.stdout.write('{}\n');
    return;
  }

  if (sub === 'bind') {
    const endpoint = readFlag(rest, '--endpoint') ?? process.env.LINGYU_ENDPOINT ?? '';
    const token = readFlag(rest, '--token') ?? process.env.LINGYU_SYNC_TOKEN ?? '';
    const deviceId = readFlag(rest, '--device-id');
    const binding = bindHarnessCollector({ endpoint, syncToken: token, deviceId, harnessHome });
    console.log(
      JSON.stringify(
        {
          ok: true,
          endpoint: binding.endpoint,
          deviceId: binding.deviceId,
          tokenPreview: redactToken(binding.syncToken),
          boundAt: binding.boundAt,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (sub === 'init-configs') {
    const sandboxDir = readFlag(rest, '--sandbox-dir') ?? path.join(harnessHome, 'sandbox-configs');
    const selfPath = fileURLToPath(import.meta.url);
    const signalCommandPrefix = `${JSON.stringify(process.execPath)} ${JSON.stringify(selfPath)}`;
    const files = generateIsolatedHarnessConfigs({
      sandboxDir,
      signalCommandPrefix,
      harnessHomeDir: harnessHome,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          sandboxDir: path.resolve(sandboxDir),
          filesCount: files.length,
          files: files.map((f) => ({
            harness: f.harness,
            subMode: f.subMode,
            relativePath: f.relativePath,
            triggerEvent: f.triggerEvent,
            note: f.note,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (sub === 'sync') {
    const days = Number(readFlag(rest, '--days')) || 30;
    const forceFlush = hasFlag(rest, '--force-flush') || hasFlag(rest, '--once');
    const mergeWindowMs = Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS;
    const engine = new HarnessSyncEngine(harnessHome);
    const result = await engine.runSyncCycle({ days, forceFlush, mergeWindowMs });
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'unbound') process.exitCode = 1;
    return;
  }

  if (sub === 'daemon') {
    const pollIntervalMs = Number(readFlag(rest, '--interval-ms')) || 15_000;
    const mergeWindowMs = Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS;
    console.error(`[lingyu-harness] unified local collector started (poll=${pollIntervalMs}ms, merge=${mergeWindowMs}ms)`);
    const handle = startHarnessDaemon({
      harnessHome,
      pollIntervalMs,
      mergeWindowMs,
      onCycle: (res) => {
        console.error(
          `[lingyu-harness] cycle status=${res.status} signals=${res.signalsConsumed} today=${res.totalEffectiveToday} pendingToday=${res.pendingTodayCount} pendingHistory=${res.pendingHistoryCount}`,
        );
      },
    });
    process.on('SIGINT', () => {
      handle.stop();
      process.exit(0);
    });
    process.on('SIGTERM', () => {
      handle.stop();
      process.exit(0);
    });
    return;
  }

  if (sub === 'mcp') {
    startReadOnlyMcpStdioServer({ harnessHome });
    return;
  }

  if (sub === 'status') {
    const binding = loadBindingConfig(harnessHome);
    const state = loadCursorState(harnessHome);
    const includeProbe = hasFlag(rest, '--probe');
    console.log(
      JSON.stringify(
        {
          bound: Boolean(binding),
          endpointHost: binding ? new URL(binding.endpoint).host : null,
          deviceId: binding?.deviceId ?? null,
          tokenPreview: binding ? redactToken(binding.syncToken) : '(none)',
          initialHistorySynced: state.initialHistorySynced,
          pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
          pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
          committedTodayCount: Object.keys(state.committedTodayBuckets).length,
          lastSignalAt: state.lastSignalAt,
          lastScannedAt: state.lastScannedAt,
          lastUploadedAt: state.lastUploadedAt,
          retryCount: state.retryCount,
          lastError: state.lastError,
          supportedHarnesses: HARNESS_ADAPTER_SPECS.map((s) => ({
            id: s.id,
            displayName: s.displayName,
            triggerMode: s.triggerMode,
            officialEvents: s.officialEvents,
            requiresLocalCollector: s.requiresLocalCollector,
          })),
          ...(includeProbe ? { liveProbe: probeLocalHarnesses() } : {}),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.error(`未知子命令: ${sub}`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('[lingyu-harness] error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
