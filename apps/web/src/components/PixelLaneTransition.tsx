'use client';

import React from 'react';
import type { MediumType } from '@lingyu/engine';

// 14 条泳道的错落发车顺序（非死板线性阶梯，还原《崩坏：星穹铁道》小游戏特有的节奏错落感！）
const STAGGER_ORDER = [3, 9, 1, 12, 6, 0, 10, 4, 13, 7, 2, 11, 5, 8] as const;

// 8 种生态介质专属 3 阶像素色板：[主体深色, 主体亮色, 前端高光像素齿]
const BIOME_LANE_PALETTES: Record<MediumType, [string, string, string]> = {
  lava: ['#2e242c', '#e85b22', '#ffe07a'],
  water: ['#1d5673', '#3b95b5', '#d6f4ff'],
  coast: ['#2c7a96', '#6ca868', '#f2dca4'],
  sand: ['#9e7442', '#d9ad68', '#fff0c4'],
  land: ['#3d6b34', '#6fa04e', '#c8e88c'],
  swamp: ['#322245', '#67408a', '#9dff6b'],
  ice: ['#4c89a6', '#8ecce0', '#eefaff'],
  starlight: ['#1b234a', '#485cb8', '#d2e2ff'],
};

interface PixelLaneTransitionProps {
  /** 每次触发转场递增的 key；0 表示未激活 */
  runId: number;
  medium: MediumType;
}

export function PixelLaneTransition({ runId, medium }: PixelLaneTransitionProps) {
  if (runId <= 0) return null;
  const [darkCol, midCol, tipCol] = BIOME_LANE_PALETTES[medium];

  return (
    <div
      key={runId}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 flex flex-col overflow-hidden"
    >
      {STAGGER_ORDER.map((orderRank, laneIdx) => {
        const delayMs = orderRank * 10; // 0ms ~ 130ms 错落延迟，415ms 时全部 14 泳道 100% 遮盖切屏
        const bodyBg = laneIdx % 2 === 0 ? midCol : darkCol;
        const tipWidth = laneIdx % 3 === 0 ? 22 : laneIdx % 3 === 1 ? 14 : 28;
        const tailWidth = laneIdx % 2 === 0 ? 14 : 22;

        return (
          <div key={laneIdx} className="relative flex-1 overflow-hidden">
            <div
              className="pixel-lane-rtl absolute inset-0 flex items-stretch"
              style={{ animationDelay: `${delayMs}ms` }}
            >
              {/* 左侧前端像素高光齿（先扫过屏幕的像素边缘） */}
              <div style={{ width: tipWidth, backgroundColor: tipCol }} className="shrink-0" />
              {/* 泳道主体像素带 */}
              <div style={{ backgroundColor: bodyBg }} className="flex-1" />
              {/* 右侧尾端像素收口齿 */}
              <div style={{ width: tailWidth, backgroundColor: tipCol, opacity: 0.7 }} className="shrink-0" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
