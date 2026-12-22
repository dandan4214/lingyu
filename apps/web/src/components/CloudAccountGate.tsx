'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CloudGrowthIntro } from './CloudGrowthIntro';

type AccountStatus =
  | { mode: 'loading' | 'local' | 'signed-out' | 'error' }
  | { mode: 'signed-in'; email: string };
type View = 'intro' | 'login' | 'register' | 'confirm-email';
type Action = 'login' | 'register' | 'resend' | 'logout';

const fields = 'h-11 w-full rounded-lg border border-[#d7d0c5] bg-white px-3 text-base text-[#201e2b] outline-none focus-visible:border-[#4b4377] focus-visible:ring-2 focus-visible:ring-[#4b4377]/25';
const secondary = 'min-h-11 cursor-pointer text-sm font-medium text-[#4b4377] underline decoration-[#4b4377]/40 underline-offset-4 disabled:cursor-default disabled:text-[#706a77]';

export function CloudAccountGate({ children }: { children: (cloud: boolean) => ReactNode }) {
  const [account, setAccount] = useState<AccountStatus>({ mode: 'loading' });
  const [view, setView] = useState<View>('intro');
  const [email, setEmail] = useState('');
  const [active, setActive] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const channelRef = useRef<BroadcastChannel | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busy = active !== null;

  async function loadAccount() {
    try {
      const response = await fetch('/api/cloud/account', { cache: 'no-store' });
      if (response.status === 404) setAccount({ mode: 'local' });
      else if (response.status === 401) setAccount({ mode: 'signed-out' });
      else if (response.ok) setAccount({ mode: 'signed-in', email: (await response.json()).email });
      else setAccount({ mode: 'error' });
    } catch {
      setAccount({ mode: 'error' });
    }
  }

  useEffect(() => {
    try {
      if (localStorage.getItem('lingyu-cloud-intro-seen')) setView('login');
    } catch {
      // 没有浏览器存储时仍可以进入引导。
    }
    void loadAccount();
    const channel = new BroadcastChannel('lingyu-cloud-account');
    channelRef.current = channel;
    channel.onmessage = () => {
      setAccount({ mode: 'loading' });
      void loadAccount();
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, []);

  useEffect(() => {
    if (account.mode === 'signed-out') headingRef.current?.focus();
  }, [account.mode, view]);

  function switchView(next: View) {
    setView(next);
    setError('');
    setNotice('');
  }

  function leaveIntro(next: 'login' | 'register') {
    try {
      localStorage.setItem('lingyu-cloud-intro-seen', '1');
    } catch {
      // 浏览器禁用存储时仍可继续注册或登录。
    }
    switchView(next);
  }

  async function submit(action: Action, password?: FormDataEntryValue | null) {
    setActive(action);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/cloud/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email: email.trim(), password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (result.next === 'confirm-email') {
        switchView('confirm-email');
        if (action === 'resend') setNotice('已请求重新发送，请检查收件箱或垃圾邮件。');
        return;
      }
      if (action === 'logout') {
        setEmail('');
        switchView('login');
        setAccount({ mode: 'signed-out' });
      } else {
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
    void submit(view === 'register' ? 'register' : 'login', form.get('password'));
  }

  if (account.mode === 'local') return children(false);
  if (account.mode === 'signed-in') {
    return (
      <>
        {children(true)}
        <div className="lingyu-no-drag fixed bottom-2 left-3 z-30 flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--card)] px-3 py-1 text-xs text-[var(--fg)]">
          <span>{account.email}</span>
          <button type="button" disabled={busy} className="cursor-pointer underline" onClick={() => void submit('logout')}>退出</button>
          {error && <span role="alert">{error}</span>}
        </div>
      </>
    );
  }

  if (account.mode === 'signed-out' && view === 'intro') {
    return <CloudGrowthIntro onRegister={() => leaveIntro('register')} onLogin={() => leaveIntro('login')} />;
  }

  const registering = view === 'register';
  const confirming = view === 'confirm-email';
  const title = account.mode !== 'signed-out' ? '云端账号'
    : confirming ? '查收确认邮件' : registering ? '创建灵屿账号' : '登录灵屿';

  return (
    <main className="min-h-dvh bg-[#f7f5f1] p-5 text-[#201e2b] sm:px-9 sm:py-10">
      <div className="mx-auto grid min-h-[calc(100dvh-2.5rem)] max-w-[1100px] content-center items-stretch gap-8 sm:min-h-[calc(100dvh-5rem)] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-0">
        <div aria-hidden="true" className="relative hidden min-h-[500px] flex-col justify-between overflow-hidden rounded-l-2xl bg-[#25253c] p-10 text-[#f7f5f1] md:flex">
          <span className="font-pixel text-2xl">灵屿</span>
          {/* 使用灵屿现有奇观，保留原像素边缘。 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/landmarks/starlight/starlight-origami-fleet/stage_4.png" width="180" height="148" alt="" className="mx-auto aspect-auto h-auto w-[72%] [image-rendering:pixelated]" />
          <p className="max-w-[16rem] text-base leading-7 text-[#ded9e8]">用 Claude Code 或 Codex，让每天的 Token 用量长出一颗像素星球。</p>
        </div>

        <section aria-labelledby="cloud-account-title" aria-busy={busy} className="flex min-w-0 flex-col justify-center rounded-2xl bg-[#eeebe5] px-5 py-8 sm:px-9 md:rounded-l-none md:px-10 lg:px-14">
          <span aria-hidden="true" className="mb-6 font-pixel text-lg md:hidden">灵屿</span>
          <h1 id="cloud-account-title" ref={headingRef} tabIndex={-1} className="text-2xl font-semibold leading-tight outline-none sm:text-[30px]">{title}</h1>
          {account.mode === 'loading' && <p role="status" className="mt-4 text-sm text-[#645e6b]">正在连接云端</p>}
          {account.mode === 'error' && (
            <button type="button" className={secondary + ' mt-4 self-start'} onClick={() => void loadAccount()}>连接失败，重试</button>
          )}
          {account.mode === 'signed-out' && (confirming ? (
            <div className="mt-4 grid gap-4">
              <p className="break-words text-sm leading-7 text-[#645e6b]">
                请在 <strong className="font-semibold text-[#201e2b]">{email}</strong> 的收件箱或垃圾邮件中查找确认链接。打开链接后，回到这里登录。
              </p>
              <button type="button" disabled={busy} className="min-h-11 cursor-pointer rounded-lg bg-[#25253c] px-4 text-sm font-semibold text-white disabled:opacity-75" onClick={() => switchView('login')}>去登录</button>
              <div className="flex flex-wrap gap-x-4">
                <button type="button" disabled={busy} className={secondary} onClick={() => void submit('resend')}>
                  {active === 'resend' ? '正在发送…' : '重新发送邮件'}
                </button>
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView('register')}>修改邮箱</button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-3 text-sm leading-6 text-[#645e6b]">
                {registering ? '用邮箱注册。确认邮箱后，即可在多台设备养成同一颗星球。' : '登录后，本机会同步小时 Token 用量到你的星球。'}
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
                  {active === 'register' ? '正在注册…' : active === 'login' ? '正在登录…' : registering ? '注册并发送确认邮件' : '登录'}
                </button>
              </form>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-[#645e6b]">
                {registering ? '已有账号？' : '还没有灵屿账号？'}
                <button type="button" disabled={busy} className={secondary} onClick={() => switchView(registering ? 'login' : 'register')}>
                  {registering ? '去登录' : '创建账号'}
                </button>
              </div>
              <button type="button" disabled={busy} className={secondary + ' self-start'} onClick={() => switchView('intro')}>观看引导</button>
            </>
          ))}
          {notice && <p role="status" className="mt-3 text-sm leading-6 text-[#4b4377]">{notice}</p>}
          {error && <p role="alert" className="mt-3 text-sm leading-6 text-[#922d36]">{error}</p>}
        </section>
      </div>
    </main>
  );
}
