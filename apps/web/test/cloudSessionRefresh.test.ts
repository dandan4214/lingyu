import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { User } from '@supabase/supabase-js';
import {
  CloudError,
  hasSupabaseAuthCookie,
  isTerminalSessionInvalidError,
  isTransientCloudAuthError,
  resolveCloudAccountFromClient,
  type CloudAuthClientLike,
} from '../src/server/cloud.ts';
import { resolvePlanetCodeRpcClient } from '../src/server/planetCode.ts';
import { fetchCloudAccountWithRetry } from '../src/lib/cloudAccountSession.ts';
import { extractNumericEmailOtp, getEmailOtpConfig } from '../src/lib/emailOtpConfig.ts';

function fakeUser(id: string, email: string): User {
  return {
    id,
    email,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-20T00:00:00Z',
  };
}

test('hasSupabaseAuthCookie 准确识别单块与分片 Supabase 会话 Cookie', () => {
  assert.equal(hasSupabaseAuthCookie([]), false);
  assert.equal(hasSupabaseAuthCookie([{ name: 'lingyu_pc_redeem', value: 'abc' }]), false);
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-ohjnspenpupobooelavw-auth-token', value: 'base64-xyz' }]),
    true,
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-ohjnspenpupobooelavw-auth-token.0', value: 'base64-chunk0' }]),
    true,
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-ohjnspenpupobooelavw-auth-token', value: '' }]),
    false,
  );
});

test('短期 access_token 失效（bad_jwt）但 refresh_token 可用时，自动续期并复核返回原账号', async () => {
  let refreshCalls = 0;
  let verifiedJwt: string | undefined;
  let signOutCalls = 0;
  const userA = fakeUser('u-alice', 'alice@lingyu.local');

  const client: CloudAuthClientLike = {
    auth: {
      getUser: async (jwt?: string) => {
        if (!jwt) {
          return {
            data: { user: null },
            error: { name: 'AuthApiError', status: 403, code: 'bad_jwt', message: 'token is expired' },
          };
        }
        verifiedJwt = jwt;
        return { data: { user: userA }, error: null };
      },
      refreshSession: async () => {
        refreshCalls += 1;
        return {
          data: { user: userA, session: { access_token: 'fresh_access_token_after_refresh' } },
          error: null,
        };
      },
      signOut: async () => {
        signOutCalls += 1;
        return { error: null };
      },
    },
  };

  const resolved = await resolveCloudAccountFromClient(client, { hasAuthCookie: true });
  assert.equal(resolved.user.email, 'alice@lingyu.local');
  assert.equal(resolved.refreshed, true);
  assert.equal(refreshCalls, 1);
  assert.equal(verifiedJwt, 'fresh_access_token_after_refresh');
  assert.equal(signOutCalls, 0);
});

test('refresh_token 已失效时返回 401 SESSION_EXPIRED 并清理本地死 Cookie，不伪装为后端 503 故障', async () => {
  let signOutCalls = 0;
  let refreshCalls = 0;

  const client: CloudAuthClientLike = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { name: 'AuthApiError', status: 400, code: 'refresh_token_not_found', message: 'Invalid Refresh Token' },
      }),
      refreshSession: async () => {
        refreshCalls += 1;
        return { data: { user: null, session: null }, error: null };
      },
      signOut: async () => {
        signOutCalls += 1;
        return { error: null };
      },
    },
  };

  await assert.rejects(
    () => resolveCloudAccountFromClient(client, { hasAuthCookie: true }),
    (err: unknown) => {
      assert.ok(err instanceof CloudError);
      assert.equal(err.status, 401);
      assert.equal(err.code, 'SESSION_EXPIRED');
      return true;
    },
  );
  assert.equal(refreshCalls, 0, '终态 refresh_token_not_found 无需再次调用 refreshSession');
  assert.equal(signOutCalls, 1, '过期死 Cookie 应主动清理');
});

