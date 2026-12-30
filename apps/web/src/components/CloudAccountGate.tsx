'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getAmbientEngine } from '@/audio/ambientEngine';
import { AmbientSoundControl } from './AmbientSoundControl';
import { CloudGrowthIntro } from './CloudGrowthIntro';
import { GuestSplitShell } from './GuestSplitShell';
import { PlanetLoadingStage } from './PlanetLoadingStage';
import { RobotBindingStage } from './RobotBindingStage';
import { drawRobotSprite2D, type RobotAnimRow } from '@/renderer/companionRobot';
import {
  computeRobotCelebrationMotion,
  drawRobotCelebrationParticles,
  type RobotCelebrationKind,
} from '@/renderer/robotPixelFx';
import type { CollectorToolId } from '@lingyu/collector';
import type { PlanetSnapshotResponse } from '@/server/store';
import type { BootAccountStatus } from '@/lib/bootSplash';
import { fetchCloudAccountWithRetry } from '@/lib/cloudAccountSession';
import {
  clearPendingPlanetCodeSync,
  getClientLogicalDate,
  loadPendingPlanetCodeSync,
  splitPlanetCodeBucketsByToday,
} from '@/lib/planetCodeBridge';
import { markRobotBound } from '@/lib/robotBinding';
import { getEmailOtpConfig, isPlausibleEmailVerificationInput } from '@/lib/emailOtpConfig';
import { trackEvent } from '@/lib/analytics';
import {
  CLOUD_INTRO_SEEN_STORAGE_KEY,
  hasSeenCloudIntro,
  resolveCloudGateAudioStage,
  resolveGuestSplitInitialStep,
  resolveInitialCloudGateView,
} from '@/lib/guestOnboardingFlow';

type AccountStatus =
  | { mode: 'loading' | 'local' | 'signed-out' | 'error' }
  | { mode: 'signed-in'; email: string };
type View = 'intro' | 'planet-code' | 'login' | 'register' | 'confirm-email';
type Action = 'login' | 'register' | 'verify' | 'resend' | 'logout';

const PIXEL_INPUT =
  'h-11 w-full border-2 border-[#39486d] bg-[#0e1424]/92 px-3.5 text-sm text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus-visible:border-[#ffdb92]';
const PIXEL_LINK =
  'min-h-9 cursor-pointer text-xs font-medium text-[#9cb0d4] underline decoration-[#9cb0d4]/45 underline-offset-4 transition-colors hover:text-[#f5efe0] disabled:cursor-default disabled:opacity-45 sm:text-sm';

const AUTH_BG_STARS = Array.from({ length: 28 }, (_, idx) => ({
  left: ((idx * 41 + 9) % 94) + 3,
  top: ((idx * 59 + 13) % 90) + 5,
  size: idx % 5 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#8ef0ff' : idx % 3 === 1 ? '#ffebaa' : '#b8c8e8',
  opacity: idx % 4 === 0 ? 0.38 : 0.2,
}));

export interface CloudSessionInfo {
  enabled: boolean;
  guestDemo?: boolean;
  restartGuestTutorial?: number;
  email?: string;
  logoutBusy?: boolean;
  onLogout?: () => void;
  onRequestLogin?: () => void;
  onRequestRegister?: () => void;
  onBindingAuth?: (mode: 'login' | 'register', tools: CollectorToolId[]) => void;
  bindingAccountForm?: ReactNode;
  bindingAuthBusy?: boolean;
  bindingAuthenticated?: boolean;
  onCloseBindingAuth?: () => void;
  bindingResume?: BindingAccountResume;
}

export interface BindingAccountResume {
  snapshot: PlanetSnapshotResponse;
  toolPreferences: CollectorToolId[];
}

const SESSION_EXPIRED_NOTICE = '登录状态已过期，请重新登录以恢复你的星球';

