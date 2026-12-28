'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  createRng,
  generatePlanet,
  generatePlanetEpilogue,
  hashString,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import type { ArchivedPlanetRecord, HydratedTileRecord } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const MINI_THEME_BG: Record<PlanetTheme, { bg: string; glow: string; accent: string }> = {
  terran: { bg: 'linear-gradient(155deg, #16362b 0%, #0d1d1c 100%)', glow: 'rgba(134,239,172,0.32)', accent: '#86efac' },
  archipelago: { bg: 'linear-gradient(155deg, #103a54 0%, #081826 100%)', glow: 'rgba(125,211,252,0.34)', accent: '#7dd3fc' },
  desert_oasis: { bg: 'linear-gradient(155deg, #493018 0%, #1b1209 100%)', glow: 'rgba(253,211,118,0.34)', accent: '#fcd34d' },
  frost_tundra: { bg: 'linear-gradient(155deg, #1c3a56 0%, #0a1522 100%)', glow: 'rgba(186,230,253,0.36)', accent: '#bae6fd' },
  volcanic: { bg: 'linear-gradient(155deg, #421a16 0%, #16090b 100%)', glow: 'rgba(251,146,60,0.36)', accent: '#fb923c' },
  ice_fire: { bg: 'linear-gradient(155deg, #2d1e38 0%, #0f1c2d 100%)', glow: 'rgba(244,162,198,0.34)', accent: '#fda4af' },
  toxic_mire: { bg: 'linear-gradient(155deg, #2e1c47 0%, #0e1a16 100%)', glow: 'rgba(192,132,252,0.34)', accent: '#c084fc' },
  astral_sea: { bg: 'linear-gradient(155deg, #1b2454 0%, #080a1b 100%)', glow: 'rgba(165,180,252,0.38)', accent: '#a5b4fc' },
};

let sharedGalaxyRenderer: PlanetRenderer | null = null;
const MINI_PLANET_CACHE = new Map<string, ImageData>();

/** 构建 6 颗不同母题的 30 天满亮样板封存星球，用于多星球展览预览 */
function buildDemoGalleryPlanets(): ArchivedPlanetRecord[] {
  const specs: Array<{ seed: string; theme: PlanetTheme; num: number; month: string; amb: AmbienceType }> = [
    { seed: 'LY-2026-JADE', theme: 'terran', num: 1, month: '2026-06', amb: 'morning' },
    { seed: 'LY-2026-DUNE', theme: 'desert_oasis', num: 2, month: '2026-07', amb: 'noon' },
    { seed: 'LY-2026-GLAC', theme: 'frost_tundra', num: 3, month: '2026-08', amb: 'dusk' },
    { seed: 'LY-2026-LAVA', theme: 'volcanic', num: 4, month: '2026-09', amb: 'night' },
    { seed: 'LY-2026-MIRE', theme: 'toxic_mire', num: 5, month: '2026-10', amb: 'night' },
    { seed: 'LY-2026-STAR', theme: 'astral_sea', num: 6, month: '2026-11', amb: 'night' },
  ];

  return specs.map((sp) => {
    const planet = generatePlanet(sp.seed, { themeOverride: sp.theme });
    const rng = createRng(hashString(`DEMO_GALAXY:${sp.seed}`));
    const mediumCounts: Partial<Record<MediumType, number>> = {};
    let totalTokens = 0;
    let peakDayTokens = 0;

    const tiles: HydratedTileRecord[] = planet.tiles.map((m, i) => {
      const tokens = Math.round(Math.pow(10, 4.6 + rng() * 2.1));
      totalTokens += tokens;
      if (tokens > peakDayTokens) peakDayTokens = tokens;
      mediumCounts[m.medium] = (mediumCounts[m.medium] ?? 0) + 1;
      return {
        tileIndex: i,
        logicalDate: `${sp.month}-${String((i % 28) + 1).padStart(2, '0')}`,
        lit: true,
        frozen: true,
        tokens,
        ambience: sp.amb,
        easterEggUnlocked: rng() < 0.14,
        hourly: { '14': Math.round(tokens * 0.4), '21': Math.round(tokens * 0.6) },
      };
    });

    return {
      id: `demo_${sp.seed}`,
      planetNumber: sp.num,
      isDemoSample: true,
      planetSeed: sp.seed,
      planetName: planet.name,
      theme: planet.theme,
      startedAt: `${sp.month}-01`,
      sealedAt: `${sp.month}-30T20:00:00.000Z`,
      litDays: 30,
      totalTokens,
      peakDayTokens,
      dominantAmbience: sp.amb,
      mediumCounts,
      tiles,
    };
  });
}

