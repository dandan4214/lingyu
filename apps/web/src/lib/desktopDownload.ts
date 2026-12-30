export const DEFAULT_MAC_DESKTOP_DOWNLOAD_URL =
  'https://github.com/dandan4214/lingyu/releases/latest';

export function resolveMacDesktopDownloadUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : DEFAULT_MAC_DESKTOP_DOWNLOAD_URL;
}

export const MAC_DESKTOP_DOWNLOAD_URL = resolveMacDesktopDownloadUrl(
  process.env.NEXT_PUBLIC_MAC_DMG_URL,
);

export const DESKTOP_COMPANION_PROMISE = '安装后，可以把星球摆到桌面陪伴你。';

export const DESKTOP_GROWTH_PROMPT_COPY = {
  badge: '桌面版提示',
  body: '第二块地块破土了。macOS 桌面端可以在后台记录新的用量。',
  companionHint: DESKTOP_COMPANION_PROMISE,
  downloadLabel: '下载 macOS 桌面端',
  dismissLabel: '暂不需要',
};

export function resolveDesktopGrowthPrompt(
  saved: string | null,
  reachedSecondTile: boolean,
  blocked: boolean,
  alreadyConnected: boolean,
): 'wait' | 'pending' | 'handled' | 'show' {
  if (saved === '1' || (!reachedSecondTile && saved !== 'pending')) return 'wait';
  if (blocked) return 'pending';
  return alreadyConnected ? 'handled' : 'show';
}
