'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CloudGrowthIntro } from './CloudGrowthIntro';
import { PlanetLoadingStage } from './PlanetLoadingStage';
import type { BootAccountStatus } from '@/lib/bootSplash';

type AccountStatus =
  | { mode: 'loading' | 'local' | 'signed-out' | 'error' }
  | { mode: 'signed-in'; email: string };
type View = 'intro' | 'login' | 'register' | 'confirm-email';
type Action = 'login' | 'register' | 'verify' | 'resend' | 'logout';

const fields = 'h-11 w-full rounded-lg border border-[#d7d0c5] bg-white px-3 text-base text-[#201e2b] outline-none focus-visible:border-[#4b4377] focus-visible:ring-2 focus-visible:ring-[#4b4377]/25';
const secondary = 'min-h-11 cursor-pointer text-sm font-medium text-[#4b4377] underline decoration-[#4b4377]/40 underline-offset-4 disabled:cursor-default disabled:text-[#706a77]';

export interface CloudSessionInfo {
  enabled: boolean;
  guestDemo?: boolean;
  email?: string;
  logoutBusy?: boolean;
  onLogout?: () => void;
  onRequestLogin?: () => void;
}

function toGateAccountStatus(
  initialAccount: BootAccountStatus | null | undefined,
  cloudAvailable: boolean,
  allowGuestDemo: boolean,
): AccountStatus {
  if (initialAccount) {
    if (initialAccount.mode === 'guest-demo') return { mode: 'signed-out' };
    return initialAccount;
  }
  if (!cloudAvailable) {
    return allowGuestDemo ? { mode: 'signed-out' } : { mode: 'local' };
  }
  return { mode: 'loading' };
}

