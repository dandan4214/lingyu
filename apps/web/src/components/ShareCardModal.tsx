'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  buildSharedPlanetUrl,
  buildTileBlueprint,
  generatePlanet,
  generatePlanetEpilogue,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type DailyNoteEntry,
  type MediumType,
  type PlanetTheme,
  type SharedPlanetPayload,
} from '@lingyu/engine';
import { drawRobotSprite2D } from '@/renderer/companionRobot';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { PixelIcon } from '@/components/PixelIcons';
import { trackEvent } from '@/lib/analytics';

export interface ShareCardProps {
  open: boolean;
  onClose: () => void;
  planetNumber: number;
  planetSeed: string;
  planetName: string;
  theme?: PlanetTheme;
  litDays: number;
  todayTokens: number;
  totalTokens: number;
  peakDayTokens?: number;
  tierLabel: string;
  landmarkName: string;
  medium: MediumType;
  ambience: AmbienceType;
  /** 30 天点亮状态数组（可选，用于绘制 RPG 分格能量槽） */
  litFlags?: boolean[];
  /** 各地貌数量分布（可选，用于结语生成） */
  mediumCounts?: Partial<Record<MediumType, number>>;
  /** 是否包含手动录入数据（真实模式透明标注） */
  hasManualEntries?: boolean;
  /** 本颗星球各已点亮地皮的每日一句话记录（用于自动生成卡片总结） */
  dailyNotes?: DailyNoteEntry[];
  /** 当前选中地皮的一句话记录（单日视角补充展示） */
  currentTileNote?: string | null;
  /** 纯前端编码的可点击 3D 星球分享链接（零后端直达 /share#p=...） */
  shareUrl?: string;
  /** 可选完整分享载荷（用于根据隐私开关动态重编含 hideMetrics 的 3D 分享链接） */
  sharePayload?: SharedPlanetPayload;
  /** 可选分享域名 origin */
  shareOrigin?: string;
  /** 实时画布（星球或今日地皮）引用，用于高清晰度无损合成海报 */
  sourceCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const MEDIUM_CN: Record<MediumType, string> = {
  land: '陆地',
  water: '深海',
  coast: '滨海',
  sand: '流沙',
  lava: '熔岩',
  swamp: '毒沼',
  ice: '冰海',
  starlight: '星海',
};

interface ThemePalette {
  nebulaRgb: [number, number, number];
  badgeBgDark: string;
  badgeTextDark: string;
  badgeBgLight: string;
  badgeTextLight: string;
  barDark: string;
  barHiDark: string;
  barLight: string;
  barHiLight: string;
}

/** 8 大母题对应的 16-bit 星云抖动色调与地貌徽章/RPG 槽配色 */
const THEME_PALETTES: Record<PlanetTheme, ThemePalette> = {
  terran: {
    nebulaRgb: [56, 152, 114],
    badgeBgDark: '#235e46',
    badgeTextDark: '#bff5d6',
    badgeBgLight: '#2f7a56',
    badgeTextLight: '#f8f5ea',
    barDark: '#52d68a',
    barHiDark: '#b8ffd6',
    barLight: '#368c5e',
    barHiLight: '#7ce0a8',
  },
  archipelago: {
    nebulaRgb: [52, 138, 210],
    badgeBgDark: '#1c4d78',
    badgeTextDark: '#bae8ff',
    badgeBgLight: '#2b6a9e',
    badgeTextLight: '#f8f5ea',
    barDark: '#56d2ff',
    barHiDark: '#c4f2ff',
    barLight: '#2c78b3',
    barHiLight: '#7cc7ff',
  },
  desert_oasis: {
    nebulaRgb: [204, 138, 56],
    badgeBgDark: '#6b471e',
    badgeTextDark: '#ffe2ad',
    badgeBgLight: '#b37426',
    badgeTextLight: '#fffaf0',
    barDark: '#f2b84b',
    barHiDark: '#ffeaad',
    barLight: '#c48126',
    barHiLight: '#f5c76e',
  },
  frost_tundra: {
    nebulaRgb: [96, 174, 218],
    badgeBgDark: '#275373',
    badgeTextDark: '#d8f3ff',
    badgeBgLight: '#497ea3',
    badgeTextLight: '#f8f5ea',
    barDark: '#7ee0ff',
    barHiDark: '#dcf7ff',
    barLight: '#4b8db8',
    barHiLight: '#9bd8ff',
  },
  volcanic: {
    nebulaRgb: [206, 86, 58],
    badgeBgDark: '#6e281d',
    badgeTextDark: '#ffd0bf',
    badgeBgLight: '#b34832',
    badgeTextLight: '#fff8f2',
    barDark: '#ff8a5c',
    barHiDark: '#ffd2b8',
    barLight: '#c95638',
    barHiLight: '#ff9d7a',
  },
  ice_fire: {
    nebulaRgb: [158, 96, 168],
    badgeBgDark: '#542f5e',
    badgeTextDark: '#f0d4ff',
    badgeBgLight: '#854e91',
    badgeTextLight: '#fff8fc',
    barDark: '#eb9e6c',
    barHiDark: '#ffe0c2',
    barLight: '#9c5a8f',
    barHiLight: '#d999cc',
  },
  toxic_mire: {
    nebulaRgb: [128, 98, 198],
    badgeBgDark: '#43306e',
    badgeTextDark: '#dfd1ff',
    badgeBgLight: '#6b529e',
    badgeTextLight: '#f9f5ff',
    barDark: '#a58cff',
    barHiDark: '#dfd6ff',
    barLight: '#765cb3',
    barHiLight: '#b8a3eb',
  },
  astral_sea: {
    nebulaRgb: [92, 118, 224],
    badgeBgDark: '#2a397a',
    badgeTextDark: '#d4e2ff',
    badgeBgLight: '#4458a6',
    badgeTextLight: '#f7f8ff',
    barDark: '#f2c85b',
    barHiDark: '#fff0b8',
    barLight: '#4e65ba',
    barHiLight: '#96aef5',
  },
};

const EDITORIAL_FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
const WORDMARK_FONT = '"Silkscreen", system-ui, sans-serif';

/** 4×4 Bayer 抖动阈值矩阵（16-bit 复古主机像素渐变核心） */
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** 确定性伪随机（用于稳定生成星尘点与抖动纹理） */
function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 绘制 4 芒微像素星芒（16-bit 十字星芒） */
function drawTinyPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  unit = 2,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const r = Math.max(1, Math.round(radius));
  ctx.fillStyle = color;
  ctx.fillRect(x, y - r * unit, unit, (r * 2 + 1) * unit);
  ctx.fillRect(x - r * unit, y, (r * 2 + 1) * unit, unit);
  if (r >= 2) {
    ctx.fillRect(x - unit, y - unit, unit * 3, unit * 3);
  }
}

