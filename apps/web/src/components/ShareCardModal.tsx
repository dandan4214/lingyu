'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AMBIENCE_REGISTRY } from '@/renderer/palettes';
import type { AmbienceType, MediumType } from '@lingyu/engine';

export interface ShareCardProps {
  open: boolean;
  onClose: () => void;
  planetNumber: number;
  planetSeed: string;
  planetName: string;
  litDays: number;
  todayTokens: number;
  totalTokens: number;
  tierLabel: string;
  landmarkName: string;
  medium: MediumType;
  ambience: AmbienceType;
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
  swamp: '迷雾幽沼',
  ice: '极地冰海',
  starlight: '星辉秘境',
};

export function ShareCardModal({
  open,
  onClose,
  planetNumber,
  planetSeed,
  planetName,
  litDays,
  todayTokens,
  totalTokens,
  tierLabel,
  landmarkName,
  medium,
  ambience,
  sourceCanvasRef,
}: ShareCardProps) {
  const [tab, setTab] = useState<'card' | 'badge'>('card');
  const [cardDataUrl, setCardDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<'md' | 'link' | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const badgeUrl = useMemo(() => {
    const label = encodeURIComponent(`Lingyu Planet #${planetNumber}`);
    const msg = encodeURIComponent(`${litDays}/30 days · ${fmtTokens(totalTokens)} tokens`);
    return `https://img.shields.io/badge/${label}-${msg}-f59e0b?style=for-the-badge&labelColor=18181b`;
  }, [planetNumber, litDays, totalTokens]);

  const readmeMarkdown = useMemo(() => {
    return [
      `<!-- 灵屿 · Token 驱动 2.5D 像素星球 -->`,
      `[![Lingyu Pixel Planet](${badgeUrl})](https://github.com)`,
      `> 🪐 **${planetName}**（种子 \`${planetSeed}\`）· 今日奇观：**${landmarkName || MEDIUM_CN[medium]}**（${tierLabel}）`,
    ].join('\n');
  }, [badgeUrl, planetName, planetSeed, landmarkName, medium, tierLabel]);

  // 实时绘制 900×520 高清像素风分享名片
  useEffect(() => {
    if (!open || tab !== 'card') return;
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const W = 900;
    const H = 520;
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const isDark = AMBIENCE_REGISTRY[ambience]?.isDark ?? true;
    // 背景宇宙渐变
    const grad = ctx.createLinearGradient(0, 0, W, H);
    if (isDark) {
      grad.addColorStop(0, '#0f1320');
      grad.addColorStop(0.55, '#171e30');
      grad.addColorStop(1, '#1e1b2e');
    } else {
      grad.addColorStop(0, '#141926');
      grad.addColorStop(0.55, '#1d2738');
      grad.addColorStop(1, '#222b3d');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 细腻像素星点背景
    for (let i = 0; i < 64; i++) {
      const sx = ((i * 173 + 47) % (W - 40)) + 20;
      const sy = ((i * 97 + 31) % (H - 40)) + 20;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 163, 0.35)' : 'rgba(186, 224, 255, 0.25)';
      ctx.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }

    // 柔和外框线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    // 左侧展示画布圆角底框
    const boxX = 44;
    const boxY = 48;
    const boxW = 412;
    const boxH = 384;
    ctx.fillStyle = 'rgba(9, 12, 20, 0.55)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // 贴入实时像素星球 / 地皮画布（最近邻放大保持锐利像素边缘）
    const src = sourceCanvasRef.current;
    if (src && src.width > 0 && src.height > 0) {
      ctx.imageSmoothingEnabled = false;
      const scale = Math.min((boxW - 24) / src.width, (boxH - 24) / src.height);
      const dw = Math.round(src.width * scale);
      const dh = Math.round(src.height * scale);
      const dx = boxX + Math.round((boxW - dw) / 2);
      const dy = boxY + Math.round((boxH - dh) / 2);
      ctx.drawImage(src, dx, dy, dw, dh);
      ctx.imageSmoothingEnabled = true;
    }

    // 左侧底标
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`地貌：${MEDIUM_CN[medium]}  ·  今日奇观：${landmarkName || '自然微生态'}`, boxX + 14, boxY + boxH - 14);

    // 右侧策展文案区
    const rx = 492;
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`LINGYU · TOKEN PIXEL PLANET  #${planetNumber}`, rx, 82);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(planetName, rx, 126);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`SEED: ${planetSeed}   ·   TIER: ${tierLabel}`, rx, 158);

    // 30 天点亮进度条
    const pct = Math.min(1, Math.max(0, litDays / 30));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`星球点亮进度`, rx, 206);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`${litDays} / 30 天`, rx + 278, 206);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(rx, 218, 356, 12);
    const barGrad = ctx.createLinearGradient(rx, 0, rx + 356, 0);
    barGrad.addColorStop(0, '#f59e0b');
    barGrad.addColorStop(1, '#fde047');
    ctx.fillStyle = barGrad;
    ctx.fillRect(rx, 218, Math.round(356 * pct), 12);

    // 核心数据双卡片
    const drawStatBox = (x: number, y: number, w: number, label: string, val: string) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(x, y, w, 78);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.strokeRect(x, y, w, 78);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
      ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(label, x + 16, y + 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(val, x + 16, y + 60);
    };
    drawStatBox(rx, 256, 170, '今日 AI Token', fmtTokens(todayTokens));
    drawStatBox(rx + 186, 256, 170, '星球累计 Token', fmtTokens(totalTokens));

    // 底部宣言与引导传播语
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('「每天 1,000 Token，在桌面长出一颗独一无二的 2.5D 像素星球」', rx, 386);

    ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('✦ 100% Local-First · Zero Prompt Upload · 灵屿 Lingyu', rx, 418);

    // 底部版权横条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`GENERATED AT ${new Date().toISOString().slice(0, 10)}  ·  136 HANDCRAFTED PIXEL LANDMARKS`, 44, H - 36);

    setCardDataUrl(cv.toDataURL('image/png'));
  }, [open, tab, planetNumber, planetSeed, planetName, litDays, todayTokens, totalTokens, tierLabel, landmarkName, medium, ambience, sourceCanvasRef]);

  if (!open) return null;

  const copyText = async (text: string, kind: 'md' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="text-base">📤</span>
            <div>
              <h2 className="text-sm font-semibold">分享我的灵屿像素星球</h2>
              <p className="text-[11px] text-zinc-400">生成高清策展名片或复制 GitHub README 动态徽章，分享你的 AI 创造力</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Tab 切换 */}
        <div className="flex gap-2 border-b border-zinc-800 bg-zinc-950/50 px-5 py-2.5 text-xs">
          <button
            onClick={() => setTab('card')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${tab === 'card' ? 'bg-amber-500 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}`}
          >
            🖼️ 高清星球名片（PNG）
          </button>
          <button
            onClick={() => setTab('badge')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${tab === 'badge' ? 'bg-amber-500 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}`}
          >
            🏷️ GitHub README 动态徽章
          </button>
        </div>

        {/* 内容区 */}
        <div className="p-5">
          {tab === 'card' ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-inner">
                <canvas ref={previewCanvasRef} className="block h-auto w-full" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-zinc-400">
                  900×520 高清无损像素名片 · 适合发朋友圈 / X / 小红书 / 团队周报
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => copyText(`我在用「灵屿 Lingyu」把每天的 AI Token 养成 2.5D 像素星球！目前已点亮 ${litDays}/30 天，累计 ${fmtTokens(totalTokens)} Token，今日奇观：${landmarkName || MEDIUM_CN[medium]} 🪐`, 'link')}
                    className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
                  >
                    {copied === 'link' ? '✓ 已复制配文' : '📋 复制分享配文'}
                  </button>
                  <a
                    href={cardDataUrl || '#'}
                    download={`lingyu-planet-${planetNumber}-${planetSeed}.png`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-amber-400"
                  >
                    ⬇ 下载高清 PNG 名片
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                <div className="mb-2 text-[11px] font-medium text-zinc-400">徽章实时预览</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={badgeUrl} alt="Lingyu Badge" className="h-7 rounded" />
                <p className="mt-2.5 text-xs text-zinc-300">
                  🪐 <strong>{planetName}</strong>（种子 <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-amber-300">{planetSeed}</code>）· 今日奇观：<strong>{landmarkName || MEDIUM_CN[medium]}</strong>（{tierLabel}）
                </p>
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
