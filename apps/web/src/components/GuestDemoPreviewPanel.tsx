'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import type { GuestPreviewTab } from '@/lib/guestOnboardingFlow';
import { UsageDashboardModal, type DashboardHeatmapItem } from '@/components/UsageDashboardModal';
import { PixelIcon } from '@/components/PixelIcons';

const GUEST_DEMO_PLANET_SEED = 'LY-2026-A7';

function formatCompactTokens(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

export interface GuestDemoPreviewPanelProps {
  expanded: boolean;
  activeTab: GuestPreviewTab;
  onChangeTab: (tab: GuestPreviewTab) => void;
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
  activeTab,
  onChangeTab,
  onExpand,
  expandButtonRef,
}: GuestDemoPreviewPanelProps) {
  const [registryTick, setRegistryTick] = useState(0);
  const [hoverIdx, setHoverIdx] = useState(-1);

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
  const [selectedIdx, setSelectedIdx] = useState<number>(() => demoInit.featuredIdx);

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

  const heatmapItems = useMemo<DashboardHeatmapItem[]>(
    () =>
      resolvedAll.map((entry, idx) => ({
        tileIndex: entry.meta.index,
        revealOrder: entry.meta.revealOrder,
        logicalDate: null,
        lit: entry.lit,
        tokens: entry.lit ? entry.st.tokens : 0,
        tierCode: entry.st.tier.code,
        tierName: entry.st.tier.backendName,
        medium: entry.meta.medium,
        displayTitle: tileDisplayTitles[idx] || MEDIUM_REGISTRY[entry.meta.medium].name,
      })),
    [resolvedAll, tileDisplayTitles],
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
  const hoverIdxRef = useRef(hoverIdx);
  hoverIdxRef.current = hoverIdx;
  const selectedIdxRef = useRef(selectedIdx);
  selectedIdxRef.current = selectedIdx;

  // 3D 示范星球渲染（半星态 14fps 节能自转；展开全览态支持 360° 拖拽与悬停点击）
  const shouldRenderPlanet = !expanded || activeTab === 'planet';
  useEffect(() => {
    if (!shouldRenderPlanet) return;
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
    if (reducedMotion) return;

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      const minInterval = !expanded ? 70 : rotRef.current.dragging ? 32 : 48;
      if (document.hidden || now - lastDraw < minInterval) return;
      const dt = lastDraw < 0 ? minInterval / 1000 : Math.min(0.12, (now - lastDraw) / 1000);
      lastDraw = now;
      if (!rotRef.current.dragging) {
        rotRef.current.y += dt * (expanded ? 0.24 : 0.18);
      }
      draw(now / 1000);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [shouldRenderPlanet, expanded, planet, runtimeTiles]);

  // 2.5D 单块地块只读渲染（仅在展开态「查看地块」激活时运行）
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dioramaRef = useRef<DioramaRenderer | null>(null);
  useEffect(() => {
    return () => {
      dioramaRef.current?.dispose();
      dioramaRef.current = null;
    };
  }, []);

  const shouldRenderTile = expanded && activeTab === 'tile';
  useEffect(() => {
    if (!shouldRenderTile) return;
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
  }, [shouldRenderTile, selectedEntry.st, registryTick]);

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
      rotRef.current.x = Math.max(-0.95, Math.min(0.95, rotRef.current.x - dy * 0.01));
      return;
    }
    const renderer = planetRendererRef.current;
    if (!renderer) return;
    const { px, py } = mapPointerToPlanetPixel(e);
    const ix = Math.max(0, Math.min(PLANET_W - 1, Math.floor(px)));
    const iy = Math.max(0, Math.min(PLANET_H - 1, Math.floor(py)));
    const hit = renderer.hitMap[iy * PLANET_W + ix] ?? -1;
    if (hit !== hoverIdxRef.current) setHoverIdx(hit);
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
        onChangeTab('tile');
      }
    }
  };

  const hoveredEntry = hoverIdx >= 0 ? resolvedAll[hoverIdx] : null;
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

        {/* 桌面底部极简三项预告条（不跳转完整站，点击即展开对应精华 Tab） */}
        <div className="relative z-10 hidden items-center justify-between gap-2 border-t border-[#1e2944] bg-[#0a101f]/90 px-5 py-3 text-[11px] text-[#9eb0d4] lg:flex">
          <span>{planet.name}</span>
          <span className="font-mono text-[#7ef3ff]">全览 · 地块 · 用量</span>
        </div>
      </aside>
    );
  }

  // 展开态：整颗示范星球 + 仅放「全览 / 查看地块 / Token 用量」三项精华
  return (
    <section
      data-testid="guest-expanded-preview-pane"
      aria-label="示范星球只读预览"
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0c1222]"
    >
      {/* 极简预览顶栏：仅三项精华切换 + 只读示范标牌（绝不出现选星、星系、分享、桌宠、设置等完整站入口） */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#253252] bg-[#0f172b] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="font-pixel text-sm tracking-[0.22em] text-[#ffdb92]">灵屿</span>
          <span
            data-testid="guest-preview-readonly-badge"
            className="border border-[#ebb043]/70 bg-[#2a2112] px-2 py-0.5 text-[10px] font-bold text-[#ffdb92]"
          >
            示范数据 · 只读预览
          </span>
        </div>

        <div
          role="tablist"
          aria-label="示范预览内容切换"
          className="flex items-center gap-1 border-2 border-[#2c3b5e] bg-[#0a101e] p-0.5"
        >
          {(
            [
              { id: 'planet', label: '全览' },
              { id: 'tile', label: '查看地块' },
              { id: 'usage', label: 'Token 用量' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`guest-preview-tab-${tab.id}`}
                onClick={() => onChangeTab(tab.id)}
                className={`min-h-8 cursor-pointer px-3 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ffdb92] ${
                  active
                    ? 'bg-[#ebb043] text-[#1a140d] shadow-[inset_0_-2px_0_#9b6a16]'
                    : 'text-[#b4c4e0] hover:bg-[#16213a] hover:text-[#f5efe0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* 主内容区：三选一精华 */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === 'planet' && (
          <div
            data-testid="guest-preview-view-planet"
            className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden px-4 py-4"
          >
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
              <canvas
                ref={planetCanvasRef}
                width={PLANET_W}
                height={PLANET_H}
                data-testid="guest-full-planet-canvas"
                onPointerDown={handlePlanetPointerDown}
                onPointerMove={handlePlanetPointerMove}
                onPointerUp={handlePlanetPointerUp}
                onPointerCancel={handlePlanetPointerUp}
                onPointerLeave={() => {
                  rotRef.current.dragging = false;
                  setHoverIdx(-1);
                }}
                aria-label={`示范星球 ${planet.name} 3D 全览，可拖拽旋转或点击地块查看详情`}
                className="max-h-full max-w-full cursor-grab touch-none active:cursor-grabbing [image-rendering:pixelated]"
                style={{
                  width: 'min(440px, 86vw, 56vh)',
                  height: 'auto',
                  aspectRatio: `${PLANET_W} / ${PLANET_H}`,
                }}
              />

              {hoveredEntry && (
                <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 border-2 border-[#39486d] bg-[#0e1528]/95 px-3 py-1 text-xs text-[#f5efe0] shadow-[2px_2px_0_#070b14]">
                  <span className="font-bold text-[#ffdb92]">#{hoveredEntry.meta.revealOrder + 1}</span>
                  <span className="mx-1.5 text-[#7ef3ff]">{MEDIUM_REGISTRY[hoveredEntry.meta.medium].name}</span>
                  <span>{tileDisplayTitles[hoveredEntry.meta.index] || '微缩生态'}</span>
                  <span className="ml-2 font-mono text-[#9eb0d4]">
                    示例 {formatCompactTokens(hoveredEntry.st.tokens)}
                  </span>
                </div>
              )}
            </div>

            {/* 底部紧凑 30 格点亮阵（点击直达查看地块，绝不修改任何状态） */}
            <div className="w-full max-w-[540px] shrink-0 border-2 border-[#2a385a] bg-[#0e1528]/92 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#ffdb92]">{planet.name}</span>
                  <span className="text-[11px] text-[#8fa3c7]">
                    {PLANET_THEME_LABELS[planet.theme]} · 30/30 满星示范
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#7ef3ff]">
                  示范累计 {formatCompactTokens(totalDemoTokens)} Token
                </span>
              </div>
              <div className="mt-2 grid grid-cols-10 gap-1 sm:grid-cols-15">
                {orderedTiles.map((entry) => {
                  const isSel = entry.meta.index === selectedIdx;
                  return (
                    <button
                      key={entry.meta.index}
                      type="button"
                      title={`#${entry.meta.revealOrder + 1} ${MEDIUM_REGISTRY[entry.meta.medium].name} · ${tileDisplayTitles[entry.meta.index] || ''}`}
                      onClick={() => {
                        setSelectedIdx(entry.meta.index);
                        onChangeTab('tile');
                      }}
                      className={`h-4 cursor-pointer border text-[9px] font-mono transition ${
                        isSel
                          ? 'border-[#ffdb92] bg-[#ebb043] font-bold text-[#1a140d]'
                          : 'border-[#314266] bg-[#1a2c48] text-[#9eb0d4] hover:border-[#7ef3ff] hover:text-[#f5efe0]'
                      }`}
                    >
                      {entry.meta.revealOrder + 1}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-[#8fa3c7]">
                拖拽旋转整颗星球，点击球面或序号格可查看对应地块（示范数据，只读不改档）。
              </p>
            </div>
          </div>
        )}

        {activeTab === 'tile' && (
          <div
            data-testid="guest-preview-view-tile"
            className="flex min-h-0 flex-1 flex-col items-center justify-between overflow-y-auto px-4 py-4"
          >
            <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
              <canvas
                ref={tileCanvasRef}
                width={DIORAMA_W}
                height={DIORAMA_H}
                data-testid="guest-tile-diorama-canvas"
                aria-label={`示范地块 #${selectedEntry.meta.revealOrder + 1} 2.5D 像素预览`}
                className="max-h-full max-w-full [image-rendering:pixelated]"
                style={{
                  width: 'min(420px, 88vw, 48vh)',
                  height: 'auto',
                  aspectRatio: `${DIORAMA_W} / ${DIORAMA_H}`,
                }}
              />
            </div>

            <div className="w-full max-w-[540px] shrink-0 border-2 border-[#2a385a] bg-[#0e1528]/92 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[#f5efe0]">
                    <span className="text-[#ffdb92]">#{selectedEntry.meta.revealOrder + 1}</span>
                    <span className="border border-[#384b73] bg-[#142038] px-1.5 py-0.5 text-[10px] text-[#7ef3ff]">
                      {MEDIUM_REGISTRY[selectedEntry.meta.medium].name}
                    </span>
                    <span>{tileDisplayTitles[selectedEntry.meta.index] || '像素微缩地貌'}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9eb0d4]">
                    成长阶梯 <strong className="text-[#ffdb92]">{selectedEntry.st.tier.code}</strong>（{selectedEntry.st.tier.backendName}）· 示范有效用量{' '}
                    <span className="font-mono text-[#7ef3ff]">{formatCompactTokens(selectedEntry.st.tokens)}</span> Token（只读示例）
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="guest-tile-prev-btn"
                    onClick={() => {
                      const pos = orderedTiles.findIndex((t) => t.meta.index === selectedIdx);
                      const next = orderedTiles[(pos - 1 + orderedTiles.length) % orderedTiles.length]!;
                      setSelectedIdx(next.meta.index);
                    }}
                    className="h-8 cursor-pointer border border-[#3a4b73] bg-[#141f36] px-2.5 text-xs font-bold text-[#d9e2f3] hover:border-[#ffdb92] hover:text-[#ffdb92]"
                  >
                    上一块
                  </button>
                  <button
                    type="button"
                    data-testid="guest-tile-next-btn"
                    onClick={() => {
                      const pos = orderedTiles.findIndex((t) => t.meta.index === selectedIdx);
                      const next = orderedTiles[(pos + 1) % orderedTiles.length]!;
                      setSelectedIdx(next.meta.index);
                    }}
                    className="h-8 cursor-pointer border border-[#3a4b73] bg-[#141f36] px-2.5 text-xs font-bold text-[#d9e2f3] hover:border-[#ffdb92] hover:text-[#ffdb92]"
                  >
                    下一块
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'usage' && (
          <div
            data-testid="guest-preview-view-usage"
            className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4"
          >
            <div className="mx-auto max-w-[780px]">
              <UsageDashboardModal
                open
                embedded
                onClose={() => onChangeTab('planet')}
                planetName={`${planet.name}（示范数据）`}
                todayTokens={selectedEntry.st.tokens}
                todayTierCode={selectedEntry.st.tier.code}
                todayTierName={selectedEntry.st.tier.backendName}
                totalTokens={totalDemoTokens}
                litDays={DEMO_SINGLE_PLANET_LIT_DAYS}
                heatmapItems={heatmapItems}
                usageInsights={null}
                isDemoMode
                onSelectTile={(tileIndex) => {
                  setSelectedIdx(tileIndex);
                  onChangeTab('tile');
                }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