/** 绘制极小十字像素螺丝钉（四角卡带固定螺丝） */
function drawPixelScrew(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isDark: boolean,
) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  ctx.fillStyle = isDark ? '#090e1c' : '#9c8f78';
  ctx.fillRect(sx + 2, sy, 6, 10);
  ctx.fillRect(sx, sy + 2, 10, 6);
  ctx.fillStyle = isDark ? '#2c3d63' : '#ded3bc';
  ctx.fillRect(sx + 2, sy + 2, 6, 6);
  ctx.fillStyle = isDark ? '#0e1629' : '#6e614e';
  ctx.fillRect(sx + 4, sy + 2, 2, 6);
  ctx.fillRect(sx + 2, sy + 4, 6, 2);
}

/** 绘制实体 16-bit 复古主机卡带外壳（顶部防滑凹槽 + 指示灯/SNES四色圆点 + 四角螺丝 + 2px 明暗斜边） */
function drawCartridgeShell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  isDark: boolean,
  planetCode: string,
  isWide: boolean,
) {
  const pad = 14;
  const x = pad;
  const y = pad;
  const w = W - pad * 2;
  const h = H - pad * 2;
  const headerH = isWide ? 54 : 62;

  // 外缘底色
  ctx.fillStyle = isDark ? '#070a14' : '#d8ceb9';
  ctx.fillRect(0, 0, W, H);

  // 卡带主体阴影与 2px 像素黑/深棕外轮廓（四角 4px 像素切角）
  const borderCol = isDark ? '#050810' : '#2c2520';
  const shellBg = isDark ? '#18233b' : '#efe7d5';
  const hiCol = isDark ? '#324875' : '#fdfaf2';
  const shCol = isDark ? '#0c1222' : '#cfc2a6';

  ctx.fillStyle = borderCol;
  ctx.fillRect(x + 4, y, w - 8, h);
  ctx.fillRect(x, y + 4, w, h - 8);
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

  // 外壳主色填充
  ctx.fillStyle = shellBg;
  ctx.fillRect(x + 4, y + 2, w - 8, h - 4);
  ctx.fillRect(x + 2, y + 4, w - 4, h - 8);

  // 2px 立体明暗斜边高光（左上亮、右下暗）
  ctx.fillStyle = hiCol;
  ctx.fillRect(x + 4, y + 2, w - 8, 2);
  ctx.fillRect(x + 2, y + 4, 2, h - 8);
  ctx.fillStyle = shCol;
  ctx.fillRect(x + 4, y + h - 4, w - 8, 2);
  ctx.fillRect(x + w - 4, y + 4, 2, h - 8);

  // 四角极小十字像素螺丝钉
  drawPixelScrew(ctx, x + 12, y + 12, isDark);
  drawPixelScrew(ctx, x + w - 22, y + 12, isDark);
  drawPixelScrew(ctx, x + 12, y + h - 22, isDark);
  drawPixelScrew(ctx, x + w - 22, y + h - 22, isDark);

  // 顶栏分割细凹槽
  const divY = y + headerH;
  ctx.fillStyle = isDark ? '#0b1020' : '#c4b69b';
  ctx.fillRect(x + 22, divY, w - 44, 2);
  ctx.fillStyle = isDark ? '#2a3c63' : '#fbf7ec';
  ctx.fillRect(x + 22, divY + 2, w - 44, 2);

  // 顶部中央复古防滑凹槽（3 条 2px 像素横棱）
  const grooveW = isWide ? 360 : 210;
  const grooveX = Math.round(W / 2 - grooveW / 2);
  const grooveStartY = y + Math.round((headerH - 22) / 2);
  for (let i = 0; i < 3; i++) {
    const gy = grooveStartY + i * 8;
    ctx.fillStyle = isDark ? '#0b1020' : '#c6b89d';
    ctx.fillRect(grooveX, gy, grooveW, 3);
    ctx.fillStyle = isDark ? '#2c406b' : '#fcf8ee';
    ctx.fillRect(grooveX, gy + 3, grooveW, 2);
  }

  // 顶部左侧：LINGYU 像素铭牌 + 星球编号
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#f4e8ca' : '#2c2520';
  ctx.font = `700 17px ${WORDMARK_FONT}`;
  ctx.fillText('LINGYU', x + 36, y + Math.round(headerH * 0.62));

  const codeX = x + 132;
  const codeY = y + Math.round((headerH - 22) / 2);
  ctx.fillStyle = isDark ? '#0d1426' : '#e0d5be';
  ctx.fillRect(codeX, codeY, 74, 22);
  ctx.strokeStyle = isDark ? '#324875' : '#9c8e74';
  ctx.lineWidth = 2;
  ctx.strokeRect(codeX + 1, codeY + 1, 72, 20);
  ctx.fillStyle = isDark ? '#9ec0f5' : '#574a3c';
  ctx.font = `700 11px ${WORDMARK_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(planetCode, codeX + 37, codeY + 15);
  ctx.textAlign = 'left';

  // 顶部右侧：星海街机版（霓虹青+暖金像素指示灯） / 暖米掌机版（SNES 红黄绿蓝四色微缩像素圆点）
  if (isDark) {
    const ledY = y + Math.round(headerH / 2) - 5;
    const led2X = x + w - 50;
    const led1X = led2X - 22;

    // 霓虹青指示灯（含微光）
    const g1 = ctx.createRadialGradient(led1X + 5, ledY + 5, 1, led1X + 5, ledY + 5, 16);
    g1.addColorStop(0, 'rgba(94, 231, 255, 0.55)');
    g1.addColorStop(1, 'rgba(94, 231, 255, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(led1X - 12, ledY - 12, 34, 34);

    ctx.fillStyle = '#060a14';
    ctx.fillRect(led1X - 2, ledY - 2, 14, 14);
    ctx.fillStyle = '#5ee7ff';
    ctx.fillRect(led1X, ledY, 10, 10);
    ctx.fillStyle = '#d9fbff';
    ctx.fillRect(led1X + 2, ledY + 2, 3, 3);

    // 暖金指示灯（含微光）
    const g2 = ctx.createRadialGradient(led2X + 5, ledY + 5, 1, led2X + 5, ledY + 5, 16);
    g2.addColorStop(0, 'rgba(245, 200, 92, 0.52)');
    g2.addColorStop(1, 'rgba(245, 200, 92, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(led2X - 12, ledY - 12, 34, 34);

    ctx.fillStyle = '#060a14';
    ctx.fillRect(led2X - 2, ledY - 2, 14, 14);
    ctx.fillStyle = '#f5c85c';
    ctx.fillRect(led2X, ledY, 10, 10);
    ctx.fillStyle = '#fff5cc';
    ctx.fillRect(led2X + 2, ledY + 2, 3, 3);

    ctx.fillStyle = '#7f98c7';
    ctx.font = `700 10px ${WORDMARK_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('16-BIT', led1X - 12, y + Math.round(headerH * 0.6));
    ctx.textAlign = 'left';
  } else {
    // 经典 SNES 红 / 黄 / 绿 / 蓝四色微缩像素圆点装饰
    const snesCols = [
      { fill: '#d94e4e', hi: '#ff9e9e' },
      { fill: '#e6b333', hi: '#ffea99' },
      { fill: '#46a05a', hi: '#9be8ad' },
      { fill: '#4578c8', hi: '#9ec4ff' },
    ];
    const dotSize = 12;
    const gap = 8;
    const startX = x + w - 38 - (snesCols.length * dotSize + (snesCols.length - 1) * gap);
    const dotY = y + Math.round((headerH - dotSize) / 2);

    snesCols.forEach((col, i) => {
      const dx = startX + i * (dotSize + gap);
      // 1px 像素圆角暗边
      ctx.fillStyle = '#2c2520';
      ctx.fillRect(dx + 2, dotY, dotSize - 4, dotSize);
      ctx.fillRect(dx, dotY + 2, dotSize, dotSize - 4);
      // 饱和 SNES 按键色
      ctx.fillStyle = col.fill;
      ctx.fillRect(dx + 2, dotY + 2, dotSize - 4, dotSize - 4);
      // 左上高光点
      ctx.fillStyle = col.hi;
      ctx.fillRect(dx + 3, dotY + 3, 2, 2);
    });
  }
}

