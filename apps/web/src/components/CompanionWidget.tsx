'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildTileBlueprint,
  generatePlanet,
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
import { Planet3DRenderer } from '@/renderer/planet3dRenderer';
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
      openStudio: () => void;
      setAlwaysOnTop: (flag: boolean) => void;
      hidePet: () => void;
      quitApp: () => void;
      setPetSize: (w: number, h: number) => void;
      onSwitchMode: (cb: (mode: 'tile' | 'planet') => void) => () => void;
    };
  }
}

export function CompanionWidget() {
  const [mode, setMode] = useState<'tile' | 'planet'>('tile');
  const [pureMode, setPureMode] = useState(false);
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [snapshot, setSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [landmarkLabel, setLandmarkLabel] = useState<string>('');
  const [countdown, setCountdown] = useState<string>('04:00 定格');
  const [registryReady, setRegistryReady] = useState(0);

  const dioramaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const planet3dRef = useRef<{ renderer: Planet3DRenderer; canvas: HTMLCanvasElement } | null>(null);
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

  // 拉取真实星球快照
  const fetchSnapshot = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/planet', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as PlanetSnapshotResponse;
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
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot();
    const timer = setInterval(() => void fetchSnapshot(), 60_000);
    return () => clearInterval(timer);
  }, [fetchSnapshot]);

  // 倒计时刷新
  useEffect(() => {
    setCountdown(formatCountdown(snapshot?.nextFreezeIso));
    const t = setInterval(() => setCountdown(formatCountdown(snapshot?.nextFreezeIso)), 30_000);
    return () => clearInterval(t);
  }, [snapshot?.nextFreezeIso]);

  // 计算星球与全部 30 块地皮状态（无真实数据时提供优雅的展示态，避免空白冷启动）
  const planetSeed = snapshot?.planetSeed ?? 'LINGYU-COMPANION-01';
  const themeOverride = snapshot?.themeOverride ?? 'auto';
  const planet = useMemo(
    () => generatePlanet(planetSeed, themeOverride === 'auto' ? {} : { themeOverride }),
    [planetSeed, themeOverride],
  );

  const isDemoFallback = !snapshot || snapshot.litDays === 0;

  const resolvedAll: ResolvedTileState[] = useMemo(() => {
    return planet.tiles.map((t, idx) => {
      const bp = buildTileBlueprint(t.seed, t.medium);
      const rec = snapshot?.tiles[idx];
      if (!isDemoFallback && rec) {
        return resolveTileState(bp, rec.tokens, idx + 1, rec.ambience, {
          forceEasterEgg: rec.easterEggUnlocked,
        });
      }
      // 首次打开尚未采集数据时，给今日地皮一个温柔的预览态
      const demoTokens = idx === 0 ? 120_000 : idx < 5 ? 38_000 : 0;
      const demoAmb: AmbienceType = 'noon';
      return resolveTileState(bp, demoTokens, idx + 1, demoAmb);
    });
  }, [planet, snapshot, isDemoFallback]);

  const activeState = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const activeRecord = snapshot?.tiles[selectedIdx];
  const persistedLandmarkId = activeRecord?.landmarkId ?? null;

  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    return resolvedAll.map((st, idx) => {
      const persistedId = snapshot?.tiles[idx]?.landmarkId ?? null;
      const { thumb, miniature, landmarkId: resolvedLmId, glowAnchors } = resolvePlanetTileVisual(st, { persistedLandmarkId: persistedId });
      return {
        index: idx,
        lit: st.tokens >= 1000,
        tokens: st.tokens,
        heroSpecies: st.activeSlots[0]?.species ?? 'tree',
        phase: (idx * 0.7) % 6.28,
        thumb,
        miniature,
        landmarkId: resolvedLmId,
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

  // 60fps 独立渲染循环（根据当前模式只渲染可见画布，极致省电低占用）
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;

      if (mode === 'tile') {
        const cv = dioramaCanvasRef.current;
        const renderer = dioramaRef.current;
        if (cv && renderer) {
          if (cv.width !== DIORAMA_W || cv.height !== DIORAMA_H) {
            cv.width = DIORAMA_W;
            cv.height = DIORAMA_H;
          }
          const ctx = cv.getContext('2d');
          if (ctx) {
            const imgData = ctx.createImageData(DIORAMA_W, DIORAMA_H);
            renderer.renderFrame(ctx, imgData, time, dt, 'breezy', 1);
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
          if (!rotRef.current.dragging) {
            rotRef.current.y += dt * 0.16;
          }
          if (planet3dRef.current && planet3dRef.current.canvas !== cv) {
            planet3dRef.current.renderer.dispose();
            planet3dRef.current = null;
          }
          if (!planet3dRef.current && !planetRendererRef.current) {
            try {
              planet3dRef.current = { renderer: new Planet3DRenderer(cv), canvas: cv };
            } catch {
              planetRendererRef.current = new PlanetRenderer();
            }
          }
          if (planet3dRef.current) {
            planet3dRef.current.renderer.renderFrame({
              planet,
              runtimeTiles,
              rotY: rotRef.current.y,
              rotX: rotRef.current.x,
              hoverTile: -1,
              selectedTile: selectedIdx,
              darkBg: true,
              time,
              transparentBg: true,
            });
          } else if (planetRendererRef.current) {
            if (cv.width !== PLANET_W || cv.height !== PLANET_H) {
              cv.width = PLANET_W;
              cv.height = PLANET_H;
            }
            const ctx = cv.getContext('2d');
            if (ctx) {
              const imgData = ctx.createImageData(PLANET_W, PLANET_H);
              planetRendererRef.current.renderFrame(
                ctx,
                imgData,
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
      }

      raf = requestAnimationFrame(loop);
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
    rotRef.current.x = Math.max(-1.1, Math.min(1.1, rotRef.current.x + dy * 0.01));
  };

  const handlePlanetPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = rotRef.current.moved;
    rotRef.current.dragging = false;
    if (wasMoved) return;
    const cv = planetCanvasRef.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    const hit = planet3dRef.current
      ? planet3dRef.current.renderer.hitTest(px, py)
      : (planetRendererRef.current?.hitMap[py * PLANET_W + px] ?? -1);
    if (hit >= 0) {
      setSelectedIdx(hit);
      setMode('tile');
    }
  };

  const planetName = `${PLANET_THEME_LABELS[planet.theme]} #${snapshot?.planetNumber ?? 1}`;
  const litDays = snapshot?.litDays ?? 0;
  const todayTokens = snapshot?.todayTokens ?? activeState.tokens;
  const totalTokens = snapshot?.totalTokens ?? activeState.tokens;
  const activeCanvasRef = mode === 'tile' ? dioramaCanvasRef : planetCanvasRef;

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
        className={`relative flex w-[460px] max-w-[94vw] flex-col items-center rounded-3xl transition-all duration-300 ${
          pureMode
            ? 'border border-transparent bg-transparent p-2 shadow-none'
            : 'border border-white/10 bg-zinc-900/65 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl'
        }`}
      >
        {/* 顶部极简浮窗控制条（纯净/桌宠模式下默认隐藏，鼠标悬停显现；空白区域可直接拖拽整个桌宠在屏幕上移动！） */}
        <div
          className={`lingyu-drag-region mb-2 flex w-full cursor-move items-center justify-between gap-2 transition-opacity duration-200 ${
            pureMode ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="lingyu-no-drag inline-flex rounded-full border border-white/15 bg-black/55 p-0.5 text-[11px] font-medium backdrop-blur-md">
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

          <div className="lingyu-no-drag flex items-center gap-1">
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
            <button
              onClick={() => void fetchSnapshot()}
              disabled={syncing}
              title="同步本地 Token 数据"
              className="cursor-pointer rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-black/70 hover:text-white disabled:opacity-50"
            >
              {syncing ? '…' : '🔄'}
            </button>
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
        <div className="relative flex h-[340px] w-full items-center justify-center">
          {mode === 'tile' ? (
            <canvas
              ref={dioramaCanvasRef}
              onClick={handleDioramaClick}
              title="点击地皮奇观触发专属像素互动"
              className="h-[320px] w-auto cursor-pointer drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]"
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <canvas
              ref={planetCanvasRef}
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              title="拖拽旋转星球 · 点击地皮进入微缩箱"
              className="h-[330px] w-[330px] cursor-grab active:cursor-grabbing drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)]"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
        </div>

        {/* 底部极简状态胶囊（纯净模式下默认隐藏，鼠标悬停显现；同样支持按住拖拽移动桌宠！） */}
        <div
          className={`lingyu-drag-region mt-1 flex w-full cursor-move flex-col gap-1.5 rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-xs backdrop-blur-md transition-opacity duration-200 ${
            pureMode ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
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
              今日 <strong className="font-mono text-zinc-200">{fmtTokens(todayTokens)}</strong> Token
              {isDemoFallback && <span className="ml-1.5 text-amber-400/80">（预览态 · 运行 pnpm collect 同步）</span>}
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
