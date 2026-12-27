'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { PixelIcon } from './PixelIcons';
import { playUiChime } from '@/audio/ambientEngine';

export interface PlanetAdoptionSelection {
  candidateIndex: 0 | 1 | 2;
  candidate: AdoptionCandidate;
}

interface PlanetAdoptionModalProps {
  open: boolean;
  planetNumber: number;
  planet: PlanetConfig;
  seenMedia?: ReadonlyArray<MediumType>;
  isDemoMode?: boolean;
  readOnlyPreview?: boolean;
  onConfirmName: (name: string, selection?: PlanetAdoptionSelection) => Promise<void> | void;
  onDismiss?: () => void;
}

type ModalPhase = 'preview' | 'scanning' | 'selecting' | 'sealing';

interface BakedPlanetThumb {
  seed: string;
  label: string;
  shapeLabel: string;
  canvas: HTMLCanvasElement;
}

const SHOWCASE_SEEDS: ReadonlyArray<string> = [
  'OBS-CRYSTAL-01',
  'OBS-CUBE-07',
  'OBS-BELT-12',
  'OBS-RING-19',
  'OBS-ROCK-23',
  'OBS-STAR-31',
];

const BARREL_W = 480;
const BARREL_H = 216;
const THUMB_PX = 96;
const SCAN_TOTAL_MS = 2750;
const LOCK_TIMES_SEC: readonly [number, number, number] = [1.35, 1.75, 2.15];
const DOCK_START_SEC: readonly [number, number, number] = [1.0, 1.32, 1.68];
const DOCK_POSITIONS: ReadonlyArray<{ cx: number; cy: number }> = [
  { cx: 104, cy: 112 },
  { cx: 240, cy: 108 },
  { cx: 376, cy: 112 },
];

let cachedShowcaseThumbs: BakedPlanetThumb[] | null = null;
const candidateThumbCache = new Map<string, HTMLCanvasElement>();

function buildFastRuntimeTiles(planet: PlanetConfig): PlanetTileRuntime[] {
  return planet.tiles.map((t, idx) => {
    const bp = buildTileBlueprint(t.seed, t.medium);
    const previewTokens = idx % 3 === 0 ? 220_000 : 60_000;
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

function bakePlanetThumb(planet: PlanetConfig, sharedRenderer: PlanetRenderer): HTMLCanvasElement {
  const cached = candidateThumbCache.get(planet.seed);
  if (cached) return cached;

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
    const runtime = buildFastRuntimeTiles(planet);
    sharedRenderer.renderFrame(fctx, imgData, planet, runtime, 0.55, 0.22, -1, -1, true, 1.2, true);
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, THUMB_PX, THUMB_PX);
    octx.drawImage(full, 0, 0, PLANET_W, PLANET_H, 0, 0, THUMB_PX, THUMB_PX);
  }

  if (candidateThumbCache.size > 48) {
    const firstKey = candidateThumbCache.keys().next().value;
    if (firstKey) candidateThumbCache.delete(firstKey);
  }
  candidateThumbCache.set(planet.seed, out);
  return out;
}

function formatRaDec(seed: string, yaw: number, pitch: number): { ra: string; dec: string } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const baseH = Math.abs(h) % 24;
  const baseM = Math.abs(h >> 5) % 60;
  const sec = Math.floor(Math.abs(((yaw * 180) / Math.PI) % 60));
  const decDeg = Math.round(((Math.abs(h >> 11) % 68) - 34) + pitch * 18);
  const decMin = Math.abs(h >> 17) % 60;
  return {
    ra: `${String(baseH).padStart(2, '0')}h ${String(baseM).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`,
    dec: `${decDeg >= 0 ? '+' : '-'}${String(Math.abs(decDeg)).padStart(2, '0')}°${String(decMin).padStart(2, '0')}'`,
  };
}

