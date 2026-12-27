'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  generatePlanetEpilogue,
  PLANET_THEME_LABELS,
  type AmbienceType,
  type MediumType,
  type PlanetConfig,
  type PlanetTheme,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { MEDIUM_PIXEL_ICON, PixelIcon, type PixelIconName } from '@/components/PixelIcons';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

/** 根据电脑当前本地时间推导实时天光色调层（清晨 / 正午 / 黄昏 / 深夜） */
function getLocalClockSky(now: Date): {
  label: string;
  iconName: PixelIconName;
  timeText: string;
  skyOverlay: string;
  modalBg: string;
} {
  const h = now.getHours();
  const timeText = `${String(h).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (h >= 5 && h <= 10) {
    return {
      label: '清晨天光',
      iconName: 'sunrise',
      timeText,
      skyOverlay: 'radial-gradient(circle at 26% 18%, rgba(255, 206, 158, 0.32), transparent 56%)',
      modalBg: 'radial-gradient(circle at 50% 25%, rgba(62, 52, 74, 0.78), rgba(16, 18, 28, 0.86))',
    };
  }
  if (h >= 11 && h <= 16) {
    return {
      label: '正午晴空',
      iconName: 'sun',
      timeText,
      skyOverlay: 'radial-gradient(circle at 30% 16%, rgba(186, 230, 253, 0.28), transparent 58%)',
      modalBg: 'radial-gradient(circle at 50% 20%, rgba(28, 52, 74, 0.76), rgba(11, 18, 28, 0.86))',
    };
  }
  if (h >= 17 && h <= 20) {
    return {
      label: '黄昏暮色',
      iconName: 'sunset',
      timeText,
      skyOverlay: 'radial-gradient(circle at 72% 20%, rgba(251, 146, 92, 0.32), transparent 58%)',
      modalBg: 'radial-gradient(circle at 55% 24%, rgba(66, 36, 46, 0.8), rgba(14, 12, 22, 0.88))',
    };
  }
  return {
    label: '深夜星光',
    iconName: 'moon',
    timeText,
    skyOverlay: 'radial-gradient(circle at 50% 18%, rgba(129, 140, 248, 0.24), transparent 60%)',
    modalBg: 'radial-gradient(circle at 50% 30%, rgba(18, 22, 46, 0.82), rgba(6, 8, 16, 0.92))',
  };
}

/** 8 种星球母题专属策展配色（与透明底像素星球自然融为一体，绝无生硬黑框） */
const THEME_CURATOR_PALETTE: Record<
  PlanetTheme,
  {
    bgGradient: string;
    rimGlow: string;
    haloColor: string;
    accent: string;
    badgeBg: string;
    subtitle: string;
  }
> = {
  terran: {
    bgGradient: 'linear-gradient(155deg, #16362b 0%, #102622 52%, #0a1718 100%)',
    rimGlow: 'rgba(134, 239, 172, 0.42)',
    haloColor: 'rgba(74, 222, 128, 0.28)',
    accent: '#86efac',
    badgeBg: 'rgba(134, 239, 172, 0.16)',
    subtitle: '绿野生态 · 翡翠号',
  },
  archipelago: {
    bgGradient: 'linear-gradient(155deg, #103a54 0%, #0b263c 52%, #071624 100%)',
    rimGlow: 'rgba(125, 211, 252, 0.45)',
    haloColor: 'rgba(56, 189, 248, 0.3)',
    accent: '#7dd3fc',
    badgeBg: 'rgba(125, 211, 252, 0.16)',
    subtitle: '蔚蓝群岛 · 晴海号',
  },
  desert_oasis: {
    bgGradient: 'linear-gradient(155deg, #493018 0%, #2d1e10 52%, #191109 100%)',
    rimGlow: 'rgba(253, 211, 118, 0.45)',
    haloColor: 'rgba(251, 191, 36, 0.26)',
    accent: '#fcd34d',
    badgeBg: 'rgba(252, 211, 77, 0.16)',
    subtitle: '沙海绿洲 · 金沙号',
  },
  frost_tundra: {
    bgGradient: 'linear-gradient(155deg, #1c3a56 0%, #12253a 52%, #09131f 100%)',
    rimGlow: 'rgba(186, 230, 253, 0.48)',
    haloColor: 'rgba(125, 211, 252, 0.3)',
    accent: '#bae6fd',
    badgeBg: 'rgba(186, 230, 253, 0.16)',
    subtitle: '冰雪冻原 · 霜晶号',
  },
  volcanic: {
    bgGradient: 'linear-gradient(155deg, #421a16 0%, #271011 52%, #14080a 100%)',
    rimGlow: 'rgba(251, 146, 60, 0.46)',
    haloColor: 'rgba(249, 115, 22, 0.28)',
    accent: '#fb923c',
    badgeBg: 'rgba(251, 146, 60, 0.16)',
    subtitle: '火山熔岩 · 赤焰号',
  },
  ice_fire: {
    bgGradient: 'linear-gradient(155deg, #2d1e38 0%, #1a1b30 52%, #0e1c2c 100%)',
    rimGlow: 'rgba(244, 162, 198, 0.45)',
    haloColor: 'rgba(244, 114, 182, 0.26)',
    accent: '#fda4af',
    badgeBg: 'rgba(253, 164, 175, 0.16)',
    subtitle: '冰火双面 · 双生号',
  },
  toxic_mire: {
    bgGradient: 'linear-gradient(155deg, #2e1c47 0%, #1c132d 52%, #0d1a16 100%)',
    rimGlow: 'rgba(192, 132, 252, 0.46)',
    haloColor: 'rgba(168, 85, 247, 0.28)',
    accent: '#c084fc',
    badgeBg: 'rgba(192, 132, 252, 0.16)',
    subtitle: '荧光菌泽 · 孢子号',
  },
  astral_sea: {
    bgGradient: 'linear-gradient(155deg, #1b2454 0%, #101536 52%, #07091a 100%)',
    rimGlow: 'rgba(165, 180, 252, 0.5)',
    haloColor: 'rgba(129, 140, 248, 0.3)',
    accent: '#a5b4fc',
    badgeBg: 'rgba(165, 180, 252, 0.16)',
    subtitle: '星尘夜海 · 星海号',
  },
};

export function SealCeremonyModal({
  open,
  planetNumber,
  planetName,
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
  planetName?: string;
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
  const effectivePlanetName = planetName?.trim() || planet.name;
  const planetCvRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PlanetRenderer | null>(null);
  const planetRef = useRef(planet);
  const runtimeTilesRef = useRef(runtimeTiles);
  const rotYRef = useRef(0.5);
  planetRef.current = planet;
  runtimeTilesRef.current = runtimeTiles;

  // 默认静置居中（不自动来回晃动），仅在鼠标悬停时随指针 3D 跟随倾斜！
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });
  const [clockSky, setClockSky] = useState(() => getLocalClockSky(new Date()));

  useEffect(() => {
    if (!open) return;
    setClockSky(getLocalClockSky(new Date()));
    const id = window.setInterval(() => setClockSky(getLocalClockSky(new Date())), 30_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // 渲染循环仅依赖 open（通过 ref 读取最新 planet/runtimeTiles），彻底消除父组件每秒倒计时导致的 rotY 重置与卡顿！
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
    let last = performance.now();
    let lastDraw = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - lastDraw < 41) return; // ~24fps，与主星球视图一致
      lastDraw = now;
      const dt = Math.max(0, Math.min(80, now - last)) / 16.67;
      last = now;
      t += dt / 60;
      rotYRef.current += 0.008 * dt;
      rendererRef.current!.renderFrame(
        ctx,
        imgData,
        planetRef.current,
        runtimeTilesRef.current,
        rotYRef.current,
        0.22,
        -1,
        -1,
        true,
        t,
        true,
      );
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  const pal = THEME_CURATOR_PALETTE[planet.theme];
  const entries = (Object.entries(mediumCounts) as Array<[MediumType, number]>).sort((a, b) => b[1] - a[1]);
  const totalBlocks = Math.max(1, entries.reduce((acc, [, n]) => acc + n, 0));

  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1; // -1..1
    setTilt({
      rx: -ny * 13,
      ry: nx * 16,
      hovering: true,
    });
  };
  const handleCardMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, hovering: false });
  };

  const sheenPos = 50 + tilt.ry * 2.1 - tilt.rx * 1.1;

  return (
    <div
      style={{ background: clockSky.modalBg }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-[740px] flex-col items-center justify-center gap-0 md:flex-row md:items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 左侧主体：大号 2.5D 亚克力标本展柜（静置端正，鼠标悬停实时 3D 倾斜+折射扫光） */}
        <div
          className="relative z-10 flex items-center justify-center"
          style={{ perspective: '1200px' }}
        >
          <div
            onMouseMove={handleCardMouseMove}
            onMouseLeave={handleCardMouseLeave}
            style={{
              transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transition: tilt.hovering
                ? 'transform 90ms ease-out'
                : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              transformStyle: 'preserve-3d',
              background: pal.bgGradient,
              boxShadow: `0 32px 68px rgba(0,0,0,0.52), 0 0 0 1px rgba(255,255,255,0.24) inset, 0 0 42px ${pal.rimGlow}`,
            }}
            className="relative flex w-full max-w-[390px] flex-col justify-between overflow-hidden rounded-[30px] border border-white/25 p-5 text-white select-none sm:w-[460px] sm:max-w-[460px] sm:p-6"
          >
            {/* 随电脑当前本地时间变换的天光氛围层 */}
            <div className="pointer-events-none absolute inset-0" style={{ background: clockSky.skyOverlay }} />

            {/* 精致的同心星轨刻度线装饰（告别空洞感） */}
            <svg
              viewBox="0 0 400 460"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
            >
              <circle cx="200" cy="200" r="128" fill="none" stroke="white" strokeWidth="0.6" strokeDasharray="3 5" />
              <circle cx="200" cy="200" r="158" fill="none" stroke="white" strokeWidth="0.45" strokeOpacity="0.6" />
              <line x1="20" y1="200" x2="380" y2="200" stroke="white" strokeWidth="0.35" strokeOpacity="0.45" />
              <line x1="200" y1="36" x2="200" y2="360" stroke="white" strokeWidth="0.35" strokeOpacity="0.45" />
            </svg>

            {/* 亚克力厚玻璃内折射边框 + 随鼠标悬停流动的扫光带 */}
            <div
              className="pointer-events-none absolute inset-0 rounded-[28px]"
              style={{
                background: `linear-gradient(118deg, transparent ${sheenPos - 26}%, rgba(255,255,255,${tilt.hovering ? 0.24 : 0.09}) ${sheenPos}%, transparent ${sheenPos + 26}%)`,
              }}
            />
            <div className="pointer-events-none absolute inset-[7px] rounded-[21px] border border-white/15" />

            {/* 顶部标本雕刻编号 + 电脑实时天光标签 */}
            <div className="relative z-10 flex items-center justify-between text-[11px] tracking-wider">
              <span className="font-mono text-white/80">
                SPECIMEN #{String(planetNumber).padStart(2, '0')}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80">
                  <span className="inline-flex items-center gap-1">
                    <PixelIcon name={clockSky.iconName} size={11} />
                    <span>{clockSky.timeText} {clockSky.label}</span>
                  </span>
                </span>
                <span
                  style={{ backgroundColor: pal.badgeBg, color: pal.accent }}
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                >
                  {PLANET_THEME_LABELS[planet.theme]}
                </span>
              </div>
            </div>

            {/* 中央大号悬浮旋转像素星球（透明底完全融入卡片天光与柔光晕！） */}
            <div
              className="relative z-10 my-3 flex items-center justify-center"
              style={{ transform: 'translateZ(28px)' }}
            >
              <div
                className="pointer-events-none absolute h-64 w-64 rounded-full blur-3xl"
                style={{ background: pal.haloColor }}
              />
              <canvas
                ref={planetCvRef}
                width={PLANET_W}
                height={PLANET_H}
                className="pixel-canvas relative h-72 w-72 drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)] sm:h-80 sm:w-80"
              />
            </div>

            {/* 底部亚克力底座雕刻铭牌 */}
            <div
              className="relative z-10 flex flex-col gap-2 rounded-2xl border border-white/15 bg-black/24 p-3.5 backdrop-blur-sm"
              style={{ transform: 'translateZ(14px)' }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-lg font-bold tracking-tight">{effectivePlanetName}</span>
                <span className="font-mono text-[11px] text-white/65">{planet.seed}</span>
              </div>
              <div className="text-[11px] text-white/70">{pal.subtitle}</div>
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
        </div>

        {/* 右侧附属小卡片：紧贴并入主展柜右侧，视觉更小更精致，作为标本的附属档案铭牌 */}
        <div
          style={{
            background: pal.bgGradient,
            boxShadow: `0 18px 40px rgba(0,0,0,0.42), 0 0 0 1px rgba(255,255,255,0.16) inset`,
          }}
          className="relative z-0 -mt-3 flex w-[320px] flex-col justify-between gap-3 rounded-2xl border border-white/15 p-4 text-white md:mt-0 md:-ml-3 md:w-[228px] md:rounded-l-none md:rounded-r-2xl md:border-l-0 md:pl-6"
        >
          <div className="pointer-events-none absolute inset-0 rounded-2xl" style={{ background: clockSky.skyOverlay, opacity: 0.65 }} />

          <div className="relative z-10 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wide text-white/75">星球档案</span>
              <button
                type="button"
                aria-label="关闭"
                onClick={onClose}
                className="flex cursor-pointer items-center justify-center rounded-full border border-white/20 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10 hover:text-white"
              >
                <PixelIcon name="close" size={10} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="rounded-lg border border-white/10 bg-white/8 px-2 py-1.5">
                <div className="text-[10px] text-white/60">累计 Token</div>
                <div className="font-mono text-xs font-bold" style={{ color: pal.accent }}>
                  {fmtTokens(totalTokens)}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/8 px-2 py-1.5">
                <div className="text-[10px] text-white/60">单日最高</div>
                <div className="font-mono text-xs font-bold">{fmtTokens(peakDayTokens)}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/8 px-2 py-1.5">
                <div className="text-[10px] text-white/60">点亮板块</div>
                <div className="font-mono text-xs font-bold">{litDays} / 30</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/8 px-2 py-1.5">
                <div className="text-[10px] text-white/60">主力时段</div>
                <div className="text-xs font-bold">{AMBIENCE_REGISTRY[dominantAmbience].label}</div>
              </div>
            </div>

            {/* 星球专属诗意结语 */}
            {(() => {
              const epilogue = generatePlanetEpilogue({
                planetNumber,
                planetSeed: planet.seed,
                planetName: effectivePlanetName,
                theme: planet.theme,
                dominantAmbience,
                litDays,
                totalTokens,
                peakDayTokens,
                mediumCounts,
              });
              return (
                <div className="rounded-xl border border-white/12 bg-black/25 p-2.5">
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-wide" style={{ color: pal.accent }}>
                    <PixelIcon name="sparkle" size={10} />
                    <span>星球结语 · {epilogue.headline}</span>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-white/80">
                    {epilogue.body}
                  </p>
                </div>
              );
            })()}

            <div className="flex flex-col gap-1">
              <div className="text-[10px] text-white/65">生态地貌分布</div>
              <div className="flex flex-wrap gap-1 text-[10px]">
                {entries.slice(0, 5).map(([m, count]) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-1.5 py-0.5 text-white/90"
                  >
                    <PixelIcon name={MEDIUM_PIXEL_ICON[m]} size={10} />
                    <span>{MEDIUM_REGISTRY[m].name} ×{count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-col gap-1.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmSeal}
              style={{ backgroundColor: pal.accent }}
              className="w-full cursor-pointer rounded-xl py-2 text-xs font-bold text-zinc-950 shadow-sm transition hover:brightness-105 disabled:opacity-50"
            >
              {busy
                ? '封存中…'
                : isSandboxPreview
                  ? '结束预览'
                  : '收入星系'}
            </button>
            <p className="text-center text-[10px] text-white/55">
              移到左侧展柜上可转动光影
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
