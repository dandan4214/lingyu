#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(REPO_ROOT, 'apps/web');
const NEXT_BUILD_DIR = path.join(WEB_DIR, '.next-build');
const STAGE_ROOT = path.join(REPO_ROOT, '.vercel-public-dist');
const PUBLIC_OUT = path.join(STAGE_ROOT, 'public');

function copyDir(src, dst, filterFn = () => true) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, ent.name);
    const dstPath = path.join(dst, ent.name);
    if (!filterFn(srcPath, ent)) continue;
    if (ent.isDirectory()) {
      copyDir(srcPath, dstPath, filterFn);
    } else if (ent.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function main() {
  const indexHtml = path.join(NEXT_BUILD_DIR, 'server/app/index.html');
  const companionHtml = path.join(NEXT_BUILD_DIR, 'server/app/companion.html');
  const shareHtml = path.join(NEXT_BUILD_DIR, 'server/app/share.html');
  const notFoundHtml = path.join(NEXT_BUILD_DIR, 'server/app/_not-found.html');
  const staticDir = path.join(NEXT_BUILD_DIR, 'static');
  const landmarksDir = path.join(WEB_DIR, 'public/assets/landmarks');

  for (const required of [indexHtml, companionHtml, shareHtml, staticDir, landmarksDir]) {
    if (!fs.existsSync(required)) {
      throw new Error(`缺少构建产物：${required}，请先执行 LINGYU_PUBLIC_DEMO=1 pnpm build`);
    }
  }

  fs.rmSync(PUBLIC_OUT, { recursive: true, force: true });
  fs.mkdirSync(PUBLIC_OUT, { recursive: true });

  // 1. 静态预渲染页面
  fs.copyFileSync(indexHtml, path.join(PUBLIC_OUT, 'index.html'));
  fs.copyFileSync(companionHtml, path.join(PUBLIC_OUT, 'companion.html'));
  fs.copyFileSync(shareHtml, path.join(PUBLIC_OUT, 'share.html'));
  if (fs.existsSync(notFoundHtml)) {
    fs.copyFileSync(notFoundHtml, path.join(PUBLIC_OUT, '404.html'));
  }

  // 2. Next.js 静态 JS / CSS 资源
  copyDir(staticDir, path.join(PUBLIC_OUT, '_next/static'));

  // 3. 136 套奇观素材与 registry.json（严格排除未使用的 landmarks-3d 与隐藏文件）
  copyDir(
    landmarksDir,
    path.join(PUBLIC_OUT, 'assets/landmarks'),
    (_srcPath, ent) => !ent.name.startsWith('.') && ent.name !== '__pycache__',
  );
  fs.copyFileSync(path.join(WEB_DIR, 'public/assets/lingyu-icon.png'), path.join(PUBLIC_OUT, 'assets/lingyu-icon.png'));

  // 4. 校验奇观注册表完整性
  const registryPath = path.join(PUBLIC_OUT, 'assets/landmarks/registry.json');
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const landmarkCount = Array.isArray(registry.landmarks) ? registry.landmarks.length : 0;
  if (landmarkCount < 136) {
    throw new Error(`奇观注册表数量异常：${landmarkCount}（期望 136）`);
  }

  // 5. 写入 Vercel 静态路由与缓存配置
  const vercelConfig = {
    cleanUrls: true,
    outputDirectory: 'public',
    headers: [
      {
        source: '/_next/static/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/assets/landmarks/registry.json',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=60, must-revalidate' }],
      },
    ],
  };
  fs.writeFileSync(path.join(STAGE_ROOT, 'vercel.json'), `${JSON.stringify(vercelConfig, null, 2)}\n`, 'utf8');

  console.log(`✅ 公开版静态发布目录组装完成：${PUBLIC_OUT}`);
  console.log(`   - 页面：index.html, companion.html, 404.html`);
  console.log(`   - 奇观素材：${landmarkCount} 套（已校验 registry.json）`);
}

main();