/** 展览馆单颗星球迷你亚克力标本卡（内置透明底实景像素星球 + 悬停 3D 微倾斜） */
function MiniAcrylicPlanetCard({
  record,
  isViewing,
  onInspect,
  onOpenCase,
}: {
  record: ArchivedPlanetRecord;
  isViewing: boolean;
  onInspect: () => void;
  onOpenCase: () => void;
}) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, hover: false });
  const [lmTick, setLmTick] = useState(0);
  const pal = MINI_THEME_BG[record.theme];

  useEffect(() => {
    void landmarkStore.ensureRegistry();
    let t: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (t !== null) return;
      t = window.setTimeout(() => {
        t = null;
        setLmTick((n) => n + 1);
      }, 120);
    });
    return () => {
      unsub();
      if (t !== null) window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const cacheKey = `${record.id}:${record.planetSeed}:${record.theme}:${lmTick}`;
    const cached = MINI_PLANET_CACHE.get(cacheKey);
    if (cached) {
      ctx.putImageData(cached, 0, 0);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (!sharedGalaxyRenderer) sharedGalaxyRenderer = new PlanetRenderer();
      const planet = generatePlanet(record.planetSeed, { themeOverride: record.theme });
      const runtimeTiles: PlanetTileRuntime[] = planet.tiles.map((meta, idx) => {
        const tRec = record.tiles[idx];
        const lit = Boolean(tRec?.lit);
        const bp = buildTileBlueprint(meta.seed, meta.medium);
        const st = resolveTileState(bp, lit ? (tRec?.tokens ?? 0) : 0, meta.revealOrder + 1, tRec?.ambience ?? 'noon', {
          forceEasterEgg: Boolean(tRec?.easterEggUnlocked),
        });
        const { thumb, miniature, miniatureAnchor, glowAnchors } = resolvePlanetTileVisual(st, { persistedLandmarkId: tRec?.landmarkId ?? null });
        return {
          index: meta.index,
          lit: lit && st.isLit,
          tokens: st.tokens,
          heroSpecies: st.heroSpecies,
          phase: (hashString(meta.seed) % 628) / 100,
          thumb,
          miniature,
          miniatureAnchor,
          landmarks: glowAnchors,
        };
      });
      const img = ctx.createImageData(PLANET_W, PLANET_H);
      sharedGalaxyRenderer.renderFrame(ctx, img, planet, runtimeTiles, 0.55 + record.planetNumber * 0.4, 0.2, -1, -1, true, 1.5, true);
      if (MINI_PLANET_CACHE.size > 24) MINI_PLANET_CACHE.clear();
      MINI_PLANET_CACHE.set(cacheKey, img);
      if (!cancelled) ctx.putImageData(img, 0, 0);
    }, 20 + (record.planetNumber % 6) * 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [record, lmTick]);

  const entries = (Object.entries(record.mediumCounts) as Array<[MediumType, number]>).sort((a, b) => b[1] - a[1]);
  const totalM = Math.max(1, entries.reduce((acc, [, n]) => acc + n, 0));

  return (
    <div style={{ perspective: '900px' }}>
      <div
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          setTilt({ rx: -ny * 9, ry: nx * 11, hover: true });
        }}
        onMouseLeave={() => setTilt({ rx: 0, ry: 0, hover: false })}
        style={{
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transition: tilt.hover ? 'transform 80ms ease-out' : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
          background: pal.bg,
          boxShadow: isViewing
            ? `0 18px 36px rgba(0,0,0,0.42), 0 0 0 2px ${pal.accent}`
            : `0 14px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.18) inset`,
        }}
        className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-white/15 p-4 text-white"
      >
        <div className="pointer-events-none absolute inset-[5px] rounded-[13px] border border-white/10" />

        {/* 顶部编号、样板角标与母题 */}
        <div className="relative z-10 flex items-center justify-between gap-1.5 text-[10px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate font-mono text-white/70">
              {record.isDemoSample || record.id.startsWith('demo_')
                ? `DEMO #${String(record.planetNumber).padStart(2, '0')}`
                : record.isMemoryPlanet || record.planetNumber === 0
                  ? `MEMORY #00 · 回忆星 (${record.litDays}天)`
                  : `SPECIMEN #${String(record.planetNumber).padStart(2, '0')}`}
            </span>
            {(record.isDemoSample || record.id.startsWith('demo_')) && (
              <span className="shrink-0 rounded-full border border-amber-300/50 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200">
                样板
              </span>
            )}
            {record.hasManualEntries && !(record.isDemoSample || record.id.startsWith('demo_')) && (
              <span className="shrink-0 rounded-full border border-sky-300/40 bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-medium text-sky-200">
                含手动
              </span>
            )}
          </div>
          <span
            style={{ color: pal.accent }}
            className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 font-medium"
          >
            {PLANET_THEME_LABELS[record.theme]}
          </span>
        </div>

        {/* 中央透明底像素星球微缩标本 */}
        <div className="relative z-10 flex items-center justify-center py-1">
          <div
            className="pointer-events-none absolute h-28 w-28 rounded-full blur-2xl"
            style={{ background: pal.glow }}
          />
          <canvas
            ref={cvRef}
            width={PLANET_W}
            height={PLANET_H}
            className="pixel-canvas relative h-36 w-36 drop-shadow-[0_10px_16px_rgba(0,0,0,0.45)]"
          />
        </div>

        {/* 底部铭牌 */}
        <div className="relative z-10 flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5 backdrop-blur-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-bold">{record.planetName}</span>
            <span className="font-mono text-[10px] text-white/60">{record.planetSeed}</span>
          </div>
          <p className="truncate text-[10.5px] font-medium" style={{ color: pal.accent }}>
            {generatePlanetEpilogue({
              planetNumber: record.planetNumber,
              planetSeed: record.planetSeed,
              planetName: record.planetName,
              theme: record.theme,
              dominantAmbience: record.dominantAmbience,
              litDays: record.litDays,
              totalTokens: record.totalTokens,
              peakDayTokens: record.peakDayTokens,
              mediumCounts: record.mediumCounts,
            }).headline}
          </p>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            {entries.map(([m, c]) => (
              <div
                key={m}
                style={{ width: `${(c / totalM) * 100}%`, backgroundColor: MEDIUM_REGISTRY[m].chip }}
              />
            ))}
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-white/70">
            <span>{fmtTokens(record.totalTokens)} TOK</span>
            <span>{AMBIENCE_REGISTRY[record.dominantAmbience].label}型</span>
            <span>{record.sealedAt.slice(0, 10)}</span>
          </div>
          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onOpenCase}
              style={{ backgroundColor: pal.accent }}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold text-zinc-950 transition hover:brightness-105"
            >
              <PixelIcon name="sparkle" size={11} />
              <span>亚克力展柜</span>
            </button>
            <button
              type="button"
              onClick={onInspect}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/10 py-1 text-[11px] font-medium text-white transition hover:bg-white/20"
            >
              <PixelIcon name="telescope" size={11} />
              <span>回看星体</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GalaxyView({
  currentPlanet,
  archivedPlanets,
  viewingArchiveId,
  isSandboxMode,
  allowDemoExhibition,
  onContinueCurrent,
  onOpenSealCeremony,
  onInspectArchive,
  onPreviewArchiveCase,
}: {
  currentPlanet: {
    planetNumber: number;
    planetName: string;
    planetSeed: string;
    theme: PlanetTheme;
    litDays: number;
    totalTokens: number;
  };
  archivedPlanets: ArchivedPlanetRecord[];
  viewingArchiveId: string | null;
  isSandboxMode: boolean;
  allowDemoExhibition?: boolean;
  onContinueCurrent: () => void;
  onOpenSealCeremony: () => void;
  onInspectArchive: (archived: ArchivedPlanetRecord) => void;
  onPreviewArchiveCase: (archived: ArchivedPlanetRecord) => void;
}) {
  const canShowDemo = allowDemoExhibition ?? isSandboxMode;
  const formalArchived = useMemo(
    () => archivedPlanets.filter((p) => !p.isMemoryPlanet),
    [archivedPlanets],
  );
  const memoryPlanets = useMemo(
    () => archivedPlanets.filter((p) => Boolean(p.isMemoryPlanet)),
    [archivedPlanets],
  );
  const [showDemoExhibition, setShowDemoExhibition] = useState(canShowDemo && (isSandboxMode || formalArchived.length === 0));
  const [userToggledDemo, setUserToggledDemo] = useState(false);
  const [showMemoryPlanets, setShowMemoryPlanets] = useState(false);

  // 真实模式下一旦已有正式封存星球，自动隐藏演示样板避免混淆
  useEffect(() => {
    if (!canShowDemo) {
      setShowDemoExhibition(false);
      return;
    }
    if (!userToggledDemo && !isSandboxMode && formalArchived.length > 0) {
      setShowDemoExhibition(false);
    }
  }, [formalArchived.length, canShowDemo, isSandboxMode, userToggledDemo]);

  const demoPlanets = useMemo(() => (canShowDemo ? buildDemoGalleryPlanets() : []), [canShowDemo]);
  const displayList = showDemoExhibition && canShowDemo && formalArchived.length === 0
    ? demoPlanets
    : showDemoExhibition && canShowDemo
      ? [...formalArchived, ...demoPlanets]
      : formalArchived;

  return (
    <div className="flex h-full w-full flex-col items-center overflow-y-auto px-6 pt-20 pb-12">
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <PixelIcon name="galaxy" size={20} />
              <span>个人星系</span>
            </h1>
            <p className="text-xs text-[var(--mute)]">
              每满 30 块地块就能封存一颗星球，点任意一颗都能随时回看
            </p>
          </div>
          {canShowDemo && (
            <button
              type="button"
              onClick={() => {
                setUserToggledDemo(true);
                setShowDemoExhibition((v) => !v);
              }}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                showDemoExhibition
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--line)] bg-[var(--card)] text-[var(--mute)] hover:text-[var(--fg)]'
              }`}
            >
              {showDemoExhibition ? '关闭样板展' : '看样板星系'}
            </button>
          )}
        </div>

        {/* 当前正在培育的星球卡片 */}
        <div className="px-lcd-panel flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                <PixelAvatarIcon avatar="planet" size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-[#f3ecda]">{currentPlanet.planetName}</span>
                  <span className="border-2 border-[#080b12] bg-[#5be37d] px-2 py-0.5 text-[10px] font-bold text-[#0e1a12]">
                    第 {currentPlanet.planetNumber} 颗 · 培育中
                  </span>
                </div>
                <div className="font-mono text-xs text-[#9eb0cf]">
                  {currentPlanet.planetSeed} · {PLANET_THEME_LABELS[currentPlanet.theme]} · 累计{' '}
                  {fmtTokens(currentPlanet.totalTokens)} Token
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(currentPlanet.litDays >= 30 || isSandboxMode) && (
                <button
                  onClick={onOpenSealCeremony}
                  className="px-console-btn-amber flex cursor-pointer items-center gap-1 px-3.5 py-1.5 text-xs font-bold"
                >
                  <PixelIcon name="sparkle" size={12} />
                  <span>打开展柜</span>
                </button>
              )}
              <button
                onClick={onContinueCurrent}
                className="px-btn-deck cursor-pointer px-4 py-1.5 text-xs font-bold"
              >
                继续培育 →
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[11px] text-[#9eb0cf]">
              <span>培育进度</span>
              <span className="font-pixel-en font-bold text-[#ffcb70]">{currentPlanet.litDays} / 30 天</span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 10 }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 border-2 border-[#080b12] ${
                    idx < Math.round((currentPlanet.litDays / 30) * 10)
                      ? 'bg-[#5be37d] shadow-[inset_0_2px_0_#a9f5bc]'
                      : 'bg-[#1f2b42]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 多星球亚克力标本展览墙（3 列陈列） */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mute)]">
            <span className="flex items-center gap-1.5">
              <PixelIcon name="planet" size={13} />
              <span>
                已封存星球（{displayList.length} 颗
                {showDemoExhibition && formalArchived.length === 0 ? ' · 样板预览' : ''}）
              </span>
            </span>
          </div>
          {displayList.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[var(--line)] bg-[var(--card)]/30 py-12 text-center">
              <div className="opacity-65">
                <PixelIcon name="galaxy" size={28} />
              </div>
              <div className="text-sm font-bold">还没有封存的星球</div>
              <p className="max-w-sm text-xs text-[var(--mute)]">
                {canShowDemo
                  ? '集满 30 块地块即可正式封存，也可以点右上角先看看样板星系。'
                  : '每天写代码点亮一块像素地块，满 30 块就会收进这里。'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {displayList.map((pl) => (
                <MiniAcrylicPlanetCard
                  key={pl.id}
                  record={pl}
                  isViewing={viewingArchiveId === pl.id}
                  onInspect={() => onInspectArchive(pl)}
                  onOpenCase={() => onPreviewArchiveCase(pl)}
                />
              ))}
            </div>
          )}
        </div>

        {/* 历史旧日志凝结的 0 号回忆星：单独折叠收容，不混入正式 30 天封存计数 */}
        {memoryPlanets.length > 0 && (
          <div className="px-deck-well flex flex-col gap-3 p-3.5">
            <button
              type="button"
              onClick={() => setShowMemoryPlanets((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between text-xs font-bold"
            >
              <span className="flex items-center gap-1.5">
                <PixelIcon name="cassette" size={13} />
                <span>0 号回忆星（由历史旧日志生成，不占正式封存 · {memoryPlanets.length} 颗）</span>
              </span>
              <span>{showMemoryPlanets ? '收起 ▴' : '展开 ▾'}</span>
            </button>
            {showMemoryPlanets && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {memoryPlanets.map((pl) => (
                  <MiniAcrylicPlanetCard
                    key={pl.id}
                    record={pl}
                    isViewing={viewingArchiveId === pl.id}
                    onInspect={() => onInspectArchive(pl)}
                    onOpenCase={() => onPreviewArchiveCase(pl)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
