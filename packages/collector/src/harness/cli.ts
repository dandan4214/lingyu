#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startReadOnlyMcpStdioServer } from './mcpServer.ts';
import {
  COLLECTOR_BUNDLE_VERSION,
  installHostHooks,
  loadInstallManifest,
  loadPendingEnrollment,
  tryCompletePendingEnrollment,
  uninstallCollector,
} from './installer.ts';
import {
  HARNESS_ADAPTER_SPECS,
  generateIsolatedHarnessConfigs,
  probeLocalHarnesses,
} from './registry.ts';
import {
  DEFAULT_MERGE_WINDOW_MS,
  HarnessSyncEngine,
  acquireRuntimeLock,
  bindHarnessCollector,
  inspectRuntimeLock,
  loadBindingConfig,
  loadCursorState,
  loadDiagnosticQueue,
  pairHarnessCollectorWithCode,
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

function resolveSelfExecutablePath(): string {
  if (process.argv[1] && fs.existsSync(process.argv[1])) {
    return path.resolve(process.argv[1]);
  }
  return fileURLToPath(import.meta.url);
}

function maybeSpawnDetachedOneShotSync(harnessHome: string): void {
  if (process.env.LINGYU_SIGNAL_NO_SPAWN === '1') return;
  const lock = inspectRuntimeLock(harnessHome);
  if (lock.alive) return; // Electron 或统一 daemon 正在运行，直接交给它消费 signals.ndjson
  const binding = loadBindingConfig(harnessHome);
  const pendingEnrollment = loadPendingEnrollment(harnessHome);
  if (!binding && !pendingEnrollment) return;
  if (binding) {
    const state = loadCursorState(harnessHome);
    if (state.authStatus !== 'ok') return; // 已撤销或需重新授权，绝不后台空转唤醒
  }

  // 默认 10 秒防抖节流，避免连续 Hook 触发拉起多个短命进程（测试可通过环境变量调整）
  const debounceMsRaw = Number(process.env.LINGYU_SIGNAL_DEBOUNCE_MS);
  const debounceMs = Number.isFinite(debounceMsRaw) && debounceMsRaw >= 0 ? debounceMsRaw : 10_000;
  const wakeFile = path.join(harnessHome, 'signal-wake.ts');
  const nowMs = Date.now();
  try {
    if (debounceMs > 0 && fs.existsSync(wakeFile)) {
      const prevMs = Number(fs.readFileSync(wakeFile, 'utf8').trim());
      if (Number.isFinite(prevMs) && nowMs - prevMs < debounceMs) return;
    }
    fs.writeFileSync(wakeFile, String(nowMs), { encoding: 'utf8', mode: 0o600 });
  } catch {
    return;
  }

  try {
    const selfPath = resolveSelfExecutablePath();
    const child = spawn(process.execPath, [selfPath, 'sync', '--from-signal', '--home', harnessHome], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, LINGYU_HARNESS_HOME: harnessHome },
    });
    child.unref();
  } catch {
    // 绝不影响宿主关键路径
  }
}

