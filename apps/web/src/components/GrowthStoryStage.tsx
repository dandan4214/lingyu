'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  MAX_CAP_TOKENS,
  MIN_ACTIVE_TOKENS,
  resolveTileState,
  TILES_PER_PLANET,
} from '@lingyu/engine';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { computeAlignAngles, PLANET_H, PLANET_W, PlanetRenderer } from '@/renderer/planetRenderer';
import { PixelIcon } from './PixelIcons';

export type StoryAct = 0 | 1 | 2 | 3;
type ActPhase = 'ready' | 'playing' | 'done';

const STORY_PLANET = generatePlanet('LINGYU-FIRST-LIGHT', { themeOverride: 'archipelago' });
const FIRST_TILE = STORY_PLANET.tiles.find((tile) => tile.revealOrder === 0)!;
const FIRST_BLUEPRINT = buildTileBlueprint('AUDIT-COAST-coral-lighthouse-S4', FIRST_TILE.medium);
const HERO_LANDMARK = 'coral-lighthouse';

// 8 地貌代表色，用于中景汇流飞向球面的像素微缩地皮块
const BIOME_SHARD_COLORS: Record<string, [string, string]> = {
  coast: ['#42a8c2', '#f0d89d'],
  water: ['#2b78a3', '#8be0ff'],
  land: ['#5da149', '#b8e878'],
  sand: ['#d4a45a', '#fae0a2'],
  ice: ['#79bedb', '#dff7ff'],
  lava: ['#d95221', '#ffb84d'],
  swamp: ['#6c4594', '#9bf263'],
  starlight: ['#4a63c4', '#b8d0ff'],
};

const GROWTH_TOKENS = [MIN_ACTIVE_TOKENS, 60_000, 800_000, MAX_CAP_TOKENS] as const;
const GROWTH_LABELS = ['S1 · 1k 破土', 'S2 · 60k 生长', 'S3 · 800k 成形', 'S4 · 6M 满阶'] as const;

interface ActMeta {
  short: string;
  shot: string;
  title: string;
  readyDetail: string;
  doneDetail: string;
  triggerLabel: string;
  nextLabel: string;
  canvasHint: string;
}

const ACTS: readonly ActMeta[] = [
  {
    short: '凝滴',
    shot: '极近景 · Token 凝滴',
    title: '写代码消耗的 Token，会凝成水滴',
    readyDetail: '点击画面中的像素水滴，让第一滴有效 Token 落入地皮。只计有效用量，绝不上传代码原文。',
    doneDetail: '第一滴落定，滨海地皮在 1,000 Token 破土点亮，珊瑚白崖灯塔开始打下地基。',
    triggerLabel: '滴入第一滴 Token',
    nextLabel: '下一步：看地皮长大',
    canvasHint: '点击水滴落入地皮',
  },
  {
    short: '生长',
    shot: '近景 · 原位生长',
    title: '同一天持续滴灌，奇观在原位长大',
    readyDetail: '点击继续滴灌 Token。当天的用量会不断浇灌同一块地皮，从 S1 一路长到 S4 满阶。',
    doneDetail: '奇观已在原位长至满阶（S4）。不管今天写多少代码，长大的始终是今天的这一块地皮。',
    triggerLabel: '继续滴灌 Token',
    nextLabel: '下一步：拉远汇成星球',
    canvasHint: '点击滴灌，看地皮生长',
  },
  {
    short: '成星',
    shot: '中景汇流 → 远景成星',
    title: '每天 1 块，30 块汇成你的专属星球',
    readyDetail: '点击拉远镜头，看不同日子、不同地貌的 30 块地皮向中心聚拢，拼成你这个月的星球。',
    doneDetail: '30 块地皮全部合拢，这颗专属像素星球已可封存进个人星系，接着自动开启下一颗新星。',
    triggerLabel: '汇拢 30 块地皮成星',
    nextLabel: '下一步：每天怎么接收',
    canvasHint: '点击拉远，汇成星球',
  },
  {
    short: '日常',
    shot: '远景 · 自动接收循环',
    title: '无需手动打卡，本机会静默接收',
    readyDetail: '灵屿自动读取本机 Claude Code / Codex 的有效用量并滴入今日地皮，凌晨 04:00 定格切换下一块。',
    doneDetail: '灵屿自动读取本机 Claude Code / Codex 的有效用量并滴入今日地皮，凌晨 04:00 定格切换下一块。',
    triggerLabel: '滴入一滴体验水珠',
    nextLabel: '开始养成',
    canvasHint: '点击可再滴入一滴水珠',
  },
];

interface ShardFlight {
  index: number;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  launchAt: number;
  duration: number;
  primary: string;
  accent: string;
}

