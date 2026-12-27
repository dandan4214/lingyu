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
  /** 30 天点亮状态数组（可选，用于绘制 30 点星尘进度带） */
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

/** 8 大生态母题克制的大气光晕色调（仅做极柔和低饱和晕染） */
const THEME_AURA: Record<PlanetTheme, { glow: string; accentDark: string; accentLight: string }> = {
  terran: { glow: 'rgba(86, 178, 134, 0.22)', accentDark: '#e9c87c', accentLight: '#b97e2c' },
  archipelago: { glow: 'rgba(72, 160, 224, 0.24)', accentDark: '#e9c87c', accentLight: '#b97e2c' },
  desert_oasis: { glow: 'rgba(224, 162, 82, 0.22)', accentDark: '#f0c97e', accentLight: '#b87628' },
  frost_tundra: { glow: 'rgba(116, 194, 232, 0.24)', accentDark: '#cfe6f7', accentLight: '#5a88ad' },
  volcanic: { glow: 'rgba(224, 102, 72, 0.22)', accentDark: '#f0b878', accentLight: '#b65838' },
  ice_fire: { glow: 'rgba(178, 120, 178, 0.22)', accentDark: '#ebd0a2', accentLight: '#9e6a5e' },
  toxic_mire: { glow: 'rgba(148, 118, 212, 0.22)', accentDark: '#dec8f5', accentLight: '#7b63a8' },
  astral_sea: { glow: 'rgba(110, 134, 236, 0.26)', accentDark: '#e8cb82', accentLight: '#b98634' },
};

const EDITORIAL_FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
const WORDMARK_FONT = '"Silkscreen", system-ui, sans-serif';

/** 确定性伪随机（用于稳定生成星尘点与纸纹，避免重绘闪烁） */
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

/** 绘制 4 芒微像素星芒（用于四角画框与星海点缀） */
function drawTinyPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const r = Math.max(2, Math.round(radius));
  ctx.fillStyle = color;
  ctx.fillRect(x, y - r, 1, r * 2 + 1);
  ctx.fillRect(x - r, y, r * 2 + 1, 1);
  if (r >= 4) {
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
}

/** 绘制极细单层画框 + 四角微小像素星芒 */
function drawCollectorFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lineColor: string,
  starColor: string,
) {
  const gap = 12;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  // 上边
  ctx.moveTo(x + gap, y + 0.5);
  ctx.lineTo(x + w - gap, y + 0.5);
  // 下边
  ctx.moveTo(x + gap, y + h - 0.5);
  ctx.lineTo(x + w - gap, y + h - 0.5);
  // 左边
  ctx.moveTo(x + 0.5, y + gap);
  ctx.lineTo(x + 0.5, y + h - gap);
  // 右边
  ctx.moveTo(x + w - 0.5, y + gap);
  ctx.lineTo(x + w - 0.5, y + h - gap);
  ctx.stroke();

  drawTinyPixelStar(ctx, x, y, 4, starColor);
  drawTinyPixelStar(ctx, x + w, y, 4, starColor);
  drawTinyPixelStar(ctx, x, y + h, 4, starColor);
  drawTinyPixelStar(ctx, x + w, y + h, 4, starColor);
}

/** 绘制极克制的 1px 细星轨圆弧与微小轨道节点 */
function drawDelicateOrbits(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  arcColor: string,
  nodeColor: string,
) {
  ctx.save();
  ctx.strokeStyle = arcColor;
  ctx.lineWidth = 1;

  // 外正圆细轨
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.stroke();

  // 倾斜椭圆星轨
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.28);
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * 1.24, baseR * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 椭圆轨道上的两颗极小星点
  const a1 = -0.62;
  const a2 = 2.58;
  drawTinyPixelStar(ctx, Math.cos(a1) * baseR * 1.24, Math.sin(a1) * baseR * 0.42, 3, nodeColor);
  ctx.fillStyle = nodeColor;
  ctx.fillRect(
    Math.round(Math.cos(a2) * baseR * 1.24) - 1,
    Math.round(Math.sin(a2) * baseR * 0.42) - 1,
    3,
    3,
  );
  ctx.restore();

  // 外正圆上的一颗微小星点
  const oa = -2.32;
  ctx.fillStyle = nodeColor;
  ctx.fillRect(
    Math.round(cx + Math.cos(oa) * baseR) - 1,
    Math.round(cy + Math.sin(oa) * baseR) - 1,
    3,
    3,
  );
  ctx.restore();
}