/** 绘制 16-bit Bayer 矩阵像素抖动星云背景（星海街机版） */
function drawBayerNebulaStage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cx: number,
  cy: number,
  nebulaRgb: [number, number, number],
  seed: string,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // 深空底色
  ctx.fillStyle = '#090e1f';
  ctx.fillRect(x, y, w, h);

  // 4px 像素块 Bayer 有序抖动星云（纯正 16-bit 主机美术颗粒感）
  const step = 4;
  const maxR = Math.max(w, h) * 0.62;
  const [nr, ng, nb] = nebulaRgb;

  const colBand1 = '#101b38';
  const colBand2 = `rgb(${Math.round(nr * 0.42 + 18)}, ${Math.round(ng * 0.42 + 26)}, ${Math.round(nb * 0.48 + 52)})`;
  const colBand3 = `rgb(${Math.round(nr * 0.72 + 24)}, ${Math.round(ng * 0.72 + 28)}, ${Math.round(nb * 0.78 + 40)})`;

  for (let py = y; py < y + h; py += step) {
    const by = ((py - y) / step) & 3;
    for (let px = x; px < x + w; px += step) {
      const bx = ((px - x) / step) & 3;
      const threshold = (BAYER_4X4[by]![bx]! + 0.5) / 16;

      // 稍微倾斜的椭圆星云场
      const dx = (px - cx) / maxR;
      const dy = (py - cy) / (maxR * 0.86);
      const dist = Math.sqrt(dx * dx + dy * dy);
      const intensity = Math.max(0, 1 - dist * 1.12);

      // 底部微弱地平线辉光
      const horizonBoost = Math.max(0, (py - (y + h * 0.72)) / (h * 0.32)) * 0.22;
      const v = Math.min(1, intensity + horizonBoost);

      if (v > 0.64) {
        ctx.fillStyle = (v - 0.64) / 0.36 > threshold ? colBand3 : colBand2;
        ctx.fillRect(px, py, step, step);
      } else if (v > 0.3) {
        ctx.fillStyle = (v - 0.3) / 0.34 > threshold ? colBand2 : colBand1;
        ctx.fillRect(px, py, step, step);
      } else if (v > 0.08) {
        if ((v - 0.08) / 0.22 > threshold) {
          ctx.fillStyle = colBand1;
          ctx.fillRect(px, py, step, step);
        }
      }
    }
  }

  // 细轨道像素圆弧
  ctx.strokeStyle = 'rgba(235, 212, 160, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(w, h) * 0.4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.min(w, h) * 0.48, Math.min(w, h) * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 闪烁像素星点与十字星芒
  const rng = createSeededRng(`${seed}-arcade-stars-${w}x${h}`);
  for (let i = 0; i < 68; i++) {
    const sx = x + 16 + Math.floor(rng() * (w - 32));
    const sy = y + 16 + Math.floor(rng() * (h - 32));
    const bright = rng();
    if (bright > 0.88) {
      drawTinyPixelStar(ctx, sx, sy, 2, bright > 0.94 ? '#ffe9a3' : '#9eeeff', 2);
    } else if (bright > 0.56) {
      ctx.fillStyle = bright > 0.74 ? 'rgba(255, 232, 166, 0.75)' : 'rgba(180, 220, 255, 0.65)';
      ctx.fillRect(sx, sy, 2, 2);
    } else {
      ctx.fillStyle = 'rgba(165, 195, 240, 0.38)';
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  ctx.restore();
}

/** 绘制暖米掌机版主画面背景（温润像素细纹画布 + 暖金星芒 + 深空像素星窗） */
function drawSnesWarmStage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cx: number,
  cy: number,
  windowR: number,
  nebulaRgb: [number, number, number],
  seed: string,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // 温润暖米底布
  ctx.fillStyle = '#faf5e8';
  ctx.fillRect(x, y, w, h);

  // 顶部与底部细腻 4px Bayer 暖金像素抖动边带
  const step = 4;
  for (let py = y; py < y + h; py += step) {
    const by = ((py - y) / step) & 3;
    const edgeFactor = Math.max(
      0,
      1 - Math.min(py - y, y + h - py) / (h * 0.24),
    );
    if (edgeFactor <= 0.02) continue;
    for (let px = x; px < x + w; px += step) {
      const bx = ((px - x) / step) & 3;
      const threshold = (BAYER_4X4[by]![bx]! + 0.5) / 16;
      if (edgeFactor * 0.65 > threshold) {
        ctx.fillStyle = '#f0e5ce';
        ctx.fillRect(px, py, step, step);
      }
    }
  }

  // 极轻像素细网格纸纹
  ctx.fillStyle = 'rgba(156, 138, 108, 0.08)';
  for (let py = y + 8; py < y + h; py += 16) {
    for (let px = x + 8; px < x + w; px += 16) {
      ctx.fillRect(px, py, 2, 2);
    }
  }

  // 暖米纸面上的暖金十字星芒点缀
  const rng = createSeededRng(`${seed}-snes-gold-${w}x${h}`);
  for (let i = 0; i < 24; i++) {
    const sx = x + 22 + Math.floor(rng() * (w - 44));
    const sy = y + 22 + Math.floor(rng() * (h - 44));
    const d = Math.hypot(sx - cx, sy - cy);
    if (d < windowR + 24) continue;
    if (rng() > 0.55) {
      drawTinyPixelStar(ctx, sx, sy, 2, 'rgba(204, 152, 64, 0.72)', 2);
    } else {
      ctx.fillStyle = 'rgba(196, 150, 74, 0.45)';
      ctx.fillRect(sx, sy, 3, 3);
    }
  }

  // 外层轻轨道环
  ctx.strokeStyle = 'rgba(176, 146, 100, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, windowR + 18, 0, Math.PI * 2);
  ctx.stroke();

  // 中央深空圆形像素星窗（让明亮像素星球在暖米卡带上依然锐利闪耀）
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, windowR, 0, Math.PI * 2);
  ctx.clip();
  drawBayerNebulaStage(
    ctx,
    Math.floor(cx - windowR),
    Math.floor(cy - windowR),
    Math.ceil(windowR * 2),
    Math.ceil(windowR * 2),
    cx,
    cy,
    nebulaRgb,
    `${seed}-snes-win`,
  );
  ctx.restore();

  // 星窗双层复古像素金边
  ctx.strokeStyle = '#2c2520';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, windowR + 1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, windowR + 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/** 绘制左下角近景彩蛋：极简像素小星台 + 灵屿真实像素小机器人挥手仰望 */
