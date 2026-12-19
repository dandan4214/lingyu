'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  generatePlanetEpilogue,
  type AmbienceType,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';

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
  /** 30 天点亮状态数组（可选，用于绘制星轨点阵） */
  litFlags?: boolean[];
  /** 各地貌数量分布（可选，用于绘制地貌 DNA 色带） */
  mediumCounts?: Partial<Record<MediumType, number>>;
  /** 实时画布（星球或今日地皮）引用，用于高清晰度无损合成海报 */
  sourceCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const MEDIUM_CN: Record<MediumType, string> = {
  land: '青翠陆地',
  water: '深蓝海洋',
  coast: '阳光滨海',
  sand: '金色沙原',
  lava: '熔岩火域',
  swamp: '荧光幽沼',
  ice: '极地冰海',
  starlight: '星辉秘境',
};

const MEDIUM_HEX: Record<MediumType, string> = {
  land: '#5db870',
  water: '#38bdf8',
  coast: '#2dd4bf',
  sand: '#f5be62',
  lava: '#fb7145',
  swamp: '#a78bfa',
  ice: '#bae6fd',
  starlight: '#c084fc',
};

const THEME_POSTER_STYLE: Record<
  PlanetTheme,
  { bg0: string; bg1: string; bg2: string; accent: string; glow: string }
> = {
  terran: { bg0: '#0a1f1b', bg1: '#102925', bg2: '#091318', accent: '#86efac', glow: 'rgba(74, 222, 128, 0.24)' },
  archipelago: { bg0: '#0a2234', bg1: '#0d2b44', bg2: '#07121e', accent: '#7dd3fc', glow: 'rgba(56, 189, 248, 0.26)' },
  desert_oasis: { bg0: '#2d1c0d', bg1: '#22150c', bg2: '#120b07', accent: '#fcd34d', glow: 'rgba(251, 191, 36, 0.24)' },
  frost_tundra: { bg0: '#10253a', bg1: '#152d47', bg2: '#09121e', accent: '#bae6fd', glow: 'rgba(125, 211, 252, 0.28)' },
  volcanic: { bg0: '#2c1110', bg1: '#200c0e', bg2: '#100709', accent: '#fb923c', glow: 'rgba(249, 115, 22, 0.25)' },
  ice_fire: { bg0: '#22142b', bg1: '#171a30', bg2: '#0c1322', accent: '#fda4af', glow: 'rgba(244, 114, 182, 0.25)' },
  toxic_mire: { bg0: '#13241c', bg1: '#181c2e', bg2: '#0b1018', accent: '#a7f3d0', glow: 'rgba(110, 231, 183, 0.24)' },
  astral_sea: { bg0: '#14122b', bg1: '#1c1738', bg2: '#0b0a1a', accent: '#d8b4fe', glow: 'rgba(192, 132, 252, 0.28)' },
};

