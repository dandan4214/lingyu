export const UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js';
export const DEFAULT_UMAMI_WEBSITE_ID = '0261849e-9069-418c-8c48-b84fa58d278f';
export const PUBLIC_ANALYTICS_HOSTS = [
  'lingyu.dandantv.site',
  'lingyu-pi.vercel.app',
] as const;
export const UMAMI_DATA_DOMAINS = PUBLIC_ANALYTICS_HOSTS.join(',');

export type AnalyticsFunnelStage =
  | 'pairing'
  | 'detect_host'
  | 'read_parse'
  | 'token_refresh'
  | 'upload'
  | 'server_validate_merge'
  | 'watcher_fallback'
  | 'cloud_pull';

export type AnalyticsErrorCategory =
  | 'no_tools'
  | 'tools_no_logs'
  | 'network_queued'
  | 'network_unqueued'
  | 'auth_revoked'
  | 'auth_expired'
  | 'parse_error'
  | 'server_error'
  | 'invalid_key'
  | 'watcher_degraded';

export type AnalyticsSurface = 'binding' | 'studio_status' | 'settings' | 'profile';

export type AnalyticsRecoveryAction =
  | 'retry'
  | 'rescan'
  | 'later'
  | 'back'
  | 'reauth'
  | 'copy_diag_id'
  | 'open_feedback';