test('无 Cookie 访问时返回 401 UNAUTHENTICATED，不触发 refreshSession 或 signOut', async () => {
  let refreshCalls = 0;
  let signOutCalls = 0;

  const client: CloudAuthClientLike = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { name: 'AuthSessionMissingError', status: 400, message: 'Auth session missing!' },
      }),
      refreshSession: async () => {
        refreshCalls += 1;
        return { data: { user: null, session: null }, error: null };
      },
      signOut: async () => {
        signOutCalls += 1;
        return { error: null };
      },
    },
  };

  await assert.rejects(
    () => resolveCloudAccountFromClient(client, { hasAuthCookie: false }),
    (err: unknown) => {
      assert.ok(err instanceof CloudError);
      assert.equal(err.status, 401);
      assert.equal(err.code, 'UNAUTHENTICATED');
      return true;
    },
  );
  assert.equal(refreshCalls, 0);
  assert.equal(signOutCalls, 0);
});

test('AuthRetryableFetchError（status=0）与 503/429 归类为 503 AUTH_BACKEND_UNAVAILABLE 并携带 hasSessionCookie，绝不误踢 401', async () => {
  assert.equal(
    isTransientCloudAuthError({ name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' }),
    true,
  );
  assert.equal(isTransientCloudAuthError({ name: 'AuthApiError', status: 429 }), true);
  assert.equal(isTransientCloudAuthError({ name: 'AuthApiError', status: 503 }), true);
  assert.equal(isTerminalSessionInvalidError({ code: 'refresh_token_not_found' }), true);

  const client: CloudAuthClientLike = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' },
      }),
      refreshSession: async () => ({ data: { user: null, session: null }, error: null }),
      signOut: async () => ({ error: null }),
    },
  };

  await assert.rejects(
    () => resolveCloudAccountFromClient(client, { hasAuthCookie: true }),
    (err: unknown) => {
      assert.ok(err instanceof CloudError);
      assert.equal(err.status, 503);
      assert.equal(err.code, 'AUTH_BACKEND_UNAVAILABLE');
      assert.equal(err.meta?.hasSessionCookie, true);
      return true;
    },
  );
});

test('fetchCloudAccountWithRetry 精准区分 401 SESSION_EXPIRED、401 UNAUTHENTICATED 与 503 真实故障重试', async () => {
  let calls = 0;
  const expired = await fetchCloudAccountWithRetry(
    async () => {
      calls += 1;
      return {
        ok: false,
        status: 401,
        json: async () => ({ code: 'SESSION_EXPIRED' }),
      };
    },
    { retryDelayMs: 0 },
  );
  assert.equal(calls, 1, '401 立即返回，不无谓重试');
  assert.deepEqual(expired, { mode: 'signed-out', reason: 'expired' });

  // 瞬时 503 后第二次恢复 200
  let retryCalls = 0;
  const recovered = await fetchCloudAccountWithRetry(
    async () => {
      retryCalls += 1;
      if (retryCalls === 1) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ code: 'AUTH_BACKEND_UNAVAILABLE', hasSessionCookie: true }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ email: 'alice@lingyu.local' }),
      };
    },
    { retryDelayMs: 0 },
  );
  assert.equal(retryCalls, 2);
  assert.deepEqual(recovered, { mode: 'signed-in', email: 'alice@lingyu.local' });

  // 连续 503 透传 hasSessionCookie 供前端保护真实星主数据不被默认星掩盖
  let failCalls = 0;
  const failed = await fetchCloudAccountWithRetry(
    async () => {
      failCalls += 1;
      return {
        ok: false,
        status: 503,
        json: async () => ({ code: 'AUTH_BACKEND_UNAVAILABLE', hasSessionCookie: true }),
      };
    },
    { retryDelayMs: 0 },
  );
  assert.equal(failCalls, 2);
  assert.deepEqual(failed, { mode: 'error', status: 503, hasSessionCookie: true });
});

