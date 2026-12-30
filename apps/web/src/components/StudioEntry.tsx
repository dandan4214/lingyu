'use client';

import { useEffect, useRef, useState } from 'react';
import { CompanionWidget } from './CompanionWidget';
import LingyuStudio from './LingyuStudio';
import { CloudAccountGate } from './CloudAccountGate';
import { BootSplashScreen } from './BootSplashScreen';
import { getAmbientEngine } from '@/audio/ambientEngine';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import {
  collectTodayLandmarkAssets,
  markBootSplashSeen,
  runBootPreload,
  shouldPlayBootSplash,
  type BootAccountStatus,
  type BootAccountsPayload,
  type BootPreloadResult,
} from '@/lib/bootSplash';
import type { PlanetSnapshotResponse } from '@/server/store';
import { fetchCloudAccountWithRetry, workspacePlanetRequest } from '@/lib/cloudAccountSession';

type BootPhase = 'booting' | 'fading' | 'done';

const FADE_OUT_MS = 300;

async function detectBrowserAccount(): Promise<BootAccountStatus> {
  const result = await fetchCloudAccountWithRetry();
  if (result.mode === 'signed-out') {
    let hadPreviousSession = false;
    try {
      hadPreviousSession = window.sessionStorage.getItem('lingyu-cloud-authed') === '1';
      window.sessionStorage.removeItem('lingyu-cloud-authed');
    } catch {
      // ignore
    }
    return result.reason === 'expired' || hadPreviousSession
      ? { mode: 'signed-out', reason: 'expired' }
      : { mode: 'signed-out' };
  }
  if (result.mode === 'signed-in') {
    try {
      window.sessionStorage.setItem('lingyu-cloud-authed', '1');
    } catch {
      // ignore
    }
    return { mode: 'signed-in', email: result.email };
  }
  return result;
}

async function triggerBrowserSync(
  timeoutMs: number,
): Promise<{ ok: boolean; snapshot?: PlanetSnapshotResponse | null }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ days: 30 }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, snapshot: null };
    const data = (await res.json()) as { snapshot?: PlanetSnapshotResponse };
    return { ok: true, snapshot: data.snapshot ?? null };
  } catch {
    return { ok: false, snapshot: null };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchBrowserPlanet(email?: string): Promise<PlanetSnapshotResponse | null> {
  try {
    const res = await fetch('/api/planet', workspacePlanetRequest(email));
    if (!res.ok) return null;
    return (await res.json()) as PlanetSnapshotResponse;
  } catch {
    return null;
  }
}

async function fetchBrowserAccounts(): Promise<BootAccountsPayload | null> {
  try {
    const res = await fetch('/api/accounts', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as BootAccountsPayload;
    return {
      activeAccountId: data.activeAccountId ?? 'default',
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
    };
  } catch {
    return null;
  }
}

async function waitBrowserFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await document.fonts.ready;
  } catch {
    // ignore font loading failures
  }
}

