'use client';

import { getAmbientEngine } from '@/audio/ambientEngine';
import { AmbientSoundControl } from './AmbientSoundControl';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  MAX_CAP_TOKENS,
  resolveTileState,
  type MediumType,
} from '@lingyu/engine';
import {
  DIORAMA_H,
  DIORAMA_W,
  DioramaRenderer,
  ISO_CY,
  resolvePlanetTileVisual,
} from '@/renderer/dioramaRenderer';
import { findLandmarkByIdOrAlias, landmarkStore } from '@/renderer/landmarkLibrary';
import { computeAlignAngles, PLANET_H, PLANET_W, PlanetRenderer } from '@/renderer/planetRenderer';
import {
  ACT1_DROP_DURATION_MS,
  ACT2_PLANET_DURATION_MS,
  ACT3_DIVE_DURATION_MS,
  INITIAL_STORY_STATE,
  reduceStoryState,
  STORY_ACTS,
  type StoryAct,
  type StoryState,
} from '@/lib/growthStory';

export type { StoryAct };

// 2×2 等距菱形拼盘合成画布（严格 4:3，透明底）
const CLUSTER_W = 720;
const CLUSTER_H = 540;
const CLUSTER_CX = 360;
const CLUSTER_CY = 316;
const ISO_STEP_X = 144; // 单地块半宽 136 + 8px 呼吸间隙
const ISO_STEP_Y = 72;  // 单地块半高 68 + 4px 呼吸间隙

interface ShowcaseTileSpec {
  readonly id: 'north' | 'west' | 'east' | 'south';
  readonly medium: MediumType;
  readonly landmarkId: string;
  readonly seed: string;
  /** 该地皮在 720×540 拼盘画布中的菱形中心坐标 */
  readonly targetX: number;
  readonly targetY: number;
  /** 注入水流弧线的横向拱度，让 4 股水流优雅分散 */
  readonly arcBendX: number;
  readonly dropDelay: number;
}

/**
 * 2×2 四大王牌奇观拼盘（严格按画家算法从后到前：上 → 左 → 右 → 下）：
 * - 上（北）：land + sakura-shrine-hill（樱丘古社）
 * - 左（西）：land + terraced-rice-mill（镜水梯田）
 * - 右（东）：water + floating-raft-village（浮排渔村）
 * - 下（南）：sand + sandstone-citadel（砂岩古城）
 */
const SHOWCASE_TILES: readonly ShowcaseTileSpec[] = [
  {
    id: 'north',
    medium: 'land',
    landmarkId: 'sakura-shrine-hill',
    seed: 'LINGYU-SHOWCASE-SAKURA',
    targetX: CLUSTER_CX,
    targetY: CLUSTER_CY - ISO_STEP_Y,
    arcBendX: -14,
    dropDelay: 0,
  },
  {
    id: 'west',
    medium: 'land',
    landmarkId: 'terraced-rice-mill',
    seed: 'LINGYU-SHOWCASE-TERRACE',
    targetX: CLUSTER_CX - ISO_STEP_X,
    targetY: CLUSTER_CY,
    arcBendX: -54,
    dropDelay: 0.04,
  },
  {
    id: 'east',
    medium: 'water',
    landmarkId: 'floating-raft-village',
    seed: 'LINGYU-SHOWCASE-RAFT',
    targetX: CLUSTER_CX + ISO_STEP_X,
    targetY: CLUSTER_CY,
    arcBendX: 54,
    dropDelay: 0.04,
  },
  {
    id: 'south',
    medium: 'sand',
    landmarkId: 'sandstone-citadel',
    seed: 'LINGYU-SHOWCASE-CITADEL',
    targetX: CLUSTER_CX,
    targetY: CLUSTER_CY + ISO_STEP_Y,
    arcBendX: 16,
    dropDelay: 0.08,
  },
] as const;

const SHOWCASE_STATES = SHOWCASE_TILES.map((spec) => {
  const blueprint = buildTileBlueprint(spec.seed, spec.medium);
  return {
    spec,
    s0: resolveTileState(blueprint, 0, 1, 'noon'),
    s4: resolveTileState(blueprint, MAX_CAP_TOKENS, 1, 'noon'),
  };
});

// 明星 3D 像素星球：翠绿陆地 × 紫蓝星海 15:15 交错 + 宽颗粒行星环 + 3 枚环绕物 + 30/30 全亮满阶微缩奇观
const STORY_PLANET = generatePlanet('LINGYU-HERO-006');
const FIRST_TILE =
  STORY_PLANET.tiles.find((tile) => tile.medium === 'land') ??
  STORY_PLANET.tiles.find((tile) => tile.revealOrder === 0)!;

