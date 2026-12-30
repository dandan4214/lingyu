'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  generatePlanet,
  hashString,
  PLANET_THEME_LABELS,
} from '@lingyu/engine';
import { MEDIUM_REGISTRY } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import {
  buildInitialDemoTileRecords,
  DEMO_SINGLE_PLANET_LIT_DAYS,
  resolveSandboxTileEntries,
} from '@/lib/demoPlanetState';
import { PixelIcon } from '@/components/PixelIcons';

const GUEST_DEMO_PLANET_SEED = 'LY-2026-A7';
const GUEST_TOUR_SUNDIAL_REVEAL_ORDER = 13; // 微曜星第 14 块，黄金星日晷。

function formatCompactTokens(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

export interface GuestDemoPreviewPanelProps {
  expanded: boolean;
  onExpand: () => void;
  expandButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

/**
 * 独立只读的访客示范星预览区（绝不复制完整 LingyuStudio，无选星/星系/分享/桌宠/设置/写存档副作用）：
 * - 收起态（expanded = false）：左栏/顶部以屏幕裁切展示满 30/30 示范星的「半颗星球」，点击球面或显式按钮展开；
 * - 展开态（expanded = true）：仅提供「全览」「查看地块」「Token 用量」三项精华，全部数据只读并明确标注为示范数据。
 */
export function GuestDemoPreviewPanel({
  expanded,
  onExpand,
  expandButtonRef,
}: GuestDemoPreviewPanelProps) {
  const [registryTick, setRegistryTick] = useState(0);
  const [usageOpen, setUsageOpen] = useState(false);
  const usageButtonRef = useRef<HTMLButtonElement>(null);
  const closeUsageRef = useRef<HTMLButtonElement>(null);

  function closeUsage() {
    setUsageOpen(false);
    usageButtonRef.current?.focus();
  }

  useEffect(() => {
    if (!expanded) {
      setUsageOpen(false);
      return;
    }
    if (!usageOpen) return;
    closeUsageRef.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeUsage();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [expanded, usageOpen]);

  const planet = useMemo(() => generatePlanet(GUEST_DEMO_PLANET_SEED, {}), []);
  const demoInit = useMemo(
    () =>
      buildInitialDemoTileRecords(planet, {
        publicDemo: true,
        labMode: false,
        hasOwnDemoPlanet: false,
      }),
    [planet],
  );
  const [selectedIdx, setSelectedIdx] = useState(() =>
    planet.tiles.find((tile) =>
      tile.revealOrder === GUEST_TOUR_SUNDIAL_REVEAL_ORDER && tile.medium === 'starlight',
    )?.index ?? demoInit.featuredIdx,
  );

  const resolvedAll = useMemo(
    () =>
      resolveSandboxTileEntries(planet, demoInit.records, {
        publicDemo: true,
        labMode: false,
        litCount: DEMO_SINGLE_PLANET_LIT_DAYS,
        demoTileNotes: {},
      }),
    [planet, demoInit.records],
  );

  const selectedEntry = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const totalDemoTokens = useMemo(
    () => resolvedAll.reduce((sum, entry) => sum + (entry.lit ? entry.st.tokens : 0), 0),
    [resolvedAll],
  );

  const runtimeVisuals = useMemo(() => {
    void registryTick;
    return resolvedAll.map((entry) => resolvePlanetTileVisual(entry.st));
  }, [resolvedAll, registryTick]);

  const tileDisplayTitles = useMemo(
    () =>
      resolvedAll.map((entry, idx) => {
        const vis = runtimeVisuals[idx];
        return vis?.landmarkName || vis?.displayTitle || MEDIUM_REGISTRY[entry.meta.medium].name;
      }),
    [resolvedAll, runtimeVisuals],
  );

  useEffect(() => {
    void landmarkStore.ensureRegistry().then(() => setRegistryTick((n) => n + 1));
    let timer: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setRegistryTick((n) => n + 1);
      }, 90);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  const runtimeTiles = useMemo<PlanetTileRuntime[]>(() => {
    return resolvedAll.map((entry, idx) => {
      const { thumb, miniature, miniatureAnchor, glowAnchors } = runtimeVisuals[idx]!;
      return {
        index: entry.meta.index,
        lit: entry.lit,
        tokens: entry.st.tokens,
        heroSpecies: entry.st.heroSpecies,
        phase: (hashString(entry.meta.seed) % 628) / 100,
        thumb,
        miniature,
        miniatureAnchor,
        landmarks: glowAnchors,
      };
    });
  }, [resolvedAll, runtimeVisuals]);

  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const rotRef = useRef({ y: 0.45, x: 0.22, dragging: false, lastX: 0, lastY: 0, moved: 0 });
  const hoverIdxRef = useRef(-1);
  const drawStaticPlanetRef = useRef<(() => void) | null>(null);
  const selectedIdxRef = useRef(selectedIdx);
  selectedIdxRef.current = selectedIdx;

  // 将选中地块的法线转到镜头正前方，与 PlanetRenderer 的 Y → X 旋转顺序一致。
  const faceTile = useCallback((index: number) => {
    const { x, y, z } = planet.tiles[index]!.center;
    rotRef.current.y = -Math.atan2(x, z);
    rotRef.current.x = Math.atan2(y, Math.hypot(x, z));
    hoverIdxRef.current = -1;
  }, [planet]);

  useEffect(() => {
    if (expanded) faceTile(selectedIdxRef.current);
  }, [expanded, faceTile]);

  useEffect(() => {
    drawStaticPlanetRef.current?.();
  }, [selectedIdx]);

  // 半星低帧率自转，展开后镜头由拖拽和地块阵列控制。
  useEffect(() => {
    const cv = planetCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const renderer = (planetRendererRef.current ??= new PlanetRenderer());
    const img = ctx.createImageData(PLANET_W, PLANET_H);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = -Infinity;
    let disposed = false;

    const draw = (tSec: number) => {
      renderer.renderFrame(
        ctx,
        img,
        planet,
        runtimeTiles,
        rotRef.current.y,
        rotRef.current.x,
        expanded ? selectedIdxRef.current : -1,
        expanded ? hoverIdxRef.current : -1,
        true,
        tSec,
        true,
      );
      ctx.putImageData(img, 0, 0);
    };

    draw(0);
    if (reducedMotion) {
      drawStaticPlanetRef.current = () => draw(0);
      return () => { drawStaticPlanetRef.current = null; };
    }

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      const minInterval = !expanded ? 70 : rotRef.current.dragging ? 32 : 48;
      if (document.hidden || now - lastDraw < minInterval) return;
      const dt = lastDraw < 0 ? minInterval / 1000 : Math.min(0.12, (now - lastDraw) / 1000);
      lastDraw = now;
      if (!expanded) rotRef.current.y += dt * 0.18;
      draw(now / 1000);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [expanded, planet, runtimeTiles]);

  // 展开时持续显示当前选中地块。
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  useEffect(() => {
    return () => {
      dioramaRef.current?.dispose();
      dioramaRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const diorama = (dioramaRef.current ??= new DioramaRenderer({ enableLandmarks: true }));
    diorama.setShowGrid(true);
    diorama.setLandmarkConfig(null, null, null);
    diorama.loadState(selectedEntry.st);
    const img = ctx.createImageData(DIORAMA_W, DIORAMA_H);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = -Infinity;
    let disposed = false;

    const drawFrame = (tSec: number, dt: number) => {
      ctx.imageSmoothingEnabled = false;
      diorama.renderFrame(ctx, img, tSec, dt, 'breezy', 1);
    };

    drawFrame(0, 0.044);
    if (reducedMotion) return;

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden || now - lastDraw < 44) return;
      const dt = lastDraw < 0 ? 0.044 : Math.min(0.08, (now - lastDraw) / 1000);
      lastDraw = now;
      drawFrame(now / 1000, dt);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [expanded, selectedEntry.st, registryTick]);

  const mapPointerToPlanetPixel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * PLANET_W;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * PLANET_H;
    return { px, py };
  };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!expanded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    rotRef.current.dragging = true;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    rotRef.current.moved = 0;
  };

  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!expanded) return;
    if (rotRef.current.dragging) {
      const dx = e.clientX - rotRef.current.lastX;
      const dy = e.clientY - rotRef.current.lastY;
      rotRef.current.lastX = e.clientX;
      rotRef.current.lastY = e.clientY;
      rotRef.current.moved += Math.abs(dx) + Math.abs(dy);
      rotRef.current.y += dx * 0.011;
      rotRef.current.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rotRef.current.x - dy * 0.01));
      drawStaticPlanetRef.current?.();
      return;
    }
    const renderer = planetRendererRef.current;
    if (!renderer) return;
    const { px, py } = mapPointerToPlanetPixel(e);
    const ix = Math.max(0, Math.min(PLANET_W - 1, Math.floor(px)));
    const iy = Math.max(0, Math.min(PLANET_H - 1, Math.floor(py)));
    const hit = renderer.hitMap[iy * PLANET_W + ix] ?? -1;
    hoverIdxRef.current = hit;
    drawStaticPlanetRef.current?.();
  };

  const handlePlanetPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!expanded) return;
    const wasDragging = rotRef.current.dragging;
    const moved = rotRef.current.moved;
    rotRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (wasDragging && moved < 6) {
      const renderer = planetRendererRef.current;
      if (!renderer) return;
      const { px, py } = mapPointerToPlanetPixel(e);
      const ix = Math.max(0, Math.min(PLANET_W - 1, Math.floor(px)));
      const iy = Math.max(0, Math.min(PLANET_H - 1, Math.floor(py)));
      const hit = renderer.hitMap[iy * PLANET_W + ix] ?? -1;
      if (hit >= 0 && hit < resolvedAll.length) {
        setSelectedIdx(hit);
      }
    }
  };

  const orderedTiles = useMemo(
    () => [...resolvedAll].sort((a, b) => a.meta.revealOrder - b.meta.revealOrder),
    [resolvedAll],
  );

  // 收起态：屏幕裁切半颗示范星（桌面左栏裁切半星 / 390px 顶部紧凑半星预览带）
  if (!expanded) {
    return (
      <aside
        data-testid="guest-half-planet-pane"
        aria-label="灵屿示范星球只读预览入口"
        className="relative flex w-full shrink-0 flex-col justify-between overflow-hidden border-b-2 border-[#253252] bg-[#0d1324] lg:h-full lg:w-[36%] lg:max-w-[490px] lg:min-w-[330px] lg:border-r-2 lg:border-b-0"
      >
        {/* 顶标签：极简示范标牌 */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3.5 lg:px-6 lg:pt-6">
          <div className="flex items-center gap-2">
            <span className="font-pixel text-sm tracking-[0.26em] text-[#ffdb92] lg:text-base">灵屿</span>
            <span
              data-testid="guest-half-demo-badge"
              className="border border-[#ebb043]/65 bg-[#2a2112] px-1.5 py-0.5 text-[10px] font-bold text-[#ffdb92]"
            >
              示范星 · 30/30
            </span>
          </div>
          <button
            ref={expandButtonRef}
            type="button"
            data-testid="guest-preview-expand-btn"
            aria-expanded={false}
            onClick={onExpand}
            className="cursor-pointer border-2 border-[#3c4f7a] bg-[#151f36] px-2.5 py-1 text-[11px] font-bold text-[#ffdb92] transition hover:border-[#ffdb92] hover:bg-[#1e2c4b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdb92]"
          >
            展开试看
          </button>
        </div>

        {/* 屏幕裁切半星主舞台：不修改 30/30 星球几何与造型，只做容器级裁切 */}
        <div
          role="button"
          tabIndex={0}
          data-testid="guest-half-planet-trigger"
          aria-label="点击展开整颗示范星球，试看全览、查看地块与 Token 用量"
          onClick={onExpand}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onExpand();
            }
          }}
          className="group relative flex h-[126px] w-full cursor-pointer items-center justify-start overflow-hidden focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#ffdb92] lg:h-auto lg:flex-1"
        >
          {/* 390px 窄屏左半星裁切 / 桌面左栏半星裁切（向右露出半颗完整 30/30 像素星球） */}
          <div className="pointer-events-none flex h-full w-full items-center justify-start overflow-hidden">
            <canvas
              ref={planetCanvasRef}
              width={PLANET_W}
              height={PLANET_H}
              aria-hidden="true"
              className="block shrink-0 transition-transform duration-300 [image-rendering:pixelated] group-hover:scale-[1.03] -translate-x-[38%] lg:-translate-x-[48%]"
              style={{
                width: 'min(520px, 140%)',
                height: 'auto',
                aspectRatio: `${PLANET_W} / ${PLANET_H}`,
              }}
            />
          </div>

          {/* 移动端右侧轻提示 / 桌面底部提示 */}
          <div className="pointer-events-none absolute right-4 bottom-3 z-10 max-w-[180px] text-right lg:right-6 lg:bottom-8 lg:max-w-[230px]">
            <div className="inline-flex items-center gap-1.5 border border-[#3a4b73] bg-[#0e1528]/90 px-2.5 py-1 text-[11px] font-bold text-[#ffdb92] shadow-[2px_2px_0_#070b14]">
              <PixelIcon name="sparkle" size={12} />
              <span>点击星球展开试看</span>
            </div>
            <p className="mt-1.5 hidden text-[11px] leading-relaxed text-[#9eb0d4] lg:block">
              仅试看全览、地块微缩与 Token 用量，右侧绑定进度完整保留。
            </p>
          </div>
        </div>

        {/* 桌面底部三项预告条 */}
        <div className="relative z-10 hidden items-center justify-between gap-2 border-t border-[#1e2944] bg-[#0a101f]/90 px-5 py-3 text-[11px] text-[#9eb0d4] lg:flex">
          <span>{planet.name}</span>
          <span className="font-mono text-[#7ef3ff]">全览 · 地块 · 用量</span>
        </div>
      </aside>
    );
  }

  const tileNumber = selectedEntry.meta.revealOrder + 1;
  const tileName = tileDisplayTitles[selectedEntry.meta.index];
  const tileMedium = MEDIUM_REGISTRY[selectedEntry.meta.medium];

  return (
    <section
      data-testid="guest-expanded-preview-pane"
      aria-label="示范星球导览"
      className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-[#0c1222]"
    >
      <div className="mx-auto max-w-[1100px] px-3 py-3 sm:px-6 sm:py-6 lg:pt-9">
        <header className="relative z-10 mb-3 flex items-end justify-between gap-2 border-b-2 border-[#344564] pb-3 sm:mb-4 sm:gap-4">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-pixel text-xs tracking-[0.16em] text-[#ffdb92]">星球导览</span>
              <span
                data-testid="guest-preview-readonly-badge"
                className="border border-[#916a35] bg-[#282114] px-1.5 py-0.5 text-[10px] font-bold text-[#ffdb92]"
              >
                示范数据
              </span>
            </div>
            <h1 className="flex flex-wrap items-baseline gap-x-2 text-xl font-bold text-[#f5efe0] sm:gap-x-3 sm:text-3xl">
              {planet.name}
              <span className="text-xs font-medium text-[#b9cae3] sm:text-sm">{PLANET_THEME_LABELS[planet.theme]}</span>
              <span className="font-pixel-en text-[11px] text-[#7ef3ff] sm:text-xs">30/30</span>
            </h1>
            <p className="mt-1 text-xs text-[#b9cae3] sm:mt-1.5 sm:text-sm">转动星球，点击地块查看细节</p>
          </div>
          <button
            ref={usageButtonRef}
            type="button"
            data-testid="guest-preview-usage-button"
            aria-haspopup="dialog"
            aria-expanded={usageOpen}
            aria-controls={usageOpen ? 'guest-preview-usage' : undefined}
            onClick={() => usageOpen ? closeUsage() : setUsageOpen(true)}
            className="px-console-btn-amber mb-0.5 flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdb92] sm:px-3"
          >
            <PixelIcon name="chart" size={14} />
            Token 用量
          </button>

          {usageOpen && (
            <div
              id="guest-preview-usage"
              data-testid="guest-preview-usage-dialog"
              role="dialog"
              aria-labelledby="guest-preview-usage-title"
              className="absolute top-full right-0 z-20 mt-2 w-72 max-w-full border-2 border-[#ffdb92] bg-[#172138] p-3 shadow-[4px_4px_0_#070b14]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#3a4b73] pb-2">
                <h2 id="guest-preview-usage-title" className="font-pixel text-sm text-[#ffdb92]">示范 Token 用量</h2>
                <button
                  ref={closeUsageRef}
                  type="button"
                  onClick={closeUsage}
                  className="cursor-pointer border border-[#516588] bg-[#202e4a] px-2 py-1 text-xs text-[#f5efe0] hover:border-[#ffdb92] focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
                >
                  关闭
                </button>
              </div>
              <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-2 text-xs text-[#b9cae3]">
                <dt>示范星球累计</dt>
                <dd className="font-mono font-bold text-[#7ef3ff]">{formatCompactTokens(totalDemoTokens)} Token</dd>
                <dt>所选地块 #{tileNumber}</dt>
                <dd className="font-mono font-bold text-[#ffdb92]">{formatCompactTokens(selectedEntry.st.tokens)} Token</dd>
              </dl>
            </div>
          )}
        </header>

        <div className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:gap-4">
          <div data-testid="guest-preview-view-planet" className="px-console-bezel min-w-0">
            <div className="px-lcd-panel relative flex aspect-[7/4] items-center justify-center overflow-hidden md:aspect-[8/5]">
              <canvas
                ref={planetCanvasRef}
                width={PLANET_W}
                height={PLANET_H}
                data-testid="guest-full-planet-canvas"
                onPointerDown={handlePlanetPointerDown}
                onPointerMove={handlePlanetPointerMove}
                onPointerUp={handlePlanetPointerUp}
                onPointerCancel={() => { rotRef.current.dragging = false; }}
                onLostPointerCapture={() => { rotRef.current.dragging = false; }}
                onPointerLeave={() => {
                  hoverIdxRef.current = -1;
                  drawStaticPlanetRef.current?.();
                }}
                aria-label={`示范星球 ${planet.name}，可拖拽旋转并点击地块`}
                className="block w-full max-w-[300px] cursor-grab sm:max-w-[580px] touch-none active:cursor-grabbing [image-rendering:pixelated]"
              />
            </div>

            <div className="border-t border-[#344564] bg-[#111b2e] px-2.5 py-2.5 sm:px-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#dbe6f5]">地块阵列</span>
                <span className="font-mono text-[#ffdb92]">已选 #{tileNumber}</span>
              </div>
              <div className="grid grid-cols-10 gap-1 sm:grid-cols-15" role="group" aria-label="30 块示范地块">
                {orderedTiles.map(({ meta }) => {
                  const label = `地块 ${meta.revealOrder + 1} · ${MEDIUM_REGISTRY[meta.medium].name} · ${tileDisplayTitles[meta.index]}`;
                  const selected = meta.index === selectedIdx;
                  return (
                    <button
                      key={meta.index}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={selected}
                      onClick={() => {
                        faceTile(meta.index);
                        setSelectedIdx(meta.index);
                        drawStaticPlanetRef.current?.();
                      }}
                      className={`relative h-6 cursor-pointer border text-[10px] font-mono focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#fff0c6] ${selected
                        ? 'border-[#ffe094] bg-[#ebb043] font-bold text-[#201608] shadow-[inset_0_-2px_0_#a87523]'
                        : 'border-[#415478] bg-[#1b2b45] text-[#d5e1f4] hover:border-[#7ef3ff] hover:bg-[#2a4264]'}`}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0.5 bottom-0.5 h-0.5"
                        style={{ backgroundColor: MEDIUM_REGISTRY[meta.medium].chip }}
                      />
                      {meta.revealOrder + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <section
            data-testid="guest-preview-view-tile"
            aria-labelledby="guest-preview-tile-heading"
            className="flex min-w-0 flex-col border-2 border-[#344564] bg-[#111b2e] shadow-[3px_3px_0_#080b12] md:self-center"
          >
            <div className="border-b border-[#344564] px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-mono font-bold text-[#ffdb92]">地块 #{tileNumber}</span>
                <span className="border border-[#405476] bg-[#1a2d49] px-1.5 py-0.5 text-[#bce7f2]">{tileMedium.name}</span>
              </div>
              <h2 id="guest-preview-tile-heading" className="font-pixel text-sm leading-relaxed text-[#f5efe0] sm:text-lg">
                {tileName}
              </h2>
            </div>
            <div className="px-lcd-panel m-2 flex h-[128px] min-w-0 items-center justify-center overflow-hidden sm:m-3 sm:h-auto">
              <canvas
                ref={tileCanvasRef}
                width={DIORAMA_W}
                height={DIORAMA_H}
                data-testid="guest-tile-diorama-canvas"
                aria-label={`示范地块 ${tileNumber}，${tileName}`}
                className="block h-auto w-full max-w-[220px] sm:max-w-[310px] [image-rendering:pixelated]"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#344564] px-3 py-2.5 text-xs text-[#b9cae3] sm:px-4">
              <span>成长档位</span>
              <span><strong className="mr-1.5 font-mono text-[#ffdb92]">{selectedEntry.st.tier.code}</strong>{selectedEntry.st.tier.backendName}</span>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
