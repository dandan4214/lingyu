'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildSharedPlanetUrl,
  buildTileBlueprint,
  createRng,
  generatePlanet,
  hashString,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type ResolvedTileState,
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
import type { PlanetSnapshotResponse } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

function formatCountdown(iso?: string): string {
  if (!iso) return '04:00 定格';
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return '即将定格';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hrs}h ${String(mins).padStart(2, '0')}m 后定格`;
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
      syncNow?: () => Promise<{ ok: boolean; at?: string; summary?: string }>;
      quitApp: () => void;
      setPetSize: (w: number, h: number) => void;
      onSwitchMode: (cb: (mode: 'tile' | 'planet') => void) => () => void;
      onSyncDone?: (cb: (info: { ok: boolean; at?: string; summary?: string }) => void) => () => void;
    };
  }
}

export function CompanionWidget({ publicDemo = false }: { publicDemo?: boolean }) {
  const [mode, setMode] = useState<'tile' | 'planet'>('tile');
  const [pureMode, setPureMode] = useState(false);
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [snapshot, setSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [demoBoostTokens, setDemoBoostTokens] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareOrigin, setShareOrigin] = useState('https://lingyu.dandantv.site');
  const snapshotRequest = useRef(0);
  const panelRef = useRef<HTMLDivElement>(null);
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
  const [countdown, setCountdown] = useState<string>('04:00 定格');
  const [registryReady, setRegistryReady] = useState(0);

  const dioramaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaImgDataRef = useRef<ImageData | null>(null);
  const planetImgDataRef = useRef<ImageData | null>(null);
  const rotRef = useRef({ y: 0.4, x: 0.25, dragging: false, lastX: 0, lastY: 0, moved: false });

  // 读取 URL 参数与 Electron 原生桌宠桥接（支持 ?mode=planet&frameless=1&desktop=1）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('mode') === 'planet') setMode('planet');
    const desktopFlag = sp.get('desktop') === '1' || Boolean(window.lingyuDesktop?.isDesktop);
    if (sp.get('frameless') === '1' || sp.get('pure') === '1' || desktopFlag) {
      setPureMode(true);
    }
    if (desktopFlag) {
      setIsDesktopApp(true);
      document.documentElement.classList.add('lingyu-pet-transparent');
    }
    const { hostname, origin } = window.location;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) {
      setShareOrigin(origin);
    }
    const unsub = window.lingyuDesktop?.onSwitchMode((nextMode) => setMode(nextMode));
    return () => {
      document.documentElement.classList.remove('lingyu-pet-transparent');
      unsub?.();
    };
  }, []);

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

  // 拉取真实星球快照（公开演示版跳过本地 API 请求，避免静态站点 404 与数据穿帮）
  const fetchSnapshot = useCallback(async () => {
    if (publicDemo) return;
    const request = ++snapshotRequest.current;
    setSyncing(true);
    try {
      const res = await fetch('/api/planet', { cache: 'no-store' });
      if (request !== snapshotRequest.current) return;
      if (res.status === 401) setSnapshot(null);
      if (!res.ok) return;
      const data = (await res.json()) as PlanetSnapshotResponse;
      if (request !== snapshotRequest.current) return;
      setSnapshot(data);
      if (data.todayTileIndex !== null && data.todayTileIndex >= 0) {
        setSelectedIdx(data.todayTileIndex);
      } else {
        const firstLit = data.tiles.find((t) => t.lit);
        setSelectedIdx(firstLit ? firstLit.tileIndex : 0);
      }
    } catch {
      // fallback to demo seed
    } finally {
      if (request === snapshotRequest.current) setSyncing(false);
    }
  }, [publicDemo]);

  useEffect(() => {
    if (publicDemo) return;
    void fetchSnapshot();
    const timer = setInterval(() => void fetchSnapshot(), 60_000);
    const unsubSync = window.lingyuDesktop?.onSyncDone?.(() => void fetchSnapshot());
    const channel = new BroadcastChannel('lingyu-cloud-account');
    channel.onmessage = () => {
      setSnapshot(null);
      void fetchSnapshot();
    };
    return () => {
      clearInterval(timer);
      unsubSync?.();
      channel.close();
    };
  }, [fetchSnapshot, publicDemo]);

  // 倒计时刷新
  useEffect(() => {
    setCountdown(publicDemo ? '在线演示桌宠' : formatCountdown(snapshot?.nextFreezeIso));
    if (publicDemo) return;
    const t = setInterval(() => setCountdown(formatCountdown(snapshot?.nextFreezeIso)), 30_000);
    return () => clearInterval(t);
  }, [snapshot?.nextFreezeIso, publicDemo]);

  // 计算星球与全部 30 块地皮状态（演示态与首页保持完全一致：LY-2026-A7 · 18/30 天，绝不穿帮！）
  const isDemoFallback = publicDemo || !snapshot || snapshot.litDays === 0;
  const planetSeed = !isDemoFallback && snapshot ? snapshot.planetSeed : 'LY-2026-A7';
  const themeOverride = !isDemoFallback && snapshot ? snapshot.themeOverride : 'auto';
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
      if (!isDemoFallback && rec) {
        return resolveTileState(bp, rec.tokens, t.revealOrder + 1, rec.ambience, {
          forceEasterEgg: rec.easterEggUnlocked,
        });
      }
      const lit = t.revealOrder < 18;
      const baseTokens = idx === featuredDemoIdx ? (demoBoostTokens ?? 280_000) : Math.round(Math.pow(10, 4.1 + rng() * 2.7));
      const demoAmb: AmbienceType = idx === featuredDemoIdx && demoBoostTokens ? 'night' : ambs[Math.floor(rng() * ambs.length)]!;
      return resolveTileState(bp, lit ? baseTokens : 0, t.revealOrder + 1, demoAmb);
    });
  }, [planet, snapshot, isDemoFallback, featuredDemoIdx, demoBoostTokens]);

  const activeState = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const activeRecord = snapshot?.tiles[selectedIdx];
  const persistedLandmarkId = activeRecord?.landmarkId ?? null;

  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    return resolvedAll.map((st, idx) => {
      const persistedId = snapshot?.tiles[idx]?.landmarkId ?? null;
      const { thumb, miniature, glowAnchors } = resolvePlanetTileVisual(st, { persistedLandmarkId: persistedId });
      return {
        index: idx,
        lit: st.tokens >= 1000,
        tokens: st.tokens,
        heroSpecies: st.activeSlots[0]?.species ?? 'tree',
        phase: (idx * 0.7) % 6.28,
        thumb,
        miniature,
        landmarks: glowAnchors,
      };
    });
  }, [resolvedAll, snapshot, registryReady]);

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
    let raf = 0;
    let lastRender = performance.now();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);

      if (typeof document !== 'undefined' && document.hidden) {
        lastRender = now;
        return;
      }

      const targetFps = mode === 'planet' && rotRef.current.dragging ? 30 : 16;
      const minIntervalMs = 1000 / targetFps;
      const elapsedMs = now - lastRender;
      if (elapsedMs < minIntervalMs) {
        return;
      }
      const dt = Math.min(0.1, elapsedMs / 1000);
      lastRender = now;
      const time = now / 1000;

      if (mode === 'tile') {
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
              rotRef.current.y += dt * 0.16;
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
              selectedIdx,
              true,
              time,
              true,
            );
          }
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, planet, runtimeTiles, selectedIdx]);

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

  const planetName = `${planet.name} #${snapshot?.planetNumber ?? 1}`;
  const litDays = isDemoFallback ? resolvedAll.filter((s) => s.tokens >= 1000).length : (snapshot?.litDays ?? 0);
  const todayTokens = isDemoFallback ? activeState.tokens : (snapshot?.todayTokens ?? activeState.tokens);
  const totalTokens = isDemoFallback
    ? resolvedAll.reduce((acc, s) => acc + (s.tokens >= 1000 ? s.tokens : 0), 0)
    : (snapshot?.totalTokens ?? activeState.tokens);
  const activeCanvasRef = mode === 'tile' ? dioramaCanvasRef : planetCanvasRef;

  const companionShareUrl = useMemo(() => {
    const litEntries = resolvedAll
      .map((st, idx) => ({ st, idx, landmarkId: snapshot?.tiles[idx]?.landmarkId ?? null }))
      .filter((x) => x.st.tokens >= 1000);
    return buildSharedPlanetUrl(
      {
        planetNumber: snapshot?.planetNumber ?? 1,
        planetSeed,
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
      },
      shareOrigin,
    );
  }, [resolvedAll, snapshot, planetSeed, themeOverride, totalTokens, activeState.ambience, shareOrigin]);

  const cycleDemoBoost = () => {
    setMode('tile');
    setSelectedIdx(featuredDemoIdx);
    const ladder = [6_000, 160_000, 1_400_000, 6_000_000];
    const cur = demoBoostTokens ?? 280_000;
    const next = ladder.find((v) => v > cur) ?? ladder[0]!;
    setDemoBoostTokens(next);
    if (next >= 6_000_000) {
      window.setTimeout(() => dioramaRef.current?.interactAt(DIORAMA_W / 2, DIORAMA_H / 2), 100);
    }
  };

  return (
    <main
      className={`group relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden select-none transition-colors ${
        pureMode
          ? 'bg-transparent text-zinc-100'
          : 'bg-gradient-to-br from-[#0c101b] via-[#131929] to-[#191828] text-zinc-100'
      }`}
    >
      {/* 悬浮桌宠主容器 */}
      <div
        ref={panelRef}
        style={isDesktopApp ? undefined : { transform: `translate(${panelOffset.x}px, ${panelOffset.y}px)` }}
        className={`relative flex w-[460px] max-w-[82vw] flex-col sm:max-w-[94vw] items-center rounded-3xl ${
          pureMode
            ? 'border border-transparent bg-transparent p-2 shadow-none'
            : 'border border-white/10 bg-zinc-900/65 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl'
        }`}
      >
        {!isDesktopApp && (
          <button
            type="button"
            aria-label="拖动陪伴浮窗"
            title="拖动或用方向键移动"
            className="mb-2 min-h-10 touch-none cursor-grab rounded-md border border-white/25 px-3 text-xs text-zinc-100 active:cursor-grabbing"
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
            拖动浮窗
          </button>
        )}
        {isDesktopApp && (
          <div className="mb-2 flex w-full shrink-0 items-stretch gap-1">
            <div
              className="lingyu-drag-region flex min-h-7 flex-1 cursor-move items-center justify-center rounded-md border border-white/20 bg-black/65 text-[11px] text-zinc-100"
              title="按住这里移动桌宠窗口"
            >
              拖动桌宠
            </div>
            <button
              type="button"
              className="lingyu-no-drag min-h-7 rounded-md border border-white/20 bg-black/65 px-2 text-[11px] text-zinc-100 hover:bg-zinc-700"
              onClick={() => window.lingyuDesktop?.hidePet()}
              title="隐藏桌宠，可从菜单栏再次打开"
            >
              隐藏桌宠
            </button>
          </div>
        )}
        <div className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
          <div className="lingyu-no-drag inline-flex shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-black/55 p-0.5 text-[11px] font-medium backdrop-blur-md">
            <button
              onClick={() => setMode('tile')}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${
                mode === 'tile' ? 'bg-amber-500 text-zinc-950 font-semibold shadow-sm' : 'text-zinc-300 hover:text-white'
              }`}
            >
              🧊 今日地皮
            </button>
            <button
              onClick={() => setMode('planet')}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${
                mode === 'planet' ? 'bg-amber-500 text-zinc-950 font-semibold shadow-sm' : 'text-zinc-300 hover:text-white'
              }`}
            >
              🪐 3D 星球
            </button>
          </div>

          <div className="lingyu-no-drag flex flex-wrap items-center gap-1 whitespace-nowrap">
            {isDesktopApp ? (
              <button
                onClick={() => {
                  const next = !pinned;
                  setPinned(next);
                  window.lingyuDesktop?.setAlwaysOnTop(next);
                }}
                title={pinned ? '取消置顶' : '始终置顶于所有窗口之上'}
                className={`cursor-pointer rounded-full border px-2 py-1 text-[11px] transition ${
                  pinned
                    ? 'border-amber-400/50 bg-amber-500/25 text-amber-200'
                    : 'border-white/15 bg-black/50 text-zinc-300 hover:bg-black/70 hover:text-white'
                }`}
              >
                📌
              </button>
            ) : (
              <button
                onClick={() => setPureMode((p) => !p)}
                title={pureMode ? '退出纯净悬浮态' : '纯净无框悬浮态（适合桌宠/OBS 挂件）'}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition ${
                  pureMode
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-black/35 text-zinc-300 hover:bg-black/55 hover:text-white'
                }`}
              >
                {pureMode ? '🪟 恢复边框' : '🫧 纯净悬浮'}
              </button>
            )}
            {publicDemo ? (
              <button
                onClick={cycleDemoBoost}
                title="点击模拟写代码暴涨 Token（S1 → S4 逐阶进化）"
                className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/35"
              >
                ⚡ 涨 Token
              </button>
            ) : (
              <button
                onClick={async () => {
                  setSyncing(true);
                  try {
                    if (window.lingyuDesktop?.syncNow) {
                      await window.lingyuDesktop.syncNow();
                    } else {
                      await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                    }
                    await fetchSnapshot();
                  } finally {
                    setSyncing(false);
                  }
                }}
                disabled={syncing}
                title="立即扫描并同步本机 AI Token 数据"
                className="cursor-pointer rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-black/70 hover:text-white disabled:opacity-50"
              >
                {syncing ? '…' : '🔄'}
              </button>
            )}
            <button
              onClick={() => setShareOpen(true)}
              title="生成高清分享名片"
              className="cursor-pointer rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-black/70 hover:text-white"
            >
              📤
            </button>
            {isDesktopApp ? (
              <button
                onClick={() => window.lingyuDesktop?.openStudio()}
                title="打开灵屿完整客户端窗口"
                className="cursor-pointer rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-black/70 hover:text-white"
              >
                ↗
              </button>
            ) : (
              <Link
                href="/"
                title="返回完整灵屿工作室"
                className="rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:bg-black/55 hover:text-white"
              >
                ↗
              </Link>
            )}
          </div>
        </div>

        {/* 核心像素渲染舞台（零缩放糊边，点击互动） */}
        <div className={`relative flex w-full items-center justify-center ${
          isDesktopApp ? 'h-[min(72vw,calc(100dvh-132px),340px)]' : 'h-[min(72vw,340px)] sm:h-[340px]'
        }`}>
          {mode === 'tile' ? (
            <canvas
              ref={dioramaCanvasRef}
              onClick={handleDioramaClick}
              title="点击地皮奇观触发专属像素互动"
              className="h-auto max-h-[320px] max-w-full cursor-pointer drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]"
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <canvas
              ref={planetCanvasRef}
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              title="拖拽旋转星球 · 点击地皮进入微缩箱"
              className="aspect-square h-auto w-[330px] max-w-full touch-none cursor-grab active:cursor-grabbing drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)]"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
        </div>

        {/* 纯净模式下在桌宠获得悬停或键盘焦点时显示状态。 */}
        <div
          className={`mt-1 flex w-full flex-col gap-1.5 rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-xs backdrop-blur-md transition-opacity duration-200 ${
            pureMode && isDesktopApp ? 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate">
              <span className="inline-flex items-center rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                {activeState.tier.code}
              </span>
              <span className="truncate font-medium text-zinc-100">
                {mode === 'tile' ? landmarkLabel || `地皮 #${selectedIdx + 1}` : planetName}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-amber-300/90">
              {litDays}/30 天
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>
              {isDemoFallback ? '当前地皮' : '今日'}{' '}
              <strong className="font-mono text-zinc-200">{fmtTokens(todayTokens)}</strong> Token
              {publicDemo ? (
                <span className="ml-1.5 text-amber-400/85">（互动演示 · 点 ⚡ 模拟进化）</span>
              ) : (
                isDemoFallback && <span className="ml-1.5 text-amber-400/80">（等待采集 · 点击 🔄 同步）</span>
              )}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-zinc-400">{countdown}</span>
          </div>
        </div>
      </div>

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
