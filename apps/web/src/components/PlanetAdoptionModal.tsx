'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generateAdoptionCandidates,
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
import { playUiChime } from '@/audio/ambientEngine';

export interface PlanetAdoptionSelection {
  candidateIndex: 0 | 1 | 2;
  candidate: AdoptionCandidate;
}

export interface PlanetAdoptionModalProps {
  open: boolean;
  planetNumber: number;
  planet: PlanetConfig;
  seenMedia?: ReadonlyArray<MediumType>;
  isDemoMode?: boolean;
  readOnlyPreview?: boolean;
  onConfirmName: (name: string, selection?: PlanetAdoptionSelection) => Promise<void> | void;
  onDismiss?: () => void;
}

type ScanPhase = 'scanning' | 'ready' | 'sealing';

const SCAN_DURATION_MS = 1450;

const STARFIELD = Array.from({ length: 46 }, (_, idx) => ({
  left: ((idx * 37 + 7) % 96) + 2,
  top: ((idx * 53 + 11) % 92) + 4,
  size: idx % 6 === 0 ? 3 : 2,
  color: idx % 3 === 0 ? '#8ef0ff' : idx % 3 === 1 ? '#ffebaa' : '#b7c7e8',
  opacity: idx % 4 === 0 ? 0.42 : 0.2,
}));

