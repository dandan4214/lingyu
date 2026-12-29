const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

/**
 * 为从 Finder / Dock / 开机自启拉起的 GUI 进程补齐常见 Node / pnpm 路径
 */
function buildAugmentedEnv(baseEnv = process.env) {
  const home = baseEnv.HOME || os.homedir();
  const sep = path.delimiter;
  const current = (baseEnv.PATH || '').split(sep).filter(Boolean);
  const extras = [
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
    '/usr/local/bin',
    '/usr/local/sbin',
    path.join(home, 'Library/pnpm/bin'),
    path.join(home, 'Library/pnpm'),
    path.join(home, '.local/share/pnpm'),
    path.join(home, '.volta/bin'),
    path.join(home, '.fnm/current/bin'),
    path.join(home, '.asdf/shims'),
    path.join(home, '.mise/shims'),
    path.join(home, '.local/bin'),
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
  ];

  // 兼容 nvm 安装的 node 版本（按目录名降序取最新）
  const nvmDir = path.join(home, '.nvm/versions/node');
  try {
    if (fs.existsSync(nvmDir)) {
      const versions = fs.readdirSync(nvmDir).sort().reverse();
      for (const v of versions.slice(0, 3)) {
        extras.push(path.join(nvmDir, v, 'bin'));
      }
    }
  } catch {
    // ignore unreadable nvm dir
  }

  const seen = new Set();
  const merged = [];
  for (const dir of [...current, ...extras]) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    merged.push(dir);
  }
  return {
    ...baseEnv,
    PATH: merged.join(sep),
  };
}

function resolveExecutableInPath(binName, envPath) {
  if (!envPath) return null;
  for (const dir of envPath.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binName);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // continue
    }
  }
  return null;
}

/**
 * 解析本地 Web 服务启动计划：
 * 1. 优先用 Electron 内置 Node (ELECTRON_RUN_AS_NODE=1) 直启本地 Next.js 二进制，完全不依赖外部 shell PATH/pnpm
 * 2. 若已存在 .next-build/BUILD_ID 则优先走 next start（启动快、内存低），否则走 next dev
 * 3. 绑定 127.0.0.1 避免暴露局域网
 */
function resolveWebServerPlan({
  repoRoot,
  port = 3840,
  execPath = process.execPath,
  env = process.env,
  forceDev = env.LINGYU_FORCE_DEV === '1',
  standaloneDir,
}) {
  if (standaloneDir) {
    const server = path.join(standaloneDir, 'server.js');
    if (!fs.existsSync(server)) return { ok: false, reason: '安装包缺少内置 Web 服务。' };
    const { NODE_OPTIONS, NODE_PATH, ...runtimeEnv } = env;
    return {
      ok: true,
      mode: 'standalone',
      command: execPath,
      args: [server],
      cwd: standaloneDir,
      env: {
        ...runtimeEnv,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        HOSTNAME: '127.0.0.1',
        PORT: String(port),
      },
    };
  }

  const augEnv = buildAugmentedEnv(env);
  const webDir = path.join(repoRoot, 'apps/web');
  const nextCandidates = [
    path.join(webDir, 'node_modules/next/dist/bin/next'),
    path.join(repoRoot, 'node_modules/next/dist/bin/next'),
  ];
  const nextBin = nextCandidates.find((p) => fs.existsSync(p));

  if (nextBin) {
    const prodBuildId = path.join(webDir, '.next-build/BUILD_ID');
    const useProd = !forceDev && fs.existsSync(prodBuildId);
    return {
      ok: true,
      mode: useProd ? 'next-start' : 'next-dev',
      command: execPath,
      args: [nextBin, useProd ? 'start' : 'dev', '-H', '127.0.0.1', '-p', String(port)],
      cwd: webDir,
      env: {
        ...augEnv,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(port),
        ...(useProd ? { NEXT_DIST_DIR: '.next-build', NODE_ENV: 'production' } : {}),
      },
    };
  }

  const pnpmBin = resolveExecutableInPath('pnpm', augEnv.PATH);
  if (pnpmBin) {
    return {
      ok: true,
      mode: 'pnpm-dev',
      command: pnpmBin,
      args: ['--filter', '@lingyu/web', 'dev', '--', '-H', '127.0.0.1', '-p', String(port)],
      cwd: repoRoot,
      env: {
        ...augEnv,
        PORT: String(port),
      },
    };
  }

  return {
    ok: false,
    reason: '未找到本地 Next.js 服务入口（apps/web/node_modules/next）或 pnpm，请先在项目目录执行 pnpm install。',
  };
}

