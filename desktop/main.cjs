const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen, net, shell, powerMonitor } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const {
  resolveWebServerPlan,
  resolveActiveAccountSyncToken,
  loadDesktopPrefs,
  saveDesktopPrefs,
  snapMiniOrbitPosition,
  computeMiniHoverLayout,
  computeDesktopMachineDeviceId,
  resolveDesktopHarnessHome,
  shouldHideStudioOnClose,
  acquireDesktopRuntimeLock,
  watchHarnessSignalFile,
  recordDesktopWatcherDiagnostic,
  createPixelPlanetPngBuffer,
  buildBootSplashHtml,
  buildStartupErrorHtml,
  terminateProcessTree,
} = require('./runtime-utils.cjs');

function loadPackagedCloudDefaults() {
  if (!app.isPackaged || process.env.LINGYU_LOCAL_ONLY === '1') return {};
  try {
    const file = path.join(process.resourcesPath, 'cloud-defaults.json');
    if (!fs.existsSync(file)) return {};
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const out = {};
    if (typeof parsed.LINGYU_SUPABASE_URL === 'string' && parsed.LINGYU_SUPABASE_URL.trim()) {
      out.LINGYU_SUPABASE_URL = parsed.LINGYU_SUPABASE_URL.trim();
    }
    if (typeof parsed.LINGYU_SUPABASE_PUBLISHABLE_KEY === 'string' && parsed.LINGYU_SUPABASE_PUBLISHABLE_KEY.trim()) {
      out.LINGYU_SUPABASE_PUBLISHABLE_KEY = parsed.LINGYU_SUPABASE_PUBLISHABLE_KEY.trim();
    }
    return out;
  } catch {
    return {};
  }
}

const PORT = Number(process.env.LINGYU_PORT || (app.isPackaged ? 3841 : 3840));
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PET_URL = `${BASE_URL}/companion?frameless=1&desktop=1`;
const PET_ONLY = process.argv.includes('--pet-only');
const REPO_ROOT = path.resolve(__dirname, '..');

const DATA_DIR = process.env.LINGYU_DATA_DIR || (app.isPackaged
  ? path.join(app.getPath('userData'), 'data')
  : path.join(REPO_ROOT, '.lingyu-data'));
const HARNESS_HOME = resolveDesktopHarnessHome(process.env);
const DESKTOP_DEVICE_ID = computeDesktopMachineDeviceId(process.env);

const FULL_PET_W = 420;
const FULL_PET_H = 430;
const MINI_COLLAPSED_SIZE = 84;
const MINI_HOVER_W = 272;
const MINI_HOVER_H = 128;

let petWindow = null;
let studioWindow = null;
let tray = null;
let webServerProc = null;
let collectorTimer = null;
let resumeSyncTimer = null;
let runtimeLockHandle = null;
let stopSignalWatcher = null;
let isQuitting = false;
let alwaysOnTop = true;
let lastSyncText = '尚未同步';
let syncingNow = false;
let serverReady = false;
let watcherDegraded = false;
let watcherDiagId = null;
let lastDiagId = null;
let lastErrorCode = null;
let desktopPrefs = loadDesktopPrefs(DATA_DIR);
let miniAnchorPos = null;
let miniHovered = false;
let miniTooltipSide = 'right';
let miniDragState = null;

function applyDockVisibility(hide) {
  desktopPrefs = { ...desktopPrefs, hideDockIcon: Boolean(hide) };
  saveDesktopPrefs(DATA_DIR, desktopPrefs);
  if (process.platform === 'darwin' && app.dock) {
    if (desktopPrefs.hideDockIcon) {
      app.dock.hide();
    } else {
      void app.dock.show();
    }
  }
  rebuildTrayMenu();
}

function getDefaultMiniAnchor() {
  const workArea = screen.getPrimaryDisplay().workArea;
  if (desktopPrefs.miniPos) {
    return snapMiniOrbitPosition({
      x: desktopPrefs.miniPos.x,
      y: desktopPrefs.miniPos.y,
      width: MINI_COLLAPSED_SIZE,
      height: MINI_COLLAPSED_SIZE,
      workArea,
    });
  }
  return {
    x: workArea.x + workArea.width - MINI_COLLAPSED_SIZE - 24,
    y: workArea.y + 8,
  };
}

