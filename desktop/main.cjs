const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen, net, shell, powerMonitor } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const {
  resolveWebServerPlan,
  resolveActiveAccountSyncToken,
  createPixelPlanetPngBuffer,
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

let petWindow = null;
let studioWindow = null;
let tray = null;
let webServerProc = null;
let collectorTimer = null;
let resumeSyncTimer = null;
let alwaysOnTop = true;
let lastSyncText = '尚未同步';
let syncingNow = false;
let serverReady = false;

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

/** 内置后台静默采集器：自动扫描本机 Claude Code / Codex 日志（纯数字、零隐私上传）并同步 */
async function runSilentCollector() {
  if (!serverReady || syncingNow) return { ok: false, skipped: true };
  syncingNow = true;
  const at = new Date().toTimeString().slice(0, 5);
  let payload;
  try {
    const token = resolveActiveAccountSyncToken(REPO_ROOT, { LINGYU_DATA_DIR: DATA_DIR });
    const response = await net.fetch(`${BASE_URL}/api/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { 'x-lingyu-token': token } : {},
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || `同步失败 (${response.status})`);
    }
    const result = await response.json();
    payload = { ok: true, at, summary: `已同步 ${result.bucketsScanned} 个小时桶` };
  } catch (error) {
    payload = { ok: false, at, summary: error.message };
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

function createPetWindow() {
  if (!serverReady) return;
  // 软件主窗口与悬浮桌宠为二选一互斥关系：切入桌宠时自动隐藏主窗口
  if (studioWindow && !studioWindow.isDestroyed() && studioWindow.isVisible()) {
    studioWindow.hide();
  }
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.show();
    petWindow.focus();
    rebuildTrayMenu();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = display.workAreaSize;
  const winW = 420;
  const winH = 430;

  petWindow = new BrowserWindow({
    width: winW,
    height: winH,
    x: sw - winW - 32,
    y: sh - winH - 32,
    transparent: true,
    frame: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    alwaysOnTop,
    resizable: true,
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

  petWindow.loadURL(PET_URL);

  petWindow.on('closed', () => {
    petWindow = null;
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
      backgroundColor: '#0c101b',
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

function createStudioWindow() {
  // 软件主窗口与悬浮桌宠为二选一互斥关系：打开主窗口时自动隐藏桌宠
  if (petWindow && !petWindow.isDestroyed() && petWindow.isVisible()) {
    petWindow.hide();
  }
  if (studioWindow && !studioWindow.isDestroyed()) {
    if (serverReady && !studioWindow.webContents.getURL().startsWith(BASE_URL)) {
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
    backgroundColor: '#0c101b',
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

  studioWindow.loadURL(BASE_URL);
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
      label: '🫧 切换为悬浮桌宠',
      enabled: serverReady,
      click: () => {
        createPetWindow();
        rebuildTrayMenu();
      },
    },
    {
      label: '🧊 桌宠切为今日地皮',
      enabled: serverReady,
      click: () => {
        createPetWindow();
        petWindow?.webContents.send('lingyu:switch-mode', 'tile');
      },
    },
    {
      label: '🪐 桌宠切为 3D 星球',
      enabled: serverReady,
      click: () => {
        createPetWindow();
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

  const bootResult = await ensureWebServer();
  if (!bootResult.ok) {
    lastSyncText = '本地服务启动失败';
    rebuildTrayMenu();
    showStartupErrorWindow(bootResult);
    return bootResult;
  }

  lastSyncText = `服务就绪 (${bootResult.mode})`;
  // 主窗口与悬浮桌宠二选一：正常启动只打开软件主窗口，--pet-only 时只打开桌宠
  if (PET_ONLY) {
    createPetWindow();
  } else {
    createStudioWindow();
  }
  rebuildTrayMenu();

  if (collectorTimer) clearInterval(collectorTimer);
  setTimeout(() => void runSilentCollector(), 4000);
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

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(createDockIcon());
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
ipcMain.on('lingyu:set-size', (_ev, { w, h }) => {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setSize(Math.round(w), Math.round(h), true);
  }
});
ipcMain.handle('lingyu:sync-now', async () => runSilentCollector());
ipcMain.handle('lingyu:retry-startup', async () => bootDesktopApp());

app.on('window-all-closed', () => {
  // 保持菜单栏托盘与悬浮桌宠独立常驻
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (collectorTimer) clearInterval(collectorTimer);
  if (resumeSyncTimer) clearTimeout(resumeSyncTimer);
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
