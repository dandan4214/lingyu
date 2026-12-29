import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import { computeStableMachineDeviceId } from '@lingyu/collector';

const require = createRequire(import.meta.url);
type EnvRecord = Record<string, string | undefined>;
const runtimeUtils = require('../../../desktop/runtime-utils.cjs') as {
  buildAugmentedEnv: (baseEnv?: EnvRecord) => EnvRecord;
  resolveWebServerPlan: (opts: {
    repoRoot: string;
    port?: number;
    execPath?: string;
    env?: EnvRecord;
    forceDev?: boolean;
  }) => {
    ok: boolean;
    mode?: string;
    command?: string;
    args?: string[];
    cwd?: string;
    env?: EnvRecord;
    reason?: string;
  };
  loadDesktopPrefs: (dataDir: string) => {
    hideDockIcon: boolean;
    petStyle: 'full' | 'mini';
    miniPos: { x: number; y: number } | null;
  };
  recordDesktopWatcherDiagnostic: (
    harnessHome: string,
    errorCode?: 'WATCHER_INIT_ERROR' | 'WATCHER_ASYNC_ERROR',
  ) => {
    diagId: string;
    stage: string;
    errorCode: string;
    retryState: string;
  };
  saveDesktopPrefs: (
    dataDir: string,
    prefs: { hideDockIcon: boolean; petStyle: 'full' | 'mini'; miniPos: { x: number; y: number } | null },
  ) => void;
  snapMiniOrbitPosition: (opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    workArea: { x: number; y: number; width: number; height: number };
    threshold?: number;
    margin?: number;
  }) => { x: number; y: number };
  computeMiniHoverLayout: (opts: {
    anchor: { x: number; y: number };
    workArea: { x: number; y: number; width: number; height: number };
    collapsedSize?: number;
    hoverW?: number;
    hoverH?: number;
  }) => {
    side: 'left' | 'right';
    vAlign: 'top' | 'bottom';
    bounds: { x: number; y: number; width: number; height: number };
  };
  computeDesktopMachineDeviceId: (env?: EnvRecord) => string;
  shouldHideStudioOnClose: (opts?: { platform?: string; isQuitting?: boolean }) => boolean;
  acquireDesktopRuntimeLock: (harnessHome: string) => {
    acquired: boolean;
    owner: string | null;
    pid: number;
    touch: () => void;
    release: () => void;
  };
  watchHarnessSignalFile: (
    harnessHome: string,
    onSignal: () => void,
    debounceMs?: number,
    options?: {
      watchImpl?: (dir: string, listener: (eventType: string, filename: string | null) => void) => {
        close: () => void;
        on?: (event: string, cb: (err: unknown) => void) => unknown;
      };
      onError?: (err: unknown) => void;
    },
  ) => () => void;
  createPixelPlanetPngBuffer: (size?: number) => Buffer;
  buildBootSplashHtml: (opts?: { statusText?: string }) => string;
  buildStartupErrorHtml: (opts: { port?: number; reason?: string; logs?: string }) => string;
};

