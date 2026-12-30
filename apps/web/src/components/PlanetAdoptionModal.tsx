'use client';

import { AmbientSoundControl } from './AmbientSoundControl';
import React, { useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generateAdoptionCandidates,
  generatePlanet,
  PLANET_ORBIT_LABELS,
  PLANET_RING_LABELS,
  PLANET_SHAPE_LABELS,
  resolveTileState,
  type AdoptionCandidate,
  type MediumType,
  type PlanetConfig,
} from '@lingyu/engine';
import { MEDIUM_REGISTRY } from '@/renderer/palettes';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { MEDIUM_PIXEL_ICON, PixelIcon } from './PixelIcons';
import type { AdoptionDraw } from '@/lib/adoptionDraw';
import { playUiChime } from '@/audio/ambientEngine';

export interface PlanetAdoptionSelection {
  roundId: string;
  candidateIndex: 0 | 1 | 2;
  candidate: AdoptionCandidate;
}

export interface PlanetAdoptionModalProps {
  open: boolean;
  journeySound?: boolean;
  planetNumber: number;
  planet: PlanetConfig;
  seenMedia?: ReadonlyArray<MediumType>;
  isDemoMode?: boolean;
  readOnlyPreview?: boolean;
  keepCurrentPlanet?: boolean;
  cloudOrLocalDraw?: boolean;
  namingGuide?: React.ReactNode;
  onConfirmName: (name: string, selection?: PlanetAdoptionSelection) => Promise<void> | void;
  onDismiss?: () => void;
}

type ScanPhase = 'scanning' | 'ready' | 'sealing';

// 4.4 秒深空巡航 + 三标依次锁三星 + 0.6s 利落定格（全屏无框版）
// 0.0–2.6s 异形星持续滚动巡航 → 2.6–3.8s 三星依次滑入锁紧 → 3.8–4.4s 利落定格 0.6s
const SCAN_TOTAL_MS = 4400;
const DOCK_START_SEC: readonly [number, number, number] = [2.55, 2.95, 3.35];
const LOCK_TIMES_SEC: readonly [number, number, number] = [3.0, 3.4, 3.8];

const CRUISE_W = 960;
const CRUISE_H = 360;
const THUMB_PX = 160;
const DOCK_NORM_X: readonly [number, number, number] = [1 / 6, 3 / 6, 5 / 6];

const SHOWCASE_SEEDS: ReadonlyArray<string> = [
  'OBS-CRYSTAL-01',
  'OBS-CUBE-07',
  'OBS-BELT-12',
  'OBS-RING-19',
  'OBS-ROCK-23',
  'OBS-STAR-31',
];

const STARFIELD = Array.from({ length: 48 }, (_, idx) => ({
  left: ((idx * 37 + 7) % 96) + 2,
  top: ((idx * 53 + 11) % 92) + 4,
  size: idx % 6 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#8ef0ff' : idx % 3 === 1 ? '#ffebaa' : '#b7c7e8',
  opacity: idx % 4 === 0 ? 0.42 : 0.2,
}));

const bakedThumbCache = new Map<string, HTMLCanvasElement>();

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function buildPreviewRuntimeTile(tile: PlanetConfig['tiles'][number], idx: number): PlanetTileRuntime {
  const blueprint = buildTileBlueprint(tile.seed, tile.medium);
  const tokens = idx % 2 === 0 ? 900_000 : 180_000;
  const state = resolveTileState(blueprint, tokens, 1, 'noon');
  const { thumb, miniature, glowAnchors } = resolvePlanetTileVisual(state);
  return {
    index: idx,
    lit: state.isLit,
    tokens,
    heroSpecies: state.heroSpecies,
    phase: idx * 0.41,
    thumb,
    miniature,
    landmarks: glowAnchors,
  };
}

function* preparePreviewTiles(planet: PlanetConfig): Generator<void, PlanetTileRuntime[]> {
  const tiles: PlanetTileRuntime[] = [];
  for (const [index, tile] of planet.tiles.entries()) {
    tiles.push(buildPreviewRuntimeTile(tile, index));
    if ((index + 1) % 5 === 0) yield;
  }
  return tiles;
}

