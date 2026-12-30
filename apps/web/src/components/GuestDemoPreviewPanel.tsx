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
import { UsageDashboardModal, type DashboardHeatmapItem } from '@/components/UsageDashboardModal';

const GUEST_DEMO_PLANET_SEED = 'LY-2026-A7';
const GUEST_TOUR_SUNDIAL_REVEAL_ORDER = 13; // 微曜星第 14 块，黄金星日晷。
const GUEST_TOUR_LABEL = '点击体验 · 灵屿试玩版';
const GUEST_TOUR_ARC_GLYPHS = Array.from(GUEST_TOUR_LABEL.replaceAll(' ', ''));

export interface GuestDemoPreviewPanelProps {
  expanded: boolean;
  onExpand: () => void;
  expandButtonRef?: React.RefObject<HTMLButtonElement | null>;
  /** 右侧注册/绑定每推进或完成一步递增，触发左半星星冕耀斑与流星联动 */
  celebratePulseSeq?: number;
  /** 展开导览抽屉内的右缘扒窗探头小机器人返回控件 */
  drawerOverlay?: React.ReactNode;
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
  celebratePulseSeq = 0,
  drawerOverlay,
}: GuestDemoPreviewPanelProps) {
  const [registryTick, setRegistryTick] = useState(0);
  const [usageOpen, setUsageOpen] = useState(false);
  const usageButtonRef = useRef<HTMLButtonElement>(null);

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

  const sharedPlanetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const collapsedPlanetSlotRef = useRef<HTMLDivElement | null>(null);
  const expandedPlanetSlotRef = useRef<HTMLDivElement | null>(null);
  const tourScrollRef = useRef<HTMLDivElement | null>(null);
  const halfFxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const halfHoveredRef = useRef(false);
  const halfPulseRef = useRef<{ startMs: number; kind: 'hover' | 'step' } | null>(null);
  const halfMeteorRef = useRef<{
    startMs: number;
    durationMs: number;
    x0: number;
    y0: number;
    vx: number;
    vy: number;
    color: string;
  } | null>(null);
  const prevCelebrateSeqRef = useRef(celebratePulseSeq);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const rotRef = useRef({ y: 0.45, x: 0.22, dragging: false, lastX: 0, lastY: 0, moved: 0 });
  const targetRotRef = useRef<{ y: number; x: number } | null>(null);
  const hoverIdxRef = useRef(-1);
  const drawStaticPlanetRef = useRef<(() => void) | null>(null);
  const selectedIdxRef = useRef(selectedIdx);
  selectedIdxRef.current = selectedIdx;
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  const BASE_PLANET_PX = 580;
  const [planetBox, setPlanetBox] = useState<{ cx: number; cy: number; scale: number; ready: boolean }>({
    cx: -20,
    cy: 450,
    scale: 1,
    ready: false,
  });
  const [tourDioramaActive, setTourDioramaActive] = useState(expanded);

  useEffect(() => {
    if (expanded) {
      setTourDioramaActive(true);
      return;
    }
    // 收起转场期间保持地皮渲染淡出，720ms 后休眠节电
    const timer = window.setTimeout(() => setTourDioramaActive(false), 740);
    return () => window.clearTimeout(timer);
  }, [expanded]);

  // 测量单一共享 3D 星球的目标槽位（左缘半露槽 ↔ 导览主位槽），由 GPU transform 700ms 连续移位
  const syncSharedPlanetBox = useCallback((forExpanded: boolean) => {
    const slot = forExpanded ? expandedPlanetSlotRef.current : collapsedPlanetSlotRef.current;
    if (!slot) return;
    const rect = slot.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const scale = rect.width / BASE_PLANET_PX;
    setPlanetBox((prev) => {
      if (
        prev.ready &&
        Math.abs(prev.cx - cx) < 0.5 &&
        Math.abs(prev.cy - cy) < 0.5 &&
        Math.abs(prev.scale - scale) < 0.002
      ) {
        return prev;
      }
      return { cx, cy, scale, ready: true };
    });
  }, []);

  useEffect(() => {
    syncSharedPlanetBox(expanded);
    const raf = window.requestAnimationFrame(() => syncSharedPlanetBox(expanded));
    const onResizeOrScroll = () => syncSharedPlanetBox(expandedRef.current);
    const scrollEl = tourScrollRef.current;
    window.addEventListener('resize', onResizeOrScroll);
    scrollEl?.addEventListener('scroll', onResizeOrScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResizeOrScroll);
      scrollEl?.removeEventListener('scroll', onResizeOrScroll);
    };
  }, [expanded, syncSharedPlanetBox]);

  // 将选中地块的法线平滑转到镜头正前方，与 PlanetRenderer 的 Y → X 旋转顺序一致。
  const faceTile = useCallback((index: number, instant = false) => {
    const { x, y, z } = planet.tiles[index]!.center;
    const ty = -Math.atan2(x, z);
    const tx = Math.atan2(y, Math.hypot(x, z));
    hoverIdxRef.current = -1;
    if (instant) {
      rotRef.current.y = ty;
      rotRef.current.x = tx;
      targetRotRef.current = null;
    } else {
      targetRotRef.current = { y: ty, x: tx };
    }
  }, [planet]);

  useEffect(() => {
    if (expanded) {
      faceTile(selectedIdxRef.current, false);
    } else {
      targetRotRef.current = null;
      hoverIdxRef.current = -1;
    }
  }, [expanded, faceTile]);

  useEffect(() => {
    drawStaticPlanetRef.current?.();
  }, [selectedIdx]);

  // 全屏唯一共享 3D 星球渲染循环（收起半露与展开导览共享同一画布、同一自转相位，绝不重建或换球）
  useEffect(() => {
    const cv = sharedPlanetCanvasRef.current;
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
      const isExp = expandedRef.current;
      renderer.renderFrame(
        ctx,
        img,
        planet,
        runtimeTiles,
        rotRef.current.y,
        rotRef.current.x,
        isExp ? selectedIdxRef.current : -1,
        isExp ? hoverIdxRef.current : -1,
        true,
        tSec,
        true,
      );
      ctx.putImageData(img, 0, 0);
    };

    draw(0);
    drawStaticPlanetRef.current = () => draw(performance.now() / 1000);
    if (reducedMotion) {
      return () => { drawStaticPlanetRef.current = null; };
    }

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      const isExp = expandedRef.current;
      const minInterval = isExp
        ? (rotRef.current.dragging ? 32 : 44)
        : (halfHoveredRef.current ? 46 : 78);
      if (document.hidden || now - lastDraw < minInterval) return;
      const dt = lastDraw < 0 ? minInterval / 1000 : Math.min(0.12, (now - lastDraw) / 1000);
      lastDraw = now;

      if (!isExp) {
        rotRef.current.y += dt * (halfHoveredRef.current ? 0.34 : 0.12);
        rotRef.current.x += (0.22 - rotRef.current.x) * Math.min(1, dt * 4);
      } else if (!rotRef.current.dragging && targetRotRef.current) {
        // 最短角度平滑转向选中地块
        const dy = Math.atan2(
          Math.sin(targetRotRef.current.y - rotRef.current.y),
          Math.cos(targetRotRef.current.y - rotRef.current.y),
        );
        const dx = targetRotRef.current.x - rotRef.current.x;
        if (Math.abs(dy) < 0.008 && Math.abs(dx) < 0.008) {
          rotRef.current.y = targetRotRef.current.y;
          rotRef.current.x = targetRotRef.current.x;
          targetRotRef.current = null;
        } else {
          const ease = Math.min(1, dt * 7.5);
          rotRef.current.y += dy * ease;
          rotRef.current.x += dx * ease;
        }
      }

      draw(now / 1000);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      drawStaticPlanetRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [planet, runtimeTiles]);

  // 右侧注册步骤推进或完成时，联动左侧半星绽放暖金星冕耀斑 + 一颗像素流星
  useEffect(() => {
    if (celebratePulseSeq === prevCelebrateSeqRef.current) return;
    prevCelebrateSeqRef.current = celebratePulseSeq;
    if (expanded) return;
    const now = performance.now();
    halfPulseRef.current = { startMs: now, kind: 'step' };
    halfMeteorRef.current = {
      startMs: now,
      durationMs: 780,
      x0: 156,
      y0: 26,
      vx: -96,
      vy: 66,
      color: '#ffdf8a',
    };
  }, [celebratePulseSeq, expanded]);

  // 左侧半星透明像素宇宙微交互层（星冕耀斑脉冲 + 定时流星 + 悬停星尘 + 步骤联动）
  useEffect(() => {
    if (expanded) return;
    const cv = halfFxCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const W = 180;
    const H = 280;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const drawStaticGlow = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      const cx = -4;
      const cy = H / 2;
      const baseR = 114;
      ctx.fillStyle = 'rgba(255, 223, 138, 0.22)';
      for (let i = -8; i <= 8; i++) {
        const ang = i * 0.095;
        ctx.fillRect(Math.round(cx + Math.cos(ang) * baseR), Math.round(cy + Math.sin(ang) * baseR), 2, 2);
      }
    };

    if (reducedMotion) {
      drawStaticGlow();
      return;
    }

    let rafId = 0;
    let lastDraw = -Infinity;
    let nextMeteorAt = performance.now() + 5200;
    let meteorIdx = 0;
    let disposed = false;

    const drawFx = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      const cx = -4;
      const cy = H / 2;
      const baseR = 112;
      const hovered = halfHoveredRef.current;

      // 1. 每 5.2~6.8 秒自然划过一道轻盈像素流星
      if (!halfMeteorRef.current && now >= nextMeteorAt) {
        meteorIdx += 1;
        const startY = 20 + ((meteorIdx * 37) % 72);
        halfMeteorRef.current = {
          startMs: now,
          durationMs: 760,
          x0: 158 + (meteorIdx % 3) * 6,
          y0: startY,
          vx: -88,
          vy: 62,
          color: meteorIdx % 2 === 0 ? '#9beeff' : '#ffdf8a',
        };
        nextMeteorAt = now + 5200 + ((meteorIdx * 431) % 1600);
      }

      // 2. 星冕耀斑波纹（悬停触发柔和波纹，步骤推进触发暖金脉冲）
      const pulse = halfPulseRef.current;
      if (pulse) {
        const duration = pulse.kind === 'step' ? 1150 : 880;
        const p = (now - pulse.startMs) / duration;
        if (p >= 1) {
          halfPulseRef.current = null;
        } else {
          const ease = 1 - (1 - p) * (1 - p);
          const ringR = baseR + ease * (pulse.kind === 'step' ? 38 : 26);
          const alpha = (1 - p) * (pulse.kind === 'step' ? 0.92 : 0.65);
          const count = pulse.kind === 'step' ? 28 : 20;
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          for (let i = 0; i < count; i++) {
            const ang = -1.15 + (i / (count - 1)) * 2.3;
            const px = Math.round(cx + Math.cos(ang) * ringR);
            const py = Math.round(cy + Math.sin(ang) * ringR);
            if (px < 0 || px >= W || py < 0 || py >= H) continue;
            ctx.fillStyle = i % 3 === 0 ? '#fff6d6' : pulse.kind === 'step' ? '#ffcf6b' : '#8ef0ff';
            ctx.fillRect(px, py, 2, 2);
          }
          // 逸出暖金像素星尘
          const dustCount = pulse.kind === 'step' ? 12 : 7;
          for (let d = 0; d < dustCount; d++) {
            const ang = -0.95 + (d / Math.max(1, dustCount - 1)) * 1.9 + Math.sin(d * 2.1) * 0.08;
            const dist = baseR + 6 + ease * (24 + (d % 4) * 9);
            const dx = Math.round(cx + Math.cos(ang) * dist);
            const dy = Math.round(cy + Math.sin(ang) * dist);
            if (dx < 0 || dx >= W || dy < 0 || dy >= H) continue;
            ctx.fillStyle = d % 2 === 0 ? '#ffdf8a' : '#7ef3ff';
            ctx.fillRect(dx, dy, 2, 2);
          }
          ctx.restore();
        }
      }

      // 3. 持续悬停微光星尘粒子
      if (hovered) {
        const t = now / 1000;
        for (let i = 0; i < 8; i++) {
          const cycle = (t * 0.85 + i * 0.125) % 1;
          const ang = -0.9 + (i / 7) * 1.8;
          const dist = baseR + 4 + cycle * 24;
          const dx = Math.round(cx + Math.cos(ang) * dist);
          const dy = Math.round(cy + Math.sin(ang) * dist);
          if (dx < 0 || dx >= W || dy < 0 || dy >= H) continue;
          ctx.save();
          ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.85;
          ctx.fillStyle = i % 2 === 0 ? '#ffdf8a' : '#8ef0ff';
          ctx.fillRect(dx, dy, 2, 2);
          ctx.restore();
        }
      }

      // 4. 像素流星（亮头 + 6 格阶梯渐隐尾迹）
      const m = halfMeteorRef.current;
      if (m) {
        const p = (now - m.startMs) / m.durationMs;
        if (p >= 1) {
          halfMeteorRef.current = null;
        } else {
          const headX = m.x0 + m.vx * p;
          const headY = m.y0 + m.vy * p;
          const tailSteps = 7;
          for (let s = 0; s < tailSteps; s++) {
            const tp = Math.max(0, p - s * 0.032);
            const sx = Math.round(m.x0 + m.vx * tp);
            const sy = Math.round(m.y0 + m.vy * tp);
            if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
            ctx.save();
            ctx.globalAlpha = Math.max(0, (1 - s / tailSteps) * (1 - p * 0.35));
            ctx.fillStyle = s === 0 ? '#ffffff' : m.color;
            const sz = s === 0 ? 3 : s < 3 ? 2 : 1;
            ctx.fillRect(sx, sy, sz, sz);
            ctx.restore();
          }
          // 流星头微十字光点
          ctx.save();
          ctx.globalAlpha = Math.max(0, 0.75 * (1 - p * 0.4));
          ctx.fillStyle = '#fff9e0';
          ctx.fillRect(Math.round(headX) - 1, Math.round(headY) + 1, 5, 1);
          ctx.fillRect(Math.round(headX) + 1, Math.round(headY) - 1, 1, 5);
          ctx.restore();
        }
      }
    };

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden || now - lastDraw < 42) return;
      lastDraw = now;
      drawFx(now);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [expanded]);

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
    if (!tourDioramaActive) return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const diorama = (dioramaRef.current ??= new DioramaRenderer({ enableLandmarks: true }));
    diorama.setShowGrid(true);
    diorama.setHideRobot(true);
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
  }, [tourDioramaActive, selectedEntry.st, registryTick]);

  const mapPointerToPlanetPixel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * PLANET_W;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * PLANET_H;
    return { px, py };
  };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!expanded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    targetRotRef.current = null;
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

  const heatmapItems = useMemo<DashboardHeatmapItem[]>(
    () =>
      orderedTiles.map((entry) => ({
        tileIndex: entry.meta.index,
        revealOrder: entry.meta.revealOrder,
        logicalDate: entry.logicalDate,
        lit: entry.lit,
        tokens: entry.st.tokens,
        tierCode: entry.st.tier.code,
        tierName: entry.st.tier.backendName,
        medium: entry.meta.medium,
        displayTitle: tileDisplayTitles[entry.meta.index] ?? MEDIUM_REGISTRY[entry.meta.medium].name,
      })),
    [orderedTiles, tileDisplayTitles],
  );

  const tileNumber = selectedEntry.meta.revealOrder + 1;
  const tileName = tileDisplayTitles[selectedEntry.meta.index];
  const tileMedium = MEDIUM_REGISTRY[selectedEntry.meta.medium];

  return (
    <>
      {/* 左缘半星槽位 + 弧形文字与星冕微交互层（同一颗 3D 星球本尊由下方共享层渲染并从此处真实飞出/飞回） */}
      <div
        data-testid="guest-half-planet-pane"
        aria-hidden={expanded}
        className={`relative h-[min(70vw,300px,35dvh)] w-full shrink-0 [--planet-radius:min(33vw,152px,16.5dvh)] lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-0 lg:z-[36] lg:h-full lg:w-[calc(var(--planet-radius)*1.42)] lg:[--planet-radius:min(21.5vw,33.5dvh)] ${
          expanded ? 'pointer-events-none' : ''
        }`}
      >
        <button
          ref={expandButtonRef}
          type="button"
          tabIndex={expanded ? -1 : 0}
          data-testid="guest-preview-expand-btn"
          aria-expanded={expanded}
          aria-label={GUEST_TOUR_LABEL}
          onClick={onExpand}
          onMouseEnter={() => {
            halfHoveredRef.current = true;
            halfPulseRef.current = { startMs: performance.now(), kind: 'hover' };
          }}
          onMouseLeave={() => {
            halfHoveredRef.current = false;
          }}
          onFocus={() => {
            halfHoveredRef.current = true;
            halfPulseRef.current = { startMs: performance.now(), kind: 'hover' };
          }}
          onBlur={() => {
            halfHoveredRef.current = false;
          }}
          className={`group relative block h-full w-[calc(var(--planet-radius)*1.42)] overflow-hidden text-[#ffdf9b] [--arc-radius:calc(var(--planet-radius)*1.16)] [--planet-center:calc(var(--planet-radius)*-0.035)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#ffdf9b] lg:w-full ${
            expanded ? 'pointer-events-none cursor-default' : 'pointer-events-auto cursor-pointer'
          }`}
        >
          {/* 不可见收起态星球坐标槽：供唯一共享 3D 星球本尊对齐 */}
          <div
            ref={collapsedPlanetSlotRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-[var(--planet-center)] aspect-square w-[calc(var(--planet-radius)*10/3)] -translate-x-1/2 -translate-y-1/2"
          />
          <canvas
            ref={halfFxCanvasRef}
            width={180}
            height={280}
            aria-hidden="true"
            data-testid="guest-half-planet-fx"
            className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300 motion-reduce:transition-none [image-rendering:pixelated] ${
              expanded ? 'opacity-0' : 'opacity-100 delay-200'
            }`}
          />
          <span
            aria-hidden="true"
            data-testid="guest-preview-arc"
            className={`pointer-events-none absolute inset-0 font-bold text-[length:var(--arc-font)] leading-none tracking-normal transition-opacity duration-300 motion-reduce:transition-none [--arc-font:clamp(13px,3.8vw,16px)] [--arc-step:atan2(calc(var(--arc-font)*0.96),var(--arc-radius))] [text-shadow:2px_2px_0_#090d1f,0_0_8px_#0a1027] group-hover:text-[#fff0cb] lg:[--arc-font:clamp(16px,1.3vw,22px)] ${
              expanded ? 'opacity-0' : 'opacity-100 delay-250'
            }`}
          >
            {GUEST_TOUR_ARC_GLYPHS.map((glyph, index) => (
              <span
                key={index}
                className="absolute w-max -translate-x-1/2 -translate-y-1/2"
                style={{
                  '--arc-angle': `calc(var(--arc-step) * ${index - (GUEST_TOUR_ARC_GLYPHS.length - 1) / 2})`,
                  left: 'calc(var(--planet-center) + cos(var(--arc-angle)) * var(--arc-radius))',
                  top: 'calc(50% + sin(var(--arc-angle)) * var(--arc-radius))',
                  rotate: 'calc(var(--arc-angle) * 0.45)',
                } as React.CSSProperties}
              >
                {glyph}
              </span>
            ))}
          </span>
        </button>
      </div>

      {/* 全屏唯一共享 3D 示范星球本尊（同一画布从左缘半露位 700ms 平滑飞移至导览主位，绝不重建或换球） */}
      <div
        data-testid="guest-shared-planet-layer"
        data-planet-expanded={expanded ? 'true' : 'false'}
        className={`fixed top-0 left-0 z-[35] will-change-transform ${
          planetBox.ready
            ? 'transition-transform duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
            : ''
        } ${expanded && !usageOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
        style={{
          width: `${BASE_PLANET_PX}px`,
          height: `${BASE_PLANET_PX}px`,
          transformOrigin: 'center center',
          transform: `translate3d(${Math.round(planetBox.cx - BASE_PLANET_PX / 2)}px, ${Math.round(
            planetBox.cy - BASE_PLANET_PX / 2,
          )}px, 0) scale(${planetBox.scale.toFixed(4)})`,
          opacity: planetBox.ready ? 1 : 0,
        }}
      >
        <canvas
          ref={sharedPlanetCanvasRef}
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
          className={`block h-full w-full touch-none [image-rendering:pixelated] ${
            expanded ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
          }`}
        />
      </div>

      {/* 透明空间导览层：共用同一片星海，标题、30 格与右侧黄金星日晷在星球飞入后半拍轻柔滑入显影 */}
      <section
        data-testid="guest-expanded-preview-pane"
        data-drawer-open={expanded ? 'true' : 'false'}
        aria-label="示范星球导览"
        aria-hidden={!expanded}
        className={`fixed inset-0 z-30 flex flex-col overflow-hidden bg-transparent ${
          expanded ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div ref={tourScrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1160px] px-4 py-4 sm:px-8 sm:py-6 lg:pt-9">
            <header
              className={`relative z-10 mb-3 flex items-end justify-between gap-2 border-b-2 border-[#344564] pb-3 transition-[transform,opacity] motion-reduce:transition-none sm:mb-4 sm:gap-4 ${
                expanded
                  ? 'translate-y-0 opacity-100 delay-[160ms] duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                  : '-translate-y-3 opacity-0 duration-[220ms] ease-out'
              }`}
            >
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
                tabIndex={expanded ? 0 : -1}
                data-testid="guest-preview-usage-button"
                aria-haspopup="dialog"
                aria-expanded={usageOpen}
                onClick={() => (usageOpen ? closeUsage() : setUsageOpen(true))}
                className="px-console-btn-amber mb-0.5 flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdb92] sm:px-3"
              >
                <PixelIcon name="chart" size={14} />
                Token 用量
              </button>
            </header>

            <div className="grid items-center gap-4 pb-20 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] sm:gap-6 lg:pb-8">
              <div data-testid="guest-preview-view-planet" className="min-w-0 bg-transparent">
                <div className="relative flex aspect-[7/4] items-center justify-center overflow-visible bg-transparent md:aspect-[8/5]">
                  {/* 不可见展开态星球主位槽：共享 3D 星球本尊飞入此处精准落位 */}
                  <div
                    ref={expandedPlanetSlotRef}
                    aria-hidden="true"
                    className="pointer-events-none aspect-square w-full max-w-[320px] sm:max-w-[580px]"
                  />
                </div>

                <div
                  className={`mt-2 px-1 py-2 transition-[transform,opacity] motion-reduce:transition-none ${
                    expanded
                      ? 'translate-y-0 opacity-100 delay-[200ms] duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                      : 'translate-y-4 opacity-0 duration-[220ms] ease-out'
                  }`}
                >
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
                          tabIndex={expanded ? 0 : -1}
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
                            : 'border-[#415478] bg-[#1b2b45]/80 text-[#d5e1f4] hover:border-[#7ef3ff] hover:bg-[#2a4264]'}`}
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
                className={`flex min-w-0 flex-col items-center bg-transparent text-center transition-[transform,opacity] motion-reduce:transition-none md:self-center ${
                  expanded
                    ? 'translate-x-0 opacity-100 delay-[180ms] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                    : 'translate-x-8 opacity-0 duration-[220ms] ease-out'
                }`}
              >
                <div className="px-2 py-1">
                  <div className="mb-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-mono font-bold text-[#ffdb92]">地块 #{tileNumber}</span>
                    <span className="border border-[#405476] bg-[#1a2d49]/80 px-1.5 py-0.5 text-[#bce7f2]">{tileMedium.name}</span>
                  </div>
                  <h2 id="guest-preview-tile-heading" className="font-pixel text-base leading-relaxed text-[#f5efe0] [text-shadow:2px_2px_0_#090d1f] sm:text-xl">
                    {tileName}
                  </h2>
                </div>
                <div className="my-2 flex h-[156px] w-full min-w-0 items-center justify-center overflow-visible bg-transparent sm:my-3 sm:h-auto">
                  <canvas
                    ref={tileCanvasRef}
                    width={DIORAMA_W}
                    height={DIORAMA_H}
                    data-testid="guest-tile-diorama-canvas"
                    aria-label={`示范地块 ${tileNumber}，${tileName}`}
                    className="block h-auto w-full max-w-[240px] sm:max-w-[340px] [image-rendering:pixelated]"
                  />
                </div>
                <div className="flex items-center justify-center gap-2.5 px-2 py-1 text-xs text-[#b9cae3]">
                  <span>成长档位</span>
                  <span><strong className="mr-1.5 font-mono text-[#ffdb92]">{selectedEntry.st.tier.code}</strong>{selectedEntry.st.tier.backendName}</span>
                </div>
              </section>
            </div>
          </div>
        </div>
        {drawerOverlay}
      </section>

      <UsageDashboardModal
        open={expanded && usageOpen}
        onClose={closeUsage}
        maskedDemo
        dialogTestId="guest-preview-usage-dialog"
        planetName={planet.name}
        todayTokens={selectedEntry.st.tokens}
        todayTierCode={selectedEntry.st.tier.code}
        todayTierName={selectedEntry.st.tier.backendName}
        totalTokens={totalDemoTokens}
        litDays={DEMO_SINGLE_PLANET_LIT_DAYS}
        heatmapItems={heatmapItems}
        usageInsights={null}
        isDemoMode
        onSelectTile={(tileIndex) => {
          faceTile(tileIndex);
          setSelectedIdx(tileIndex);
          drawStaticPlanetRef.current?.();
        }}
      />
    </>
  );
}