function buildPreviewRuntimeTiles(planet: PlanetConfig): PlanetTileRuntime[] {
  return planet.tiles.map((t, idx) => {
    const bp = buildTileBlueprint(t.seed, t.medium);
    const previewTokens = idx % 2 === 0 ? 900_000 : 180_000;
    const st = resolveTileState(bp, previewTokens, 1, 'noon');
    const { thumb, miniature, glowAnchors } = resolvePlanetTileVisual(st);
    return {
      index: idx,
      lit: st.isLit,
      tokens: previewTokens,
      heroSpecies: st.heroSpecies,
      phase: idx * 0.41,
      thumb,
      miniature,
      landmarks: glowAnchors,
    };
  });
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

export function PlanetAdoptionModal({
  open,
  planetNumber,
  planet,
  seenMedia,
  readOnlyPreview = false,
  onConfirmName,
  onDismiss,
}: PlanetAdoptionModalProps) {
  const candidates = useMemo(
    () => generateAdoptionCandidates(planet.seed, planetNumber, seenMedia),
    [planet.seed, planetNumber, seenMedia],
  );

  const [phase, setPhase] = useState<ScanPhase>('scanning');
  const [lockedCount, setLockedCount] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<0 | 1 | 2 | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<0 | 1 | 2 | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([null, null, null]);
  const scanTimersRef = useRef<number[]>([]);
  const phaseRef = useRef<ScanPhase>(phase);
  phaseRef.current = phase;

  // 打开时重置并启动全屏扫射（reducedMotion 下直接进入 ready）
  useEffect(() => {
    for (const id of scanTimersRef.current) window.clearTimeout(id);
    scanTimersRef.current = [];

    if (!open) return;

    setHoveredIdx(null);
    setSelectedIdx(null);
    setNameInput('');
    setSubmitting(false);
    setErrorMsg(null);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setLockedCount(3);
      setPhase('ready');
      return;
    }

    setLockedCount(0);
    setPhase('scanning');

    scanTimersRef.current.push(
      window.setTimeout(() => setLockedCount(1), 420),
      window.setTimeout(() => setLockedCount(2), 820),
      window.setTimeout(() => setLockedCount(3), 1180),
      window.setTimeout(() => {
        setPhase('ready');
      }, SCAN_DURATION_MS),
    );

    return () => {
      for (const id of scanTimersRef.current) window.clearTimeout(id);
      scanTimersRef.current = [];
    };
  }, [open, planet.seed, planetNumber]);

  // Escape 快速关闭
  useEffect(() => {
    if (!open || !onDismiss) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDismiss, submitting]);

  // 3 颗候选 3D 星球共享单 rAF 循环（~18fps 低功耗，纯透明底直接悬浮于全屏深靛蓝星海）
  useEffect(() => {
    if (!open) return;

    const renderers = [new PlanetRenderer(), new PlanetRenderer(), new PlanetRenderer()];
    const ctxs = canvasRefs.current.map((cv) => cv?.getContext('2d') ?? null);
    const imgDatas = ctxs.map((ctx) => (ctx ? ctx.createImageData(PLANET_W, PLANET_H) : null));
    let runtimes = candidates.map((c) => buildPreviewRuntimeTiles(c.planet));

    const unsub = landmarkStore.subscribe(() => {
      runtimes = candidates.map((c) => buildPreviewRuntimeTiles(c.planet));
    });
    void landmarkStore.load();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const rotYs = [0.35, 1.45, 2.55];
    let rafId = 0;
    let lastDraw = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDraw < 55) return; // ~18fps 节能顺滑自转
      const dt = Math.min(0.09, (now - (lastDraw || now)) / 1000);
      lastDraw = now;
      const tSec = now / 1000;

      for (let i = 0; i < 3; i++) {
        const ctx = ctxs[i];
        const img = imgDatas[i];
        const cand = candidates[i];
        const rt = runtimes[i];
        if (!ctx || !img || !cand || !rt) continue;
        if (!reducedMotion) {
          rotYs[i] = (rotYs[i] ?? 0) + dt * (0.28 + i * 0.05);
        }
        renderers[i]!.renderFrame(
          ctx,
          img,
          cand.planet,
          rt,
          rotYs[i]!,
          0.22,
          -1,
          -1,
          true,
          tSec,
          true,
        );
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      unsub();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, candidates]);

  if (!open) return null;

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
    if (selectedIdx === null || !selectedCandidate || submitting) return;
    if (readOnlyPreview) {
      onDismiss?.();
      return;
    }
    const cleaned = nameInput.trim() || selectedCandidate.planet.name;
    setSubmitting(true);
    setPhase('sealing');
    setErrorMsg(null);
    try {
      await onConfirmName(cleaned, {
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
        @keyframes lySweepLine {
          0% { transform: translateX(-10vw); opacity: 0; }
          15% { opacity: 0.9; }
          85% { opacity: 0.9; }
          100% { transform: translateX(110vw); opacity: 0; }
        }
        @keyframes lyOrbFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-sweep-line, .ly-orb-float { animation: none !important; }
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

        {/* 全屏极细像素扫描光带（仅 scanning 阶段滑过） */}
        {phase === 'scanning' && (
          <div
            className="ly-sweep-line absolute inset-y-0 left-0 w-[2px] bg-[#7ef3ff]"
            style={{
              boxShadow: '0 0 18px 2px rgba(126, 243, 255, 0.45)',
              animation: `lySweepLine ${SCAN_DURATION_MS}ms linear 1 forwards`,
            }}
          />
        )}
      </div>

      {/* 顶部栏：左上极低调「稍后再定」 + 居中轻提示 */}
      <header className="relative z-20 flex w-full max-w-[1160px] shrink-0 items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {onDismiss && (
            <button
              type="button"
              data-testid="adoption-dismiss-btn"
              disabled={submitting}
              onClick={onDismiss}
              className="min-h-9 cursor-pointer px-1 text-xs text-[#8fa3c7] transition-colors hover:text-[#f5efe0] disabled:opacity-40 sm:text-sm"
            >
              稍后再定
            </button>
          )}
        </div>

        <div className="pointer-events-none hidden flex-col items-center text-center sm:flex">
          <p className="text-sm font-medium tracking-wide text-[#d8e3f5]">
            {phase === 'scanning'
              ? `正在扫射深空星海 · 发现候选星（${lockedCount}/3）`
              : selectedIdx !== null
                ? '已锁定你的专属星球，为它取个名字吧'
                : '悬停查看星球详情，点击选中你的第一颗星球'}
          </p>
        </div>

        {/* 右上角占位（实际悬浮详情卡片绝对定位在右上角，避免顶栏抖动） */}
        <div className="w-16 shrink-0" aria-hidden="true" />
      </header>

      {/* 右上角轻盈像素对话小卡片（悬停或选中任意一颗星球时浮现，无厚重套娃大框） */}
      {phase !== 'scanning' && inspectedCandidate && (
        <aside
          data-testid="adoption-detail-card"
          aria-live="polite"
          className="pointer-events-none fixed right-4 top-14 z-30 w-[min(268px,calc(100vw-2rem))] border border-[#4a5d87] bg-[#161f36]/92 px-3.5 py-3 text-left shadow-[3px_3px_0_#090d16] sm:right-8 sm:top-16"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-sm font-bold text-[#ffdb92]">
              {inspectedCandidate.planet.archetype.label}
            </span>
            {inspectedCandidate.hasUnseenBiome && (
              <span className="border border-[#7ef3ff]/70 bg-[#142c3e] px-1.5 py-0.5 text-[10px] font-semibold text-[#7ef3ff]">
                新地貌
              </span>
            )}
          </div>
          <dl className="mt-2 space-y-1 text-xs text-[#c7d4ec]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8699bd]">主次地貌</dt>
              <dd className="font-medium text-[#f5efe0]">
                {MEDIUM_REGISTRY[inspectedCandidate.planet.archetype.primaryMedium].name}
                {!inspectedCandidate.planet.archetype.isPure
                  ? ` × ${MEDIUM_REGISTRY[inspectedCandidate.planet.archetype.secondaryMedium].name}`
                  : '（纯境）'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8699bd]">星体形态</dt>
              <dd className="font-medium text-[#f5efe0]">
                {PLANET_SHAPE_LABELS[inspectedCandidate.planet.shape]}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#8699bd]">轨道特色</dt>
              <dd className="truncate font-medium text-[#f5efe0]">
                {summarizeOrbitFeature(inspectedCandidate.planet)}
              </dd>
            </div>
          </dl>
        </aside>
      )}

      {/* 中央全屏星海：3 颗 3D 像素候选星球无框自由悬浮自转 */}
      <main className="relative z-10 flex min-h-0 w-full max-w-[1120px] flex-1 flex-col items-center justify-center">
        <p className="mb-3 text-center text-xs text-[#a9b9d6] sm:hidden">
          {phase === 'scanning'
            ? `正在扫射星海（${lockedCount}/3）`
            : selectedIdx !== null
              ? '已选中，可在下方命名并开启'
              : '点按任意一颗星球查看并选中'}
        </p>

        <div className="grid w-full grid-cols-3 items-center justify-items-center gap-2 sm:gap-6">
          {candidates.map((cand, idx) => {
            const slot = idx as 0 | 1 | 2;
            const visible = phase !== 'scanning' || lockedCount > idx;
            const isSelected = selectedIdx === slot;
            const isHovered = hoveredIdx === slot;
            const showReticle = visible && (phase === 'scanning' || isSelected || isHovered);

            return (
              <button
                key={cand.planet.seed}
                type="button"
                data-testid={`adoption-planet-${slot}`}
                data-selected={isSelected ? 'true' : 'false'}
                disabled={phase === 'scanning' || submitting}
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
                className={`ly-orb-float group relative flex cursor-pointer flex-col items-center justify-center bg-transparent p-1 transition-all duration-300 focus-visible:outline-none disabled:cursor-default ${
                  visible ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
                } ${isSelected ? 'scale-105' : ''}`}
                style={{
                  animation:
                    phase !== 'scanning'
                      ? `lyOrbFloat ${(3.4 + idx * 0.45).toFixed(2)}s ease-in-out ${(idx * 0.4).toFixed(2)}s infinite`
                      : undefined,
                }}
              >
                <div className="relative flex h-[126px] w-[126px] items-center justify-center sm:h-[220px] sm:w-[220px] lg:h-[268px] lg:w-[268px]">
                  <canvas
                    ref={(el) => {
                      canvasRefs.current[slot] = el;
                    }}
                    width={PLANET_W}
                    height={PLANET_H}
                    aria-hidden="true"
                    className="pointer-events-none h-full w-full object-contain [image-rendering:pixelated]"
                  />

                  {/* 极简 4 角像素准星（扫描锁定态青蓝、悬停态浅蓝、选中态暖金） */}
                  {showReticle && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 sm:inset-3"
                    >
                      <span
                        className={`absolute left-0 top-0 h-3 w-0.5 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute left-0 top-0 h-0.5 w-3 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute right-0 top-0 h-3 w-0.5 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute right-0 top-0 h-0.5 w-3 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 left-0 h-3 w-0.5 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 left-0 h-0.5 w-3 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 right-0 h-3 w-0.5 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 right-0 h-0.5 w-3 ${
                          isSelected ? 'bg-[#ffdb92]' : 'bg-[#7ef3ff]'
                        }`}
                      />
                    </span>
                  )}
                </div>

                {/* 星球下方极克制单行星类名（无卡片底框） */}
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

      {/* 屏幕正下方居中：点击选中星球后浮现极简命名输入框 + 主按钮「就选这颗 · 开启星球」 */}
      <footer className="relative z-20 flex min-h-[84px] w-full max-w-[520px] shrink-0 flex-col items-center justify-end pb-1">
        {selectedIdx !== null && selectedCandidate ? (
          <form
            data-testid="adoption-name-bar"
            onSubmit={handleConfirm}
            className="flex w-full flex-col items-center gap-2"
          >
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
                className="h-11 min-w-0 flex-1 border-2 border-[#4a5d87] bg-[#0e1424]/92 px-3.5 text-sm font-medium text-[#f5efe0] outline-none placeholder:text-[#6f81a6] focus:border-[#ffdb92]"
              />
              <button
                type="submit"
                data-testid="adoption-confirm-btn"
                disabled={submitting}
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
            {phase === 'scanning' ? '正在校准星海坐标…' : '点击任意一颗星球以命名并开启旅程'}
          </p>
        )}
      </footer>
    </div>
  );
}