function bakePlanetThumb(
  planet: PlanetConfig,
  runtime: PlanetTileRuntime[],
  sharedRenderer: PlanetRenderer,
): HTMLCanvasElement {
  const full = document.createElement('canvas');
  full.width = PLANET_W;
  full.height = PLANET_H;
  const fctx = full.getContext('2d');
  const out = document.createElement('canvas');
  out.width = THUMB_PX;
  out.height = THUMB_PX;
  const octx = out.getContext('2d');

  if (fctx && octx) {
    const imgData = fctx.createImageData(PLANET_W, PLANET_H);
    sharedRenderer.renderFrame(fctx, imgData, planet, runtime, 0.45, 0.22, -1, -1, true, 1.2, true);
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, THUMB_PX, THUMB_PX);
    octx.drawImage(full, 0, 0, PLANET_W, PLANET_H, 0, 0, THUMB_PX, THUMB_PX);
  }

  if (bakedThumbCache.size >= 48) {
    const oldest = bakedThumbCache.keys().next().value;
    if (oldest) bakedThumbCache.delete(oldest);
  }
  bakedThumbCache.set(planet.seed, out);
  return out;
}

function summarizeOrbitFeature(planet: PlanetConfig): string {
  const parts: string[] = [];
  if (planet.ring && planet.ring !== 'none') {
    parts.push(PLANET_RING_LABELS[planet.ring]);
  }
  if (planet.moons.length > 0) {
    const kinds = [
      ...new Set(
        planet.moons.map((m) => (m.kind ? PLANET_ORBIT_LABELS[m.kind] : '伴星')),
      ),
    ].slice(0, 2);
    parts.push(kinds.join(' / '));
  }
  return parts.length > 0 ? parts.join(' · ') : '澄澈无环深空';
}

/** 绘制 1px 像素雷达标框与 01/02/03 编号 */
function drawRadarBracket(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfSize: number,
  slotIndex: number,
  locked: boolean,
): void {
  const x0 = Math.round(cx - halfSize);
  const y0 = Math.round(cy - halfSize);
  const x1 = Math.round(cx + halfSize);
  const y1 = Math.round(cy + halfSize);
  const arm = 12;
  const col = locked ? '#ffdb92' : '#7ef3ff';

  ctx.fillStyle = col;
  // 四角 1px 雷达标框
  ctx.fillRect(x0, y0, arm, 2);
  ctx.fillRect(x0, y0, 2, arm);
  ctx.fillRect(x1 - arm, y0, arm, 2);
  ctx.fillRect(x1 - 2, y0, 2, arm);
  ctx.fillRect(x0, y1 - 2, arm, 2);
  ctx.fillRect(x0, y1 - arm, 2, arm);
  ctx.fillRect(x1 - arm, y1 - 2, arm, 2);
  ctx.fillRect(x1 - 2, y1 - arm, 2, arm);

  // 右上角极简 01/02/03 编号
  ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = col;
  ctx.fillText(`0${slotIndex + 1}`, x1 - 18, y0 - 6);
}

function newAdoptionRound() {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), (value) =>
    value.toString(16).padStart(8, '0'),
  ).join('');
}

type OpenAdoptionProps = Omit<PlanetAdoptionModalProps, 'open'>;

export function PlanetAdoptionModal({ open, ...props }: PlanetAdoptionModalProps) {
  return open ? <OpenPlanetAdoption {...props} /> : null;
}

