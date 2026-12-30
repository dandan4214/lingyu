import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_MAC_DESKTOP_DOWNLOAD_URL,
  DESKTOP_COMPANION_PROMISE,
  DESKTOP_PROMPT_COPY,
  DESKTOP_PROMPT_FIRST_KEY,
  DESKTOP_PROMPT_SECOND_KEY,
  MAC_DESKTOP_DOWNLOAD_URL,
  hasShownDesktopPrompt,
  markDesktopPromptHandled,
  recordDesktopPromptVisit,
  resolveMacDesktopDownloadUrl,
  shouldTriggerFirstDesktopPrompt,
  shouldTriggerSecondDesktopPrompt,
  type StorageLike,
} from '../src/lib/desktopDownload.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('resolveMacDesktopDownloadUrl 默认指向 GitHub Releases 最新版，支持环境变量覆盖', () => {
  assert.equal(
    DEFAULT_MAC_DESKTOP_DOWNLOAD_URL,
    'https://github.com/dandan4214/lingyu/releases/latest',
  );
  assert.equal(resolveMacDesktopDownloadUrl(undefined), DEFAULT_MAC_DESKTOP_DOWNLOAD_URL);
  assert.equal(resolveMacDesktopDownloadUrl('   '), DEFAULT_MAC_DESKTOP_DOWNLOAD_URL);
  assert.equal(
    resolveMacDesktopDownloadUrl('https://cdn.example.com/Lingyu.dmg'),
    'https://cdn.example.com/Lingyu.dmg',
  );
  assert.ok(MAC_DESKTOP_DOWNLOAD_URL.startsWith('https://'));
});

test('DESKTOP_PROMPT_COPY 文案完整且严格 0 系统 Emoji', () => {
  const emojiRe = /\p{Extended_Pictographic}/u;
  assert.equal(DESKTOP_COMPANION_PROMISE, '安装后，可以把星球摆到桌面陪伴你。');
  for (const variant of ['first', 'second'] as const) {
    const copy = DESKTOP_PROMPT_COPY[variant];
    assert.equal(emojiRe.test(copy.badge), false);
    assert.equal(emojiRe.test(copy.body), false);
    assert.equal(emojiRe.test(copy.companionHint), false);
    assert.equal(emojiRe.test(copy.downloadLabel), false);
    assert.equal(emojiRe.test(copy.dismissLabel), false);
    assert.equal(copy.companionHint, DESKTOP_COMPANION_PROMISE);
  }
  assert.equal(DESKTOP_PROMPT_COPY.first.downloadLabel, '下载 macOS 桌面端');
  assert.equal(DESKTOP_PROMPT_COPY.first.dismissLabel, '先在网页逛逛');
  assert.equal(DESKTOP_PROMPT_COPY.second.downloadLabel, '下载 macOS 桌面端');
  assert.equal(DESKTOP_PROMPT_COPY.second.dismissLabel, '暂不需要');
});

test('Electron 桌面端（isDesktop = true）永不累加访问次数，也永不触发任何下载提示', () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();

  assert.equal(
    recordDesktopPromptVisit({ isDesktop: true, localStorage: local, sessionStorage: session }),
    0,
  );
  assert.equal(local.store.size, 0);
  assert.equal(session.store.size, 0);

  assert.equal(
    shouldTriggerFirstDesktopPrompt({ isDesktop: true, localStorage: local }),
    false,
  );
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: true,
      completedInitialGuide: true,
      visitCount: 2,
      localStorage: local,
    }),
    false,
  );
});

test('触点 1：首次引导/讲解完成后严格只触发 1 次，展示/关闭后永不再弹', () => {
  const local = createMemoryStorage();

  assert.equal(shouldTriggerFirstDesktopPrompt({ isDesktop: false, localStorage: local }), true);
  assert.equal(hasShownDesktopPrompt(local, 'first'), false);

  markDesktopPromptHandled(local, 'first');
  assert.equal(local.getItem(DESKTOP_PROMPT_FIRST_KEY), '1');
  assert.equal(hasShownDesktopPrompt(local, 'first'), true);
  assert.equal(shouldTriggerFirstDesktopPrompt({ isDesktop: false, localStorage: local }), false);
});

test('触点 2：同会话刷新不误累加，第二次独立进入且已完成首次引导时严格只触发 1 次，第 3 次及以后永不再触发', () => {
  const local = createMemoryStorage();

  // 第 1 次独立会话 + 同会话多次刷新
  const session1 = createMemoryStorage();
  const v1a = recordDesktopPromptVisit({ isDesktop: false, localStorage: local, sessionStorage: session1 });
  const v1b = recordDesktopPromptVisit({ isDesktop: false, localStorage: local, sessionStorage: session1 });
  assert.equal(v1a, 1);
  assert.equal(v1b, 1);
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: true,
      visitCount: v1b,
      localStorage: local,
    }),
    false,
  );

  // 第 2 次独立会话
  const session2 = createMemoryStorage();
  const v2a = recordDesktopPromptVisit({ isDesktop: false, localStorage: local, sessionStorage: session2 });
  const v2b = recordDesktopPromptVisit({ isDesktop: false, localStorage: local, sessionStorage: session2 });
  assert.equal(v2a, 2);
  assert.equal(v2b, 2);

  // 未完成首次引导前不触发
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: false,
      visitCount: v2a,
      localStorage: local,
    }),
    false,
  );

  // 已完成首次引导，第 2 次独立进入精确触发 1 次
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: true,
      visitCount: v2a,
      localStorage: local,
    }),
    true,
  );

  // 触发/关闭后立即写入 lingyu-desktop-prompt-second = '1'，同会话刷新不再弹
  markDesktopPromptHandled(local, 'second');
  assert.equal(local.getItem(DESKTOP_PROMPT_SECOND_KEY), '1');
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: true,
      visitCount: v2b,
      localStorage: local,
    }),
    false,
  );

  // 第 3 次、第 4 次独立会话永久不再触发（即使异常清除了 second key 也因 visitCount !== 2 绝不触发）
  const session3 = createMemoryStorage();
  const v3 = recordDesktopPromptVisit({ isDesktop: false, localStorage: local, sessionStorage: session3 });
  assert.equal(v3, 3);
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: true,
      visitCount: v3,
      localStorage: local,
    }),
    false,
  );

  local.removeItem?.(DESKTOP_PROMPT_SECOND_KEY);
  assert.equal(
    shouldTriggerSecondDesktopPrompt({
      isDesktop: false,
      completedInitialGuide: true,
      visitCount: v3,
      localStorage: local,
    }),
    false,
  );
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
  assert.ok(promptSrc.includes('drawRobotSprite2D'));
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
  assert.match(studioSrc, /hideTileRobot\s*=\s*Boolean\([\s\S]*?desktopPromptVariant/);
});
