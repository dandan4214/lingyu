'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  createRng,
  generatePlanet,
  generatePlanetEpilogue,
  hashString,
  MEDIUM_TAXONOMY,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY } from '@/renderer/palettes';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { PixelAvatarIcon, PixelIcon } from '@/components/PixelIcons';
import { generateArchivedPlanet } from '@/lib/archivedPlanet';
import type { ArchivedPlanetRecord, HydratedTileRecord } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const ARCHIVE_ACCENTS: Record<PlanetTheme, string> = {
  terran: '#86efac',
  archipelago: '#7dd3fc',
  desert_oasis: '#fcd34d',
  frost_tundra: '#bae6fd',
  volcanic: '#fb923c',
  ice_fire: '#fda4af',
  toxic_mire: '#c084fc',
  astral_sea: '#a5b4fc',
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
      themeOverride: sp.theme,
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

function GalaxyPlanetThumbnail({ record }: { record: ArchivedPlanetRecord }) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [lmTick, setLmTick] = useState(0);

  useEffect(() => {
    const canvas = cvRef.current;
    if (!canvas) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), {
      rootMargin: '120px',
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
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
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const cacheKey = `${record.id}:${record.planetSeed}:${record.theme}:${record.themeOverride}:${lmTick}`;
    const cached = MINI_PLANET_CACHE.get(cacheKey);
    if (cached) {
      ctx.putImageData(cached, 0, 0);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (!sharedGalaxyRenderer) sharedGalaxyRenderer = new PlanetRenderer();
      const planet = generateArchivedPlanet(record);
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
  }, [record, lmTick, visible]);

  return (
    <canvas
      ref={cvRef}
      width={PLANET_W}
      height={PLANET_H}
      aria-hidden="true"
      className="pixel-canvas relative size-full"
    />
  );
}

function archiveKind(record: ArchivedPlanetRecord) {
  if (record.isDemoSample) return '样板';
  if (record.isMemoryPlanet) return '零号回忆星';
  return `第 ${record.planetNumber} 颗 · 已封存`;
}

function archiveTerrain(record: ArchivedPlanetRecord) {
  const { archetype } = generateArchivedPlanet(record);
  const primary = MEDIUM_TAXONOMY[archetype.primaryMedium].name;
  const secondary = MEDIUM_TAXONOMY[archetype.secondaryMedium].name;
  return primary === secondary ? primary : `${primary} · ${secondary}`;
}

function ArchiveCard({
  record,
  onClose,
  onInspect,
  onOpenCase,
}: {
  record: ArchivedPlanetRecord;
  onClose: () => void;
  onInspect: () => void;
  onOpenCase: () => void;
}) {
  const accent = ARCHIVE_ACCENTS[record.theme];
  const epilogue = generatePlanetEpilogue(record);
  return (
    <section aria-label={`${record.planetName}档案`} className="px-lcd-panel flex flex-col gap-3 p-4 text-[#f3ecda]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs" style={{ color: accent }}>{archiveKind(record)} · {archiveTerrain(record)}</p>
          <h2 className="break-words text-base font-bold">{record.planetName}</h2>
          <p className="text-xs text-[#9eb0cf]">{epilogue.headline}</p>
        </div>
        <button type="button" onClick={onClose} className="px-console-btn shrink-0 cursor-pointer px-3 py-2 text-xs">关闭档案</button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[#9eb0cf]">
        <span>{record.litDays} 块地块</span>
        <span>{fmtTokens(record.totalTokens)} Token</span>
        <span>{AMBIENCE_REGISTRY[record.dominantAmbience].label}型</span>
        <span>入库 {record.sealedAt.slice(0, 10)}</span>
        {record.hasManualEntries && <span>含手动用量</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onOpenCase} className="px-console-btn-amber cursor-pointer px-3 py-2 text-xs font-bold">亚克力展柜</button>
        <button type="button" onClick={onInspect} className="px-btn-deck cursor-pointer px-3 py-2 text-xs font-bold">回看星体</button>
      </div>
    </section>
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
    awaitingAdoption: boolean;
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const archiveCardRef = useRef<HTMLDivElement>(null);

  function closeArchive() {
    trackRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
    setSelectedId(null);
  }

  function scrollTrack(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({
      left: direction * track.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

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
  const displayList = [...memoryPlanets, ...formalArchived, ...(showDemoExhibition && canShowDemo ? demoPlanets : [])];
  const selected = displayList.find((record) => record.id === selectedId);

  useEffect(() => {
    if (!selectedId) return;
    archiveCardRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);

  return (
    <div className="flex h-full w-full flex-col items-center overflow-y-auto px-3 pt-20 pb-12 sm:px-6">
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <PixelIcon name="galaxy" size={20} />
              <span>我的星系</span>
            </h1>
            <p className="text-xs text-[var(--mute)]">
              点亮 30 块地块后可封存星球，封存后可在轨道上随时回看。
            </p>
          </div>
          {canShowDemo && (
            <button
              type="button"
              onClick={() => {
                setUserToggledDemo(true);
                setSelectedId(null);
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
                  <span className="break-all text-base font-bold text-[#f3ecda]">{currentPlanet.planetName}</span>
                  <span className="border-2 border-[#080b12] bg-[#5be37d] px-2 py-0.5 text-[10px] font-bold text-[#0e1a12]">
                    第 {currentPlanet.planetNumber} 颗 · {currentPlanet.awaitingAdoption ? '待选星' : '培育中'}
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
                {currentPlanet.awaitingAdoption ? '选取下一颗 →' : '继续培育 →'}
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

        <section aria-label="星球收藏" className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[var(--mute)]">
              已封存 {formalArchived.length} 颗
              {memoryPlanets.length > 0 && ` · 回忆星 ${memoryPlanets.length} 颗`}
              {showDemoExhibition && canShowDemo && ` · 样板 ${demoPlanets.length} 颗`}
            </h2>
            {displayList.length > 1 && (
              <div className="flex gap-1.5">
                <button type="button" aria-label="向左浏览星系" onClick={() => scrollTrack(-1)} className="px-console-btn cursor-pointer px-3 py-1">←</button>
                <button type="button" aria-label="向右浏览星系" onClick={() => scrollTrack(1)} className="px-console-btn cursor-pointer px-3 py-1">→</button>
              </div>
            )}
          </div>
          {displayList.length === 0 ? (
            <div className="flex flex-col items-center gap-2 border-2 border-dashed border-[var(--line)] py-12 text-center">
              <PixelIcon name="galaxy" size={28} />
              <p className="text-sm font-bold">还没有收藏的星球</p>
            </div>
          ) : (
            <div
              ref={trackRef}
              data-testid="galaxy-orbit"
              onKeyDown={(event) => {
                if (event.key === 'Escape' && selected) closeArchive();
              }}
              className="overflow-x-auto border-2 border-[#344365] bg-[#13192b] text-[#e4ecff] [scrollbar-color:#566990_#13192b]"
            >
              <div
                className={`relative isolate mx-auto flex min-h-52 min-w-full w-max items-center gap-3 px-4 py-5 sm:min-h-64 sm:gap-8 sm:px-9 ${displayList.length < 4 ? 'justify-center' : ''}`}
                style={{ backgroundImage: 'radial-gradient(circle, #7786a577 1px, transparent 1px), radial-gradient(circle, #60799855 1px, transparent 1px)', backgroundSize: '67px 49px, 41px 79px', backgroundPosition: '8px 25px, 50px 5px' }}
              >
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1/2 -z-10 h-20 -translate-y-1/2 rounded-[50%] border border-dashed border-[#485778]" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1/2 -z-10 h-40 -translate-y-1/2 rounded-[50%] border border-dotted border-[#3b4c70]" />
                {displayList.map((record, index) => (
                  <button
                    key={record.id}
                    type="button"
                    data-testid="galaxy-planet"
                    aria-label={`${record.planetName}，${archiveKind(record)}，${archiveTerrain(record)}`}
                    aria-pressed={selectedId === record.id}
                    onClick={() => setSelectedId(selectedId === record.id ? null : record.id)}
                    className={`group relative size-32 shrink-0 cursor-pointer border outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#ffcb70] sm:size-40 ${index % 2 === 0 ? '-translate-y-4' : 'translate-y-4'} ${selectedId === record.id ? 'border-[#ffcb70] bg-[#ffcb70]/10' : 'border-transparent'}`}
                  >
                    <span className="absolute inset-0 transition-transform group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transform-none motion-reduce:transition-none">
                      <GalaxyPlanetThumbnail record={record} />
                    </span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 top-full z-10 truncate border border-[#485778] bg-[#161f35] px-1.5 py-0.5 text-center text-[10px] ${selectedId === record.id ? 'visible' : 'invisible group-hover:visible group-focus-visible:visible'}`}
                    >
                      <span className="block truncate font-bold">{record.planetName}</span>
                      <span className="block truncate text-[#aabbd5]">{archiveTerrain(record)}{viewingArchiveId === record.id && ' · 回看中'}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {selected && (
            <div
              ref={archiveCardRef}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeArchive();
              }}
            >
              <ArchiveCard
                record={selected}
                onClose={closeArchive}
                onInspect={() => onInspectArchive(selected)}
                onOpenCase={() => onPreviewArchiveCase(selected)}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