function OpenPlanetAdoption(props: OpenAdoptionProps) {
  const persistedDraw = props.cloudOrLocalDraw && !props.keepCurrentPlanet && !props.readOnlyPreview;
  const demoKey = `lingyu-adoption-draw:${props.planetNumber}:${props.planet.seed}`;
  const [draw, setDraw] = useState<AdoptionDraw | null>(() => {
    if (persistedDraw) return null;
    if (props.keepCurrentPlanet || props.readOnlyPreview) return { roundId: '', refreshed: true };
    try {
      const saved = JSON.parse(sessionStorage.getItem(demoKey) ?? 'null') as AdoptionDraw | null;
      if (saved) return saved;
    } catch {
      // 浏览器禁用存储时，仍可在当前页面完成寻星。
    }
    return { roundId: newAdoptionRound(), refreshed: false };
  });
  const [request, setRequest] = useState<{ action: 'open' | 'refresh' } | null>(
    () => persistedDraw ? { action: 'open' } : null,
  );
  const [drawError, setDrawError] = useState('');

  useEffect(() => {
    if (persistedDraw || props.keepCurrentPlanet || props.readOnlyPreview || !draw) return;
    try { sessionStorage.setItem(demoKey, JSON.stringify(draw)); } catch { /* ignore storage limits */ }
  }, [demoKey, draw, persistedDraw, props.keepCurrentPlanet, props.readOnlyPreview]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch('/api/planet/adoption', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (!controller.signal.aborted) setDraw(data as AdoptionDraw);
      } catch (error) {
        if (!controller.signal.aborted) {
          setDrawError(error instanceof Error ? error.message : '寻星暂不可用，请重试');
        }
      } finally {
        if (!controller.signal.aborted) setRequest(null);
      }
    })();
    return () => controller.abort();
  }, [request]);

  if (!draw) {
    return (
      <div role="dialog" aria-label="星海寻星" className="fixed inset-0 z-[115] grid place-items-center bg-[#13192b] p-5 text-center text-[#d8e3f5]">
        {props.journeySound && (
          <div className="absolute top-5 left-4 sm:left-8">
            <AmbientSoundControl biome="starlight" isDark compact journey />
          </div>
        )}
        {drawError ? (
          <div>
            <p role="alert">{drawError}</p>
            <button type="button" className="mt-3 border border-[#ffdb92] px-4 py-2" onClick={() => {
              setDrawError('');
              setRequest({ action: 'open' });
            }}>重新连接</button>
          </div>
        ) : <p role="status">正在定位这批候选星球…</p>}
      </div>
    );
  }

  return (
    <PlanetAdoptionStage
      key={`${draw.basis?.planetSeed ?? props.planet.seed}:${props.keepCurrentPlanet}:${draw.roundId}`}
      {...props}
      roundId={draw.roundId}
      drawBasis={persistedDraw ? draw.basis : undefined}
      rerollUsed={draw.refreshed}
      rerollPending={request !== null}
      drawError={drawError}
      onReroll={() => {
        if (draw.refreshed || request) return;
        setDrawError('');
        if (persistedDraw) setRequest({ action: 'refresh' });
        else setDraw({ roundId: newAdoptionRound(), refreshed: true });
      }}
    />
  );
}