export function CloudAccountGate({
  allowGuestDemo = false,
  cloudAvailable = true,
  initialAccount = null,
  children,
}: {
  allowGuestDemo?: boolean;
  cloudAvailable?: boolean;
  initialAccount?: BootAccountStatus | null;
  children: (cloud: CloudSessionInfo) => ReactNode;
}) {
  const [account, setAccount] = useState<AccountStatus>(() =>
    toGateAccountStatus(initialAccount, cloudAvailable, allowGuestDemo),
  );
  const [hadCloudSession, setHadCloudSession] = useState(
    () => initialAccount?.mode === 'signed-in',
  );
  const [view, setView] = useState<View>(allowGuestDemo ? 'login' : 'intro');
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [active, setActive] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const channelRef = useRef<BroadcastChannel | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busy = active !== null;

  async function loadAccount() {
    try {
      const response = await fetch('/api/cloud/account', { cache: 'no-store' });
      if (response.status === 404) {
        setAccount({ mode: 'local' });
      } else if (response.status === 401) {
        try { sessionStorage.removeItem('lingyu-cloud-authed'); } catch { /* ignore */ }
        setHadCloudSession(false);
        setAccount({ mode: 'signed-out' });
      } else if (response.ok) {
        try { sessionStorage.setItem('lingyu-cloud-authed', '1'); } catch { /* ignore */ }
        setHadCloudSession(true);
        setAccount({ mode: 'signed-in', email: (await response.json()).email });
      } else {
        setAccount({ mode: 'error' });
      }
    } catch {
      setAccount({ mode: 'error' });
    }
  }

  useEffect(() => {
    try {
      if (sessionStorage.getItem('lingyu-cloud-authed') === '1') setHadCloudSession(true);
      if (localStorage.getItem('lingyu-cloud-intro-seen')) setView('login');
    } catch {
      // 没有浏览器存储时仍可以进入引导。
    }
    if (cloudAvailable && !initialAccount) {
      void loadAccount();
    }
    const channel = new BroadcastChannel('lingyu-cloud-account');
    channelRef.current = channel;
    channel.onmessage = () => {
      if (!cloudAvailable) return;
      setAccount({ mode: 'loading' });
      void loadAccount();
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, [cloudAvailable, initialAccount]);

  useEffect(() => {
    if (account.mode === 'signed-out') headingRef.current?.focus();
  }, [account.mode, view]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  function switchView(next: View) {
    setView(next);
    setError('');
    setNotice('');
    if (next !== 'confirm-email') setOtpCode('');
  }

  function leaveIntro(next: 'login' | 'register') {
    try {
      localStorage.setItem('lingyu-cloud-intro-seen', '1');
    } catch {
      // 浏览器禁用存储时仍可继续注册或登录。
    }
    switchView(next);
  }

  async function submit(action: Action, payload?: { password?: FormDataEntryValue | null; code?: string }) {
    setActive(action);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/cloud/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          email: email.trim(),
          password: payload?.password,
          code: payload?.code,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (result.next === 'confirm-email') {
        switchView('confirm-email');
        if (action === 'register' || action === 'resend') {
          setResendCooldown(60);
        }
        if (action === 'resend') {
          setNotice('已重新发送邮箱验证码，请查收收件箱或垃圾邮件。');
        } else if (action === 'login') {
          setNotice('该邮箱尚未完成验证，请输入验证码或点击重新发送。');
        }
        return;
      }
      if (result.next === 'login') {
        switchView('login');
        setNotice('邮箱验证已通过，请使用密码登录。');
        return;
      }
      if (action === 'logout') {
        try { sessionStorage.removeItem('lingyu-cloud-authed'); } catch { /* ignore */ }
        setHadCloudSession(false);
        setEmail('');
        switchView('login');
        setAuthPromptOpen(false);
        setAccount({ mode: 'signed-out' });
      } else {
        try { sessionStorage.setItem('lingyu-cloud-authed', '1'); } catch { /* ignore */ }
        setHadCloudSession(true);
        setAuthPromptOpen(false);
        await fetch('/api/sync', { method: 'POST', signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
        await loadAccount();
      }
      channelRef.current?.postMessage('session-changed');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '云端请求失败');
    } finally {
      setActive(null);
    }
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void submit(view === 'register' ? 'register' : 'login', { password: form.get('password') });
  }

  function submitVerifyForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit('verify', { code: otpCode });
  }

  if (account.mode === 'local') return children({ enabled: false });
  if (account.mode === 'signed-in') {
    return (
      <>
        {children({
          enabled: true,
          email: account.email,
          logoutBusy: busy,
          onLogout: () => void submit('logout'),
        })}
      </>
    );
  }

  // 鉴权检查完成前统一展示像素加载等候界面，杜绝已登录用户在刷新或新标签页先闪出 18 天默认示范星
  if (account.mode === 'loading') {
    return (
      <main className="px-paper-surface flex min-h-dvh items-center justify-center p-4">
        <PlanetLoadingStage
          isDark={false}
          label="正在同步你的星球…"
          detail="正在核验登录状态"
        />
      </main>
    );
  }

  // 本会话已登录但网络抖动导致鉴权失败时，提供像素重试态而非降级到陌生示范星
  if (allowGuestDemo && hadCloudSession && account.mode === 'error' && !authPromptOpen) {
    return (
      <main className="px-paper-surface flex min-h-dvh items-center justify-center p-4">
        <PlanetLoadingStage
          isDark={false}
          error="云端星主会话校验失败，请重试"
          onRetry={() => {
            setAccount({ mode: 'loading' });
            void loadAccount();
          }}
        />
      </main>
    );
  }

  // 公网托管模式：确认未登录（或访客会话异常）后展示免登录公开 Demo
  if (allowGuestDemo && !authPromptOpen && (account.mode === 'signed-out' || account.mode === 'error')) {
    return (
      <>
        {children({
          enabled: false,
          guestDemo: true,
          onRequestLogin: () => {
            switchView('login');
            setAuthPromptOpen(true);
            if (account.mode === 'error') void loadAccount();
          },
        })}
      </>
    );
  }

  if (account.mode === 'signed-out' && view === 'intro') {
    return <CloudGrowthIntro onRegister={() => leaveIntro('register')} onLogin={() => leaveIntro('login')} />;
  }

  const registering = view === 'register';
  const confirming = view === 'confirm-email';
  const title = account.mode !== 'signed-out' ? '云端账号'
    : confirming ? '输入邮箱验证码' : registering ? '创建灵屿账号' : '登录灵屿';

  return (
    <main className="min-h-dvh bg-[#f7f5f1] p-5 text-[#201e2b] sm:px-9 sm:py-10">
      <div className="mx-auto grid min-h-[calc(100dvh-2.5rem)] max-w-[1100px] content-center items-stretch gap-8 sm:min-h-[calc(100dvh-5rem)] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-0">
        <div aria-hidden="true" className="relative hidden min-h-[500px] flex-col justify-between overflow-hidden rounded-l-2xl bg-[#25253c] p-10 text-[#f7f5f1] md:flex">
          <span className="font-pixel text-2xl">灵屿</span>
          {/* 使用灵屿现有奇观，保留原像素边缘。 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/landmarks/starlight/starlight-origami-fleet/stage_4.png" width="180" height="148" alt="" className="mx-auto aspect-auto h-auto w-[72%] [image-rendering:pixelated]" />
          <p className="max-w-[16rem] text-base leading-7 text-[#ded9e8]">让每天的 AI 编程用量，慢慢长出一颗像素星球。</p>
        </div>

        <section aria-labelledby="cloud-account-title" aria-busy={busy} className="flex min-w-0 flex-col justify-center rounded-2xl bg-[#eeebe5] px-5 py-8 sm:px-9 md:rounded-l-none md:px-10 lg:px-14">
          <span aria-hidden="true" className="mb-6 font-pixel text-lg md:hidden">灵屿</span>
          <h1 id="cloud-account-title" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold leading-tight outline-none sm:text-[30px]">{title}</h1>
          {account.mode === 'error' && (
            <button type="button" className={secondary + ' mt-4 self-start'} onClick={() => void loadAccount()}>连接失败，重试</button>
          )}
          {account.mode === 'signed-out' && (confirming ? (
            <form onSubmit={submitVerifyForm} className="mt-4 grid gap-4">
              <p className="break-words text-sm leading-7 text-[#645e6b]">
                我们已向 <strong className="font-semibold text-[#201e2b]">{email}</strong> 发送了邮箱数字验证码（未收到请检查垃圾邮件），在下方输入即可直接完成注册并进入灵屿：
              </p>
              <label className="grid gap-2 text-sm font-medium">
                邮箱验证码
                <input
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6,8}"
                  maxLength={8}
                  required
                  autoFocus
                  placeholder="输入邮件中的数字验证码"
                  value={otpCode}
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '').slice(0, 8);
                    setOtpCode(digits);
                    setError('');
                  }}
                  className={`${fields} text-center font-mono text-2xl font-bold tracking-[0.35em]`}
                />
              </label>
              <button
                type="submit"
                disabled={busy || otpCode.length < 6}
                className="min-h-11 cursor-pointer rounded-lg bg-[#25253c] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {active === 'verify' ? '正在验证…' : '验证并进入灵屿'}
              </button>
              <div className="flex flex-wrap gap-x-4">
                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  className={secondary}
                  onClick={() => void submit('resend')}
                >
                  {active === 'resend'
                    ? '正在发送…'
                    : resendCooldown > 0
                      ? `${resendCooldown}s 后可重新发送`
                      : '重新发送验证码'}
                </button>
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView('register')}>
                  修改邮箱
                </button>
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView('login')}>
                  返回登录
                </button>
              </div>
            </form>
          ) : (
            <>
              <p className="mt-3 text-sm leading-6 text-[#645e6b]">
                {registering ? '用邮箱注册，接收验证码即可在多台设备养成同一颗星球。' : '登录后，本机用量会自动同步到你的星球。'}
              </p>
              <form key={view} onSubmit={submitForm} className="mt-6 grid gap-4">
                <label className="grid gap-2 text-sm font-medium">
                  邮箱
                  <input name="email" type="email" autoComplete="username" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} className={fields} />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  密码
                  <input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} required className={fields} />
                  {registering && <span className="text-sm font-normal text-[#645e6b]">至少 8 个字符</span>}
                </label>
                <button type="submit" disabled={busy} className="min-h-11 cursor-pointer rounded-lg bg-[#25253c] px-4 text-sm font-semibold text-white disabled:opacity-75">
                  {active === 'register' ? '正在发送验证码…' : active === 'login' ? '正在登录…' : registering ? '注册并发送验证码' : '登录'}
                </button>
              </form>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-[#645e6b]">
                {registering ? '已有账号？' : '还没有灵屿账号？'}
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView(registering ? 'login' : 'register')}>
                  {registering ? '去登录' : '创建账号'}
                </button>
              </div>
              <div className="flex flex-wrap gap-x-4">
                {allowGuestDemo && (
                  <button type="button" disabled={busy} className={secondary} onClick={() => setAuthPromptOpen(false)}>
                    ← 返回体验演示
                  </button>
                )}
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView('intro')}>观看引导</button>
              </div>
            </>
          ))}
          {notice && <p role="status" className="mt-3 text-sm leading-6 text-[#4b4377]">{notice}</p>}
          {error && <p role="alert" className="mt-3 text-sm leading-6 text-[#922d36]">{error}</p>}
        </section>
      </div>
    </main>
  );
}
