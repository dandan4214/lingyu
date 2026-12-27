export const UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js';
export const DEFAULT_UMAMI_WEBSITE_ID = '0261849e-9069-418c-8c48-b84fa58d278f';
export const PUBLIC_ANALYTICS_HOSTS = [
  'lingyu.dandantv.site',
  'lingyu-pi.vercel.app',
] as const;
export const UMAMI_DATA_DOMAINS = PUBLIC_ANALYTICS_HOSTS.join(',');

export interface AnalyticsEventMap {
  demo_grow_click: undefined;
  adoption_complete: { mode: 'demo' | 'real' };
  share_action: { action: 'copy_link' | 'save_poster' };
  sound_toggle: { enabled: boolean };
  download_dmg_click: undefined;
  sponsor_expand: undefined;
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

interface UmamiTracker {
  track: (event: string, data?: Record<string, string | number | boolean>) => void;
}

interface AnalyticsWindowLike {
  location?: { hostname?: string };
  lingyuDesktop?: { isDesktop?: boolean };
  umami?: UmamiTracker;
}

export function resolveUmamiWebsiteId(raw?: string | null): string | null {
  if (raw == null) return DEFAULT_UMAMI_WEBSITE_ID;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_UMAMI_WEBSITE_ID;
  if (trimmed.toLowerCase() === 'off') return null;
  return trimmed;
}

export function isPublicAnalyticsHost(hostname?: string | null): boolean {
  if (!hostname) return false;
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  return (PUBLIC_ANALYTICS_HOSTS as readonly string[]).includes(normalized);
}

export function canTrackAnalytics(
  win?: AnalyticsWindowLike | null,
  rawWebsiteId?: string | null,
): boolean {
  const target =
    win !== undefined
      ? win
      : typeof window !== 'undefined'
        ? (window as unknown as AnalyticsWindowLike)
        : null;
  if (!target) return false;
  if (target.lingyuDesktop?.isDesktop) return false;
  const websiteId = resolveUmamiWebsiteId(
    rawWebsiteId !== undefined ? rawWebsiteId : process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
  );
  if (!websiteId) return false;
  return isPublicAnalyticsHost(target.location?.hostname);
}

export function trackEvent<K extends AnalyticsEventName>(
  event: K,
  ...args: AnalyticsEventMap[K] extends undefined
    ? [data?: undefined]
    : [data: AnalyticsEventMap[K]]
): void {
  try {
    if (typeof window === 'undefined') return;
    const win = window as unknown as AnalyticsWindowLike;
    if (!canTrackAnalytics(win)) return;
    const tracker = win.umami;
    if (!tracker || typeof tracker.track !== 'function') return;
    const payload = args[0];
    if (payload !== undefined) {
      tracker.track(event, payload as Record<string, string | number | boolean>);
    } else {
      tracker.track(event);
    }
  } catch {
    // 埋点绝不允许影响业务交互或抛出异常
  }
}
