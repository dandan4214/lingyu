'use client';

import React, { useEffect, useRef } from 'react';
import { getAmbientEngine } from '@/audio/ambientEngine';

export interface BootSplashScreenProps {
  /** 0..1 实时加载进度 */
  progress: number;
  /** 底部单行柔和中文状态提示 */
  statusText: string;
  /** 是否进入淡出退场阶段 */
  fadingOut?: boolean;
}

const GRID = 64;
const DISPLAY_SIZE = 192; // 64 * 3 整数倍放大，绝对像素锐利

// 灵屿品牌徽章像素调色板（严格呼应 lingyu-icon.png）
const BG_HEX = '#13192b';
const OUTLINE = '#090e1c';
const PLANET_LIGHT = '#7cd4ff';
const PLANET_MID = '#2287e6';
const PLANET_DARK = '#124c9e';
const PLANET_SPECULAR = '#f5fbff';
const LAND_LIGHT = '#7ee898';
const LAND_MID = '#3bc270';
const LAND_DARK = '#217f4d';
const RING_LIGHT = '#ffefaa';
const RING_MID = '#f3b749';
const RING_DARK = '#b87222';
const TOWER_RED = '#e43d3d';
const TOWER_RED_DARK = '#ad272d';
const TOWER_WHITE = '#fbf6ec';
const TOWER_SHADE = '#8ed6f6';
const MOON_PURPLE = '#d5bfff';
const STAR_WARM = '#fff2ba';
const STAR_CYAN = '#9bf3ff';

interface AmbientStar {
  x: number;
  y: number;
  appearAt: number;
  color: string;
  cross?: boolean;
  phase: number;
}

const AMBIENT_STARS: AmbientStar[] = [
  { x: 11, y: 11, appearAt: 0.05, color: STAR_WARM, phase: 0.4 },
  { x: 20, y: 8, appearAt: 0.1, color: STAR_WARM, phase: 1.3 },
  { x: 52, y: 14, appearAt: 0.14, color: STAR_WARM, cross: true, phase: 2.1 },
  { x: 8, y: 31, appearAt: 0.18, color: STAR_CYAN, phase: 0.8 },
  { x: 56, y: 36, appearAt: 0.22, color: STAR_WARM, phase: 2.8 },
  { x: 12, y: 52, appearAt: 0.26, color: STAR_CYAN, phase: 1.7 },
  { x: 51, y: 52, appearAt: 0.3, color: STAR_WARM, phase: 0.2 },
  { x: 30, y: 58, appearAt: 0.34, color: STAR_CYAN, phase: 2.4 },
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function drawPixel(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= GRID || iy < 0 || iy >= GRID) return;
  ctx.fillStyle = color;
  ctx.fillRect(ix, iy, 1, 1);
}

function drawRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawRingArc(
  ctx: CanvasRenderingContext2D,
  front: boolean,
  revealProgress: number,
  sweepT: number,
): void {
  if (revealProgress <= 0) return;
  const cx = 32;
  const cy = 39;
  const rx = 22.5;
  const ry = 6.2;
  const angle = -0.34; // 斜挎轨道倾角（左下到右上）
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // 离散采样 120 个轨道点，按 revealProgress 从左下向右上扫光展开
  const totalSteps = 120;
  for (let i = 0; i < totalSteps; i++) {
    const theta = (i / totalSteps) * Math.PI * 2;
    const isFront = Math.sin(theta) >= 0;
    if (isFront !== front) continue;

    // 归一化扫光顺序：前弧从左(pi)到右(0)，后弧从右(0)到左(pi)
    const lx = Math.cos(theta) * rx;
    const ly = Math.sin(theta) * ry;
    const sx = cx + lx * cosA - ly * sinA;
    const sy = cy + lx * sinA + ly * cosA;
    const orderNorm = clamp01((sx - 8) / 48);
    if (orderNorm > revealProgress) continue;

    // 环厚度 2px + 1px 外暗边
    const isHighlight = Math.abs(orderNorm - sweepT) < 0.1;
    const primary = isHighlight
      ? RING_LIGHT
      : orderNorm < 0.25 || orderNorm > 0.82
        ? RING_DARK
        : (Math.round(sx + sy) & 1) === 0
          ? RING_MID
          : RING_LIGHT;

    drawPixel(ctx, sx, sy + 1, OUTLINE);
    drawPixel(ctx, sx, sy - 1, primary);
    drawPixel(ctx, sx, sy, isHighlight ? '#fff9d6' : RING_MID);
  }
}

