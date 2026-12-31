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

export const APPLE_UNIDENTIFIED_APP_SUPPORT_URL = 'https://support.apple.com/zh-cn/102445';

export const MAC_INSTALL_GUIDE = {
  triggerLabel: 'macOS 安装教程',
  badge: 'MACOS',
  title: 'macOS 安装教程',
  subtitle: '适用于 Apple Silicon（M 系列芯片）当前内测包',
  steps: [
    {
      index: '01',
      title: '下载并拖入「应用程序」',
      detail: '在灵屿官网下载 Apple Silicon（M 系列）DMG 安装包，双击打开后，将 Lingyu 拖入「应用程序」文件夹。',
    },
    {
      index: '02',
      title: '从「应用程序」打开 Lingyu',
      detail: '在访达的「应用程序」文件夹中双击打开 Lingyu。',
    },
    {
      index: '03',
      title: '如遇「Apple 无法验证…」提示时的放行步骤',
      detail:
        '确认是从灵屿官网下载的内测包后，先点击系统弹窗里的「完成」；随后打开「系统设置 → 隐私与安全性」，向下滚动到「安全性」区域，找到关于 Lingyu 的提示并点击「仍要打开」，按系统要求验证（密码或触控 ID）后再次确认打开。',
    },
  ],
  timingNote:
    '提示：「仍要打开」选项通常仅在尝试打开后的约一小时内显示；若使用公司或学校管理的设备，管理员策略可能会隐藏该选项。',
  notarizationNote:
    '说明：仅当前未公证内测包受到系统拦截时才需按步骤 3 放行；未来正式公证版按系统正常提示打开即可。',
  appleSupportLabel: 'Apple 官方说明：在 Mac 上打开未知开发者的 App',
  appleSupportUrl: APPLE_UNIDENTIFIED_APP_SUPPORT_URL,
  closeLabel: '知道了',
} as const;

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