function PlanetAdoptionStage({
  planetNumber,
  planet,
  seenMedia,
  journeySound,
  namingGuide,
  readOnlyPreview = false,
  keepCurrentPlanet = false,
  roundId,
  drawBasis,
  rerollUsed,
  rerollPending,
  drawError,
  onReroll,
  onConfirmName,
  onDismiss,
}: OpenAdoptionProps & { roundId: string; drawBasis?: AdoptionDraw['basis']; rerollUsed: boolean; rerollPending: boolean; drawError: string; onReroll: () => void }) {
  const [candidates] = useState<AdoptionCandidate[]>(() => keepCurrentPlanet
    ? [{ index: 0, seed: planet.seed, planet, archetypeId: planet.archetype.id, hasUnseenBiome: false, unseenMedia: [] }]
    : generateAdoptionCandidates(
        drawBasis?.planetSeed ?? planet.seed,
        drawBasis?.planetNumber ?? planetNumber,
        drawBasis?.seenMedia ?? seenMedia,
        roundId,
      ));

  const [phase, setPhase] = useState<ScanPhase>(keepCurrentPlanet ? 'ready' : 'scanning');
  const [lockedCount, setLockedCount] = useState(0);
  const [paintedSlots, setPaintedSlots] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<0 | 1 | 2 | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<0 | 1 | 2 | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cruiseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([null, null, null]);
  const preparedCandidatesRef = useRef(new Map<string, PlanetTileRuntime[]>());
  const scanning = phase === 'scanning';

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('ready');
    }
  }, []);

  // Escape 快速关闭
  useEffect(() => {
    if (!onDismiss) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss, submitting]);

  // 首帧先画星轨，缩略图随后每帧准备一小批地皮，避免一起占满主线程。
  useEffect(() => {
    if (!scanning || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = cruiseCanvasRef.current?.getContext('2d');
    if (!ctx) return;

    const sharedRenderer = new PlanetRenderer();
    const candidateSeeds = candidates.map(({ planet }) => planet.seed);
    const queue = [...SHOWCASE_SEEDS, ...candidateSeeds].filter((seed) => !bakedThumbCache.has(seed));
    let pending: { planet: PlanetConfig; tiles: Generator<void, PlanetTileRuntime[]> } | undefined;
    let rafId = 0;
    let startTs: number | null = null;
    let reportedLocks = 0;

    function prepareNextThumb() {
      if (!pending) {
        const seed = queue.shift();
        if (!seed) return;
        const preview = candidates.find(({ planet }) => planet.seed === seed)?.planet ?? generatePlanet(seed);
        pending = { planet: preview, tiles: preparePreviewTiles(preview) };
      }
      const step = pending.tiles.next();
      if (!step.done) return;
      bakePlanetThumb(pending.planet, step.value, sharedRenderer);
      if (candidateSeeds.includes(pending.planet.seed)) {
        preparedCandidatesRef.current.set(pending.planet.seed, step.value);
      }
      pending = undefined;
    }

    const tick = (now: number) => {
      startTs ??= now;
      const elapsedSec = (now - startTs) / 1000;
      if (now - startTs >= SCAN_TOTAL_MS) {
        setPhase('ready');
        return;
      }
      const locks = LOCK_TIMES_SEC.filter((time) => elapsedSec >= time).length;
      if (locks !== reportedLocks) {
        reportedLocks = locks;
        setLockedCount(locks);
      }
      rafId = window.requestAnimationFrame(tick);

      ctx.clearRect(0, 0, CRUISE_W, CRUISE_H);
      ctx.imageSmoothingEnabled = false;

      // 细微深空横向星轨微粒
      ctx.fillStyle = 'rgba(142, 240, 255, 0.28)';
      for (let i = 0; i < 18; i++) {
        const speed = 120 + (i % 4) * 55;
        const sx = CRUISE_W - (((elapsedSec * speed + i * 193) % (CRUISE_W + 60)) - 30);
        const sy = ((i * 67 + 23) % (CRUISE_H - 40)) + 20;
        ctx.fillRect(Math.round(sx), Math.round(sy), i % 3 === 0 ? 12 : 6, 1);
      }

      // 0.0s – 2.6s：异形像素展示星沿宇宙持续从容滚动掠过
      const cruiseAlpha = elapsedSec < 2.55 ? 1 : clamp01(1 - (elapsedSec - 2.55) / 0.45);
      if (cruiseAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = cruiseAlpha * 0.92;
        for (const [i, seed] of SHOWCASE_SEEDS.entries()) {
          const thumb = bakedThumbCache.get(seed);
          if (!thumb) continue;
          const x = CRUISE_W + 90 - ((elapsedSec * 290 + i * 215) % (CRUISE_W + 260));
          const y = CRUISE_H * 0.5 + Math.sin(elapsedSec * 1.6 + i * 1.4) * 34;
          const drawSize = 112 + (i % 3) * 18;
          ctx.drawImage(
            thumb,
            Math.round(x - drawSize / 2),
            Math.round(y - drawSize / 2),
            drawSize,
            drawSize,
          );
        }
        ctx.restore();
      }

      // 巡航末段：3 颗真实候选星依次滑入左/中/右停靠位，由 01/02/03 像素雷达标框依次锁紧
      const dockCy = CRUISE_H * 0.5;
      for (let i = 0; i < 3; i++) {
        const startT = DOCK_START_SEC[i]!;
        const lockT = LOCK_TIMES_SEC[i]!;
        if (elapsedSec < startT) continue;

        const slideP = easeOutCubic((elapsedSec - startT) / (lockT - startT));
        const targetX = CRUISE_W * DOCK_NORM_X[i]!;
        const curX = targetX + (1 - slideP) * 260;
        const locked = elapsedSec >= lockT;

        // 光学像素锐化：滑入阶段由略模糊过渡到 100% 锐利
        const thumb = bakedThumbCache.get(candidateSeeds[i]!);
        if (!thumb) continue;
        const drawSize = 196;
        ctx.save();
        ctx.globalAlpha = Math.min(1, slideP * 1.25);
        ctx.drawImage(
          thumb,
          Math.round(curX - drawSize / 2),
          Math.round(dockCy - drawSize / 2),
          drawSize,
          drawSize,
        );
        ctx.restore();

        // 雷达标框收缩锁紧
        const bracketHalf = locked ? 82 : Math.round(108 - slideP * 26);
        drawRadarBracket(ctx, curX, dockCy, bracketHalf, i, locked);
      }
      if (elapsedSec > 0) prepareNextThumb();
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [scanning, candidates]);

  // 每帧至多重绘一颗候选星。奇观图片集中解码时，合并刷新请求。
  useEffect(() => {
    if (scanning) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prepared = preparedCandidatesRef.current;
    let painted = 0;
    const markPainted = (index: number) => {
      const next = painted | (1 << index);
      if (next === painted) return;
      painted = next;
      setPaintedSlots(next);
    };
    const slots = candidates.map(({ planet }, index) => {
      const ctx = canvasRefs.current[index]?.getContext('2d');
      const thumb = bakedThumbCache.get(planet.seed);
      if (ctx && thumb) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(thumb, 0, 0, PLANET_W, PLANET_H);
        markPainted(index);
      }
      return ctx ? {
        planet,
        ctx,
        image: ctx.createImageData(PLANET_W, PLANET_H),
        renderer: new PlanetRenderer(),
        tiles: prepared.get(planet.seed),
        pending: null as Generator<void, PlanetTileRuntime[]> | null,
        refreshOnNextTurn: true,
        tileVersion: -1,
        buildVersion: 0,
        rotY: 0.45,
        lastDraw: -Infinity,
      } : null;
    });

    let assetVersion = 0;
    let refreshTimer: number | undefined;
    let rafId = 0;
    let next = 0;
    const unsub = landmarkStore.subscribe(() => {
      if (refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        assetVersion++;
      }, 200);
    });
    void landmarkStore.load();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const index = next;
      next = (next + 1) % slots.length;
      const slot = slots[index];
      if (!slot) return;

      const due = reducedMotion ? !Number.isFinite(slot.lastDraw) : now - slot.lastDraw >= 55;
      if (!slot.tiles || (slot.tileVersion !== assetVersion && (!due || slot.refreshOnNextTurn))) {
        slot.refreshOnNextTurn = false;
        if (!slot.pending) {
          slot.buildVersion = assetVersion;
          slot.pending = preparePreviewTiles(slot.planet);
        }
        const step = slot.pending.next();
        if (!step.done) return;
        slot.tiles = step.value;
        slot.tileVersion = slot.buildVersion;
        slot.pending = null;
        slot.lastDraw = -Infinity;
      } else if (!due) {
        return;
      }
      const dt = Number.isFinite(slot.lastDraw) ? Math.min(0.09, (now - slot.lastDraw) / 1000) : 0;
      if (!reducedMotion) slot.rotY += dt * (0.28 + index * 0.04);
      slot.lastDraw = now;
      slot.refreshOnNextTurn = true;
      slot.renderer.renderFrame(
        slot.ctx, slot.image, slot.planet, slot.tiles, slot.rotY, 0.22,
        -1, -1, true, reducedMotion ? 0 : now / 1000, true,
      );
      markPainted(index);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      unsub();
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(refreshTimer);
    };
  }, [scanning, candidates]);

  const inspectedIdx: 0 | 1 | 2 | null = hoveredIdx ?? selectedIdx;
  const inspectedCandidate = inspectedIdx !== null ? candidates[inspectedIdx] ?? null : null;
  const selectedCandidate = selectedIdx !== null ? candidates[selectedIdx] ?? null : null;

  const handleSelectPlanet = (idx: 0 | 1 | 2) => {
    if (phase === 'scanning' || submitting) return;
    setSelectedIdx(idx);
    setErrorMsg(null);
    const cand = candidates[idx];
    if (cand) {
      setNameInput(cand.planet.name);
    }
    try {
      playUiChime('select');
    } catch {
      // ignore audio context restriction
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIdx === null || !selectedCandidate || submitting || rerollPending) return;
    if (readOnlyPreview) {
      onDismiss?.();
      return;
    }
    const cleaned = nameInput.trim() || selectedCandidate.planet.name;
    setSubmitting(true);
    setPhase('sealing');
    setErrorMsg(null);
    try {
      await onConfirmName(cleaned, keepCurrentPlanet ? undefined : {
        roundId,
        candidateIndex: selectedIdx,
        candidate: selectedCandidate,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '命名失败，请稍后重试');
      setPhase('ready');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="planet-adoption-stage"
      data-adoption-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label="星海寻星"
      className="fixed inset-0 z-[115] flex h-dvh w-screen flex-col items-center justify-between overflow-hidden bg-[#13192b] px-4 py-5 text-[#f5efe0] select-none sm:px-8 sm:py-7"
    >
      <style>{`
        @keyframes lyOrbFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-orb-float { animation: none !important; }
        }
      `}</style>

      {/* 全屏浮动深空微星点 */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {STARFIELD.map((star, idx) => (
          <span
            key={idx}
            className="absolute block"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              backgroundColor: star.color,
              opacity: star.opacity,
            }}
          />
        ))}
      </div>

      {/* 已有星球的预览可关闭。首次认领先选星再确认。 */}
      <header className="relative z-20 grid w-full max-w-[1160px] shrink-0 grid-cols-[1fr_auto_1fr] items-start gap-2">
        <div className="flex items-center gap-3">
          {journeySound && <AmbientSoundControl biome="starlight" isDark compact journey />}
          {onDismiss && (
            <button
              type="button"
              data-testid="adoption-dismiss-btn"
              disabled={submitting}
              onClick={onDismiss}
              className="min-h-9 cursor-pointer px-1 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
            >
              关闭
            </button>
          )}
        </div>

        <div className="pointer-events-none flex flex-col items-center text-center">
          <p className="text-xs font-medium tracking-wide text-[#d8e3f5] sm:text-sm">
            {phase === 'scanning'
              ? lockedCount === 3
                ? '3/3 TARGETS LOCKED'
                : `深空星海巡航中 · 锁定目标（${lockedCount}/3）`
              : selectedIdx !== null
                ? '已锁定你的专属星球，为它取个名字吧'
                : readOnlyPreview ? '已领养的星球'
                  : keepCurrentPlanet ? '这颗星球已点亮地块，取个名字继续养成'
                  : onDismiss ? '查看候选星球的特色' : '选择一颗星球，开启你的养成旅程'}
          </p>
        </div>

        {!keepCurrentPlanet && phase !== 'scanning' ? (
          <button
            type="button"
            data-testid="adoption-reroll-btn"
            disabled={submitting || rerollPending || rerollUsed}
            onClick={onReroll}
            className="min-h-9 cursor-pointer justify-self-end whitespace-nowrap border border-[#465879] px-2 text-xs text-[#d8e3f5] hover:border-[#ffdb92] disabled:opacity-40"
          >
            {rerollPending ? '正在寻星…' : rerollUsed ? '已换过一批' : '换一批（一次）'}
          </button>
        ) : <div aria-hidden="true" />}
      </header>

      {drawError && <p role="alert" className="relative z-20 mt-2 text-xs text-[#ff9ea8]">{drawError}</p>}

      {phase !== 'scanning' && inspectedCandidate && (
        <aside
          data-testid="adoption-detail-card"
          aria-live="polite"
          className="pointer-events-none absolute top-14 left-1/2 z-30 w-[min(520px,calc(100%_-_2rem))] -translate-x-1/2 border border-[#4a5d87] bg-[#161f36]/95 px-3 py-2.5 text-center shadow-[3px_3px_0_#090d16] sm:top-16 sm:px-5 sm:py-3"
        >
          <div className="flex items-center justify-center gap-2.5">
            <span aria-hidden="true" className="text-[#ffdb92]">
              <PixelIcon name={MEDIUM_PIXEL_ICON[inspectedCandidate.planet.archetype.primaryMedium]} size={17} />
            </span>
            <h2 className="font-pixel text-base font-bold text-[#ffdb92] sm:text-xl">
              {inspectedCandidate.planet.archetype.label}
            </h2>
            {inspectedCandidate.planet.shape === 'crystal_poly' && inspectedCandidate.planet.ring === 'double' && (
              <span
                key={inspectedCandidate.seed}
                data-testid="adoption-trait-glimmer"
                role="img"
                aria-label="少见组合：晶石星带双层星环"
                className="shrink-0 text-[#cbb58e] opacity-70 motion-safe:animate-[lyAdoptionGlimmer_1100ms_ease-in-out_2]"
              >
                <PixelIcon name="sparkle" size={12} />
              </span>
            )}
            {inspectedCandidate.hasUnseenBiome && (
              <span className="border border-[#7ef3ff]/70 bg-[#142c3e] px-1.5 py-0.5 text-[10px] font-semibold text-[#7ef3ff]">
                新地貌
              </span>
            )}
          </div>
          <dl className="mt-2.5 grid grid-cols-3 divide-x divide-[#344468] border-t border-[#344468] pt-2.5 text-xs">
            <div className="min-w-0 px-1.5">
              <dt className="flex items-center justify-center gap-1 text-[#9eb2d7]">
                <PixelIcon name="tile" size={12} />
                主次地貌
              </dt>
              <dd className="mt-1 font-medium text-[#f5efe0]">
                {MEDIUM_REGISTRY[inspectedCandidate.planet.archetype.primaryMedium].name}
                {!inspectedCandidate.planet.archetype.isPure
                  ? ` × ${MEDIUM_REGISTRY[inspectedCandidate.planet.archetype.secondaryMedium].name}`
                  : '（纯境）'}
              </dd>
            </div>
            <div className="min-w-0 px-1.5">
              <dt className="flex items-center justify-center gap-1 text-[#9eb2d7]">
                <PixelIcon name="planet" size={12} />
                星体形态
              </dt>
              <dd className="mt-1 font-medium text-[#f5efe0]">
                {PLANET_SHAPE_LABELS[inspectedCandidate.planet.shape]}
              </dd>
            </div>
            <div className="min-w-0 px-1.5">
              <dt className="flex items-center justify-center gap-1 text-[#9eb2d7]">
                <PixelIcon name="moon" size={12} />
                轨道特色
              </dt>
              <dd className="mt-1 font-medium text-[#f5efe0]">
                {summarizeOrbitFeature(inspectedCandidate.planet)}
              </dd>
            </div>
          </dl>
        </aside>
      )}

      {/* 中央全屏星海：4.4s 巡航三标锁三星 → 无缝定格为 3 颗 3D 星球自由悬浮自转 */}
      <main className="relative z-10 flex min-h-0 w-full max-w-[1120px] flex-1 flex-col items-center justify-center">
        {/* 4.4s 全屏无框巡航 + 01/02/03 雷达锁星层 */}
        {phase === 'scanning' && (
          <canvas
            ref={cruiseCanvasRef}
            data-testid="adoption-cruise-canvas"
            width={CRUISE_W}
            height={CRUISE_H}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto h-auto max-h-[60vh] w-full object-contain [image-rendering:pixelated]"
          />
        )}

        {/* 3 颗实时自转悬浮 3D 候选星（与巡航落点 100% 对齐，0 跳变） */}
        <div
          className={`grid w-full ${keepCurrentPlanet ? 'grid-cols-1' : 'grid-cols-3'} items-center justify-items-center gap-2 transition-opacity duration-200 sm:gap-6 ${
            phase === 'scanning' ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          {candidates.map((cand, idx) => {
            const slot = idx as 0 | 1 | 2;
            const painted = Boolean(paintedSlots & (1 << slot));
            const isSelected = selectedIdx === slot;
            const isHovered = hoveredIdx === slot;
            const showReticle = isSelected || isHovered;

            return (
              <button
                key={cand.planet.seed}
                type="button"
                data-testid={`adoption-planet-${slot}`}
                data-planet-seed={cand.seed}
                data-selected={isSelected ? 'true' : 'false'}
                disabled={phase === 'scanning' || !painted || submitting}
                aria-busy={phase !== 'scanning' && !painted}
                onMouseEnter={() => {
                  if (phase !== 'scanning') setHoveredIdx(slot);
                }}
                onMouseLeave={() => {
                  setHoveredIdx((cur) => (cur === slot ? null : cur));
                }}
                onFocus={() => {
                  if (phase !== 'scanning') setHoveredIdx(slot);
                }}
                onBlur={() => {
                  setHoveredIdx((cur) => (cur === slot ? null : cur));
                }}
                onClick={() => handleSelectPlanet(slot)}
                aria-label={`选择候选星 ${cand.planet.archetype.label}（${cand.planet.name}）`}
                className={`ly-orb-float group relative flex w-full min-w-0 cursor-pointer flex-col items-center justify-center bg-transparent p-1 transition-transform duration-200 focus-visible:outline-none disabled:cursor-default ${
                  isSelected ? 'scale-105' : ''
                }`}
                style={{
                  animation:
                    phase !== 'scanning'
                      ? `lyOrbFloat ${(3.4 + idx * 0.45).toFixed(2)}s ease-in-out ${(idx * 0.4).toFixed(2)}s infinite`
                      : undefined,
                }}
              >
                <div className="relative flex aspect-square w-full max-w-[126px] items-center justify-center sm:max-w-[220px] lg:max-w-[268px]">
                  <canvas
                    ref={(el) => {
                      canvasRefs.current[slot] = el;
                    }}
                    width={PLANET_W}
                    height={PLANET_H}
                    aria-hidden="true"
                    className="pointer-events-none h-full w-full object-contain [image-rendering:pixelated]"
                  />

                  {showReticle && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 sm:inset-3"
                    >
                      <span className={`absolute left-0 top-0 h-3 w-0.5 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute left-0 top-0 h-0.5 w-3 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute right-0 top-0 h-3 w-0.5 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute right-0 top-0 h-0.5 w-3 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute bottom-0 left-0 h-3 w-0.5 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute bottom-0 left-0 h-0.5 w-3 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute bottom-0 right-0 h-3 w-0.5 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                      <span className={`absolute bottom-0 right-0 h-0.5 w-3 ${isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'}`} />
                    </span>
                  )}
                </div>

                <span
                  className={`mt-1 text-xs font-medium tracking-wide transition-colors sm:text-sm ${
                    isSelected
                      ? 'text-[#ffdb92]'
                      : isHovered
                        ? 'text-[#f5efe0]'
                        : 'text-[#8fa3c7]'
                  }`}
                >
                  {cand.planet.archetype.label}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* 屏幕正下方居中：点击选中星球后浮现极简星名输入框 + 主按钮「就选这颗 · 开启星球」 */}
      <footer className="relative z-20 flex min-h-[98px] w-full max-w-[520px] shrink-0 flex-col items-center justify-end pb-[max(4px,env(safe-area-inset-bottom))] sm:min-h-[84px]">
        {selectedIdx !== null && selectedCandidate ? (
          <form
            data-testid="adoption-name-bar"
            onSubmit={handleConfirm}
            className="flex w-full flex-col items-center gap-2"
          >
            {namingGuide}
            <div className="flex w-full flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                data-testid="adoption-name-input"
                maxLength={24}
                disabled={submitting || readOnlyPreview}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="为你的星球取个名字"
                aria-label="星球名称"
                className="h-11 min-w-0 border-2 border-[#4a5d87] bg-[#0e1424]/92 px-3.5 text-base font-medium text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus:border-[#ffdb92] sm:flex-1 sm:text-sm"
              />
              <button
                type="submit"
                data-testid="adoption-confirm-btn"
                disabled={submitting || rerollPending}
                className="h-11 shrink-0 cursor-pointer border-2 border-[#090d16] bg-[#ebb043] px-5 text-sm font-bold text-[#1a140d] shadow-[3px_3px_0_#090d16] transition hover:brightness-105 active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60"
              >
                {readOnlyPreview
                  ? '关闭预览'
                  : submitting
                    ? '正在开启…'
                    : '就选这颗 · 开启星球'}
              </button>
            </div>
            {errorMsg && (
              <p role="alert" className="text-xs text-[#ff9ea8]">
                {errorMsg}
              </p>
            )}
          </form>
        ) : (
          <p className="pb-2 text-xs text-[#6f81a6]">
            {phase === 'scanning' ? '正在巡航深空并锁定 3 颗候选星…' : '点击任意一颗星球以命名并开启旅程'}
          </p>
        )}
      </footer>
    </div>
  );
}