function drawPlanetBody(ctx: CanvasRenderingContext2D, scale: number): void {
  if (scale <= 0.05) return;
  const cx = 32;
  const cy = 38.5;
  const radius = 14.5 * scale;
  const rOuter = radius + 1.15;

  for (let y = Math.floor(cy - rOuter - 1); y <= Math.ceil(cy + rOuter + 1); y++) {
    for (let x = Math.floor(cx - rOuter - 1); x <= Math.ceil(cx + rOuter + 1); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d > rOuter) continue;

      if (d > radius - 0.15) {
        drawPixel(ctx, x, y, OUTLINE);
        continue;
      }

      // 归一化球面坐标
      const nx = dx / Math.max(1, radius);
      const ny = dy / Math.max(1, radius);

      // 陆块分布（还原 lingyu-icon.png：北极翠绿台地 + 右中岛屿 + 左下绿洲）
      const isNorthCap = ny < -0.58 && Math.abs(nx) < 0.62;
      const isNorthTongue = ny >= -0.58 && ny < -0.32 && nx > -0.22 && nx < 0.18;
      const isRightIsle = nx > 0.34 && nx < 0.86 && ny > -0.1 && ny < 0.3;
      const isSouthWestIsle = nx > -0.58 && nx < -0.1 && ny > 0.32 && ny < 0.78;
      const isLand = isNorthCap || isNorthTongue || isRightIsle || isSouthWestIsle;

      const shade = nx * 0.55 + ny * 0.72;
      let col: string;
      if (isLand) {
        col = shade < -0.25 ? LAND_LIGHT : shade < 0.35 ? LAND_MID : LAND_DARK;
      } else {
        col = shade < -0.22 ? PLANET_LIGHT : shade < 0.36 ? PLANET_MID : PLANET_DARK;
      }
      drawPixel(ctx, x, y, col);
    }
  }

  // 左上像素高光点
  if (scale > 0.8) {
    drawRect(ctx, cx - 10, cy - 3, 2, 2, PLANET_SPECULAR);
  }
}

function drawLighthouse(ctx: CanvasRenderingContext2D, reveal: number, elapsedSec: number): void {
  if (reveal <= 0) return;
  // 从星球北极向上浮现
  const liftOffset = Math.round((1 - easeOutCubic(reveal)) * 4);
  const baseY = 23 + liftOffset; // 底座贴合星球北极
  const cx = 32;

  // 外框描边
  drawRect(ctx, cx - 5, baseY - 10, 10, 11, OUTLINE);
  // 屋顶檐边
  drawRect(ctx, cx - 7, baseY - 12, 14, 2, OUTLINE);
  drawRect(ctx, cx - 6, baseY - 12, 12, 2, TOWER_RED);
  // 尖帽
  drawRect(ctx, cx - 3, baseY - 15, 6, 3, OUTLINE);
  drawRect(ctx, cx - 2, baseY - 14, 4, 2, TOWER_RED);
  drawRect(ctx, cx - 1, baseY - 15, 2, 1, TOWER_RED_DARK);

  // 塔身暖白 + 右侧浅蓝受光/阴影层次
  drawRect(ctx, cx - 4, baseY - 10, 8, 9, TOWER_WHITE);
  drawRect(ctx, cx + 2, baseY - 8, 2, 7, TOWER_SHADE);
  // 红色腰带
  drawRect(ctx, cx - 4, baseY - 5, 8, 2, TOWER_RED);
  // 底座暗边
  drawRect(ctx, cx - 5, baseY - 1, 10, 2, OUTLINE);

  // 顶层灯室暖金光点
  drawRect(ctx, cx - 1, baseY - 10, 3, 2, '#ffe57f');
  drawRect(ctx, cx, baseY - 10, 2, 2, '#fff8d6');

  // 灯塔右侧像素光脉冲（0.95s 后亮起并轻柔呼吸）
  if (reveal > 0.55) {
    const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 4.2);
    const beamLen = pulse > 0.72 ? 6 : 4;
    drawRect(ctx, cx + 6, baseY - 10, Math.min(3, beamLen), 2, '#ffd86b');
    if (beamLen >= 5) {
      drawRect(ctx, cx + 9, baseY - 10, 2, 2, 'rgba(255, 232, 140, 0.72)');
      drawPixel(ctx, cx + 11, baseY - 10, 'rgba(255, 240, 178, 0.45)');
    }
  }
}