function syncMiniTooltipLayout(anchor) {
  const display = screen.getDisplayMatching({
    x: anchor.x,
    y: anchor.y,
    width: MINI_COLLAPSED_SIZE,
    height: MINI_COLLAPSED_SIZE,
  });
  const layout = computeMiniHoverLayout({
    anchor,
    workArea: display.workArea,
    collapsedSize: MINI_COLLAPSED_SIZE,
    hoverW: MINI_HOVER_W,
    hoverH: MINI_HOVER_H,
  });
  miniTooltipSide = layout.side;
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send('lingyu:mini-tooltip-side', layout.side);
    petWindow.webContents.send('lingyu:mini-tooltip-layout', {
      side: layout.side,
      vAlign: layout.vAlign,
    });
  }
  return layout;
}

function applyPetWindowStyle(style) {
  const nextStyle = style === 'mini' ? 'mini' : 'full';
  desktopPrefs = { ...desktopPrefs, petStyle: nextStyle };
  saveDesktopPrefs(DATA_DIR, desktopPrefs);
  miniHovered = false;
  miniDragState = null;

  if (!petWindow || petWindow.isDestroyed()) {
    rebuildTrayMenu();
    return;
  }

  const workArea = screen.getPrimaryDisplay().workArea;
  if (nextStyle === 'mini') {
    miniAnchorPos = miniAnchorPos ?? getDefaultMiniAnchor();
    petWindow.setResizable(false);
    if (typeof petWindow.setFocusable === 'function') petWindow.setFocusable(false);
    petWindow.setBounds(
      {
        x: miniAnchorPos.x,
        y: miniAnchorPos.y,
        width: MINI_COLLAPSED_SIZE,
        height: MINI_COLLAPSED_SIZE,
      },
      false,
    );
    syncMiniTooltipLayout(miniAnchorPos);
  } else {
    petWindow.setResizable(true);
    if (typeof petWindow.setFocusable === 'function') petWindow.setFocusable(true);
    petWindow.setBounds(
      {
        x: workArea.x + workArea.width - FULL_PET_W - 32,
        y: workArea.y + workArea.height - FULL_PET_H - 32,
        width: FULL_PET_W,
        height: FULL_PET_H,
      },
      false,
    );
  }

  petWindow.webContents.send('lingyu:pet-style', nextStyle);
  rebuildTrayMenu();
}

function applyMiniHover(hovered) {
  if (!petWindow || petWindow.isDestroyed() || desktopPrefs.petStyle !== 'mini' || miniDragState) {
    return;
  }
  const nextHovered = Boolean(hovered);
  if (nextHovered === miniHovered) return;
  miniHovered = nextHovered;

  const anchor = miniAnchorPos ?? getDefaultMiniAnchor();
  miniAnchorPos = anchor;

  if (miniHovered) {
    const layout = syncMiniTooltipLayout(anchor);
    petWindow.setBounds(layout.bounds, false);
  } else {
    petWindow.setBounds(
      {
        x: Math.round(anchor.x),
        y: Math.round(anchor.y),
        width: MINI_COLLAPSED_SIZE,
        height: MINI_COLLAPSED_SIZE,
      },
      false,
    );
  }
}

