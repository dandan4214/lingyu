'use client';

import React, { useEffect, useRef } from 'react';
import type { MediumType } from '@lingyu/engine';
import { hex, pack, type RGB } from '@/renderer/palettes';

// 240 × 140 整数像素逻辑画布：14 条泳道 × 每条精确 10 像素高，绝对不可能出现任何亚像素白缝！
const WIPE_W = 240;
const LANE_COUNT = 14;
const LANE_H = 10;
const WIPE_H = LANE_COUNT * LANE_H;

// 14 条泳道的错落发车顺序（非死板线性阶梯，还原星穹铁道小游戏错落节奏感）
const STAGGER_ORDER = [3, 9, 1, 12, 6, 0, 10, 4, 13, 7, 2, 11, 5, 8] as const;

interface BiomeLaneStyle {
  bodyA: RGB;
  bodyB: RGB;
  accent: RGB;
  tip: RGB;
  motif: 'wave' | 'leaf' | 'lava' | 'sand' | 'ice' | 'swamp' | 'star' | 'coast';
}

const BIOME_STYLES: Record<MediumType, BiomeLaneStyle> = {
  water: { bodyA: hex('#236a8a'), bodyB: hex('#3589ad'), accent: hex('#a8e6ff'), tip: hex('#eefaff'), motif: 'wave' },
  coast: { bodyA: hex('#2c7d9e'), bodyB: hex('#69a658'), accent: hex('#f2dca2'), tip: hex('#ffffff'), motif: 'coast' },
  land: { bodyA: hex('#3b6e35'), bodyB: hex('#5e9647'), accent: hex('#b9e378'), tip: hex('#f5d0de'), motif: 'leaf' },
  lava: { bodyA: hex('#2b2029'), bodyB: hex('#d94e1f'), accent: hex('#ff9c33'), tip: hex('#fff099'), motif: 'lava' },
  sand: { bodyA: hex('#a87b45'), bodyB: hex('#d6a863'), accent: hex('#f2d499'), tip: hex('#fff4d4'), motif: 'sand' },
  ice: { bodyA: hex('#437d9c'), bodyB: hex('#7ebed6'), accent: hex('#d4f4ff'), tip: hex('#ffffff'), motif: 'ice' },
  swamp: { bodyA: hex('#2f1f42'), bodyB: hex('#5a397a'), accent: hex('#96f062'), tip: hex('#d4ff9e'), motif: 'swamp' },
  starlight: { bodyA: hex('#192045'), bodyB: hex('#3b4fa8'), accent: hex('#a8c4ff'), tip: hex('#fff4c4'), motif: 'star' },
};

interface PixelLaneTransitionProps {
  runId: number;
  medium: MediumType;
}

