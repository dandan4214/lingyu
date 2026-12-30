export const DEFAULT_MAC_DESKTOP_DOWNLOAD_URL =
  'https://github.com/dandan4214/lingyu/releases/latest';

export function resolveMacDesktopDownloadUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : DEFAULT_MAC_DESKTOP_DOWNLOAD_URL;
}

export const MAC_DESKTOP_DOWNLOAD_URL = resolveMacDesktopDownloadUrl(
  process.env.NEXT_PUBLIC_MAC_DMG_URL,
);

export const DESKTOP_PROMPT_FIRST_KEY = 'lingyu-desktop-prompt-first';
export const DESKTOP_PROMPT_SECOND_KEY = 'lingyu-desktop-prompt-second';
export const DESKTOP_SESSION_COUNT_KEY = 'lingyu-desktop-session-visits';
export const DESKTOP_SESSION_RECORDED_KEY = 'lingyu-desktop-session-counted';
export const DESKTOP_PROMPT_AFTER_PET_KEY = 'lingyu-desktop-prompt-after-pet';

export type DesktopPromptVariant = 'first' | 'second';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const DESKTOP_COMPANION_PROMISE = '安装后，可以把星球摆到桌面陪伴你。';

export interface DesktopPromptCopy {
  badge: string;
  body: string;
  companionHint: string;
  downloadLabel: string;
  dismissLabel: string;
}

export const DESKTOP_PROMPT_COPY: Record<DesktopPromptVariant, DesktopPromptCopy> = {
  first: {
    badge: '桌面版提示',
    body: '想每天写代码自动长出星球、还能把我放到桌面陪你？可以下载 macOS 桌面端，登录账号就能自动同步进度。',
    companionHint: DESKTOP_COMPANION_PROMISE,
    downloadLabel: '下载 macOS 桌面端',
    dismissLabel: '先在网页逛逛',
  },
  second: {
    badge: '桌面版提示',
    body: '又见面啦！用着感觉怎么样？如果想体验完整桌面版（后台自动采集 Token + 透明悬浮桌宠），可以下载 macOS 桌面安装包，登录账号即可同步进度。',
    companionHint: DESKTOP_COMPANION_PROMISE,
    downloadLabel: '下载 macOS 桌面端',
    dismissLabel: '暂不需要',
  },
};

function safeGet(storage: StorageLike | null | undefined, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: StorageLike | null | undefined, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // 忽略受限环境下的存储异常
  }
}

function parseVisitCount(raw: string | null): number {
  if (!raw) return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/**
 * 记录一次独立 Web 会话访问次数（同会话刷新不误累加）。
 * Electron 桌面端内不记录且返回 0。
 */
export function recordDesktopPromptVisit(opts: {
  isDesktop: boolean;
  localStorage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
}): number {
  if (opts.isDesktop) return 0;
  const current = parseVisitCount(safeGet(opts.localStorage, DESKTOP_SESSION_COUNT_KEY));
  if (safeGet(opts.sessionStorage, DESKTOP_SESSION_RECORDED_KEY) === '1') {
    return current > 0 ? current : 1;
  }
  const next = current + 1;
  safeSet(opts.localStorage, DESKTOP_SESSION_COUNT_KEY, String(next));
  safeSet(opts.sessionStorage, DESKTOP_SESSION_RECORDED_KEY, '1');
  return next;
}

export function hasShownDesktopPrompt(
  localStorage: StorageLike | null | undefined,
  variant: DesktopPromptVariant,
): boolean {
  const key = variant === 'first' ? DESKTOP_PROMPT_FIRST_KEY : DESKTOP_PROMPT_SECOND_KEY;
  return safeGet(localStorage, key) === '1';
}

export function markDesktopPromptHandled(
  localStorage: StorageLike | null | undefined,
  variant: DesktopPromptVariant,
): void {
  const key = variant === 'first' ? DESKTOP_PROMPT_FIRST_KEY : DESKTOP_PROMPT_SECOND_KEY;
  safeSet(localStorage, key, '1');
}

/**
 * 触点 1：首次引导/机器人讲解完成后严格只触发 1 次。
 * Electron 桌面端内永不触发。
 */
export function shouldTriggerFirstDesktopPrompt(opts: {
  isDesktop: boolean;
  localStorage?: StorageLike | null;
}): boolean {
  if (opts.isDesktop) return false;
  return !hasShownDesktopPrompt(opts.localStorage, 'first');
}

/**
 * 触点 2：第二次独立进入/登录主工作台且已完成首次引导时严格只触发 1 次，
 * 第 3 次及以后永久不再触发；Electron 桌面端内永不触发。
 */
export function shouldTriggerSecondDesktopPrompt(opts: {
  isDesktop: boolean;
  completedInitialGuide: boolean;
  visitCount: number;
  localStorage?: StorageLike | null;
}): boolean {
  if (opts.isDesktop) return false;
  if (!opts.completedInitialGuide) return false;
  if (opts.visitCount !== 2) return false;
  return !hasShownDesktopPrompt(opts.localStorage, 'second');
}