function pingServer(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function stopManagedWebServer() {
  serverReady = false;
  if (!webServerProc) return;
  const proc = webServerProc;
  webServerProc = null;
  terminateProcessTree(proc);
}

async function ensureWebServer() {
  if (app.isPackaged && await pingServer(BASE_URL)) {
    return { ok: false, reason: '本地服务端口已被占用。', logs: '' };
  }
  if (!app.isPackaged && await pingServer(`${BASE_URL}/api/planet`)) {
    serverReady = true;
    return { ok: true, mode: 'external' };
  }

  stopManagedWebServer();

  const plan = resolveWebServerPlan({
    repoRoot: REPO_ROOT,
    port: PORT,
    execPath: process.execPath,
    env: { ...loadPackagedCloudDefaults(), ...process.env, LINGYU_DATA_DIR: DATA_DIR },
    standaloneDir: app.isPackaged ? path.join(process.resourcesPath, 'web', 'apps', 'web') : undefined,
  });

  if (!plan.ok) {
    serverReady = false;
    return { ok: false, reason: plan.reason, logs: '' };
  }

  let spawnErr = null;
  let earlyExitCode = null;
  const logChunks = [];
  const pushLog = (chunk) => {
    const text = String(chunk || '');
    if (!text) return;
    logChunks.push(text);
    if (logChunks.length > 40) logChunks.shift();
  };

  try {
    webServerProc = spawn(plan.command, plan.args, {
      cwd: plan.cwd,
      env: plan.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      // POSIX 下新建独立进程组，退出时通过 -pid 整组清理，绝不遗留孤儿 next 子进程
      detached: process.platform !== 'win32',
    });
  } catch (err) {
    serverReady = false;
    return {
      ok: false,
      reason: `无法拉起本地服务进程（${plan.mode}）：${err instanceof Error ? err.message : String(err)}`,
      logs: '',
    };
  }

  const procRef = webServerProc;
  procRef.stdout?.on('data', pushLog);
  procRef.stderr?.on('data', pushLog);
  procRef.on('error', (err) => {
    spawnErr = err;
    pushLog(`\n[spawn error] ${err.message}\n`);
  });
  procRef.on('exit', (code, signal) => {
    earlyExitCode = code ?? (signal ? -1 : 0);
    if (webServerProc === procRef) {
      webServerProc = null;
      if (serverReady) {
        serverReady = false;
        lastSyncText = '本地服务已中断，点击重连';
        rebuildTrayMenu();
      }
    }
  });

  // 最多等待 35 秒直到本地服务就绪；若进程异常提前退出或 spawn 失败则立刻中止等待
  for (let i = 0; i < 70; i++) {
    if (spawnErr) {
      serverReady = false;
      return {
        ok: false,
        reason: `启动本地服务失败（${plan.mode}）：${spawnErr.message}`,
        logs: logChunks.join('').slice(-2000),
      };
    }
    if (earlyExitCode !== null) {
      serverReady = false;
      return {
        ok: false,
        reason: `本地服务进程异常退出（mode=${plan.mode}, exit=${earlyExitCode}）`,
        logs: logChunks.join('').slice(-2000),
      };
    }
    if (await pingServer(`${BASE_URL}/api/planet`)) {
      serverReady = true;
      return { ok: true, mode: plan.mode };
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  stopManagedWebServer();
  serverReady = false;
  return {
    ok: false,
    reason: `等待本地服务就绪超时（35 秒，mode=${plan.mode}，端口 ${PORT}）`,
    logs: logChunks.join('').slice(-2000),
  };
}

/**
 * 若当前桌面端已登录云端账号且本机 Harness 尚未持有设备级 usage:write 凭证，则自动完成一次静默设备授权（无需用户进终端贴命令）
 */
async function ensureDesktopDeviceBindingOnce({ force = false } = {}) {
  const bindingFile = path.join(HARNESS_HOME, 'binding.json');
  if (!force) {
    try {
      if (fs.existsSync(bindingFile)) {
        const existing = JSON.parse(fs.readFileSync(bindingFile, 'utf8'));
        if (existing && existing.authMode === 'device' && existing.refreshToken && existing.deviceId === DESKTOP_DEVICE_ID) {
          return { ok: true, skipped: true };
        }
      }
    } catch {
      // ignore corrupt binding file
    }
  }
  try {
    const res = await net.fetch(`${BASE_URL}/api/collector/devices`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'issue',
        deviceId: DESKTOP_DEVICE_ID,
        deviceLabel: (os.hostname() || 'Lingyu Desktop').slice(0, 64),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      return { ok: false, error: errBody?.error || `HTTP ${res.status}`, diagId: errBody?.diagId || null };
    }
    const issued = await res.json().catch(() => null);
    if (!issued || !issued.accessToken || !issued.refreshToken) {
      return { ok: false, error: '未收到有效设备凭证', diagId: null };
    }
    fs.mkdirSync(HARNESS_HOME, { recursive: true, mode: 0o700 });
    const tmp = `${bindingFile}.${process.pid}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify(
        {
          version: 2,
          authMode: 'device',
          endpoint: BASE_URL,
          deviceId: issued.deviceId || DESKTOP_DEVICE_ID,
          deviceLabel: issued.deviceLabel || os.hostname(),
          syncToken: issued.accessToken,
          accessToken: issued.accessToken,
          accessExpiresAt: issued.accessExpiresAt || null,
          refreshToken: issued.refreshToken,
          refreshExpiresAt: issued.refreshExpiresAt || null,
          bindingLogicalDate: issued.bindingLogicalDate || null,
          accountZone: issued.accountZone || null,
          scope: 'usage:write',
          boundAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
      { encoding: 'utf8', mode: 0o600 },
    );
    fs.renameSync(tmp, bindingFile);
    return { ok: true };
  } catch {
    // 本地离线模式或未登录时静默跳过，绝不清空待传队列
    return { ok: false, error: '当前离线或尚未登录', diagId: null };
  }
}

/** 非阻塞补报桌面端 watcher 等结构化诊断（失败绝不递归或阻塞采集） */
async function reportDesktopDiagnosticSafely(event) {
  if (!serverReady || !event) return;
  try {
    await net.fetch(`${BASE_URL}/api/collector/diagnostics`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: DESKTOP_DEVICE_ID,
        events: [event],
      }),
      signal: AbortSignal.timeout(6_000),
    });
  } catch {
    // 静默忽略，已保存在本地有限队列中
  }
}

/** 内置后台静默采集器：作为本机单一采集运行时，响应宿主 Hook 信号与定时增量扫描（纯数字、零隐私上传） */
async function runSilentCollector() {
  if (!serverReady || syncingNow) return { ok: false, skipped: true };
  syncingNow = true;
  if (runtimeLockHandle && runtimeLockHandle.acquired) runtimeLockHandle.touch();
  const at = new Date().toTimeString().slice(0, 5);
  let payload;
  try {
    await ensureDesktopDeviceBindingOnce();
    const token = resolveActiveAccountSyncToken(REPO_ROOT, { LINGYU_DATA_DIR: DATA_DIR });
    const response = await net.fetch(`${BASE_URL}/api/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { 'x-lingyu-token': token } : {},
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      lastDiagId = typeof result.diagId === 'string' ? result.diagId : null;
      lastErrorCode = typeof result.code === 'string' ? result.code : `HTTP_${response.status}`;
      payload = {
        ok: false,
        at,
        status: response.status,
        code: result.code || null,
        diagId: lastDiagId,
        queuedPending: false,
        summary: response.status === 401 || response.status === 403 ? '采集授权已失效，请重新授权' : '同步暂未完成，请稍后重试',
      };
    } else {
      const result = await response.json();
      lastDiagId = typeof result.diagId === 'string' ? result.diagId : null;
      lastErrorCode = typeof result.diagErrorCode === 'string' ? result.diagErrorCode : null;
      payload = {
        ok: true,
        at,
        status: 200,
        diagId: lastDiagId,
        summary: `已同步 ${result.bucketsScanned} 个小时桶`,
      };
    }
  } catch {
    lastErrorCode = 'UPLOAD_NETWORK_ERROR';
    payload = {
      ok: false,
      at,
      status: 0,
      code: 'UPLOAD_NETWORK_ERROR',
      diagId: lastDiagId,
      queuedPending: false,
      summary: '暂时无法连接同步服务，稍后自动重试',
    };
  } finally {
    syncingNow = false;
  }
  lastSyncText = payload.ok ? `已自动同步 (${at})` : payload.summary;
  rebuildTrayMenu();
  for (const window of [studioWindow, petWindow]) {
    if (window && !window.isDestroyed()) window.webContents.send('lingyu:sync-done', payload);
  }
  return payload;
}

/** 生成真实 PNG 格式像素星球托盘图标（修复 nativeImage 不支持 SVG 导致托盘图标隐身的问题） */
function createTrayIcon() {
  const icon = createDockIcon();
  const pngBuf = icon.resize({ width: 36, height: 36, quality: 'best' }).toPNG();
  return nativeImage.createFromBuffer(pngBuf, { width: 36, height: 36, scaleFactor: 2 });
}

function createDockIcon() {
  const webDir = app.isPackaged
    ? path.join(process.resourcesPath, 'web', 'apps', 'web')
    : path.join(REPO_ROOT, 'apps', 'web');
  const icon = nativeImage.createFromPath(path.join(webDir, 'public', 'assets', 'lingyu-icon.png'));
  return icon.isEmpty() ? nativeImage.createFromBuffer(createPixelPlanetPngBuffer(128)) : icon;
}

function createPetWindow(requestedStyle, coach = false) {
  if (!serverReady) return;
  const targetStyle = requestedStyle === 'mini' || requestedStyle === 'full'
    ? requestedStyle
    : desktopPrefs.petStyle;
  if (requestedStyle) {
    desktopPrefs = { ...desktopPrefs, petStyle: targetStyle };
    saveDesktopPrefs(DATA_DIR, desktopPrefs);
  }
  // 软件主窗口与悬浮桌宠为二选一互斥关系：切入桌宠时自动隐藏主窗口
  if (studioWindow && !studioWindow.isDestroyed() && studioWindow.isVisible()) {
    studioWindow.hide();
  }
  if (petWindow && !petWindow.isDestroyed()) {
    applyPetWindowStyle(targetStyle);
    if (coach) petWindow.webContents.send('lingyu:pet-coach');
    if (targetStyle === 'mini') {
      petWindow.showInactive();
    } else {
      petWindow.show();
      petWindow.focus();
    }
    rebuildTrayMenu();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const workArea = display.workArea;
  const isMini = targetStyle === 'mini';
  if (isMini) {
    miniAnchorPos = getDefaultMiniAnchor();
  }
  const winW = isMini ? MINI_COLLAPSED_SIZE : FULL_PET_W;
  const winH = isMini ? MINI_COLLAPSED_SIZE : FULL_PET_H;
  const winX = isMini ? miniAnchorPos.x : workArea.x + workArea.width - FULL_PET_W - 32;
  const winY = isMini ? miniAnchorPos.y : workArea.y + workArea.height - FULL_PET_H - 32;

  petWindow = new BrowserWindow({
    width: winW,
    height: winH,
    x: winX,
    y: winY,
    transparent: true,
    frame: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    alwaysOnTop,
    focusable: !isMini,
    resizable: !isMini,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.platform === 'darwin') {
    petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    petWindow.setAlwaysOnTop(alwaysOnTop, 'floating');
  }

  petWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && !validatedURL.startsWith(BASE_URL)) return;
    void handleRendererLoadFailure('pet');
  });

  petWindow.webContents.on('did-finish-load', () => {
    if (desktopPrefs.petStyle === 'mini') {
      miniAnchorPos = miniAnchorPos ?? getDefaultMiniAnchor();
      syncMiniTooltipLayout(miniAnchorPos);
    }
  });

  petWindow.loadURL(`${PET_URL}&petStyle=${targetStyle}${coach ? '&coach=1' : ''}`);

  petWindow.on('closed', () => {
    petWindow = null;
    miniHovered = false;
    miniDragState = null;
    rebuildTrayMenu();
  });
}

function showStartupErrorWindow(bootResult) {
  const html = buildStartupErrorHtml({
    port: PORT,
    reason: bootResult.reason,
    logs: bootResult.logs,
  });
  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

  if (!studioWindow || studioWindow.isDestroyed()) {
    studioWindow = new BrowserWindow({
      width: 680,
      height: 520,
      minWidth: 520,
      minHeight: 400,
      title: '灵屿 · 启动诊断',
      backgroundColor: '#13192b',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    studioWindow.on('closed', () => {
      studioWindow = null;
      rebuildTrayMenu();
    });
  }
  studioWindow.loadURL(dataUrl);
  studioWindow.show();
  studioWindow.focus();
}

let lastAutoRecoverAt = 0;
async function handleRendererLoadFailure(source) {
  const alive = await pingServer(`${BASE_URL}/api/planet`);
  if (alive) {
    // 端口实际存活，避免白屏停留在空文档，延时轻重载一次
    const targetWin = source === 'pet' ? petWindow : studioWindow;
    const targetUrl = source === 'pet' ? PET_URL : BASE_URL;
    if (targetWin && !targetWin.isDestroyed()) {
      setTimeout(() => {
        if (!targetWin.isDestroyed()) targetWin.loadURL(targetUrl);
      }, 400);
    }
    return;
  }

  serverReady = false;
  lastSyncText = '本地服务已中断，正在重连…';
  rebuildTrayMenu();

  const now = Date.now();
  if (now - lastAutoRecoverAt < 10_000) {
    if (source === 'studio') {
      showStartupErrorWindow({
        port: PORT,
        reason: `本地服务连接中断（端口 ${PORT} 无响应），请点击重试或重启灵屿。`,
        logs: '',
      });
    }
    return;
  }
  lastAutoRecoverAt = now;
  await bootDesktopApp();
}

function createStudioWindow(options = {}) {
  const { bootSplash = false } = options;
  // 软件主窗口与悬浮桌宠为二选一互斥关系：打开主窗口时自动隐藏桌宠
  if (petWindow && !petWindow.isDestroyed() && petWindow.isVisible()) {
    petWindow.hide();
  }
  if (studioWindow && !studioWindow.isDestroyed()) {
    if (bootSplash && !serverReady) {
      const splashHtml = buildBootSplashHtml({ statusText: '正在唤醒本地服务…' });
      studioWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
    } else if (serverReady && !studioWindow.webContents.getURL().startsWith(BASE_URL)) {
      studioWindow.loadURL(BASE_URL);
    }
    studioWindow.show();
    studioWindow.focus();
    rebuildTrayMenu();
    return;
  }

  studioWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: '灵屿 · 2.5D 像素星球',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#13192b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  studioWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && !validatedURL.startsWith(BASE_URL)) return;
    void handleRendererLoadFailure('studio');
  });

  if (bootSplash && !serverReady) {
    const splashHtml = buildBootSplashHtml({ statusText: '正在唤醒本地服务…' });
    studioWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
  } else {
    studioWindow.loadURL(BASE_URL);
  }
  // macOS 支持关窗退居菜单栏后台常驻，继续承载单一本机采集运行时与宿主 Hook 信号
  studioWindow.on('close', (event) => {
    if (shouldHideStudioOnClose({ platform: process.platform, isQuitting })) {
      event.preventDefault();
      studioWindow?.hide();
      rebuildTrayMenu();
    }
  });
  studioWindow.on('closed', () => {
    studioWindow = null;
    rebuildTrayMenu();
  });
}

function rebuildTrayMenu() {
  if (!tray) return;
  const loginSettings = app.getLoginItemSettings ? app.getLoginItemSettings() : { openAtLogin: false };
  const menu = Menu.buildFromTemplate([
    { label: `🪐 灵屿 · ${lastSyncText}`, enabled: false },
    { type: 'separator' },
    {
      label: '🖥️ 打开灵屿主窗口',
      click: () => {
        if (serverReady) createStudioWindow();
        else void bootDesktopApp();
      },
    },
    {
      label: '🪐 微缩自转星球挂件（Mini Orbit）',
      type: 'checkbox',
      checked: desktopPrefs.petStyle === 'mini' && Boolean(petWindow && !petWindow.isDestroyed() && petWindow.isVisible()),
      enabled: serverReady,
      click: () => {
        createPetWindow('mini');
        rebuildTrayMenu();
      },
    },
    {
      label: '🫧 切换为完整悬浮桌宠',
      enabled: serverReady,
      click: () => {
        createPetWindow('full');
        rebuildTrayMenu();
      },
    },
    {
      label: '🧊 桌宠切为今日地块',
      enabled: serverReady,
      click: () => {
        createPetWindow('full');
        petWindow?.webContents.send('lingyu:switch-mode', 'tile');
      },
    },
    {
      label: '🌍 桌宠切为 3D 星球',
      enabled: serverReady,
      click: () => {
        createPetWindow('full');
        petWindow?.webContents.send('lingyu:switch-mode', 'planet');
      },
    },
    { type: 'separator' },
    {
      label: '🔄 立即静默采集本机 AI Token',
      enabled: serverReady,
      click: () => void runSilentCollector(),
    },
    {
      label: '🫥 隐藏 Dock 图标（仅常驻菜单栏）',
      type: 'checkbox',
      checked: desktopPrefs.hideDockIcon,
      enabled: process.platform === 'darwin',
      click: (item) => {
        applyDockVisibility(item.checked);
      },
    },
    {
      label: '📌 桌宠始终置顶悬浮',
      type: 'checkbox',
      checked: alwaysOnTop,
      click: (item) => {
        alwaysOnTop = item.checked;
        if (petWindow && !petWindow.isDestroyed()) {
          petWindow.setAlwaysOnTop(alwaysOnTop, 'floating');
        }
      },
    },
    {
      label: '🚀 开机自动启动灵屿',
      type: 'checkbox',
      checked: Boolean(loginSettings.openAtLogin),
      click: (item) => {
        try {
          app.setLoginItemSettings({ openAtLogin: item.checked });
        } catch {
          // ignore on unsupported env
        }
      },
    },
    { type: 'separator' },
    {
      label: '❌ 退出灵屿客户端',
      click: () => app.quit(),
    },
  ]);
  tray.setContextMenu(menu);
}

let bootPromise = null;
function bootDesktopApp() {
  bootPromise ??= startDesktopApp().finally(() => { bootPromise = null; });
  return bootPromise;
}

async function startDesktopApp() {
  lastSyncText = '正在启动本地服务…';
  rebuildTrayMenu();

  // 正常启动（非 --pet-only）先即刻打开深靛蓝同底色像素启动过渡窗口，消除双击后干等 1~2 秒的无窗口真空感
  if (!PET_ONLY) {
    createStudioWindow({ bootSplash: true });
  }

  const bootResult = await ensureWebServer();
  if (!bootResult.ok) {
    lastSyncText = '本地服务启动失败';
    rebuildTrayMenu();
    showStartupErrorWindow(bootResult);
    return bootResult;
  }

  lastSyncText = `服务就绪 (${bootResult.mode})`;
  // 主窗口与悬浮桌宠二选一：正常启动交接至本地 Web 服务，--pet-only 时只打开桌宠
  if (PET_ONLY) {
    createPetWindow();
  } else {
    createStudioWindow();
  }
  rebuildTrayMenu();

  if (collectorTimer) clearInterval(collectorTimer);
  // 抢占单一本机采集运行时锁并监听宿主 Hook 信号文件（与独立 CLI daemon 互斥）
  if (!runtimeLockHandle) {
    runtimeLockHandle = acquireDesktopRuntimeLock(HARNESS_HOME);
  }
  if (!stopSignalWatcher) {
    stopSignalWatcher = watchHarnessSignalFile(
      HARNESS_HOME,
      () => {
        if (serverReady) void runSilentCollector();
      },
      1500,
      {
        onError: (_err, kind) => {
          watcherDegraded = true;
          const evt = recordDesktopWatcherDiagnostic(
            HARNESS_HOME,
            kind === 'init' ? 'WATCHER_INIT_ERROR' : 'WATCHER_ASYNC_ERROR',
          );
          watcherDiagId = evt.diagId;
          void reportDesktopDiagnosticSafely(evt);
        },
      },
    );
  }
  // 首次后台静默采集延后至 30 秒，避免与启动画面期间前端 /api/sync 并发撞车
  setTimeout(() => void runSilentCollector(), 30_000);
  collectorTimer = setInterval(() => void runSilentCollector(), 3 * 60 * 1000);
  return bootResult;
}

function scheduleResumeSync() {
  if (!serverReady) return;
  if (resumeSyncTimer) clearTimeout(resumeSyncTimer);
  // 休眠或锁屏唤醒后延迟 5 秒自动补采一次，无需干等 3 分钟定时周期
  resumeSyncTimer = setTimeout(() => {
    resumeSyncTimer = null;
    void runSilentCollector();
  }, 5000);
}

// 除显式设置 LINGYU_ALLOW_MULTI_INSTANCE=1（多实例测试）外，默认启用单实例锁防止多进程抢端口
const allowMultiInstance = process.env.LINGYU_ALLOW_MULTI_INSTANCE === '1';
if (!allowMultiInstance && !app.requestSingleInstanceLock()) {
  app.quit();
}

app.on('second-instance', () => {
  if (!serverReady) {
    void bootDesktopApp();
    return;
  }
  createStudioWindow();
  if (studioWindow && !studioWindow.isDestroyed()) {
    if (studioWindow.isMinimized()) studioWindow.restore();
    studioWindow.show();
    studioWindow.focus();
  }
});

app.on('web-contents-created', (_event, contents) => {
  function openExternal(url) {
    if (url.startsWith('https://')) void shell.openExternal(url).catch(() => {});
  }
  contents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (url.startsWith('data:text/html')) return;
    if (new URL(url).origin === BASE_URL) return;
    event.preventDefault();
    openExternal(url);
  });
});