function drawRobotCameo(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  scale: number,
  isDark: boolean,
) {
  const ax = Math.round(anchorX);
  const ay = Math.round(anchorY);
  const ledgeW = scale >= 5 ? 104 : 84;
  const ledgeX = Math.round(ax - ledgeW / 2);

  // 极简 2 阶悬浮像素小星台
  ctx.fillStyle = isDark ? '#060a14' : '#2c2520';
  ctx.fillRect(ledgeX + 4, ay, ledgeW - 8, 14);
  ctx.fillRect(ledgeX, ay + 2, ledgeW, 8);
  ctx.fillRect(ledgeX + 12, ay + 12, ledgeW - 24, 6);

  ctx.fillStyle = isDark ? '#2d416b' : '#ded2b8';
  ctx.fillRect(ledgeX + 4, ay + 2, ledgeW - 8, 4);
  ctx.fillStyle = isDark ? '#5878b5' : '#faf5e8';
  ctx.fillRect(ledgeX + 6, ay + 2, ledgeW - 12, 2);
  ctx.fillStyle = isDark ? '#1a2745' : '#b8aa8f';
  ctx.fillRect(ledgeX + 14, ay + 10, ledgeW - 28, 4);

  // 小机器人脚底影子
  ctx.fillStyle = isDark ? 'rgba(4, 8, 16, 0.55)' : 'rgba(44, 37, 32, 0.24)';
  ctx.fillRect(ax - 18, ay + 2, 36, 4);

  // 灵屿同源像素小机器人（开心挥手帧 row=4, frame=0）
  drawRobotSprite2D(ctx, 4, 0, ax, ay + 2, scale, {
    outlineColor: isDark ? '#060a14' : '#2c2520',
    emissiveGlow: isDark,
  });

  // 天线右上飘一颗小像素爱心/星芒
  const hx = ax + Math.round(scale * 5.2);
  const hy = ay - Math.round(scale * 13.8);
  const u = Math.max(2, Math.floor(scale * 0.5));
  ctx.fillStyle = isDark ? '#ffe47a' : '#e07a5f';
  ctx.fillRect(hx, hy, u, u);
  ctx.fillRect(hx + u * 2, hy, u, u);
  ctx.fillRect(hx - u, hy + u, u * 5, u);
  ctx.fillRect(hx, hy + u * 2, u * 3, u);
  ctx.fillRect(hx + u, hy + u * 3, u, u);
}

