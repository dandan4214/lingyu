'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildSharedPlanetUrl,
  buildTileBlueprint,
  createRng,
  generatePlanet,
  hashString,
  MEDIUM_TAXONOMY,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type ResolvedTileState,
  type SharedPlanetPayload,
} from '@lingyu/engine';
import {
  DIORAMA_H,
  DIORAMA_W,
  DioramaRenderer,
  resolvePlanetTileVisual,
} from '@/renderer/dioramaRenderer';
import {
  PLANET_H,
  PLANET_W,
  PlanetRenderer,
  type PlanetTileRuntime,
} from '@/renderer/planetRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { ShareCardModal } from '@/components/ShareCardModal';
import { CosmicBackdrop } from '@/components/CosmicBackdrop';
import { PixelIcon } from '@/components/PixelIcons';
import { CoachRobot, RobotCoach, useCoachTyping } from '@/components/FirstLaunchCoach';
import {
  claimFirstPetCoachEntry,
  projectCoachPoint,
  type CoachRobotPose,
} from '@/lib/coachRobot';
import { AmbientSoundControl } from '@/components/AmbientSoundControl';
import { getAmbientEngine } from '@/audio/ambientEngine';
import { MiniOrbitLoadingRing, PlanetLoadingStage } from '@/components/PlanetLoadingStage';
import { isWorkspaceSessionRejected, workspacePlanetRequest } from '@/lib/cloudAccountSession';
import { resolveCompanionStageMode } from '@/lib/planetStageState';
import type { PlanetSnapshotResponse } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

function getStageProgressFromTier(tierCode: string): number {
  switch (tierCode) {
    case 'L1':
    case 'L2':
      return 1;
    case 'L3':
    case 'L4':
      return 2;
    case 'L5':
    case 'L6':
      return 3;
    case 'L7':
      return 4;
    default:
      return 0;
  }
}

declare global {
  interface Window {
    lingyuDesktop?: {
      isDesktop: boolean;
      platform?: string;
      openStudio: () => void;
      showPet?: () => void;
      hidePet: () => void;
      togglePet?: () => void;
      setAlwaysOnTop: (flag: boolean) => void;
      setHideDockIcon?: (flag: boolean) => void;
      setPetStyle?: (style: 'full' | 'mini') => void;
      setMiniHover?: (hovered: boolean) => void;
      startMiniDrag?: () => void;
      moveMiniDrag?: () => void;
      endMiniDrag?: () => void;
      syncNow?: () => Promise<{
        ok: boolean;
        at?: string;
        summary?: string;
        status?: number;
        code?: string | null;
        diagId?: string | null;
        queuedPending?: boolean;
      }>;
      reauthorizeDevice?: () => Promise<{ ok: boolean; error?: string; diagId?: string | null }>;
      getRuntimeStatus?: () => Promise<{
        runtimeActive: boolean;
        owner: string;
        deviceId: string;
        trayBackgroundSupported: boolean;
        lastSyncText: string;
        watcherDegraded?: boolean;
        watcherDiagId?: string | null;
        lastDiagId?: string | null;
        lastErrorCode?: string | null;
        pendingQueueCount?: number;
      }>;
      quitApp: () => void;
      setPetSize: (w: number, h: number) => void;
      onSwitchMode: (cb: (mode: 'tile' | 'planet') => void) => () => void;
      onPetStyleChange?: (cb: (style: 'full' | 'mini') => void) => () => void;
      onMiniTooltipSide?: (cb: (side: 'left' | 'right') => void) => () => void;
      onMiniTooltipLayout?: (cb: (layout: { side?: 'left' | 'right'; vAlign?: 'top' | 'bottom' }) => void) => () => void;
      onSyncDone?: (
        cb: (info: {
          ok: boolean;
          at?: string;
          summary?: string;
          status?: number;
          code?: string | null;
          diagId?: string | null;
          queuedPending?: boolean;
        }) => void,
      ) => () => void;
    };
  }
}

type PetCoachStep = 'pet-drag' | 'pet-mini' | 'pet-orbit' | 'pet-restore' | 'pet-back';