/** Canvas 中文自动换行绘制辅助函数 */
function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4,
): number {
  let line = '';
  let curY = y;
  let linesDrawn = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      linesDrawn++;
      if (linesDrawn >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = ch;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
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
  sourceCanvasRef,
}: ShareCardProps) {
  const [tab, setTab] = useState<'poster' | 'wide' | 'badge'>('poster');
  const [cardDataUrl, setCardDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<'md' | 'link' | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
      }),
    [planetNumber, planetSeed, planetName, theme, ambience, litDays, totalTokens, peakDayTokens, mediumCounts],
  );

  const badgeUrl = useMemo(() => {
    const label = encodeURIComponent(`Lingyu Planet #${planetNumber}`);
    const msg = encodeURIComponent(`${litDays}/30 days · ${fmtTokens(totalTokens)} tokens`);
    return `https://img.shields.io/badge/${label}-${msg}-f59e0b?style=for-the-badge&labelColor=18181b`;
  }, [planetNumber, litDays, totalTokens]);

  const readmeMarkdown = useMemo(() => {
    return [
      `<!-- 灵屿 · Token 驱动 2.5D 像素星球 -->`,
      `[![Lingyu Pixel Planet](${badgeUrl})](https://github.com)`,
      `> 🪐 **${planetName}** ${epilogue.headline} · 今日奇观：**${landmarkName || MEDIUM_CN[medium]}**（${tierLabel}）`,
      `> _${epilogue.body}_`,
    ].join('\n');
  }, [badgeUrl, planetName, epilogue, landmarkName, medium, tierLabel]);

  // 绘制高颜值博物馆级分享海报（支持竖版 720×1040 与横版 1080×600）
  useEffect(() => {
    if (!open || tab === 'badge') return;
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const pal = THEME_POSTER_STYLE[theme] ?? THEME_POSTER_STYLE.terran;
    const src = sourceCanvasRef.current;
    const flags = litFlags && litFlags.length === 30
      ? litFlags
      : Array.from({ length: 30 }, (_, i) => i < litDays);

    if (tab === 'poster') {
      // ========== 竖版星穹策展海报 720×1040（适合小红书/朋友圈/保存收藏） ==========
      const W = 720;
      const H = 1040;
      cv.width = W;
      cv.height = H;

      const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
      bg.addColorStop(0, pal.bg0);
      bg.addColorStop(0.55, pal.bg1);
      bg.addColorStop(1, pal.bg2);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // 顶部中心星球光晕
      const rad = ctx.createRadialGradient(W / 2, 315, 30, W / 2, 315, 290);
      rad.addColorStop(0, pal.glow);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, W, 620);

      // 精致像素星尘
      for (let i = 0; i < 88; i++) {
        const sx = ((i * 197 + 53) % (W - 60)) + 30;
        const sy = ((i * 113 + 37) % (H - 80)) + 40;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 240, 196, 0.42)' : 'rgba(210, 232, 255, 0.22)';
        const sz = i % 7 === 0 ? 3 : 2;
        ctx.fillRect(sx, sy, sz, sz);
      }

      // 博物馆双层细金边画框
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      // 顶栏策展编号
      ctx.fillStyle = pal.accent;
      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`LINGYU · PIXEL PLANET ARCHIVE`, 54, 68);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(`NO.${String(planetNumber).padStart(2, '0')} / ${planetSeed}`, W - 54, 68);
      ctx.textAlign = 'left';

      // 天文轨道细环装饰
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(W / 2, 315, 206, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(W / 2, 315, 224, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 核心实时像素星球/地皮画布（最近邻锐利放大）
      if (src && src.width > 0 && src.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxBox = 372;
        const scale = Math.min(maxBox / src.width, maxBox / src.height);
        const dw = Math.round(src.width * scale);
        const dh = Math.round(src.height * scale);
        ctx.drawImage(src, Math.round((W - dw) / 2), Math.round(315 - dh / 2), dw, dh);
        ctx.imageSmoothingEnabled = true;
      }

      // 星球主标题 + 诗意副题
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(planetName, W / 2, 576);

      ctx.fillStyle = pal.accent;
      ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(epilogue.headline, W / 2, 610);
      ctx.textAlign = 'left';

      // 诗意星球结语卡片
      const epX = 56;
      const epY = 636;
      const epW = W - 112;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.fillRect(epX, epY, epW, 118);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(epX, epY, 3, 118);
      ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
      ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      drawWrappedText(ctx, epilogue.body, epX + 20, epY + 32, epW - 40, 26, 4);

      // 30 天星轨点阵（3×10）+ 三项核心数据
      const statY = 782;
      const drawCol = (cx: number, label: string, val: string, accent = false) => {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillText(label, cx, statY);
        ctx.fillStyle = accent ? pal.accent : '#ffffff';
        ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(val, cx, statY + 32);
      };
      drawCol(58, '点亮天数', `${litDays}/30`, true);
      drawCol(244, '今日能量', fmtTokens(todayTokens));
      drawCol(424, '星球累计 Token', fmtTokens(totalTokens));

      // 30 天点亮星轨点阵（右下角精致排列）
      ctx.fillStyle = 'rgba(203, 213, 225, 0.62)';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('30-DAY ORBIT MATRIX', 58, 862);
      for (let i = 0; i < 30; i++) {
        const col = i % 15;
        const row = Math.floor(i / 15);
        const dx = 64 + col * 41;
        const dy = 884 + row * 22;
        ctx.beginPath();
        ctx.arc(dx, dy, flags[i] ? 5.2 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = flags[i] ? pal.accent : 'rgba(255,255,255,0.16)';
        ctx.fill();
      }

      // 8 地貌生态 DNA 色带
      const entries = Object.entries(mediumCounts ?? {}).filter(([, c]) => (c ?? 0) > 0) as Array<[MediumType, number]>;
      const totalTiles = entries.reduce((s, [, c]) => s + c, 0);
      if (totalTiles > 0) {
        let bx = 58;
        const bw = W - 116;
        for (const [m, count] of entries) {
          const segW = Math.max(4, Math.round((count / totalTiles) * bw));
          ctx.fillStyle = MEDIUM_HEX[m] ?? '#94a3b8';
          ctx.fillRect(bx, 934, segW - 2, 5);
          bx += segW;
        }
      }

      // 底部策展落款
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(epilogue.signature, 58, H - 48);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillText(`灵屿 LINGYU · ${new Date().toISOString().slice(0, 10)}`, W - 58, H - 48);
      ctx.textAlign = 'left';
    } else {
      // ========== 横版极简策展展卡 1080×600（适合 X / 微博 / 博客 / 周报） ==========
      const W = 1080;
      const H = 600;
      cv.width = W;
      cv.height = H;

      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, pal.bg0);
      bg.addColorStop(0.55, pal.bg1);
      bg.addColorStop(1, pal.bg2);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const rad = ctx.createRadialGradient(270, H / 2, 20, 270, H / 2, 280);
      rad.addColorStop(0, pal.glow);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, 560, H);

      for (let i = 0; i < 72; i++) {
        const sx = ((i * 193 + 41) % (W - 48)) + 24;
        const sy = ((i * 107 + 29) % (H - 48)) + 24;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 240, 196, 0.35)' : 'rgba(210, 232, 255, 0.22)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(20, 20, W - 40, H - 40);

      // 左侧轨道环与像素画布
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(270, H / 2 - 8, 196, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (src && src.width > 0 && src.height > 0) {
        ctx.imageSmoothingEnabled = false;
        const maxBox = 368;
        const scale = Math.min(maxBox / src.width, maxBox / src.height);
        const dw = Math.round(src.width * scale);
        const dh = Math.round(src.height * scale);
        ctx.drawImage(src, Math.round(270 - dw / 2), Math.round(H / 2 - 8 - dh / 2), dw, dh);
        ctx.imageSmoothingEnabled = true;
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(`地貌：${MEDIUM_CN[medium]} · ${landmarkName || tierLabel}`, 270, H - 46);
      ctx.textAlign = 'left';

      // 右侧排版区
      const rx = 524;
      const rw = 500;
      ctx.fillStyle = pal.accent;
      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`LINGYU · TOKEN PIXEL PLANET #${String(planetNumber).padStart(2, '0')}`, rx, 84);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 36px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(planetName, rx, 134);

      ctx.fillStyle = pal.accent;
      ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(epilogue.headline, rx, 168);

      // 星球诗意结语
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.fillRect(rx, 192, rw, 126);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(rx, 192, 3, 126);
      ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
      ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      drawWrappedText(ctx, epilogue.body, rx + 20, 224, rw - 38, 27, 4);

      // 核心指标
      const boxY = 346;
      const drawStat = (x: number, w: number, label: string, val: string, accent = false) => {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, boxY, w, 82);
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.strokeRect(x, boxY, w, 82);
        ctx.fillStyle = 'rgba(203,213,225,0.7)';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillText(label, x + 16, boxY + 28);
        ctx.fillStyle = accent ? pal.accent : '#ffffff';
        ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(val, x + 16, boxY + 62);
      };
      drawStat(rx, 154, '点亮进度', `${litDays}/30`, true);
      drawStat(rx + 170, 154, '今日 Token', fmtTokens(todayTokens));
      drawStat(rx + 340, 160, '累计 Token', fmtTokens(totalTokens));

      // 30 天点阵条
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = flags[i] ? pal.accent : 'rgba(255,255,255,0.15)';
        ctx.fillRect(rx + i * 16.7, 458, 12, 6);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`✦ 100% Local-First · Zero Prompt Upload · SEED ${planetSeed}`, rx, 514);
      ctx.fillStyle = 'rgba(255,255,255,0.36)';
      ctx.fillText(epilogue.signature, rx, 540);
    }

    setCardDataUrl(cv.toDataURL('image/png'));
  }, [open, tab, planetNumber, planetSeed, planetName, theme, litDays, todayTokens, totalTokens, tierLabel, landmarkName, medium, epilogue, litFlags, mediumCounts, sourceCanvasRef]);

  if (!open) return null;

  const copyText = async (text: string, kind: 'md' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="text-base">✨</span>
            <div>
              <h2 className="text-sm font-semibold">灵屿 · 博物馆级星球分享海报</h2>
              <p className="text-[11px] text-zinc-400">内置专属诗意星球结语、30 天星轨点阵与高清无损像素合成</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* 版式切换 */}
        <div className="flex flex-wrap gap-2 border-b border-zinc-800 bg-zinc-950/60 px-5 py-2.5 text-xs">
          <button
            onClick={() => setTab('poster')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${tab === 'poster' ? 'bg-amber-500 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}`}
          >
            🌌 竖版星穹海报（小红书 / 朋友圈）
          </button>
          <button
            onClick={() => setTab('wide')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${tab === 'wide' ? 'bg-amber-500 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}`}
          >
            🖼️ 横版策展展卡（X / 微博 / 周报）
          </button>
          <button
            onClick={() => setTab('badge')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${tab === 'badge' ? 'bg-amber-500 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}`}
          >
            🏷️ GitHub README 徽章
          </button>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab !== 'badge' ? (
            <div className="space-y-4">
              <div className="flex justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-inner">
                <canvas
                  ref={previewCanvasRef}
                  className={tab === 'poster' ? 'block max-h-[58vh] w-auto rounded-lg shadow-xl' : 'block h-auto w-full rounded-lg shadow-xl'}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-zinc-400">
                  {tab === 'poster' ? '720×1040 竖版高清策展海报' : '1080×600 横版高清策展展卡'} · 像素最近邻锐利无损导出
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => copyText(`${epilogue.tagline}\n${epilogue.headline}\n${epilogue.body}`, 'link')}
                    className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
                  >
                    {copied === 'link' ? '✓ 已复制诗意配文' : '📋 复制星球结语配文'}
                  </button>
                  <a
                    href={cardDataUrl || '#'}
                    download={`lingyu-${tab}-planet-${planetNumber}-${planetSeed}.png`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-amber-400"
                  >
                    ⬇ 下载高清 PNG 海报
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5">
                <div className="text-[11px] font-medium text-zinc-400">徽章与结语实时预览</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={badgeUrl} alt="Lingyu Badge" className="h-7 rounded" />
                <p className="text-xs font-medium text-amber-300">
                  🪐 {planetName} {epilogue.headline}
                </p>
                <p className="text-xs leading-relaxed text-zinc-300">{epilogue.body}</p>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs text-zinc-400">
                  <span>粘贴到你的 GitHub Profile README.md</span>
                  <button
                    onClick={() => copyText(readmeMarkdown, 'md')}
                    className="cursor-pointer rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                  >
                    {copied === 'md' ? '✓ 已复制 Markdown' : '📋 一键复制 Markdown'}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-[11px] leading-relaxed text-emerald-300">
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