test('P0-4 回归：GUI 空 PATH 下能补齐环境，并优先用内置 Node 直启本地 Next.js（绑定 127.0.0.1）', () => {
  const aug = runtimeUtils.buildAugmentedEnv({ PATH: '/usr/bin:/bin', HOME: '/Users/test' });
  assert.ok(aug.PATH?.includes('/opt/homebrew/bin'));
  assert.ok(aug.PATH?.includes('/Users/test/Library/pnpm/bin'));

  const repoRoot = path.resolve(process.cwd(), '../..');
  const plan = runtimeUtils.resolveWebServerPlan({
    repoRoot,
    port: 3840,
    execPath: '/fake/Electron',
    env: { PATH: '/usr/bin:/bin', HOME: '/Users/test' },
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.command, '/fake/Electron');
  assert.equal(plan.env?.ELECTRON_RUN_AS_NODE, '1');
  assert.ok(plan.args?.includes('-H') && plan.args?.includes('127.0.0.1'));
  assert.ok(plan.mode === 'next-start' || plan.mode === 'next-dev');
});

test('P0-4 回归：托盘图标输出标准 PNG Buffer（非 SVG），且错误页安全转义并含重试入口', () => {
  const png = runtimeUtils.createPixelPlanetPngBuffer(36);
  // PNG 魔数 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // IHDR 宽度/高度均为 36
  assert.equal(png.readUInt32BE(16), 36);
  assert.equal(png.readUInt32BE(20), 36);
  assert.ok(png.length > 100);

  const html = runtimeUtils.buildStartupErrorHtml({
    port: 3840,
    reason: '找不到 <pnpm> & node',
    logs: 'Error: ENOENT',
  });
  assert.ok(html.includes('找不到 &lt;pnpm&gt; &amp; node'));
  assert.ok(html.includes('retryStartup'));
  assert.ok(html.includes('Error: ENOENT'));
});

test('v6.2 阶段 B：桌面端仅菜单栏偏好持久化与微缩星球边缘柔和吸附', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-desktop-prefs-'));
  try {
    const initial = runtimeUtils.loadDesktopPrefs(tmpDir);
    assert.deepEqual(initial, { hideDockIcon: false, petStyle: 'full', miniPos: null });

    runtimeUtils.saveDesktopPrefs(tmpDir, {
      hideDockIcon: true,
      petStyle: 'mini',
      miniPos: { x: 1320, y: 12 },
    });
    const reloaded = runtimeUtils.loadDesktopPrefs(tmpDir);
    assert.deepEqual(reloaded, {
      hideDockIcon: true,
      petStyle: 'mini',
      miniPos: { x: 1320, y: 12 },
    });

    const workArea = { x: 0, y: 25, width: 1440, height: 875 };
    // 靠近顶部刘海旁（距离上缘 <= 28px）且靠近右缘自动吸附
    const snappedTopRight = runtimeUtils.snapMiniOrbitPosition({
      x: 1340,
      y: 40,
      width: 84,
      height: 84,
      workArea,
    });
    assert.deepEqual(snappedTopRight, { x: 1440 - 84 - 6, y: 25 + 6 });

    // 靠近左缘自动吸附
    const snappedLeft = runtimeUtils.snapMiniOrbitPosition({
      x: 20,
      y: 300,
      width: 84,
      height: 84,
      workArea,
    });
    assert.deepEqual(snappedLeft, { x: 6, y: 300 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('桌面端微缩星球悬停扩窗四象限计算：小球屏幕物理坐标严格 0px 位移', () => {
  const workArea = { x: 0, y: 25, width: 1440, height: 875 };
  const pad = 6;
  const orbSize = 72;
  const collapsed = 84;
  const hoverW = 272;
  const hoverH = 128;

  const checkZeroDisplacement = (anchor: { x: number; y: number }, expectedSide: 'left' | 'right', expectedVAlign: 'top' | 'bottom') => {
    const layout = runtimeUtils.computeMiniHoverLayout({
      anchor,
      workArea,
      collapsedSize: collapsed,
      hoverW,
      hoverH,
    });
    assert.equal(layout.side, expectedSide);
    assert.equal(layout.vAlign, expectedVAlign);

    // 折叠态小球屏幕坐标
    const beforeLeft = anchor.x + pad;
    const beforeTop = anchor.y + pad;

    // 展开态小球屏幕坐标（side=left 时 justify-end，vAlign=bottom 时 items-end）
    const afterLeft =
      layout.side === 'left'
        ? layout.bounds.x + layout.bounds.width - pad - orbSize
        : layout.bounds.x + pad;
    const afterTop =
      layout.vAlign === 'bottom'
        ? layout.bounds.y + layout.bounds.height - pad - orbSize
        : layout.bounds.y + pad;

    assert.equal(afterLeft - beforeLeft, 0);
    assert.equal(afterTop - beforeTop, 0);
  };

  // 左上角：向右+向下展开
  checkZeroDisplacement({ x: 6, y: 31 }, 'right', 'top');
  // 右上角：向左+向下展开
  checkZeroDisplacement({ x: 1440 - 84 - 6, y: 31 }, 'left', 'top');
  // 左下角：向右+向上展开
  checkZeroDisplacement({ x: 6, y: 25 + 875 - 84 - 6 }, 'right', 'bottom');
  // 右下角：向左+向上展开
  checkZeroDisplacement({ x: 1440 - 84 - 6, y: 25 + 875 - 84 - 6 }, 'left', 'bottom');
});

test('桌面端零真空启动过渡页 buildBootSplashHtml：深靛蓝同底色、像素徽标与 XSS 安全转义', () => {
  const defaultHtml = runtimeUtils.buildBootSplashHtml();
  assert.ok(defaultHtml.includes('#13192b'));
  assert.ok(defaultHtml.includes('shape-rendering="crispEdges"'));
  assert.ok(defaultHtml.includes('灵屿'));
  assert.ok(defaultHtml.includes('LINGYU'));
  assert.ok(defaultHtml.includes('正在唤醒本地服务…'));
  assert.ok(defaultHtml.includes('prefers-reduced-motion: reduce'));

  const escapedHtml = runtimeUtils.buildBootSplashHtml({
    statusText: '<script>alert(1)</script> & 唤醒中',
  });
  assert.ok(escapedHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; 唤醒中'));
  assert.ok(!escapedHtml.includes('<script>alert(1)</script>'));
});

test('桌面端单一运行时协同：macOS 关窗退居托盘后台、同机设备身份一致、共享运行锁与信号监听及 EMFILE 异步降级', async () => {
  // macOS 非退出关窗走隐藏退居托盘，退出或非 macOS 正常关闭
  assert.equal(runtimeUtils.shouldHideStudioOnClose({ platform: 'darwin', isQuitting: false }), true);
  assert.equal(runtimeUtils.shouldHideStudioOnClose({ platform: 'darwin', isQuitting: true }), false);
  assert.equal(runtimeUtils.shouldHideStudioOnClose({ platform: 'linux', isQuitting: false }), false);

  // 桌面端与 Harness 共享完全一致的本机规范设备标识
  assert.equal(runtimeUtils.computeDesktopMachineDeviceId({}), computeStableMachineDeviceId());

  const tmpHarness = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-desktop-harness-'));
  try {
    const lock = runtimeUtils.acquireDesktopRuntimeLock(tmpHarness);
    assert.equal(lock.acquired, true);
    assert.equal(lock.owner, 'electron');
    assert.ok(fs.existsSync(path.join(tmpHarness, 'runtime.lock')));

    // 1. 注入可预测 watcher：验证仅 signals.ndjson 触发防抖回调，且重复 stop 不重复 close
    let signalCount = 0;
    let closeCount = 0;
    let capturedListener: ((eventType: string, filename: string | null) => void) | null = null;
    const fakeWatcher = Object.assign(new EventEmitter(), {
      close: () => {
        closeCount += 1;
      },
    });
    const stopWatch = runtimeUtils.watchHarnessSignalFile(
      tmpHarness,
      () => {
        signalCount += 1;
      },
      15,
      {
        watchImpl: (_dir, listener) => {
          capturedListener = listener;
          return fakeWatcher;
        },
      },
    );

    assert.ok(capturedListener);
    const emitChange = capturedListener as (eventType: string, filename: string | null) => void;
    // 无关文件不触发
    emitChange('change', 'state.json');
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(signalCount, 0);
    // signals.ndjson 连续写入折叠为一次回调
    emitChange('change', 'signals.ndjson');
    emitChange('change', 'signals.ndjson');
    await new Promise((r) => setTimeout(r, 45));
    assert.equal(signalCount, 1);

    stopWatch();
    stopWatch(); // 幂等停止，绝不重复 close
    assert.equal(closeCount, 1);

    // 2. 注入异步 watcher error（模拟 EMFILE）：绝不抛出未处理异常、安全关闭一次、可安全重复停止
    let emfileCloseCount = 0;
    const observedErrors: unknown[] = [];
    const failingWatcher = Object.assign(new EventEmitter(), {
      close: () => {
        emfileCloseCount += 1;
      },
    });
    const stopFailing = runtimeUtils.watchHarnessSignalFile(
      tmpHarness,
      () => {
        signalCount += 1;
      },
      15,
      {
        watchImpl: () => failingWatcher,
        onError: (err) => observedErrors.push(err),
      },
    );
    const emfileErr = Object.assign(new Error('EMFILE: too many open files, watch'), { code: 'EMFILE' });
    failingWatcher.emit('error', emfileErr);
    assert.equal(observedErrors.length, 1);
    assert.equal((observedErrors[0] as NodeJS.ErrnoException).code, 'EMFILE');
    assert.equal(emfileCloseCount, 1);
    stopFailing();
    stopFailing();
    assert.equal(emfileCloseCount, 1);

    // 3. 同步 fs.watch 抛出 EMFILE 时同样平稳降级
    const syncErrors: unknown[] = [];
    const stopSyncErr = runtimeUtils.watchHarnessSignalFile(
      tmpHarness,
      () => {},
      15,
      {
        watchImpl: () => {
          throw emfileErr;
        },
        onError: (err) => syncErrors.push(err),
      },
    );
    assert.equal(syncErrors.length, 1);
    stopSyncErr();

    lock.release();
    assert.equal(fs.existsSync(path.join(tmpHarness, 'runtime.lock')), false);
  } finally {
    fs.rmSync(tmpHarness, { recursive: true, force: true });
  }
});


test('recordDesktopWatcherDiagnostic：落盘严格白名单降级诊断，重复合并且无路径或堆栈泄露', () => {
  const tmpHarness = fs.mkdtempSync(path.join(os.tmpdir(), 'lingyu-desktop-diag-'));
  try {
    const evt1 = runtimeUtils.recordDesktopWatcherDiagnostic(tmpHarness, 'WATCHER_ASYNC_ERROR');
    assert.match(evt1.diagId, /^LYD-[A-Z0-9]{8}$/);
    assert.equal(evt1.stage, 'watcher_fallback');
    assert.equal(evt1.errorCode, 'WATCHER_ASYNC_ERROR');
    assert.equal(evt1.retryState, 'degraded_polling');

    // 同类降级事件重复合并且保持 diagId 稳定
    const evt2 = runtimeUtils.recordDesktopWatcherDiagnostic(tmpHarness, 'WATCHER_ASYNC_ERROR');
    assert.equal(evt2.diagId, evt1.diagId);

    const queueRaw = fs.readFileSync(path.join(tmpHarness, 'diag-queue.json'), 'utf8');
    const queue = JSON.parse(queueRaw);
    assert.equal(queue.length, 1);
    assert.equal(queueRaw.includes(tmpHarness), false);
    assert.equal(queueRaw.includes('EMFILE'), false);
  } finally {
    fs.rmSync(tmpHarness, { recursive: true, force: true });
  }
});