// 8 大地貌代表色（用于第 2 幕外围 26 块微缩像素菱形块螺旋汇拢）
const BIOME_DIAMOND_COLORS: readonly [string, string][] = [
  ['#3ea6e8', '#1f6fb2'], // water
  ['#68c9c4', '#388e96'], // coast
  ['#72c968', '#428e48'], // land
  ['#f07c48', '#a83c24'], // lava
  ['#e8c27a', '#b08642'], // sand
  ['#6cb58e', '#3c735c'], // swamp
  ['#a8e2ff', '#5c9ec4'], // ice
  ['#a898ff', '#6252b8'], // starlight
];

// 26 块外围微缩地皮（与中心 4 块共同凑成 30 块汇拢成星）
const ORBIT_TILES = Array.from({ length: 26 }, (_, idx) => {
  const golden = idx * 2.399963;
  const dist = 215 + (idx % 5) * 38;
  const [top, side] = BIOME_DIAMOND_COLORS[idx % BIOME_DIAMOND_COLORS.length]!;
  return {
    angle: golden,
    dist,
    spin: (idx % 2 === 0 ? 1 : -1) * (1.25 + (idx % 3) * 0.45),
    top,
    side,
    delay: (idx % 6) * 0.032,
  };
});

// 全屏极稀疏柔和像素背景星点（纯静态坐标，完全无矩形分层）
const BG_STARS = Array.from({ length: 34 }, (_, idx) => ({
  left: ((idx * 37 + 11) % 96) + 2,
  top: ((idx * 53 + 7) % 92) + 4,
  size: idx % 5 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#9be8ff' : idx % 3 === 1 ? '#ffebaa' : '#c6d4f2',
  opacity: idx % 4 === 0 ? 0.42 : 0.22,
}));

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function drawMiniIsoTile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  topColor: string,
  sideColor: string,
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const r = Math.max(3, Math.round(rx));
  const ry = Math.max(2, Math.round(r * 0.5));
  ctx.fillStyle = sideColor;
  ctx.fillRect(ix - r + 1, iy + 1, (r - 1) * 2, Math.max(3, ry));
  ctx.fillStyle = topColor;
  for (let dy = -ry; dy <= ry; dy++) {
    const halfW = Math.max(1, Math.round(r * (1 - Math.abs(dy) / (ry + 0.5))));
    ctx.fillRect(ix - halfW, iy + dy, halfW * 2, 1);
  }
}

function drawPixelIsoRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.02 || rx <= 4) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = color;
  const steps = Math.max(28, Math.round(rx * 1.4));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.restore();
}

function drawPixelDroplet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pixelSize = 3,
): void {
  const rows = [
    '.....O.....',
    '....OCO....',
    '....OCO....',
    '...OCLCO...',
    '...OCLCO...',
    '..OCLLBCO..',
    '..OCLGBCO..',
    '.OCLLGGBCO.',
    '.OCLGGGBBO.',
    '.OCCBBBBBO.',
    '..OCBBBBO..',
    '...OBBBO...',
    '....OOO....',
  ];
  const palette: Record<string, string> = {
    O: '#0b1830',
    B: '#2877cf',
    C: '#58d4ff',
    L: '#e8fbff',
    G: '#ffe88c',
  };
  const halfW = Math.floor(rows[0]!.length / 2);
  const halfH = Math.floor(rows.length / 2);
  const ox = Math.round(cx - halfW * pixelSize);
  const oy = Math.round(cy - halfH * pixelSize);

  for (let r = 0; r < rows.length; r++) {
    const line = rows[r]!;
    for (let c = 0; c < line.length; c++) {
      const col = palette[line[c]!];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + c * pixelSize, oy + r * pixelSize, pixelSize, pixelSize);
    }
  }
}

export interface GrowthStoryStageProps {
  /** 'pre-auth' 用于注册前首屏，'modal' 用于工作台内引导 */
  variant: 'pre-auth' | 'modal';
  journeySound?: boolean;
  /** 完成全部 3 幕（第 3 幕点击星球俯冲结束）后进入下一步 */
  onFinish: () => void;
  /** 点击右上角「跳过」或按 Escape */
  onSkip: () => void;
  /** 可选：pre-auth 模式下右上角并列极低调「已有账号」入口 */
  onLogin?: () => void;
  /** 可选：每次重新打开时重置到第 1 幕 */
  resetKey?: number;
  /** 兼容旧调用方保留 */
  finishLabel?: string;
  dailyModeNote?: string;
}

