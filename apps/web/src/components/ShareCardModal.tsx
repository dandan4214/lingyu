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
import { landmarkStore } from '@/renderer/landmarkLibrary';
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
  /** 30 天点亮状态数组（可选，用于绘制 30 格像素方阵） */
  litFlags?: boolean[];
  /** 各地貌数量分布（可选，用于绘制地貌 DNA 像素色带） */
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

const MEDIUM_COLORS: Record<MediumType, string> = {
  land: '#4d9b52',
  water: '#337ab7',
  coast: '#3fa39d',
  sand: '#d49538',
  lava: '#d95338',
  swamp: '#7e5ba8',
  ice: '#5ea4c9',
  starlight: '#5a6ad6',
};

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

const THEME_STAMP_COLOR: Record<PlanetTheme, { stamp: string; stampLight: string; screenBg: string }> = {
  terran: { stamp: '#2d7a4f', stampLight: '#d8eedf', screenBg: '#15231e' },
  archipelago: { stamp: '#23689b', stampLight: '#d6eaf8', screenBg: '#121f2e' },
  desert_oasis: { stamp: '#b8681f', stampLight: '#f6e4cc', screenBg: '#231b13' },
  frost_tundra: { stamp: '#2d789c', stampLight: '#d8eef7', screenBg: '#14202c' },
  volcanic: { stamp: '#b83b28', stampLight: '#f7dad4', screenBg: '#241414' },
  ice_fire: { stamp: '#9a4c6e', stampLight: '#f2dce7', screenBg: '#1c1724' },
  toxic_mire: { stamp: '#5f4696', stampLight: '#e4dcf7', screenBg: '#191526' },
  astral_sea: { stamp: '#3c52a8', stampLight: '#dce3f9', screenBg: '#13192b' },
};

const CARD_FONT = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
const WORDMARK_FONT = '"Silkscreen", system-ui, sans-serif';

/** 实体像素方块（带硬投影与双像素边框） */
function drawPixelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { fill: string; border: string; shadow?: string; shadowOffset?: number; borderWidth?: number },
) {
  const bw = opts.borderWidth ?? 3;
  const so = opts.shadowOffset ?? 0;
  if (opts.shadow && so > 0) {
    ctx.fillStyle = opts.shadow;
    ctx.fillRect(x + so, y + so, w, h);
  }
  ctx.fillStyle = opts.border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = opts.fill;
  ctx.fillRect(x + bw, y + bw, w - bw * 2, h - bw * 2);
}

/** 绘制 1:1 锐利纯像素二维码（零模糊，真可扫码直达 3D 分享页） */
function drawPixelQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  fg: string,
  bg: string,
  border: string,
) {
  drawPixelBox(ctx, x, y, boxSize, boxSize, { fill: bg, border, borderWidth: 3 });
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'L' });
    const count = qr.modules.size;
    const inner = boxSize - 16;
    const cell = Math.max(1, Math.floor(inner / count));
    const drawSize = cell * count;
    const ox = x + Math.floor((boxSize - drawSize) / 2);
    const oy = y + Math.floor((boxSize - drawSize) / 2);
    ctx.fillStyle = fg;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        }
      }
    }
  } catch {
    // fallback if URL unexpectedly huge
    ctx.fillStyle = fg;
    ctx.font = `400 17px ${CARD_FONT}`;
    ctx.fillText('QR', x + boxSize / 2 - 10, y + boxSize / 2 + 4);
  }
}

/** 绘制四角像素十字准星 */
function drawViewfinderMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  const len = 12;
  const t = 2;
  ctx.fillStyle = color;
  // 左上
  ctx.fillRect(x, y, len, t);
  ctx.fillRect(x, y, t, len);
  // 右上
  ctx.fillRect(x + w - len, y, len, t);
  ctx.fillRect(x + w - t, y, t, len);
  // 左下
  ctx.fillRect(x, y + h - t, len, t);
  ctx.fillRect(x, y + h - len, t, len);
  // 右下
  ctx.fillRect(x + w - len, y + h - t, len, t);
  ctx.fillRect(x + w - t, y + h - len, t, len);
}

function hasVisiblePixels(cv: HTMLCanvasElement): boolean {
  const ctx = cv.getContext('2d');
  if (!ctx || cv.width <= 0 || cv.height <= 0) return false;
  try {
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    // 步进采样快速检测是否存在可见像素
    for (let i = 3; i < data.length; i += 64) {
      if (data[i]! > 16) return true;
    }
  } catch {
    return true;
  }
  return false;
}

