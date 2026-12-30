import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_MAC_DESKTOP_DOWNLOAD_URL,
  DESKTOP_COMPANION_PROMISE,
  DESKTOP_GROWTH_PROMPT_COPY,
  resolveDesktopGrowthPrompt,
  resolveMacDesktopDownloadUrl,
} from '../src/lib/desktopDownload.ts';

test('macOS 安装路径兼容现有发布页和环境配置', () => {
  assert.equal(resolveMacDesktopDownloadUrl(), DEFAULT_MAC_DESKTOP_DOWNLOAD_URL);
  assert.equal(resolveMacDesktopDownloadUrl('  https://example.test/lingyu.dmg  '), 'https://example.test/lingyu.dmg');
  assert.equal(DESKTOP_GROWTH_PROMPT_COPY.companionHint, DESKTOP_COMPANION_PROMISE);
});

test('第二块地块首长遇到对话时延后，跨日恢复，已连接设备与历史星球保持安静', () => {
  assert.equal(resolveDesktopGrowthPrompt(null, false, false, false), 'wait');
  assert.equal(resolveDesktopGrowthPrompt(null, true, true, false), 'pending');
  assert.equal(resolveDesktopGrowthPrompt('pending', false, true, false), 'pending');
  assert.equal(resolveDesktopGrowthPrompt('pending', false, false, false), 'show');
  assert.equal(resolveDesktopGrowthPrompt(null, true, false, true), 'handled');
  assert.equal(resolveDesktopGrowthPrompt('1', true, false, false), 'wait');
});

test('ProfileView、AccountSettingsDrawer 与 LingyuStudio 接线检查：Web 端含 macOS 下载入口，Electron 桌面端彻底隐藏', () => {
  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  const drawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AccountSettingsDrawer.tsx'),
    'utf8',
  );
  const promptSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DesktopDownloadPrompt.tsx'),
    'utf8',
  );
  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );

  // ProfileView 含 macOS 下载链接、埋点与 !isDesktopApp 门控
  assert.ok(profileSrc.includes('MAC_DESKTOP_DOWNLOAD_URL'));
  assert.ok(profileSrc.includes('下载 macOS 安装包'));
  assert.ok(profileSrc.includes("trackEvent('download_dmg_click')"));
  assert.ok(profileSrc.includes('target="_blank"'));
  assert.ok(profileSrc.includes('rel="noopener noreferrer"'));
  assert.ok(profileSrc.includes('{!isDesktopApp && ('));
  assert.ok(profileSrc.includes('data-testid="profile-mac-download-link"'));

  // AccountSettingsDrawer 含相同常驻入口与 !isDesktopApp 门控
  assert.ok(drawerSrc.includes('MAC_DESKTOP_DOWNLOAD_URL'));
  assert.ok(drawerSrc.includes('下载 macOS 安装包'));
  assert.ok(drawerSrc.includes("trackEvent('download_dmg_click')"));
  assert.ok(drawerSrc.includes('{!isDesktopApp && ('));
  assert.ok(drawerSrc.includes('data-testid="settings-mac-download-link"'));

  // DesktopDownloadPrompt 使用同源像素机器人、紧贴按钮的桌宠卖点提示、Escape 关闭、新标签外链与 0 系统 Emoji
  assert.doesNotMatch(promptSrc, /drawRobotSprite2D|CoachRobot|<canvas/);
  assert.ok(promptSrc.includes('MAC_DESKTOP_DOWNLOAD_URL'));
  assert.ok(promptSrc.includes("trackEvent('download_dmg_click')"));
  assert.ok(promptSrc.includes("e.key === 'Escape'"));
  assert.ok(promptSrc.includes('data-testid="desktop-prompt-companion-hint"'));
  assert.ok(promptSrc.includes('{copy.companionHint}'));
  const hintPos = promptSrc.indexOf('data-testid="desktop-prompt-companion-hint"');
  const linkPos = promptSrc.indexOf('data-testid="desktop-prompt-download-link"');
  assert.ok(hintPos > 0 && linkPos > hintPos, '桌宠卖点提示必须紧贴在下载按钮上方');
  assert.equal(/iOS/i.test(promptSrc), false, '不应暗示存在未提供的 iOS 原生桌宠');
  assert.equal(/\p{Extended_Pictographic}/u.test(promptSrc), false);

  // LingyuStudio 透传 isDesktopApp 到 ProfileView，并在桌面端隐藏 DesktopDownloadPrompt，且弹窗显示期间隐藏底层地皮机器人（同屏 <= 1）
  assert.ok(studioSrc.includes('isDesktopApp={isDesktopApp}'));
  assert.ok(studioSrc.includes('{!labMode && !isDesktopApp && ('));
  assert.ok(studioSrc.includes('<DesktopDownloadPrompt'));
  assert.ok(studioSrc.includes('resolveDesktopGrowthPrompt(saved, atMilestone, blocked, connected)'));
});
