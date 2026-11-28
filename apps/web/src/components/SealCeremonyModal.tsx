'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  PLANET_THEME_LABELS,
  type AmbienceType,
  type MediumType,
  type PlanetConfig,
  type PlanetTheme,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

/** 8 种星球母题专属策展配色：展柜底色、亚克力折射边缘光、金属铭牌点缀色与文字对比度 */
const THEME_CURATOR_PALETTE: Record<
  PlanetTheme,
  {
    bgGradient: string;
    rimGlow: string;
    accent: string;
    badgeBg: string;
    isDarkCard: boolean;
    subtitle: string;
  }
> = {
  terran: {
    bgGradient: 'linear-gradient(145deg, #10251c 0%, #19382d 48%, #0d1c1b 100%)',
    rimGlow: 'rgba(134, 239, 172, 0.45)',
    accent: '#86efac',
    badgeBg: 'rgba(134, 239, 172, 0.14)',
    isDarkCard: true,
    subtitle: '生机翠陆 · 翡翠标本号',
  },
  archipelago: {
    bgGradient: 'linear-gradient(145deg, #0b2436 0%, #13415c 48%, #081a29 100%)',
    rimGlow: 'rgba(125, 211, 252, 0.48)',
    accent: '#7dd3fc',
    badgeBg: 'rgba(125, 211, 252, 0.14)',
    isDarkCard: true,
    subtitle: '蔚蓝群岛 · 沧海标本号',
  },
  desert_oasis: {
    bgGradient: 'linear-gradient(145deg, #2d1f11 0%, #4d341c 48%, #21160c 100%)',
    rimGlow: 'rgba(253, 211, 118, 0.5)',
    accent: '#fcd34d',
    badgeBg: 'rgba(252, 211, 77, 0.16)',
    isDarkCard: true,
    subtitle: '金色流沙 · 绿洲标本号',
  },
  frost_tundra: {
    bgGradient: 'linear-gradient(145deg, #102033 0%, #1e3b57 48%, #0b1624 100%)',
    rimGlow: 'rgba(186, 230, 253, 0.52)',
    accent: '#bae6fd',
    badgeBg: 'rgba(186, 230, 253, 0.16)',
    isDarkCard: true,
    subtitle: '极地冰原 · 霜晶标本号',
  },
  volcanic: {
    bgGradient: 'linear-gradient(145deg, #241011 0%, #451c17 48%, #170a0b 100%)',
    rimGlow: 'rgba(251, 146, 60, 0.52)',
    accent: '#fb923c',
    badgeBg: 'rgba(251, 146, 60, 0.16)',
    isDarkCard: true,
    subtitle: '炽焰地壳 · 熔核标本号',
  },
  ice_fire: {
    bgGradient: 'linear-gradient(145deg, #16182c 0%, #2e2038 48%, #122536 100%)',
    rimGlow: 'rgba(244, 162, 198, 0.48)',
    accent: '#fda4af',
    badgeBg: 'rgba(253, 164, 175, 0.15)',
    isDarkCard: true,
    subtitle: '冰火双极 · 奇点标本号',
  },
  toxic_mire: {
    bgGradient: 'linear-gradient(145deg, #1a1229 0%, #2c1c42 48%, #101f19 100%)',
    rimGlow: 'rgba(192, 132, 252, 0.5)',
    accent: '#c084fc',
    badgeBg: 'rgba(192, 132, 252, 0.16)',
    isDarkCard: true,
    subtitle: '荧光菌泽 · 孢子标本号',
  },
  astral_sea: {
    bgGradient: 'linear-gradient(145deg, #0c1028 0%, #1c2454 48%, #090b1d 100%)',
    rimGlow: 'rgba(165, 180, 252, 0.54)',
    accent: '#a5b4fc',
    badgeBg: 'rgba(165, 180, 252, 0.16)',
    isDarkCard: true,
    subtitle: '液态星海 · 星穹标本号',
  },
};

