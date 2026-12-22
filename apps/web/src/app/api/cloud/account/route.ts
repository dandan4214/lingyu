import { accountResponse, cloudEnabled, cloudFailure, createCloudClient, requireCloudAccount } from '@/server/cloud';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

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
    const { action, email, password } = (await req.json().catch(() => null)) ?? {};
    const client = await createCloudClient();
    if (action === 'logout') {
      const { error } = await client.auth.signOut({ scope: 'local' });
      return error ? accountResponse({ error: '退出失败，请重试' }, 503) : accountResponse({ ok: true });
    }
    const address = typeof email === 'string' ? email.trim() : '';
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      return accountResponse({ error: '请输入有效的邮箱地址' }, 400);
    }
    const origin = new URL(req.headers.get('origin') || req.url);
    const emailRedirectTo = ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)
      ? new URL('/account-confirmation', origin).href
      : undefined;
    if (action === 'resend') {
      const { error } = await client.auth.resend({ type: 'signup', email: address, options: { emailRedirectTo } });
      return error ? emailDeliveryError(error.code, error.status) : accountResponse({ next: 'confirm-email' });
    }
    if ((action !== 'login' && action !== 'register') || typeof password !== 'string' || !password) {
      return accountResponse({ error: '请输入邮箱和密码' }, 400);
    }
    if (action === 'register') {
      if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
        return accountResponse({ error: '密码至少 8 个字符，长度不超过 72 字节' }, 400);
      }
      // 在系统浏览器确认，回桌面端重新登录以建立该设备的会话。
      const { data, error } = await client.auth.signUp({ email: address, password, options: { emailRedirectTo } });
      if (error && error.code !== 'user_already_exists' && error.code !== 'email_exists') {
        if (error.code === 'weak_password') {
          return accountResponse({ error: '密码强度不足，请换一个更长的密码' }, 400);
        }
        return emailDeliveryError(error.code, error.status);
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