// 允许桌面客户端无需用户手势即可在启动页 0.0s 立即播放背景音乐
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(async () => {
  desktopPrefs = loadDesktopPrefs(DATA_DIR);
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(createDockIcon());
    if (desktopPrefs.hideDockIcon) {
      app.dock.hide();
    }
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip('灵屿 · Token 像素星球桌面客户端');
  rebuildTrayMenu();
  tray.on('click', () => {
    if (!serverReady) {
      void bootDesktopApp();
      return;
    }
    if (!petWindow || petWindow.isDestroyed()) {
      createPetWindow();
    } else if (petWindow.isVisible()) {
      petWindow.focus();
    } else {
      petWindow.show();
    }
  });

  powerMonitor.on('resume', scheduleResumeSync);
  powerMonitor.on('unlock-screen', scheduleResumeSync);

  await bootDesktopApp();
});

app.on('activate', () => {
  if (serverReady) createStudioWindow();
  else void bootDesktopApp();
});

ipcMain.on('lingyu:open-studio', () => {
  if (serverReady) createStudioWindow();
  else void bootDesktopApp();
});
ipcMain.on('lingyu:show-pet', () => {
  createPetWindow();
  rebuildTrayMenu();
});
ipcMain.on('lingyu:hide-pet', () => {
  petWindow?.hide();
  rebuildTrayMenu();
});
ipcMain.on('lingyu:open-pet-coach', () => createPetWindow(undefined, true));
ipcMain.on('lingyu:toggle-pet', () => {
  if (!serverReady) return;
  if (petWindow && !petWindow.isDestroyed() && petWindow.isVisible()) {
    createStudioWindow();
  } else {
    createPetWindow();
  }
  rebuildTrayMenu();
});
ipcMain.on('lingyu:quit', () => app.quit());
ipcMain.on('lingyu:set-always-on-top', (_ev, flag) => {
  alwaysOnTop = Boolean(flag);
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setAlwaysOnTop(alwaysOnTop, 'floating');
  }
  rebuildTrayMenu();
});
ipcMain.on('lingyu:set-hide-dock-icon', (_ev, flag) => {
  applyDockVisibility(Boolean(flag));
});
ipcMain.on('lingyu:set-pet-style', (_ev, style) => {
  if (!serverReady) return;
  if (!petWindow || petWindow.isDestroyed()) {
    createPetWindow(style);
  } else {
    applyPetWindowStyle(style);
  }
});
ipcMain.on('lingyu:set-mini-hover', (_ev, hovered) => {
  applyMiniHover(Boolean(hovered));
});
ipcMain.on('lingyu:mini-drag-start', () => {
  if (!petWindow || petWindow.isDestroyed() || desktopPrefs.petStyle !== 'mini') return;
  const cursor = screen.getCursorScreenPoint();
  const anchor = miniAnchorPos ?? getDefaultMiniAnchor();
  miniAnchorPos = anchor;
  miniHovered = false;
  petWindow.setBounds(
    { x: Math.round(anchor.x), y: Math.round(anchor.y), width: MINI_COLLAPSED_SIZE, height: MINI_COLLAPSED_SIZE },
    false,
  );
  miniDragState = {
    startCursorX: cursor.x,
    startCursorY: cursor.y,
    startWinX: anchor.x,
    startWinY: anchor.y,
  };
});
ipcMain.on('lingyu:mini-drag-move', () => {
  if (!petWindow || petWindow.isDestroyed() || !miniDragState) return;
  const cursor = screen.getCursorScreenPoint();
  const nextX = Math.round(miniDragState.startWinX + (cursor.x - miniDragState.startCursorX));
  const nextY = Math.round(miniDragState.startWinY + (cursor.y - miniDragState.startCursorY));
  miniAnchorPos = { x: nextX, y: nextY };
  petWindow.setPosition(nextX, nextY, false);
});
ipcMain.on('lingyu:mini-drag-end', () => {
  if (!petWindow || petWindow.isDestroyed() || !miniDragState) {
    miniDragState = null;
    return;
  }
  const anchor = miniAnchorPos ?? getDefaultMiniAnchor();
  const display = screen.getDisplayMatching({
    x: anchor.x,
    y: anchor.y,
    width: MINI_COLLAPSED_SIZE,
    height: MINI_COLLAPSED_SIZE,
  });
  const snapped = snapMiniOrbitPosition({
    x: anchor.x,
    y: anchor.y,
    width: MINI_COLLAPSED_SIZE,
    height: MINI_COLLAPSED_SIZE,
    workArea: display.workArea,
  });
  miniAnchorPos = snapped;
  miniDragState = null;
  desktopPrefs = { ...desktopPrefs, miniPos: snapped };
  saveDesktopPrefs(DATA_DIR, desktopPrefs);
  petWindow.setPosition(snapped.x, snapped.y, false);
  syncMiniTooltipLayout(snapped);
});
ipcMain.on('lingyu:set-size', (_ev, { w, h }) => {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setSize(Math.round(w), Math.round(h), true);
  }
});
ipcMain.handle('lingyu:sync-now', async () => runSilentCollector());
ipcMain.handle('lingyu:reauthorize-device', async () => ensureDesktopDeviceBindingOnce({ force: true }));
ipcMain.handle('lingyu:retry-startup', async () => bootDesktopApp());
ipcMain.handle('lingyu:runtime-status', async () => ({
  runtimeActive: Boolean(serverReady),
  owner: 'electron',
  deviceId: DESKTOP_DEVICE_ID,
  trayBackgroundSupported: process.platform === 'darwin',
  lastSyncText,
  watcherDegraded,
  watcherDiagId,
  lastDiagId,
  lastErrorCode,
}));

app.on('window-all-closed', () => {
  // 保持菜单栏托盘与悬浮桌宠独立常驻
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (collectorTimer) clearInterval(collectorTimer);
  if (resumeSyncTimer) clearTimeout(resumeSyncTimer);
  if (stopSignalWatcher) {
    stopSignalWatcher();
    stopSignalWatcher = null;
  }
  if (runtimeLockHandle) {
    runtimeLockHandle.release();
    runtimeLockHandle = null;
  }
  stopManagedWebServer();
});

app.on('will-quit', () => {
  stopManagedWebServer();
});

process.on('SIGINT', () => {
  stopManagedWebServer();
  app.quit();
});

process.on('SIGTERM', () => {
  stopManagedWebServer();
  app.quit();
});
