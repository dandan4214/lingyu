'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildTileBlueprint,
  createRng,
  decodeSharedPlanet,
  generatePlanet,
  hashString,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type SharedPlanetPayload,
} from '@lingyu/engine';
import { MEDIUM_REGISTRY } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { PixelIcon } from '@/components/PixelIcons';
import { PlanetLoadingStage } from '@/components/PlanetLoadingStage';
import { resolveSharedStageMode } from '@/lib/planetStageState';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

function buildFallbackSamplePayload(): SharedPlanetPayload {
  const seed = 'LY-2026-A7';
  const planet = generatePlanet(seed, {});
  const rng = createRng(hashString(`INIT_REC:${planet.seed}:${planet.theme}`));
  const ambs: AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];
  const tiles = planet.tiles
    .map((meta, idx) => ({
      tileIndex: idx,
      revealOrder: meta.revealOrder,
      tokens: Math.round(Math.pow(10, 4.3 + rng() * 2.5)),
      ambience: ambs[Math.floor(rng() * ambs.length)]!,
    }))
    .filter((t) => t.revealOrder < 18)
    .map(({ tileIndex, tokens, ambience }) => ({ tileIndex, tokens, ambience }));

  const totalTokens = tiles.reduce((acc, t) => acc + t.tokens, 0);
  const peakDayTokens = tiles.reduce((mx, t) => (t.tokens > mx ? t.tokens : mx), 0);
  return {
    ownerName: '灵屿示范星主',
    planetNumber: 1,
    planetSeed: seed,
    themeOverride: 'auto',
    totalTokens,
    peakDayTokens,
    dominantAmbience: 'night',
    tiles,
  };
}