function printHelp(): void {
  console.log(`灵屿（Lingyu）七类 Harness 统一本地采集与只读 MCP CLI

用法:
  node packages/collector/src/harness/cli.ts <subcommand> [options]

子命令:
  pair          使用网页签发的一次性配对码兑换设备级 usage:write 凭证（0600 落盘，绝不打印凭证）
                --endpoint <url> --pair-code <code...> [--device-id <id>] [--label <name>] [--home <dir>]
  bind          一次性写入设备凭证或兼容令牌（0600 权限，凭证绝不打印到日志）
                --endpoint <url> --token <token> [--refresh-token <rt>] [--device-id <id>] [--allow-rebind] [--home <dir>]
  init-configs  仅向独立隔离沙盒目录生成 7 类 Harness 信号钩子配置（禁止改写真实全局配置）
                --sandbox-dir <dir> [--home <dir>]
  signal        非阻塞钩子入口（仅写本地信号队列，零网络、零提示词注入，stdout 输出 {} 并退出 0）
                --harness <id> [--event <name>] [--codex-app-server] [--home <dir>]
  sync          执行一次统一规则引擎扫描 + 历史/今日分流 + 幂等上传
                [--force-flush] [--from-signal] [--days 30] [--merge-window-ms 1800000] [--home <dir>]
  daemon        启动前台统一本地采集守护循环（不注册系统常驻任务，与 Electron 共享单一运行锁）
                [--interval-ms 15000] [--merge-window-ms 1800000] [--home <dir>]
  mcp           启动本机 stdio 只读 MCP 查询服务（今日/近 30 天用量与状态，不含隐私内容）
                [--home <dir>]
  status        输出脱敏后的绑定状态、凭证状态、运行时存活、游标队列与本机 7 类 Harness 只读探测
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
    maybeSpawnDetachedOneShotSync(harnessHome);
    // 严格返回空 JSON 对象 {} 并退出 0，满足 Claude Code / Antigravity / Gemini CLI 非阻塞协议
    process.stdout.write('{}\n');
    return;
  }

  if (sub === 'pair') {
    const endpoint = readFlag(rest, '--endpoint') ?? process.env.LINGYU_ENDPOINT ?? '';
    const pairCode = readFlag(rest, '--pair-code') ?? process.env.LINGYU_PAIR_CODE ?? '';
    const deviceId = readFlag(rest, '--device-id');
    const deviceLabel = readFlag(rest, '--label');
    const binding = await pairHarnessCollectorWithCode({
      endpoint,
      pairCode,
      deviceId,
      deviceLabel,
      harnessHome,
      allowRebind: true,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          authMode: binding.authMode,
          scope: binding.scope,
          endpoint: binding.endpoint,
          deviceId: binding.deviceId,
          bindingLogicalDate: binding.bindingLogicalDate,
          accountZone: binding.accountZone,
          tokenPreview: redactToken(binding.accessToken ?? binding.syncToken),
          boundAt: binding.boundAt,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (sub === 'bind') {
    const endpoint = readFlag(rest, '--endpoint') ?? process.env.LINGYU_ENDPOINT ?? '';
    const token = readFlag(rest, '--access-token') ?? readFlag(rest, '--token') ?? process.env.LINGYU_SYNC_TOKEN ?? '';
    const refreshToken = readFlag(rest, '--refresh-token') ?? process.env.LINGYU_REFRESH_TOKEN;
    const accessExpiresAt = readFlag(rest, '--access-expires-at');
    const refreshExpiresAt = readFlag(rest, '--refresh-expires-at');
    const bindingLogicalDate = readFlag(rest, '--binding-date');
    const accountZone = readFlag(rest, '--zone');
    const deviceId = readFlag(rest, '--device-id');
    const deviceLabel = readFlag(rest, '--label');
    const allowRebind = hasFlag(rest, '--allow-rebind');
    const binding = bindHarnessCollector({
      endpoint,
      syncToken: token,
      accessToken: token,
      accessExpiresAt,
      refreshToken,
      refreshExpiresAt,
      bindingLogicalDate,
      accountZone,
      deviceId,
      deviceLabel,
      allowRebind,
      harnessHome,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          authMode: binding.authMode,
          scope: binding.scope,
          endpoint: binding.endpoint,
          deviceId: binding.deviceId,
          bindingLogicalDate: binding.bindingLogicalDate,
          accountZone: binding.accountZone,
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

  if (sub === 'version') {
    console.log(JSON.stringify({ name: '@lingyu/collector', version: COLLECTOR_BUNDLE_VERSION }));
    return;
  }

  if (sub === 'install-hooks') {
    const hostHome = readFlag(rest, '--host-home') ?? process.env.HOME ?? '';
    const binPath = readFlag(rest, '--bin') ?? resolveSelfExecutablePath();
    const allowRealUserHome = hasFlag(rest, '--allow-real-home');
    const manifest = installHostHooks({
      hostHomeDir: hostHome,
      collectorHomeDir: harnessHome,
      collectorBinPath: binPath,
      allowRealUserHome,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          version: manifest.version,
          installedHooksCount: manifest.installedHooks.length,
          installedHooks: manifest.installedHooks.map((h) => ({
            harness: h.harness,
            subMode: h.subMode,
            triggerEvent: h.triggerEvent,
          })),
          skippedHosts: manifest.skippedHosts,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (sub === 'uninstall') {
    const hostHome = readFlag(rest, '--host-home');
    const keepBin = hasFlag(rest, '--keep-bin');
    const res = uninstallCollector({
      collectorHomeDir: harnessHome,
      hostHomeDir: hostHome,
      keepBin,
    });
    console.log(JSON.stringify({ ok: true, ...res }, null, 2));
    return;
  }

  if (sub === 'finish-enrollment') {
    const pollMs = Math.max(250, Math.min(10_000, Number(readFlag(rest, '--poll-ms')) || 6000));
    const maxWaitMs = Math.max(1000, Math.min(1_200_000, Number(readFlag(rest, '--max-wait-ms')) || 620_000));
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      const outcome = await tryCompletePendingEnrollment({ harnessHome });
      if (outcome.status === 'bound' || outcome.status === 'already_bound') {
        const lock = acquireRuntimeLock('oneshot', harnessHome);
        if (lock.acquired) {
          try {
            const engine = new HarnessSyncEngine(harnessHome);
            await engine.runSyncCycle({ days: 30, forceFlush: true, mergeWindowMs: 0 });
          } finally {
            lock.release();
          }
        }
        return;
      }
      if (outcome.status === 'none' || outcome.status === 'expired') {
        return;
      }
      await new Promise((r) => setTimeout(r, outcome.status === 'pending' ? Math.max(pollMs, outcome.retryAfterMs) : pollMs));
    }
    return;
  }

  if (sub === 'sync') {
    const days = Number(readFlag(rest, '--days')) || 30;
    const fromSignal = hasFlag(rest, '--from-signal');
    const forceFlush = hasFlag(rest, '--force-flush') || hasFlag(rest, '--once') || fromSignal;
    const mergeWindowMs = fromSignal ? 0 : (Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS);
    const lock = acquireRuntimeLock('oneshot', harnessHome);
    if (fromSignal && !lock.acquired) {
      // 已有单一运行中的桌面端或守护进程负责处理信号，立刻退出避免重复上传
      return;
    }
    try {
      // 若尚有待认领的一次性星球码入网授权，在同步前自动尝试完成换证
      if (loadPendingEnrollment(harnessHome)) {
        await tryCompletePendingEnrollment({ harnessHome });
      }
      const engine = new HarnessSyncEngine(harnessHome);
      const result = await engine.runSyncCycle({ days, forceFlush, mergeWindowMs });
      if (!fromSignal) {
        console.log(JSON.stringify(result, null, 2));
      }
      if (result.status === 'unbound' || result.status === 'revoked' || result.status === 'auth_required') {
        process.exitCode = 1;
      }
    } finally {
      lock.release();
    }
    return;
  }

  if (sub === 'daemon') {
    const pollIntervalMs = Number(readFlag(rest, '--interval-ms')) || 15_000;
    const mergeWindowMs = Number(readFlag(rest, '--merge-window-ms')) || DEFAULT_MERGE_WINDOW_MS;
    const handle = startHarnessDaemon({
      harnessHome,
      owner: 'daemon',
      pollIntervalMs,
      mergeWindowMs,
      onCycle: (res) => {
        console.error(
          `[lingyu-harness] cycle status=${res.status} auth=${res.authStatus} signals=${res.signalsConsumed} today=${res.totalEffectiveToday} pendingToday=${res.pendingTodayCount} pendingHistory=${res.pendingHistoryCount}`,
        );
      },
    });
    if (!handle.lockAcquired) {
      console.error('[lingyu-harness] another local collector runtime is already active; exiting to keep single runtime');
      process.exitCode = 0;
      return;
    }
    console.error(`[lingyu-harness] unified local collector started (poll=${pollIntervalMs}ms, merge=${mergeWindowMs}ms)`);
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
    const pendingEnrollment = loadPendingEnrollment(harnessHome);
    const installManifest = loadInstallManifest(harnessHome);
    const state = loadCursorState(harnessHome);
    const runtime = inspectRuntimeLock(harnessHome);
    const includeProbe = hasFlag(rest, '--probe');
    console.log(
      JSON.stringify(
        {
          collectorVersion: COLLECTOR_BUNDLE_VERSION,
          bound: Boolean(binding),
          pendingEnrollment: Boolean(pendingEnrollment),
          pendingEnrollmentExpiresAt: pendingEnrollment?.expiresAt ?? null,
          installedHooks: (installManifest?.installedHooks ?? []).map((h) => ({
            harness: h.harness,
            subMode: h.subMode,
            triggerEvent: h.triggerEvent,
          })),
          authMode: binding?.authMode ?? null,
          scope: binding?.scope ?? null,
          authStatus: state.authStatus,
          authErrorCode: state.authErrorCode,
          revokedAt: state.revokedAt,
          endpointHost: binding ? new URL(binding.endpoint).host : null,
          deviceId: binding?.deviceId ?? null,
          bindingLogicalDate: binding?.bindingLogicalDate ?? null,
          accountZone: binding?.accountZone ?? null,
          tokenPreview: binding ? redactToken(binding.syncToken) : '(none)',
          runtimeActive: runtime.alive,
          runtimeOwner: runtime.owner,
          runtimeHeartbeatAt: runtime.heartbeatAt,
          initialHistorySynced: state.initialHistorySynced,
          pendingTodayCount: Object.keys(state.pendingTodayBuckets).length,
          pendingHistoryCount: Object.keys(state.pendingHistoryBuckets).length,
          pendingInsightsDirty: state.pendingInsightsDirty,
          committedTodayCount: Object.keys(state.committedTodayBuckets).length,
          lastSignalAt: state.lastSignalAt,
          lastScannedAt: state.lastScannedAt,
          lastUploadedAt: state.lastUploadedAt,
          retryCount: state.retryCount,
          lastError: state.lastError,
          activeIncident: state.activeIncident,
          lastResolvedIncident: state.lastResolvedIncident,
          watcherDegraded: state.watcherDegraded,
          watcherDiagId: state.watcherDiagId,
          diagQueueLength: loadDiagnosticQueue(harnessHome).length,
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