export interface AnalyticsEventMap {
  demo_grow_click: undefined;
  adoption_complete: { mode: 'demo' | 'real' };
  share_action: { action: 'copy_link' | 'save_poster' };
  sound_toggle: { enabled: boolean };
  download_dmg_click: undefined;
  sponsor_expand: undefined;
  onboarding_story_complete: undefined;
  guest_tour_open: undefined;
  coach_farewell_complete: undefined;
  // 绑定与同步漏斗节点（固定白名单枚举，严禁含诊断编号、原始报错、路径、邮箱、凭证或用量）
  binding_start: {
    entry: 'onboarding' | 'planet_code' | 'profile' | 'settings' | 'status_bar' | 'reauth';
    mode: 'planet_code' | 'local_scan' | 'device_pair';
  };
  binding_success: {
    mode: 'planet_code' | 'local_scan' | 'device_pair';
    has_memory_planet: boolean;
  };
  first_valid_sync: {
    mode: 'planet_code' | 'local_scan' | 'cloud_pull' | 'desktop_ipc';
  };
  sync_error_enter: {
    stage: AnalyticsFunnelStage;
    category: AnalyticsErrorCategory;
    surface: AnalyticsSurface;
  };
  sync_recovery_action: {
    action: AnalyticsRecoveryAction;
    stage: AnalyticsFunnelStage;
    surface: AnalyticsSurface;
  };
  sync_recovered: {
    stage: AnalyticsFunnelStage;
    surface: AnalyticsSurface;
  };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

interface UmamiTracker {
  track: (event: string, data?: Record<string, string | number | boolean>) => void;
}

interface AnalyticsWindowLike {
  location?: { hostname?: string };
  lingyuDesktop?: { isDesktop?: boolean };
  umami?: UmamiTracker;
  sessionStorage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
}

const ALLOWED_VALUES: Record<string, ReadonlySet<string | boolean>> = {
  mode_adoption: new Set(['demo', 'real']),
  action_share: new Set(['copy_link', 'save_poster']),
  entry: new Set(['onboarding', 'planet_code', 'profile', 'settings', 'status_bar', 'reauth']),
  mode_bind: new Set(['planet_code', 'local_scan', 'device_pair']),
  mode_sync: new Set(['planet_code', 'local_scan', 'cloud_pull', 'desktop_ipc']),
  stage: new Set([
    'pairing',
    'detect_host',
    'read_parse',
    'token_refresh',
    'upload',
    'server_validate_merge',
    'watcher_fallback',
    'cloud_pull',
  ]),
  category: new Set([
    'no_tools',
    'tools_no_logs',
    'network_queued',
    'network_unqueued',
    'auth_revoked',
    'auth_expired',
    'parse_error',
    'server_error',
    'invalid_key',
    'watcher_degraded',
  ]),
  surface: new Set(['binding', 'studio_status', 'settings', 'profile']),
  action_recovery: new Set([
    'retry',
    'rescan',
    'later',
    'back',
    'reauth',
    'copy_diag_id',
    'open_feedback',
  ]),
};

const FUNNEL_THROTTLE_MS = 8_000;
const FIRST_VALID_SYNC_SESSION_KEY = 'lingyu-funnel-first-valid-sync';
const recentEventTimestamps = new Map<string, number>();

export function resetAnalyticsThrottleForTests(): void {
  recentEventTimestamps.clear();
}

/**
 * 严格运行时白名单过滤：只允许预定义事件与枚举值透传到 Umami，
 * 物理杜绝任何敏感字段（路径、诊断编号、报错文案、邮箱、Token 用量、凭证）外泄。
 */
export function sanitizeAnalyticsPayload(
  event: AnalyticsEventName,
  raw: unknown,
): Record<string, string | number | boolean> | undefined | null {
  if (
    event === 'demo_grow_click' ||
    event === 'download_dmg_click' ||
    event === 'sponsor_expand' ||
    event === 'onboarding_story_complete' ||
    event === 'guest_tour_open' ||
    event === 'coach_farewell_complete'
  ) {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;

  switch (event) {
    case 'adoption_complete':
      return typeof rec.mode === 'string' && ALLOWED_VALUES.mode_adoption!.has(rec.mode)
        ? { mode: rec.mode }
        : null;
    case 'share_action':
      return typeof rec.action === 'string' && ALLOWED_VALUES.action_share!.has(rec.action)
        ? { action: rec.action }
        : null;
    case 'sound_toggle':
      return typeof rec.enabled === 'boolean' ? { enabled: rec.enabled } : null;
    case 'binding_start':
      return typeof rec.entry === 'string' &&
        ALLOWED_VALUES.entry!.has(rec.entry) &&
        typeof rec.mode === 'string' &&
        ALLOWED_VALUES.mode_bind!.has(rec.mode)
        ? { entry: rec.entry, mode: rec.mode }
        : null;
    case 'binding_success':
      return typeof rec.mode === 'string' &&
        ALLOWED_VALUES.mode_bind!.has(rec.mode) &&
        typeof rec.has_memory_planet === 'boolean'
        ? { mode: rec.mode, has_memory_planet: rec.has_memory_planet }
        : null;
    case 'first_valid_sync':
      return typeof rec.mode === 'string' && ALLOWED_VALUES.mode_sync!.has(rec.mode)
        ? { mode: rec.mode }
        : null;
    case 'sync_error_enter':
      return typeof rec.stage === 'string' &&
        ALLOWED_VALUES.stage!.has(rec.stage) &&
        typeof rec.category === 'string' &&
        ALLOWED_VALUES.category!.has(rec.category) &&
        typeof rec.surface === 'string' &&
        ALLOWED_VALUES.surface!.has(rec.surface)
        ? { stage: rec.stage, category: rec.category, surface: rec.surface }
        : null;
    case 'sync_recovery_action':
      return typeof rec.action === 'string' &&
        ALLOWED_VALUES.action_recovery!.has(rec.action) &&
        typeof rec.stage === 'string' &&
        ALLOWED_VALUES.stage!.has(rec.stage) &&
        typeof rec.surface === 'string' &&
        ALLOWED_VALUES.surface!.has(rec.surface)
        ? { action: rec.action, stage: rec.stage, surface: rec.surface }
        : null;
    case 'sync_recovered':
      return typeof rec.stage === 'string' &&
        ALLOWED_VALUES.stage!.has(rec.stage) &&
        typeof rec.surface === 'string' &&
        ALLOWED_VALUES.surface!.has(rec.surface)
        ? { stage: rec.stage, surface: rec.surface }
        : null;
    default:
      return null;
  }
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

function shouldThrottleFunnelEvent(
  event: AnalyticsEventName,
  sanitized: Record<string, string | number | boolean> | undefined,
  win: AnalyticsWindowLike,
  nowMs: number,
): boolean {
  // 首次有效同步：同会话只上报一次，杜绝自动轮询或重复点击刷量
  if (event === 'first_valid_sync') {
    const key = FIRST_VALID_SYNC_SESSION_KEY;
    if (recentEventTimestamps.has(key)) return true;
    try {
      if (win.sessionStorage?.getItem(key) === '1') {
        recentEventTimestamps.set(key, nowMs);
        return true;
      }
      win.sessionStorage?.setItem(key, '1');
    } catch {
      // ignore storage restrictions
    }
    recentEventTimestamps.set(key, nowMs);
    return false;
  }

  // 异常进入、恢复操作与恢复成功：短时间窗防抖节流，避免连点或状态震荡刷屏
  if (
    event === 'sync_error_enter' ||
    event === 'sync_recovery_action' ||
    event === 'sync_recovered'
  ) {
    const dedupKey = `${event}:${JSON.stringify(sanitized ?? {})}`;
    const prevMs = recentEventTimestamps.get(dedupKey);
    if (prevMs !== undefined && nowMs - prevMs < FUNNEL_THROTTLE_MS) {
      return true;
    }
    recentEventTimestamps.set(dedupKey, nowMs);
    // 防止内存 Map 无限增长
    if (recentEventTimestamps.size > 128) {
      const oldestKey = recentEventTimestamps.keys().next().value;
      if (oldestKey) recentEventTimestamps.delete(oldestKey);
    }
  }
  return false;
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

    const sanitized = sanitizeAnalyticsPayload(event, args[0]);
    if (sanitized === null) return;
    if (shouldThrottleFunnelEvent(event, sanitized, win, Date.now())) return;

    if (sanitized !== undefined) {
      tracker.track(event, sanitized);
    } else {
      tracker.track(event);
    }
  } catch {
    // 埋点绝不允许影响业务交互或抛出异常
  }
}