export function SharedPlanetView() {
  const [payload, setPayload] = useState<SharedPlanetPayload | null>(null);
  const [resolved, setResolved] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [view, setView] = useState<'planet' | 'tile'>('planet');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [registryTick, setRegistryTick] = useState(0);
  const [copied, setCopied] = useState(false);

  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const rotRef = useRef({ y: 0.45, x: 0.24, dragging: false, lastX: 0, lastY: 0, moved: 0 });

  useEffect(() => {
    return () => {
      dioramaRef.current?.dispose();
      dioramaRef.current = null;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const parseLocation = () => {
      if (typeof window === 'undefined') return;
      const raw = window.location.hash || window.location.search;
      const decoded = decodeSharedPlanet(raw);
      if (decoded) {
        setPayload(decoded);
        setIsFallback(false);
        const firstLit = decoded.tiles[0]?.tileIndex ?? 0;
        setSelectedIdx(firstLit);
      } else {
        const sample = buildFallbackSamplePayload();
        setPayload(sample);
        setIsFallback(true);
        setSelectedIdx(sample.tiles[0]?.tileIndex ?? 0);
      }
      setResolved(true);
    };
    parseLocation();
    window.addEventListener('hashchange', parseLocation);
    return () => window.removeEventListener('hashchange', parseLocation);
  }, []);

  useEffect(() => {
    void landmarkStore.ensureRegistry().then(() => setRegistryTick((n) => n + 1));
    let timer: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setRegistryTick((n) => n + 1);
      }, 80);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  const stageMode = resolveSharedStageMode({ resolved, hasPayload: Boolean(payload) });

  const planet = useMemo(
    () =>
      payload
        ? generatePlanet(
            payload.planetSeed,
            payload.themeOverride && payload.themeOverride !== 'auto'
              ? { themeOverride: payload.themeOverride }
              : {},
          )
        : null,
    [payload],
  );

  const tileMap = useMemo(() => {
    const map = new Map<number, SharedPlanetPayload['tiles'][number]>();
    if (!payload) return map;
    for (const t of payload.tiles) map.set(t.tileIndex, t);
    return map;
  }, [payload]);

  const resolvedAll = useMemo(() => {
    if (!planet) return [];
    return planet.tiles.map((meta, idx) => {
      const rec = tileMap.get(idx);
      const lit = Boolean(rec && rec.tokens >= 1000);
      const tokens = rec?.tokens ?? 0;
      const ambience: AmbienceType = rec?.ambience ?? 'noon';
      const bp = buildTileBlueprint(meta.seed, meta.medium);
      const st = resolveTileState(bp, lit ? tokens : 0, meta.revealOrder + 1, ambience, {
        forceEasterEgg: Boolean(rec?.easterEggUnlocked),
      });
      return {
        meta,
        st,
        lit,
        landmarkId: rec?.landmarkId ?? null,
      };
    });
  }, [planet, tileMap]);

  const litDays = useMemo(() => resolvedAll.filter((r) => r.lit).length, [resolvedAll]);
  const highestTier = useMemo(() => {
    const litList = resolvedAll.filter((r) => r.lit);
    if (litList.length === 0) return { code: 'L0', backendName: '荒原' };
    return litList.reduce(
      (best, cur) => (cur.st.tokens > best.st.tokens ? cur : best),
      litList[0]!,
    ).st.tier;
  }, [resolvedAll]);
  const hideMetrics = Boolean(payload?.hideMetrics);

  const runtimeVisuals = useMemo(() => {
    void registryTick;
    return resolvedAll.map(({ st, landmarkId }) =>
      resolvePlanetTileVisual(st, { persistedLandmarkId: landmarkId ?? null }),
    );
  }, [resolvedAll, registryTick]);

  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    return resolvedAll.map(({ st, lit }, idx) => {
      const { thumb, miniature, miniatureAnchor, glowAnchors } = runtimeVisuals[idx]!;
      return {
        index: idx,
        lit,
        tokens: st.tokens,
        heroSpecies: st.activeSlots[0]?.species ?? 'tree',
        phase: (idx * 0.7) % 6.28,
        thumb,
        miniature,
        miniatureAnchor,
        landmarks: glowAnchors,
      };
    });
  }, [resolvedAll, runtimeVisuals]);

  // 3D 星球主循环
  useEffect(() => {
    if (stageMode !== 'ready' || !planet || view !== 'planet') return;
    const cv = planetCanvasRef.current;
    if (!cv) return;
    if (cv.width !== PLANET_W || cv.height !== PLANET_H) {
      cv.width = PLANET_W;
      cv.height = PLANET_H;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!planetRendererRef.current) planetRendererRef.current = new PlanetRenderer();
    const img = ctx.createImageData(PLANET_W, PLANET_H);

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) {
        last = now;
        return;
      }
      const minInterval = rotRef.current.dragging ? 33 : 50;
      if (now - lastDraw < minInterval) return;
      lastDraw = now;
      const dt = Math.max(0, Math.min(0.08, (now - last) / 1000));
      last = now;
      if (!rotRef.current.dragging) rotRef.current.y += dt * 0.22;
      planetRendererRef.current?.renderFrame(
        ctx,
        img,
        planet,
        runtimeTiles,
        rotRef.current.y,
        rotRef.current.x,
        -1,
        selectedIdx,
        true,
        now / 1000,
        true,
      );
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [stageMode, view, planet, runtimeTiles, selectedIdx]);

  // 2.5D 单块地皮参观循环
  const curEntry = resolvedAll[selectedIdx] ?? resolvedAll[0] ?? null;
  useEffect(() => {
    if (stageMode !== 'ready' || !curEntry || view !== 'tile') return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    if (cv.width !== DIORAMA_W || cv.height !== DIORAMA_H) {
      cv.width = DIORAMA_W;
      cv.height = DIORAMA_H;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!dioramaRef.current) dioramaRef.current = new DioramaRenderer({ enableLandmarks: true });
    const renderer = dioramaRef.current;
    renderer.setShowGrid(true);
    renderer.setLandmarkConfig(null, null, curEntry.landmarkId ?? null);
    renderer.loadState(curEntry.st);
    const img = ctx.createImageData(DIORAMA_W, DIORAMA_H);

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - lastDraw < 41) return; // 24fps 像素节拍
      lastDraw = now;
      const dt = Math.max(0, Math.min(0.08, (now - last) / 1000));
      last = now;
      renderer.renderFrame(ctx, img, now / 1000, dt, 'breezy', 1);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [stageMode, view, curEntry, registryTick]);

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true;
    rotRef.current.moved = 0;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rotRef.current.dragging) return;
    const dx = e.clientX - rotRef.current.lastX;
    const dy = e.clientY - rotRef.current.lastY;
    rotRef.current.moved += Math.hypot(dx, dy);
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    rotRef.current.y += dx * 0.01;
    rotRef.current.x = Math.max(-1.1, Math.min(1.1, rotRef.current.x - dy * 0.01));
  };

  const handlePlanetPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = rotRef.current.dragging && rotRef.current.moved < 6;
    rotRef.current.dragging = false;
    if (!wasClick) return;
    const cv = planetCanvasRef.current;
    const pr = planetRendererRef.current;
    if (!cv || !pr) return;
    const rect = cv.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    const hit = pr.hitMap[py * PLANET_W + px] ?? -1;
    if (hit >= 0) {
      setSelectedIdx(hit);
      setView('tile');
    }
  };

  const handleTileClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cv = tileCanvasRef.current;
    const dr = dioramaRef.current;
    if (!cv || !dr) return;
    const rect = cv.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * DIORAMA_W;
    const my = ((e.clientY - rect.top) / rect.height) * DIORAMA_H;
    dr.interactAt(mx, my);
  };

  if (stageMode !== 'ready' || !payload || !planet || !curEntry) {
    return (
      <main className="px-observatory-bg flex min-h-dvh w-full flex-col items-center px-3 py-5 sm:px-6 sm:py-7">
        <header className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 border-2 border-[#090d16] bg-[#1b2437] px-3.5 py-2 shadow-[4px_4px_0_#070a12]">
            <span className="inline-block h-2.5 w-2.5 border border-[#090d16] bg-[#ebb043]" />
            <span className="font-pixel-en text-xs font-bold tracking-wider text-[#f3ecda]">
              LINGYU
            </span>
            <span className="border-l-2 border-[#314366] pl-2.5 text-xs text-[#ebb043]">
              正在解码 3D 星图…
            </span>
          </div>
          <Link
            href="/"
            className="px-btn-deck-active flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
          >
            <PixelIcon name="sprout" size={13} />
            种一颗星球
          </Link>
        </header>

        <section className="px-deck-panel my-5 flex min-h-[420px] w-full max-w-5xl flex-1 items-center justify-center p-4 sm:p-6">
          <PlanetLoadingStage
            isDark
            label="正在打开星球…"
            detail="正在还原这颗星球的 30 块地皮"
          />
        </section>
      </main>
    );
  }

  return (
    <main className="px-observatory-bg flex min-h-dvh w-full flex-col items-center px-3 py-5 sm:px-6 sm:py-7">
      {/* 顶栏：观星图鉴机主控台条 */}
      <header className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 border-2 border-[#090d16] bg-[#1b2437] px-3.5 py-2 shadow-[4px_4px_0_#070a12]">
          <span className="inline-block h-2.5 w-2.5 border border-[#090d16] bg-[#52d18c]" />
          <span className="font-pixel-en text-xs font-bold tracking-wider text-[#f3ecda]">
            LINGYU
          </span>
          <span className="border-l-2 border-[#314366] pl-2.5 text-xs text-[#ebb043]">
            {payload.ownerName ? `${payload.ownerName}的星图` : isFallback ? '示范星球' : '星球展馆'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href);
              setCopied(true);
              if (copyTimerRef.current !== null) {
                window.clearTimeout(copyTimerRef.current);
              }
              copyTimerRef.current = window.setTimeout(() => {
                setCopied(false);
                copyTimerRef.current = null;
              }, 1800);
            }}
            className="px-btn-deck flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-bold"
          >
            <PixelIcon name={copied ? 'check' : 'link'} size={13} />
            {copied ? '已复制' : '复制链接'}
          </button>
          <Link
            href="/"
            className="px-btn-deck-active flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
          >
            <PixelIcon name="sprout" size={13} />
            种一颗星球
          </Link>
        </div>
      </header>

      {/* 核心机身：复古像素观星图鉴机（左深靛蓝观测屏 + 右暖米白博物标本纸卡） */}
      <section className="px-deck-panel my-5 w-full max-w-5xl p-3 sm:p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* 左侧：深靛蓝像素观测视口 + 硬件切换按键 */}
          <div className="flex flex-col gap-3">
            <div className="px-deck-screen relative flex min-h-[295px] flex-1 flex-col items-center justify-center p-4 sm:min-h-[450px]">
              {/* 四角取景十字准星 */}
              <span className="pointer-events-none absolute top-3 left-3 h-3 w-3 border-t-2 border-l-2 border-[#ebb043]/60" />
              <span className="pointer-events-none absolute top-3 right-3 h-3 w-3 border-t-2 border-r-2 border-[#ebb043]/60" />
              <span className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b-2 border-l-2 border-[#ebb043]/60" />
              <span className="pointer-events-none absolute right-3 bottom-3 h-3 w-3 border-r-2 border-b-2 border-[#ebb043]/60" />

              {view === 'planet' ? (
                <canvas
                  ref={planetCanvasRef}
                  onPointerDown={handlePlanetPointerDown}
                  onPointerMove={handlePlanetPointerMove}
                  onPointerUp={handlePlanetPointerUp}
                  className="pixel-canvas aspect-square w-full max-w-[380px] cursor-grab active:cursor-grabbing"
                />
              ) : (
                <canvas
                  ref={tileCanvasRef}
                  onClick={handleTileClick}
                  className="pixel-canvas max-h-[340px] w-full max-w-[440px] cursor-pointer object-contain"
                />
              )}

              {/* 视口底部操作引导 */}
              <div className="pointer-events-none absolute bottom-3.5 left-8 right-8 flex items-center justify-between text-[11px] text-[#8ea2c4]">
                <span>
                  {view === 'planet'
                    ? '拖动星球，点击地皮查看'
                    : (runtimeVisuals[selectedIdx]?.displayTitle ?? curEntry.st.title)}
                </span>
              </div>
            </div>

            {/* 掌机实体模式切换键区 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setView('planet')}
                  className={`flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-bold ${
                    view === 'planet' ? 'px-btn-deck-active' : 'px-btn-deck'
                  }`}
                >
                  <PixelIcon name="planet" size={13} />
                  星球总览
                </button>
                <button
                  type="button"
                  onClick={() => setView('tile')}
                  className={`flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-bold ${
                    view === 'tile' ? 'px-btn-deck-active' : 'px-btn-deck'
                  }`}
                >
                  <PixelIcon name="tile" size={13} />
                  地皮 #{selectedIdx + 1}
                </button>
              </div>

              {view === 'tile' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedIdx((i) => (i + 29) % 30)}
                    className="px-btn-deck cursor-pointer px-3 py-2 text-xs font-bold"
                  >
                    ◀ 上一块
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIdx((i) => (i + 1) % 30)}
                    className="px-btn-deck cursor-pointer px-3 py-2 text-xs font-bold"
                  >
                    下一块 ▶
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 右侧：暖米白实体标本纸档案卡（深浅撞色去 AI 味点睛设计） */}
          <aside className="px-paper-frame flex flex-col justify-between gap-3.5 p-4 text-[#241d18] sm:p-5">
            <div className="flex flex-col gap-3">
              <div className="border-b-2 border-[#2c2520] pb-3">
                <h1 className="text-2xl font-bold text-[#241d18]">{payload.planetName || planet.name}</h1>
                <p className="mt-1 text-sm text-[#6b5e51]">
                  {payload.planetNumber === 0 && '回忆星球 · '}
                  {PLANET_THEME_LABELS[planet.theme]}
                </p>
              </div>

              {payload.notesSummary && (
                <div className="border-2 border-[#2c2520] bg-[#f4efe1] p-2.5 text-xs leading-relaxed text-[#3a3027]">
                  <p className="font-bold text-[#805028]">星球足迹总结</p>
                  <p className="mt-1">{payload.notesSummary}</p>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-2">
                <div className="border-2 border-[#2c2520] bg-[#fffdf6] p-2.5">
                  <dt className="text-xs text-[#6b5e51]">已点亮地皮</dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums">{litDays}/30</dd>
                </div>
                {hideMetrics ? (
                  <div className="border-2 border-[#2c2520] bg-[#fffdf6] p-2.5">
                    <dt className="text-xs text-[#6b5e51]">最高成长阶梯</dt>
                    <dd className="mt-1 text-lg font-bold">
                      {highestTier.code} {highestTier.backendName}
                    </dd>
                  </div>
                ) : (
                  <div className="border-2 border-[#2c2520] bg-[#fffdf6] p-2.5">
                    <dt className="text-xs text-[#6b5e51]">累计 Token</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">{fmtTokens(payload.totalTokens)}</dd>
                  </div>
                )}
              </dl>

              {hideMetrics && (
                <div className="flex items-center gap-1.5 border-2 border-[#2c2520] bg-[#d8eedf] px-2.5 py-1.5 text-[11px] font-semibold text-[#1f5c3a]">
                  <PixelIcon name="shield" size={12} />
                  <span>已开启隐私模式，隐藏具体 Token 数值</span>
                </div>
              )}

              {/* 30 格像素地皮索引矩阵 */}
              <div className="flex flex-col gap-1.5 border-t-2 border-[#2c2520] pt-3">
                <h2 className="text-sm font-semibold">地皮图鉴</h2>
                <div className="grid grid-cols-6 gap-1.5">
                  {resolvedAll.map(({ meta, st, lit }, i) => {
                    const isSelected = i === selectedIdx && view === 'tile';
                    return (
                      <button
                        key={meta.index}
                        type="button"
                        onClick={() => {
                          setSelectedIdx(i);
                          setView('tile');
                        }}
                        style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                        aria-pressed={isSelected}
                        className={`flex h-8 cursor-pointer items-center justify-center border-2 text-xs font-bold tabular-nums transition ${
                          lit
                            ? 'border-[#2c2520] text-white shadow-[2px_2px_0_#2c2520] [text-shadow:1px_1px_0_#2c2520] hover:-translate-y-0.5'
                            : 'border-[#bfb49a] bg-[#ece4cf] text-[#948873] hover:border-[#2c2520]'
                        } ${isSelected ? 'ring-2 ring-[#e89b2d] ring-offset-1 ring-offset-[#faf6ea]' : ''}`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {payload.hasManualEntries && (
              <p className="text-xs text-[#78501e]">含手动补录</p>
            )}
          </aside>
        </div>
      </section>

    </main>
  );
}