function drawCrescentMoon(ctx: CanvasRenderingContext2D, reveal: number): void {
  if (reveal <= 0) return;
  const x0 = 11;
  const y0 = 13;
  // 像素弯月轮廓（呼应 lingyu-icon.png 左上角淡紫弯月）
  const rows: Array<[number, number]> = [
    [2, 4],
    [1, 3],
    [0, 2],
    [0, 2],
    [0, 2],
    [1, 3],
    [2, 4],
  ];
  const visibleRows = Math.ceil(rows.length * clamp01(reveal));
  for (let r = 0; r < visibleRows; r++) {
    const [start, end] = rows[r]!;
    for (let c = start; c <= end; c++) {
      drawPixel(ctx, x0 + c, y0 + r, MOON_PURPLE);
    }
  }
}

function renderBrandEmblemFrame(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  reducedMotion: boolean,
): void {
  const t = reducedMotion ? 1.65 : elapsedSec;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = BG_HEX;
  ctx.fillRect(0, 0, GRID, GRID);

  // 1. 0.0s - 0.4s：深空星点呼吸亮起 + 中央 1px 像素星芒微闪
  for (const star of AMBIENT_STARS) {
    if (t < star.appearAt) continue;
    const appear = clamp01((t - star.appearAt) / 0.25);
    const twinkle = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(t * 3.2 + star.phase);
    if (appear * twinkle < 0.28) continue;

    if (star.cross) {
      drawPixel(ctx, star.x, star.y, '#fffdf0');
      if (appear > 0.45) {
        drawPixel(ctx, star.x - 1, star.y, star.color);
        drawPixel(ctx, star.x + 1, star.y, star.color);
        drawPixel(ctx, star.x, star.y - 1, star.color);
        drawPixel(ctx, star.x, star.y + 1, star.color);
        if (twinkle > 0.78) {
          drawPixel(ctx, star.x - 2, star.y, 'rgba(255,242,186,0.55)');
          drawPixel(ctx, star.x + 2, star.y, 'rgba(255,242,186,0.55)');
          drawPixel(ctx, star.x, star.y - 2, 'rgba(255,242,186,0.55)');
          drawPixel(ctx, star.x, star.y + 2, 'rgba(255,242,186,0.55)');
        }
      }
    } else {
      drawRect(ctx, star.x, star.y, appear > 0.6 ? 2 : 1, appear > 0.6 ? 2 : 1, star.color);
    }
  }

  // 0.0s - 0.45s 中央 1px 像素星芒引导聚焦，星球浮现后自然隐入星体
  if (t < 0.52) {
    const sparkAlpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.28) / 0.24);
    if (sparkAlpha > 0.1) {
      const arm = t > 0.16 && t < 0.38 ? 3 : 2;
      drawPixel(ctx, 32, 38, '#ffffff');
      for (let d = 1; d <= arm; d++) {
        drawPixel(ctx, 32 - d, 38, STAR_WARM);
        drawPixel(ctx, 32 + d, 38, STAR_WARM);
        drawPixel(ctx, 32, 38 - d, STAR_WARM);
        drawPixel(ctx, 32, 38 + d, STAR_WARM);
      }
    }
  }

  // 2. 0.4s - 1.15s：蓝绿像素小星球浮现 → 暖金星环扫光划过 → 红顶灯塔显现并脉冲，淡紫弯月点缀
  const planetScale = easeOutCubic((t - 0.4) / 0.28);
  const ringReveal = easeOutCubic((t - 0.56) / 0.36);
  const ringSweep = reducedMotion ? 0.52 : ((t - 0.56) * 0.9) % 1.4;
  const lighthouseReveal = clamp01((t - 0.78) / 0.32);
  const moonReveal = clamp01((t - 0.88) / 0.26);

  // 星环后半弧（在星球背后）
  drawRingArc(ctx, false, ringReveal, ringSweep);
  // 蓝绿像素星球本体
  drawPlanetBody(ctx, planetScale);
  // 星环前半弧（斜挎星球前方）
  drawRingArc(ctx, true, ringReveal, ringSweep);
  // 红顶白身像素灯塔 + 光脉冲
  drawLighthouse(ctx, lighthouseReveal, t);
  // 左上淡紫弯月
  drawCrescentMoon(ctx, moonReveal);
}

