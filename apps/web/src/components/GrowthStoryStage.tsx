'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  MAX_CAP_TOKENS,
  MIN_ACTIVE_TOKENS,
  resolveTileState,
} from '@lingyu/engine';
import {
  DIORAMA_H,
  DIORAMA_W,
  DioramaRenderer,
  resolvePlanetTileVisual,
} from '@/renderer/dioramaRenderer';
import { findLandmarkByIdOrAlias, landmarkStore } from '@/renderer/landmarkLibrary';
import { computeAlignAngles, PLANET_H, PLANET_W, PlanetRenderer } from '@/renderer/planetRenderer';
import {
  ACT1_DROP_DURATION_MS,
  ACT2_GROW_DURATION_MS,
  ACT3_PLANET_DURATION_MS,
  ACT4_DIVE_DURATION_MS,
  INITIAL_STORY_STATE,
  reduceStoryState,
  STORY_ACTS,
  type StoryAct,
  type StoryState,
} from '@/lib/growthStory';

export type { StoryAct };

const STORY_PLANET = generatePlanet('LINGYU-HERO-006');
const FIRST_TILE =
  STORY_PLANET.tiles.find((tile) => tile.medium === 'land') ??
  STORY_PLANET.tiles.find((tile) => tile.revealOrder === 0)!;
const FIRST_BLUEPRINT = buildTileBlueprint('LINGYU-STORY-LAND-BANYAN', 'land');
const HERO_LANDMARK = 'giant-banyan-treehouse';

const FX_W = 400;
const FX_H = 300;

// 预计算 5 个地皮真实状态（S0 暗态未破土 + S1~S4 珊瑚白崖灯塔成长阶段）
const TILE_STATE_S0 = resolveTileState(FIRST_BLUEPRINT, 0, 1, 'noon');
const TILE_STATE_S1 = resolveTileState(FIRST_BLUEPRINT, MIN_ACTIVE_TOKENS, 1, 'noon');
const TILE_STATE_S2 = resolveTileState(FIRST_BLUEPRINT, 60_000, 1, 'noon');
const TILE_STATE_S3 = resolveTileState(FIRST_BLUEPRINT, 800_000, 1, 'noon');
const TILE_STATE_S4 = resolveTileState(FIRST_BLUEPRINT, MAX_CAP_TOKENS, 1, 'noon');

// 8 大地貌代表色（用于第 3 幕 29 块微缩像素菱形块螺旋汇拢）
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

// 29 块外围微缩地皮的确定性起始极坐标（螺旋飞入正中心）
const ORBIT_TILES = Array.from({ length: 29 }, (_, idx) => {
  const golden = idx * 2.399963;
  const dist = 115 + (idx % 5) * 24;
  const [top, side] = BIOME_DIAMOND_COLORS[idx % BIOME_DIAMOND_COLORS.length]!;
  return {
    angle: golden,
    dist,
    spin: (idx % 2 === 0 ? 1 : -1) * (1.2 + (idx % 3) * 0.45),
    top,
    side,
    delay: (idx % 7) * 0.03,
  };
});

// 全屏极稀疏柔和像素背景星点（纯静态坐标 + 轻柔亮度呼吸）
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

/** 绘制一颗 2:1 等距像素微缩菱形块（第 3 幕 29 块地形汇拢成星） */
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
  const r = Math.max(2, Math.round(rx));
  const ry = Math.max(1, Math.round(r * 0.5));
  ctx.fillStyle = sideColor;
  ctx.fillRect(ix - r + 1, iy + 1, (r - 1) * 2, Math.max(2, ry));
  ctx.fillStyle = topColor;
  for (let dy = -ry; dy <= ry; dy++) {
    const halfW = Math.max(1, Math.round(r * (1 - Math.abs(dy) / (ry + 0.5))));
    ctx.fillRect(ix - halfW, iy + dy, halfW * 2, 1);
  }
}

/** 绘制 2:1 等距像素光环涟漪 */
function drawPixelIsoRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.02 || rx <= 2) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = color;
  const steps = Math.max(24, Math.round(rx * 1.6));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

/** 绘制一颗精致的手绘像素星光水滴（第 1 幕待机呼吸 & 坠落拖尾） */
function drawPixelDroplet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pixelSize = 2,
): void {
  // 11×14 逻辑像素水滴点阵：O=暗轮廓, B=深海蓝, C=青蓝主体, L=冰白高光, G=暖金星芯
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
      const ch = line[c]!;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + c * pixelSize, oy + r * pixelSize, pixelSize, pixelSize);
    }
  }
}

