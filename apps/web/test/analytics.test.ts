import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UMAMI_WEBSITE_ID,
  UMAMI_DATA_DOMAINS,
  UMAMI_SCRIPT_URL,
  canTrackAnalytics,
  isPublicAnalyticsHost,
  resetAnalyticsThrottleForTests,
  resolveUmamiWebsiteId,
  sanitizeAnalyticsPayload,
  trackEvent,
} from '../src/lib/analytics.ts';

test('isPublicAnalyticsHost 仅放行公网双域名，严格拒绝 localhost/桌面端/其他域名', () => {
  assert.equal(isPublicAnalyticsHost('lingyu.dandantv.site'), true);
  assert.equal(isPublicAnalyticsHost('LINGYU.DANDANTV.SITE'), true);
  assert.equal(isPublicAnalyticsHost('lingyu-pi.vercel.app'), true);
  assert.equal(isPublicAnalyticsHost('lingyu.dandantv.site.'), true);

  assert.equal(isPublicAnalyticsHost('localhost'), false);
  assert.equal(isPublicAnalyticsHost('127.0.0.1'), false);
  assert.equal(isPublicAnalyticsHost('[::1]'), false);
  assert.equal(isPublicAnalyticsHost('::1'), false);
  assert.equal(isPublicAnalyticsHost('sub.lingyu.dandantv.site'), false);
  assert.equal(isPublicAnalyticsHost('example.com'), false);
  assert.equal(isPublicAnalyticsHost(''), false);
  assert.equal(isPublicAnalyticsHost(null), false);
  assert.equal(isPublicAnalyticsHost(undefined), false);
});

test('resolveUmamiWebsiteId 支持默认 ID、环境变量覆盖与 off 关闭', () => {
  assert.equal(resolveUmamiWebsiteId(undefined), DEFAULT_UMAMI_WEBSITE_ID);
  assert.equal(resolveUmamiWebsiteId(null), DEFAULT_UMAMI_WEBSITE_ID);
  assert.equal(resolveUmamiWebsiteId('   '), DEFAULT_UMAMI_WEBSITE_ID);
  assert.equal(resolveUmamiWebsiteId('custom-id-123'), 'custom-id-123');
  assert.equal(resolveUmamiWebsiteId('off'), null);
  assert.equal(resolveUmamiWebsiteId(' OFF '), null);
  assert.equal(UMAMI_SCRIPT_URL, 'https://cloud.umami.is/script.js');
  assert.equal(UMAMI_DATA_DOMAINS, 'lingyu.dandantv.site,lingyu-pi.vercel.app');
});

test('canTrackAnalytics 在 Electron 桌面端、本地或 off 配置下强制关闭', () => {
  assert.equal(
    canTrackAnalytics({ location: { hostname: 'lingyu.dandantv.site' } }, DEFAULT_UMAMI_WEBSITE_ID),
    true,
  );
  assert.equal(
    canTrackAnalytics(
      { location: { hostname: 'lingyu.dandantv.site' }, lingyuDesktop: { isDesktop: true } },
      DEFAULT_UMAMI_WEBSITE_ID,
    ),
    false,
  );
  assert.equal(
    canTrackAnalytics({ location: { hostname: '127.0.0.1' } }, DEFAULT_UMAMI_WEBSITE_ID),
    false,
  );
  assert.equal(
    canTrackAnalytics({ location: { hostname: 'lingyu.dandantv.site' } }, 'off'),
    false,
  );
  assert.equal(canTrackAnalytics(null, DEFAULT_UMAMI_WEBSITE_ID), false);
});

test('trackEvent 在 SSR、本地、桌面端安全静默，仅在公网双域名派发 6 个漏斗事件', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevEnv = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;

  try {
    // 1. SSR 无 window 环境零异常
    delete (globalThis as { window?: unknown }).window;
    assert.doesNotThrow(() => trackEvent('demo_grow_click'));

    // 2. localhost 绝不触发 umami.track
    const calls: Array<{ event: string; data?: Record<string, string | number | boolean> }> = [];
    (globalThis as { window?: unknown }).window = {
      location: { hostname: '127.0.0.1' },
      umami: {
        track: (event: string, data?: Record<string, string | number | boolean>) => {
          calls.push({ event, data });
        },
      },
    };
    trackEvent('sponsor_expand');
    assert.equal(calls.length, 0);

    // 3. Electron 桌面端即使域名异常也绝不触发
    (globalThis as { window?: unknown }).window = {
      location: { hostname: 'lingyu.dandantv.site' },
      lingyuDesktop: { isDesktop: true },
      umami: {
        track: (event: string, data?: Record<string, string | number | boolean>) => {
          calls.push({ event, data });
        },
      },
    };
    trackEvent('sound_toggle', { enabled: true });
    assert.equal(calls.length, 0);

    // 4. 公网双域名正常派发全部 6 个核心漏斗事件
    delete process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
    (globalThis as { window?: unknown }).window = {
      location: { hostname: 'lingyu.dandantv.site' },
      umami: {
        track: (event: string, data?: Record<string, string | number | boolean>) => {
          calls.push({ event, data });
        },
      },
    };
    trackEvent('demo_grow_click');
    trackEvent('adoption_complete', { mode: 'demo' });
    trackEvent('share_action', { action: 'copy_link' });
    trackEvent('sound_toggle', { enabled: false });
    trackEvent('download_dmg_click');
    trackEvent('sponsor_expand');
    trackEvent('onboarding_story_complete');
    trackEvent('guest_tour_open');
    trackEvent('coach_farewell_complete');

    assert.deepEqual(calls, [
      { event: 'demo_grow_click', data: undefined },
      { event: 'adoption_complete', data: { mode: 'demo' } },
      { event: 'share_action', data: { action: 'copy_link' } },
      { event: 'sound_toggle', data: { enabled: false } },
      { event: 'download_dmg_click', data: undefined },
      { event: 'sponsor_expand', data: undefined },
      { event: 'onboarding_story_complete', data: undefined },
      { event: 'guest_tour_open', data: undefined },
      { event: 'coach_farewell_complete', data: undefined },
    ]);

    // 5. umami.track 抛错时被静默吞掉
    (globalThis as { window?: unknown }).window = {
      location: { hostname: 'lingyu-pi.vercel.app' },
      umami: {
        track: () => {
          throw new Error('blocked by extension');
        },
      },
    };
    assert.doesNotThrow(() => trackEvent('share_action', { action: 'save_poster' }));
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
    if (prevEnv === undefined) {
      delete process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
    } else {
      process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = prevEnv;
    }
  }
});