/**
 * 灵屿统一客户端品牌启动画面（Splash Boot）：
 * - 深靛蓝星夜底（#13192b），全屏居中极简留白，默认完全静音；
 * - 中央纯 Canvas 2D 像素动画演绎灵屿灯塔星球徽章；
 * - 底部克制 160px × 4px 阶梯像素进度微条 + 单行柔和中文状态提示；
 * - 完整兼容 prefers-reduced-motion: reduce；卸载严格清理 rAF。
 */
export function BootSplashScreen({
  progress,
  statusText,
  fadingOut = false,
}: BootSplashScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const brandRef = useRef<HTMLDivElement | null>(null);
  const chimeAttempted = useRef(false);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const chimeAtReveal = () => {
      if (chimeAttempted.current) return;
      chimeAttempted.current = true;
      getAmbientEngine().startBootAudio();
    };

    // 0.0s 组件挂载瞬间立即触发启动音频（含 prefers-reduced-motion 模式），由 chimeAttempted 保证只触发一次
    chimeAtReveal();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      renderBrandEmblemFrame(ctx, 1.65, true);
      if (brandRef.current) {
        brandRef.current.style.opacity = '1';
        brandRef.current.style.transform = 'translateY(0px)';
      }
      return;
    }

    let rafId = 0;
    let startTs = 0;
    let disposed = false;

    const tick = (ts: number) => {
      if (disposed) return;
      if (!startTs) startTs = ts;
      const elapsedSec = Math.max(0, (ts - startTs) / 1000);
      renderBrandEmblemFrame(ctx, elapsedSec, false);

      // 1.15s - 1.65s：下方像素字体渐显「灵 屿」与极简副标「LINGYU」
      if (brandRef.current) {
        const titleT = easeOutCubic((elapsedSec - 1.15) / 0.5);
        brandRef.current.style.opacity = titleT.toFixed(3);
        brandRef.current.style.transform = `translateY(${Math.round((1 - titleT) * 6)}px)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    renderBrandEmblemFrame(ctx, 0, false);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // 阶梯像素进度（16 格 × 10px = 160px）
  const clampedProgress = clamp01(progress);
  const filledSteps = Math.max(1, Math.round(clampedProgress * 16));
  const fillWidthPx = Math.min(160, filledSteps * 10);

  return (
    <div
      data-testid="boot-splash-screen"
      data-fading={fadingOut ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      aria-label={`灵屿启动中：${statusText}`}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-between bg-[#13192b] px-6 py-10 text-[#f3ecda] select-none transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* 顶部对称留白，保持中央视觉重心稳定 */}
      <div className="h-8" aria-hidden="true" />

      {/* 中央品牌徽章演出 + 极简像素字标 */}
      <div className="flex flex-col items-center">
        <canvas
          ref={canvasRef}
          width={GRID}
          height={GRID}
          aria-hidden="true"
          className="block"
          style={{
            width: `${DISPLAY_SIZE}px`,
            height: `${DISPLAY_SIZE}px`,
            imageRendering: 'pixelated',
          }}
        />
        <div
          ref={brandRef}
          className="mt-5 flex flex-col items-center gap-1.5"
          style={{ opacity: 0, transform: 'translateY(6px)' }}
        >
          <span className="font-pixel text-[26px] tracking-[0.42em] text-[#f5efe0] pl-[0.42em]">
            灵屿
          </span>
          <span className="font-pixel text-[11px] tracking-[0.34em] text-[#8fa3c7] pl-[0.34em]">
            LINGYU
          </span>
        </div>
      </div>

      {/* 底部克制 160px × 4px 阶梯像素进度微条 + 单行柔和中文状态提示 */}
      <div className="flex flex-col items-center gap-2.5 pb-2">
        <div
          data-testid="boot-splash-progress-bar"
          aria-hidden="true"
          className="relative h-[4px] w-[160px] bg-[#202a46]"
          style={{ boxShadow: '0 0 0 1px #0a0f1d' }}
        >
          <div
            className="h-full bg-[#f3b749] transition-[width] duration-150 ease-out"
            style={{ width: `${fillWidthPx}px` }}
          />
        </div>
        <p
          data-testid="boot-splash-status"
          className="text-xs tracking-wide text-[#9eb0cf]"
        >
          {statusText}
        </p>
      </div>
    </div>
  );
}