// ===== 纯 Node.js 标准 PNG 编码（解决 Electron nativeImage 不支持 SVG 的问题） =====
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * 生成一枚清晰锐利的 Retina (@2x) 像素星球 RGBA PNG Buffer（默认 36×36，在 macOS 菜单栏以 18×18pt 显示）
 */
function createPixelPlanetPngBuffer(size = 36) {
  const w = Math.min(size, 64);
  const h = w;
  const rgba = Buffer.alloc(w * h * 4, 0);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const r = w * 0.305;
  const cosA = Math.cos((22 * Math.PI) / 180);
  const sinA = Math.sin((22 * Math.PI) / 180);
  const ringRx = w * 0.45;
  const ringRy = w * 0.145;

  const put = (x, y, red, green, blue, alpha = 255) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = (y * w + x) * 4;
    rgba[idx] = red;
    rgba[idx + 1] = green;
    rgba[idx + 2] = blue;
    rgba[idx + 3] = alpha;
  };

  // 1. 先绘制星环后半弧（位于星球后方）
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const rx = dx * cosA - dy * sinA;
      const ry = dx * sinA + dy * cosA;
      const ell = (rx * rx) / (ringRx * ringRx) + (ry * ry) / (ringRy * ringRy);
      if (ry < 0 && ell >= 0.62 && ell <= 1.15) {
        put(x, y, 190, 151, 102, 225);
      }
    }
  }

  // 2. 绘制像素星球球体（带左上高光与右下阴影 + 1px 深色轮廓）
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= r + 1.35) {
        if (dist > r - 0.1) {
          put(x, y, 55, 42, 86, 255);
        } else {
          // 柔和三段像素明暗
          const shade = (dx * 0.6 + dy * 0.8) / r;
          if (shade < -0.35) {
            put(x, y, 174, 155, 226, 255); // 高光
          } else if (shade < 0.35) {
            put(x, y, 116, 96, 179, 255); // 金黄主色
          } else {
            put(x, y, 74, 61, 128, 255); // 暖琥珀暗部
          }
          // 等距地皮的顶面和侧面用同一颗金色亮块表现。
          const plotX = dx + r * 0.18;
          const plotY = dy + r * 0.36;
          if (Math.abs(plotX) + Math.abs(plotY) * 2 < r * 0.55) {
            put(x, y, 255, 230, 163);
          } else if (Math.abs(plotX) + Math.abs(plotY - r * 0.14) * 2 < r * 0.55) {
            put(x, y, 194, 139, 101);
          }
        }
      }
    }
  }

  // 3. 绘制星环前半弧（穿过星球前方）
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const rx = dx * cosA - dy * sinA;
      const ry = dx * sinA + dy * cosA;
      const ell = (rx * rx) / (ringRx * ringRx) + (ry * ry) / (ringRy * ringRy);
      if (ry >= 0 && ell >= 0.65 && ell <= 1.12) {
        put(x, y, 255, 218, 143, 255);
      }
    }
  }

  // 每行前面加 1 字节 PNG filter type (0 = None)
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size, 0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const source = (Math.floor(y * h / size) * w + Math.floor(x * w / size)) * 4;
      rgba.copy(raw, y * stride + 1 + x * 4, source, source + 4);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBootSplashHtml({ statusText = '正在唤醒本地服务…' } = {}) {
  const safeStatus = escapeHtml(statusText);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>灵屿 · 正在启动</title>
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: #13192b;
    color: #f3ecda;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
    user-select: none;
    overflow: hidden;
  }
  .root {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 40px 24px;
    -webkit-app-region: drag;
  }
  .spacer { height: 32px; }
  .center {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .emblem {
    width: 144px;
    height: 144px;
    image-rendering: pixelated;
    animation: lyBootFloat 2.4s steps(4) infinite;
  }
  .beam {
    animation: lyBootPulse 1.4s steps(2) infinite;
  }
  .brand {
    margin-top: 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .brand-zh {
    font-size: 24px;
    font-weight: 700;
    letter-spacing: 0.42em;
    padding-left: 0.42em;
    color: #f5efe0;
  }
  .brand-en {
    font-size: 11px;
    letter-spacing: 0.34em;
    padding-left: 0.34em;
    color: #8fa3c7;
  }
  .footer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding-bottom: 8px;
  }
  .bar-track {
    width: 160px;
    height: 4px;
    background: #202a46;
    box-shadow: 0 0 0 1px #0a0f1d;
    overflow: hidden;
    position: relative;
  }
  .bar-fill {
    width: 48px;
    height: 100%;
    background: #f3b749;
    animation: lyBootSlide 1.5s steps(8) infinite;
  }
  .status {
    margin: 0;
    font-size: 12px;
    letter-spacing: 0.04em;
    color: #9eb0cf;
  }
  @keyframes lyBootFloat {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-2px); }
  }
  @keyframes lyBootPulse {
    0%, 100% { opacity: 0.55; }
    50% { opacity: 1; }
  }
  @keyframes lyBootSlide {
    0% { transform: translateX(-48px); }
    100% { transform: translateX(160px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .emblem, .beam, .bar-fill { animation: none !important; }
    .bar-fill { width: 64px; transform: none; }
  }
</style>
</head>
<body>
  <main class="root" role="status" aria-live="polite">
    <div class="spacer" aria-hidden="true"></div>
    <div class="center">
      <svg class="emblem" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">
        <rect width="32" height="32" fill="#13192b" />
        <!-- 淡紫弯月与星芒 -->
        <rect x="5" y="5" width="2" height="1" fill="#d5bfff" />
        <rect x="4" y="6" width="2" height="3" fill="#d5bfff" />
        <rect x="5" y="9" width="2" height="1" fill="#d5bfff" />
        <rect x="10" y="4" width="1" height="1" fill="#fff2ba" />
        <rect x="25" y="6" width="1" height="3" fill="#fff2ba" />
        <rect x="24" y="7" width="3" height="1" fill="#fff2ba" />
        <rect x="6" y="25" width="1" height="1" fill="#9bf3ff" />
        <rect x="25" y="25" width="1" height="1" fill="#fff2ba" />
        <!-- 星环后弧 -->
        <rect x="21" y="14" width="5" height="1" fill="#f3b749" />
        <rect x="25" y="15" width="2" height="2" fill="#b87222" />
        <!-- 蓝绿像素小星球 -->
        <rect x="11" y="13" width="10" height="14" fill="#090e1c" />
        <rect x="9" y="15" width="14" height="10" fill="#090e1c" />
        <rect x="11" y="14" width="10" height="12" fill="#2287e6" />
        <rect x="10" y="16" width="12" height="8" fill="#2287e6" />
        <rect x="10" y="16" width="6" height="6" fill="#7cd4ff" />
        <rect x="16" y="21" width="6" height="4" fill="#124c9e" />
        <rect x="12" y="14" width="7" height="2" fill="#7ee898" />
        <rect x="14" y="16" width="3" height="1" fill="#3bc270" />
        <rect x="19" y="18" width="3" height="2" fill="#3bc270" />
        <rect x="11" y="23" width="3" height="2" fill="#3bc270" />
        <rect x="11" y="18" width="1" height="1" fill="#f5fbff" />
        <!-- 星环前弧 -->
        <rect x="5" y="21" width="4" height="2" fill="#f3b749" />
        <rect x="9" y="20" width="5" height="2" fill="#ffefaa" />
        <rect x="14" y="19" width="5" height="2" fill="#f3b749" />
        <rect x="19" y="18" width="5" height="1" fill="#ffefaa" />
        <rect x="23" y="16" width="3" height="2" fill="#f3b749" />
        <!-- 红顶白身像素灯塔 -->
        <rect x="13" y="7" width="6" height="6" fill="#090e1c" />
        <rect x="12" y="6" width="8" height="2" fill="#e43d3d" />
        <rect x="14" y="5" width="4" height="1" fill="#e43d3d" />
        <rect x="14" y="8" width="4" height="4" fill="#fbf6ec" />
        <rect x="17" y="8" width="1" height="4" fill="#8ed6f6" />
        <rect x="14" y="10" width="4" height="1" fill="#e43d3d" />
        <rect x="15" y="8" width="2" height="1" fill="#ffe57f" />
        <rect class="beam" x="19" y="8" width="3" height="1" fill="#ffd86b" />
      </svg>
      <div class="brand">
        <span class="brand-zh">灵屿</span>
        <span class="brand-en">LINGYU</span>
      </div>
    </div>
    <div class="footer">
      <div class="bar-track" aria-hidden="true">
        <div class="bar-fill"></div>
      </div>
      <p class="status">${safeStatus}</p>
    </div>
  </main>
</body>
</html>`;
}

function buildStartupErrorHtml({ port = 3840, reason = '本地渲染服务启动超时', logs = '' }) {
  const safeReason = escapeHtml(reason);
  const safeLogs = escapeHtml(logs || '（无额外错误日志）');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>灵屿 · 启动诊断</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #0c101b; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; box-sizing: border-box; }
  .card { max-width: 560px; width: 100%; background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 18px; padding: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  h1 { margin: 0 0 8px; font-size: 18px; color: #fbbf24; }
  p { margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: #cbd5e1; }
  pre { margin: 0 0 18px; padding: 12px; border-radius: 10px; background: #090d16; border: 1px solid rgba(148,163,184,0.18); font-size: 11px; line-height: 1.5; color: #fca5a5; max-height: 180px; overflow: auto; white-space: pre-wrap; word-break: break-all; }
  .actions { display: flex; gap: 10px; }
  button { cursor: pointer; border: none; border-radius: 999px; padding: 8px 16px; font-size: 12px; font-weight: 600; }
  .primary { background: #fbbf24; color: #18181b; }
  .ghost { background: rgba(148, 163, 184, 0.18); color: #e2e8f0; }
</style>
</head>
<body>
  <div class="card">
    <h1>🪐 灵屿本地服务未能就绪（端口 ${Number(port)}）</h1>
    <p>${safeReason}</p>
    <pre>${safeLogs}</pre>
    <div class="actions">
      <button class="primary" onclick="window.lingyuDesktop && window.lingyuDesktop.retryStartup && window.lingyuDesktop.retryStartup()">🔄 重新尝试启动</button>
      <button class="ghost" onclick="window.lingyuDesktop && window.lingyuDesktop.quitApp && window.lingyuDesktop.quitApp()">退出客户端</button>
    </div>
  </div>
</body>
</html>`;
}

/**
 * 彻底结束子进程及其派生进程组，防止 next-server 变成孤儿继续占用 3840 端口
 */
function terminateProcessTree(child) {
  if (!child || !child.pid) return;
  const pid = child.pid;
  const tryKill = (targetPid, signal) => {
    try {
      process.kill(targetPid, signal);
      return true;
    } catch {
      return false;
    }
  };

  if (process.platform !== 'win32') {
    // detached: true 时 pid 即进程组 leader，负 pid 可一次性杀掉整棵进程树
    if (!tryKill(-pid, 'SIGTERM')) {
      tryKill(pid, 'SIGTERM');
    }
    const timer = setTimeout(() => {
      tryKill(-pid, 'SIGKILL') || tryKill(pid, 'SIGKILL');
    }, 1200);
    if (typeof timer.unref === 'function') timer.unref();
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

/**
 * 读取本地 .lingyu-data/accounts.json 中当前激活账号的同步令牌，使桌宠后台采集自动联动当前切换的账号
 */
function resolveActiveAccountSyncToken(repoRoot, env = process.env) {
  const dataDir = env.LINGYU_DATA_DIR || path.join(repoRoot, '.lingyu-data');
  const accountsPath = path.join(dataDir, 'accounts.json');
  try {
    if (!fs.existsSync(accountsPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(accountsPath, 'utf8'));
    const list = Array.isArray(parsed?.accounts) ? parsed.accounts : [];
    const activeId = typeof parsed?.activeAccountId === 'string' ? parsed.activeAccountId : 'default';
    const target = list.find((a) => a && a.id === activeId) || list.find((a) => a && a.id === 'default') || list[0];
    return typeof target?.syncToken === 'string' && target.syncToken.trim() ? target.syncToken.trim() : null;
  } catch {
    return null;
  }
}

/**
 * 读取桌面端用户偏好（隐藏 Dock 图标、桌宠形态、微缩星球停靠坐标）
 */
function loadDesktopPrefs(dataDir) {
  const defaults = {
    hideDockIcon: false,
    petStyle: 'full',
    miniPos: null,
  };
  if (!dataDir) return defaults;
  const prefsPath = path.join(dataDir, 'desktop-prefs.json');
  try {
    if (!fs.existsSync(prefsPath)) return defaults;
    const parsed = JSON.parse(fs.readFileSync(prefsPath, 'utf8'));
    const petStyle = parsed?.petStyle === 'mini' ? 'mini' : 'full';
    const hideDockIcon = Boolean(parsed?.hideDockIcon);
    const rawPos = parsed?.miniPos;
    const miniPos =
      rawPos && Number.isFinite(rawPos.x) && Number.isFinite(rawPos.y)
        ? { x: Math.round(rawPos.x), y: Math.round(rawPos.y) }
        : null;
    return { hideDockIcon, petStyle, miniPos };
  } catch {
    return defaults;
  }
}

/**
 * 原子持久化桌面端用户偏好
 */
function saveDesktopPrefs(dataDir, prefs) {
  if (!dataDir) return;
  const prefsPath = path.join(dataDir, 'desktop-prefs.json');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmpPath = `${prefsPath}.${process.pid}.tmp`;
    const payload = {
      hideDockIcon: Boolean(prefs?.hideDockIcon),
      petStyle: prefs?.petStyle === 'mini' ? 'mini' : 'full',
      miniPos:
        prefs?.miniPos && Number.isFinite(prefs.miniPos.x) && Number.isFinite(prefs.miniPos.y)
          ? { x: Math.round(prefs.miniPos.x), y: Math.round(prefs.miniPos.y) }
          : null,
    };
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, prefsPath);
  } catch {
    // ignore fs write failure on read-only paths
  }
}

/**
 * 微缩自转星球边缘柔和吸附：靠近屏幕上缘（刘海旁）或左右边缘 threshold px 内时自动贴边
 */
function snapMiniOrbitPosition({ x, y, width, height, workArea, threshold = 28, margin = 6 }) {
  const minX = workArea.x + margin;
  const maxX = Math.max(minX, workArea.x + workArea.width - width - margin);
  const minY = workArea.y + margin;
  const maxY = Math.max(minY, workArea.y + workArea.height - height - margin);

  let nextX = Math.min(maxX, Math.max(minX, Math.round(x)));
  let nextY = Math.min(maxY, Math.max(minY, Math.round(y)));

  if (nextX - minX <= threshold) nextX = minX;
  else if (maxX - nextX <= threshold) nextX = maxX;

  if (nextY - minY <= threshold) nextY = minY;

  return { x: nextX, y: nextY };
}

/**
 * 计算微缩星球悬停展开时的窗口边界与对齐方向，确保小球在屏幕上的物理坐标 0px 位移：
 * - side === 'right'：向右扩宽且 x 不变，渲染端 justify-start
 * - side === 'left'：向左平移 hoverW - collapsedSize 并扩宽，渲染端 justify-end
 * - vAlign === 'top'：向下扩高且 y 不变，渲染端 items-start
 * - vAlign === 'bottom'：向上平移 hoverH - collapsedSize 并扩高，渲染端 items-end
 */
function computeMiniHoverLayout({
  anchor,
  workArea,
  collapsedSize = 84,
  hoverW = 272,
  hoverH = 128,
}) {
  const ax = Math.round(anchor.x);
  const ay = Math.round(anchor.y);
  const side = ax + hoverW > workArea.x + workArea.width ? 'left' : 'right';
  const vAlign = ay + hoverH > workArea.y + workArea.height ? 'bottom' : 'top';
  const x = side === 'left' ? ax - (hoverW - collapsedSize) : ax;
  const y = vAlign === 'bottom' ? ay - (hoverH - collapsedSize) : ay;
  return {
    side,
    vAlign,
    bounds: {
      x: Math.round(x),
      y: Math.round(y),
      width: hoverW,
      height: hoverH,
    },
  };
}

/**
 * 与 packages/collector 及星球码完全一致的本机规范设备标识（machine:<12hex>）
 */
function computeDesktopMachineDeviceId(env = process.env) {
  const explicit = typeof env.LINGYU_DEVICE_ID === 'string' ? env.LINGYU_DEVICE_ID.trim() : '';
  if (explicit) {
    const cleaned = explicit.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 48);
    if (cleaned.length >= 4) return cleaned;
  }
  const raw = [os.hostname(), os.homedir(), os.platform(), os.arch()].join('|');
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
  return `machine:${hash}`;
}

function resolveDesktopHarnessHome(env = process.env) {
  if (typeof env.LINGYU_HARNESS_HOME === 'string' && env.LINGYU_HARNESS_HOME.trim()) {
    return path.resolve(env.LINGYU_HARNESS_HOME.trim());
  }
  return path.join(env.HOME || os.homedir(), '.lingyu-harness');
}

function shouldHideStudioOnClose({ platform = process.platform, isQuitting = false } = {}) {
  return platform === 'darwin' && !isQuitting;
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

/**
 * 与 Harness CLI/daemon 共享的单一本机采集运行时互斥锁（runtime.lock）
 */
function acquireDesktopRuntimeLock(harnessHome) {
  const lockFile = path.join(harnessHome, 'runtime.lock');
  try {
    fs.mkdirSync(harnessHome, { recursive: true, mode: 0o700 });
    if (fs.existsSync(lockFile)) {
      const existing = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
      if (existing && typeof existing.pid === 'number' && existing.pid !== process.pid && isPidAlive(existing.pid)) {
        return { acquired: false, owner: existing.owner || null, pid: existing.pid, touch: () => {}, release: () => {} };
      }
    }
  } catch {
    // ignore corrupt lock file
  }

  const token = crypto.randomBytes(6).toString('hex');
  const startedAt = new Date().toISOString();
  const writeLock = () => {
    try {
      fs.mkdirSync(harnessHome, { recursive: true, mode: 0o700 });
      const tmp = `${lockFile}.${process.pid}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ pid: process.pid, owner: 'electron', token, startedAt, heartbeatAt: new Date().toISOString() }, null, 2) + '\n',
        { encoding: 'utf8', mode: 0o600 },
      );
      fs.renameSync(tmp, lockFile);
    } catch {
      // ignore lock write failure
    }
  };
  writeLock();

  const release = () => {
    try {
      if (!fs.existsSync(lockFile)) return;
      const cur = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
      if (cur && cur.token === token) fs.unlinkSync(lockFile);
    } catch {
      // ignore cleanup errors
    }
  };

  return { acquired: true, owner: 'electron', pid: process.pid, touch: writeLock, release };
}

/**
 * 监听本地 Harness 信号文件 signals.ndjson（宿主钩子写入后立刻防抖触发单一本机采集运行时）
 * - 同时捕获同步异常与异步 watcher 'error' 事件（如 EMFILE），安全关闭释放且不重复 close；
 * - 监听降级后不影响 Electron 原有定时采集与唤醒补采循环。
 */
function watchHarnessSignalFile(harnessHome, onSignal, debounceMs = 1500, options = {}) {
  let closed = false;
  let timer = null;
  let watcher = null;
  const watchImpl = typeof options?.watchImpl === 'function' ? options.watchImpl : fs.watch;
  const onError = typeof options?.onError === 'function' ? options.onError : null;

  const clearDebounceTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const closeWatcherOnce = () => {
    if (!watcher) return;
    const target = watcher;
    watcher = null;
    try {
      target.close();
    } catch {
      // ignore close error
    }
  };

  const notifyErrorSafely = (err, kind) => {
    if (!onError) return;
    try {
      onError(err, kind);
    } catch {
      // ignore observer errors
    }
  };

  try {
    fs.mkdirSync(harnessHome, { recursive: true, mode: 0o700 });
    const resolvedHome = fs.realpathSync(harnessHome);
    const created = watchImpl(resolvedHome, (_eventType, filename) => {
      if (closed) return;
      if (filename && filename !== 'signals.ndjson') return;
      clearDebounceTimer();
      timer = setTimeout(() => {
        timer = null;
        if (!closed) onSignal();
      }, debounceMs);
    });
    watcher = created;
    if (created && typeof created.on === 'function') {
      created.on('error', (err) => {
        clearDebounceTimer();
        closeWatcherOnce();
        notifyErrorSafely(err, 'async');
      });
    }
  } catch (err) {
    clearDebounceTimer();
    closeWatcherOnce();
    notifyErrorSafely(err, 'init');
  }

  return () => {
    if (closed) return;
    closed = true;
    clearDebounceTimer();
    closeWatcherOnce();
  };
}

/**
 * 为桌面端生成严格白名单的 watcher 降级结构化诊断并写入有限本地队列（不含路径/原始报错/堆栈）
 */
function recordDesktopWatcherDiagnostic(harnessHome, errorCode = 'WATCHER_ASYNC_ERROR') {
  const safeCode = errorCode === 'WATCHER_INIT_ERROR' ? 'WATCHER_INIT_ERROR' : 'WATCHER_ASYNC_ERROR';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  const event = {
    diagId: `LYD-${suffix}`,
    incidentKey: `watcher_fallback:host_signal:${safeCode}:desktop`,
    eventKind: 'degraded',
    stage: 'watcher_fallback',
    targetEndpoint: 'host_signal',
    errorCode: safeCode,
    compatVersion: '0.2.0',
    hostCategory: 'desktop',
    serverResponseCategory: 'none',
    retryState: 'degraded_polling',
    retryCount: 0,
    occurredAt: new Date().toISOString(),
  };

  try {
    if (harnessHome) {
      fs.mkdirSync(harnessHome, { recursive: true, mode: 0o700 });
      const queuePath = path.join(harnessHome, 'diag-queue.json');
      let existing = [];
      if (fs.existsSync(queuePath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
          if (Array.isArray(parsed)) existing = parsed;
        } catch {
          existing = [];
        }
      }
      const idx = existing.findIndex(
        (item) => item && item.incidentKey === event.incidentKey && item.eventKind === 'degraded',
      );
      if (idx >= 0) {
        event.diagId = existing[idx].diagId || event.diagId;
        existing[idx] = event;
      } else {
        existing.push(event);
      }
      const bounded = existing.slice(-50);
      const tmp = `${queuePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(bounded, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, queuePath);
    }
  } catch {
    // 诊断落盘失败绝不影响轮询降级
  }
  return event;
}

module.exports = {
  buildAugmentedEnv,
  resolveExecutableInPath,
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
};
