const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen } = require('electron');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const PORT = Number(process.env.LINGYU_PORT || 3840);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PET_URL = `${BASE_URL}/companion?frameless=1&desktop=1`;

let petWindow = null;
let studioWindow = null;
let tray = null;
let webServerProc = null;
let alwaysOnTop = true;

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
  const repoRoot = path.resolve(__dirname, '..');
  webServerProc = spawn('pnpm', ['--filter', '@lingyu/web', 'dev'], {
    cwd: repoRoot,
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

/** 生成一枚极简 18×18 像素星球托盘图标（无需外部 PNG 依赖） */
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
  const winW = 430;
  const winH = 440;

  petWindow = new BrowserWindow({
    width: winW,
    height: winH,
    x: sw - winW - 36,
    y: sh - winH - 36,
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

  // 允许在 macOS 所有桌面空间悬浮陪伴
  if (process.platform === 'darwin') {
    petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    petWindow.setAlwaysOnTop(alwaysOnTop, 'floating');
  }

  petWindow.loadURL(PET_URL);

  petWindow.on('closed', () => {
    petWindow = null;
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
  });
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: '🪐 灵屿 · 像素星球桌宠', enabled: false },
    { type: 'separator' },
    {
      label: '🧊 切换为今日地皮',
      click: () => {
        createPetWindow();
        petWindow?.webContents.send('lingyu:switch-mode', 'tile');
      },
    },
    {
      label: '🪐 切换为 3D 星球',
      click: () => {
        createPetWindow();
        petWindow?.webContents.send('lingyu:switch-mode', 'planet');
      },
    },
    { type: 'separator' },
    {
      label: '📌 始终置顶悬浮',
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
      label: '👁️ 显示 / 隐藏桌宠',
      click: () => {
        if (!petWindow || petWindow.isDestroyed()) {
          createPetWindow();
        } else if (petWindow.isVisible()) {
          petWindow.hide();
        } else {
          petWindow.show();
        }
      },
    },
    {
      label: '🖥️ 打开灵屿完整客户端',
      click: () => createStudioWindow(),
    },
    { type: 'separator' },
    {
      label: '❌ 退出灵屿桌宠',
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
  tray.setToolTip('灵屿 · Token 像素星球桌宠');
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
  createPetWindow();
});

ipcMain.on('lingyu:open-studio', () => createStudioWindow());
ipcMain.on('lingyu:hide-pet', () => petWindow?.hide());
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

app.on('window-all-closed', () => {
  // 保持托盘常驻，除非用户显式退出
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (webServerProc && !webServerProc.killed) {
    try {
      webServerProc.kill();
    } catch {
      // ignore
    }
  }
});