function buildShardFlights(): ShardFlight[] {
  const cx = DIORAMA_W / 2;
  const cy = DIORAMA_H / 2 + 4;
  return STORY_PLANET.tiles
    .filter((t) => t.revealOrder > 0)
    .sort((a, b) => a.revealOrder - b.revealOrder)
    .map((tile, idx) => {
      const angle = (idx / 29) * Math.PI * 2 + (idx % 3) * 0.27;
      const dist = 165 + (idx % 4) * 24;
      const startX = cx + Math.cos(angle) * dist;
      const startY = cy + Math.sin(angle) * (dist * 0.72);
      const swirlAngle = angle + 0.65;
      const ctrlX = cx + Math.cos(swirlAngle) * (dist * 0.56);
      const ctrlY = cy + Math.sin(swirlAngle) * (dist * 0.44);
      const endAngle = angle * 1.3;
      const endR = 14 + (idx % 5) * 9;
      const [primary, accent] = BIOME_SHARD_COLORS[tile.medium] ?? BIOME_SHARD_COLORS.coast!;
      return {
        index: tile.revealOrder,
        startX,
        startY,
        ctrlX,
        ctrlY,
        endX: cx + Math.cos(endAngle) * endR,
        endY: cy + Math.sin(endAngle) * (endR * 0.85),
        launchAt: 0.58 + (idx / 29) * 1.55,
        duration: 0.46,
        primary,
        accent,
      };
    });
}

const SHARD_FLIGHTS = buildShardFlights();

function drawPixelDroplet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 2,
  glow = false,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = scale;
  if (glow) {
    ctx.fillStyle = 'rgba(130, 224, 255, 0.28)';
    ctx.fillRect(x - 4 * s, y - 4 * s, 8 * s, 9 * s);
  }
  // 深色描边轮廓
  ctx.fillStyle = '#142742';
  ctx.fillRect(x - s, y - 5 * s, 2 * s, s);
  ctx.fillRect(x - 2 * s, y - 4 * s, 4 * s, 2 * s);
  ctx.fillRect(x - 3 * s, y - 2 * s, 6 * s, 4 * s);
  ctx.fillRect(x - 2 * s, y + 2 * s, 4 * s, 2 * s);
  ctx.fillRect(x - s, y + 4 * s, 2 * s, s);

  // 水滴主体渐变（像素分色）
  ctx.fillStyle = '#38a7e0';
  ctx.fillRect(x - s, y - 4 * s, 2 * s, 2 * s);
  ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
  ctx.fillRect(x - s, y + 2 * s, 2 * s, 2 * s);

  // 高光与暖星辉折射
  ctx.fillStyle = '#a8f0ff';
  ctx.fillRect(x - s, y - 2 * s, s, 2 * s);
  ctx.fillRect(x, y - 3 * s, s, s);
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(x - s, y - s, s, s);
}

function drawPixelRipple(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
  color = '#9beaff',
) {
  if (progress <= 0 || progress >= 1) return;
  const rx = Math.round(10 + progress * 54);
  const ry = Math.round(rx * 0.48);
  const alpha = Math.max(0, 1 - progress);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(px, py, 3, 2);
  }
  ctx.restore();
}

function drawPixelDiamondTile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  primary: string,
  accent: string,
  size = 5,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = '#121829';
  ctx.fillRect(x - size - 1, y - 1, (size + 1) * 2, 3);
  ctx.fillRect(x - size + 1, y - 3, (size - 1) * 2, 7);
  ctx.fillStyle = primary;
  ctx.fillRect(x - size, y - 1, size * 2, 2);
  ctx.fillRect(x - size + 2, y - 2, (size - 2) * 2, 4);
  ctx.fillStyle = accent;
  ctx.fillRect(x - 2, y - 2, 4, 2);
}

function drawTerminalBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, pulse: number) {
  const x = Math.round(cx - 24);
  const y = Math.round(cy - 10);
  ctx.fillStyle = '#0e1424';
  ctx.fillRect(x, y, 48, 18);
  ctx.strokeStyle = '#6f82b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, 46, 16);
  // 像素终端提示符 >_
  ctx.fillStyle = '#8ef0c5';
  ctx.fillRect(x + 8, y + 6, 2, 2);
  ctx.fillRect(x + 10, y + 8, 2, 2);
  ctx.fillRect(x + 8, y + 10, 2, 2);
  if (Math.floor(pulse * 3) % 2 === 0) {
    ctx.fillStyle = '#ffdb92';
    ctx.fillRect(x + 14, y + 10, 5, 2);
  }
  // 模拟短代码条
  ctx.fillStyle = '#7ea4e8';
  ctx.fillRect(x + 23, y + 6, 16, 2);
  ctx.fillStyle = '#a8d8ff';
  ctx.fillRect(x + 23, y + 10, 11, 2);
}

export interface GrowthStoryStageProps {
  /** 'pre-auth' 用于注册前首屏（暖米白+深靛蓝），'modal' 用于进入后/工作台弹窗（深靛蓝观星机） */
  variant: 'pre-auth' | 'modal';
  /** 完结时主按钮文案，如「开始养成 · 邮箱注册」或「进入今日地皮」 */
  finishLabel: string;
  /** 完成全部四幕后点击主按钮 */
  onFinish: () => void;
  /** 点击「跳过引导」 */
  onSkip: () => void;
  /** 可选：第四幕下方针对当前运行环境的补充说明 */
  dailyModeNote?: string;
  /** 可选：每次进入时重置到第一幕 */
  resetKey?: number;
}