function renderFallbackPlanetCanvas(
  planetSeed: string,
  theme: PlanetTheme,
  flags: boolean[],
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = PLANET_W;
  off.height = PLANET_H;
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  const planet = generatePlanet(planetSeed, { themeOverride: theme });
  const runtimeTiles: PlanetTileRuntime[] = planet.tiles.map((t, idx) => {
    const lit = Boolean(flags[idx]);
    const bp = buildTileBlueprint(t.seed, t.medium);
    const st = resolveTileState(bp, lit ? 320_000 : 0, t.revealOrder + 1, 'noon');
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

/**
 * 当源画布处于浅灰/浅色不透明舞台底色时，从四边做泛洪去底，避免在深色观测窗中出现违和白方块
 */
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
  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  const bgR = data[corners[0]!]!;
  const bgG = data[corners[0]! + 1]!;
  const bgB = data[corners[0]! + 2]!;
  const bgA = data[corners[0]! + 3]!;
  // 本身已是透明底（如桌宠或 2.5D 透明生态箱）则原样返回
  if (bgA < 220) return src;
  for (const idx of corners) {
    if (
      data[idx + 3]! < 220 ||
      Math.abs(data[idx]! - bgR) + Math.abs(data[idx + 1]! - bgG) + Math.abs(data[idx + 2]! - bgB) > 18
    ) {
      return src;
    }
  }

  // 仅当四边是统一浅色/灰白平底时做外围泛洪去底（绝不误伤星球内部像素）
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    const diff = Math.abs(data[i]! - bgR) + Math.abs(data[i + 1]! - bgG) + Math.abs(data[i + 2]! - bgB);
    // 放宽一点容差吃掉浅色星环外围 1~2px 柔和抗锯齿光晕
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

  // 对紧贴已去底区域的 1px 半混合浅色边做柔和淡出，杜绝白边锯齿
  const isLightBg = bgR + bgG + bgB > 540;
  if (isLightBg) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (visited[p]) continue;
        if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
          const i = p * 4;
          const diff = Math.abs(data[i]! - bgR) + Math.abs(data[i + 1]! - bgG) + Math.abs(data[i + 2]! - bgB);
          if (diff < 72) {
            data[i + 3] = Math.round((diff / 72) * 200);
          }
        }
      }
    }
  }

  octx.putImageData(img, 0, 0);
  return off;
}

/** 绘制实体卡带防滑凹槽 */
function drawCartridgeGrooves(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  colorDark: string,
  colorLight: string,
) {
  for (let i = 0; i < 3; i++) {
    const gy = y + i * 7;
    ctx.fillStyle = colorDark;
    ctx.fillRect(x, gy, w, 3);
    ctx.fillStyle = colorLight;
    ctx.fillRect(x, gy + 3, w, 2);
  }
}

/** 根据 tierLabel 推导奇观展示阶梯（1..4） */
function inferStageFromTierLabel(tierLabel: string): 1 | 2 | 3 | 4 {
  if (/L7|S4/i.test(tierLabel)) return 4;
  if (/L[56]|S3/i.test(tierLabel)) return 3;
  if (/L[34]|S2/i.test(tierLabel)) return 2;
  return 4;
}

/** 绘制像素切角「双视角画中画小窗」（星球态显示奇观微距，地皮态显示 3D 星球缩略） */
function drawLandmarkMacroPip(
  ctx: CanvasRenderingContext2D,
  art: HTMLImageElement | HTMLCanvasElement,
  winX: number,
  winY: number,
  winW: number,
  winH: number,
  captionTitle: string,
  badgeTag: string,
  accentColor: string,
  compact: boolean,
) {
  const pipW = compact ? 114 : 138;
  const pipH = compact ? 104 : 124;
  const px = winX + winW - pipW - 14;
  const py = winY + winH - pipH - 14;

  // 硬投影 + 双层切角像素画框
  ctx.fillStyle = 'rgba(4, 7, 15, 0.84)';
  ctx.fillRect(px + 4, py + 4, pipW, pipH);
  ctx.fillStyle = accentColor;
  ctx.fillRect(px + 3, py, pipW - 6, pipH);
  ctx.fillRect(px, py + 3, pipW, pipH - 6);
  ctx.fillStyle = '#0b1222';
  ctx.fillRect(px + 4, py + 2, pipW - 8, pipH - 4);
  ctx.fillRect(px + 2, py + 4, pipW - 4, pipH - 8);

  // 顶部微型坐标标 + 模式角标
  ctx.fillStyle = 'rgba(235, 176, 67, 0.32)';
  ctx.fillRect(px + 6, py + 6, 8, 2);
  ctx.fillRect(px + 6, py + 6, 2, 8);
  ctx.fillStyle = accentColor;
  ctx.font = `700 8px ${WORDMARK_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(badgeTag, px + pipW - 7, py + 14);
  ctx.textAlign = 'left';

  // 真实像素精灵 / 3D 星球画布（严格最近邻无模糊）
  const labelBarH = 24;
  const artPadX = 10;
  const artTop = py + 14;
  const artMaxW = pipW - artPadX * 2;
  const artMaxH = pipH - labelBarH - 18;
  const nw = art instanceof HTMLImageElement ? (art.naturalWidth || art.width) : art.width;
  const nh = art instanceof HTMLImageElement ? (art.naturalHeight || art.height) : art.height;
  if (nw > 0 && nh > 0) {
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min(artMaxW / nw, artMaxH / nh);
    const dw = Math.max(1, Math.round(nw * scale));
    const dh = Math.max(1, Math.round(nh * scale));
    ctx.drawImage(
      art,
      Math.round(px + (pipW - dw) / 2),
      Math.round(artTop + (artMaxH - dh) / 2),
      dw,
      dh,
    );
  }

  // 底部铭牌条
  ctx.fillStyle = 'rgba(8, 12, 22, 0.94)';
  ctx.fillRect(px + 3, py + pipH - labelBarH - 2, pipW - 6, labelBarH);
  ctx.fillStyle = accentColor;
  ctx.fillRect(px + 3, py + pipH - labelBarH - 2, pipW - 6, 1);

  const label = captionTitle.length > 7 ? `${captionTitle.slice(0, 6)}…` : captionTitle;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5ecd8';
  ctx.font = `700 ${compact ? 11 : 12}px ${CARD_FONT}`;
  ctx.fillText(label, px + pipW / 2, py + pipH - 9, pipW - 12);
  ctx.textAlign = 'left';
}

/** 绘制复古星际邮戳（日间明信片）/ 天文台观测徽章（夜间深靛蓝） */
function drawStarCalendarStamp(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  topY: number,
  planetNumber: number,
  biomeColor: string,
  accentColor: string,
  isPaper: boolean,
  borderColor: string,
) {
  const stampW = 112;
  const stampH = 54;
  const sx = rightX - stampW;
  const sy = topY;
  const codeText = planetNumber === 0 ? 'MEM-00' : `#${String(planetNumber).padStart(3, '0')}`;

  if (isPaper) {
    // 日间暖米白：复古星际明信片邮戳 + 左侧像素波纹邮戳线
    ctx.fillStyle = 'rgba(44, 37, 32, 0.25)';
    for (let r = 0; r < 3; r++) {
      const ly = sy + 14 + r * 11;
      for (let seg = 0; seg < 4; seg++) {
        ctx.fillRect(sx - 34 + seg * 8, ly + (seg % 2 === 0 ? 0 : 2), 5, 2);
      }
    }
    ctx.fillStyle = '#f8f2e2';
    ctx.fillRect(sx, sy, stampW, stampH);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, stampW - 2, stampH - 2);
    ctx.strokeRect(sx + 5, sy + 5, stampW - 10, stampH - 10);

    ctx.fillStyle = biomeColor;
    ctx.fillRect(sx + 11, sy + 12, 8, 8);
    ctx.fillStyle = accentColor;
    ctx.font = `700 10px ${WORDMARK_FONT}`;
    ctx.fillText('STAR POST', sx + 24, sy + 19);

    ctx.fillStyle = borderColor;
    ctx.font = `700 17px ${WORDMARK_FONT}`;
    ctx.fillText(codeText, sx + 12, sy + 42);
  } else {
    // 夜间深靛蓝：复古天文台观测徽章
    ctx.fillStyle = '#0d1424';
    ctx.fillRect(sx, sy, stampW, stampH);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, stampW - 2, stampH - 2);
    ctx.fillStyle = biomeColor;
    ctx.fillRect(sx + 4, sy + 4, 4, stampH - 8);

    ctx.fillStyle = accentColor;
    ctx.font = `700 10px ${WORDMARK_FONT}`;
    ctx.fillText('OBS LOG', sx + 15, sy + 19);

    ctx.fillStyle = '#f3ecda';
    ctx.font = `700 17px ${WORDMARK_FONT}`;
    ctx.fillText(codeText, sx + 15, sy + 42);
  }
}