/** 绘制稀疏闪烁小星点（自动避开标题与文案区域） */
function drawSparseStarfield(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: string,
  count: number,
  isDark: boolean,
  opts?: {
    clipCircle?: { cx: number; cy: number; r: number };
    bounds?: { minX: number; maxX: number; minY: number; maxY: number };
  },
) {
  const rng = createSeededRng(`${seed}-stars-${w}x${h}`);
  const minX = opts?.bounds?.minX ?? 52;
  const maxX = opts?.bounds?.maxX ?? w - 52;
  const minY = opts?.bounds?.minY ?? 116;
  const maxY = opts?.bounds?.maxY ?? h - 64;
  for (let i = 0; i < count; i++) {
    const px = Math.round(minX + rng() * (maxX - minX));
    const py = Math.round(minY + rng() * (maxY - minY));
    if (opts?.clipCircle) {
      const dx = px - opts.clipCircle.cx;
      const dy = py - opts.clipCircle.cy;
      if (dx * dx + dy * dy > opts.clipCircle.r * opts.clipCircle.r) continue;
    }
    const bright = rng();
    const alpha = isDark ? 0.14 + bright * 0.52 : 0.24 + bright * 0.52;
    const tint = bright > 0.78 ? `rgba(246, 224, 174, ${alpha.toFixed(2)})` : `rgba(218, 232, 255, ${alpha.toFixed(2)})`;
    if (bright > 0.92) {
      drawTinyPixelStar(ctx, px, py, 3, tint);
    } else if (bright > 0.65) {
      ctx.fillStyle = tint;
      ctx.fillRect(px, py, 2, 2);
    } else {
      ctx.fillStyle = tint;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

/** 绘制暖米绘本版的精致深空圆窗（藏书票式干净圆窗 + 极细淡金环 + 零粗黑边/脏晕） */
function drawBookplateCosmosWindow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  auraGlow: string,
  seed: string,
) {
  ctx.save();
  // 极柔和的外层暖金纸面晕光
  const outerHalo = ctx.createRadialGradient(cx, cy, radius * 0.92, cx, cy, radius * 1.18);
  outerHalo.addColorStop(0, 'rgba(182, 158, 118, 0.16)');
  outerHalo.addColorStop(1, 'rgba(246, 239, 226, 0)');
  ctx.fillStyle = outerHalo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // 干净利落的深空圆形取景窗
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const innerSky = ctx.createRadialGradient(cx, cy - radius * 0.15, 24, cx, cy, radius * 1.05);
  innerSky.addColorStop(0, '#162446');
  innerSky.addColorStop(0.68, '#101a34');
  innerSky.addColorStop(1, '#0b1224');
  ctx.fillStyle = innerSky;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  const nebula = ctx.createRadialGradient(cx, cy, 20, cx, cy, radius * 0.92);
  nebula.addColorStop(0, auraGlow);
  nebula.addColorStop(1, 'rgba(11, 18, 36, 0)');
  ctx.fillStyle = nebula;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  drawSparseStarfield(ctx, cx * 2, cy * 2, `${seed}-aperture`, 54, false, {
    clipCircle: { cx, cy, r: radius - 14 },
    bounds: { minX: cx - radius, maxX: cx + radius, minY: cy - radius, maxY: cy + radius },
  });
  ctx.restore();

  // 极细 1px 淡暖金双圆环描边（藏书票高级感，绝无粗黑框）
  ctx.strokeStyle = 'rgba(196, 172, 132, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(196, 172, 132, 0.28)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** 绘制暖米绘本的极淡细纹艺术纸质感 */
function drawArtPaperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: string) {
  const rng = createSeededRng(`${seed}-paper-${w}x${h}`);
  for (let i = 0; i < 420; i++) {
    const px = Math.round(rng() * w);
    const py = Math.round(rng() * h);
    const a = (0.02 + rng() * 0.035).toFixed(3);
    ctx.fillStyle = rng() > 0.5 ? `rgba(128, 108, 82, ${a})` : `rgba(255, 252, 244, ${a})`;
    ctx.fillRect(px, py, rng() > 0.7 ? 2 : 1, 1);
  }
}

/** 绘制 30 点星尘星座进度光点带（纤细优雅，像星座连线） */
function drawStardustProgressBar(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number,
  width: number,
  flags: boolean[],
  isDark: boolean,
  accentColor: string,
) {
  const count = 30;
  const step = width / (count - 1);

  // 1px 极细星座连线
  ctx.strokeStyle = isDark ? 'rgba(214, 226, 250, 0.14)' : 'rgba(136, 118, 92, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, y + 0.5);
  ctx.lineTo(startX + width, y + 0.5);
  ctx.stroke();

  // 找到最后一个点亮位，给它一个微弱星芒
  let lastLit = -1;
  for (let i = count - 1; i >= 0; i--) {
    if (flags[i]) {
      lastLit = i;
      break;
    }
  }

  for (let i = 0; i < count; i++) {
    const cx = startX + i * step;
    const lit = Boolean(flags[i]);
    if (lit) {
      // 柔和星尘微光晕
      const glow = ctx.createRadialGradient(cx, y, 0, cx, y, i === lastLit ? 10 : 7);
      glow.addColorStop(0, isDark ? 'rgba(244, 210, 128, 0.55)' : 'rgba(196, 138, 52, 0.34)');
      glow.addColorStop(1, 'rgba(244, 210, 128, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, y, i === lastLit ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();

      // 4–5px 实心发光星点
      ctx.fillStyle = accentColor;
      ctx.fillRect(Math.round(cx - 2), Math.round(y - 2), 5, 5);
      ctx.fillStyle = isDark ? '#fff9e8' : '#fffdf8';
      ctx.fillRect(Math.round(cx - 1), Math.round(y - 1), 2, 2);

      if (i === lastLit) {
        drawTinyPixelStar(ctx, cx, y, 5, isDark ? 'rgba(255, 244, 214, 0.85)' : accentColor);
      }
    } else {
      ctx.fillStyle = isDark ? 'rgba(176, 196, 232, 0.24)' : 'rgba(148, 132, 108, 0.34)';
      ctx.fillRect(Math.round(cx - 1), Math.round(y - 1), 3, 3);
    }
  }
}

/** 绘制小巧精致、安静不抢戏的二维码（108–120px，极薄白边，100% 锐利可扫码） */
function drawQuietQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  isDark: boolean,
) {
  const pad = 6;
  // 极薄柔和底板，零粗黑框
  ctx.fillStyle = isDark ? '#f8f5ee' : '#ffffff';
  ctx.fillRect(x, y, boxSize, boxSize);
  ctx.strokeStyle = isDark ? 'rgba(232, 216, 180, 0.32)' : 'rgba(180, 164, 138, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, boxSize - 1, boxSize - 1);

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
      // 超长链接时无缝整数网格映射，撑满静区且零裂纹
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
    ctx.font = `600 14px ${EDITORIAL_FONT}`;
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
      // 将剩余字符拼入最后一行并优雅截断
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

/** 渲染 100% 透明底 3D 像素星球（零方框接缝，完美悬浮于星空与暖纸之上） */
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

  // 绘制米哈游 H5 典藏纪念海报（竖版 900×1400 / 横版 1440×860 · 星海暗夜 / 暖米绘本双主题）
  useEffect(() => {
    if (!open || tab === 'badge') return;
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const isDark = cardTheme === 'dark';
    const aura = THEME_AURA[theme] ?? THEME_AURA.terran;
    const themeLabel = PLANET_THEME_LABELS[theme] ?? '生态星';
    const planetCode = planetNumber === 0 ? 'MEM.00' : `NO.${String(planetNumber).padStart(2, '0')}`;
    const flags =
      litFlags && litFlags.length === 30 ? litFlags : Array.from({ length: 30 }, (_, i) => i < litDays);

    // 优先保证星球/地皮透明底无硬方框接缝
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
    const metaLine = hideMetrics
      ? `已点亮 ${litDays}/30 天  ·  ${tierLabel || 'L1 初芽'}  ·  ${landmarkDisplay}`
      : `${litDays}/30 天  ·  ${fmtTokens(totalTokens)} Token  ·  ${landmarkDisplay}`;
    const rawQuote =
      currentTileNote?.trim() ||
      epilogue.notesSummary?.summaryLine?.trim() ||
      '写下的每一行代码，都在长成一颗星球';
    const quoteText = rawQuote.replace(/^[「“"]|[」”"]$/g, '');
    const subCode = hasManualEntries ? `${planetCode} · ${planetSeed} · 含补录` : `${planetCode} · ${planetSeed}`;

    const pal = isDark
      ? {
          frame: 'rgba(224, 206, 168, 0.26)',
          star: 'rgba(240, 218, 168, 0.72)',
          brand: 'rgba(238, 222, 186, 0.86)',
          headerMeta: 'rgba(182, 198, 226, 0.72)',
          title: '#f7f1e3',
          meta: 'rgba(194, 208, 234, 0.84)',
          divider: 'rgba(224, 206, 168, 0.16)',
          quote: 'rgba(232, 236, 246, 0.86)',
          subtle: 'rgba(154, 172, 204, 0.62)',
          orbit: 'rgba(226, 208, 168, 0.14)',
          orbitNode: 'rgba(244, 220, 164, 0.78)',
          dotAccent: aura.accentDark,
        }
      : {
          frame: '#d5c8b2',
          star: '#b89f78',
          brand: '#5e503f',
          headerMeta: '#8a7a66',
          title: '#241e18',
          meta: '#6d5f4f',
          divider: 'rgba(184, 166, 138, 0.42)',
          quote: '#473c31',
          subtle: '#8d7d69',
          orbit: 'rgba(164, 144, 114, 0.24)',
          orbitNode: 'rgba(186, 142, 74, 0.75)',
          dotAccent: aura.accentLight,
        };

    if (tab === 'poster') {
      // ========== 竖版典藏海报：900 × 1400 ==========
      const W = 900;
      const H = 1400;
      cv.width = W;
      cv.height = H;

      const stageCx = W / 2;
      const stageCy = 528;

      if (isDark) {
        // 深靛蓝全画幅星空底
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0b1122');
        sky.addColorStop(0.46, '#111b36');
        sky.addColorStop(1, '#090e1c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // 柔和星云大气光晕
        const nebula = ctx.createRadialGradient(stageCx, stageCy, 40, stageCx, stageCy, 410);
        nebula.addColorStop(0, aura.glow);
        nebula.addColorStop(0.55, 'rgba(34, 56, 108, 0.16)');
        nebula.addColorStop(1, 'rgba(9, 14, 28, 0)');
        ctx.fillStyle = nebula;
        ctx.fillRect(0, 0, W, H);

        drawSparseStarfield(ctx, W, H, planetSeed, 64, true, {
          bounds: { minX: 60, maxX: W - 60, minY: 118, maxY: 880 },
        });
      } else {
        // 暖米白细纹艺术纸底
        const paper = ctx.createRadialGradient(stageCx, stageCy, 80, stageCx, stageCy, 860);
        paper.addColorStop(0, '#faf5ea');
        paper.addColorStop(1, '#f4ecdc');
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, W, H);
        drawArtPaperGrain(ctx, W, H, planetSeed);

        // 藏书票式深空圆窗（干净利落、无粗黑边、与暖纸形成高级画册对比）
        drawBookplateCosmosWindow(ctx, stageCx, stageCy, 276, aura.glow, planetSeed);
      }

      // 极克制 1px 细星轨圆弧
      drawDelicateOrbits(ctx, stageCx, stageCy, 312, pal.orbit, pal.orbitNode);

      // 极细单层外画框（距边 36px）+ 四角微小像素星芒
      drawCollectorFrame(ctx, 36, 36, W - 72, H - 72, pal.frame, pal.star);

      // 顶部极简一行：左 LINGYU 微标 + 右 NO.01 · 母题名
      ctx.fillStyle = pal.brand;
      ctx.font = `700 15px ${WORDMARK_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('LINGYU', 74, 86);

      ctx.fillStyle = pal.headerMeta;
      ctx.font = `500 15px ${EDITORIAL_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${planetCode}  ·  ${themeLabel}`, W - 74, 86);
      ctx.textAlign = 'left';

      // 中央超大主舞台：完整清晰的像素星球自由呼吸，四周零遮挡
      if (heroCanvas && heroCanvas.width > 0 && heroCanvas.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxW = isTileSource ? 680 : 576;
        const maxH = isTileSource ? 528 : 576;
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

      // 下方极简杂志封面排版（居中、呼吸感、零方框）
      ctx.textAlign = 'center';

      // 超大醒目星名
      ctx.fillStyle = pal.title;
      ctx.font = `700 54px ${EDITORIAL_FONT}`;
      ctx.fillText(planetName, stageCx, 984, W - 160);

      // 一行轻盈优雅短信息
      ctx.fillStyle = pal.meta;
      ctx.font = `400 19px ${EDITORIAL_FONT}`;
      ctx.fillText(metaLine, stageCx, 1036, W - 160);

      // 极纤细 30 点星尘星座进度带
      drawStardustProgressBar(ctx, 200, 1094, 500, flags, isDark, pal.dotAccent);

      // 底部极简细线分隔
      ctx.fillStyle = pal.divider;
      ctx.fillRect(74, 1166, W - 148, 1);

      // 底栏左：克制金句 / 每日一句话 + 极轻档案编号
      const qrSize = 114;
      const qrX = W - 74 - qrSize;
      const qrY = 1196;
      const quoteMaxW = qrX - 74 - 36;

      ctx.textAlign = 'left';
      ctx.fillStyle = pal.quote;
      ctx.font = `400 18px ${EDITORIAL_FONT}`;
      const qLines = wrapTextLines(ctx, quoteText, quoteMaxW, 2);
      const quoteStartY = qLines.length > 1 ? 1234 : 1248;
      qLines.forEach((line, idx) => {
        ctx.fillText(line, 74, quoteStartY + idx * 29);
      });

      ctx.fillStyle = pal.subtle;
      ctx.font = `400 13px ${EDITORIAL_FONT}`;
      ctx.fillText(subCode, 74, 1304);

      // 底栏右：小巧精致二维码（114px）+ 极轻提示
      drawQuietQrCode(ctx, effectiveShareUrl, qrX, qrY, qrSize, isDark);
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.subtle;
      ctx.font = `400 12px ${EDITORIAL_FONT}`;
      ctx.fillText('扫码转 3D 星球', qrX + qrSize / 2, qrY + qrSize + 20);
      ctx.textAlign = 'left';
    } else {
      // ========== 横版典藏纪念卡：1440 × 860 ==========
      const W = 1440;
      const H = 860;
      cv.width = W;
      cv.height = H;

      // 左侧 58% 沉浸式星球舞台中心
      const stageCx = 432;
      const stageCy = H / 2;

      if (isDark) {
        const sky = ctx.createLinearGradient(0, 0, W, H);
        sky.addColorStop(0, '#0b1122');
        sky.addColorStop(0.5, '#111b36');
        sky.addColorStop(1, '#090e1c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        const nebula = ctx.createRadialGradient(stageCx, stageCy, 36, stageCx, stageCy, 420);
        nebula.addColorStop(0, aura.glow);
        nebula.addColorStop(0.58, 'rgba(34, 56, 108, 0.16)');
        nebula.addColorStop(1, 'rgba(9, 14, 28, 0)');
        ctx.fillStyle = nebula;
        ctx.fillRect(0, 0, W, H);

        drawSparseStarfield(ctx, W, H, `${planetSeed}-wide`, 58, true, {
          bounds: { minX: 60, maxX: 820, minY: 112, maxY: H - 64 },
        });
      } else {
        const paper = ctx.createRadialGradient(stageCx, stageCy, 60, W * 0.6, stageCy, 980);
        paper.addColorStop(0, '#faf5ea');
        paper.addColorStop(1, '#f4ecdc');
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, W, H);
        drawArtPaperGrain(ctx, W, H, `${planetSeed}-wide`);

        drawBookplateCosmosWindow(ctx, stageCx, stageCy, 266, aura.glow, `${planetSeed}-wide`);
      }

      drawDelicateOrbits(ctx, stageCx, stageCy, 294, pal.orbit, pal.orbitNode);

      // 极细单层画框（距边 32px）+ 四角微小像素星芒
      drawCollectorFrame(ctx, 32, 32, W - 64, H - 64, pal.frame, pal.star);

      // 顶栏左右极简微标
      ctx.fillStyle = pal.brand;
      ctx.font = `700 15px ${WORDMARK_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('LINGYU', 68, 80);

      ctx.fillStyle = pal.headerMeta;
      ctx.font = `500 15px ${EDITORIAL_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${planetCode}  ·  ${themeLabel}`, W - 68, 80);
      ctx.textAlign = 'left';

      // 左侧 58% 主角星球（无黑框套娃，平滑融入底色）
      if (heroCanvas && heroCanvas.width > 0 && heroCanvas.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxW = isTileSource ? 650 : 548;
        const maxH = isTileSource ? 500 : 548;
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

      // 右侧 42% 极简杂志排版（大留白、大字星名、轻信息、星尘进度、短句、右下角小二维码）
      const rx = 860;
      const rightEdge = W - 72;
      const rw = rightEdge - rx;

      ctx.textAlign = 'left';

      // 星球主标题
      ctx.fillStyle = pal.title;
      ctx.font = `700 54px ${EDITORIAL_FONT}`;
      ctx.fillText(planetName, rx, 274, rw);

      // 一行轻信息
      ctx.fillStyle = pal.meta;
      ctx.font = `400 19px ${EDITORIAL_FONT}`;
      ctx.fillText(metaLine, rx, 328, rw);

      // 纤细 30 点星尘进度带
      drawStardustProgressBar(ctx, rx + 4, 384, rw - 24, flags, isDark, pal.dotAccent);

      // 克制金句 / 每日一句话
      ctx.fillStyle = pal.quote;
      ctx.font = `400 18px ${EDITORIAL_FONT}`;
      const qLines = wrapTextLines(ctx, quoteText, rw - 12, 2);
      qLines.forEach((line, idx) => {
        ctx.fillText(line, rx, 464 + idx * 30);
      });

      // 右下角极简底栏细线
      ctx.fillStyle = pal.divider;
      ctx.fillRect(rx, 622, rw, 1);

      const qrSize = 114;
      const qrX = rightEdge - qrSize;
      const qrY = 650;

      ctx.fillStyle = pal.subtle;
      ctx.font = `400 14px ${EDITORIAL_FONT}`;
      ctx.fillText(subCode, rx, 738);

      ctx.fillStyle = pal.subtle;
      ctx.font = `400 13px ${EDITORIAL_FONT}`;
      ctx.fillText('灵屿 · 像素星球收藏', rx, 764);

      drawQuietQrCode(ctx, effectiveShareUrl, qrX, qrY, qrSize, isDark);
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.subtle;
      ctx.font = `400 12px ${EDITORIAL_FONT}`;
      ctx.fillText('扫码转 3D 星球', qrX + qrSize / 2, qrY + qrSize + 20);
      ctx.textAlign = 'left';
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
        {/* 唯一紧凑顶栏：左（竖版/横版/徽章）· 中（星海/绘本）· 右（隐藏数字拨片 + 关闭） */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2c2520] bg-[#ece4cf] px-3 py-2 sm:px-4">
          {/* 左侧版式切换 */}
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

          {/* 中间主题切换 */}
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
                星海
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('light')}
                className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 text-xs font-bold ${
                  cardTheme === 'light' ? 'px-btn-stamp' : 'px-btn-paper'
                }`}
              >
                <PixelIcon name="sun" size={12} />
                绘本
              </button>
            </div>
          )}

          {/* 右侧：隐藏数字紧凑拨片 + 关闭 */}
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
            <div className="w-full max-w-2xl space-y-4 bg-[#f4efe1] p-4 border-2 border-[#2c2520] shadow-[4px_4px_0_#090d16]">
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