export function CompanionWidget({
  publicDemo = false,
  cloudAvailable = false,
  cloudEmail,
  embedded = false,
  initialDark = false,
  onReturn,
}: {
  publicDemo?: boolean;
  cloudAvailable?: boolean;
  cloudEmail?: string;
  embedded?: boolean;
  initialDark?: boolean;
  onReturn?: () => void;
}) {
  const canQueryAccount = !publicDemo || cloudAvailable;
  const [petFrameless, setPetFrameless] = useState(true);
  useLayoutEffect(() => {
    try {
      setPetFrameless(window.localStorage.getItem('lingyu-planet-frameless') !== '0');
    } catch { /* use the default theme */ }
  }, []);
  const [petStyle, setPetStyle] = useState<'full' | 'mini'>('full');
  const [petCoach, setPetCoach] = useState<PetCoachStep | null>(null);
  const [petCoachReturning, setPetCoachReturning] = useState(false);
  const petReturnOrigin = useRef<DOMRect | undefined>(undefined);
  const claimedPetScope = useRef<string | null>(null);
  const petCoachActive = petCoach !== null;
  const petCoachActiveRef = useRef(petCoachActive);
  petCoachActiveRef.current = petCoachActive;

  useEffect(() => {
    if (!embedded) return getAmbientEngine().attachStudio();
  }, [embedded]);

  useEffect(() => {
    getAmbientEngine().setJourneyStage(petCoachActive ? 'coach' : 'home');
  }, [petCoachActive]);

  function finishPetReturn() {
    petReturnOrigin.current = undefined;
    setPetCoach(null);
    setPetCoachReturning(false);
  }

  function finishPetCoach(origin?: DOMRect) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !getPetCoachPose()) {
      finishPetReturn();
      return;
    }
    petReturnOrigin.current = origin;
    setPetCoachReturning(true);
  }

  const [miniHovered, setMiniHovered] = useState(false);
  const [miniTooltipSide, setMiniTooltipSide] = useState<'left' | 'right'>('right');
  const [miniTooltipVAlign, setMiniTooltipVAlign] = useState<'top' | 'bottom'>('top');
  const [miniWebPos, setMiniWebPos] = useState<{ x: number; y: number } | null>(null);
  const miniDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [mode, setMode] = useState<'tile' | 'planet'>('tile');
  const [petDark, setPetDark] = useState(initialDark);
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [petOwner, setPetOwner] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [snapshotLoaded, setSnapshotLoaded] = useState(!canQueryAccount);
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasSnapshotRef = useRef(false);
  hasSnapshotRef.current = Boolean(snapshot);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareOrigin, setShareOrigin] = useState('https://lingyu.dandantv.site');
  const snapshotRequest = useRef(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const petSceneRef = useRef<HTMLDivElement>(null);
  const [panelOffset, setPanelOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const reset = () => setPanelOffset({ x: 0, y: 0 });
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);

  function movePanel(x: number, y: number) {
    const bounds = panelRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const left = bounds.left - panelOffset.x;
    const top = bounds.top - panelOffset.y;
    const right = bounds.right - panelOffset.x;
    const bottom = bounds.bottom - panelOffset.y;
    const limit = (value: number, min: number, max: number) => min <= max ? Math.min(max, Math.max(min, value)) : 0;
    setPanelOffset({
      x: limit(x, 4 - left, window.innerWidth - 4 - right),
      y: limit(y, 4 - top, window.innerHeight - 4 - bottom),
    });
  }

  const [landmarkLabel, setLandmarkLabel] = useState<string>('');
  const [registryReady, setRegistryReady] = useState(0);

  const dioramaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaImgDataRef = useRef<ImageData | null>(null);
  const planetImgDataRef = useRef<ImageData | null>(null);
  const rotRef = useRef({ y: 0.4, x: 0.25, dragging: false, lastX: 0, lastY: 0, moved: false });

  // 读取 URL 参数与 Electron 原生桌宠桥接（支持 ?mode=planet&petStyle=mini&frameless=1&desktop=1）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('mode') === 'planet') setMode('planet');
    if (sp.get('petStyle') === 'mini' || sp.get('mode') === 'mini') {
      setPetStyle('mini');
    }
    const desktopFlag = sp.get('desktop') === '1' || Boolean(window.lingyuDesktop?.isDesktop);
    if (desktopFlag) {
      setIsDesktopApp(true);
      document.documentElement.classList.add('lingyu-pet-transparent');
    }
    const { hostname, origin } = window.location;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) {
      setShareOrigin(origin);
    }
    const unsub = window.lingyuDesktop?.onSwitchMode((nextMode) => {
      setPetStyle('full');
      setMode(nextMode);
    });
    const unsubStyle = window.lingyuDesktop?.onPetStyleChange?.((nextStyle) => {
      setPetStyle(nextStyle === 'mini' ? 'mini' : 'full');
      setMiniHovered(nextStyle === 'mini' && petCoachActiveRef.current);
    });
    const unsubSide = window.lingyuDesktop?.onMiniTooltipSide?.((side) => {
      setMiniTooltipSide(side === 'left' ? 'left' : 'right');
    });
    const unsubLayout = window.lingyuDesktop?.onMiniTooltipLayout?.((layout) => {
      if (layout?.side) setMiniTooltipSide(layout.side === 'left' ? 'left' : 'right');
      if (layout?.vAlign) setMiniTooltipVAlign(layout.vAlign === 'bottom' ? 'bottom' : 'top');
    });
    return () => {
      document.documentElement.classList.remove('lingyu-pet-transparent');
      unsub?.();
      unsubStyle?.();
      unsubSide?.();
      unsubLayout?.();
    };
  }, []);

  useEffect(() => {
    if (petStyle === 'mini' && petCoachActive && isDesktopApp) {
      setMiniHovered(true);
      window.lingyuDesktop?.setMiniHover?.(true);
    }
  }, [petStyle, petCoachActive, isDesktopApp]);

  useEffect(() => {
    setPetCoach((step) => {
      if (petStyle === 'mini' && (step === 'pet-drag' || step === 'pet-mini')) return 'pet-orbit';
      if (petStyle === 'full' && (step === 'pet-orbit' || step === 'pet-restore')) return 'pet-back';
      return step;
    });
  }, [petStyle, petCoach]);

  const switchPetStyle = useCallback(
    (nextStyle: 'full' | 'mini') => {
      if (petCoachReturning) finishPetReturn();
      setPetStyle(nextStyle);
      setMiniHovered(false);
      if (isDesktopApp) {
        window.lingyuDesktop?.setPetStyle?.(nextStyle);
      }
    },
    [isDesktopApp, petCoachReturning],
  );

  // 初始化奇观注册表并订阅解码完成事件（让桌宠 3D 星球同步呈现 136 套奇观实景贴图）
  useEffect(() => {
    void landmarkStore.ensureRegistry().then(() => setRegistryReady((n) => n + 1));
    let timer: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setRegistryReady((n) => n + 1);
      }, 80);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // 拉取真实星球快照（支持桌面端、本机与公网云端已登录账号；仅纯静态无云端时跳过）
  const fetchSnapshot = useCallback(async () => {
    if (!canQueryAccount || document.hidden) return;
    const request = ++snapshotRequest.current;
    setSyncing(true);
    if (!hasSnapshotRef.current) {
      setLoadError(null);
    }
    try {
      const res = await fetch('/api/planet', workspacePlanetRequest(cloudEmail));
      if (request !== snapshotRequest.current) return;
      if (isWorkspaceSessionRejected(res.status) || res.status === 404) {
        if (isWorkspaceSessionRejected(res.status) && cloudAvailable && !publicDemo) {
          hasSnapshotRef.current = false;
          setSnapshot(null);
          setPetOwner(null);
          setPetCoach(null);
          if (embedded) window.dispatchEvent(new Event('lingyu-session-rejected'));
          else setLoadError('请先在主窗口登录灵屿账号');
          return;
        }
        if (!hasSnapshotRef.current) {
          setSnapshot(null);
          if (publicDemo) {
            setLoadError(null);
          } else {
            setLoadError(res.status === 401 ? '请先在主窗口登录灵屿账号' : '未找到星球档案，请重试');
          }
        }
        return;
      }
      if (!res.ok) {
        if (!hasSnapshotRef.current) {
          setLoadError(`同步失败（HTTP ${res.status}），请重试`);
        }
        return;
      }
      const data = (await res.json()) as PlanetSnapshotResponse;
      if (request !== snapshotRequest.current) return;
      setPetOwner(res.headers.get('x-lingyu-planet-owner'));
      setSnapshot(data);
      setLoadError(null);
      if (data.todayTileIndex !== null && data.todayTileIndex >= 0) {
        setSelectedIdx(data.todayTileIndex);
      } else {
        const firstLit = data.tiles.find((t) => t.lit);
        setSelectedIdx(firstLit ? firstLit.tileIndex : 0);
      }
    } catch {
      if (request === snapshotRequest.current && !hasSnapshotRef.current) {
        setLoadError('无法连接灵屿服务，请检查后重试');
      }
    } finally {
      if (request === snapshotRequest.current) {
        setSyncing(false);
        setSnapshotLoaded(true);
      }
    }
  }, [canQueryAccount, publicDemo, cloudAvailable, cloudEmail, embedded]);

  useEffect(() => {
    if (!canQueryAccount) return;
    void fetchSnapshot();
    const onVisibility = () => { if (!document.hidden) void fetchSnapshot(); };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(onVisibility, 60_000);
    const unsubSync = window.lingyuDesktop?.onSyncDone?.(() => void fetchSnapshot());
    const channel = new BroadcastChannel('lingyu-cloud-account');
    channel.onmessage = () => {
      hasSnapshotRef.current = false;
      setPetOwner(null);
      setPetCoach(null);
      setSnapshot(null);
      setSnapshotLoaded(false);
      setLoadError(null);
      void fetchSnapshot();
    };
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      snapshotRequest.current++;
      unsubSync?.();
      channel.close();
    };
  }, [fetchSnapshot, canQueryAccount]);

  const companionStage = resolveCompanionStageMode({
    canQueryAccount,
    publicDemo,
    hasSnapshot: Boolean(snapshot),
    snapshotLoaded,
    loadError,
  });
  // 仅当确认未登录（无真实 snapshot）且已加载完时才回退 18/30 Demo；加载中或拉取失败绝不渲染 LY-2026-A7！
  const isDemoFallback = companionStage === 'demo';
  const awaitingSnapshot = companionStage === 'loading';
  const hasInitialError = companionStage === 'error';
  const canRenderPlanet = companionStage === 'real' || companionStage === 'demo';
  const petScope = isDemoFallback ? 'demo' : petOwner;
  useLayoutEffect(() => {
    if (!canRenderPlanet || !petScope || claimedPetScope.current === petScope) return;
    claimedPetScope.current = petScope;
    setPetCoachReturning(false);
    setPetCoach(claimFirstPetCoachEntry(window.localStorage, petScope, petStyle === 'mini'));
  }, [canRenderPlanet, petScope, petStyle]);

  useEffect(() => {
    if (!isDesktopApp) return;
    const onVisibility = () => {
      if (document.hidden) {
        setPetCoach(null);
        setPetCoachReturning(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isDesktopApp]);

  const planetSeed = snapshot ? snapshot.planetSeed : 'LY-2026-A7';
  const themeOverride = snapshot ? snapshot.themeOverride : 'auto';
  const planet = useMemo(
    () => generatePlanet(planetSeed, themeOverride === 'auto' ? {} : { themeOverride }),
    [planetSeed, themeOverride],
  );

  const featuredDemoIdx = useMemo(
    () =>
      planet.tiles.find((t) => t.revealOrder === 17)?.index ??
      planet.tiles.find((t) => t.revealOrder === 0)?.index ??
      0,
    [planet],
  );

  useEffect(() => {
    if (isDemoFallback) {
      setSelectedIdx(featuredDemoIdx);
    }
  }, [isDemoFallback, featuredDemoIdx]);

  const resolvedAll: ResolvedTileState[] = useMemo(() => {
    const rng = createRng(hashString(`INIT_REC:${planet.seed}:${planet.theme}`));
    const ambs: AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];
    return planet.tiles.map((t, idx) => {
      const bp = buildTileBlueprint(t.seed, t.medium);
      const rec = snapshot?.tiles[idx];
      if (snapshot && rec) {
        return resolveTileState(bp, rec.tokens, t.revealOrder + 1, rec.ambience, {
          forceEasterEgg: rec.easterEggUnlocked,
        });
      }
      if (awaitingSnapshot || !isDemoFallback) {
        return resolveTileState(bp, 0, t.revealOrder + 1, 'noon');
      }
      const lit = t.revealOrder < 18;
      const baseTokens = idx === featuredDemoIdx ? 280_000 : Math.round(Math.pow(10, 4.1 + rng() * 2.7));
      const demoAmb: AmbienceType = ambs[Math.floor(rng() * ambs.length)]!;
      return resolveTileState(bp, lit ? baseTokens : 0, t.revealOrder + 1, demoAmb);
    });
  }, [planet, snapshot, isDemoFallback, awaitingSnapshot, featuredDemoIdx]);

  const activeState = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const activeRecord = snapshot?.tiles[selectedIdx];
  const persistedLandmarkId = activeRecord?.landmarkId ?? null;

  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    if (mode !== 'planet' && petStyle !== 'mini') return [];
    return resolvedAll.map((st, idx) => {
      const persistedId = snapshot?.tiles[idx]?.landmarkId ?? null;
      const { thumb, miniature, miniatureAnchor, glowAnchors } = resolvePlanetTileVisual(st, { persistedLandmarkId: persistedId });
      return {
        index: idx,
        lit: st.tokens >= 1000,
        tokens: st.tokens,
        heroSpecies: st.activeSlots[0]?.species ?? 'tree',
        phase: (idx * 0.7) % 6.28,
        thumb,
        miniature,
        miniatureAnchor,
        landmarks: glowAnchors,
      };
    });
  }, [mode, petStyle, resolvedAll, snapshot, registryReady]);

  // 同步 DioramaRenderer 状态
  useEffect(() => {
    if (!dioramaRef.current) {
      dioramaRef.current = new DioramaRenderer({ enableLandmarks: true });
    }
    const r = dioramaRef.current;
    r.setShowGrid(false);
    r.setLandmarkConfig(null, null, persistedLandmarkId);
    r.loadState(activeState);
    const info = r.getActiveLandmarkInfo();
    setLandmarkLabel(info ? `${info.meta.name} · ${info.stage.label}` : '');
  }, [activeState, persistedLandmarkId, registryReady]);

  useEffect(() => {
    return () => {
      dioramaRef.current?.dispose();
      dioramaRef.current = null;
    };
  }, []);

  // 节能节流渲染循环（P2 性能优化：默认 16fps 省电渲染，拖拽星球瞬时升至 30fps，窗口不可见自动暂停 + ImageData 零分配复用）
  useEffect(() => {
    if (!canRenderPlanet) return;
    let raf = 0;
    let lastRender = performance.now();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);

      if ((typeof document !== 'undefined' && document.hidden) || shareOpen) {
        lastRender = now;
        return;
      }

      const isPlanetRender = petStyle === 'mini' || mode === 'planet';
      const targetFps =
        petStyle === 'mini'
          ? 14
          : mode === 'planet' && rotRef.current.dragging
            ? 30
            : 16;
      const minIntervalMs = 1000 / targetFps;
      const elapsedMs = now - lastRender;
      if (elapsedMs < minIntervalMs) {
        return;
      }
      const dt = Math.min(0.1, elapsedMs / 1000);
      lastRender = now;
      const time = now / 1000;

      if (!isPlanetRender) {
        const cv = dioramaCanvasRef.current;
        const renderer = dioramaRef.current;
        if (cv && renderer) {
          if (cv.width !== DIORAMA_W || cv.height !== DIORAMA_H) {
            cv.width = DIORAMA_W;
            cv.height = DIORAMA_H;
            dioramaImgDataRef.current = null;
          }
          const ctx = cv.getContext('2d');
          if (ctx) {
            if (!dioramaImgDataRef.current) {
              dioramaImgDataRef.current = ctx.createImageData(DIORAMA_W, DIORAMA_H);
            }
            renderer.setHideRobot(petCoachActive);
            renderer.renderFrame(ctx, dioramaImgDataRef.current, time, dt, 'breezy', 1);
            const info = renderer.getActiveLandmarkInfo();
            if (info) {
              const nextLabel = `${info.meta.name} · ${info.stage.label}`;
              setLandmarkLabel((prev) => (prev === nextLabel ? prev : nextLabel));
            }
          }
        }
      } else {
        const cv = planetCanvasRef.current;
        if (cv) {
          if (!planetRendererRef.current) {
            planetRendererRef.current = new PlanetRenderer();
          }
          if (cv.width !== PLANET_W || cv.height !== PLANET_H) {
            cv.width = PLANET_W;
            cv.height = PLANET_H;
            planetImgDataRef.current = null;
          }
          const ctx = cv.getContext('2d');
          if (ctx) {
            if (!rotRef.current.dragging) {
              rotRef.current.y += dt * (petStyle === 'mini' ? 0.24 : 0.16);
            }
            if (!planetImgDataRef.current) {
              planetImgDataRef.current = ctx.createImageData(PLANET_W, PLANET_H);
            }
            planetRendererRef.current.renderFrame(
              ctx,
              planetImgDataRef.current,
              planet,
              runtimeTiles,
              rotRef.current.y,
              rotRef.current.x,
              -1,
              petStyle === 'mini' ? -1 : selectedIdx,
              isDesktopApp || petStyle === 'mini' ? true : petDark,
              time,
              true,
            );
          }
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [canRenderPlanet, mode, petStyle, planet, runtimeTiles, selectedIdx, isDesktopApp, petDark, shareOpen, petCoachActive]);

  // 点击今日地皮触发专属奇观交互
  const handleDioramaClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cv = dioramaCanvasRef.current;
    const renderer = dioramaRef.current;
    if (!cv || !renderer) return;
    const rect = cv.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * DIORAMA_W;
    const my = ((e.clientY - rect.top) / rect.height) * DIORAMA_H;
    renderer.interactAt(mx, my);
  };

  // 拖拽旋转 3D 星球 / 点击某块地皮切入微缩箱
  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true;
    rotRef.current.moved = false;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rotRef.current.dragging) return;
    const dx = e.clientX - rotRef.current.lastX;
    const dy = e.clientY - rotRef.current.lastY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) rotRef.current.moved = true;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    rotRef.current.y += dx * 0.01;
    // 与主页面星球一致：上滑 (dy < 0) 增大 rotX 使下方转上来，下滑 (dy > 0) 减小 rotX 使上方转下来
    rotRef.current.x = Math.max(-1.1, Math.min(1.1, rotRef.current.x - dy * 0.01));
  };

  const handlePlanetPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = rotRef.current.moved;
    rotRef.current.dragging = false;
    if (wasMoved) return;
    const cv = planetCanvasRef.current;
    const pr = planetRendererRef.current;
    if (!cv || !pr) return;
    const rect = cv.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    const hit = pr.hitMap[py * PLANET_W + px] ?? -1;
    if (hit >= 0) {
      setSelectedIdx(hit);
      setMode('tile');
    }
  };

  const planetName = snapshot?.planetName || `${planet.name} #${snapshot?.planetNumber ?? 1}`;
  const litDays = isDemoFallback ? resolvedAll.filter((s) => s.tokens >= 1000).length : (snapshot?.litDays ?? 0);
  const todayTokens = isDemoFallback ? activeState.tokens : (snapshot?.todayTokens ?? activeState.tokens);
  const totalTokens = isDemoFallback
    ? resolvedAll.reduce((acc, s) => acc + (s.tokens >= 1000 ? s.tokens : 0), 0)
    : (snapshot?.totalTokens ?? activeState.tokens);
  const burnRatePerMin = isDemoFallback
    ? 4_200
    : (snapshot?.usageInsights?.burnRatePerMin ?? 0);
  const stageSteps = getStageProgressFromTier(activeState.tier.code);
  const activeCanvasRef = mode === 'tile' && petStyle !== 'mini' ? dioramaCanvasRef : planetCanvasRef;

  const handleMiniPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const curX = miniWebPos?.x ?? Math.round(rect.left);
    const curY = miniWebPos?.y ?? Math.round(rect.top);
    miniDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: curX,
      originY: curY,
      moved: false,
    };
    if (isDesktopApp) {
      window.lingyuDesktop?.startMiniDrag?.();
    }
  };

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = miniDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) >= 5) {
      drag.moved = true;
    }
    if (isDesktopApp) {
      window.lingyuDesktop?.moveMiniDrag?.();
    } else if (drag.moved && typeof window !== 'undefined') {
      const nextX = Math.min(window.innerWidth - 76, Math.max(8, Math.round(drag.originX + dx)));
      const nextY = Math.min(window.innerHeight - 76, Math.max(8, Math.round(drag.originY + dy)));
      setMiniWebPos({ x: nextX, y: nextY });
      setMiniTooltipSide(nextX > window.innerWidth - 268 ? 'left' : 'right');
    }
  };

  const handleMiniPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = miniDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const wasDrag = drag.moved;
    miniDragRef.current = null;

    if (isDesktopApp) {
      window.lingyuDesktop?.endMiniDrag?.();
      if (petCoachActive) {
        setMiniHovered(true);
        window.lingyuDesktop?.setMiniHover?.(true);
      } else if (!wasDrag) {
        window.lingyuDesktop?.openStudio();
      }
      return;
    }

    if (wasDrag && miniWebPos && typeof window !== 'undefined') {
      // Web 演示端同样提供柔和边缘吸附（靠顶部或左右 28px 自动贴边）
      const threshold = 28;
      const maxX = Math.max(8, window.innerWidth - 76);
      const maxY = Math.max(8, window.innerHeight - 76);
      let snappedX = miniWebPos.x;
      let snappedY = miniWebPos.y;
      if (snappedX <= threshold) snappedX = 8;
      else if (maxX - snappedX <= threshold) snappedX = maxX;
      if (snappedY <= threshold) snappedY = 8;
      else if (snappedY > maxY) snappedY = maxY;
      setMiniWebPos({ x: snappedX, y: snappedY });
      setMiniTooltipSide(snappedX > window.innerWidth - 268 ? 'left' : 'right');
    } else if (!wasDrag) {
      setMiniHovered((h) => !h);
    }
  };

  const handleMiniHoverChange = (hovered: boolean) => {
    if (isDesktopApp && petCoachActive && !hovered) return;
    setMiniHovered(hovered);
    if (isDesktopApp) {
      window.lingyuDesktop?.setMiniHover?.(hovered);
    }
  };

  const companionSharePayload = useMemo<SharedPlanetPayload>(() => {
    const litEntries = resolvedAll
      .map((st, idx) => ({ st, idx, landmarkId: snapshot?.tiles[idx]?.landmarkId ?? null }))
      .filter((x) => x.st.tokens >= 1000);
    return {
      planetNumber: snapshot?.planetNumber ?? 1,
      planetSeed,
      planetName,
      themeOverride,
      totalTokens,
      dominantAmbience: activeState.ambience,
      hasManualEntries: Boolean(snapshot?.hasManualEntries),
      tiles: litEntries.map((x) => ({
        tileIndex: x.idx,
        tokens: x.st.tokens,
        ambience: x.st.ambience,
        landmarkId: x.landmarkId,
        easterEggUnlocked: x.st.hiddenDiscovery !== null,
      })),
    };
  }, [resolvedAll, snapshot, planetSeed, planetName, themeOverride, totalTokens, activeState.ambience]);

  const companionShareUrl = useMemo(
    () => buildSharedPlanetUrl({ ...companionSharePayload, hideMetrics: true }, shareOrigin),
    [companionSharePayload, shareOrigin],
  );

  const getPetCoachPose = (position = true): CoachRobotPose | null => {
    const actual = dioramaRef.current?.getRobotCoachPose();
    const look = {
      form: actual?.form ?? MEDIUM_TAXONOMY[activeState.medium].primaryForm,
      facing: actual?.facing ?? 1 as const,
    };
    if (!position) return { x: 0, y: 0, ...look };
    const canvas = activeCanvasRef.current;
    if (!canvas?.getClientRects().length) return null;
    const showingTile = mode === 'tile' && petStyle === 'full';
    const point = showingTile ? (actual?.x ? actual : null)
      : planetRendererRef.current?.getVisibleTilePoint(selectedIdx)
        ?? (planetImgDataRef.current ? { x: canvas.width / 2, y: canvas.height / 2 } : null);
    if (!point) return null;
    return {
      ...projectCoachPoint(canvas, point),
      ...look,
    };
  };

  const orbitHelp = isDesktopApp
    ? '鼠标移到小球上就能看用量。按住小球可以拖动。'
    : '把鼠标移到小球上，或轻点小球，就能看用量。按住小球可以拖动。';
  const petMessages: Record<PetCoachStep, string> = {
    'pet-drag': '按住左上角的小圆点，就能拖动小窗。',
    'pet-mini': '点「微缩态」，把小窗收成一颗自转小球。',
    'pet-orbit': orbitHelp,
    'pet-restore': isDesktopApp ? '点「恢复小窗」，就能回到完整桌宠。' : '点「陪伴小窗」，就能恢复今天的地块和 3D 星球。',
    'pet-back': '好啦，我回地块上待会儿。你忙你的，我就在这儿！',
  };
  const nativeMiniMessage = canRenderPlanet && isDesktopApp && petStyle === 'mini' && petCoach && !petCoachReturning
    ? petMessages[petCoach] : '';
  const nativeMiniTyping = useCoachTyping(nativeMiniMessage);
  const petDialogue = canRenderPlanet && petCoach && (
    <RobotCoach sceneRef={petSceneRef} step={petCoach} pose={getPetCoachPose} returning={petCoachReturning}
      returnOrigin={petReturnOrigin.current} onReturned={finishPetReturn}
      message={petMessages[petCoach]} onSkip={petCoach === 'pet-drag' ? finishPetCoach : undefined}
      nextLabel={petCoach === 'pet-back' ? '好' : petCoach === 'pet-mini' ? '切换微缩态'
        : petCoach === 'pet-restore' ? '恢复小窗' : '下一步'}
      onNext={() => {
        switch (petCoach) {
          case 'pet-drag': setPetCoach('pet-mini'); break;
          case 'pet-mini': switchPetStyle('mini'); break;
          case 'pet-orbit': setPetCoach('pet-restore'); break;
          case 'pet-restore': switchPetStyle('full'); break;
          case 'pet-back': finishPetCoach(); break;
        }
      }}
    />
  );

  function webReturnControl(label: string) {
    const title = '返回灵屿主屏';
    const className = 'px-console-btn flex cursor-pointer items-center gap-1 px-2 py-1 text-[11px] font-bold';
    const content = <><PixelIcon name="arrowLeft" size={12} /><span>{label}</span></>;
    return onReturn
      ? <button type="button" onClick={onReturn} title={title} className={className}>{content}</button>
      : <Link href="/" title={title} className={className}>{content}</Link>;
  }

  if (petStyle === 'mini') {
    const tooltipVerticalClass = isDesktopApp
      ? miniTooltipVAlign === 'bottom'
        ? 'bottom-0'
        : 'top-0'
      : miniWebPos && miniWebPos.y < 36
        ? 'top-0'
        : miniWebPos && typeof window !== 'undefined' && miniWebPos.y > window.innerHeight - 130
          ? 'bottom-0'
          : 'top-1/2 -translate-y-1/2';

    const miniOrbitNode = (
      <div
        onMouseEnter={() => handleMiniHoverChange(true)}
        onMouseLeave={() => handleMiniHoverChange(false)}
        className="relative h-[72px] w-[72px] shrink-0"
      >
        {/* 56px 紧凑微缩自转像素星球本体：以自身固定尺寸为唯一布局锚点，悬停时 0px 位移 */}
        <div
          role="button"
          data-tour-anchor="pet-orbit"
          tabIndex={0}
          aria-label={`${planetName} 微缩自转星球挂件`}
          title={isDesktopApp ? `${orbitHelp} 单击打开灵屿主界面。` : orbitHelp}
          onPointerDown={handleMiniPointerDown}
          onPointerMove={handleMiniPointerMove}
          onPointerUp={handleMiniPointerUp}
          onPointerCancel={() => {
            if (miniDragRef.current && isDesktopApp) {
              window.lingyuDesktop?.endMiniDrag?.();
              if (petCoachActive) window.lingyuDesktop?.setMiniHover?.(true);
            }
            miniDragRef.current = null;
          }}
          onFocus={() => handleMiniHoverChange(true)}
          onBlur={() => handleMiniHoverChange(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (isDesktopApp) window.lingyuDesktop?.openStudio();
              else setMiniHovered((h) => !h);
            }
          }}
          className="lingyu-no-drag relative flex h-[72px] w-[72px] shrink-0 touch-none cursor-grab items-center justify-center active:cursor-grabbing"
        >
          {awaitingSnapshot ? (
            <MiniOrbitLoadingRing />
          ) : hasInitialError ? (
            <MiniOrbitLoadingRing error onRetry={() => void fetchSnapshot()} />
          ) : (
            <>
              <canvas
                ref={planetCanvasRef}
                width={PLANET_W}
                height={PLANET_H}
                className="h-[56px] w-[56px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                style={{ imageRendering: 'pixelated' }}
              />
              <span
                className="pointer-events-none absolute right-2 bottom-2 h-2 w-2 border border-[#080b12] bg-[#5be37d]"
                aria-hidden="true"
              />
            </>
          )}
        </div>

        {/* 鼠标悬停浮出的极简像素信息气泡：absolute 脱离文档流 + pl-3/pr-3 无缝透明桥接热区 */}
        {miniHovered && (
          <div
            className={`pointer-events-auto absolute z-30 ${tooltipVerticalClass} ${
              miniTooltipSide === 'left' ? 'right-full pr-3' : 'left-full pl-3'
            }`}
          >
            {nativeMiniMessage && petCoach ? (
              <div className="lingyu-no-drag px-deck-panel flex w-[176px] items-center gap-1 p-1.5 text-[#f3ecda]" aria-label="桌宠讲解">
                <CoachRobot pose={getPetCoachPose} flight={null} talking={nativeMiniTyping.reading} />
                <div className="min-w-0 text-[11px] leading-snug">
                  <p className="sr-only" role="status">{nativeMiniMessage}</p>
                  <p aria-hidden="true">{nativeMiniTyping.text}</p>
                  {!nativeMiniTyping.reading && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {petCoach === 'pet-back' ? (
                        <button type="button" onClick={(event) => {
                          const origin = event.currentTarget.closest('[aria-label="桌宠讲解"]')
                            ?.querySelector('canvas')?.getBoundingClientRect();
                          if (origin?.width && origin.height) finishPetCoach(origin);
                          else finishPetReturn();
                        }}>好</button>
                      ) : petCoach === 'pet-orbit'
                        ? <button type="button" onClick={() => setPetCoach('pet-restore')}>下一步</button>
                        : <button type="button" onClick={() => switchPetStyle('full')}>恢复小窗</button>}
                    </div>
                  )}
                </div>
              </div>
            ) : (
            <div
              data-testid="mini-orbit-tooltip"
              className="px-deck-panel flex w-[176px] flex-col gap-1.5 p-2.5 text-[#f3ecda]"
            >
              {awaitingSnapshot ? (
                <div className="flex flex-col gap-1 text-[11px]">
                  <span className="font-pixel text-[#ffcb70]">ORBIT SYNC</span>
                  <span className="text-[#9eb0cf]">正在同步你的星球…</span>
                </div>
              ) : hasInitialError ? (
                <div className="flex flex-col gap-2 text-[11px]">
                  <span className="font-bold text-[#ff9b9b]">{loadError || '星球同步失败'}</span>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void fetchSnapshot()}
                    className="px-btn-deck-active flex cursor-pointer items-center justify-center gap-1 px-2 py-1 text-[11px] font-bold disabled:opacity-60"
                  >
                    <PixelIcon name="sync" size={11} />
                    <span>{syncing ? '重试中…' : '重试'}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-pixel truncate text-[11px] font-bold text-[#ffcb70]">{planetName}</span>
                    <span className="font-pixel-en shrink-0 text-[10px] text-[#9eb0cf]">{litDays}/30</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-[#9eb0cf]">今日有效</span>
                    <span className="font-bold tabular-nums text-[#f3ecda]">{fmtTokens(todayTokens)} TOK</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-[#9eb0cf]">近 1h 速率</span>
                    <span className="font-bold tabular-nums text-[#5be37d]">
                      {burnRatePerMin > 0 ? `${fmtTokens(burnRatePerMin)}/min` : '休息中'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    <span className="font-pixel-en text-[10px] text-[#9eb0cf]">S{Math.max(1, stageSteps)}</span>
                    <div className="grid flex-1 grid-cols-4 gap-1" aria-label="S1 至 S4 成长进度">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-2 border border-[#080b12] ${
                            step <= stageSteps
                              ? step === 4
                                ? 'bg-[#ebb043]'
                                : 'bg-[#5be37d]'
                              : 'bg-[#1f2b42]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}
              {isDesktopApp && (
                <div className="lingyu-no-drag flex justify-between gap-1 text-[10px]">
                  <button type="button" onClick={() => switchPetStyle('full')}>恢复小窗</button>
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>
    );

    if (isDesktopApp) {
      return (
        <main
          data-studio-theme={petFrameless ? 'universe' : 'console'}
          data-theme-night="true"
          className={`flex h-screen w-screen overflow-hidden bg-transparent p-1.5 select-none ${
            miniTooltipSide === 'left' ? 'justify-end' : 'justify-start'
          } ${miniTooltipVAlign === 'bottom' ? 'items-end' : 'items-start'}`}
        >
          {miniOrbitNode}
          {petCoachReturning && petDialogue}
        </main>
      );
    }

    return (
      <main
        data-studio-theme={petFrameless ? 'universe' : 'console'}
        data-theme-night={petDark}
        className={`relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden p-4 select-none ${
          petFrameless ? 'bg-[var(--universe-bg)] text-[var(--universe-fg)]' : 'px-console-desk'
        }`}
      >
        <CosmicBackdrop dark={petDark} />

        {/* Web 端 /companion 模式切换顶栏：独立固定定位在上方居中，拖动小球时严格 0px 位移 */}
        <div
          data-testid="mini-top-bar"
          className="px-console-cartridge fixed top-6 left-1/2 z-40 inline-flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 p-1 text-xs font-bold"
        >
          <button
            type="button"
            onClick={() => switchPetStyle('mini')}
            className="px-console-tab-active flex cursor-pointer items-center gap-1 px-2.5 py-1"
          >
            <PixelIcon name="planet" size={12} />
            <span>微缩小球</span>
          </button>
          <button
            type="button"
            data-tour-anchor="pet-restore"
            onClick={() => switchPetStyle('full')}
            className="px-console-tab flex cursor-pointer items-center gap-1 px-2.5 py-1"
          >
            <PixelIcon name="pet" size={12} />
            <span>陪伴小窗</span>
          </button>
          <button
            type="button"
            onClick={() => setPetDark((d) => !d)}
            title={petDark ? '切换为白昼星域背景' : '切换为深空星夜背景'}
            className="px-console-btn flex cursor-pointer items-center justify-center px-2 py-1"
          >
            <PixelIcon name={petDark ? 'sun' : 'moon'} size={12} />
          </button>
          {webReturnControl('返回主屏')}
        </div>

        <div
          style={
            miniWebPos
              ? { position: 'fixed', left: `${miniWebPos.x}px`, top: `${miniWebPos.y}px`, zIndex: 30 }
              : undefined
          }
          className="relative z-20"
        >
          {miniOrbitNode}
        </div>
        <div ref={petSceneRef} aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-24 bottom-4" />
        {petDialogue}
      </main>
    );
  }

  return (
    <main
      data-studio-theme={petFrameless ? 'universe' : 'console'}
      data-theme-night={petDark}
      className={`group relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden p-2 select-none ${
        isDesktopApp ? 'bg-transparent text-zinc-100' : petFrameless ? 'bg-[var(--universe-bg)] text-[var(--universe-fg)]' : 'px-console-desk'
      }`}
    >
      {/* Web 端纯净悬浮全屏动态像素昼夜宇宙背景（白天陨石带 / 黑夜流星与星海） */}
      {!isDesktopApp && <CosmicBackdrop dark={petDark} />}

      {/* 纯净无框悬浮桌宠主容器（Web 与桌面端统一无外框） */}
      <div
        ref={panelRef}
        style={isDesktopApp ? undefined : { transform: `translate(${panelOffset.x}px, ${panelOffset.y}px)` }}
        className={`relative z-10 flex w-[420px] max-w-[94vw] flex-col items-center gap-2 p-2 ${!isDesktopApp && !petFrameless ? 'px-console-chassis' : ''}`}
      >
        {/* 顶部极简控制条：桌面端悬停浮现，Web 端保持干净无多余徽标 */}
        <div
          className={`flex w-full flex-wrap items-center justify-between gap-2 transition-opacity duration-200 ${
            isDesktopApp && !petCoachActive ? 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="lingyu-no-drag px-console-cartridge inline-flex shrink-0 whitespace-nowrap p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode('tile')}
              className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 ${
                mode === 'tile' ? 'px-console-tab-active' : 'px-console-tab'
              }`}
            >
              <PixelIcon name="tile" size={12} />
              <span>今日地块</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('planet')}
              className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 ${
                mode === 'planet' ? 'px-console-tab-active' : 'px-console-tab'
              }`}
            >
              <PixelIcon name="planet" size={12} />
              <span>3D 星球</span>
            </button>
          </div>

          <div className="lingyu-no-drag flex items-center gap-1.5 whitespace-nowrap">
            <AmbientSoundControl
              biome={activeState.medium}
              isDark={isDesktopApp || petDark}
              compact
            />
            <button
              type="button"
              data-tour-anchor="pet-mini"
              onClick={() => switchPetStyle('mini')}
              title="切换为微缩自转星球挂件（Mini Orbit）"
              className="px-console-btn flex cursor-pointer items-center gap-1 px-2 py-1 text-[11px] font-bold"
            >
              <PixelIcon name="planet" size={11} />
              <span>微缩态</span>
            </button>
            {!isDesktopApp && (
              <button
                type="button"
                onClick={() => setPetDark((d) => !d)}
                title={petDark ? '切换为白昼星域背景' : '切换为深空星夜背景'}
                className="px-console-btn flex cursor-pointer items-center justify-center px-2 py-1 text-[11px]"
              >
                <PixelIcon name={petDark ? 'sun' : 'moon'} size={12} />
              </button>
            )}
            {!isDemoFallback && (
              <button
                type="button"
                onClick={async () => {
                  setSyncing(true);
                  try {
                    if (window.lingyuDesktop?.syncNow) {
                      await window.lingyuDesktop.syncNow();
                    } else {
                      await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                    }
                    await fetchSnapshot();
                  } catch {
                    // ignore transient sync failure in pet bar
                  } finally {
                    setSyncing(false);
                  }
                }}
                disabled={syncing}
                title="立即同步 Token 数据"
                className="px-console-btn flex cursor-pointer items-center justify-center px-2 py-1 text-[11px] disabled:opacity-50"
              >
                <PixelIcon name="sync" size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              title="生成高清分享名片"
              className="px-console-btn flex cursor-pointer items-center justify-center px-2 py-1 text-[11px]"
            >
              <PixelIcon name="link" size={12} />
            </button>
            {isDesktopApp ? (
              <button
                type="button"
                onClick={() => window.lingyuDesktop?.openStudio()}
                title="切回灵屿主窗口"
                className="px-console-btn flex cursor-pointer items-center gap-1 px-2 py-1 text-[11px] font-bold"
              >
                <PixelIcon name="external" size={12} />
              </button>
            ) : (
              webReturnControl('主屏')
            )}
          </div>
        </div>

        {/* 核心像素渲染区（完全无框；边缘留白或左上角小点可拖动窗口，星球本体默认拖拽旋转） */}
        <div
          ref={petSceneRef}
          className={`relative flex w-full items-center justify-center ${
            isDesktopApp ? 'lingyu-drag-region h-[min(76vw,calc(100dvh-110px),320px)]' : 'h-[min(76vw,320px)] sm:h-[320px]'
          }`}
        >
          {/* 左上角小拖动手柄点：桌面端拖动整个悬浮窗口，Web 端拖动悬浮位置 */}
          {isDesktopApp ? (
            <div
              data-tour-anchor="pet-drag"
              title="按住拖移桌宠位置"
              className="lingyu-drag-region absolute top-1 left-1 z-20 flex h-5 w-5 cursor-move items-center justify-center rounded-full border border-[#ffcb70]/50 bg-[#141928]/70 opacity-0 transition-opacity duration-200 group-hover:opacity-90"
              style={petCoach === 'pet-drag' ? { opacity: 1 } : undefined}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#ffcb70]" />
            </div>
          ) : (
            <button
              type="button"
              data-tour-anchor="pet-drag"
              aria-label="拖动陪伴浮窗"
              aria-description="也可用方向键移动小窗"
              title="按住拖动浮窗位置"
              className="absolute top-1 left-1 z-20 flex h-5 w-5 touch-none cursor-grab items-center justify-center rounded-full border border-[#ffcb70]/60 bg-[#141928]/75 opacity-0 transition-opacity duration-200 group-hover:opacity-95 focus-visible:opacity-100 active:cursor-grabbing"
              style={petCoach === 'pet-drag' ? { opacity: 1 } : undefined}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: panelOffset.x, dy: panelOffset.y };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const drag = dragRef.current;
                if (drag?.id === event.pointerId) movePanel(drag.dx + event.clientX - drag.x, drag.dy + event.clientY - drag.y);
              }}
              onLostPointerCapture={() => { dragRef.current = null; }}
              onKeyDown={(event) => {
                const direction = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
                if (!direction) return;
                event.preventDefault();
                movePanel(panelOffset.x + direction[0]!, panelOffset.y + direction[1]!);
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#ffcb70]" />
            </button>
          )}

          {awaitingSnapshot || hasInitialError ? (
            <div className="lingyu-no-drag flex h-full w-full items-center justify-center">
              <PlanetLoadingStage
                compact
                isDark={isDesktopApp || petDark}
                label="正在同步你的星球…"
                error={hasInitialError ? loadError || '星球同步失败，请重试' : null}
                retrying={syncing}
                onRetry={() => void fetchSnapshot()}
              />
            </div>
          ) : mode === 'tile' ? (
            <canvas
              ref={dioramaCanvasRef}
              onClick={handleDioramaClick}
              title="点一点试试互动"
              className="lingyu-no-drag h-auto max-h-[305px] max-w-full cursor-pointer drop-shadow-[0_14px_22px_rgba(0,0,0,0.42)]"
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <canvas
              ref={planetCanvasRef}
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              title="拖拽旋转星球 · 点击地块进入微缩箱"
              className="lingyu-no-drag aspect-square h-auto w-[300px] max-w-full touch-none cursor-grab active:cursor-grabbing drop-shadow-[0_16px_30px_rgba(0,0,0,0.45)]"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
        </div>

        {/* 底部极简信息条：Web 与桌面端统一默认隐藏，鼠标悬停浮现；只保留名字、天数和 Token */}
        <div className="px-lcd-panel flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
          {awaitingSnapshot || hasInitialError ? (
            <span className="truncate font-bold text-[#9eb0cf]">
              {hasInitialError ? (loadError || '星球同步失败') : '正在同步你的星球…'}
            </span>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-pixel-en shrink-0 border-2 border-[#080b12] bg-[#ebb043] px-1.5 py-0.5 text-[10px] font-bold text-[#1e1610]">
                  {activeState.tier.code}
                </span>
                <span className="truncate font-bold text-[#f3ecda]">
                  {mode === 'tile' ? landmarkLabel || `地块 #${selectedIdx + 1}` : planetName}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-[11px]">
                <span className="font-pixel-en text-[#ffcb70]">{litDays}/30 天</span>
                <span className="font-pixel-en text-[#f3ecda]">{fmtTokens(todayTokens)} TOK</span>
              </div>
            </>
          )}
        </div>
      </div>

      {petDialogue}

      {/* 分享名片弹窗 */}
      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        planetNumber={snapshot?.planetNumber ?? 1}
        planetSeed={planetSeed}
        planetName={planetName}
        theme={planet.theme}
        litDays={litDays}
        todayTokens={todayTokens}
        totalTokens={totalTokens}
        hasManualEntries={Boolean(snapshot?.hasManualEntries)}
        shareUrl={companionShareUrl}
        sharePayload={companionSharePayload}
        shareOrigin={shareOrigin}
        tierLabel={`${activeState.tier.code} ${activeState.tier.backendName}`}
        landmarkName={landmarkLabel.split(' · ')[0] ?? ''}
        medium={activeState.medium}
        ambience={activeState.ambience}
        litFlags={resolvedAll.map((s) => s.tokens >= 1000)}
        sourceCanvasRef={activeCanvasRef}
      />
    </main>
  );
}