const WELCOME_DURATION_MS = 1800;

export function GrowthStoryStage({
  variant,
  onFinish,
  onSkip,
  onLogin,
  resetKey = 0,
  journeySound = false,
}: GrowthStoryStageProps) {
  const [story, setStory] = useState<StoryState>(INITIAL_STORY_STATE);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(true);

  useEffect(() => {
    if (!welcomeOpen) return;
    const timer = window.setTimeout(() => setWelcomeOpen(false), WELCOME_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [welcomeOpen]);

  const clusterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const storyRef = useRef<StoryState>(story);
  const animStartRef = useRef<number>(0);
  const diveStartRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotXRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetX);
  const finishTriggeredRef = useRef<boolean>(false);
  const appliedModeRef = useRef<'none' | 's0' | 's4'>('none');

  storyRef.current = story;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    finishTriggeredRef.current = false;
    appliedModeRef.current = 'none';
    setStory(INITIAL_STORY_STATE);
  }, [resetKey]);

  useEffect(() => {
    if (story.finished && !finishTriggeredRef.current) {
      finishTriggeredRef.current = true;
      onFinish();
    }
  }, [story.finished, onFinish]);

  const jumpToAct = useCallback((targetAct: StoryAct) => {
    setWelcomeOpen(false);
    finishTriggeredRef.current = false;
    appliedModeRef.current = 'none';
    setStory((prev) => reduceStoryState(prev, { type: 'jump', act: targetAct }));
  }, []);

  const handleStageClick = useCallback(() => {
    const cur = storyRef.current;
    if (welcomeOpen || cur.phase === 'playing' || cur.finished) return;

    if (journeySound) getAmbientEngine().beginJourney();
    const next = reduceStoryState(cur, { type: 'click', reducedMotion });
    if (reducedMotion) {
      setStory(next);
      return;
    }

    animStartRef.current = performance.now();
    if (cur.act === 2) {
      diveStartRotYRef.current = planetRotYRef.current;
    }
    setStory(next);
  }, [journeySound, reducedMotion, welcomeOpen]);

  // 键盘无障碍：Enter / Space 触发当前幕点击，Escape 跳过
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.querySelector('[aria-label="引导配乐设置"]')) return;
        event.preventDefault();
        onSkip();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const activeTag = document.activeElement?.tagName;
        const isTopControl =
          activeTag === 'BUTTON' &&
          document.activeElement?.getAttribute('data-story-stage') !== 'true';
        if (isTopControl || activeTag === 'INPUT') return;
        event.preventDefault();
        handleStageClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStageClick, onSkip]);

  // 统一全 3 幕纯像素渲染主循环：
  // - 4 个透明底离屏 DioramaRenderer 按画家算法（上→左→右→下）合成 2×2 等距拼盘
  // - PlanetRenderer 透明底渲染 30/30 全亮满阶王牌 3D 像素星球
  // - 顶层透明底 FX 画布绘制星光水滴、4 股弧线水流、星辉涟漪、26 块菱形汇拢与俯冲星轨
  useEffect(() => {
    const clusterCanvas = clusterCanvasRef.current;
    const planetCanvas = planetCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    const clusterCtx = clusterCanvas?.getContext('2d');
    const planetCtx = planetCanvas?.getContext('2d');
    const fxCtx = fxCanvas?.getContext('2d');
    if (!clusterCanvas || !planetCanvas || !fxCanvas || !clusterCtx || !planetCtx || !fxCtx) return;

    // 为 4 块王牌地皮创建各自独立的离屏透明底画布与渲染器
    const tileSlots = SHOWCASE_STATES.map(({ spec, s0, s4 }) => {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = DIORAMA_W;
      offCanvas.height = DIORAMA_H;
      const offCtx = offCanvas.getContext('2d')!;
      const imgData = offCtx.createImageData(DIORAMA_W, DIORAMA_H);
      const renderer = new DioramaRenderer();
      renderer.setShowGrid(false);
      renderer.setHideRobot(true);
      return {
        spec,
        s0,
        s4,
        offCanvas,
        offCtx,
        imgData,
        renderer,
        drawX: Math.round(spec.targetX - DIORAMA_W / 2),
        drawY: Math.round(spec.targetY - ISO_CY),
      };
    });

    const planetImage = planetCtx.createImageData(PLANET_W, PLANET_H);
    const planetRenderer = new PlanetRenderer();

    // 后台立刻预解码 4 套王牌 S4 奇观 PNG（含帧动画），确保点水滴瞬间 4 块齐绽零闪烁
    const preloadShowcaseS4 = () => {
      const reg = landmarkStore.getRegistry();
      if (!reg) return;
      for (const spec of SHOWCASE_TILES) {
        const lm = findLandmarkByIdOrAlias(reg, spec.landmarkId);
        if (!lm) continue;
        const s4Stage = lm.stages.find((st) => st.stage === 4) ?? lm.stages[lm.stages.length - 1];
        if (!s4Stage) continue;
        landmarkStore.getBitmap(s4Stage.src, lm.anchorX, lm.anchorY);
        if (s4Stage.frames) {
          for (const frameSrc of s4Stage.frames) {
            landmarkStore.getBitmap(frameSrc, lm.anchorX, lm.anchorY);
          }
        }
      }
    };

    const precomputedPlanetTiles = STORY_PLANET.tiles.map((tile) => {
      const blueprint = buildTileBlueprint(tile.seed, tile.medium);
      const state = resolveTileState(blueprint, MAX_CAP_TOKENS, tile.revealOrder + 1, 'noon');
      return { tile, state };
    });

    let cachedPlanetVisuals = precomputedPlanetTiles.map(({ tile, state }) => ({
      tile,
      state,
      visual: resolvePlanetTileVisual(state),
    }));

    const unsub = landmarkStore.subscribe(() => {
      preloadShowcaseS4();
      appliedModeRef.current = 'none';
      cachedPlanetVisuals = precomputedPlanetTiles.map(({ tile, state }) => ({
        tile,
        state,
        visual: resolvePlanetTileVisual(state),
      }));
    });
    void landmarkStore.load().then(() => {
      preloadShowcaseS4();
      appliedModeRef.current = 'none';
    });

    const applyClusterMode = (mode: 's0' | 's4') => {
      if (appliedModeRef.current === mode) return;
      appliedModeRef.current = mode;
      for (const slot of tileSlots) {
        if (mode === 's0') {
          slot.renderer.setLandmarkConfig('none', null, null);
          slot.renderer.loadState(slot.s0);
        } else {
          slot.renderer.setLandmarkConfig(slot.spec.landmarkId, 4, slot.spec.landmarkId);
          slot.renderer.loadState(slot.s4);
        }
      }
    };

    let raf = 0;
    let lastFrameMs = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      raf = window.requestAnimationFrame(tick);
      if (now - lastFrameMs < 33) return; // ~30fps 低功耗丝滑像素韵律
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;

      const tSec = now / 1000;
      const cur = storyRef.current;
      const elapsedMs = cur.phase === 'playing' ? Math.max(0, now - animStartRef.current) : 0;

      // 1. 计算当前幕 2×2 群岛与 3D 星球的可见性、缩放、状态
      let clusterMode: 's0' | 's4' | null = null;
      let clusterOpacity = 0;
      let clusterScale = 1;
      let clusterDim = false;

      let planetOpacity = 0;
      let planetScale = 1.08;

      if (cur.act === 0) {
        clusterOpacity = 1;
        clusterScale = 1;
        if (cur.phase === 'ready') {
          clusterMode = 's0';
          clusterDim = true;
        } else {
          const p = clamp01(elapsedMs / ACT1_DROP_DURATION_MS);
          const erupted = p >= 0.44;
          clusterMode = erupted ? 's4' : 's0';
          clusterDim = !erupted;
          if (elapsedMs >= ACT1_DROP_DURATION_MS) {
            setStory((prev) =>
              prev.act === 0 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      } else if (cur.act === 1) {
        if (cur.phase === 'ready') {
          clusterMode = 's4';
          clusterOpacity = 1;
          clusterScale = 1;
        } else {
          const p = clamp01(elapsedMs / ACT2_PLANET_DURATION_MS);
          // 前 0.68s (p <= 0.46)：2×2 四大满阶奇观微缩聚拢至中心
          if (p <= 0.48) {
            const shrinkT = easeInOutCubic(p / 0.48);
            clusterMode = 's4';
            clusterScale = lerp(1, 0.16, shrinkT);
            clusterOpacity = lerp(1, 0, clamp01((p - 0.14) / 0.34));
          }
          // 后 0.85s (p >= 0.42)：3D 星球在正中心圆心无缝显影并开始自转
          if (p >= 0.42) {
            const revealT = easeOutCubic((p - 0.42) / 0.58);
            planetOpacity = revealT;
            planetScale = lerp(0.32, 1.08, revealT);
            if (!reducedMotion) {
              planetRotYRef.current += dt * 0.34;
            }
          }
          if (elapsedMs >= ACT2_PLANET_DURATION_MS) {
            setStory((prev) =>
              prev.act === 1 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      } else {
        // 第 3 幕：正中心延续同一颗 3D 自转像素星球，点击后 0.75s 俯冲直接进入下一步
        if (cur.phase === 'ready') {
          planetOpacity = 1;
          planetScale = 1.08;
          if (!reducedMotion) {
            planetRotYRef.current += dt * 0.34;
          }
        } else {
          const p = clamp01(elapsedMs / ACT3_DIVE_DURATION_MS);
          const easeIn = p * p * p;
          const align = computeAlignAngles(FIRST_TILE.center, diveStartRotYRef.current);
          planetRotYRef.current =
            lerp(diveStartRotYRef.current, align.targetY, Math.min(1, p * 1.4)) + easeIn * 1.4;
          planetRotXRef.current = lerp(planetRotXRef.current, align.targetX, Math.min(1, dt * 8));
          planetScale = 1.08 + easeIn * 2.5;
          planetOpacity = Math.max(0, 1 - Math.max(0, (p - 0.45) / 0.55));

          if (elapsedMs >= ACT3_DIVE_DURATION_MS) {
            setStory((prev) =>
              prev.act === 2 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      }

      // 2. 合成 2×2 等距菱形拼盘（严格按画家算法：上 → 左 → 右 → 下）
      clusterCanvas.style.opacity = clusterOpacity.toFixed(3);
      clusterCanvas.style.transform = `scale(${clusterScale.toFixed(3)})`;
      clusterCanvas.style.filter = clusterDim ? 'brightness(0.75) saturate(0.8)' : 'none';
      if (clusterOpacity > 0.01 && clusterMode !== null) {
        applyClusterMode(clusterMode);
        clusterCtx.clearRect(0, 0, CLUSTER_W, CLUSTER_H);
        clusterCtx.imageSmoothingEnabled = false;
        for (const slot of tileSlots) {
          slot.renderer.renderFrame(slot.offCtx, slot.imgData, tSec, dt, 'breezy', 1);
          clusterCtx.drawImage(slot.offCanvas, slot.drawX, slot.drawY);
        }
      }

      // 3. 透明底渲染 3D 星球
      planetCanvas.style.opacity = planetOpacity.toFixed(3);
      planetCanvas.style.transform = `scale(${planetScale.toFixed(3)})`;
      if (planetOpacity > 0.01) {
        const runtime = cachedPlanetVisuals.map(({ tile, state, visual }) => ({
          index: tile.index,
          lit: true,
          tokens: state.tokens,
          heroSpecies: state.activeSlots[0]?.species ?? 'tree',
          phase: tile.index * 0.7,
          thumb: visual.thumb,
          miniature: visual.miniature,
          landmarks: visual.glowAnchors,
        }));
        planetRenderer.renderFrame(
          planetCtx,
          planetImage,
          STORY_PLANET,
          runtime,
          planetRotYRef.current,
          planetRotXRef.current,
          -1,
          -1,
          true,
          tSec,
          true,
        );
      }

      // 4. 顶层透明底像素特效层（720×540 与拼盘 1:1 坐标对齐）
      fxCtx.clearRect(0, 0, CLUSTER_W, CLUSTER_H);
      fxCtx.imageSmoothingEnabled = false;
      const dropOriginX = CLUSTER_CX;
      const dropOriginY = 92;

      if (cur.act === 0) {
        if (cur.phase === 'ready') {
          const bob = reducedMotion ? 0 : Math.round(Math.sin(tSec * 2.8) * 5);
          const dropY = dropOriginY + bob;
          // 细碎青金色星尘聚入主水滴
          for (let i = 0; i < 12; i++) {
            const cycle = (tSec * 0.72 + i * 0.16) % 1;
            const spread = (1 - cycle) * 52;
            const px = dropOriginX + Math.sin(i * 2.3 + tSec) * spread;
            const py = dropY - 68 + cycle * 60;
            fxCtx.fillStyle = i % 2 === 0 ? '#7ef3ff' : '#ffe48a';
            fxCtx.globalAlpha = Math.sin(cycle * Math.PI) * 0.85;
            fxCtx.fillRect(Math.round(px), Math.round(py), 3, 3);
          }
          fxCtx.globalAlpha = 1;
          drawPixelDroplet(fxCtx, dropOriginX, dropY, 3);
        } else {
          const p = clamp01(elapsedMs / ACT1_DROP_DURATION_MS);
          // 0.0 ~ 0.16：主水滴微绽裂开
          if (p < 0.18) {
            const splitT = p / 0.18;
            fxCtx.globalAlpha = 1 - splitT;
            drawPixelDroplet(fxCtx, dropOriginX, dropOriginY, 3);
            fxCtx.globalAlpha = 1;
            drawPixelIsoRing(
              fxCtx,
              dropOriginX,
              dropOriginY,
              10 + splitT * 34,
              10 + splitT * 34,
              '#8cf4ff',
              (1 - splitT) * 0.85,
            );
          }

          // 4 股青金色像素水流沿弧线同时注入 4 块地皮中心
          for (const spec of SHOWCASE_TILES) {
            const streamStart = 0.06 + spec.dropDelay;
            const streamEnd = 0.44 + spec.dropDelay * 0.5;
            if (p >= streamStart && p <= streamEnd) {
              const t = clamp01((p - streamStart) / (streamEnd - streamStart));
              const ctrlX = (dropOriginX + spec.targetX) / 2 + spec.arcBendX;
              const ctrlY = Math.min(dropOriginY, spec.targetY) - 18;
              // 绘制 7 节流动的像素光尾
              for (let k = 0; k < 7; k++) {
                const segT = clamp01(t - k * 0.045);
                const inv = 1 - segT;
                const sx =
                  inv * inv * dropOriginX + 2 * inv * segT * ctrlX + segT * segT * spec.targetX;
                const sy =
                  inv * inv * dropOriginY + 2 * inv * segT * ctrlY + segT * segT * spec.targetY;
                const sz = k === 0 ? 7 : k <= 2 ? 5 : 3;
                fxCtx.fillStyle = k <= 2 ? '#8cf4ff' : '#ffe88c';
                fxCtx.globalAlpha = Math.max(0.15, 1 - k * 0.13);
                fxCtx.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), sz, sz);
              }
              fxCtx.globalAlpha = 1;
            }

            // 命中地皮中心后炸开 2:1 星辉涟漪与向上升华光粒
            if (p >= streamEnd) {
              const burstT = clamp01((p - streamEnd) / (1 - streamEnd));
              const r1 = 16 + easeOutCubic(burstT) * 116;
              drawPixelIsoRing(
                fxCtx,
                spec.targetX,
                spec.targetY,
                r1,
                r1 * 0.5,
                '#7ef3ff',
                (1 - burstT) * 0.9,
              );
              if (burstT > 0.14) {
                const b2 = (burstT - 0.14) / 0.86;
                const r2 = 12 + easeOutCubic(b2) * 88;
                drawPixelIsoRing(
                  fxCtx,
                  spec.targetX,
                  spec.targetY,
                  r2,
                  r2 * 0.5,
                  '#ffdb92',
                  (1 - b2) * 0.8,
                );
              }
              for (let i = 0; i < 10; i++) {
                const ang = (i / 10) * Math.PI * 2 + spec.targetX * 0.01;
                const dist = 16 + easeOutCubic(burstT) * (54 + (i % 3) * 18);
                const px = spec.targetX + Math.cos(ang) * dist;
                const py =
                  spec.targetY + Math.sin(ang) * dist * 0.48 - burstT * (48 + (i % 4) * 16);
                fxCtx.fillStyle = i % 2 === 0 ? '#ffeb99' : '#7ef3ff';
                fxCtx.globalAlpha = Math.max(0, 1 - burstT);
                fxCtx.fillRect(Math.round(px), Math.round(py), 3, 3);
              }
              fxCtx.globalAlpha = 1;
            }
          }
        }
      } else if (cur.act === 1 && cur.phase === 'playing') {
        const p = clamp01(elapsedMs / ACT2_PLANET_DURATION_MS);
        const cx = CLUSTER_W / 2;
        const cy = CLUSTER_H / 2;
        // 外围 26 块多地貌像素菱形块螺旋汇拢向正中心
        if (p < 0.62) {
          for (const tile of ORBIT_TILES) {
            const localT = clamp01((p - tile.delay) / 0.46);
            if (localT <= 0 || localT >= 1) continue;
            const eased = easeInOutCubic(localT);
            const curDist = lerp(tile.dist, 8, eased);
            const curAng = tile.angle + eased * tile.spin;
            const tx = cx + Math.cos(curAng) * curDist;
            const ty = cy + Math.sin(curAng) * curDist * 0.72;
            const size = lerp(12, 4, eased);
            fxCtx.globalAlpha = Math.sin(localT * Math.PI) * 0.95;
            drawMiniIsoTile(fxCtx, tx, ty, size, tile.top, tile.side);
          }
          fxCtx.globalAlpha = 1;
        }
        // 汇拢瞬间绽放柔和双星环光波
        if (p >= 0.4 && p <= 0.92) {
          const waveT = (p - 0.4) / 0.52;
          const r = 24 + easeOutCubic(waveT) * 196;
          drawPixelIsoRing(fxCtx, cx, cy, r, r * 0.85, '#ffdb92', (1 - waveT) * 0.78);
          drawPixelIsoRing(fxCtx, cx, cy, r * 0.82, r * 0.7, '#8cecff', (1 - waveT) * 0.68);
        }
      } else if (cur.act === 2 && cur.phase === 'playing') {
        const p = clamp01(elapsedMs / ACT3_DIVE_DURATION_MS);
        const cx = CLUSTER_W / 2;
        const cy = CLUSTER_H / 2;
        const alpha = Math.sin(p * Math.PI) * 0.92;
        fxCtx.save();
        fxCtx.globalAlpha = alpha;
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2 + p * 0.35;
          const r1 = 64 + p * 195;
          const r2 = r1 + 22 + p * 44;
          fxCtx.fillStyle = i % 2 === 0 ? '#ffdb92' : '#8cecff';
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r1), Math.round(cy + Math.sin(ang) * r1), 4, 4);
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r2), Math.round(cy + Math.sin(ang) * r2), 3, 3);
        }
        fxCtx.restore();
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      unsub();
      window.cancelAnimationFrame(raf);
      for (const slot of tileSlots) {
        slot.renderer.dispose();
      }
    };
  }, [reducedMotion]);

  const meta = STORY_ACTS[story.act]!;
  const isPlaying = story.phase === 'playing';
  const isPreAuth = variant === 'pre-auth';

  return (
    <div
      data-testid="growth-story-stage"
      data-story-act={story.act}
      data-story-phase={story.phase}
      className="fixed inset-0 z-[110] flex h-dvh w-screen flex-col items-center justify-between overflow-hidden bg-[#13192b] px-4 py-6 text-[#f5efe0] select-none sm:px-8 sm:py-8"
    >
      <style>{`
        @keyframes lyHotspotPulse {
          0%, 100% {
            transform: translate(-50%, -50%) scale(1);
            opacity: 0.92;
          }
          50% {
            transform: translate(-50%, -50%) scale(1.07);
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-story-hotspot {
            animation: none !important;
          }
        }
      `}</style>

      {/* 全屏统一极稀疏柔和像素微星点（完全无矩形分层） */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {BG_STARS.map((star, idx) => (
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

      {/* 顶部极简导航：居中 3 颗像素步骤点 + 右上角安静跳过 / 已有账号 */}
      <header className="relative z-20 grid w-full max-w-[960px] shrink-0 grid-cols-[1fr_auto_1fr] items-center">
        <div>{journeySound && <AmbientSoundControl biome="starlight" isDark compact journey />}</div>
        <nav
          aria-label="引导进度"
          data-testid="story-step-dots"
          className="flex items-center justify-center gap-2.5"
        >
          {STORY_ACTS.map((item) => {
            const isCurrent = item.act === story.act;
            const isPassed = item.act < story.act;
            return (
              <button
                key={item.key}
                type="button"
                aria-label={`第 ${item.act + 1} 幕`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => jumpToAct(item.act)}
                className="flex h-6 cursor-pointer items-center justify-center px-0.5 focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
              >
                <span
                  className={`block h-2 transition-all duration-150 ${
                    isCurrent
                      ? 'w-6 bg-[#ffdb92]'
                      : isPassed
                        ? 'w-2 bg-[#7297d4]'
                        : 'w-2 bg-[#2b3654]'
                  }`}
                  style={{ boxShadow: '0 0 0 1px #0a0f1d' }}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-end gap-4 justify-self-end text-xs sm:text-sm">
          {isPreAuth && onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="min-h-9 cursor-pointer px-1 text-[#8fa3c7] transition-colors hover:text-[#f5efe0] focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
            >
              已有账号
            </button>
          )}
          <button
            type="button"
            data-testid="story-skip-btn"
            onClick={onSkip}
            className="min-h-9 cursor-pointer px-1 text-[#8fa3c7] transition-colors hover:text-[#f5efe0] focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
          >
            跳过
          </button>
        </div>
      </header>

      {/* 正中放大纯透明底像素舞台（2×2 四大奇观拼盘 ↔ 3D 星球，同坐标零跳变） */}
      <div className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-2 sm:py-4">
        <button
          type="button"
          data-story-stage="true"
          data-testid="story-stage-trigger"
          onClick={handleStageClick}
          disabled={isPlaying || welcomeOpen}
          aria-label={`${meta.hotspotLabel}：${meta.headline}`}
          className="group relative aspect-[4/3] w-[min(740px,92vw)] max-h-[64dvh] cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffdb92] disabled:cursor-default"
        >
          {/* 2×2 等距菱形四大奇观拼盘层 */}
          <canvas
            ref={clusterCanvasRef}
            width={CLUSTER_W}
            height={CLUSTER_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto h-full w-full object-contain [image-rendering:pixelated]"
            style={{ opacity: 1, transform: 'scale(1)' }}
          />

          {/* 3D 星球层：第 2 幕后半段原心显影，第 3 幕 100% 连续衔接 */}
          <canvas
            ref={planetCanvasRef}
            width={PLANET_W}
            height={PLANET_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto h-[96%] w-auto object-contain [image-rendering:pixelated]"
            style={{ opacity: 0, transform: 'scale(1.08)' }}
          />

          {/* 纯透明像素特效层（星光水滴 / 4 股水流 / 星辉涟漪 / 26 块菱形汇拢 / 俯冲星轨） */}
          <canvas
            ref={fxCanvasRef}
            width={CLUSTER_W}
            height={CLUSTER_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]"
          />

          {/* 物件像素微光热点与克制提示标签（仅 ready 待机态出现） */}
          {!isPlaying && (
            <span
              data-testid="story-hotspot"
              className="ly-story-hotspot pointer-events-none absolute flex flex-col items-center gap-2"
              style={{
                left: `${meta.hotspotX}%`,
                top: `${meta.hotspotY}%`,
                transform: 'translate(-50%, -50%)',
                animation: 'lyHotspotPulse 1.8s steps(3) infinite',
              }}
            >
              <span className="relative block h-14 w-14 sm:h-16 sm:w-16" aria-hidden="true">
                <span className="absolute left-0 top-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute left-0 top-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute right-0 top-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute right-0 top-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 left-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 left-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 right-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 right-0 h-0.5 w-2.5 bg-[#ffdb92]" />
              </span>
              <span className="whitespace-nowrap border border-[#ffdb92] bg-[#13192b]/90 px-2.5 py-0.5 text-xs font-medium tracking-wide text-[#ffdb92] shadow-[2px_2px_0_#090d16] transition-colors group-hover:bg-[#1e2947]">
                {meta.hotspotLabel}
              </span>
            </span>
          )}
        </button>
      </div>

      {welcomeOpen && (
        <div
          role="status"
          data-testid="story-welcome"
          className="pointer-events-none absolute inset-0 z-[15] grid place-items-center bg-[#13192b] px-6 text-center motion-safe:animate-[lyGrowthWelcome_var(--welcome-duration)_ease-in-out_both]"
          style={{ '--welcome-duration': `${WELCOME_DURATION_MS}ms` } as React.CSSProperties}
        >
          <div className="motion-safe:animate-[lyAdoptionIntro_var(--welcome-duration)_ease-in-out_both]">
            <p className="font-pixel text-xl tracking-wide text-[#ffdb92] sm:text-2xl">欢迎来到灵屿</p>
            <p className="mt-3 text-sm leading-relaxed text-[#b4c4e0] sm:text-base">
              记录每一次 Token 用量，看见你的星球一点点长大。
            </p>
          </div>
        </div>
      )}

      {/* 底部极简大白话主文案（无任何「下一步」按钮） */}
      <footer className="relative z-10 flex min-h-[64px] w-full max-w-[600px] shrink-0 flex-col items-center justify-start gap-2 pb-[clamp(26px,8dvh,84px)] text-center">
        <h2
          data-testid="story-headline"
          className="text-xl font-semibold tracking-wide text-[#f5efe0] sm:text-2xl"
        >
          {meta.headline}
        </h2>
        {meta.subtext && (
          <p
            data-testid="story-subtext"
            className="text-sm leading-relaxed text-[#c1d0ec] sm:text-base"
          >
            {meta.subtext}
          </p>
        )}
      </footer>
    </div>
  );
}