export function GrowthStoryStage({
  variant,
  finishLabel,
  onFinish,
  onSkip,
  dailyModeNote,
  resetKey = 0,
}: GrowthStoryStageProps) {
  const [act, setAct] = useState<StoryAct>(0);
  const [phase, setPhase] = useState<ActPhase>('ready');
  const [growthStage, setGrowthStage] = useState<0 | 1 | 2 | 3>(0);
  const [litCount, setLitCount] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const dioramaCanvasRef = useRef<HTMLCanvasElement>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);

  const actRef = useRef<StoryAct>(act);
  const phaseRef = useRef<ActPhase>(phase);
  const animStartRef = useRef<number>(0);
  const dailyPulseRef = useRef<number>(0);
  const litCountRef = useRef<number>(litCount);
  const growthStageRef = useRef<0 | 1 | 2 | 3>(growthStage);
  const planetBlendRef = useRef<number>(0);
  const dioramaScaleRef = useRef<number>(1);
  const planetRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotXRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetX);

  actRef.current = act;
  phaseRef.current = phase;
  litCountRef.current = litCount;
  growthStageRef.current = growthStage;

  const syncLayerStyles = useCallback((blend: number, scale: number, bounce = false) => {
    planetBlendRef.current = blend;
    dioramaScaleRef.current = scale;
    if (dioramaCanvasRef.current) {
      dioramaCanvasRef.current.style.opacity = String(Math.max(0, 1 - blend));
      dioramaCanvasRef.current.style.transform = `scale(${scale}) translateY(${bounce ? '3px' : '0px'})`;
    }
    if (planetCanvasRef.current) {
      planetCanvasRef.current.style.opacity = String(blend);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const enterAct = useCallback((nextAct: StoryAct) => {
    setAct(nextAct);
    if (nextAct === 0) {
      setPhase('ready');
      setGrowthStage(0);
      setLitCount(0);
      syncLayerStyles(0, 1);
    } else if (nextAct === 1) {
      setPhase('ready');
      setGrowthStage(0);
      setLitCount(1);
      syncLayerStyles(0, 1);
    } else if (nextAct === 2) {
      setPhase('ready');
      setGrowthStage(3);
      setLitCount(1);
      syncLayerStyles(0, 1);
    } else {
      setPhase('done');
      setGrowthStage(3);
      setLitCount(TILES_PER_PLANET);
      syncLayerStyles(1, 0.24);
      dailyPulseRef.current = performance.now();
    }
  }, [syncLayerStyles]);

  useEffect(() => {
    enterAct(0);
  }, [resetKey, enterAct]);

  const triggerBounce = useCallback(() => {
    syncLayerStyles(planetBlendRef.current, dioramaScaleRef.current, true);
    window.setTimeout(() => {
      syncLayerStyles(planetBlendRef.current, dioramaScaleRef.current, false);
    }, 150);
  }, [syncLayerStyles]);

  const triggerActInteraction = useCallback(() => {
    const currentAct = actRef.current;
    const currentPhase = phaseRef.current;

    if (currentAct === 3) {
      // 第四幕点击画布触发一滴额外体验水珠
      dailyPulseRef.current = performance.now();
      return;
    }

    if (currentPhase === 'playing') return;

    if (currentPhase === 'done') {
      // 当前幕已播完，再点一次直接进入下一幕
      enterAct((currentAct + 1) as StoryAct);
      return;
    }

    if (reducedMotion) {
      if (currentAct === 0) {
        setGrowthStage(0);
        setLitCount(1);
        setPhase('done');
      } else if (currentAct === 1) {
        setGrowthStage(3);
        setLitCount(1);
        setPhase('done');
      } else if (currentAct === 2) {
        setGrowthStage(3);
        setLitCount(TILES_PER_PLANET);
        syncLayerStyles(1, 0.24);
        setPhase('done');
      }
      return;
    }

    animStartRef.current = performance.now();
    phaseRef.current = 'playing';
    setPhase('playing');
  }, [enterAct, reducedMotion, syncLayerStyles]);

  // 单一节流渲染循环（24fps），统一驱动近景 Diorama、远景 Planet 与像素剧情特效层，避免多线程争抢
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
    dioramaRenderer.setLandmarkConfig(null, null, HERO_LANDMARK);

    const planetImage = planetCtx.createImageData(PLANET_W, PLANET_H);
    const planetRenderer = new PlanetRenderer();

    const precomputed = STORY_PLANET.tiles.map((tile) => {
      const tokens = tile.index === FIRST_TILE.index ? MAX_CAP_TOKENS : 35_000 + tile.revealOrder * 20_000;
      const blueprint = tile.index === FIRST_TILE.index ? FIRST_BLUEPRINT : buildTileBlueprint(tile.seed, tile.medium);
      const state = resolveTileState(blueprint, tokens, tile.revealOrder + 1, 'noon');
      return { tile, state };
    });

    let cachedVisuals = precomputed.map(({ tile, state }) => ({
      tile,
      state,
      visual: resolvePlanetTileVisual(state, {
        persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
      }),
    }));

    const loadCurrentStage = () => {
      const tokens = GROWTH_TOKENS[growthStageRef.current]!;
      dioramaRenderer.loadState(resolveTileState(FIRST_BLUEPRINT, tokens, 1, 'noon'));
    };
    loadCurrentStage();

    const unsub = landmarkStore.subscribe(() => {
      loadCurrentStage();
      cachedVisuals = precomputed.map(({ tile, state }) => ({
        tile,
        state,
        visual: resolvePlanetTileVisual(state, {
          persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
        }),
      }));
    });
    void landmarkStore.ensureRegistry();

    let raf = 0;
    let lastStage = growthStageRef.current;
    let lastFrameMs = 0;
    let lastDioramaMs = 0;
    let lastPlanetMs = 0;
    let act0Hit = false;
    let act1Hits = [false, false, false];
    let lastLitReported = -1;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastFrameMs < 38) return; // ~26fps 黄金像素节拍，保证交互丝滑零卡顿
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;

      const tSec = now / 1000;
      const curAct = actRef.current;
      const curPhase = phaseRef.current;
      const elapsed = (now - animStartRef.current) / 1000;
      const cx = DIORAMA_W / 2;
      const tileImpactY = 170;

      if (curPhase !== 'playing') {
        act0Hit = false;
        act1Hits = [false, false, false];
        lastLitReported = -1;
      }

      if (growthStageRef.current !== lastStage) {
        lastStage = growthStageRef.current;
        loadCurrentStage();
      }

      // 1) 更新顶层像素特效层
      fxCtx.clearRect(0, 0, DIORAMA_W, DIORAMA_H);
      fxCtx.imageSmoothingEnabled = false;

      // === 第一幕：数据凝滴 → 点击落入地皮 ===
      if (curAct === 0) {
        drawTerminalBadge(fxCtx, cx, 24, tSec);

        for (let i = 0; i < 6; i++) {
          const p = (tSec * 0.9 + i / 6) % 1;
          const py = Math.round(35 + p * 34);
          const px = Math.round(cx + Math.sin(i * 2.1 + tSec * 2) * (1 - p) * 14);
          fxCtx.fillStyle = i % 2 === 0 ? '#8ef0ff' : '#ffdb92';
          fxCtx.fillRect(px, py, 2, 2);
        }

        if (curPhase === 'ready') {
          const bob = Math.round(Math.sin(tSec * 3.8) * 3);
          const dropY = 82 + bob;
          drawPixelDroplet(fxCtx, cx, dropY, 2, true);

          const pulse = Math.floor(tSec * 3) % 2 === 0;
          fxCtx.fillStyle = pulse ? '#ffdb92' : '#9beaff';
          fxCtx.fillRect(cx - 18, dropY - 14, 5, 2);
          fxCtx.fillRect(cx - 18, dropY - 14, 2, 5);
          fxCtx.fillRect(cx + 13, dropY - 14, 5, 2);
          fxCtx.fillRect(cx + 16, dropY - 14, 2, 5);
          fxCtx.fillRect(cx - 18, dropY + 13, 5, 2);
          fxCtx.fillRect(cx - 18, dropY + 10, 2, 5);
          fxCtx.fillRect(cx + 13, dropY + 13, 5, 2);
          fxCtx.fillRect(cx + 16, dropY + 10, 2, 5);

          const arrowY = 112 + (pulse ? 3 : 0);
          fxCtx.fillStyle = '#ffdb92';
          fxCtx.fillRect(cx - 1, arrowY, 2, 8);
          fxCtx.fillRect(cx - 4, arrowY + 5, 8, 2);
          fxCtx.fillRect(cx - 2, arrowY + 7, 4, 2);
        } else if (curPhase === 'playing') {
          const fallDur = 0.52;
          if (elapsed < fallDur) {
            const p = Math.max(0, elapsed / fallDur);
            const eased = p * p;
            const dropY = 82 + eased * (tileImpactY - 82);
            fxCtx.fillStyle = 'rgba(155, 234, 255, 0.75)';
            fxCtx.fillRect(Math.round(cx - 1), Math.round(dropY - 16), 2, 6);
            fxCtx.fillRect(Math.round(cx - 1), Math.round(dropY - 26), 2, 4);
            drawPixelDroplet(fxCtx, cx, dropY, 2, true);
          } else {
            if (!act0Hit) {
              act0Hit = true;
              litCountRef.current = 1;
              growthStageRef.current = 0;
              setLitCount(1);
              setGrowthStage(0);
              triggerBounce();
            }
            const splashT = (elapsed - fallDur) / 0.72;
            drawPixelRipple(fxCtx, cx, tileImpactY, splashT, '#9beaff');
            drawPixelRipple(fxCtx, cx, tileImpactY, splashT - 0.16, '#ffdb92');
            if (splashT < 0.7) {
              for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.3;
                const dist = splashT * 42;
                const sx = Math.round(cx + Math.cos(a) * dist);
                const sy = Math.round(tileImpactY + Math.sin(a) * dist * 0.45 - Math.sin(splashT * Math.PI) * 14);
                fxCtx.fillStyle = i % 2 === 0 ? '#a8f0ff' : '#fff2b2';
                fxCtx.fillRect(sx, sy, 3, 3);
              }
            }
            if (elapsed >= 1.28) {
              phaseRef.current = 'done';
              setPhase('done');
            }
          }
        } else if (curPhase === 'done') {
          for (let i = 0; i < 4; i++) {
            const p = (tSec * 0.55 + i * 0.25) % 1;
            const sx = Math.round(cx - 26 + i * 18);
            const sy = Math.round(166 - p * 32);
            fxCtx.fillStyle = p < 0.7 ? '#ffdb92' : 'rgba(255,219,146,0.35)';
            fxCtx.fillRect(sx, sy, 2, 2);
          }
        }
      }

      // === 第二幕：近景持续滴灌，原位 S1 → S4 ===
      if (curAct === 1) {
        if (curPhase === 'ready') {
          const offsets = [-24, 0, 24];
          offsets.forEach((dx, idx) => {
            const bob = Math.round(Math.sin(tSec * 4 + idx * 1.4) * 3);
            drawPixelDroplet(fxCtx, cx + dx, 68 + (idx === 1 ? -8 : 4) + bob, idx === 1 ? 2 : 1.5, idx === 1);
          });
          const pulse = Math.floor(tSec * 3) % 2 === 0;
          fxCtx.fillStyle = pulse ? '#ffdb92' : '#9beaff';
          const arrowY = 98 + (pulse ? 3 : 0);
          fxCtx.fillRect(cx - 1, arrowY, 2, 7);
          fxCtx.fillRect(cx - 4, arrowY + 4, 8, 2);
          fxCtx.fillRect(cx - 2, arrowY + 6, 4, 2);
        } else if (curPhase === 'playing') {
          const waves = [
            { start: 0.0, hit: 0.42, targetStage: 1 as const, dx: -14 },
            { start: 0.78, hit: 1.2, targetStage: 2 as const, dx: 14 },
            { start: 1.56, hit: 1.98, targetStage: 3 as const, dx: 0 },
          ];
          waves.forEach((w, idx) => {
            if (elapsed >= w.start && elapsed < w.hit) {
              const p = (elapsed - w.start) / (w.hit - w.start);
              const dy = 64 + p * p * (tileImpactY - 64);
              drawPixelDroplet(fxCtx, cx + w.dx, dy, 2, true);
              drawPixelDroplet(fxCtx, cx + w.dx - 12, dy - 16, 1, false);
              drawPixelDroplet(fxCtx, cx + w.dx + 12, dy - 10, 1, false);
            } else if (elapsed >= w.hit) {
              if (!act1Hits[idx]) {
                act1Hits[idx] = true;
                growthStageRef.current = w.targetStage;
                setGrowthStage(w.targetStage);
                triggerBounce();
              }
              const splashT = (elapsed - w.hit) / 0.65;
              if (splashT < 1) {
                drawPixelRipple(fxCtx, cx + w.dx, tileImpactY, splashT, idx === 2 ? '#ffdb92' : '#9beaff');
                for (let k = 0; k < 6; k++) {
                  const sx = Math.round(cx - 32 + k * 13);
                  const sy = Math.round(tileImpactY - splashT * (38 + (k % 3) * 14));
                  fxCtx.fillStyle = k % 2 === 0 ? '#ffdb92' : '#a8f0ff';
                  fxCtx.fillRect(sx, sy, 2, 2);
                }
              }
            }
          });
          if (elapsed >= 2.65) {
            phaseRef.current = 'done';
            setPhase('done');
          }
        } else if (curPhase === 'done') {
          for (let i = 0; i < 6; i++) {
            const p = (tSec * 0.45 + i * 0.17) % 1;
            const sx = Math.round(cx - 48 + i * 19);
            const sy = Math.round(168 - p * 56);
            fxCtx.fillStyle = i % 2 === 0 ? '#ffdb92' : '#b7eaff';
            fxCtx.fillRect(sx, sy, 2, 2);
          }
        }
      }

      // === 第三幕：近景拉远 → 中景多地貌汇流 → 远景 30 块成星 ===
      if (curAct === 2) {
        if (curPhase === 'ready') {
          const rx = 148;
          const ry = 104;
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + tSec * 0.25;
            const px = Math.round(cx + Math.cos(a) * rx);
            const py = Math.round(DIORAMA_H / 2 + Math.sin(a) * ry);
            fxCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 219, 146, 0.7)' : 'rgba(155, 234, 255, 0.45)';
            fxCtx.fillRect(px, py, 3, 3);
          }
        } else if (curPhase === 'playing') {
          const zoomP = Math.min(1, Math.max(0, elapsed / 0.72));
          const easedZoom = 1 - Math.pow(1 - zoomP, 3);
          const nextScale = 1 - easedZoom * 0.76;
          const nextBlend = Math.max(0, Math.min(1, (elapsed - 0.36) / 0.42));
          syncLayerStyles(nextBlend, nextScale);

          let landed = 1;
          for (const shard of SHARD_FLIGHTS) {
            const localT = (elapsed - shard.launchAt) / shard.duration;
            if (localT >= 1) {
              landed += 1;
              if (localT < 1.25) {
                fxCtx.fillStyle = '#fff3bf';
                fxCtx.fillRect(Math.round(shard.endX - 2), Math.round(shard.endY - 2), 4, 4);
              }
              continue;
            }
            if (localT <= 0) continue;

            const u = 1 - localT;
            const px = u * u * shard.startX + 2 * u * localT * shard.ctrlX + localT * localT * shard.endX;
            const py = u * u * shard.startY + 2 * u * localT * shard.ctrlY + localT * localT * shard.endY;

            const prevT = Math.max(0, localT - 0.12);
            const pu = 1 - prevT;
            const tx = pu * pu * shard.startX + 2 * pu * prevT * shard.ctrlX + prevT * prevT * shard.endX;
            const ty = pu * pu * shard.startY + 2 * pu * prevT * shard.ctrlY + prevT * prevT * shard.endY;
            fxCtx.fillStyle = shard.accent;
            fxCtx.fillRect(Math.round(tx), Math.round(ty), 2, 2);

            drawPixelDiamondTile(fxCtx, px, py, shard.primary, shard.accent, localT > 0.7 ? 4 : 5);
          }

          if (landed !== lastLitReported) {
            lastLitReported = landed;
            const clamped = Math.min(TILES_PER_PLANET, landed);
            litCountRef.current = clamped;
            setLitCount(clamped);
          }

          if (elapsed >= 2.55) {
            const haloT = Math.min(1, (elapsed - 2.55) / 0.6);
            const r = Math.round(84 + haloT * 42);
            fxCtx.save();
            fxCtx.globalAlpha = 1 - haloT * 0.85;
            fxCtx.fillStyle = '#ffdb92';
            for (let i = 0; i < 36; i++) {
              const a = (i / 36) * Math.PI * 2;
              fxCtx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(DIORAMA_H / 2 + Math.sin(a) * r), 3, 3);
            }
            fxCtx.restore();
          }

          if (elapsed >= 3.2) {
            litCountRef.current = TILES_PER_PLANET;
            setLitCount(TILES_PER_PLANET);
            syncLayerStyles(1, 0.24);
            phaseRef.current = 'done';
            setPhase('done');
          }
        }
      }

      // === 第四幕：远景落版 + 自动定时滴落循环 ===
      if (curAct === 3) {
        const termX = 56;
        const termY = 44;
        drawTerminalBadge(fxCtx, termX, termY, tSec);

        const cycle = ((now - dailyPulseRef.current) / 1000) % 2.4;
        const targetX = cx - 8;
        const targetY = DIORAMA_H / 2 - 18;
        if (cycle < 0.85) {
          const p = cycle / 0.85;
          const u = 1 - p;
          const ctrlX = 132;
          const ctrlY = 36;
          const px = u * u * (termX + 18) + 2 * u * p * ctrlX + p * p * targetX;
          const py = u * u * (termY + 6) + 2 * u * p * ctrlY + p * p * targetY;
          drawPixelDroplet(fxCtx, px, py, 1.5, true);
        } else if (cycle < 1.45) {
          const rp = (cycle - 0.85) / 0.6;
          drawPixelRipple(fxCtx, targetX, targetY, rp * 0.65, '#ffdb92');
        }
      }

      // 2) 仅在近景可见时渲染 DioramaRenderer（~16fps 足够水波呼吸，省电零阻塞）
      if (planetBlendRef.current < 0.99 && now - lastDioramaMs >= 62) {
        lastDioramaMs = now;
        dioramaRenderer.renderFrame(dioramaCtx, dioramaImage, tSec, 0.062, 'calm', 1);
      }

      // 3) 仅在远景可见时渲染 PlanetRenderer（~18fps 顺滑自转）
      if (planetBlendRef.current > 0.01 && now - lastPlanetMs >= 55) {
        lastPlanetMs = now;
        const speed = curAct === 2 && curPhase === 'playing' ? 0.62 : 0.24;
        if (!reducedMotion) {
          planetRotYRef.current += dt * speed;
        }
        const currentLit = Math.max(1, litCountRef.current);
        const runtime = cachedVisuals.map(({ tile, state, visual }) => {
          const isLit = tile.revealOrder < currentLit;
          return {
            index: tile.index,
            lit: isLit,
            tokens: isLit ? state.tokens : 0,
            heroSpecies: state.activeSlots[0]?.species ?? 'tree',
            phase: tile.index * 0.7,
            thumb: visual.thumb,
            miniature: visual.miniature,
            landmarks: visual.glowAnchors,
          };
        });
        planetRenderer.renderFrame(
          planetCtx,
          planetImage,
          STORY_PLANET,
          runtime,
          planetRotYRef.current,
          planetRotXRef.current,
          FIRST_TILE.index,
          -1,
          currentLit >= TILES_PER_PLANET,
          tSec,
          true,
        );
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      unsub();
      cancelAnimationFrame(raf);
      dioramaRenderer.dispose();
    };
  }, [reducedMotion, syncLayerStyles, triggerBounce]);

  const meta = ACTS[act]!;
  const isPreAuth = variant === 'pre-auth';
  const showDormantOverlay = act === 0 && litCount === 0;
  const activeDetail = phase === 'done' ? meta.doneDetail : meta.readyDetail;
  const canInteractCanvas = act < 3 || phase !== 'playing';

  const primaryAction = () => {
    if (act === 3) {
      onFinish();
      return;
    }
    if (phase === 'ready') {
      triggerActInteraction();
      return;
    }
    if (phase === 'done') {
      enterAct((act + 1) as StoryAct);
    }
  };

  const primaryButtonText =
    act === 3
      ? finishLabel
      : phase === 'playing'
        ? '演示进行中…'
        : phase === 'ready'
          ? meta.triggerLabel
          : meta.nextLabel;

  return (
    <section
      className={
        isPreAuth
          ? 'grid border-2 border-[#423a50] bg-[#fbf6e8] shadow-[4px_4px_0_#c8bda9] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
          : 'grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
      }
    >
      {/* 左侧 / 上方：像素剧场舞台 */}
      <div
        className={
          isPreAuth
            ? 'min-w-0 bg-[#1b2238] p-3 text-[#eee5f0] md:p-5'
            : 'px-deck-screen min-w-0 p-3 text-[#eee5f0]'
        }
      >
        <figure className="relative m-0 overflow-hidden border-2 border-[#6a789e] bg-[#12182b]">
          {/* 顶部镜头铭牌 */}
          <figcaption className="flex items-center justify-between gap-2 border-b border-[#3a476b] bg-[#161e34] px-3 py-1.5 text-xs">
            <span className="font-pixel text-[#ffdb92]">{meta.shot}</span>
            <span className="text-[#b8c4e0]">模拟演示 · 互动剧场</span>
          </figcaption>

          {/* 可交互像素舞台 */}
          <button
            type="button"
            onClick={triggerActInteraction}
            disabled={!canInteractCanvas || phase === 'playing'}
            aria-label={meta.canvasHint}
            className="group relative block aspect-[396/308] w-full cursor-pointer overflow-hidden bg-[#12182b] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ffdb92] disabled:cursor-default"
          >
            {/* 背景微弱像素星点 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-45"
              style={{
                backgroundImage: 'radial-gradient(rgba(168, 210, 255, 0.32) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            />

            {/* 近景：真实 2.5D 地皮渲染器 */}
            <canvas
              ref={dioramaCanvasRef}
              width={DIORAMA_W}
              height={DIORAMA_H}
              style={{
                opacity: 1,
                transform: 'scale(1) translateY(0px)',
              }}
              className="pixel-canvas pointer-events-none absolute inset-0 h-full w-full object-contain"
              aria-hidden="true"
            />

            {/* 第一幕未点亮前的休眠暗幕 */}
            {showDormantOverlay && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[#0d1324]/60 transition-opacity duration-300"
              />
            )}

            {/* 远景：真实 3D 像素星球渲染器 */}
            <canvas
              ref={planetCanvasRef}
              width={PLANET_W}
              height={PLANET_H}
              style={{ opacity: 0 }}
              className="pixel-canvas pointer-events-none absolute inset-0 m-auto h-[92%] w-auto object-contain"
              aria-hidden="true"
            />

            {/* 顶层像素特效（水滴、涟漪、汇流碎片、日常滴落） */}
            <canvas
              ref={fxCanvasRef}
              width={DIORAMA_W}
              height={DIORAMA_H}
              className="pixel-canvas pointer-events-none absolute inset-0 h-full w-full object-contain"
              aria-hidden="true"
            />

            {/* 舞台内轻提示胶囊（ready 状态吸引点击参与） */}
            {phase === 'ready' && (
              <span className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 border-2 border-[#ffdb92] bg-[#141c33]/92 px-3 py-1 text-xs font-semibold text-[#ffdb92] shadow-[2px_2px_0_#090d16] transition group-hover:bg-[#1f2c4f]">
                {meta.canvasHint}
              </span>
            )}
          </button>
        </figure>

        {/* 舞台底部状态栏：近景显示成长阶，远景显示 30 格成星阵列 */}
        <div className="mt-3 border-t border-[#4b587d] pt-2.5 text-xs">
          {act <= 1 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#d8e0f5]">
                  {litCount === 0 ? '滨海地皮 · 等待第一滴 Token' : `滨海 · 珊瑚白崖灯塔（${GROWTH_LABELS[growthStage]}）`}
                </span>
                <strong className="tabular-nums text-[#ffdb92]">
                  {litCount === 0 ? '0 Token' : GROWTH_TOKENS[growthStage]!.toLocaleString()}
                </strong>
              </div>
              <div aria-hidden="true" className="grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((stageIdx) => {
                  const active = litCount > 0 && stageIdx <= growthStage;
                  return (
                    <span
                      key={stageIdx}
                      className={`h-2 border border-[#0b1020] ${active ? 'bg-[#ffdb92]' : 'bg-[#36415e]'}`}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#d8e0f5]">
                  {litCount >= TILES_PER_PLANET ? '本月星球 · 已集满可封存' : '当月星球 · 多地貌地皮汇拢中'}
                </span>
                <strong className="tabular-nums text-[#ffdb92]">
                  {litCount} / {TILES_PER_PLANET} 块
                </strong>
              </div>
              <div aria-hidden="true" className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[2px]">
                {Array.from({ length: TILES_PER_PLANET }, (_, i) => (
                  <span key={i} className={`h-2 ${i < litCount ? 'bg-[#ffdb92]' : 'bg-[#36415e]'}`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 右侧 / 下方：4 幕剧情控制与互动引导 */}
      <div
        className={
          isPreAuth
            ? 'flex min-w-0 flex-col justify-between border-t-2 border-[#423a50] p-5 sm:p-7 md:border-l-2 md:border-t-0'
            : 'flex min-w-0 flex-col justify-between p-1 sm:p-2'
        }
      >
        <div>
          {/* 4 幕胶囊导航 */}
          <nav aria-label="引导剧情幕次" className="mb-4 grid grid-cols-4 gap-1.5">
            {ACTS.map((item, idx) => {
              const current = idx === act;
              const visited = idx < act;
              return (
                <button
                  key={item.short}
                  type="button"
                  aria-current={current ? 'step' : undefined}
                  onClick={() => enterAct(idx as StoryAct)}
                  className={
                    isPreAuth
                      ? `min-h-10 cursor-pointer border-b-2 text-xs transition ${
                          current
                            ? 'border-[#423a50] font-bold text-[#241f2e]'
                            : visited
                              ? 'border-[#b99b5d] text-[#514369]'
                              : 'border-[#ded2dc] text-[#786f82]'
                        }`
                      : `px-btn-deck min-h-9 cursor-pointer px-1 text-xs ${
                          current
                            ? 'border-[#ffdb92] text-[#ffdb92]'
                            : visited
                              ? 'text-[#cde7ff]'
                              : 'text-[#9aa6c4]'
                        }`
                  }
                >
                  {idx + 1}. {item.short}
                </button>
              );
            })}
          </nav>

          {/* 当前幕标题与说明 */}
          <div aria-live="polite" className="space-y-3">
            <h2
              className={
                isPreAuth
                  ? 'flex items-center gap-2 text-xl font-bold leading-snug text-[#241f2e] md:text-2xl'
                  : 'flex items-center gap-2 text-lg font-bold leading-snug text-[#efe8d5] md:text-xl'
              }
            >
              <PixelIcon name={act === 0 ? 'tile' : act === 1 ? 'sprout' : act === 2 ? 'planet' : 'moon'} size={20} />
              <span>{meta.title}</span>
            </h2>
            <p
              className={
                isPreAuth
                  ? 'text-sm leading-6 text-[#595062]'
                  : 'text-sm leading-6 text-[#d4dcf0]'
              }
            >
              {activeDetail}
            </p>

            {/* 第四幕：日常三步接收条 */}
            {act === 3 && (
              <div
                className={
                  isPreAuth
                    ? 'space-y-1.5 border-2 border-[#423a50] bg-[#f4efe1] p-3 text-xs leading-5 text-[#372f42]'
                    : 'px-deck-screen space-y-1.5 p-3 text-xs leading-5 text-[#dce4f7]'
                }
              >
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>1. 本机读取：</strong>
                  自动扫描 Claude Code / Codex 日志，只汇总有效 Token，不上传代码。
                </p>
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>2. 自动滴灌：</strong>
                  {dailyModeNote ?? '桌面端每 3 分钟静默同步，本地 Web 也可随时点「刷新同步」。'}
                </p>
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>3. 04:00 定格：</strong>
                  每日凌晨 04:00 定格昨日地皮并开启今天的新地块，集满 30 块封存成星。
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 底部操作区：主按钮 + 重看 / 跳过引导 */}
        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={phase === 'playing'}
            onClick={primaryAction}
            className={
              isPreAuth
                ? 'min-h-11 w-full cursor-pointer border-2 border-[#423a50] bg-[#eecc83] px-4 py-2 text-sm font-bold text-[#241f2e] shadow-[3px_3px_0_#423a50] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-default disabled:opacity-70'
                : 'px-btn-stamp min-h-11 w-full cursor-pointer px-4 py-2 text-sm font-bold disabled:cursor-default disabled:opacity-70'
            }
          >
            {primaryButtonText}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              {act > 0 && (
                <button
                  type="button"
                  onClick={() => enterAct((act - 1) as StoryAct)}
                  className={
                    isPreAuth
                      ? 'min-h-9 cursor-pointer font-semibold text-[#514369] underline underline-offset-4'
                      : 'min-h-9 cursor-pointer font-semibold text-[#b8c6e8] underline underline-offset-4'
                  }
                >
                  上一幕
                </button>
              )}
              <button
                type="button"
                onClick={() => enterAct(0)}
                className={
                  isPreAuth
                    ? 'min-h-9 cursor-pointer font-semibold text-[#514369] underline underline-offset-4'
                    : 'min-h-9 cursor-pointer font-semibold text-[#b8c6e8] underline underline-offset-4'
                }
              >
                从头观看引导
              </button>
            </div>
            <button
              type="button"
              onClick={onSkip}
              className={
                isPreAuth
                  ? 'min-h-9 cursor-pointer font-semibold text-[#6b5e7a] underline underline-offset-4'
                  : 'min-h-9 cursor-pointer font-semibold text-[#9aa8c7] underline underline-offset-4'
              }
            >
              跳过引导
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