test('公网产品漏斗埋点：固定白名单拦截敏感字段，防刷节流且重试/轮询不重复计量', () => {
  resetAnalyticsThrottleForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevEnv = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;

  try {
    // 3 个新增无 payload 细颗粒度事件白名单过滤均返回 undefined（严禁透传多余字段）
    assert.equal(sanitizeAnalyticsPayload('onboarding_story_complete', { email: 'leak@test.com' }), undefined);
    assert.equal(sanitizeAnalyticsPayload('guest_tour_open', { path: '/secret' }), undefined);
    assert.equal(sanitizeAnalyticsPayload('coach_farewell_complete', { tokens: 12345 }), undefined);

    // 1. 白名单过滤器严格剥离所有非白名单敏感字段（含 diagId、路径、原始报错、邮箱、用量）
    const cleaned = sanitizeAnalyticsPayload('sync_error_enter', {
      stage: 'upload',
      category: 'server_error',
      surface: 'binding',
      diagId: 'LYD-SECRET01',
      email: 'alice@example.com',
      error: 'SyntaxError at /Users/alice/file.jsonl',
      tokens: 99999,
    });
    assert.deepEqual(cleaned, {
      stage: 'upload',
      category: 'server_error',
      surface: 'binding',
    });
    // 非法枚举值直接拒绝
    assert.equal(
      sanitizeAnalyticsPayload('sync_error_enter', {
        stage: 'arbitrary',
        category: 'server_error',
        surface: 'binding',
      }),
      null,
    );

    const calls: Array<{ event: string; data?: Record<string, string | number | boolean> }> = [];
    const sessionMap = new Map<string, string>();
    delete process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
    (globalThis as { window?: unknown }).window = {
      location: { hostname: 'lingyu.dandantv.site' },
      sessionStorage: {
        getItem: (k: string) => sessionMap.get(k) ?? null,
        setItem: (k: string, v: string) => sessionMap.set(k, v),
      },
      umami: {
        track: (event: string, data?: Record<string, string | number | boolean>) => {
          calls.push({ event, data });
        },
      },
    };

    trackEvent('binding_start', { entry: 'onboarding', mode: 'planet_code' });
    trackEvent('binding_success', { mode: 'planet_code', has_memory_planet: true });
    // first_valid_sync 同会话只计一次，避免重试/轮询重复计量
    trackEvent('first_valid_sync', { mode: 'planet_code' });
    trackEvent('first_valid_sync', { mode: 'cloud_pull' });
    // sync_error_enter 与 sync_recovery_action 8 秒内相同事件自动节流防刷
    trackEvent('sync_error_enter', { stage: 'upload', category: 'network_queued', surface: 'binding' });
    trackEvent('sync_error_enter', { stage: 'upload', category: 'network_queued', surface: 'binding' });
    trackEvent('sync_recovery_action', { action: 'retry', stage: 'upload', surface: 'binding' });
    trackEvent('sync_recovery_action', { action: 'retry', stage: 'upload', surface: 'binding' });
    trackEvent('sync_recovery_action', { action: 'later', stage: 'upload', surface: 'binding' });
    trackEvent('sync_recovered', { stage: 'upload', surface: 'binding' });
    trackEvent('sync_recovered', { stage: 'upload', surface: 'binding' });

    assert.deepEqual(calls, [
      { event: 'binding_start', data: { entry: 'onboarding', mode: 'planet_code' } },
      { event: 'binding_success', data: { mode: 'planet_code', has_memory_planet: true } },
      { event: 'first_valid_sync', data: { mode: 'planet_code' } },
      { event: 'sync_error_enter', data: { stage: 'upload', category: 'network_queued', surface: 'binding' } },
      { event: 'sync_recovery_action', data: { action: 'retry', stage: 'upload', surface: 'binding' } },
      { event: 'sync_recovery_action', data: { action: 'later', stage: 'upload', surface: 'binding' } },
      { event: 'sync_recovered', data: { stage: 'upload', surface: 'binding' } },
    ]);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
    if (prevEnv === undefined) {
      delete process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
    } else {
      process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID = prevEnv;
    }
  }
});