export function SealCeremonyModal({
  open,
  planetNumber,
  planet,
  runtimeTiles,
  litDays,
  totalTokens,
  peakDayTokens,
  dominantAmbience,
  mediumCounts,
  busy,
  isSandboxPreview,
  onClose,
  onConfirmSeal,
}: {
  open: boolean;
  planetNumber: number;
  planet: PlanetConfig;
  runtimeTiles: PlanetTileRuntime[];
  litDays: number;
  totalTokens: number;
  peakDayTokens: number;
  dominantAmbience: AmbienceType;
  mediumCounts: Partial<Record<MediumType, number>>;
  busy: boolean;
  isSandboxPreview: boolean;
  onClose: () => void;
  onConfirmSeal: () => void;
}) {
  const planetCvRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PlanetRenderer | null>(null);
  const [tilt, setTilt] = useState({ rx: 6, ry: -12 });
  const [autoSpin, setAutoSpin] = useState(true);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });

  // 在亚克力展柜内部实时渲染缓缓自转的像素星球标本！
  useEffect(() => {
    if (!open) return;
    const cv = planetCvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!rendererRef.current) rendererRef.current = new PlanetRenderer();
    const imgData = ctx.createImageData(PLANET_W, PLANET_H);
    let raf = 0;
    let t = 0;
    let rotY = 0.5;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67;
      last = now;
      t += dt / 60;
      rotY += 0.0085 * dt;
      rendererRef.current!.renderFrame(ctx, imgData, planet, runtimeTiles, rotY, 0.22, -1, -1, true, t);
      if (autoSpin && !dragRef.current.active) {
        setTilt({
          rx: Math.sin(t * 0.85) * 6 + 3,
          ry: Math.sin(t * 0.65) * 18,
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, planet, runtimeTiles, autoSpin]);

  if (!open) return null;

  const pal = THEME_CURATOR_PALETTE[planet.theme];
  const entries = (Object.entries(mediumCounts) as Array<[MediumType, number]>).sort((a, b) => b[1] - a[1]);
  const totalBlocks = Math.max(1, entries.reduce((acc, [, n]) => acc + n, 0));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setAutoSpin(false);
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    setTilt((prev) => ({
      rx: Math.max(-24, Math.min(24, prev.rx - dy * 0.35)),
      ry: Math.max(-38, Math.min(38, prev.ry + dx * 0.4)),
    }));
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  // 根据 3D 倾斜角实时偏移亚克力玻璃反光扫光带
  const sheenPos = 50 + tilt.ry * 1.4 - tilt.rx * 0.8;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-2xl flex-col items-center gap-5 md:flex-row md:items-stretch"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 左侧：2.5D 可拖拽旋转亚克力标本展柜 */}
        <div
          className="flex flex-1 flex-col items-center justify-center"
          style={{ perspective: '1100px' }}
        >
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transformStyle: 'preserve-3d',
              background: pal.bgGradient,
              boxShadow: `0 28px 60px rgba(0,0,0,0.52), 0 0 0 1px rgba(255,255,255,0.22) inset, 0 0 38px ${pal.rimGlow}`,
            }}
            className="relative flex w-[310px] cursor-grab flex-col justify-between overflow-hidden rounded-[26px] border border-white/25 p-5 text-white select-none active:cursor-grabbing"
          >
            {/* 亚克力厚玻璃内折射边框与动态扫光层 */}
            <div
              className="pointer-events-none absolute inset-0 rounded-[26px]"
              style={{
                background: `linear-gradient(118deg, transparent ${sheenPos - 24}%, rgba(255,255,255,0.22) ${sheenPos}%, transparent ${sheenPos + 24}%)`,
              }}
            />
            <div className="pointer-events-none absolute inset-[6px] rounded-[20px] border border-white/15" />

            {/* 顶部标本雕刻编号 */}
            <div className="relative z-10 flex items-center justify-between text-[10px] tracking-widest uppercase">
              <span className="font-mono text-white/75">
                LINGYU SPECIMEN #{String(planetNumber).padStart(2, '0')}
              </span>
              <span
                style={{ backgroundColor: pal.badgeBg, color: pal.accent }}
                className="rounded-full px-2 py-0.5 font-semibold"
              >
                {PLANET_THEME_LABELS[planet.theme]}
              </span>
            </div>

            {/* 中央悬浮旋转像素星球本体 */}
            <div
              className="relative z-10 my-3 flex items-center justify-center"
              style={{ transform: 'translateZ(26px)' }}
            >
              <div
                className="pointer-events-none absolute h-44 w-44 rounded-full blur-2xl"
                style={{ background: pal.rimGlow, opacity: 0.45 }}
              />
              <canvas
                ref={planetCvRef}
                width={PLANET_W}
                height={PLANET_H}
                className="pixel-canvas relative h-52 w-52 drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]"
              />
            </div>

            {/* 底部亚克力底座铭牌 */}
            <div
              className="relative z-10 flex flex-col gap-2 rounded-2xl border border-white/15 bg-black/28 p-3 backdrop-blur-sm"
              style={{ transform: 'translateZ(14px)' }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-base font-bold tracking-tight">{planet.name}</span>
                <span className="font-mono text-[10px] text-white/65">{planet.seed}</span>
              </div>
              <div className="text-[11px] text-white/70">{pal.subtitle}</div>
              {/* 30 块生态光谱色带 */}
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/15">
                {entries.map(([m, count]) => (
                  <div
                    key={m}
                    title={`${MEDIUM_REGISTRY[m].name} ${count} 块`}
                    style={{
                      width: `${(count / totalBlocks) * 100}%`,
                      backgroundColor: MEDIUM_REGISTRY[m].chip,
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-white/75">
                <span>{litDays}/30 DAYS</span>
                <span>{fmtTokens(totalTokens)} TOKENS</span>
                <span>{AMBIENCE_REGISTRY[dominantAmbience].label}型</span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 text-[11px] text-white/75">
            <span>👆 拖拽展柜 3D 旋转赏玩</span>
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="cursor-pointer rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] text-white hover:bg-white/20"
            >
              {autoSpin ? '⏸ 暂停自摆' : '▶ 恢复自摆'}
            </button>
          </div>
        </div>

        {/* 右侧：与星球母题底色呼应的策展档案与封存操作卡 */}
        <div
          style={{
            background: pal.bgGradient,
            boxShadow: `0 20px 50px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.16) inset`,
          }}
          className="flex w-full flex-col justify-between gap-4 rounded-3xl p-5 text-white md:w-[270px]"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/75">封存策展档案</span>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-full border border-white/20 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-white/8 p-2.5">
                <div className="text-[10px] text-white/65">累计有效 Token</div>
                <div className="font-mono text-sm font-bold" style={{ color: pal.accent }}>
                  {fmtTokens(totalTokens)}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/8 p-2.5">
                <div className="text-[10px] text-white/65">单日巅峰消耗</div>
                <div className="font-mono text-sm font-bold">{fmtTokens(peakDayTokens)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/8 p-2.5">
                <div className="text-[10px] text-white/65">已点亮板块</div>
                <div className="font-mono text-sm font-bold">{litDays} / 30</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/8 p-2.5">
                <div className="text-[10px] text-white/65">主力编码时段</div>
                <div className="text-sm font-bold">{AMBIENCE_REGISTRY[dominantAmbience].label}</div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] text-white/70">星球生态构成</div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {entries.slice(0, 6).map(([m, count]) => (
                  <span
                    key={m}
                    className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-white/90"
                  >
                    {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name} ×{count}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmSeal}
              style={{ backgroundColor: pal.accent }}
              className="w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold text-zinc-950 shadow-md transition hover:brightness-105 disabled:opacity-50"
            >
              {busy
                ? '封存归档中…'
                : isSandboxPreview
                  ? '✨ 结束沙盒预览'
                  : `🌌 封存入星系 · 开启第 ${planetNumber + 1} 颗`}
            </button>
            {isSandboxPreview && (
              <p className="text-center text-[10px] text-white/60">
                当前为创意沙盒预览，切至「🌱 真实养成」满 30 天即可永久封存
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
