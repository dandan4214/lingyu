const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen } = require('electron');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const PORT = Number(process.env.LINGYU_PORT || 3840);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PET_URL = `${BASE_URL}/companion?frameless=1&desktop=1`;
const PET_ONLY = process.argv.includes('--pet-only');
const REPO_ROOT = path.resolve(__dirname, '..');

let petWindow = null;
let studioWindow = null;
let tray = null;
let webServerProc = null;
let collectorTimer = null;
let alwaysOnTop = true;
let lastSyncText = '尚未同步';
let syncingNow = false;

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

async function ensureWebServer() {
  if (await pingServer(`${BASE_URL}/api/planet`)) {
    return true;
  }
  webServerProc = spawn('pnpm', ['--filter', '@lingyu/web', 'dev'], {
    cwd: REPO_ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
    detached: false,
  });

  // 最多等待 35 秒直到本地服务就绪
  for (let i = 0; i < 70; i++) {
    if (await pingServer(`${BASE_URL}/api/planet`)) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** 内置后台静默采集器：自动扫描本机 Claude Code / Codex 日志（纯数字、零隐私上传）并同步 */
function runSilentCollector() {
  return new Promise((resolve) => {
    if (syncingNow) {
      resolve({ ok: false, skipped: true });
      return;
    }
    syncingNow = true;
    const cliPath = path.join(REPO_ROOT, 'packages/collector/src/cli.ts');
    const child = spawn(
      process.execPath,
      ['--experimental-strip-types', cliPath, '--endpoint', BASE_URL],
      {
        cwd: REPO_ROOT,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let stdout = '';
    child.stdout?.on('data', (d) => {
      stdout += String(d);
    });
    child.on('close', (code) => {
      syncingNow = false;
      const nowStr = new Date().toTimeString().slice(0, 5);
      lastSyncText = code === 0 ? `已自动同步 (${nowStr})` : `同步待重试 (${nowStr})`;
      rebuildTrayMenu();
      const payload = { ok: code === 0, at: nowStr, summary: stdout.trim().split('\n').pop() || '' };
      if (studioWindow && !studioWindow.isDestroyed()) {
        studioWindow.webContents.send('lingyu:sync-done', payload);
      }
      if (petWindow && !petWindow.isDestroyed()) {
        petWindow.webContents.send('lingyu:sync-done', payload);
      }
      resolve(payload);
    });
    child.on('error', () => {
      syncingNow = false;
      resolve({ ok: false });
    });
  });
}

/** 生成一枚极简 18×18 像素星球托盘图标 */
function createTrayIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
    <circle cx="9" cy="9" r="5.5" fill="#fbbf24" stroke="#18181b" stroke-width="1.2"/>
    <ellipse cx="9" cy="9.5" rx="8" ry="2.6" fill="none" stroke="#fef08a" stroke-width="1.2" transform="rotate(-22 9 9)"/>
  </svg>`;
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
}

function createPetWindow() {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.show();
    petWindow.focus();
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

  petWindow.loadURL(PET_URL);

  petWindow.on('closed', () => {
    petWindow = null;
    rebuildTrayMenu();
  });
}

function createStudioWindow() {
  if (studioWindow && !studioWindow.isDestroyed()) {
    studioWindow.show();
    studioWindow.focus();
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
      click: () => createStudioWindow(),
    },
    {
      label: petWindow && !petWindow.isDestroyed() && petWindow.isVisible() ? '🫧 隐藏悬浮桌宠' : '🫧 唤出悬浮桌宠',
      click: () => {
        if (!petWindow || petWindow.isDestroyed()) {
          createPetWindow();
        } else if (petWindow.isVisible()) {
          petWindow.hide();
        } else {
          petWindow.show();
        }
        rebuildTrayMenu();
      },
    },
    {
      label: '🧊 桌宠切为今日地皮',
      click: () => {
        createPetWindow();
        petWindow?.webContents.send('lingyu:switch-mode', 'tile');
      },
    },
    {
      label: '🪐 桌宠切为 3D 星球',
      click: () => {
        createPetWindow();
        petWindow?.webContents.send('lingyu:switch-mode', 'planet');
      },
    },
    { type: 'separator' },
    {
      label: '🔄 立即静默采集本机 AI Token',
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

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(createTrayIcon());
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip('灵屿 · Token 像素星球桌面客户端');
  rebuildTrayMenu();
  tray.on('click', () => {
    if (!petWindow || petWindow.isDestroyed()) {
      createPetWindow();
    } else if (petWindow.isVisible()) {
      petWindow.focus();
    } else {
      petWindow.show();
    }
  });

  await ensureWebServer();

  // 一体化启动：默认同时打开「完整主窗口」与「透明悬浮桌宠」；--pet-only 模式仅唤出悬浮桌宠
  if (!PET_ONLY) {
    createStudioWindow();
  }
  createPetWindow();
  rebuildTrayMenu();

  // 启动 4 秒后自动执行首次静默采集，之后每 3 分钟自动静默同步一次
  setTimeout(() => void runSilentCollector(), 4000);
  collectorTimer = setInterval(() => void runSilentCollector(), 3 * 60 * 1000);
});

app.on('activate', () => {
  // 点击 macOS Dock 图标时重新唤出主窗口
  createStudioWindow();
});

ipcMain.on('lingyu:open-studio', () => createStudioWindow());
ipcMain.on('lingyu:show-pet', () => {
  createPetWindow();
  rebuildTrayMenu();
});
ipcMain.on('lingyu:hide-pet', () => {
  petWindow?.hide();
  rebuildTrayMenu();
});
ipcMain.on('lingyu:toggle-pet', () => {
  if (!petWindow || petWindow.isDestroyed()) {
    createPetWindow();
  } else if (petWindow.isVisible()) {
    petWindow.hide();
  } else {
    petWindow.show();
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

app.on('window-all-closed', () => {
  // 保持菜单栏托盘与悬浮桌宠独立常驻
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (collectorTimer) clearInterval(collectorTimer);
  if (webServerProc && !webServerProc.killed) {
    try {
      webServerProc.kill();
    } catch {
      // ignore
    }
  }
});
