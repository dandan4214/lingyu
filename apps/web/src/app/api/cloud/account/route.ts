import { accountResponse, cloudEnabled, cloudFailure, createCloudClient, requireCloudAccount } from '@/server/cloud';
import { verifyPlanetCodeBindingForRegistration } from '@/server/planetCode';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { extractNumericEmailOtp, getEmailOtpConfig } from '@/lib/emailOtpConfig';

export const dynamic = 'force-dynamic';

function emailDeliveryError(code: string | undefined, status: number | undefined) {
  if (status === 429) return accountResponse({ error: '邮件请求过于频繁，请稍后再试' }, 429);
  if (code === 'email_address_not_authorized') {
    return accountResponse({ error: '当前内测仅能向项目团队邮箱发送确认邮件' }, 403);
  }
  if (code === 'signup_disabled' || code === 'email_provider_disabled') {
    return accountResponse({ error: '云端暂未开放邮箱注册' }, 403);
  }
  return accountResponse({ error: '暂时无法发送确认邮件，请稍后再试' }, 503);
}

function confirmationEndpoint(value: string): URL | null {
  const cloudUrl = process.env.LINGYU_SUPABASE_URL;
  if (!cloudUrl) return null;
  try {
    const expected = new URL('/auth/v1/verify', cloudUrl);
    const link = new URL(value);
    const token = link.searchParams.get('token');
    if (link.origin !== expected.origin || link.pathname !== expected.pathname ||
        link.searchParams.get('type') !== 'signup' || !token || !/^[a-z0-9_-]{20,256}$/i.test(token)) {
      return null;
    }
    expected.searchParams.set('token', token);
    expected.searchParams.set('type', 'signup');
    return expected;
  } catch {
    return null;
  }
}

export async function GET() {
  if (!cloudEnabled()) return accountResponse({ error: '未配置云端服务' }, 404);
  try {
    const { user } = await requireCloudAccount();
    return accountResponse({ email: user.email });
  } catch (error) {
    return cloudFailure(error);
  }
}

export async function POST(req: Request) {
  if (!cloudEnabled()) return accountResponse({ error: '未配置云端服务' }, 404);
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) return accountResponse({ error: guard.error }, guard.status);

  try {
    const { action, email, password, code, bindingProof, bindingSource } = (await req.json().catch(() => null)) ?? {};
    const client = await createCloudClient();
    if (action === 'logout') {
      const { error } = await client.auth.signOut({ scope: 'local' });
      return error ? accountResponse({ error: '退出失败，请重试' }, 503) : accountResponse({ ok: true });
    }
    const address = typeof email === 'string' ? email.trim() : '';
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      return accountResponse({ error: '请输入有效的邮箱地址' }, 400);
    }
    if (action === 'resend') {
      const { error } = await client.auth.resend({ type: 'signup', email: address });
      return error ? emailDeliveryError(error.code, error.status) : accountResponse({ next: 'confirm-email' });
    }
    if (action === 'verify') {
      const otpConfig = getEmailOtpConfig();
      const verification = typeof code === 'string' ? code.trim() : '';
      const otp = extractNumericEmailOtp(verification, otpConfig);
      if (!otp) {
        const endpoint = verification.length <= 2048 ? confirmationEndpoint(verification) : null;
        if (!endpoint) {
          return accountResponse({ error: otpConfig.invalidInputError }, 400);
        }
        const confirmation = await fetch(endpoint, {
          redirect: 'manual',
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });
        const location = confirmation.headers.get('location');
        if (!location || ![302, 303].includes(confirmation.status)) {
          return accountResponse({ error: '确认链接不正确或已失效，请重新发送确认邮件' }, 400);
        }
        const callback = new URL(location, endpoint);
        if (callback.searchParams.has('error') || new URLSearchParams(callback.hash.slice(1)).has('error')) {
          return accountResponse({ error: '确认链接不正确或已失效，请重新发送确认邮件' }, 400);
        }
        const authCode = callback.searchParams.get('code');
        if (authCode) {
          const { data, error } = await client.auth.exchangeCodeForSession(authCode);
          if (!error && data.session && data.user?.email?.toLowerCase() === address.toLowerCase()) {
            return accountResponse({ next: 'signed-in' });
          }
          if (data.session) await client.auth.signOut({ scope: 'local' });
        }
        return accountResponse({ next: 'login' });
      }
      const { data, error } = await client.auth.verifyOtp({ email: address, token: otp, type: 'signup' });
      if (error) {
        if (error.status === 429) {
          return accountResponse({ error: '验证尝试过于频繁，请稍后再试' }, 429);
        }
        if (error.code === 'otp_expired') {
          return accountResponse({ error: '验证码已过期，请点击重新发送' }, 400);
        }
        return accountResponse({ error: '验证码错误或已失效，请核对后重试' }, 400);
      }
      return accountResponse({ next: data.session ? 'signed-in' : 'login' });
    }
    if ((action !== 'login' && action !== 'register') || typeof password !== 'string' || !password) {
      return accountResponse({ error: '请输入邮箱和密码' }, 400);
    }
    if (action === 'register') {
      if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
        return accountResponse({ error: '密码至少 8 个字符，长度不超过 72 字节' }, 400);
      }
      // 服务端注册前置门控：Web 首次注册必须先完成同浏览器本机星球码绑定（桌面端本地直扫保留独立分流）
      const allowDesktopLocal = bindingSource === 'desktop_local' && process.env.VERCEL !== '1';
      if (!allowDesktopLocal) {
        await verifyPlanetCodeBindingForRegistration(
          bindingProof && typeof bindingProof === 'object'
            ? (bindingProof as { pairId?: unknown; redeemNonce?: unknown })
            : null,
        );
      }
      // 发送 6 位邮箱验证码，用户在客户端内直接输码验证并建立本机会话（无需跳浏览器）
      const { data, error } = await client.auth.signUp({ email: address, password });
      if (error) {
        if (error.code === 'user_already_exists' || error.code === 'email_exists') {
          return accountResponse({ error: '该邮箱已注册，请直接返回登录' }, 409);
        }
        if (error.code === 'weak_password') {
          return accountResponse({ error: '密码强度不足，请换一个更长的密码' }, 400);
        }
        return emailDeliveryError(error.code, error.status);
      }
      // Supabase 对已存在邮箱开启防枚举时会返回 200 且 identities 为空数组，且不会发信；此时应明确引导直接登录
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return accountResponse({ error: '该邮箱已注册，请直接返回登录' }, 409);
      }
      return accountResponse({ next: data.session ? 'signed-in' : 'confirm-email' });
    }
    const { error } = await client.auth.signInWithPassword({ email: address, password });
    if (error?.code === 'email_not_confirmed') return accountResponse({ next: 'confirm-email' });
    if (error?.status === 429) return accountResponse({ error: '登录尝试过多，请稍后再试' }, 429);
    if (error) return accountResponse({ error: '登录失败，请核对邮箱和密码' }, 401);
    return accountResponse({ next: 'signed-in' });
  } catch (error) {
    return cloudFailure(error);
  }
}