/** 绘制单个经典 JRPG 双线像素对话框数据区（绝不画 3 格 Excel 表格！） */
function drawJrpgDialogBox(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    isDark: boolean;
    planetName: string;
    themeLabel: string;
    litDays: number;
    flags: boolean[];
    statusLine: string;
    quoteText: string;
    themePal: ThemePalette;
  },
) {
  const { x, y, w, h, isDark, planetName, themeLabel, litDays, flags, statusLine, quoteText, themePal } = opts;

  // 外层硬边投影
  ctx.fillStyle = isDark ? 'rgba(3, 6, 14, 0.72)' : 'rgba(44, 37, 32, 0.22)';
  ctx.fillRect(x + 4, y + 4, w, h);

  // 外边框（像素切角）
  const outerBorder = isDark ? '#060a14' : '#2c2520';
  const boxFill = isDark ? '#0d1529' : '#fcf8ee';
  const innerLine = isDark ? '#6a89c7' : '#bfa982';
  const cornerGem = isDark ? '#f2c85b' : '#2c2520';

  ctx.fillStyle = outerBorder;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x, y + 2, w, h - 4);

  ctx.fillStyle = boxFill;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

  // JRPG 经典双线内框
  ctx.strokeStyle = innerLine;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);

  // 四角极简像素菱角饰点
  ctx.fillStyle = cornerGem;
  ctx.fillRect(x + 6, y + 6, 5, 5);
  ctx.fillRect(x + w - 11, y + 6, 5, 5);
  ctx.fillRect(x + 6, y + h - 11, 5, 5);
  ctx.fillRect(x + w - 11, y + h - 11, 5, 5);

  const padX = 28;
  const innerX = x + padX;
  const innerW = w - padX * 2;

  // 1) 顶部一行：大号星名 + 右侧地貌色像素小徽章
  ctx.font = `700 15px ${EDITORIAL_FONT}`;
  const badgeTextW = Math.ceil(ctx.measureText(themeLabel).width);
  const badgeW = badgeTextW + 24;
  const badgeH = 30;
  const badgeX = innerX + innerW - badgeW;
  const badgeY = y + 26;

  // 像素徽章
  ctx.fillStyle = outerBorder;
  ctx.fillRect(badgeX + 2, badgeY, badgeW - 4, badgeH);
  ctx.fillRect(badgeX, badgeY + 2, badgeW, badgeH - 4);
  ctx.fillStyle = isDark ? themePal.badgeBgDark : themePal.badgeBgLight;
  ctx.fillRect(badgeX + 2, badgeY + 2, badgeW - 4, badgeH - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(badgeX + 4, badgeY + 3, badgeW - 8, 2);

  ctx.fillStyle = isDark ? themePal.badgeTextDark : themePal.badgeTextLight;
  ctx.textAlign = 'center';
  ctx.font = `700 14px ${EDITORIAL_FONT}`;
  ctx.fillText(themeLabel, badgeX + badgeW / 2, badgeY + 20);

  // 大号星名
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#f8f2e2' : '#241d18';
  const titleFontSize = w < 560 ? 34 : 38;
  ctx.font = `700 ${titleFontSize}px ${EDITORIAL_FONT}`;
  ctx.fillText(planetName, innerX, y + 54, innerW - badgeW - 18);

  // 2) 复古 RPG 能量/经验分格槽（30 格点亮进度 + 右侧 x/30 天）
  const barY = y + 78;
  const dayLabel = `${litDays}/30 天`;
  ctx.font = `700 15px ${EDITORIAL_FONT}`;
  const dayLabelW = Math.ceil(ctx.measureText(dayLabel).width) + 12;
  const barW = innerW - dayLabelW - 8;
  const barH = 20;

  // RPG 槽外框
  ctx.fillStyle = outerBorder;
  ctx.fillRect(innerX, barY, barW, barH);
  ctx.fillStyle = isDark ? '#070c18' : '#e3d8c1';
  ctx.fillRect(innerX + 2, barY + 2, barW - 4, barH - 4);

  const cellGap = 2;
  const totalInnerBar = barW - 8;
  const cellW = Math.max(4, Math.floor((totalInnerBar - cellGap * 29) / 30));
  const usedW = cellW * 30 + cellGap * 29;
  const cellStartX = innerX + 4 + Math.floor((totalInnerBar - usedW) / 2);

  for (let i = 0; i < 30; i++) {
    const cx = cellStartX + i * (cellW + cellGap);
    const lit = Boolean(flags[i]);
    if (lit) {
      ctx.fillStyle = isDark ? themePal.barDark : themePal.barLight;
      ctx.fillRect(cx, barY + 4, cellW, barH - 8);
      ctx.fillStyle = isDark ? themePal.barHiDark : themePal.barHiLight;
      ctx.fillRect(cx, barY + 4, cellW, 3);
    } else {
      ctx.fillStyle = isDark ? '#1a2745' : '#cfc2a6';
      ctx.fillRect(cx, barY + 5, cellW, barH - 10);
    }
  }

  ctx.fillStyle = isDark ? '#f2c85b' : '#2c2520';
  ctx.font = `700 15px ${EDITORIAL_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(dayLabel, innerX + innerW, barY + 15);
  ctx.textAlign = 'left';

  // 3) 关键状态行：L4 繁茂 · 海龟碧蓝湾（关闭隐私模式时展示有效 Token）
  ctx.fillStyle = isDark ? '#b8cceb' : '#574a3c';
  ctx.font = `600 17px ${EDITORIAL_FONT}`;
  ctx.fillText(statusLine, innerX, barY + 48, innerW);

  // 像素虚线分割
  const sepY = barY + 66;
  ctx.fillStyle = isDark ? 'rgba(130, 162, 224, 0.34)' : 'rgba(156, 136, 104, 0.45)';
  for (let dx = innerX; dx < innerX + innerW - 4; dx += 8) {
    ctx.fillRect(dx, sepY, 4, 2);
  }

  // 4) 温暖的每日一句话 / 金句（配 JRPG 像素三角光标）
  const quoteY = sepY + 30;
  // 像素 ▶ 光标
  ctx.fillStyle = isDark ? '#f2c85b' : '#c46a2b';
  ctx.fillRect(innerX, quoteY - 12, 3, 12);
  ctx.fillRect(innerX + 3, quoteY - 10, 3, 8);
  ctx.fillRect(innerX + 6, quoteY - 8, 3, 4);

  ctx.fillStyle = isDark ? '#e8eef8' : '#3a3026';
  ctx.font = `400 17px ${EDITORIAL_FONT}`;
  const qLines = wrapTextLines(ctx, quoteText, innerW - 22, 2);
  qLines.forEach((line, idx) => {
    ctx.fillText(line, innerX + 18, quoteY + idx * 26);
  });

  // 右下角极简 JRPG 翻页小三角 ▼
  const tx = x + w - 28;
  const ty = y + h - 22;
  ctx.fillStyle = isDark ? '#f2c85b' : '#b87628';
  ctx.fillRect(tx, ty, 10, 2);
  ctx.fillRect(tx + 2, ty + 2, 6, 2);
  ctx.fillRect(tx + 4, ty + 4, 2, 2);
}

/** 绘制小巧精致的像素框二维码（110×110px，100% 锐利可扫码） */
function drawCartridgeQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  isDark: boolean,
) {
  const pad = 6;
  ctx.fillStyle = isDark ? '#060a14' : '#2c2520';
  ctx.fillRect(x - 2, y - 2, boxSize + 4, boxSize + 4);
  ctx.fillStyle = '#fbf8f1';
  ctx.fillRect(x, y, boxSize, boxSize);

  const fg = '#151c2e';
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'L' });
    const count = qr.modules.size;
    const inner = boxSize - pad * 2;
    const intCell = Math.floor(inner / count);
    ctx.fillStyle = fg;
    if (intCell >= 2) {
      const drawSize = intCell * count;
      const ox = x + Math.floor((boxSize - drawSize) / 2);
      const oy = y + Math.floor((boxSize - drawSize) / 2);
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) {
            ctx.fillRect(ox + c * intCell, oy + r * intCell, intCell, intCell);
          }
        }
      }
    } else {
      const cell = inner / count;
      const ox = x + pad;
      const oy = y + pad;
      for (let r = 0; r < count; r++) {
        const y0 = Math.floor(oy + r * cell);
        const y1 = Math.floor(oy + (r + 1) * cell);
        const rh = Math.max(1, y1 - y0);
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) {
            const x0 = Math.floor(ox + c * cell);
            const x1 = Math.floor(ox + (c + 1) * cell);
            ctx.fillRect(x0, y0, Math.max(1, x1 - x0), rh);
          }
        }
      }
    }
  } catch {
    ctx.fillStyle = fg;
    ctx.font = `600 13px ${EDITORIAL_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('LINGYU', x + boxSize / 2, y + boxSize / 2 + 5);
    ctx.textAlign = 'left';
  }
}

/** 自然换行辅助（兼容中英文） */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const lines: string[] = [];
  let cur = '';
  for (const ch of clean) {
    const next = cur + ch;
    if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
      lines.push(cur);
      cur = ch;
      if (lines.length === maxLines - 1) break;
    } else {
      cur = next;
    }
  }
  if (cur) {
    if (lines.length === maxLines - 1) {
      const consumed = lines.join('').length;
      let rest = clean.slice(consumed);
      if (ctx.measureText(rest).width > maxWidth) {
        while (rest.length > 1 && ctx.measureText(`${rest}…`).width > maxWidth) {
          rest = rest.slice(0, -1);
        }
        rest = `${rest}…`;
      }
      lines.push(rest);
    } else {
      lines.push(cur);
    }
  }
  return lines.slice(0, maxLines);
}

function hasVisiblePixels(cv: HTMLCanvasElement): boolean {
  const ctx = cv.getContext('2d');
  if (!ctx || cv.width <= 0 || cv.height <= 0) return false;
  try {
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 3; i < data.length; i += 64) {
      if (data[i]! > 16) return true;
    }
  } catch {
    return true;
  }
  return false;
}

function isCanvasCornerTransparent(cv: HTMLCanvasElement): boolean {
  const ctx = cv.getContext('2d');
  if (!ctx || cv.width <= 0 || cv.height <= 0) return false;
  try {
    const topLeft = ctx.getImageData(0, 0, 1, 1).data[3] ?? 255;
    const topRight = ctx.getImageData(cv.width - 1, 0, 1, 1).data[3] ?? 255;
    return topLeft < 32 && topRight < 32;
  } catch {
    return false;
  }
}

/** 渲染 100% 透明底 3D 像素星球（零方框接缝，完美悬浮于 16-bit 星云舞台上） */
function renderTransparentPlanetCanvas(
  planetSeed: string,
  theme: PlanetTheme,
  flags: boolean[],
  sharePayload?: SharedPlanetPayload,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = PLANET_W;
  off.height = PLANET_H;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  const planet = generatePlanet(planetSeed, { themeOverride: theme });
  const payloadTiles = sharePayload?.tiles;
  const runtimeTiles: PlanetTileRuntime[] = planet.tiles.map((t, idx) => {
    const payloadTok = payloadTiles?.[idx]?.tokens;
    const lit = payloadTok !== undefined ? payloadTok > 0 : Boolean(flags[idx]);
    const tok = payloadTok !== undefined ? payloadTok : lit ? 360_000 : 0;
    const bp = buildTileBlueprint(t.seed, t.medium);
    const st = resolveTileState(bp, tok, t.revealOrder + 1, 'noon');
    const { thumb, miniature, miniatureAnchor, glowAnchors } = resolvePlanetTileVisual(st);
    return {
      index: idx,
      lit,
      tokens: st.tokens,
      heroSpecies: st.heroSpecies,
      phase: (idx * 0.7) % 6.28,
      thumb,
      miniature,
      miniatureAnchor,
      landmarks: glowAnchors,
    };
  });
  const renderer = new PlanetRenderer();
  const img = ctx.createImageData(PLANET_W, PLANET_H);
  renderer.renderFrame(ctx, img, planet, runtimeTiles, 0.55, 0.22, -1, -1, true, 1.2, true);
  return off;
}

