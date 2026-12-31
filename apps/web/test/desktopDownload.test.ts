import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APPLE_UNIDENTIFIED_APP_SUPPORT_URL,
  DEFAULT_MAC_DESKTOP_DOWNLOAD_URL,
  DESKTOP_COMPANION_PROMISE,
  DESKTOP_GROWTH_PROMPT_COPY,
  MAC_INSTALL_GUIDE,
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

test('共用 macOS 安装教程内容符合 Apple 官方说明且四处入口全部接入', () => {
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MacInstallGuideModal.tsx'),
    'utf8',
  );
  const coachSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/FirstLaunchCoach.tsx'),
    'utf8',
  );
  const promptSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DesktopDownloadPrompt.tsx'),
    'utf8',
  );
  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  const drawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AccountSettingsDrawer.tsx'),
    'utf8',
  );

  assert.equal(MAC_INSTALL_GUIDE.triggerLabel, 'macOS 安装教程');
  assert.equal(MAC_INSTALL_GUIDE.appleSupportUrl, APPLE_UNIDENTIFIED_APP_SUPPORT_URL);
  assert.equal(APPLE_UNIDENTIFIED_APP_SUPPORT_URL, 'https://support.apple.com/zh-cn/102445');
  assert.equal(MAC_INSTALL_GUIDE.steps.length, 3);

  const combinedCopy = [
    MAC_INSTALL_GUIDE.subtitle,
    ...MAC_INSTALL_GUIDE.steps.map((s) => `${s.title} ${s.detail}`),
    MAC_INSTALL_GUIDE.timingNote,
    MAC_INSTALL_GUIDE.notarizationNote,
  ].join('\n');

  assert.ok(combinedCopy.includes('Apple Silicon'));
  assert.ok(combinedCopy.includes('应用程序'));
  assert.ok(combinedCopy.includes('Apple 无法验证'));
  assert.ok(combinedCopy.includes('完成'));
  assert.ok(combinedCopy.includes('系统设置 → 隐私与安全性'));
  assert.ok(combinedCopy.includes('仍要打开'));
  assert.ok(combinedCopy.includes('一小时内'));
  assert.ok(combinedCopy.includes('管理员'));
  assert.ok(combinedCopy.includes('公证'));
  assert.doesNotMatch(combinedCopy, /xattr|spctl|master-disable|quarantine|终端/i);

  // 弹窗规范：0 机器人、0 Emoji、Portal 挂 body、capture 阶段拦 Escape、归还焦点
  assert.doesNotMatch(modalSrc, /drawRobotSprite2D|CoachRobot|<canvas/);
  assert.equal(/\p{Extended_Pictographic}/u.test(modalSrc), false);
  assert.ok(modalSrc.includes('createPortal'));
  assert.ok(modalSrc.includes("window.addEventListener('keydown', onKeyDown, true)"));
  assert.ok(modalSrc.includes('e.stopImmediatePropagation()'));
  assert.ok(modalSrc.includes('restoreFocusTo'));

  // 四处入口均在下载按钮之后接入共用教程触发器
  const checkAfterDownload = (src: string, downloadMarker: string, guideMarker: string, label: string) => {
    const dlIdx = src.indexOf(downloadMarker);
    const guideIdx = src.indexOf(guideMarker);
    assert.ok(dlIdx > 0 && guideIdx > dlIdx, `${label} 的安装教程入口应位于下载按钮下方`);
  };
  checkAfterDownload(coachSrc, 'data-testid="coach-mac-download"', 'testId="coach-mac-install-guide"', 'FirstLaunchCoach');
  checkAfterDownload(promptSrc, 'data-testid="desktop-prompt-download-link"', 'testId="desktop-prompt-install-guide-btn"', 'DesktopDownloadPrompt');
  checkAfterDownload(profileSrc, 'data-testid="profile-mac-download-link"', 'testId="profile-mac-install-guide-btn"', 'ProfileView');
  checkAfterDownload(drawerSrc, 'data-testid="settings-mac-download-link"', 'testId="settings-mac-install-guide-btn"', 'AccountSettingsDrawer');
});