export interface GrowthStoryStageProps {
  /** 'pre-auth' 用于注册前首屏，'modal' 用于工作台内引导 */
  variant: 'pre-auth' | 'modal';
  /** 完成全部四幕（第 4 幕点击星球俯冲结束）后进入下一步 */
  onFinish: () => void;
  /** 点击右上角「跳过」或按 Escape */
  onSkip: () => void;
  /** 可选：pre-auth 模式下右上角并列极低调「已有账号」入口 */
  onLogin?: () => void;
  /** 可选：每次重新打开时重置到第一幕 */
  resetKey?: number;
  /** 兼容旧调用方保留 */
  finishLabel?: string;
  dailyModeNote?: string;
}

export function GrowthStoryStage({
  variant,
  onFinish,
  onSkip,
  onLogin,
  resetKey = 0,
}: GrowthStoryStageProps) {
  const [story, setStory] = useState<StoryState>(INITIAL_STORY_STATE);
  const [reducedMotion, setReducedMotion] = useState(false);

  const dioramaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const storyRef = useRef<StoryState>(story);
  const animStartRef = useRef<number>(0);
  const diveStartRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotXRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetX);
  const finishTriggeredRef = useRef<boolean>(false);
  const appliedDioramaStageRef = useRef<number>(-1);

  storyRef.current = story;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // resetKey 变化时回到第 1 幕待机态
  useEffect(() => {
    finishTriggeredRef.current = false;
    appliedDioramaStageRef.current = -1;
    setStory(INITIAL_STORY_STATE);
  }, [resetKey]);

  // 第 4 幕俯冲完成（或 reducedMotion 下点击第 4 幕）瞬间直接调用 onFinish
  useEffect(() => {
    if (story.finished && !finishTriggeredRef.current) {
      finishTriggeredRef.current = true;
      onFinish();
    }
  }, [story.finished, onFinish]);

  const jumpToAct = useCallback((targetAct: StoryAct) => {
    finishTriggeredRef.current = false;
    appliedDioramaStageRef.current = -1;
    setStory((prev) => reduceStoryState(prev, { type: 'jump', act: targetAct }));
  }, []);

  const handleStageClick = useCallback(() => {
    const cur = storyRef.current;
    if (cur.phase === 'playing' || cur.finished) return;

    const next = reduceStoryState(cur, { type: 'click', reducedMotion });
    if (reducedMotion) {
      setStory(next);
      return;
    }

    animStartRef.current = performance.now();
    if (cur.act === 3) {
      diveStartRotYRef.current = planetRotYRef.current;
    }
    setStory(next);
  }, [reducedMotion]);

  // 键盘无障碍：Enter / Space 触发当前幕点击，Escape 跳过
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const activeTag = document.activeElement?.tagName;
        const isTopControl =
          activeTag === 'BUTTON' &&
          document.activeElement?.getAttribute('data-story-stage') !== 'true';
        if (isTopControl) return;
        event.preventDefault();
        handleStageClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStageClick, onSkip]);

  // 统一全四幕纯像素渲染主循环（DioramaRenderer + PlanetRenderer + 程序化像素粒子/水滴/星轨）
  // 全程透明底，第 1→2→3 幕地皮坐标与尺寸 100% 锁定，第 3→4 幕星球坐标与角度 100% 连续
  useEffect(() => {
    const dioramaCanvas = dioramaCanvasRef.current;
    const planetCanvas = planetCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    const dioramaCtx = dioramaCanvas?.getContext('2d');
    const planetCtx = planetCanvas?.getContext('2d');
    const fxCtx = fxCanvas?.getContext('2d');
    if (!dioramaCanvas || !planetCanvas || !fxCanvas || !dioramaCtx || !planetCtx || !fxCtx) return;

    const dioramaImage = dioramaCtx.createImageData(DIORAMA_W, DIORAMA_H);
    const dioramaRenderer = new DioramaRenderer();
    dioramaRenderer.setShowGrid(false);
    dioramaRenderer.setHideRobot(true);

    const planetImage = planetCtx.createImageData(PLANET_W, PLANET_H);
    const planetRenderer = new PlanetRenderer();

    // 后台立即预解码 coral-lighthouse S1~S4 全阶段 PNG，确保升级零闪烁
    const preloadHeroStages = () => {
      const reg = landmarkStore.getRegistry();
      const lm = findLandmarkByIdOrAlias(reg, HERO_LANDMARK);
      if (!lm) return;
      for (const stg of lm.stages) {
        landmarkStore.getBitmap(stg.src, lm.anchorX, lm.anchorY);
        if (stg.frames) {
          for (const frameSrc of stg.frames) {
            landmarkStore.getBitmap(frameSrc, lm.anchorX, lm.anchorY);
          }
        }
      }
    };

    const precomputedPlanetTiles = STORY_PLANET.tiles.map((tile) => {
      const blueprint =
        tile.index === FIRST_TILE.index
          ? FIRST_BLUEPRINT
          : buildTileBlueprint(tile.seed, tile.medium);
      // 30/30 全亮满阶微缩奇观，色彩饱满华丽
      const state = resolveTileState(blueprint, MAX_CAP_TOKENS, tile.revealOrder + 1, 'noon');
      return { tile, state };
    });

    let cachedPlanetVisuals = precomputedPlanetTiles.map(({ tile, state }) => ({
      tile,
      state,
      visual: resolvePlanetTileVisual(state, {
        persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
      }),
    }));

    const unsub = landmarkStore.subscribe(() => {
      preloadHeroStages();
      // PNG 奇观解码完毕后强制触发一次 DioramaRenderer 重绘，确保 S1~S4 奇观本体 100% 渲染
      appliedDioramaStageRef.current = -1;
      cachedPlanetVisuals = precomputedPlanetTiles.map(({ tile, state }) => ({
        tile,
        state,
        visual: resolvePlanetTileVisual(state, {
          persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
        }),
      }));
    });
    void landmarkStore.load().then(() => {
      preloadHeroStages();
      appliedDioramaStageRef.current = -1;
    });

    const applyDioramaStage = (targetStage: 0 | 1 | 2 | 3 | 4) => {
      if (appliedDioramaStageRef.current === targetStage) return;
      appliedDioramaStageRef.current = targetStage;
      if (targetStage === 0) {
        dioramaRenderer.setLandmarkConfig('none', null, null);
        dioramaRenderer.loadState(TILE_STATE_S0);
      } else {
        const stateByStage = [
          TILE_STATE_S0,
          TILE_STATE_S1,
          TILE_STATE_S2,
          TILE_STATE_S3,
          TILE_STATE_S4,
        ] as const;
        dioramaRenderer.setLandmarkConfig(HERO_LANDMARK, targetStage, HERO_LANDMARK);
        dioramaRenderer.loadState(stateByStage[targetStage]!);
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

      // 1. 计算当前幕的地皮/星球可见性、缩放、旋转与滤镜
      let dioramaStage: 0 | 1 | 2 | 3 | 4 | null = null;
      let dioramaOpacity = 0;
      let dioramaScale = 1;
      let dioramaDim = false;

      let planetOpacity = 0;
      let planetScale = 1;

      if (cur.act === 0) {
        dioramaOpacity = 1;
        dioramaScale = 1;
        if (cur.phase === 'ready') {
          dioramaStage = 0;
          dioramaDim = true;
        } else {
          const p = clamp01(elapsedMs / ACT1_DROP_DURATION_MS);
          const hit = p >= 0.4;
          dioramaStage = hit ? 1 : 0;
          dioramaDim = !hit;
          if (elapsedMs >= ACT1_DROP_DURATION_MS) {
            setStory((prev) =>
              prev.act === 0 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      } else if (cur.act === 1) {
        dioramaOpacity = 1;
        dioramaScale = 1;
        if (cur.phase === 'ready') {
          dioramaStage = 1;
        } else {
          const p = clamp01(elapsedMs / ACT2_GROW_DURATION_MS);
          dioramaStage = p < 0.2 ? 1 : p < 0.48 ? 2 : p < 0.74 ? 3 : 4;
          if (elapsedMs >= ACT2_GROW_DURATION_MS) {
            setStory((prev) =>
              prev.act === 1 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      } else if (cur.act === 2) {
        if (cur.phase === 'ready') {
          dioramaStage = 4;
          dioramaOpacity = 1;
          dioramaScale = 1;
        } else {
          const p = clamp01(elapsedMs / ACT3_PLANET_DURATION_MS);
          // 前 0.65s (p <= 0.44)：满阶小岛向正中心平滑微缩并淡出
          if (p <= 0.48) {
            const shrinkT = easeInOutCubic(p / 0.48);
            dioramaStage = 4;
            dioramaScale = lerp(1, 0.18, shrinkT);
            dioramaOpacity = lerp(1, 0, clamp01((p - 0.14) / 0.34));
          }
          // 后 0.85s (p >= 0.42)：3D 星球在完全相同的正中心圆心与最终半径显影并开始自转
          if (p >= 0.42) {
            const revealT = easeOutCubic((p - 0.42) / 0.58);
            planetOpacity = revealT;
            planetScale = lerp(0.32, 1.08, revealT);
            if (!reducedMotion) {
              planetRotYRef.current += dt * 0.34;
            }
          }
          if (elapsedMs >= ACT3_PLANET_DURATION_MS) {
            setStory((prev) =>
              prev.act === 2 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      } else {
        // 第 4 幕：无缝延续同一颗自转 3D 星球，点击后 0.75s 俯冲放大并直接触发 onFinish
        if (cur.phase === 'ready') {
          planetOpacity = 1;
          planetScale = 1.08;
          if (!reducedMotion) {
            planetRotYRef.current += dt * 0.34;
          }
        } else {
          const p = clamp01(elapsedMs / ACT4_DIVE_DURATION_MS);
          const easeIn = p * p * p;
          const align = computeAlignAngles(FIRST_TILE.center, diveStartRotYRef.current);
          planetRotYRef.current =
            lerp(diveStartRotYRef.current, align.targetY, Math.min(1, p * 1.4)) + easeIn * 1.4;
          planetRotXRef.current = lerp(planetRotXRef.current, align.targetX, Math.min(1, dt * 8));
          planetScale = 1.08 + easeIn * 2.5;
          planetOpacity = Math.max(0, 1 - Math.max(0, (p - 0.45) / 0.55));

          if (elapsedMs >= ACT4_DIVE_DURATION_MS) {
            setStory((prev) =>
              prev.act === 3 && prev.phase === 'playing'
                ? reduceStoryState(prev, { type: 'media-ended' })
                : prev,
            );
          }
        }
      }

      // 2. 应用地皮层样式与透明底渲染
      dioramaCanvas.style.opacity = dioramaOpacity.toFixed(3);
      dioramaCanvas.style.transform = `scale(${dioramaScale.toFixed(3)})`;
      dioramaCanvas.style.filter = dioramaDim ? 'brightness(0.76) saturate(0.78)' : 'none';
      if (dioramaOpacity > 0.01 && dioramaStage !== null) {
        applyDioramaStage(dioramaStage);
        dioramaRenderer.renderFrame(dioramaCtx, dioramaImage, tSec, dt, 'breezy', 1);
      }

      // 3. 应用 3D 星球层样式与透明底渲染（transparentBg = true）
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

      // 4. 顶层纯透明像素特效层（水滴/星尘/升华光环/29 块微缩地皮汇拢/星轨拉丝）
      fxCtx.clearRect(0, 0, FX_W, FX_H);
      fxCtx.imageSmoothingEnabled = false;
      const cx = FX_W / 2;
      const cy = FX_H / 2;

      if (cur.act === 0) {
        const dropStartY = 76;
        const hitY = 172;
        if (cur.phase === 'ready') {
          const bob = reducedMotion ? 0 : Math.round(Math.sin(tSec * 2.8) * 3);
          const dropY = dropStartY + bob;
          // 细碎青金色星尘与微粒从上方缓缓聚入水滴
          for (let i = 0; i < 10; i++) {
            const cycle = (tSec * 0.7 + i * 0.17) % 1;
            const spread = (1 - cycle) * 34;
            const px = cx + Math.sin(i * 2.3 + tSec) * spread;
            const py = dropY - 46 + cycle * 42;
            fxCtx.fillStyle = i % 2 === 0 ? '#7ef3ff' : '#ffe48a';
            fxCtx.globalAlpha = Math.sin(cycle * Math.PI) * 0.85;
            fxCtx.fillRect(Math.round(px), Math.round(py), 2, 2);
          }
          fxCtx.globalAlpha = 1;
          drawPixelDroplet(fxCtx, cx, dropY, 2);
        } else {
          const p = clamp01(elapsedMs / ACT1_DROP_DURATION_MS);
          if (p < 0.4) {
            const fallT = p / 0.4;
            const dropY = lerp(dropStartY, hitY, fallT * fallT);
            // 像素坠落拖尾
            for (let k = 1; k <= 4; k++) {
              fxCtx.fillStyle = k <= 2 ? '#8cf4ff' : '#ffe88c';
              fxCtx.globalAlpha = (5 - k) * 0.16;
              fxCtx.fillRect(cx - 2, Math.round(dropY - k * 8), 4, 4);
            }
            fxCtx.globalAlpha = 1;
            drawPixelDroplet(fxCtx, cx, dropY, 2);
          } else {
            // 击中地皮中心：青金色 2:1 像素星辉涟漪 + 向上飘散光粒
            const burstT = (p - 0.4) / 0.6;
            const r1 = 10 + easeOutCubic(burstT) * 76;
            drawPixelIsoRing(fxCtx, cx, hitY, r1, r1 * 0.5, '#7ef3ff', (1 - burstT) * 0.9);
            if (burstT > 0.14) {
              const b2 = (burstT - 0.14) / 0.86;
              const r2 = 8 + easeOutCubic(b2) * 58;
              drawPixelIsoRing(fxCtx, cx, hitY, r2, r2 * 0.5, '#ffdb92', (1 - b2) * 0.78);
            }
            for (let i = 0; i < 16; i++) {
              const ang = (i / 16) * Math.PI * 2;
              const dist = 12 + easeOutCubic(burstT) * (34 + (i % 3) * 16);
              const px = cx + Math.cos(ang) * dist;
              const py = hitY + Math.sin(ang) * dist * 0.48 - burstT * (28 + (i % 4) * 10);
              fxCtx.fillStyle = i % 2 === 0 ? '#ffeb99' : '#7ef3ff';
              fxCtx.globalAlpha = Math.max(0, 1 - burstT);
              fxCtx.fillRect(Math.round(px), Math.round(py), 2, 2);
            }
            fxCtx.globalAlpha = 1;
          }
        }
      } else if (cur.act === 1 && cur.phase === 'playing') {
        const p = clamp01(elapsedMs / ACT2_GROW_DURATION_MS);
        const islandY = 170;
        // 青金/暖金像素星尘从四周涌向岛心
        for (let i = 0; i < 20; i++) {
          const cycle = (p * 2.2 + i * 0.13) % 1;
          const ang = i * 1.9 + cycle * 2.4;
          const rad = lerp(96, 8, cycle);
          const px = cx + Math.cos(ang) * rad;
          const py = islandY + Math.sin(ang) * rad * 0.5 - cycle * 32;
          fxCtx.fillStyle = i % 2 === 0 ? '#ffdb92' : '#7ef3ff';
          fxCtx.globalAlpha = Math.sin(cycle * Math.PI) * 0.85;
          fxCtx.fillRect(Math.round(px), Math.round(py), 2, 2);
        }
        fxCtx.globalAlpha = 1;
        // S2 / S3 / S4 三次进阶像素升华光环
        for (const trig of [0.2, 0.48, 0.74]) {
          if (p >= trig && p < trig + 0.28) {
            const localT = (p - trig) / 0.28;
            const ringR = 14 + easeOutCubic(localT) * 68;
            drawPixelIsoRing(
              fxCtx,
              cx,
              islandY - localT * 18,
              ringR,
              ringR * 0.5,
              trig === 0.74 ? '#ffe48a' : '#8ef4ff',
              (1 - localT) * 0.88,
            );
          }
        }
      } else if (cur.act === 2 && cur.phase === 'playing') {
        const p = clamp01(elapsedMs / ACT3_PLANET_DURATION_MS);
        // 前 0.65s：29 块 8 大地貌微缩像素菱形块螺旋飞向正中心汇拢
        if (p < 0.62) {
          for (const tile of ORBIT_TILES) {
            const localT = clamp01((p - tile.delay) / 0.46);
            if (localT <= 0 || localT >= 1) continue;
            const eased = easeInOutCubic(localT);
            const curDist = lerp(tile.dist, 4, eased);
            const curAng = tile.angle + eased * tile.spin;
            const tx = cx + Math.cos(curAng) * curDist;
            const ty = cy + Math.sin(curAng) * curDist * 0.72;
            const size = lerp(7, 3, eased);
            fxCtx.globalAlpha = Math.sin(localT * Math.PI) * 0.95;
            drawMiniIsoTile(fxCtx, tx, ty, size, tile.top, tile.side);
          }
          fxCtx.globalAlpha = 1;
        }
        // 汇拢瞬间（0.42 ~ 0.92）：绽放一圈柔和像素星环光波
        if (p >= 0.4 && p <= 0.92) {
          const waveT = (p - 0.4) / 0.52;
          const r = 16 + easeOutCubic(waveT) * 112;
          drawPixelIsoRing(fxCtx, cx, cy, r, r * 0.85, '#ffdb92', (1 - waveT) * 0.75);
          drawPixelIsoRing(fxCtx, cx, cy, r * 0.82, r * 0.7, '#8cecff', (1 - waveT) * 0.65);
        }
      } else if (cur.act === 3 && cur.phase === 'playing') {
        const p = clamp01(elapsedMs / ACT4_DIVE_DURATION_MS);
        const alpha = Math.sin(p * Math.PI) * 0.92;
        fxCtx.save();
        fxCtx.globalAlpha = alpha;
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2 + p * 0.35;
          const r1 = 36 + p * 110;
          const r2 = r1 + 12 + p * 26;
          fxCtx.fillStyle = i % 2 === 0 ? '#ffdb92' : '#8cecff';
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r1), Math.round(cy + Math.sin(ang) * r1), 3, 3);
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r2), Math.round(cy + Math.sin(ang) * r2), 2, 2);
        }
        fxCtx.restore();
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      unsub();
      window.cancelAnimationFrame(raf);
      dioramaRenderer.dispose();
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

      {/* 顶部极简导航：居中 4 颗像素步骤点 + 右上角安静跳过 / 已有账号 */}
      <header className="relative z-10 grid w-full max-w-[960px] shrink-0 grid-cols-[1fr_auto_1fr] items-center">
        <div aria-hidden="true" />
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

      {/* 正中放大纯透明底像素舞台（1~4 幕同源、同坐标、零缩放跳变、零矩形色差） */}
      <div className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-2 sm:py-4">
        <button
          type="button"
          data-story-stage="true"
          data-testid="story-stage-trigger"
          onClick={handleStageClick}
          disabled={isPlaying}
          aria-label={`${meta.hotspotLabel}：${meta.headline}`}
          className="group relative aspect-[4/3] w-[min(680px,86vw)] max-h-[60dvh] cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffdb92] disabled:cursor-default"
        >
          {/* 地皮层：第 1~3 幕严格锁定同位置同尺寸 */}
          <canvas
            ref={dioramaCanvasRef}
            width={DIORAMA_W}
            height={DIORAMA_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto h-full w-full object-contain [image-rendering:pixelated]"
            style={{ opacity: 1, transform: 'scale(1)' }}
          />

          {/* 3D 星球层：第 3 幕后半段原心显影，第 4 幕 100% 连续衔接 */}
          <canvas
            ref={planetCanvasRef}
            width={PLANET_W}
            height={PLANET_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto h-full w-auto object-contain [image-rendering:pixelated]"
            style={{ opacity: 0, transform: 'scale(1.08)' }}
          />

          {/* 纯透明像素特效层（星光水滴 / 星辉涟漪 / 29 块微缩地皮汇拢 / 俯冲星轨） */}
          <canvas
            ref={fxCanvasRef}
            width={FX_W}
            height={FX_H}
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

      {/* 底部极简大白话主文案（无任何「下一步」按钮） */}
      <footer className="relative z-10 flex min-h-[64px] w-full max-w-[600px] shrink-0 flex-col items-center justify-start gap-2 pb-2 text-center">
        <h2
          data-testid="story-headline"
          className="text-lg font-semibold tracking-wide text-[#f5efe0] sm:text-[22px]"
        >
          {meta.headline}
        </h2>
        {meta.subtext && (
          <p
            data-testid="story-subtext"
            className="text-xs leading-relaxed text-[#93a4c7] sm:text-sm"
          >
            {meta.subtext}
          </p>
        )}
      </footer>
    </div>
  );
}