export function ShareCardModal({
  open,
  onClose,
  planetNumber,
  planetSeed,
  planetName,
  theme = 'terran',
  litDays,
  todayTokens,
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
  const [cardTheme, setCardTheme] = useState<'paper' | 'observatory'>('paper');
  const [hideMetrics, setHideMetrics] = useState<boolean>(true);
  const [cardDataUrl, setCardDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<'md' | 'link' | 'url' | null>(null);
  const [fontsReady, setFontsReady] = useState(0);
  const [landmarkImg, setLandmarkImg] = useState<HTMLImageElement | null>(null);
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
    if (!open || typeof window === 'undefined') return;
    let cancelled = false;
    void landmarkStore.ensureRegistry().then((reg) => {
      if (cancelled || !reg) return;
      const targetStage = inferStageFromTierLabel(tierLabel);
      const exact =
        reg.landmarks.find((lm) => lm.medium === medium && lm.name === landmarkName) ??
        reg.landmarks.find((lm) => lm.name === landmarkName) ??
        reg.landmarks.find((lm) => lm.medium === medium);
      if (!exact) {
        setLandmarkImg(null);
        return;
      }
      const spec =
        exact.stages.find((s) => s.stage === targetStage) ??
        exact.stages[exact.stages.length - 1];
      if (!spec?.src) {
        setLandmarkImg(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) setLandmarkImg(img);
      };
      img.onerror = () => {
        if (!cancelled) setLandmarkImg(null);
      };
      img.src = spec.src;
    });
    return () => {
      cancelled = true;
    };
  }, [open, medium, landmarkName, tierLabel]);

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    void document.fonts.load('700 18px "Silkscreen"').catch(() => []).then(() => {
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
    return `https://img.shields.io/badge/${label}-${msg}-e89b2d?style=flat-square&labelColor=2c2520`;
  }, [planetNumber, litDays, totalTokens, hideMetrics, tierLabel]);

  const readmeMarkdown = useMemo(() => {
    return [
      `<!-- 灵屿 · 2.5D 像素微缩星球标本 -->`,
      `[![Lingyu Pixel Planet](${badgeUrl})](${effectiveShareUrl})`,
      `> **${planetName}** ${epilogue.headline} · 奇观：**${landmarkName || MEDIUM_CN[medium]}**（${tierLabel}）`,
      hideMetrics ? `> _已点亮 ${litDays}/30 天，正在持续生长中。_` : `> _${epilogue.body}_`,
    ].join('\n');
  }, [badgeUrl, effectiveShareUrl, planetName, epilogue, landmarkName, medium, tierLabel, hideMetrics, litDays]);

  // 绘制专属去 AI 味像素收藏卡（支持 暖米白博物标本纸 / 深靛蓝点阵星图卡带 双主题）
  useEffect(() => {
    if (!open || tab === 'badge') return;
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const themeAccent = THEME_STAMP_COLOR[theme] ?? THEME_STAMP_COLOR.terran;
    const isPaper = cardTheme === 'paper';
    const pal = isPaper
      ? {
          bg: '#f4efe1',
          bgDot: 'rgba(44, 37, 32, 0.08)',
          cardFill: '#faf6ea',
          insetFill: '#ece4cf',
          border: '#2c2520',
          shadow: '#2c2520',
          fg: '#241d18',
          mute: '#6b5e51',
          accent: themeAccent.stamp,
          accentBg: themeAccent.stampLight,
          screenBg: themeAccent.screenBg,
          screenDot: 'rgba(240, 232, 208, 0.14)',
          grooveDark: '#cfc4aa',
          grooveLight: '#fffdf5',
          qrFg: '#241d18',
          qrBg: '#fffdf6',
          emptyDot: '#d7ccb2',
        }
      : {
          bg: '#131a28',
          bgDot: 'rgba(92, 126, 184, 0.22)',
          cardFill: '#1b2437',
          insetFill: '#121927',
          border: '#070a12',
          shadow: '#060910',
          fg: '#f3ecda',
          mute: '#8ea2c4',
          accent: '#ebb043',
          accentBg: '#2d2618',
          screenBg: '#0c111d',
          screenDot: 'rgba(130, 175, 240, 0.16)',
          grooveDark: '#0d1320',
          grooveLight: '#2c3c5c',
          qrFg: '#131a28',
          qrBg: '#f4efe1',
          emptyDot: '#26344f',
        };

    const flags =
      litFlags && litFlags.length === 30 ? litFlags : Array.from({ length: 30 }, (_, i) => i < litDays);
    const rawSrc = sourceCanvasRef.current;
    const isTileSource = Boolean(rawSrc && rawSrc.width > 0 && rawSrc.height > 0 && rawSrc.width !== rawSrc.height);
    const src =
      rawSrc && rawSrc.width > 0 && rawSrc.height > 0 && hasVisiblePixels(rawSrc)
        ? prepareTransparentSourceCanvas(rawSrc)
        : renderFallbackPlanetCanvas(planetSeed, theme, flags);
    // 真双视角画中画：主画面是 2.5D 地皮时，画中画展示 3D 星球总览；主画面是 3D 星球时，画中画展示奇观特写
    const pipArt: HTMLImageElement | HTMLCanvasElement | null = isTileSource
      ? renderFallbackPlanetCanvas(planetSeed, theme, flags)
      : landmarkImg;
    const pipCaption = isTileSource ? '3D 星球' : (landmarkName || MEDIUM_CN[medium]);
    const pipTag = isTileSource ? 'ORBIT' : 'MACRO';
    const themeLabel = PLANET_THEME_LABELS[theme] ?? '生态星';
    const specimenCode =
      planetNumber === 0 ? `MEM-00 / ${planetSeed}` : `NO.${String(planetNumber).padStart(2, '0')} / ${planetSeed}`;

    if (tab === 'poster') {
      // ========== 竖版：实体像素博物标本收藏卡 720×1040 ==========
      const W = 720;
      const H = 1040;
      cv.width = W;
      cv.height = H;
      ctx.imageSmoothingEnabled = false;

      // 1. 纸面 / 星图点阵底纹
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = pal.bgDot;
      for (let py = 12; py < H; py += 16) {
        for (let px = 12; px < W; px += 16) {
          ctx.fillRect(px, py, 2, 2);
        }
      }

      // 2. 外层实体收藏卡壳（带厚实硬投影）
      drawPixelBox(ctx, 24, 24, W - 48, H - 48, {
        fill: pal.cardFill,
        border: pal.border,
        shadow: pal.shadow,
        shadowOffset: 8,
        borderWidth: 4,
      });

      // 顶部卡带防滑凹槽（左右各一组）
      drawCartridgeGrooves(ctx, 46, 44, 108, pal.grooveDark, pal.grooveLight);
      drawCartridgeGrooves(ctx, W - 154, 44, 108, pal.grooveDark, pal.grooveLight);

      ctx.textAlign = 'center';
      ctx.fillStyle = pal.fg;
      ctx.font = `700 18px ${WORDMARK_FONT}`;
      ctx.fillText('LINGYU', W / 2, 68);
      ctx.textAlign = 'left';

      // 分割像素横线
      ctx.fillStyle = pal.border;
      ctx.fillRect(42, 92, W - 84, 3);

      // 3. 中央实体微缩观测视窗（暗底高反差突出像素星球/地皮本体）
      const winX = 46;
      const winY = 112;
      const winW = W - 92;
      const winH = 478;
      drawPixelBox(ctx, winX, winY, winW, winH, {
        fill: pal.screenBg,
        border: pal.border,
        shadow: isPaper ? '#d4cab0' : '#090d16',
        shadowOffset: 5,
        borderWidth: 4,
      });

      // 观测窗内点阵星图网格
      ctx.fillStyle = pal.screenDot;
      for (let py = winY + 18; py < winY + winH - 12; py += 20) {
        for (let px = winX + 18; px < winX + winW - 12; px += 20) {
          ctx.fillRect(px, py, 2, 2);
        }
      }
      // 观测窗四角像素取景框
      drawViewfinderMarks(ctx, winX + 16, winY + 16, winW - 32, winH - 32, 'rgba(235, 176, 67, 0.55)');

      // 实时像素星球 / 地皮画布（最近邻无损锐利放大，轻微向左上避让右下角画中画小窗，构图零遮挡）
      if (src && src.width > 0 && src.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxW = winW - (pipArt ? 78 : 56);
        const maxH = winH - (pipArt ? 56 : 42);
        const scale = Math.min(maxW / src.width, maxH / src.height);
        const dw = Math.round(src.width * scale);
        const dh = Math.round(src.height * scale);
        const offsetX = pipArt ? -18 : 0;
        const offsetY = pipArt ? -12 : 0;
        ctx.drawImage(
          src,
          Math.round(winX + (winW - dw) / 2 + offsetX),
          Math.round(winY + (winH - dh) / 2 + offsetY),
          dw,
          dh,
        );
      }

      // 右下角叠加：像素切角双视角画中画小窗
      if (pipArt) {
        drawLandmarkMacroPip(
          ctx,
          pipArt,
          winX,
          winY,
          winW,
          winH,
          pipCaption,
          pipTag,
          '#ebb043',
          false,
        );
      }

      // 4. 星球主标题 + 生态母题像素铭牌 + 右侧复古星际邮戳/观测徽章
      const titleY = 651;
      ctx.fillStyle = pal.fg;
      ctx.font = `700 38px ${CARD_FONT}`;
      ctx.fillText(planetName, 48, titleY, W - 260);

      ctx.fillStyle = pal.mute;
      ctx.font = `400 19px ${CARD_FONT}`;
      ctx.fillText(themeLabel, 48, titleY + 32);

      drawStarCalendarStamp(
        ctx,
        W - 48,
        618,
        planetNumber,
        MEDIUM_COLORS[medium],
        pal.accent,
        isPaper,
        pal.border,
      );

      // 6. 三联实体数据铭牌（隐私模式隐藏具体 Token 数字，替换为成长阶梯与奇观状态）
      const statY = 716;
      const gap = 12;
      const statW = Math.floor((W - 96 - gap * 2) / 3);
      const shortLandmark =
        (landmarkName || MEDIUM_CN[medium]).length > 7
          ? `${(landmarkName || MEDIUM_CN[medium]).slice(0, 6)}…`
          : (landmarkName || MEDIUM_CN[medium]);
      const statItems = hideMetrics
        ? [
            { cn: '点亮天数', val: `${litDays}/30 天`, accent: true },
            { cn: '成长阶梯', val: tierLabel || 'L1 初芽', accent: false },
            { cn: '当前奇观', val: shortLandmark, accent: false },
          ]
        : [
            { cn: '点亮天数', val: `${litDays}/30`, accent: true },
            { cn: '当前 Token', val: fmtTokens(todayTokens), accent: false },
            { cn: '累计 Token', val: fmtTokens(totalTokens), accent: false },
          ];
      statItems.forEach((item, idx) => {
        const sx = 48 + idx * (statW + gap);
        drawPixelBox(ctx, sx, statY, statW, 74, {
          fill: pal.cardFill,
          border: pal.border,
          shadow: pal.shadow,
          shadowOffset: 3,
          borderWidth: 2,
        });
        ctx.fillStyle = pal.mute;
        ctx.font = `400 17px ${CARD_FONT}`;
        ctx.fillText(item.cn, sx + 12, statY + 24);
        ctx.fillStyle = item.accent ? pal.accent : pal.fg;
        ctx.font = `700 ${hideMetrics && idx >= 1 ? 22 : 28}px ${CARD_FONT}`;
        ctx.fillText(item.val, sx + 12, statY + 56, statW - 22);
      });

      // 7. 底部左右分区：左侧「30 格像素点亮方阵 + 地貌 DNA 色带」，右侧「真实扫码像素二维码」
      const botY = 802;
      const qrSize = 180;
      const qrX = W - 48 - qrSize;
      const leftW = qrX - 48 - 20;

      // 30 格点亮进度
      const cellS = 20;
      const cellGap = 8;
      for (let i = 0; i < 30; i++) {
        const col = i % 15;
        const row = Math.floor(i / 15);
        const dx = 48 + col * (cellS + cellGap);
        const dy = botY + 6 + row * (cellS + cellGap);
        ctx.fillStyle = pal.border;
        ctx.fillRect(dx, dy, cellS, cellS);
        ctx.fillStyle = flags[i] ? pal.accent : pal.emptyDot;
        ctx.fillRect(dx + 2, dy + 2, cellS - 4, cellS - 4);
        if (flags[i]) {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(dx + 4, dy + 4, 4, 4);
        }
      }

      // 左中：8 地貌像素 DNA 色带
      const dnaY = botY + 73;
      const entries = mediumCounts
        ? (Object.entries(mediumCounts) as Array<[MediumType, number]>).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1])
        : [[medium, Math.max(1, litDays)] as [MediumType, number]];
      const totalM = Math.max(1, entries.reduce((acc, [, c]) => acc + c, 0));
      drawPixelBox(ctx, 48, dnaY, leftW, 18, { fill: pal.insetFill, border: pal.border, borderWidth: 2 });
      let barX = 50;
      const innerBarW = leftW - 4;
      entries.forEach(([m, c], idx) => {
        const segW =
          idx === entries.length - 1
            ? Math.max(2, 50 + innerBarW - barX)
            : Math.max(4, Math.round((c / totalM) * innerBarW));
        ctx.fillStyle = MEDIUM_COLORS[m];
        ctx.fillRect(barX, dnaY + 2, segW, 14);
        barX += segW;
      });

      ctx.fillStyle = pal.mute;
      ctx.font = `400 16px ${CARD_FONT}`;
      ctx.fillText(hasManualEntries ? '含手动补录' : specimenCode, 48, dnaY + 42);

      // 每日一句话自动卡片总结（有记录时优雅呈现，不抢占二维码）
      const cardNoteLine =
        epilogue.notesSummary?.summaryLine ||
        (currentTileNote?.trim() ? `「${currentTileNote.trim()}」` : '');
      if (cardNoteLine) {
        drawPixelBox(ctx, 48, dnaY + 58, leftW, 64, {
          fill: pal.insetFill,
          border: pal.border,
          borderWidth: 2,
        });
        ctx.fillStyle = pal.accent;
        ctx.font = `700 13px ${CARD_FONT}`;
        const tagPrefix =
          epilogue.notesSummary && epilogue.notesSummary.focusTags.length > 0
            ? `星球小记 · ${epilogue.notesSummary.focusTags.join(' / ')}`
            : '星球小记';
        ctx.fillText(tagPrefix, 58, dnaY + 78, leftW - 20);
        ctx.fillStyle = pal.fg;
        ctx.font = `400 14px ${CARD_FONT}`;
        const clipped = cardNoteLine.length > 34 ? `${cardNoteLine.slice(0, 33)}…` : cardNoteLine;
        ctx.fillText(clipped, 58, dnaY + 104, leftW - 20);
      }

      // 右侧：真实像素二维码（扫码直达 3D 星球展馆）
      drawPixelQrCode(ctx, effectiveShareUrl, qrX, botY, qrSize, pal.qrFg, pal.qrBg, pal.border);
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.mute;
      ctx.font = `700 13px ${CARD_FONT}`;
      ctx.fillText('扫码 360° 转动这颗像素星球', qrX + qrSize / 2, botY + qrSize + 21, qrSize + 18);
      ctx.textAlign = 'left';
    } else {
      // ========== 横版：星际存档卡带 / 像素登机牌 1080×600 ==========
      const W = 1080;
      const H = 600;
      cv.width = W;
      cv.height = H;
      ctx.imageSmoothingEnabled = false;

      // 1. 点阵底纹
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = pal.bgDot;
      for (let py = 12; py < H; py += 16) {
        for (let px = 12; px < W; px += 16) {
          ctx.fillRect(px, py, 2, 2);
        }
      }

      // 2. 主卡壳
      drawPixelBox(ctx, 22, 22, W - 44, H - 44, {
        fill: pal.cardFill,
        border: pal.border,
        shadow: pal.shadow,
        shadowOffset: 8,
        borderWidth: 4,
      });

      // 左侧实体微缩观测窗
      const winX = 46;
      const winY = 46;
      const winW = 420;
      const winH = H - 92;
      drawPixelBox(ctx, winX, winY, winW, winH, {
        fill: pal.screenBg,
        border: pal.border,
        shadow: isPaper ? '#d4cab0' : '#080c14',
        shadowOffset: 5,
        borderWidth: 4,
      });
      ctx.fillStyle = pal.screenDot;
      for (let py = winY + 18; py < winY + winH - 12; py += 20) {
        for (let px = winX + 18; px < winX + winW - 12; px += 20) {
          ctx.fillRect(px, py, 2, 2);
        }
      }
      drawViewfinderMarks(ctx, winX + 14, winY + 14, winW - 28, winH - 28, 'rgba(235, 176, 67, 0.55)');

      if (src && src.width > 0 && src.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxBox = pipArt ? 346 : 368;
        const scale = Math.min(maxBox / src.width, maxBox / src.height);
        const dw = Math.round(src.width * scale);
        const dh = Math.round(src.height * scale);
        const offsetX = pipArt ? -14 : 0;
        const offsetY = pipArt ? -14 : 0;
        ctx.drawImage(
          src,
          Math.round(winX + (winW - dw) / 2 + offsetX),
          Math.round(winY + (winH - dh) / 2 + offsetY),
          dw,
          dh,
        );
      }
      if (pipArt) {
        drawLandmarkMacroPip(
          ctx,
          pipArt,
          winX,
          winY,
          winW,
          winH,
          pipCaption,
          pipTag,
          '#ebb043',
          true,
        );
      }
      // 中间像素撕票虚线
      const splitX = 492;
      ctx.fillStyle = pal.mute;
      for (let dy = 42; dy < H - 42; dy += 14) {
        ctx.fillRect(splitX, dy, 3, 8);
      }

      // 右半区档案面板
      const rx = 518;
      const rw = W - rx - 46;

      // 顶栏编号 + 卡带凹槽
      ctx.fillStyle = pal.accent;
      ctx.font = `700 18px ${WORDMARK_FONT}`;
      ctx.fillText('LINGYU', rx, 66);
      drawCartridgeGrooves(ctx, rx + rw - 110, 48, 110, pal.grooveDark, pal.grooveLight);

      // 主标题 + 母题标签 + 右上星际邮戳/观测徽章
      ctx.fillStyle = pal.fg;
      ctx.font = `700 38px ${CARD_FONT}`;
      ctx.fillText(planetName, rx, 137, rw - 160);

      ctx.fillStyle = pal.accent;
      ctx.font = `400 15px ${CARD_FONT}`;
      ctx.fillText(themeLabel, rx, 173);

      drawStarCalendarStamp(
        ctx,
        rx + rw,
        108,
        planetNumber,
        MEDIUM_COLORS[medium],
        pal.accent,
        isPaper,
        pal.border,
      );

      // 三项核心指标（隐私模式隐藏具体 Token 数值，优雅展示成长阶梯与奇观）
      const statY = 209;
      const gap = 10;
      const statW = Math.floor((rw - gap * 2) / 3);
      const wideLandmark =
        (landmarkName || MEDIUM_CN[medium]).length > 6
          ? `${(landmarkName || MEDIUM_CN[medium]).slice(0, 5)}…`
          : (landmarkName || MEDIUM_CN[medium]);
      (hideMetrics
        ? [
            { cn: '点亮进度', val: `${litDays}/30 天`, accent: true },
            { cn: '成长阶梯', val: tierLabel || 'L1 初芽', accent: false },
            { cn: '当前奇观', val: wideLandmark, accent: false },
          ]
        : [
            { cn: '点亮进度', val: `${litDays}/30`, accent: true },
            { cn: '当前 Token', val: fmtTokens(todayTokens), accent: false },
            { cn: '累计 Token', val: fmtTokens(totalTokens), accent: false },
          ]
      ).forEach((item, idx) => {
        const sx = rx + idx * (statW + gap);
        drawPixelBox(ctx, sx, statY, statW, 70, {
          fill: pal.cardFill,
          border: pal.border,
          shadow: pal.shadow,
          shadowOffset: 3,
          borderWidth: 2,
        });
        ctx.fillStyle = pal.mute;
        ctx.font = `400 17px ${CARD_FONT}`;
        ctx.fillText(item.cn, sx + 12, statY + 22);
        ctx.fillStyle = item.accent ? pal.accent : pal.fg;
        ctx.font = `700 ${hideMetrics && idx >= 1 ? 20 : 26}px ${CARD_FONT}`;
        ctx.fillText(item.val, sx + 12, statY + 52, statW - 22);
      });

      // 右下：左侧 30 格像素方阵 + DNA 色带，右侧真实像素二维码
      const botY = 322;
      const qrSize = 180;
      const qrX = rx + rw - qrSize;
      const matW = qrX - rx - 18;

      for (let i = 0; i < 30; i++) {
        const col = i % 15;
        const row = Math.floor(i / 15);
        const dx = rx + col * Math.floor(matW / 15);
        const dy = botY + 24 + row * 22;
        ctx.fillStyle = pal.border;
        ctx.fillRect(dx, dy, 17, 17);
        ctx.fillStyle = flags[i] ? pal.accent : pal.emptyDot;
        ctx.fillRect(dx + 2, dy + 2, 13, 13);
      }

      // DNA 色带
      const dnaY = botY + 80;
      const entries = mediumCounts
        ? (Object.entries(mediumCounts) as Array<[MediumType, number]>).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1])
        : [[medium, Math.max(1, litDays)] as [MediumType, number]];
      const totalM = Math.max(1, entries.reduce((acc, [, c]) => acc + c, 0));
      drawPixelBox(ctx, rx, dnaY, matW, 16, { fill: pal.insetFill, border: pal.border, borderWidth: 2 });
      let barX = rx + 2;
      const innerBarW = matW - 4;
      entries.forEach(([m, c], idx) => {
        const segW =
          idx === entries.length - 1
            ? Math.max(2, rx + 2 + innerBarW - barX)
            : Math.max(4, Math.round((c / totalM) * innerBarW));
        ctx.fillStyle = MEDIUM_COLORS[m];
        ctx.fillRect(barX, dnaY + 2, segW, 12);
        barX += segW;
      });

      ctx.fillStyle = pal.mute;
      ctx.font = `400 16px ${CARD_FONT}`;
      ctx.fillText(hasManualEntries ? '含手动补录' : specimenCode, rx, dnaY + 42);

      const wideNoteLine =
        epilogue.notesSummary?.summaryLine ||
        (currentTileNote?.trim() ? `「${currentTileNote.trim()}」` : '');
      if (wideNoteLine) {
        drawPixelBox(ctx, rx, dnaY + 54, matW, 50, {
          fill: pal.insetFill,
          border: pal.border,
          borderWidth: 2,
        });
        ctx.fillStyle = pal.accent;
        ctx.font = `700 12px ${CARD_FONT}`;
        ctx.fillText('星球小记', rx + 10, dnaY + 72);
        ctx.fillStyle = pal.fg;
        ctx.font = `400 13px ${CARD_FONT}`;
        const clippedWide = wideNoteLine.length > 26 ? `${wideNoteLine.slice(0, 25)}…` : wideNoteLine;
        ctx.fillText(clippedWide, rx + 10, dnaY + 93, matW - 20);
      }

      drawPixelQrCode(ctx, effectiveShareUrl, qrX, botY, qrSize, pal.qrFg, pal.qrBg, pal.border);
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.mute;
      ctx.font = `700 13px ${CARD_FONT}`;
      ctx.fillText('扫码 360° 转动这颗像素星球', qrX + qrSize / 2, botY + qrSize + 21, qrSize + 18);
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
    landmarkImg,
    planetNumber,
    planetSeed,
    planetName,
    theme,
    litDays,
    todayTokens,
    totalTokens,
    tierLabel,
    landmarkName,
    medium,
    litFlags,
    mediumCounts,
    hasManualEntries,
    epilogue,
    currentTileNote,
    effectiveShareUrl,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0e14]/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="px-paper-surface flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden border-[3px] border-[#2c2520] shadow-[8px_8px_0_#14100d]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏：实体卡带印刷所标题 */}
        <div className="flex items-center justify-between gap-3 border-b-[3px] border-[#2c2520] bg-[#ece4cf] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-[#2c2520] bg-[#e89b2d] text-[#1f1712] shadow-[2px_2px_0_#2c2520]">
              <PixelIcon name="card" size={16} />
            </span>
            <div>
              <h2 className="text-sm font-bold tracking-wide text-[#241d18]">
                分享星球
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="px-btn-paper flex h-8 w-8 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={14} />
          </button>
        </div>

        {/* 3D 分享链接直达条 */}
        {effectiveShareUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2c2520] bg-[#f7ebd1] px-4 py-2.5 text-xs sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <PixelIcon name="link" size={14} className="text-[#b8681f]" />
              <span className="font-semibold">3D 分享链接</span>
              {hideMetrics && (
                <span className="border border-[#2c2520] bg-[#d8eedf] px-1.5 py-0.5 text-[10px] font-bold text-[#1f5c3a]">
                  已隐藏 Token 数值
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  trackEvent('share_action', { action: 'copy_link' });
                  void copyText(effectiveShareUrl, 'url');
                }}
                className="px-btn-stamp flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold"
              >
                <PixelIcon name={copied === 'url' ? 'check' : 'copy'} size={12} />
                {copied === 'url' ? '已复制' : '复制链接'}
              </button>
              <a
                href={effectiveShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-btn-paper flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold"
              >
                <PixelIcon name="external" size={12} />
                打开展馆
              </a>
            </div>
          </div>
        )}

        {/* 隐私脱敏像素拨片开关条（默认开启） */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2c2520] bg-[#faf6ea] px-4 py-2 text-xs sm:px-5">
          <div className="flex items-center gap-2 text-[#241d18]">
            <PixelIcon name="shield" size={14} className="text-[#2d7a4f]" />
            <span className="font-semibold">隐藏 Token 数值（隐私模式）</span>
            <span className="hidden text-[11px] text-[#6b5e51] sm:inline">
              {hideMetrics ? '只展示成长阶梯和天数，不显示具体用量' : '海报和 3D 链接会显示具体有效 Token'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hideMetrics}
            aria-label="隐藏 Token 数值（隐私模式）"
            onClick={() => setHideMetrics((v) => !v)}
            className="flex cursor-pointer items-center gap-2 border-2 border-[#2c2520] bg-[#ece4cf] px-2 py-1 text-[11px] font-bold shadow-[2px_2px_0_#2c2520]"
          >
            <span
              className={`relative inline-flex h-4 w-8 items-center border-2 border-[#2c2520] transition-colors ${
                hideMetrics ? 'bg-[#2d7a4f]' : 'bg-[#bfb49a]'
              }`}
            >
              <span
                className={`block h-2.5 w-2.5 border border-[#2c2520] bg-[#faf6ea] transition-transform ${
                  hideMetrics ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span className={hideMetrics ? 'text-[#1f5c3a]' : 'text-[#6b5e51]'}>
              {hideMetrics ? '已开启' : '已关闭'}
            </span>
          </button>
        </div>

        {/* 版式 Tab + 纸面/星图双主题切换条 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2c2520] bg-[#f4efe1] px-4 py-2.5 text-xs sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('poster')}
              className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
                tab === 'poster' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              <PixelIcon name="card" size={13} />
              竖版
            </button>
            <button
              type="button"
              onClick={() => setTab('wide')}
              className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
                tab === 'wide' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              <PixelIcon name="cassette" size={13} />
              横版
            </button>
            <button
              type="button"
              onClick={() => setTab('badge')}
              className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${
                tab === 'badge' ? 'px-btn-stamp' : 'px-btn-paper'
              }`}
            >
              <PixelIcon name="badge" size={13} />
              GitHub 徽章
            </button>
          </div>

          {tab !== 'badge' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCardTheme('paper')}
                className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold ${
                  cardTheme === 'paper' ? 'px-btn-stamp' : 'px-btn-paper'
                }`}
              >
                <PixelIcon name="sun" size={12} />
                暖米白
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('observatory')}
                className={`flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-bold ${
                  cardTheme === 'observatory' ? 'px-btn-stamp' : 'px-btn-paper'
                }`}
              >
                <PixelIcon name="moon" size={12} />
                深靛蓝
              </button>
            </div>
          )}
        </div>

        {/* 内容预览区 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab !== 'badge' ? (
            <div className="space-y-4">
              <div className="px-paper-inset flex justify-center overflow-hidden p-4">
                <canvas
                  ref={previewCanvasRef}
                  className={
                    tab === 'poster'
                      ? 'pixel-canvas block max-h-[56vh] w-auto max-w-full object-contain shadow-[6px_6px_0_rgba(44,37,32,0.35)]'
                      : 'pixel-canvas block h-auto w-full max-w-[760px] shadow-[6px_6px_0_rgba(44,37,32,0.35)]'
                  }
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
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
                    className="px-btn-paper flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
                  >
                    <PixelIcon name={copied === 'link' ? 'check' : 'copy'} size={13} />
                    {copied === 'link' ? '已复制' : '复制配文'}
                  </button>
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
                    className="px-btn-stamp inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                  >
                    <PixelIcon name="download" size={13} />
                    保存 PNG
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="px-paper-frame space-y-2.5 p-4">
                <div className="text-sm font-semibold">徽章预览</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={badgeUrl} alt="Lingyu Pixel Planet Badge" className="h-6" style={{ imageRendering: 'pixelated' }} />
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
                <pre className="overflow-x-auto border-2 border-[#2c2520] bg-[#1b2437] p-3.5 font-mono text-[11px] leading-relaxed text-[#f3ecda] shadow-[3px_3px_0_#2c2520]">
                  {readmeMarkdown}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