export function PlanetAdoptionModal({
  open,
  planetNumber,
  planet,
  seenMedia,
  isDemoMode = false,
  readOnlyPreview = false,
  onConfirmName,
  onDismiss,
}: PlanetAdoptionModalProps) {
  const cruiseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PlanetRenderer | null>(null);
  const candidateCanvasesRef = useRef<Array<HTMLCanvasElement | null>>([null, null, null]);
  const scanStartMsRef = useRef<number>(0);
  const scrollXRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const phaseRef = useRef<ModalPhase>('preview');
  const rotRef = useRef({ y: 0.45, x: 0.22, dragging: false, lastX: 0, lastY: 0 });
  const focusSnapStartRef = useRef<number>(0);

  const [phase, setPhase] = useState<ModalPhase>('preview');
  const [lockedCount, setLockedCount] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<0 | 1 | 2>(0);
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showcaseThumbs, setShowcaseThumbs] = useState<BakedPlanetThumb[]>([]);
  const [candidateThumbs, setCandidateThumbs] = useState<Array<string | null>>([null, null, null]);
  const [telemetryText, setTelemetryText] = useState('RA 04h 18m // DEC +14°22\'');
  const [scanTicker, setScanTicker] = useState('正在扫视这片星海…');

  phaseRef.current = phase;

  const seenKey = useMemo(() => (seenMedia ? seenMedia.join(',') : ''), [seenMedia]);

  const candidates = useMemo(
    () => generateAdoptionCandidates(planet.seed, planetNumber, seenMedia),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planet.seed, planetNumber, seenKey],
  );

  const activeCandidate = candidates[selectedSlot] ?? candidates[0];
  const activePlanet = activeCandidate.planet;

  const firstTile = useMemo(
    () => activePlanet.tiles.find((t) => t.revealOrder === 0) ?? activePlanet.tiles[0]!,
    [activePlanet],
  );
  const firstMediumCfg = MEDIUM_REGISTRY[firstTile.medium];
  const primaryMediumCfg = MEDIUM_REGISTRY[activePlanet.archetype.primaryMedium];
  const secondaryMediumCfg = MEDIUM_REGISTRY[activePlanet.archetype.secondaryMedium];

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => {
    if (!open) {
      clearTimers();
      return;
    }
    clearTimers();
    setPhase('preview');
    setLockedCount(0);
    setSelectedSlot(0);
    setNameInput('');
    setErrorMsg(null);
    setSubmitting(false);
    rotRef.current = { y: 0.45, x: 0.22, dragging: false, lastX: 0, lastY: 0 };
    return () => clearTimers();
  }, [open, planet.seed, planetNumber]);

  useEffect(() => {
    if (!open || !onDismiss) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDismiss, submitting]);

  // 异步离线烘焙深空巡航样片 + 3 颗候选星微缩图，保证打开零卡顿
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    let cancelled = false;
    if (!rendererRef.current) rendererRef.current = new PlanetRenderer();
    const sharedRenderer = rendererRef.current;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (!cachedShowcaseThumbs) {
        cachedShowcaseThumbs = SHOWCASE_SEEDS.map((seed) => {
          const p = generatePlanet(seed);
          return {
            seed,
            label: p.archetype.label,
            shapeLabel: PLANET_SHAPE_LABELS[p.shape],
            canvas: bakePlanetThumb(p, sharedRenderer),
          };
        });
      }
      setShowcaseThumbs(cachedShowcaseThumbs);

      const nextUrls: Array<string | null> = [null, null, null];
      const nextCanvases: Array<HTMLCanvasElement | null> = [null, null, null];
      candidates.forEach((cand, idx) => {
        const cv = bakePlanetThumb(cand.planet, sharedRenderer);
        nextCanvases[idx] = cv;
        nextUrls[idx] = cv.toDataURL();
      });
      candidateCanvasesRef.current = nextCanvases;
      if (!cancelled) setCandidateThumbs(nextUrls);
    }, 24);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, candidates]);

  // 阶段 1 & 2：精密深空星海巡航 + 雷达光学对焦 Canvas 实时演出（纯 Canvas，无外挂视频）
  useEffect(() => {
    if (!open || (phase !== 'preview' && phase !== 'scanning')) return;
    const cv = cruiseCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 78 }, (_, i) => ({
      x: ((i * 97 + 19) % BARREL_W),
      y: ((i * 53 + 11) % BARREL_H),
      speed: 8 + (i % 4) * 7,
      bright: i % 5 === 0 ? 0.85 : i % 2 === 0 ? 0.5 : 0.28,
      size: i % 9 === 0 ? 2 : 1,
    }));

    // 复用离屏粗化画布，避免 rAF 内每帧分配 DOM
    const coarse28 = document.createElement('canvas');
    coarse28.width = 28;
    coarse28.height = 28;
    const coarse28Ctx = coarse28.getContext('2d');
    const coarse48 = document.createElement('canvas');
    coarse48.width = 48;
    coarse48.height = 48;
    const coarse48Ctx = coarse48.getContext('2d');

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
    const easeOutQuad = (t: number) => 1 - (1 - t) ** 2;

    const loop = (ts: number) => {
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden) return;
      if (ts - lastTs < 28) return; // ~35fps 克制流畅
      const dt = Math.max(0.001, Math.min(0.05, (ts - lastTs) / 1000));
      lastTs = ts;
      const elapsed = (ts - startTs) / 1000;
      const isScan = phaseRef.current === 'scanning';
      const scanElapsed = isScan ? Math.max(0, (ts - scanStartMsRef.current) / 1000) : 0;

      // 0.0s–1.2s 平缓加速巡航展示异形星，1.2s 后平滑减速至微缓星海背景漂移
      let scrollSpeed = 34;
      if (isScan) {
        if (scanElapsed < 0.45) {
          scrollSpeed = 34 + (205 - 34) * easeOutQuad(scanElapsed / 0.45);
        } else if (scanElapsed < 1.15) {
          scrollSpeed = 205;
        } else if (scanElapsed < 1.85) {
          scrollSpeed = 205 - (205 - 22) * easeOutCubic((scanElapsed - 1.15) / 0.7);
        } else {
          scrollSpeed = 22;
        }
      }
      scrollXRef.current += dt * scrollSpeed;
      const scrollX = scrollXRef.current;

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#080d18';
      ctx.fillRect(0, 0, BARREL_W, BARREL_H);

      // 1px 极细深空赤经/赤纬测绘网格
      ctx.strokeStyle = 'rgba(72, 108, 158, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = 48; gx < BARREL_W; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, BARREL_H);
        ctx.stroke();
      }
      for (let gy = 36; gy < BARREL_H; gy += 36) {
        ctx.beginPath();
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(BARREL_W, gy + 0.5);
        ctx.stroke();
      }

      // 视差星海背景点阵
      for (const s of stars) {
        const sx = ((s.x - scrollX * (s.speed / 28)) % BARREL_W + BARREL_W) % BARREL_W;
        const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 2.2 + s.y);
        ctx.fillStyle = `rgba(216, 232, 255, ${(s.bright * twinkle).toFixed(2)})`;
        ctx.fillRect(Math.floor(sx), Math.floor(s.y), s.size, s.size);
      }

      // 轨道参考线
      ctx.strokeStyle =
        isScan && scanElapsed >= 2.15 ? 'rgba(235, 176, 67, 0.24)' : 'rgba(130, 174, 232, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, BARREL_H * 0.52 + 0.5);
      ctx.lineTo(BARREL_W, BARREL_H * 0.52 + 0.5);
      ctx.stroke();

      // 景深轨道横移的千变万化异形展示星（1.05s–1.48s 渐隐退场，让位于 3 颗真实候选星）
      const showcaseFade = isScan
        ? scanElapsed < 1.05
          ? 1
          : Math.max(0, 1 - (scanElapsed - 1.05) / 0.43)
        : 1;
      const pool = showcaseThumbs;
      if (pool.length > 0 && showcaseFade > 0.02) {
        const spacing = 128;
        const beltSpan = pool.length * spacing;

        for (let i = 0; i < pool.length; i++) {
          const item = pool[i]!;
          const rawX = ((i * spacing - scrollX) % beltSpan + beltSpan) % beltSpan - 64;
          if (rawX < -88 || rawX > BARREL_W + 88) continue;

          const depthLayer = i % 3;
          const size = depthLayer === 0 ? 78 : depthLayer === 1 ? 62 : 50;
          const py =
            depthLayer === 0
              ? BARREL_H * 0.52 - size / 2
              : depthLayer === 1
                ? BARREL_H * 0.41 - size / 2
                : BARREL_H * 0.64 - size / 2;

          ctx.save();
          ctx.globalAlpha = (depthLayer === 0 ? 1 : depthLayer === 1 ? 0.78 : 0.52) * showcaseFade;
          ctx.drawImage(item.canvas, Math.round(rawX), Math.round(py), size, size);
          ctx.restore();
        }
      }

      // 巡航前段（preview 或 scanning < 1.25s）：主十字准星扫描
      if (!isScan || scanElapsed < 1.25) {
        const reticleAlpha = isScan && scanElapsed > 0.95 ? Math.max(0, 1 - (scanElapsed - 0.95) / 0.3) : 1;
        const cx = Math.floor(BARREL_W / 2 + (isScan ? Math.sin(scanElapsed * 5.2) * 56 : 0));
        const cy = Math.floor(BARREL_H * 0.52 + (isScan ? Math.cos(scanElapsed * 4.1) * 14 : 0));
        const boxR = isScan ? 46 - Math.round((scanElapsed % 0.42) * 14) : 48;

        ctx.save();
        ctx.globalAlpha = reticleAlpha;
        ctx.strokeStyle = isScan ? 'rgba(235, 176, 67, 0.78)' : 'rgba(158, 176, 207, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - boxR - 14, cy + 0.5);
        ctx.lineTo(cx - boxR + 4, cy + 0.5);
        ctx.moveTo(cx + boxR - 4, cy + 0.5);
        ctx.lineTo(cx + boxR + 14, cy + 0.5);
        ctx.moveTo(cx + 0.5, cy - boxR - 12);
        ctx.lineTo(cx + 0.5, cy - boxR + 4);
        ctx.moveTo(cx + 0.5, cy + boxR - 4);
        ctx.lineTo(cx + 0.5, cy + boxR + 12);
        ctx.stroke();

        const tick = 9;
        ctx.strokeStyle = isScan ? '#ebb043' : 'rgba(158, 176, 207, 0.65)';
        ctx.beginPath();
        ctx.moveTo(cx - boxR, cy - boxR + tick);
        ctx.lineTo(cx - boxR, cy - boxR);
        ctx.lineTo(cx - boxR + tick, cy - boxR);

        ctx.moveTo(cx + boxR - tick, cy - boxR);
        ctx.lineTo(cx + boxR, cy - boxR);
        ctx.lineTo(cx + boxR, cy - boxR + tick);

        ctx.moveTo(cx - boxR, cy + boxR - tick);
        ctx.lineTo(cx - boxR, cy + boxR);
        ctx.lineTo(cx - boxR + tick, cy + boxR);

        ctx.moveTo(cx + boxR - tick, cy + boxR);
        ctx.lineTo(cx + boxR, cy + boxR);
        ctx.lineTo(cx + boxR, cy + boxR - tick);
        ctx.stroke();
        ctx.restore();
      }

      // 1.00s – 2.75s：3 颗真实候选星依次滑入左 / 中 / 右停靠位，3 枚独立 1px 雷达标框依次逐个锁定
      if (isScan && scanElapsed >= 1.0) {
        const candCanvases = candidateCanvasesRef.current;
        const planetSize = 84;
        const baseBoxR = 44;

        for (let idx = 0; idx < 3; idx++) {
          const entryStart = DOCK_START_SEC[idx]!;
          const lockAt = LOCK_TIMES_SEC[idx]!;
          if (scanElapsed < entryStart) continue;

          const dock = DOCK_POSITIONS[idx]!;
          const slideDur = Math.max(0.25, lockAt - entryStart);
          const slideT = Math.min(1, (scanElapsed - entryStart) / slideDur);
          const easedSlide = easeOutCubic(slideT);

          const startX = BARREL_W + 64;
          const cx = Math.round(startX + (dock.cx - startX) * easedSlide);
          const hoverY = slideT >= 1 ? Math.sin(elapsed * 2.1 + idx * 2.0) * 1.2 : 0;
          const cy = Math.round(dock.cy + hoverY);

          const candCanvas = candCanvases[idx];
          const isLocked = scanElapsed >= lockAt;
          const lockAge = isLocked ? scanElapsed - lockAt : -1;

          // 绘制真实候选星（锁定瞬间伴随 0.15s 光学像素锐化：粗像素块 → 清晰原生像素）
          if (candCanvas) {
            const drawX = Math.round(cx - planetSize / 2);
            const drawY = Math.round(cy - planetSize / 2);
            ctx.save();
            ctx.globalAlpha = Math.min(1, 0.35 + slideT * 0.65);
            if (isLocked && lockAge < 0.07 && coarse28Ctx) {
              coarse28Ctx.imageSmoothingEnabled = false;
              coarse28Ctx.clearRect(0, 0, 28, 28);
              coarse28Ctx.drawImage(candCanvas, 0, 0, 28, 28);
              ctx.drawImage(coarse28, drawX, drawY, planetSize, planetSize);
            } else if (isLocked && lockAge < 0.15 && coarse48Ctx) {
              coarse48Ctx.imageSmoothingEnabled = false;
              coarse48Ctx.clearRect(0, 0, 48, 48);
              coarse48Ctx.drawImage(candCanvas, 0, 0, 48, 48);
              ctx.drawImage(coarse48, drawX, drawY, planetSize, planetSize);
            } else {
              ctx.drawImage(candCanvas, drawX, drawY, planetSize, planetSize);
            }
            ctx.restore();
          }

          // 独立 1px 精密雷达标框（01 / 02 / 03）依次亮起并收束套住候选星
          if (isLocked) {
            const snapT = Math.min(1, lockAge / 0.18);
            const boxR = Math.round(baseBoxR + (1 - easeOutQuad(snapT)) * 14);
            const left = cx - boxR;
            const right = cx + boxR;
            const top = cy - boxR;
            const bottom = cy + boxR;
            const tick = 10;

            ctx.save();
            // 极克制外框细线
            ctx.strokeStyle = 'rgba(235, 176, 67, 0.28)';
            ctx.lineWidth = 1;
            ctx.strokeRect(left + 0.5, top + 0.5, boxR * 2, boxR * 2);

            // 锁定瞬间 1px 绿色光学扫描线扫过标框
            if (lockAge < 0.16) {
              const flashY = Math.round(top + (lockAge / 0.16) * (boxR * 2));
              ctx.fillStyle = 'rgba(91, 227, 125, 0.38)';
              ctx.fillRect(left + 1, flashY, boxR * 2 - 1, 2);
            }

            // 四角 1px 琥珀金像素角标
            ctx.strokeStyle = '#ebb043';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(left + 0.5, top + tick + 0.5);
            ctx.lineTo(left + 0.5, top + 0.5);
            ctx.lineTo(left + tick + 0.5, top + 0.5);

            ctx.moveTo(right - tick + 0.5, top + 0.5);
            ctx.lineTo(right + 0.5, top + 0.5);
            ctx.lineTo(right + 0.5, top + tick + 0.5);

            ctx.moveTo(left + 0.5, bottom - tick + 0.5);
            ctx.lineTo(left + 0.5, bottom + 0.5);
            ctx.lineTo(left + tick + 0.5, bottom + 0.5);

            ctx.moveTo(right - tick + 0.5, bottom + 0.5);
            ctx.lineTo(right + 0.5, bottom + 0.5);
            ctx.lineTo(right + 0.5, bottom - tick + 0.5);
            ctx.stroke();

            // 四边中点 1px 精密准星刻痕
            ctx.strokeStyle = 'rgba(235, 176, 67, 0.72)';
            ctx.beginPath();
            ctx.moveTo(cx + 0.5, top - 3.5);
            ctx.lineTo(cx + 0.5, top + 2.5);
            ctx.moveTo(cx + 0.5, bottom - 2.5);
            ctx.lineTo(cx + 0.5, bottom + 3.5);
            ctx.moveTo(left - 3.5, cy + 0.5);
            ctx.lineTo(left + 2.5, cy + 0.5);
            ctx.moveTo(right - 2.5, cy + 0.5);
            ctx.lineTo(right + 3.5, cy + 0.5);
            ctx.stroke();

            // 左上角精密编号铭牌（01 / 02 / 03 + 绿灯）
            ctx.fillStyle = 'rgba(8, 13, 24, 0.92)';
            ctx.fillRect(left + 2, top + 2, 26, 13);
            ctx.strokeStyle = 'rgba(235, 176, 67, 0.65)';
            ctx.strokeRect(left + 2.5, top + 2.5, 25, 12);
            ctx.fillStyle = '#5be37d';
            ctx.fillRect(left + 5, top + 7, 3, 3);
            ctx.fillStyle = '#ffcb70';
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(`0${idx + 1}`, left + 11, top + 4);

            // 标框下方极细形态标签
            const cand = candidates[idx];
            if (cand && snapT > 0.5) {
              ctx.fillStyle = 'rgba(205, 222, 248, 0.88)';
              ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';
              ctx.fillText(cand.planet.archetype.label, cx, bottom + 5);
            }
            ctx.restore();
          }
        }
      }

      // 扫描垂直光带（极克制 1px 细线，三标锁定定格后收起）
      if (isScan && scanElapsed < 2.25) {
        const scanLineX = Math.floor((scanElapsed * 310) % BARREL_W);
        ctx.fillStyle = 'rgba(91, 227, 125, 0.24)';
        ctx.fillRect(scanLineX, 0, 1, BARREL_H);
      }
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, showcaseThumbs, candidates]);

  // 预构建当前选中候选星的 30 块地皮运行态，用于主镜筒 360° 完整 2.5D/3D 实时渲染
  const activeRuntimeTiles = useMemo(
    () => (open ? buildFastRuntimeTiles(activePlanet) : []),
    [open, activePlanet],
  );

  // 阶段 3：主镜筒单一焦点 360° 可旋转 2.5D/3D 像素星球 + 切换时 0.2s 像素光学对焦锐化
  useEffect(() => {
    if (!open || (phase !== 'selecting' && phase !== 'sealing') || activeRuntimeTiles.length === 0) return;
    const canvas = planetCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!rendererRef.current) rendererRef.current = new PlanetRenderer();

    const imgData = ctx.createImageData(PLANET_W, PLANET_H);
    const scratchCanvas = document.createElement('canvas');
    scratchCanvas.width = PLANET_W;
    scratchCanvas.height = PLANET_H;
    const scratchCtx = scratchCanvas.getContext('2d');
    const lowCanvas = document.createElement('canvas');
    const lctx = lowCanvas.getContext('2d');

    focusSnapStartRef.current = performance.now();

    let rafId = 0;
    let lastTs = 0;
    let lastHudUpdate = 0;
    const startTs = performance.now();

    const loop = (ts: number) => {
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden) return;
      const minInterval = rotRef.current.dragging ? 28 : 42;
      if (ts - lastTs < minInterval) return;
      const dt = lastTs === 0 ? 0.016 : Math.max(0.001, Math.min(0.06, (ts - lastTs) / 1000));
      lastTs = ts;
      const elapsed = Math.max(0, (ts - startTs) / 1000);

      if (!rotRef.current.dragging) {
        rotRef.current.y += dt * (phaseRef.current === 'sealing' ? 1.15 : 0.34);
      }

      const focusElapsed = ts - focusSnapStartRef.current;
      if (focusElapsed < 200 && scratchCtx && lctx) {
        // 0.2s 光学对焦锐化：粗像素块 → 锐利原生像素（复用预分配画布，零 DOM 分配）
        const factor = focusElapsed < 90 ? 4 : 2;
        const lowW = Math.floor(PLANET_W / factor);
        const lowH = Math.floor(PLANET_H / factor);
        if (lowCanvas.width !== lowW || lowCanvas.height !== lowH) {
          lowCanvas.width = lowW;
          lowCanvas.height = lowH;
        }
        rendererRef.current!.renderFrame(
          scratchCtx,
          imgData,
          activePlanet,
          activeRuntimeTiles,
          rotRef.current.y,
          rotRef.current.x,
          -1,
          -1,
          true,
          elapsed,
          true,
        );
        lctx.imageSmoothingEnabled = false;
        lctx.clearRect(0, 0, lowW, lowH);
        lctx.drawImage(scratchCanvas, 0, 0, lowW, lowH);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, PLANET_W, PLANET_H);
        ctx.drawImage(lowCanvas, 0, 0, PLANET_W, PLANET_H);
      } else {
        rendererRef.current!.renderFrame(
          ctx,
          imgData,
          activePlanet,
          activeRuntimeTiles,
          rotRef.current.y,
          rotRef.current.x,
          -1,
          -1,
          true,
          elapsed,
          true,
        );
      }

      if (ts - lastHudUpdate > 240) {
        lastHudUpdate = ts;
        const { ra, dec } = formatRaDec(activePlanet.seed, rotRef.current.y, rotRef.current.x);
        setTelemetryText(`RA ${ra} // DEC ${dec}`);
      }
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase, activePlanet, activeRuntimeTiles]);

  const handleStartScan = () => {
    if (phase !== 'preview') return;
    clearTimers();
    // 若用户极快点击，确保 3 颗真实候选星缩略图已同步就绪
    if (!candidateCanvasesRef.current.every(Boolean)) {
      if (!rendererRef.current) rendererRef.current = new PlanetRenderer();
      const sharedRenderer = rendererRef.current;
      candidateCanvasesRef.current = candidates.map((cand) => bakePlanetThumb(cand.planet, sharedRenderer));
    }
    scanStartMsRef.current = performance.now();
    setPhase('scanning');
    setLockedCount(0);
    setScanTicker('正在星海里寻觅合适的星球…');

    const t1 = window.setTimeout(() => {
      setLockedCount(1);
      playUiChime('lock');
      setScanTicker(`找到第 1 颗 · ${candidates[0].planet.archetype.label}`);
    }, Math.round(LOCK_TIMES_SEC[0] * 1000));

    const t2 = window.setTimeout(() => {
      setLockedCount(2);
      playUiChime('lock');
      setScanTicker(`找到第 2 颗 · ${candidates[1].planet.archetype.label}`);
    }, Math.round(LOCK_TIMES_SEC[1] * 1000));

    const t3 = window.setTimeout(() => {
      setLockedCount(3);
      playUiChime('lock');
      setScanTicker('3 颗候选星已就位，马上开启观测');
    }, Math.round(LOCK_TIMES_SEC[2] * 1000));

    const t4 = window.setTimeout(() => {
      setSelectedSlot(0);
      setPhase('selecting');
    }, SCAN_TOTAL_MS);

    timersRef.current.push(t1, t2, t3, t4);
  };

  const handleSelectCandidate = (idx: 0 | 1 | 2) => {
    if (submitting || selectedSlot === idx) return;
    setSelectedSlot(idx);
    playUiChime('select');
    setErrorMsg(null);
    focusSnapStartRef.current = performance.now();
  };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rotRef.current.dragging) return;
    const dx = e.clientX - rotRef.current.lastX;
    const dy = e.clientY - rotRef.current.lastY;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    rotRef.current.y += dx * 0.012;
    rotRef.current.x = Math.max(-1.05, Math.min(1.05, rotRef.current.x - dy * 0.012));
  };

  const handlePlanetPointerUp = () => {
    rotRef.current.dragging = false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!trimmed) {
      setErrorMsg('先给这颗星球起个名字吧（1–24 字）');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    setPhase('sealing');
    try {
      await onConfirmName(trimmed, {
        candidateIndex: selectedSlot,
        candidate: activeCandidate,
      });
    } catch (err) {
      setPhase('selecting');
      setErrorMsg(err instanceof Error ? err.message : '命名保存失败，请稍后再试');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const orbitLabels = activePlanet.moons
    .map((m) => (m.kind ? PLANET_ORBIT_LABELS[m.kind] : '卫星'))
    .slice(0, 3)
    .join(' · ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="灵屿深空像素天文观测屏"
    >
      <div className="px-console-chassis relative max-h-[94vh] w-full max-w-[660px] overflow-y-auto p-3.5 sm:p-5">
        <span className="px-console-screw pointer-events-none absolute top-1.5 left-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute top-1.5 right-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute bottom-1.5 left-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute right-1.5 bottom-1.5" aria-hidden="true" />

        {/* 顶部仪器铭牌条 */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--console-ink)] pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <PixelIcon name="planet" size={15} />
            <span className="font-pixel truncate text-sm font-bold">
              第 #{String(planetNumber).padStart(2, '0')} 颗星球 ·{' '}
              {phase === 'preview'
                ? '星海观测仪'
                : phase === 'scanning'
                  ? '正在寻找星球'
                  : '选星与命名'}
            </span>
          </div>
          {onDismiss && !submitting && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-console-btn shrink-0 cursor-pointer px-2.5 py-1 text-xs font-bold"
            >
              稍后再定
            </button>
          )}
        </div>

        {/* 阶段 1 & 2：深空星海预览与雷达巡航捕获 */}
        {phase === 'preview' || phase === 'scanning' ? (
          <div className="mt-3 flex flex-col gap-3">
            {/* 精密深空主镜筒视窗 */}
            <div className="px-deck-screen relative overflow-hidden p-1.5">
              {/* 四角 1px 像素刻度角标 */}
              <span className="pointer-events-none absolute top-2 left-2 z-10 h-2.5 w-2.5 border-t border-l border-[#7fa6d8]/70" />
              <span className="pointer-events-none absolute top-2 right-2 z-10 h-2.5 w-2.5 border-t border-r border-[#7fa6d8]/70" />
              <span className="pointer-events-none absolute bottom-2 left-2 z-10 h-2.5 w-2.5 border-b border-l border-[#7fa6d8]/70" />
              <span className="pointer-events-none absolute right-2 bottom-2 z-10 h-2.5 w-2.5 border-r border-b border-[#7fa6d8]/70" />

              <div className="pointer-events-none absolute top-2.5 right-3.5 left-3.5 z-10 flex items-center justify-between text-[10px]">
                <span className="font-pixel-en text-[#9eb0cf]">OBS-64 // DEEP FIELD</span>
                <span className="font-pixel-en text-[#5be37d]">
                  {phase === 'scanning' ? `${lockedCount}/3 TARGETS LOCKED` : 'READY'}
                </span>
              </div>

              <canvas
                ref={cruiseCanvasRef}
                width={BARREL_W}
                height={BARREL_H}
                className="block h-[200px] w-full sm:h-[228px]"
                style={{ imageRendering: 'pixelated' }}
              />

              <div className="pointer-events-none absolute right-3.5 bottom-2 left-3.5 z-10 flex items-center justify-between text-[10px] text-[#9eb0cf]">
                <span className="truncate">
                  {phase === 'scanning' ? scanTicker : '6 种星体 · 64 种地貌 · 各异星环'}
                </span>
                <span className="font-pixel-en shrink-0">{telemetryText}</span>
              </div>
            </div>

            {/* 底部 3 枚极简雷达捕获槽 */}
            <div className="grid grid-cols-3 gap-2">
              {candidates.map((cand, idx) => {
                const locked = phase === 'scanning' && lockedCount > idx;
                return (
                  <div
                    key={cand.seed}
                    className={`border px-2.5 py-2 text-xs transition-colors ${
                      locked
                        ? 'border-[#ebb043] bg-[#162136] text-[#f3ecda]'
                        : 'border-[#263552] bg-[#0e1524] text-[#7c90b2]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-pixel-en">SLOT 0{idx + 1}</span>
                      <span className={`font-pixel-en ${locked ? 'text-[#5be37d]' : 'text-[#556684]'}`}>
                        {locked ? 'LOCKED' : 'STANDBY'}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11px] font-medium">
                      {locked ? cand.planet.archetype.label : '等待发现…'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-deck-well flex flex-col gap-2 p-2.5 text-xs leading-relaxed">
              <div>
                每次会挑出 3 颗形态与地貌各不相同的候选星，选定并命名后开启 30 天养成。
              </div>
            </div>

            <button
              type="button"
              disabled={phase === 'scanning'}
              onClick={handleStartScan}
              className="px-console-btn-amber flex w-full cursor-pointer items-center justify-center gap-2 py-2.5 text-sm font-bold disabled:opacity-75"
            >
              <PixelIcon name="sparkle" size={14} />
              <span>{phase === 'scanning' ? '正在寻星…' : '开始寻星'}</span>
            </button>
          </div>
        ) : (
          /* 阶段 3：主镜筒单一焦点 360° 观测 + 精密天体参数 + 底部 3 枚雷达槽 + 落户命名 */
          <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.15fr_0.85fr]">
              {/* 左侧/上方：深空单一焦点主镜筒（支持 360° 拖拽旋转） */}
              <div className="px-deck-screen relative flex flex-col items-center justify-center overflow-hidden p-2">
                <span className="pointer-events-none absolute top-2 left-2 z-10 h-2.5 w-2.5 border-t border-l border-[#7fa6d8]/75" />
                <span className="pointer-events-none absolute top-2 right-2 z-10 h-2.5 w-2.5 border-t border-r border-[#7fa6d8]/75" />
                <span className="pointer-events-none absolute bottom-2 left-2 z-10 h-2.5 w-2.5 border-b border-l border-[#7fa6d8]/75" />
                <span className="pointer-events-none absolute right-2 bottom-2 z-10 h-2.5 w-2.5 border-r border-b border-[#7fa6d8]/75" />

                <div className="pointer-events-none absolute top-2 right-3 left-3 z-10 flex items-center justify-between text-[10px]">
                  <span className="font-pixel-en text-[#ebb043]">TARGET 0{selectedSlot + 1}</span>
                  <span className="font-pixel-en text-[#9eb0cf]">{telemetryText}</span>
                </div>

                {/* 极细镜筒十字参考线 */}
                <span
                  className="pointer-events-none absolute top-1/2 left-3 right-3 h-px bg-[#7fa6d8]/12"
                  aria-hidden="true"
                />
                <span
                  className="pointer-events-none absolute top-7 bottom-7 left-1/2 w-px bg-[#7fa6d8]/12"
                  aria-hidden="true"
                />

                <canvas
                  ref={planetCanvasRef}
                  width={PLANET_W}
                  height={PLANET_H}
                  onPointerDown={handlePlanetPointerDown}
                  onPointerMove={handlePlanetPointerMove}
                  onPointerUp={handlePlanetPointerUp}
                  onPointerCancel={handlePlanetPointerUp}
                  title="拖拽可 360° 旋转观测候选星球"
                  className="relative z-10 h-[212px] w-[212px] touch-none cursor-grab active:cursor-grabbing sm:h-[228px] sm:w-[228px]"
                  style={{ imageRendering: 'pixelated' }}
                />

                <div className="pointer-events-none mt-0.5 text-[10px] text-[#8ea2c4]">
                  按住拖动可 360° 转着看
                </div>
              </div>

              {/* 右侧/下方：精密天文仪器参数面板 */}
              <div className="px-lcd-panel flex flex-col justify-between gap-2.5 p-3 text-xs">
                <div className="flex flex-col gap-1.5 border-b border-[#263552] pb-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-pixel text-sm font-bold text-[#ffcb70]">
                      {activePlanet.archetype.label}
                    </span>
                    {activeCandidate.hasUnseenBiome && (
                      <span
                        data-testid="unseen-biome-badge"
                        className="shrink-0 border border-[#5be37d]/70 bg-[#10261b] px-1.5 py-0.5 text-[10px] font-medium text-[#8ef5a8]"
                      >
                        新地貌
                      </span>
                    )}
                  </div>
                  <div className="font-pixel-en text-[10px] text-[#a8bcdb]">
                    SEED {activePlanet.seed}
                  </div>
                </div>

                <dl className="flex flex-col gap-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#a8bcdb]">星体形态</dt>
                    <dd className="font-semibold text-[#f3ecda]">{PLANET_SHAPE_LABELS[activePlanet.shape]}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#a8bcdb]">地貌组合</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-[#f3ecda]">
                      <span
                        className="inline-block h-2.5 w-2.5 border border-[#080b12]"
                        style={{ backgroundColor: activePlanet.archetype.primaryColor }}
                      />
                      <span
                        className="inline-block h-2.5 w-2.5 border border-[#080b12]"
                        style={{ backgroundColor: activePlanet.archetype.secondaryColor }}
                      />
                      <span>
                        {activePlanet.archetype.isPure
                          ? `纯${primaryMediumCfg.name}`
                          : `${primaryMediumCfg.name} × ${secondaryMediumCfg.name}`}
                      </span>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#a8bcdb]">星环</dt>
                    <dd className="font-semibold text-[#f3ecda]">{PLANET_RING_LABELS[activePlanet.ring]}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#a8bcdb]">环绕物</dt>
                    <dd className="truncate text-right font-semibold text-[#f3ecda]">{orbitLabels || '无'}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#a8bcdb]">首块地皮</dt>
                    <dd className="font-semibold text-[#a9f5bc]">{firstMediumCfg.name}</dd>
                  </div>
                </dl>

                <div className="border-t border-[#263552] pt-2 text-[11px] leading-relaxed text-[#a8bcdb]">
                  每天有效 Token 养大 1 块地皮，次日 04:00 定格，满 30 块收进星系。
                </div>
              </div>
            </div>

            {/* 底部极简轨道观测槽（01 / 02 / 03，替代三张大卡片） */}
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="候选星球轨道槽">
              {candidates.map((cand, idx) => {
                const slot = idx as 0 | 1 | 2;
                const active = selectedSlot === slot;
                const thumbUrl = candidateThumbs[idx];
                return (
                  <button
                    key={cand.seed}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`adoption-slot-${idx}`}
                    onClick={() => handleSelectCandidate(slot)}
                    className={`relative flex cursor-pointer items-center gap-2 border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-[#ebb043] bg-[#18243b] text-[#f3ecda]'
                        : 'border-[#2c3f63] bg-[#10192b] text-[#c2d4f0] hover:border-[#5a79b0] hover:bg-[#16233a]'
                    }`}
                  >
                    {/* 选中态 1px 像素角框高亮 */}
                    {active && (
                      <>
                        <span className="pointer-events-none absolute top-0.5 left-0.5 h-1.5 w-1.5 border-t border-l border-[#ffcb70]" />
                        <span className="pointer-events-none absolute right-0.5 bottom-0.5 h-1.5 w-1.5 border-r border-b border-[#ffcb70]" />
                      </>
                    )}
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#080d18]">
                      {thumbUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbUrl}
                          alt={cand.planet.archetype.label}
                          className="h-9 w-9"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      ) : (
                        <span
                          className="h-5 w-5 border border-[#080b12]"
                          style={{ backgroundColor: cand.planet.archetype.primaryColor }}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-pixel-en text-[10px] ${active ? 'text-[#ebb043]' : 'text-[#8aa2ca]'}`}>
                          0{idx + 1}
                        </span>
                        {cand.hasUnseenBiome && (
                          <span className="h-1.5 w-1.5 shrink-0 bg-[#5be37d]" title="含未探索生态" />
                        )}
                      </div>
                      <div className="truncate text-[11px] font-bold">{cand.planet.archetype.label}</div>
                      <div className="truncate text-[10px] text-[#9ab0d4]">
                        {PLANET_SHAPE_LABELS[cand.planet.shape]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 落户授名表单 */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lingyu-adoption-name" className="text-xs font-bold">
                给这颗星起个名字（0{selectedSlot + 1} · {activePlanet.archetype.label}）
                <span className="ml-1.5 font-normal opacity-70">
                  {isDemoMode ? '（本次体验有效，可随时重置）' : '（确认后锁定，不可更改）'}
                </span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="lingyu-adoption-name"
                  type="text"
                  value={nameInput}
                  maxLength={24}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="比如：微光之屿、晚风小星"
                  disabled={submitting}
                  autoFocus
                  className="min-w-0 flex-1 border-2 border-[var(--console-ink)] bg-[var(--card)] px-3 py-2 text-sm font-bold text-[var(--fg)] outline-none focus:border-[#ebb043]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-console-btn-amber shrink-0 cursor-pointer px-4 py-2 text-sm font-bold disabled:opacity-60"
                >
                  {submitting
                    ? '正在保存…'
                    : readOnlyPreview
                      ? '结束预览'
                      : '就选这颗'}
                </button>
              </div>
              {readOnlyPreview && (
                <div className="text-[11px] opacity-70">预览模式，不会改动你当前的星球。</div>
              )}
            </div>

            {errorMsg && (
              <div className="border-2 border-[#e05d5d] bg-[#2b141a] px-3 py-1.5 text-xs text-[#ffd4dc]">
                {errorMsg}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