test('OTP 6 位主配置与迁移窗口 8 位兼容（含全角/空格，绝不截断），且仓库 Supabase 模板与配置一致', () => {
  const cfg = getEmailOtpConfig();
  assert.equal(cfg.primaryLength, 6);
  assert.equal(extractNumericEmailOtp('654321', cfg), '654321');
  assert.equal(extractNumericEmailOtp('８７６５ ４３２１', cfg), '87654321');
  assert.equal(extractNumericEmailOtp('1234-5678', cfg), '12345678');
  assert.equal(extractNumericEmailOtp('1234567', cfg), null);
  assert.equal(extractNumericEmailOtp('123456789', cfg), null);

  const configToml = fs.readFileSync(
    path.resolve(process.cwd(), '../../supabase/config.toml'),
    'utf8',
  );
  const templateHtml = fs.readFileSync(
    path.resolve(process.cwd(), '../../supabase/templates/confirmation.html'),
    'utf8',
  );
  assert.match(configToml, /otp_length\s*=\s*6/);
  assert.ok(templateHtml.includes('6 位'));
  assert.ok(templateHtml.includes('{{ .Token }}'));

  const routeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/cloud/account/route.ts'),
    'utf8',
  );
  assert.ok(routeSrc.includes('extractNumericEmailOtp(verification, otpConfig)'));
  assert.ok(routeSrc.includes("verifyOtp({ email: address, token: otp, type: 'signup' })"));
});

test('resolvePlanetCodeRpcClient：无 Cookie 直走 anon；过期/失效 Cookie 清理后安全回落 anon，绝不携带死 JWT 触发 PostgREST PGRST301', async () => {
  const anonSentinel = { tag: 'anon' } as unknown as ReturnType<typeof import('../src/server/cloud.ts').createCloudAnonClient>;

  // 1. 无会话 Cookie：直接返回纯 anon 客户端，不调用 createAuthClient
  let authCreated = 0;
  const guestClient = await resolvePlanetCodeRpcClient({
    hasAuthCookie: false,
    createAuthClient: async () => {
      authCreated += 1;
      throw new Error('should not be called');
    },
    createAnonClient: () => anonSentinel,
  });
  assert.equal(guestClient, anonSentinel);
  assert.equal(authCreated, 0);

  // 2. 携带过期/失效会话 Cookie（例如 refresh_token_not_found）：清理死 Cookie 并安全回落纯 anon，不阻断首次注册短码会话创建
  let signOutCalls = 0;
  const staleAuthClient = {
    tag: 'stale-auth',
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { name: 'AuthApiError', status: 400, code: 'refresh_token_not_found', message: 'Invalid Refresh Token' },
      }),
      refreshSession: async () => ({ data: { user: null, session: null }, error: null }),
      signOut: async () => {
        signOutCalls += 1;
        return { error: null };
      },
    },
  };
  const fallbackClient = await resolvePlanetCodeRpcClient({
    hasAuthCookie: true,
    createAuthClient: async () => staleAuthClient as never,
    createAnonClient: () => anonSentinel,
  });
  assert.equal(fallbackClient, anonSentinel);
  assert.equal(signOutCalls, 1);

  // 3. 携带有效登录态 Cookie：返回已认证客户端，使 Postgres auth.uid() 绑定到当前用户
  const userA = fakeUser('u-valid', 'valid@lingyu.local');
  const validAuthClient = {
    tag: 'valid-auth',
    auth: {
      getUser: async () => ({ data: { user: userA }, error: null }),
      refreshSession: async () => ({ data: { user: userA, session: { access_token: 'ok' } }, error: null }),
      signOut: async () => ({ error: null }),
    },
  };
  const authedClient = await resolvePlanetCodeRpcClient({
    hasAuthCookie: true,
    createAuthClient: async () => validAuthClient as never,
    createAnonClient: () => anonSentinel,
  });
  assert.equal(authedClient, validAuthClient);
});