export function PixelLaneTransition({ runId, medium }: PixelLaneTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (runId <= 0) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(WIPE_W, WIPE_H);
    const buf = new Uint32Array(imgData.data.buffer);
    const style = BIOME_STYLES[medium];
    const colA = pack(style.bodyA);
    const colB = pack(style.bodyB);
    const colAcc = pack(style.accent);
    const colTip = pack(style.tip);

    const setPx = (x: number, y: number, c: number) => {
      if (x >= 0 && x < WIPE_W && y >= 0 && y < WIPE_H) {
        buf[y * WIPE_W + x] = c;
      }
    };

    const startMs = performance.now();
    const laneDur = 460; // 黄金节奏单泳道时长（总计 ~580ms，清晰看见像素泳道错落扫屏又不拖沓）
    const totalDur = laneDur + 14 * 8 + 30;
    let raf = 0;
    let lastDraw = 0;

    // 三次缓动
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const render = (now: number) => {
      const elapsed = now - startMs;
      if (elapsed >= totalDur) {
        ctx.clearRect(0, 0, WIPE_W, WIPE_H);
        return;
      }
      if (now - lastDraw < 22) {
        raf = requestAnimationFrame(render);
        return;
      }
      lastDraw = now;
      buf.fill(0); // 透明清空

      for (let lane = 0; lane < LANE_COUNT; lane++) {
        const delay = STAGGER_ORDER[lane]! * 8; // 0ms ~ 104ms 错落节拍，290ms 时全屏 100% 遮盖切屏
        const localT = (elapsed - delay) / laneDur;
        if (localT <= 0 || localT >= 1) continue;

        // 0..0.36 从右侧刷入全覆盖；0.36..0.62 稳稳全遮盖（415ms 切屏绝对无闪）；0.62..1.0 向左扫出！
        let leftEdge: number;
        let rightEdge: number;
        if (localT < 0.36) {
          const p = easeInOut(localT / 0.36);
          leftEdge = Math.round(WIPE_W * (1 - p));
          rightEdge = WIPE_W;
        } else if (localT <= 0.62) {
          leftEdge = 0;
          rightEdge = WIPE_W;
        } else {
          const p = easeInOut((localT - 0.62) / 0.38);
          leftEdge = 0;
          rightEdge = Math.round(WIPE_W * (1 - p));
        }

        const y0 = lane * LANE_H;
        const baseCol = lane % 2 === 0 ? colB : colA;
        const scrollShift = Math.floor(elapsed * 0.08 + lane * 17);

        // 1. 整数像素填充整条泳道（紧贴上下相邻泳道，零白缝！）
        for (let dy = 0; dy < LANE_H; dy++) {
          const py = y0 + dy;
          // 前锋/尾端像素阶梯锯齿（呈现海浪拍打/火焰卷曲/落叶飞舞的像素边缘）
          const jagL = leftEdge > 0 ? Math.round(Math.sin(dy * 1.15 + lane * 1.7) * 3.5) : 0;
          const jagR = rightEdge < WIPE_W ? Math.round(Math.cos(dy * 1.15 + lane * 2.1) * 3.5) : 0;
          const xStart = Math.max(0, leftEdge + jagL);
          const xEnd = Math.min(WIPE_W, rightEdge + jagR);

          for (let px = xStart; px < xEnd; px++) {
            // 前端 4px 亮色像素浪尖/高光齿
            if (leftEdge > 0 && px < xStart + 4) {
              buf[py * WIPE_W + px] = px < xStart + 2 ? colTip : colAcc;
            } else if (rightEdge < WIPE_W && px >= xEnd - 3) {
              buf[py * WIPE_W + px] = colAcc;
            } else {
              buf[py * WIPE_W + px] = baseCol;
            }
          }
        }

        // 2. 绘制本生态专属像素纹样（海浪/树叶/熔岩火星/沙波/冰晶/毒泡/星芒！）
        const isCoastLand = style.motif === 'coast' && lane % 2 === 1;
        const motif = style.motif === 'coast' ? (isCoastLand ? 'leaf' : 'wave') : style.motif;

        for (let mx = ((leftEdge >> 4) << 4); mx < rightEdge; mx += 18) {
          const px = mx + ((lane * 7 - scrollShift) % 18);
          if (px < leftEdge + 5 || px > rightEdge - 6) continue;
          const cy = y0 + 4 + ((lane + mx) % 3) - 1;

          if (motif === 'wave') {
            // 像素海浪弧线 + 白色浪花沫
            setPx(px - 2, cy + 1, colAcc);
            setPx(px - 1, cy, colTip);
            setPx(px, cy - 1, colTip);
            setPx(px + 1, cy, colTip);
            setPx(px + 2, cy + 1, colAcc);
            setPx(px + 4, cy - 1, colTip);
          } else if (motif === 'leaf') {
            // 像素绿叶/樱花瓣纹样
            setPx(px, cy - 1, colAcc);
            setPx(px + 1, cy - 1, colAcc);
            setPx(px - 1, cy, colAcc);
            setPx(px, cy, colTip);
            setPx(px + 1, cy, colAcc);
            setPx(px, cy + 1, colAcc);
          } else if (motif === 'lava') {
            // 像素熔岩炽热火星与玄武岩块
            setPx(px, cy, colTip);
            setPx(px + 1, cy, colAcc);
            setPx(px, cy - 1, colAcc);
            setPx(px + 4, cy + 1, colTip);
          } else if (motif === 'sand') {
            // 像素斜向沙丘波纹与飞沙
            for (let s = -2; s <= 2; s++) setPx(px + s, cy + (s > 0 ? 1 : 0), s === 0 ? colTip : colAcc);
          } else if (motif === 'ice') {
            // 像素菱形冰晶/雪花
            setPx(px, cy - 2, colTip);
            setPx(px - 2, cy, colTip);
            setPx(px, cy, colTip);
            setPx(px + 2, cy, colTip);
            setPx(px, cy + 2, colTip);
            setPx(px - 1, cy, colAcc);
            setPx(px + 1, cy, colAcc);
            setPx(px, cy - 1, colAcc);
            setPx(px, cy + 1, colAcc);
          } else if (motif === 'swamp') {
            // 像素荧光毒沼气泡
            setPx(px, cy - 1, colTip);
            setPx(px - 1, cy, colAcc);
            setPx(px + 1, cy, colAcc);
            setPx(px, cy + 1, colAcc);
          } else {
            // 液态星光：像素十字星芒
            setPx(px, cy, colTip);
            setPx(px - 1, cy, colAcc);
            setPx(px + 1, cy, colAcc);
            setPx(px, cy - 1, colAcc);
            setPx(px, cy + 1, colAcc);
            setPx(px + 5, cy - 2, colTip);
          }
        }

        // 前锋前方飞溅的 2 颗像素水珠/火星/叶屑，增强动态冲刷感
        if (leftEdge > 6 && leftEdge < WIPE_W - 2) {
          setPx(leftEdge - 4, y0 + 2 + (lane % 5), colTip);
          setPx(leftEdge - 7, y0 + 6 - (lane % 4), colAcc);
        }
      }

      ctx.putImageData(imgData, 0, 0);
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [runId, medium]);

  if (runId <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      width={WIPE_W}
      height={WIPE_H}
      aria-hidden="true"
      className="pixel-canvas pointer-events-none absolute inset-0 z-40 h-full w-full"
    />
  );
}