function toGateAccountStatus(
  initialAccount: BootAccountStatus | null | undefined,
  cloudAvailable: boolean,
  allowGuestDemo: boolean,
): AccountStatus {
  if (initialAccount) {
    if (initialAccount.mode === 'pending') return { mode: 'loading' };
    if (initialAccount.mode === 'guest-demo' || initialAccount.mode === 'signed-out') {
      return { mode: 'signed-out' };
    }
    if (initialAccount.mode === 'error') return { mode: 'error' };
    return initialAccount;
  }
  if (!cloudAvailable) {
    return allowGuestDemo ? { mode: 'signed-out' } : { mode: 'local' };
  }
  return { mode: 'loading' };
}

/** 左侧放大锐利灵屿像素小机器人（与 RobotBindingStage 一脉相承，无外框，支持步骤推进跳动与像素小爱心） */
function CloudAuthRobotAvatar({ busy, confirming }: { busy: boolean; confirming: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busyRef = useRef(busy);
  const confirmRef = useRef(confirming);
  const prevConfirmRef = useRef(confirming);
  const burstRef = useRef<{ startSec: number; kind: RobotCelebrationKind } | null>(null);
  const elapsedRef = useRef(0);
  busyRef.current = busy;
  confirmRef.current = confirming;

  useEffect(() => {
    if (confirming && !prevConfirmRef.current) {
      burstRef.current = { startSec: elapsedRef.current, kind: 'step' };
    }
    prevConfirmRef.current = confirming;
  }, [confirming]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const W = 144;
    const H = 144;
    let rafId = 0;
    let startTs = 0;
    let disposed = false;

    const drawFrame = (elapsedSec: number) => {
      elapsedRef.current = elapsedSec;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      const cx = Math.floor(W / 2);
      const groundY = H - 20;

      let row: RobotAnimRow = 4;
      let frameIdx = 0;
      let liftY = 0;

      if (reducedMotion) {
        row = 4;
        frameIdx = 0;
      } else if (busyRef.current) {
        row = 2;
        frameIdx = Math.floor(elapsedSec * 7.5) % 4;
        liftY = Math.round(8 + Math.sin(elapsedSec * 4.5) * 4);
      } else if (confirmRef.current) {
        row = 0;
        frameIdx = Math.floor(elapsedSec * 3.5) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.4) * 2);
      } else {
        row = 4;
        frameIdx = Math.floor(elapsedSec * 3.2) % 2;
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 2);
      }

      const burst = !reducedMotion ? burstRef.current : null;
      let burstAge = -1;
      if (burst) {
        burstAge = elapsedSec - burst.startSec;
        const motion = computeRobotCelebrationMotion(burstAge, burst.kind);
        if (motion.active) {
          liftY += motion.extraLiftY;
          if (motion.overrideRow !== null) {
            row = motion.overrideRow;
            frameIdx = motion.overrideFrame;
          }
        } else if (burstAge > 1.7) {
          burstRef.current = null;
        }
      }

      const shadowShrink = Math.min(8, Math.floor(liftY * 0.7));
      const shadowW = 54 - shadowShrink * 2;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.56)';
      ctx.fillRect(Math.round(cx - shadowW / 2) + 4, groundY - 2, Math.max(16, shadowW - 8), 8);
      ctx.fillRect(Math.round(cx - shadowW / 2), groundY, Math.max(24, shadowW), 4);

      if (!reducedMotion && busyRef.current) {
        ctx.fillStyle = '#7ef3ff';
        for (let i = 0; i < 6; i++) {
          const ang = elapsedSec * 2.6 + (i * Math.PI) / 3;
          ctx.fillRect(
            cx + Math.round(Math.cos(ang) * 52),
            groundY - 44 - liftY + Math.round(Math.sin(ang) * 22),
            3,
            3,
          );
        }
      }

      drawRobotSprite2D(ctx, row, frameIdx, cx, groundY - 4 - liftY, 5, {
        outlineColor: '#090e1c',
        emissiveGlow: true,
      });

      if (burst && burstAge >= 0) {
        drawRobotCelebrationParticles(ctx, cx, Math.max(22, groundY - 4 - liftY - 68), burstAge, burst.kind, 3);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return;
    }

    const loop = (ts: number) => {
      if (disposed) return;
      if (!startTs) startTs = ts;
      drawFrame(Math.max(0, (ts - startTs) / 1000));
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={144}
      height={144}
      aria-hidden="true"
      className="block shrink-0 [image-rendering:pixelated]"
      style={{ width: '144px', height: '144px' }}
    />
  );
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
  const isElectronDesktop =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { lingyuDesktop?: { isDesktop?: boolean } }).lingyuDesktop?.isDesktop);

  const [account, setAccount] = useState<AccountStatus>(() =>
    toGateAccountStatus(initialAccount, cloudAvailable, allowGuestDemo),
  );
  const [hadCloudSession, setHadCloudSession] = useState(
    () =>
      initialAccount?.mode === 'signed-in' ||
      (initialAccount?.mode === 'error' && Boolean(initialAccount.hasSessionCookie)),
  );
  const hadCloudSessionRef = useRef(hadCloudSession);
  hadCloudSessionRef.current = hadCloudSession;
  const initialSessionExpired =
    initialAccount?.mode === 'signed-out' && initialAccount.reason === 'expired';
  const [view, setView] = useState<View>(() =>
    initialSessionExpired
      ? 'login'
      : resolveInitialCloudGateView({
          allowGuestDemo,
          isElectronDesktop,
          introSeen: typeof window !== 'undefined' && hasSeenCloudIntro(window.localStorage),
        }),
  );
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [restartGuestTutorial, setRestartGuestTutorial] = useState(0);
  const [bindingTools, setBindingTools] = useState<CollectorToolId[] | null>(null);
  const [bindingAuthenticated, setBindingAuthenticated] = useState(false);
  const [bindingResume, setBindingResume] = useState<BindingAccountResume>();
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [active, setActive] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => (initialSessionExpired ? SESSION_EXPIRED_NOTICE : ''));
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(() =>
    initialSessionExpired ? SESSION_EXPIRED_NOTICE : '',
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busy = active !== null;
  const otpConfig = getEmailOtpConfig();

  useEffect(() => {
    const inPublicGuestError =
      allowGuestDemo && !isElectronDesktop && account.mode === 'error' && !hadCloudSession;
    if ((account.mode !== 'signed-out' && !inPublicGuestError) || bindingTools) return;
    if (allowGuestDemo && !isElectronDesktop) {
      getAmbientEngine().setJourneyStage(resolveCloudGateAudioStage(view));
      return;
    }
    if (allowGuestDemo && !authPromptOpen) return;
    getAmbientEngine().setJourneyStage(resolveCloudGateAudioStage(view));
  }, [account.mode, allowGuestDemo, isElectronDesktop, hadCloudSession, authPromptOpen, bindingTools, view]);

  const sessionCheck = useRef(0);

  async function loadAccount() {
    const check = ++sessionCheck.current;
    setBindingResume(undefined);
    const result = await fetchCloudAccountWithRetry();
    if (check !== sessionCheck.current) return;
    if (result.mode === 'local') {
      setAccount({ mode: 'local' });
    } else if (result.mode === 'signed-out') {
      let hadStoredSession = false;
      try {
        hadStoredSession = sessionStorage.getItem('lingyu-cloud-authed') === '1';
        sessionStorage.removeItem('lingyu-cloud-authed');
      } catch { /* ignore */ }
      const wasAuthed = hadCloudSessionRef.current || hadStoredSession;
      setHadCloudSession(false);
      setAccount({ mode: 'signed-out' });
      if (wasAuthed) window.dispatchEvent(new Event('lingyu-session-ended'));
      if (result.reason === 'expired' || wasAuthed) {
        switchView('login');
        setNotice(SESSION_EXPIRED_NOTICE);
        setSessionExpiredNotice(SESSION_EXPIRED_NOTICE);
      } else {
        setSessionExpiredNotice('');
      }
    } else if (result.mode === 'signed-in') {
      try { sessionStorage.setItem('lingyu-cloud-authed', '1'); } catch { /* ignore */ }
      setHadCloudSession(true);
      setSessionExpiredNotice('');
      setAccount({ mode: 'signed-in', email: result.email });
    } else {
      if (result.hasSessionCookie) {
        setHadCloudSession(true);
      }
      setAccount({ mode: 'error' });
    }
  }

  function handleResetSessionToLogin() {
    try { sessionStorage.removeItem('lingyu-cloud-authed'); } catch { /* ignore */ }
    setHadCloudSession(false);
    setAccount({ mode: 'signed-out' });
    switchView('login');
    setAuthPromptOpen(true);
  }

  function handleEnterGuestDemoFromError() {
    try { sessionStorage.removeItem('lingyu-cloud-authed'); } catch { /* ignore */ }
    setHadCloudSession(false);
    setAuthPromptOpen(false);
    if (view === 'intro') {
      leaveIntro(allowGuestDemo && !isElectronDesktop ? 'planet-code' : 'login');
    }
    setAccount({ mode: 'signed-out' });
  }

  useEffect(() => {
    try {
      if (sessionStorage.getItem('lingyu-cloud-authed') === '1') setHadCloudSession(true);
      if (hasSeenCloudIntro(localStorage)) {
        setView((current) =>
          current === 'intro'
            ? resolveInitialCloudGateView({ allowGuestDemo, isElectronDesktop, introSeen: true })
            : current,
        );
      }
    } catch {
      // 没有浏览器存储时仍可以进入引导。
    }
    if (cloudAvailable && (!initialAccount || initialAccount.mode === 'pending')) {
      void loadAccount();
    }
    const channel = new BroadcastChannel('lingyu-cloud-account');
    channelRef.current = channel;
    const verifyChangedSession = () => {
      if (!cloudAvailable) return;
      setAccount({ mode: 'loading' });
      void loadAccount();
    };
    channel.onmessage = verifyChangedSession;
    window.addEventListener('lingyu-session-rejected', verifyChangedSession);
    return () => {
      sessionCheck.current++;
      window.removeEventListener('lingyu-session-rejected', verifyChangedSession);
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

  function leaveIntro(next: 'login' | 'register' | 'planet-code') {
    try {
      localStorage.setItem(CLOUD_INTRO_SEEN_STORAGE_KEY, '1');
    } catch {
      // 浏览器禁用存储时仍可继续注册或登录。
    }
    switchView(next);
  }

  /** 注册/登录成功后，严格按 04:00 切日隔离今日与历史：仅今日桶写正式新星，历史桶仅在勾选时用于锻造 0 号回忆星 */
  async function flushPendingPlanetCodeSync(authenticatedEmail?: string) {
    if (typeof window === 'undefined') return;
    const pending = loadPendingPlanetCodeSync(window.sessionStorage);
    if (!pending) return;
    const todayLogicalDate =
      pending.receipt.usageInsights?.todayLogicalDate || getClientLogicalDate(new Date());
    const { todayBuckets, historyBuckets } = splitPlanetCodeBucketsByToday(
      pending.receipt.buckets,
      todayLogicalDate,
    );
    try {
      const hourlyRes = await fetch('/api/usage/hourly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buckets: todayBuckets,
          usageInsights: pending.receipt.usageInsights ?? {
            updatedAt: pending.receipt.generatedAt,
            windowDays: 60,
            todayLogicalDate,
            todayEffectiveTokens: pending.receipt.todayTokens,
            todayCacheReadTokens: 0,
            todayEstimatedUsd: 0,
            totalEffectiveTokens: pending.receipt.todayTokens,
            totalCacheReadTokens: 0,
            totalEstimatedUsd: 0,
            burnRatePerMin: 0,
            todayActiveMinutes: 0,
            byTool: [],
            byModel: [],
            detectedTools: pending.receipt.detectedTools,
          },
          deviceId: `key:${pending.receipt.machineHash}`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (hourlyRes.ok) {
        if (pending.wantMemoryPlanet && historyBuckets.length > 0) {
          await fetch('/api/galaxy/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'forge',
              memorySeed: pending.memoryPlanetSeed,
              memoryTheme: pending.memoryPlanetTheme,
              historyBuckets,
            }),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => undefined);
        } else {
          await fetch('/api/galaxy/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'skip' }),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => undefined);
        }
        if (pending.redeemNonce) {
          await fetch('/api/planet-code/claim', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pairId: pending.receipt.pairId,
              redeemNonce: pending.redeemNonce,
            }),
            signal: AbortSignal.timeout(6_000),
          }).catch(() => undefined);
        }
        markRobotBound(window.localStorage, authenticatedEmail?.trim().toLowerCase() || 'cloud');
        clearPendingPlanetCodeSync(window.sessionStorage);
      }
    } catch {
      // 网络失败时不丢弃暂存，后续可重试
    }
  }

  async function finishBindingAuth(tools: CollectorToolId[]) {
    const [accountResponse, planetResponse] = await Promise.all([
      fetch('/api/cloud/account', { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
      fetch('/api/planet', { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
    ]);
    if (!accountResponse.ok || !planetResponse.ok) {
      throw new Error('星球档案暂未读取成功，请重试。');
    }
    const [{ email: authenticatedEmail }, snapshot] = await Promise.all([
      accountResponse.json() as Promise<{ email: string }>,
      planetResponse.json() as Promise<PlanetSnapshotResponse>,
    ]);
    setBindingResume({ snapshot, toolPreferences: tools });
    setBindingTools(null);
    setBindingAuthenticated(false);
    setAccount({ mode: 'signed-in', email: authenticatedEmail });
    channelRef.current?.postMessage('session-changed');
  }

  async function submit(action: Action, payload?: { password?: FormDataEntryValue | null; code?: string }) {
    setActive(action);
    setError('');
    setNotice('');
    try {
      const pendingSync =
        action === 'register' && typeof window !== 'undefined'
          ? loadPendingPlanetCodeSync(window.sessionStorage)
          : null;
      const response = await fetch('/api/cloud/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          email: email.trim(),
          password: payload?.password,
          code: payload?.code,
          ...(action === 'register' && isElectronDesktop ? { bindingSource: 'desktop_local' } : {}),
          ...(action === 'register' && pendingSync?.redeemNonce
            ? { bindingProof: { pairId: pendingSync.receipt.pairId, redeemNonce: pendingSync.redeemNonce } }
            : {}),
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
          setNotice(`已重新发送 ${otpConfig.primaryLength} 位邮箱验证码，请查收收件箱或垃圾邮件。`);
        } else if (action === 'login') {
          setNotice(`该邮箱尚未完成验证，请输入 ${otpConfig.primaryLength} 位验证码或点击重新发送。`);
        }
        return;
      }
      if (result.next === 'login') {
        switchView('login');
        setNotice('邮箱验证已通过，请使用密码登录。');
        return;
      }
      if (action === 'logout') {
        sessionCheck.current++;
        try { sessionStorage.removeItem('lingyu-cloud-authed'); } catch { /* ignore */ }
        setHadCloudSession(false);
        setSessionExpiredNotice('');
        setEmail('');
        setBindingResume(undefined);
        switchView('login');
        setAuthPromptOpen(false);
        setAccount({ mode: 'signed-out' });
      } else {
        try { sessionStorage.setItem('lingyu-cloud-authed', '1'); } catch { /* ignore */ }
        setHadCloudSession(true);
        await flushPendingPlanetCodeSync(email.trim());
        if (bindingTools) {
          setBindingAuthenticated(true);
          await finishBindingAuth(bindingTools);
          return;
        }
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

  if (account.mode === 'local') return children({ enabled: false, guestDemo: allowGuestDemo });
  if (account.mode === 'signed-in') {
    return (
      <>
        {children({
          enabled: true,
          email: account.email,
          logoutBusy: busy,
          bindingResume,
          onLogout: () => void submit('logout'),
        })}
      </>
    );
  }

  if (account.mode === 'loading') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#13192b] p-4">
        <PlanetLoadingStage
          isDark
          label="正在同步你的星球…"
          detail="正在核验登录状态"
        />
      </main>
    );
  }

  if (allowGuestDemo && hadCloudSession && account.mode === 'error' && !authPromptOpen && !bindingTools) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#13192b] p-4">
        <PlanetLoadingStage
          isDark
          error="云端星主会话校验失败，请重试"
          onRetry={() => {
            setAccount({ mode: 'loading' });
            void loadAccount();
          }}
          secondaryActions={
            <>
              <button
                type="button"
                data-testid="cloud-session-relogin-btn"
                onClick={handleResetSessionToLogin}
                className="min-h-9 cursor-pointer border border-[#4a5d87] bg-[#182238] px-3.5 py-1.5 text-xs font-semibold text-[#d9e2f3] transition hover:border-[#ffdb92] hover:text-[#ffdb92]"
              >
                重新登录 / 切换账号
              </button>
              {allowGuestDemo && (
                <button
                  type="button"
                  data-testid="cloud-session-guest-demo-btn"
                  onClick={handleEnterGuestDemoFromError}
                  className={PIXEL_LINK}
                >
                  查看示范星球
                </button>
              )}
            </>
          }
        />
      </main>
    );
  }

  function openGuestAuth(next: 'login' | 'register') {
    switchView(next);
    setAuthPromptOpen(true);
    if (account.mode === 'error') void loadAccount();
  }

  function selectAuthMode(mode: 'register' | 'login') {
    if (mode === 'register' && allowGuestDemo && !bindingTools) {
      setRestartGuestTutorial((previous) => previous + 1);
      setAuthPromptOpen(false);
      switchView('login');
      return;
    }
    switchView(mode);
  }

  const registering = view === 'register';
  const confirming = view === 'confirm-email';
  const title =
    account.mode !== 'signed-out'
      ? '云端账号连接异常'
      : confirming
        ? '验证邮箱'
        : registering
          ? bindingTools ? '使用邮箱注册' : '先绑定你的灵屿云端账号'
          : '欢迎回来，登录你的灵屿星球';

  const accountForm = (
    <section
      aria-labelledby="cloud-account-title"
      aria-busy={busy}
      className="flex w-full max-w-[440px] flex-col"
    >
      {!bindingTools && (
        <p className="font-pixel-en text-[11px] tracking-[0.2em] text-[#7ef3ff]">STEP 01 · CLOUD ACCOUNT</p>
      )}
      <h2
        id="cloud-account-title"
        ref={headingRef}
        tabIndex={-1}
        className="mt-1.5 text-xl font-semibold leading-snug tracking-wide text-[#f5efe0] outline-none sm:text-2xl"
      >
        {title}
      </h2>

      {account.mode === 'error' && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void loadAccount()}
            className="cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 py-2.5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16]"
          >
            连接失败，点击重试
          </button>
          <button
            type="button"
            data-testid="cloud-form-relogin-btn"
            onClick={handleResetSessionToLogin}
            className="cursor-pointer border border-[#4a5d87] bg-[#182238] px-4 py-2.5 text-xs font-semibold text-[#d9e2f3] transition hover:border-[#ffdb92] hover:text-[#ffdb92]"
          >
            重新登录 / 切换账号
          </button>
          {allowGuestDemo && (
            <button
              type="button"
              data-testid="cloud-form-guest-demo-btn"
              onClick={handleEnterGuestDemoFromError}
              className={PIXEL_LINK}
            >
              查看示范星球
            </button>
          )}
        </div>
      )}

      {!bindingAuthenticated && account.mode === 'signed-out' &&
        (confirming ? (
          <form onSubmit={submitVerifyForm} className="mt-4 flex flex-col gap-4">
            <p className="break-words text-sm leading-relaxed text-[#b4c4e0]">
              确认邮件已发送到 <strong className="font-semibold text-[#ffdb92]">{email}</strong>。{otpConfig.sentHint}
            </p>
            <label className="grid gap-2 text-xs font-medium text-[#b4c4e0]">
              {otpConfig.inputLabel}
              <input
                name="code"
                type="text"
                autoComplete="one-time-code"
                maxLength={2048}
                required
                autoFocus
                placeholder={otpConfig.inputPlaceholder}
                value={otpCode}
                onChange={(event) => {
                  setOtpCode(event.target.value);
                  setError('');
                }}
                className={PIXEL_INPUT}
              />
            </label>
            <button
              type="submit"
              disabled={busy || !isPlausibleEmailVerificationInput(otpCode, otpConfig)}
              className="h-11 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-55"
            >
              {active === 'verify' ? '正在验证…' : '验证并继续'}
            </button>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                className={PIXEL_LINK}
                onClick={() => void submit('resend')}
              >
                {active === 'resend'
                  ? '正在发送…'
                  : resendCooldown > 0
                    ? `${resendCooldown}s 后可重新发送`
                    : '重新发送验证码'}
              </button>
              <button
                type="button"
                disabled={busy}
                className={PIXEL_LINK}
                onClick={() => switchView('register')}
              >
                修改邮箱
              </button>
              <button
                type="button"
                disabled={busy}
                className={PIXEL_LINK}
                onClick={() => switchView('login')}
              >
                返回登录
              </button>
            </div>
          </form>
        ) : (
          <>
            <div role="group" aria-label="账号操作" className="mt-4 grid grid-cols-2 gap-2">
              {(['register', 'login'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={view === mode}
                  disabled={busy}
                  onClick={() => selectAuthMode(mode)}
                  className="min-h-11 cursor-pointer border border-[#4a5d87] px-3 text-sm font-bold text-[#d9e2f3] hover:border-[#ffdb92] aria-pressed:border-[#ffdb92] aria-pressed:bg-[#ffdb92] aria-pressed:text-[#1a140d] disabled:opacity-60"
                >
                  {mode === 'register' ? '注册账号' : '登录'}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#b4c4e0]">
              {registering
                ? '我是你的绑定小机器人。先用邮箱创建账号，之后你的星球就能在多台设备同步养成。'
                : '登录后我会立即为你同步星球进度；老账号会直接回到你的星海。'}
            </p>
            <form key={view} onSubmit={submitForm} className="mt-5 flex flex-col gap-3.5">
              <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                邮箱
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  maxLength={254}
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={PIXEL_INPUT}
                />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-[#b4c4e0]">
                密码
                <input
                  name="password"
                  type="password"
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  minLength={registering ? 8 : undefined}
                  required
                  placeholder={registering ? '至少 8 个字符' : '输入密码'}
                  className={PIXEL_INPUT}
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="mt-1 h-11 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 disabled:opacity-65"
              >
                {active === 'register'
                  ? '正在发送确认邮件…'
                  : active === 'login'
                    ? '正在登录…'
                    : registering
                      ? '新建账号并发送确认邮件'
                      : '登录并进入灵屿'}
              </button>
            </form>
          </>
        ))}

      {bindingAuthenticated && bindingTools && !busy && (
        <button type="button" className={PIXEL_LINK} onClick={async () => {
          setActive('verify');
          setError('');
          try {
            await finishBindingAuth(bindingTools);
          } catch {
            setError('星球档案暂未读取成功，请重试。');
          } finally {
            setActive(null);
          }
        }}>
          重试读取星球档案
        </button>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs leading-relaxed text-[#8ef0ff]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-xs leading-relaxed text-[#ff9ea8]">
          {error}
        </p>
      )}
    </section>
  );

  const showPublicWebGuestFlow =
    allowGuestDemo &&
    !isElectronDesktop &&
    (account.mode === 'signed-out' || (account.mode === 'error' && !hadCloudSession));

  if ((account.mode === 'signed-out' || showPublicWebGuestFlow) && view === 'intro') {
    return (
      <CloudGrowthIntro
        onRegister={() => {
          trackEvent('onboarding_story_complete');
          if (isElectronDesktop) {
            leaveIntro('register');
          } else {
            leaveIntro('planet-code');
          }
        }}
        onLogin={() => leaveIntro('login')}
      />
    );
  }

  if (showPublicWebGuestFlow) {
    const guestStep = resolveGuestSplitInitialStep(view);
    return (
      <GuestSplitShell
        initialStep={guestStep}
        initialMode={guestStep === 'login' ? 'login' : 'bind'}
        initialNotice={guestStep === 'login' && sessionExpiredNotice ? sessionExpiredNotice : undefined}
        onAuthenticated={async () => {
          try { sessionStorage.setItem('lingyu-cloud-authed', '1'); } catch { /* ignore */ }
          setHadCloudSession(true);
          setSessionExpiredNotice('');
          setAuthPromptOpen(false);
          await loadAccount();
          channelRef.current?.postMessage('session-changed');
        }}
      />
    );
  }

  if (allowGuestDemo && !authPromptOpen && (account.mode === 'signed-out' || account.mode === 'error')) {
    return (
      <>
        {children({
          enabled: false,
          guestDemo: true,
          restartGuestTutorial,
          onRequestLogin: () => openGuestAuth('login'),
          onRequestRegister: () => openGuestAuth('register'),
          onBindingAuth: (mode, tools) => {
            switchView(mode);
            setBindingTools(tools);
            if (account.mode === 'error') void loadAccount();
          },
          bindingAccountForm: bindingTools ? accountForm : undefined,
          bindingAuthBusy: busy,
          bindingAuthenticated,
          onCloseBindingAuth: () => {
            setBindingTools(null);
            setEmail('');
            switchView('login');
          },
        })}
      </>
    );
  }

  if (account.mode === 'signed-out' && view === 'planet-code') {
    return (
      <RobotBindingStage
        open
        journeySound
        planetCodeMode
        alreadySignedIn={false}
        onSwitchToLogin={() => switchView('login')}
        onProceedToRegister={() => switchView('register')}
        onEnterDemo={
          allowGuestDemo
            ? () => {
                setAuthPromptOpen(false);
                switchView('login');
              }
            : undefined
        }
        onComplete={() => switchView('register')}
        onSkip={() => switchView('register')}
      />
    );
  }

  return (
    <main
      data-testid="cloud-auth-stage"
      className="relative flex min-h-dvh w-screen flex-col items-center justify-between overflow-hidden bg-[#13192b] px-5 py-6 text-[#f5efe0] sm:px-10 sm:py-8"
    >
      {/* 全屏极稀疏深空像素微星点（无任何白底卡片壳） */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {AUTH_BG_STARS.map((star, idx) => (
          <span
            key={idx}
            className="absolute block"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              backgroundColor: star.color,
              opacity: star.opacity,
            }}
          />
        ))}
      </div>

      {/* 顶部极简导航：左品牌字标 + 右返回体验演示 / 观看引导 */}
      <header className="relative z-10 flex w-full max-w-[880px] shrink-0 items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="font-pixel text-base tracking-[0.28em] text-[#ffdb92]">灵屿</span>
          <AmbientSoundControl biome="starlight" isDark compact journey />
        </div>
        <div className="flex items-center gap-4">
          {allowGuestDemo && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setAuthPromptOpen(false)}
              className="min-h-9 cursor-pointer text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] sm:text-sm"
            >
              返回体验演示
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => switchView('intro')}
            className="min-h-9 cursor-pointer text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] sm:text-sm"
          >
            观看引导
          </button>
        </div>
      </header>

      {/* 主体：全屏无框左像素小机器人 + 右像素对话表单 */}
      <div className="relative z-10 flex w-full max-w-[780px] flex-1 flex-col items-center justify-center gap-8 py-6 md:flex-row md:gap-12">
        <div className="flex shrink-0 flex-col items-center">
          <CloudAuthRobotAvatar busy={busy} confirming={confirming} />
        </div>

        {accountForm}
      </div>

      <div className="h-6 shrink-0" aria-hidden="true" />
    </main>
  );
}