/** 若 2.5D 地皮源画布本身为纯色不透明底，则从四边泛洪去底以无缝融入海报 */
function prepareTransparentSourceCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  if (w <= 0 || h <= 0) return src;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return src;
  octx.drawImage(src, 0, 0);

  let img: ImageData;
  try {
    img = octx.getImageData(0, 0, w, h);
  } catch {
    return src;
  }
  const data = img.data;
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
  const bgR = data[corners[0]!]!;
  const bgG = data[corners[0]! + 1]!;
  const bgB = data[corners[0]! + 2]!;
  const bgA = data[corners[0]! + 3]!;
  if (bgA < 220) return src;
  for (const idx of corners) {
    if (
      data[idx + 3]! < 220 ||
      Math.abs(data[idx]! - bgR) + Math.abs(data[idx + 1]! - bgG) + Math.abs(data[idx + 2]! - bgB) > 18
    ) {
      return src;
    }
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    const diff = Math.abs(data[i]! - bgR) + Math.abs(data[i + 1]! - bgG) + Math.abs(data[i + 2]! - bgB);
    if (diff <= 34) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++]!;
    const i = p * 4;
    data[i + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  octx.putImageData(img, 0, 0);
  return off;
}

export function ShareCardModal({
  open,
  onClose,
  planetNumber,
  planetSeed,
  planetName,
  theme = 'terran',
  litDays,
  totalTokens,
  peakDayTokens,
  tierLabel,
  landmarkName,
  medium,
  ambience,
  litFlags,
  mediumCounts,
  hasManualEntries = false,
  dailyNotes,
  currentTileNote,
  shareUrl,
  sharePayload,
  shareOrigin,
  sourceCanvasRef,
}: ShareCardProps) {
  const [tab, setTab] = useState<'poster' | 'wide' | 'badge'>('poster');
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>('dark');
  const [hideMetrics, setHideMetrics] = useState<boolean>(true);
  const [cardDataUrl, setCardDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<'md' | 'link' | 'url' | null>(null);
  const [fontsReady, setFontsReady] = useState(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    void document.fonts.load('700 16px "Silkscreen"').catch(() => []).then(() => {
      if (!cancelled) setFontsReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const epilogue = useMemo(
    () =>
      generatePlanetEpilogue({
        planetNumber,
        planetSeed,
        planetName,
        theme,
        dominantAmbience: ambience,
        litDays,
        totalTokens,
        peakDayTokens,
        mediumCounts,
        dailyNotes,
      }),
    [planetNumber, planetSeed, planetName, theme, ambience, litDays, totalTokens, peakDayTokens, mediumCounts, dailyNotes],
  );

  const effectiveShareUrl = useMemo(() => {
    if (sharePayload) {
      const origin = shareOrigin || 'https://lingyu.dandantv.site';
      return buildSharedPlanetUrl({ ...sharePayload, hideMetrics }, origin);
    }
    return shareUrl || 'https://lingyu.dandantv.site/share';
  }, [sharePayload, shareOrigin, hideMetrics, shareUrl]);

  const badgeUrl = useMemo(() => {
    const label = encodeURIComponent(`LINGYU #${String(planetNumber).padStart(2, '0')}`);
    const msg = hideMetrics
      ? encodeURIComponent(`${litDays}/30 DAYS · ${tierLabel}`)
      : encodeURIComponent(`${litDays}/30 DAYS · ${fmtTokens(totalTokens)} TOK`);
    return `https://img.shields.io/badge/${label}-${msg}-e89b2d?style=flat-square&labelColor=131b31`;
  }, [planetNumber, litDays, totalTokens, hideMetrics, tierLabel]);

  const readmeMarkdown = useMemo(() => {
    return [
      `<!-- 灵屿 · 2.5D 像素微缩星球典藏 -->`,
      `[![Lingyu Pixel Planet](${badgeUrl})](${effectiveShareUrl})`,
      `> **${planetName}** ${epilogue.headline} · 奇观：**${landmarkName || MEDIUM_CN[medium]}**（${tierLabel}）`,
      hideMetrics ? `> _已点亮 ${litDays}/30 天，正在持续生长中。_` : `> _${epilogue.body}_`,
    ].join('\n');
  }, [badgeUrl, effectiveShareUrl, planetName, epilogue, landmarkName, medium, tierLabel, hideMetrics, litDays]);

  // 绘制 16-bit 复古游戏卡带 × JRPG 像素典藏海报（竖版 900×1400 / 横版 1440×860 · 星海街机 / 暖米掌机）
  useEffect(() => {
    if (!open || tab === 'badge') return;
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const isDark = cardTheme === 'dark';
    const themePal = THEME_PALETTES[theme] ?? THEME_PALETTES.terran;
    const themeLabel = PLANET_THEME_LABELS[theme] ?? '生态星';
    const planetCode = planetNumber === 0 ? 'MEM.00' : `NO.${String(planetNumber).padStart(2, '0')}`;
    const flags =
      litFlags && litFlags.length === 30 ? litFlags : Array.from({ length: 30 }, (_, i) => i < litDays);

    const rawSrc = sourceCanvasRef.current;
    const isTileSource = Boolean(rawSrc && rawSrc.width > 0 && rawSrc.height > 0 && rawSrc.width !== rawSrc.height);
    let heroCanvas: HTMLCanvasElement | null = null;
    if (isTileSource && rawSrc && hasVisiblePixels(rawSrc)) {
      heroCanvas = prepareTransparentSourceCanvas(rawSrc);
    } else if (rawSrc && rawSrc.width > 0 && rawSrc.height > 0 && isCanvasCornerTransparent(rawSrc) && hasVisiblePixels(rawSrc)) {
      heroCanvas = rawSrc;
    } else {
      heroCanvas = renderTransparentPlanetCanvas(planetSeed, theme, flags, sharePayload);
    }

    const landmarkDisplay = landmarkName || MEDIUM_CN[medium];
    const safeTier = tierLabel || 'L1 初芽';
    const statusLine = hideMetrics
      ? `${safeTier}  ·  ${landmarkDisplay}`
      : `${safeTier}  ·  ${landmarkDisplay}  ·  ${fmtTokens(totalTokens)} Token`;

    const rawQuote =
      currentTileNote?.trim() ||
      epilogue.notesSummary?.summaryLine?.trim() ||
      '写下的每一行代码，都在长成一颗星球';
    const quoteText = rawQuote.replace(/^[「“"]|[」”"]$/g, '');
    const subCode = hasManualEntries ? `${planetCode} · ${planetSeed} · 含补录` : `${planetCode} · ${planetSeed}`;

    if (tab === 'poster') {
      // ========== 竖版 16-bit 游戏卡带海报：900 × 1400 ==========
      const W = 900;
      const H = 1400;
      cv.width = W;
      cv.height = H;

      drawCartridgeShell(ctx, W, H, isDark, planetCode, false);

      // 主画面凹槽窗口
      const artX = 46;
      const artY = 96;
      const artW = W - 92;
      const artH = 770;
      const stageCx = W / 2;
      const stageCy = artY + artH / 2 - 12;

      // 画面凹槽 2px 像素边框
      ctx.fillStyle = isDark ? '#060a14' : '#2c2520';
      ctx.fillRect(artX - 3, artY - 3, artW + 6, artH + 6);
      ctx.fillStyle = isDark ? '#2b3e66' : '#fbf7ec';
      ctx.fillRect(artX - 1, artY + artH + 3, artW + 4, 2);

      if (isDark) {
        drawBayerNebulaStage(ctx, artX, artY, artW, artH, stageCx, stageCy, themePal.nebulaRgb, planetSeed);
      } else {
        drawSnesWarmStage(ctx, artX, artY, artW, artH, stageCx, stageCy, 272, themePal.nebulaRgb, planetSeed);
      }

      // 中央超大、清晰锐利的 3D 像素星球（或 2.5D 地皮）
      if (heroCanvas && heroCanvas.width > 0 && heroCanvas.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxW = isTileSource ? 660 : 548;
        const maxH = isTileSource ? 520 : 548;
        const scale = Math.min(maxW / heroCanvas.width, maxH / heroCanvas.height);
        const dw = Math.round(heroCanvas.width * scale);
        const dh = Math.round(heroCanvas.height * scale);
        ctx.drawImage(
          heroCanvas,
          Math.round(stageCx - dw / 2),
          Math.round(stageCy - dh / 2),
          dw,
          dh,
        );
      }

      // 左下角近景灵魂彩蛋：灵屿真实像素小机器人站在极简小星台上挥手仰望
      drawRobotCameo(ctx, artX + 86, artY + artH - 40, 5, isDark);

      // 单个经典 JRPG 双线像素对话框数据区
      drawJrpgDialogBox(ctx, {
        x: 46,
        y: 890,
        w: W - 92,
        h: 256,
        isDark,
        planetName,
        themeLabel,
        litDays,
        flags,
        statusLine,
        quoteText,
        themePal,
      });

      // 底部防伪铭文与小巧二维码（110×110px）
      const qrSize = 110;
      const qrX = W - 54 - qrSize;
      const qrY = 1184;

      drawCartridgeQrCode(ctx, effectiveShareUrl, qrX, qrY, qrSize, isDark);

      ctx.textAlign = 'left';
      ctx.fillStyle = isDark ? '#f2e8cf' : '#2c2520';
      ctx.font = `600 18px ${EDITORIAL_FONT}`;
      ctx.fillText('扫码 360° 转动这颗像素星球', 54, 1226);

      ctx.fillStyle = isDark ? '#8ba4d0' : '#6e604f';
      ctx.font = `700 13px ${WORDMARK_FONT}`;
      ctx.fillText('LINGYU · 16-BIT STAR LOG', 54, 1258);

      ctx.fillStyle = isDark ? '#6f85b0' : '#857662';
      ctx.font = `500 14px ${EDITORIAL_FONT}`;
      ctx.fillText(subCode, 54, 1288);
    } else {
      // ========== 横版 16-bit 游戏卡带海报：1440 × 860 ==========
      const W = 1440;
      const H = 860;
      cv.width = W;
      cv.height = H;

      drawCartridgeShell(ctx, W, H, isDark, planetCode, true);

      // 左侧 54% 主画面凹槽窗口
      const artX = 46;
      const artY = 92;
      const artW = 746;
      const artH = H - 134;
      const stageCx = artX + artW / 2;
      const stageCy = artY + artH / 2 - 4;

      ctx.fillStyle = isDark ? '#060a14' : '#2c2520';
      ctx.fillRect(artX - 3, artY - 3, artW + 6, artH + 6);
      ctx.fillStyle = isDark ? '#2b3e66' : '#fbf7ec';
      ctx.fillRect(artX - 1, artY + artH + 3, artW + 4, 2);

      if (isDark) {
        drawBayerNebulaStage(ctx, artX, artY, artW, artH, stageCx, stageCy, themePal.nebulaRgb, `${planetSeed}-wide`);
      } else {
        drawSnesWarmStage(ctx, artX, artY, artW, artH, stageCx, stageCy, 260, themePal.nebulaRgb, `${planetSeed}-wide`);
      }

      // 左侧中央超大 3D 像素星球
      if (heroCanvas && heroCanvas.width > 0 && heroCanvas.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxW = isTileSource ? 640 : 520;
        const maxH = isTileSource ? 500 : 520;
        const scale = Math.min(maxW / heroCanvas.width, maxH / heroCanvas.height);
        const dw = Math.round(heroCanvas.width * scale);
        const dh = Math.round(heroCanvas.height * scale);
        ctx.drawImage(
          heroCanvas,
          Math.round(stageCx - dw / 2),
          Math.round(stageCy - dh / 2),
          dw,
          dh,
        );
      }

      // 左侧舞台左下角近景彩蛋：灵屿真实像素小机器人
      drawRobotCameo(ctx, artX + 82, artY + artH - 36, 4, isDark);

      // 右侧区：上方 JRPG 对话框 + 下方防伪铭文与二维码
      const rightX = artX + artW + 32;
      const rightW = W - 46 - rightX;

      drawJrpgDialogBox(ctx, {
        x: rightX,
        y: 164,
        w: rightW,
        h: 272,
        isDark,
        planetName,
        themeLabel,
        litDays,
        flags,
        statusLine,
        quoteText,
        themePal,
      });

      // 右下防伪信息与 110×110px 二维码
      const qrSize = 110;
      const qrX = rightX + rightW - qrSize - 4;
      const qrY = H - 54 - qrSize;

      // 细分割线
      ctx.fillStyle = isDark ? 'rgba(120, 150, 210, 0.28)' : 'rgba(156, 138, 108, 0.42)';
      ctx.fillRect(rightX, qrY - 26, rightW, 2);

      drawCartridgeQrCode(ctx, effectiveShareUrl, qrX, qrY, qrSize, isDark);

      ctx.textAlign = 'left';
      ctx.fillStyle = isDark ? '#f2e8cf' : '#2c2520';
      ctx.font = `600 18px ${EDITORIAL_FONT}`;
      ctx.fillText('扫码 360° 转动这颗像素星球', rightX + 2, qrY + 34, qrX - rightX - 24);

      ctx.fillStyle = isDark ? '#8ba4d0' : '#6e604f';
      ctx.font = `700 13px ${WORDMARK_FONT}`;
      ctx.fillText('LINGYU · 16-BIT STAR LOG', rightX + 2, qrY + 68, qrX - rightX - 24);

      ctx.fillStyle = isDark ? '#6f85b0' : '#857662';
      ctx.font = `500 14px ${EDITORIAL_FONT}`;
      ctx.fillText(subCode, rightX + 2, qrY + 96, qrX - rightX - 24);
    }

    try {
      setCardDataUrl(cv.toDataURL('image/png'));
    } catch {
      setCardDataUrl('');
    }
  }, [
    open,
    tab,
    cardTheme,
    hideMetrics,
    fontsReady,
    planetNumber,
    planetSeed,
    planetName,
    theme,
    litDays,
    totalTokens,
    tierLabel,
    landmarkName,
    medium,
    litFlags,
    hasManualEntries,
    epilogue,
    currentTileNote,
    effectiveShareUrl,
    sharePayload,
    sourceCanvasRef,
  ]);

  if (!open) return null;

  const copyText = async (text: string, kind: 'md' | 'link' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(null);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d18]/80 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="px-paper-surface flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden border-[3px] border-[#2c2520] shadow-[8px_8px_0_#14100d]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 唯一紧凑顶栏：左（竖版/横版/徽章）· 中（星海街机/暖米掌机）· 右（隐藏数字拨片 + 关闭） */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2c2520] bg-[#ece4cf] px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('poster')}
              className={`cursor-pointer px-2.5 py-1 text-xs font-bold ${
                tab === 'poster' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              竖版
            </button>
            <button
              type="button"
              onClick={() => setTab('wide')}
              className={`cursor-pointer px-2.5 py-1 text-xs font-bold ${
                tab === 'wide' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              横版
            </button>
            <button
              type="button"
              onClick={() => setTab('badge')}
              className={`cursor-pointer px-2.5 py-1 text-xs font-bold ${
                tab === 'badge' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              徽章
            </button>
          </div>

          {tab !== 'badge' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCardTheme('dark')}
                className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 text-xs font-bold ${
                  cardTheme === 'dark' ? 'px-btn-stamp' : 'px-btn-paper'
                }`}
              >
                <PixelIcon name="moon" size={12} />
                街机
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('light')}
                className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 text-xs font-bold ${
                  cardTheme === 'light' ? 'px-btn-stamp' : 'px-btn-paper'
                }`}
              >
                <PixelIcon name="sun" size={12} />
                掌机
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={hideMetrics}
              aria-label="隐藏数字"
              onClick={() => setHideMetrics((v) => !v)}
              className="flex cursor-pointer items-center gap-1.5 border-2 border-[#2c2520] bg-[#faf6ea] px-2 py-1 text-[11px] font-bold text-[#241d18] shadow-[2px_2px_0_#2c2520]"
            >
              <span>隐藏数字</span>
              <span
                className={`relative inline-flex h-3.5 w-7 items-center border border-[#2c2520] transition-colors ${
                  hideMetrics ? 'bg-[#2d7a4f]' : 'bg-[#bfb49a]'
                }`}
              >
                <span
                  className={`block h-2.5 w-2.5 border border-[#2c2520] bg-[#faf6ea] transition-transform ${
                    hideMetrics ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="px-btn-paper flex h-7 w-7 cursor-pointer items-center justify-center"
            >
              <PixelIcon name="close" size={13} />
            </button>
          </div>
        </div>

        {/* 主预览区（80% 视觉面积留给海报） */}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-[#121826] p-3 sm:p-4">
          {tab !== 'badge' ? (
            <canvas
              ref={previewCanvasRef}
              className={
                tab === 'poster'
                  ? 'block max-h-[74vh] w-auto max-w-full object-contain shadow-[0_18px_48px_rgba(0,0,0,0.55)]'
                  : 'block max-h-[72vh] w-auto max-w-full object-contain shadow-[0_18px_48px_rgba(0,0,0,0.55)]'
              }
            />
          ) : (
            <div className="w-full max-w-2xl space-y-4 border-2 border-[#2c2520] bg-[#f4efe1] p-4 shadow-[4px_4px_0_#090d16]">
              <div className="space-y-2">
                <div className="text-sm font-bold text-[#241d18]">GitHub README 徽章预览</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={badgeUrl}
                  alt="Lingyu Pixel Planet Badge"
                  className="h-6"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-[#6b5e51]">
                  <span>粘贴到 GitHub README</span>
                  <button
                    type="button"
                    onClick={() => void copyText(readmeMarkdown, 'md')}
                    className="px-btn-stamp flex cursor-pointer items-center gap-1.5 px-3 py-1 text-xs font-bold"
                  >
                    <PixelIcon name={copied === 'md' ? 'check' : 'copy'} size={12} />
                    {copied === 'md' ? '已复制 Markdown' : '复制 Markdown'}
                  </button>
                </div>
                <pre className="overflow-x-auto border-2 border-[#2c2520] bg-[#131b31] p-3.5 font-mono text-[11px] leading-relaxed text-[#f3ecda]">
                  {readmeMarkdown}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* 底部极简一排操作栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#2c2520] bg-[#ece4cf] px-3 py-2.5 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            {tab !== 'badge' ? (
              <a
                href={cardDataUrl || '#'}
                onClick={(e) => {
                  if (!cardDataUrl) {
                    e.preventDefault();
                    return;
                  }
                  trackEvent('share_action', { action: 'save_poster' });
                }}
                download={`lingyu-${cardTheme}-${tab}-planet-${planetNumber}-${planetSeed}.png`}
                className="px-btn-stamp inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold"
              >
                <PixelIcon name="download" size={13} />
                保存海报
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void copyText(readmeMarkdown, 'md')}
                className="px-btn-stamp flex cursor-pointer items-center gap-1.5 px-4 py-1.5 text-xs font-bold"
              >
                <PixelIcon name={copied === 'md' ? 'check' : 'copy'} size={13} />
                {copied === 'md' ? '已复制 Markdown' : '复制 Markdown'}
              </button>
            )}

            {effectiveShareUrl && (
              <button
                type="button"
                onClick={() => {
                  trackEvent('share_action', { action: 'copy_link' });
                  void copyText(effectiveShareUrl, 'url');
                }}
                className="px-btn-paper flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
              >
                <PixelIcon name={copied === 'url' ? 'check' : 'link'} size={13} />
                {copied === 'url' ? '已复制链接' : '复制 3D 链接'}
              </button>
            )}

            {effectiveShareUrl && (
              <a
                href={effectiveShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-btn-paper inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
              >
                <PixelIcon name="external" size={13} />
                打开展馆
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              void copyText(
                hideMetrics
                  ? `${planetName} · 已点亮 ${litDays}/30 天（${tierLabel}）\n奇观：${landmarkName || MEDIUM_CN[medium]}\n${effectiveShareUrl}`
                  : `${epilogue.tagline}\n${epilogue.headline}\n${epilogue.body}\n${effectiveShareUrl}`,
                'link',
              )
            }
            className="px-btn-paper flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
          >
            <PixelIcon name={copied === 'link' ? 'check' : 'copy'} size={13} />
            {copied === 'link' ? '已复制配文' : '复制配文'}
          </button>
        </div>
      </div>
    </div>
  );
}