export default function StudioEntry({
  publicDemo,
  cloudAvailable = false,
}: {
  publicDemo: boolean;
  cloudAvailable?: boolean;
}) {
  const [petRoute, setPetRoute] = useState(false);
  const [petCoaching, setPetCoaching] = useState(false);
  const [petInitialDark, setPetInitialDark] = useState(false);

  useEffect(() => {
    const syncRoute = () => {
      setPetRoute(window.location.pathname === '/companion');
      setPetCoaching(new URLSearchParams(window.location.search).get('coach') === '1');
    };
    const resetPetRoute = () => {
      if (window.location.pathname !== '/companion') return;
      window.history.replaceState(null, '', '/');
      syncRoute();
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('lingyu-session-ended', resetPetRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('lingyu-session-ended', resetPetRoute);
    };
  }, []);

  const navigation = {
    suspended: petRoute,
    onOpenWebPet: (coach = false, dark = false) => {
      window.history.pushState({ lingyuEmbeddedPet: true }, '', coach ? '/companion?coach=1' : '/companion');
      setPetCoaching(coach);
      setPetInitialDark(dark);
      setPetRoute(true);
    },
  };

  const renderWorkspace = (studio: React.ReactNode, demo: boolean, email?: string) => (
    <>
      <div hidden={petRoute} inert={petRoute}>{studio}</div>
      {petRoute && (
        <CompanionWidget
          publicDemo={demo}
          cloudAvailable={cloudAvailable}
          cloudEmail={email}
          embedded
          startCoach={petCoaching}
          initialDark={petInitialDark}
          onReturn={() => window.history.back()}
        />
      )}
    </>
  );

  const [bootPhase, setBootPhase] = useState<BootPhase>('booting');
  const [progress, setProgress] = useState(0.08);
  const [statusText, setStatusText] = useState('正在核验登录状态…');
  const [preloadResult, setPreloadResult] = useState<BootPreloadResult | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => getAmbientEngine().attachStudio(), []);

  useEffect(() => {
    let cancelled = false;
    const isDesktop = Boolean(window.lingyuDesktop?.isDesktop);
    const shouldPlay = shouldPlayBootSplash({
      search: window.location.search,
      sessionStorage: window.sessionStorage,
      isDesktop,
    });

    if (!shouldPlay) {
      setBootPhase('done');
      return () => {
        cancelled = true;
      };
    }

    // 每次刷新/冷启动均展示启动页像素图标，不按同会话屏蔽
    markBootSplashSeen(window.sessionStorage);

    let verifiedEmail: string | undefined;
    void runBootPreload({
      publicDemo,
      cloudAvailable,
      onProgress: (update) => {
        if (cancelled) return;
        setProgress(update.progress);
        setStatusText(update.statusText);
      },
      detectAccount: async () => {
        const account = await detectBrowserAccount();
        if (account.mode === 'signed-in') verifiedEmail = account.email;
        return account;
      },
      loadRegistry: () => landmarkStore.load(),
      waitFonts: waitBrowserFonts,
      triggerSync: async (timeout) => {
        const result = await triggerBrowserSync(timeout);
        return cloudAvailable ? { ok: result.ok } : result;
      },
      fetchPlanet: () => fetchBrowserPlanet(verifiedEmail),
      fetchAccounts: fetchBrowserAccounts,
      preloadTodayLandmark: (snapshot, registry) => {
        const assets = collectTodayLandmarkAssets(snapshot, registry);
        for (const asset of assets) {
          landmarkStore.getBitmap(asset.src, asset.anchorX, asset.anchorY);
        }
      },
    }).then((result) => {
      if (cancelled) return;
      setPreloadResult(result);
      setProgress(1);
      setBootPhase('fading');
      fadeTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setBootPhase('done');
      }, FADE_OUT_MS);
    });

    return () => {
      cancelled = true;
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [publicDemo, cloudAvailable]);

  // 启动画面播放中仅渲染全屏深靛蓝启动页，避免底层先闪出二次 PlanetLoadingStage
  const contentReady = bootPhase !== 'booting';

  const renderApp = () => {
    if (publicDemo && !cloudAvailable) {
      return renderWorkspace(<LingyuStudio {...navigation} publicDemo allowDemoPet />, true);
    }
    return (
      <CloudAccountGate
        allowGuestDemo={cloudAvailable}
        cloudAvailable={cloudAvailable}
        initialAccount={preloadResult?.account ?? null}
      >
        {(session) =>
          renderWorkspace(session.guestDemo ? (
            <LingyuStudio
              key="guest-demo"
              {...navigation}
              publicDemo
              allowDemoPet={publicDemo}
              restartGuestTutorial={session.restartGuestTutorial}
              onCloudLogin={session.onRequestLogin}
              onCloudRegister={session.onRequestRegister}
              onBindingAccountAuth={session.onBindingAuth}
              bindingAccountForm={session.bindingAccountForm}
              bindingAuthBusy={session.bindingAuthBusy}
              bindingAuthenticated={session.bindingAuthenticated}
              onCloseBindingAccountAuth={session.onCloseBindingAuth}
            />
          ) : (
            <LingyuStudio
              {...navigation}
              key={session.enabled ? `cloud-${session.email ?? 'user'}` : 'local'}
              cloud={session.enabled}
              cloudEmail={session.email}
              cloudLogoutBusy={session.logoutBusy}
              onCloudLogout={session.onLogout}
              initialSnapshot={
                session.bindingResume?.snapshot ??
                (session.enabled &&
                preloadResult?.account.mode === 'signed-in' &&
                preloadResult.account.email === session.email
                  ? preloadResult.snapshot
                  : !session.enabled
                    ? (preloadResult?.snapshot ?? null)
                    : null)
              }
              bindingAccountResume={session.bindingResume}
              initialAccounts={preloadResult?.accounts}
              initialActiveAccountId={preloadResult?.activeAccountId}
            />
          ), Boolean(session.guestDemo), session.email)
        }
      </CloudAccountGate>
    );
  };

  return (
    <>
      {contentReady ? renderApp() : null}
      {bootPhase !== 'done' ? (
        <BootSplashScreen
          progress={progress}
          statusText={statusText}
          fadingOut={bootPhase === 'fading'}
        />
      ) : null}
    </>
  );
}
