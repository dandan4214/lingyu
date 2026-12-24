'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  PLANET_ARCHETYPES,
  PLANET_SHAPE_LABELS,
  resolveTileState,
  valueNoise2,
  type PlanetConfig,
} from '@lingyu/engine';
import { hex, MEDIUM_REGISTRY, mix } from '@/renderer/palettes';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';
import { PixelIcon } from './PixelIcons';

interface PlanetAdoptionModalProps {
  open: boolean;
  planetNumber: number;
  planet: PlanetConfig;
  isDemoMode?: boolean;
  readOnlyPreview?: boolean;
  onConfirmName: (name: string) => Promise<void> | void;
  onDismiss?: () => void;
}

/** 圆形玻璃仓内 7 颗真实复合母题星球（数量克制不拥挤，靠真实 2D 刚体重力堆积） */
const GACHA_CAPSULE_SPECS: ReadonlyArray<{ seed: string; archetypeId: string }> = [
  { seed: 'GACHA-01', archetypeId: 'land_x_water' },
  { seed: 'GACHA-02', archetypeId: 'sand_x_starlight' },
  { seed: 'GACHA-03', archetypeId: 'ice_x_lava' },
  { seed: 'GACHA-04', archetypeId: 'starlight_x_ice' },
  { seed: 'GACHA-05', archetypeId: 'lava_x_sand' },
  { seed: 'GACHA-06', archetypeId: 'swamp_x_starlight' },
  { seed: 'GACHA-07', archetypeId: 'coast_x_land' },
];

interface CapsuleBitmap {
  id: string;
  label: string;
  canvas: HTMLCanvasElement;
}

interface RigidCapsule {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  vAngle: number;
  spriteIdx: number;
}

let cachedCapsuleBitmaps: CapsuleBitmap[] | null = null;

/** 极速程序化渲染 7 颗 36×36 真实双生态像素星球胶囊（总耗时 < 2ms，彻底告别 210 块地皮同步卡顿！） */
function getGachaCapsuleBitmaps(): CapsuleBitmap[] {
  if (cachedCapsuleBitmaps) return cachedCapsuleBitmaps;
  if (typeof document === 'undefined') return [];

  const S = 36;
  const R = 15;
  const C = S / 2;

  cachedCapsuleBitmaps = GACHA_CAPSULE_SPECS.map((spec, idx) => {
    const arch = PLANET_ARCHETYPES.find((a) => a.id === spec.archetypeId) ?? PLANET_ARCHETYPES[idx]!;
    const c1 = hex(arch.primaryColor);
    const c2 = hex(arch.secondaryColor);
    const out = document.createElement('canvas');
    out.width = S;
    out.height = S;
    const octx = out.getContext('2d');
    if (octx) {
      const img = octx.createImageData(S, S);
      const data = img.data;
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const dx = (x + 0.5 - C) / R;
          const dy = (y + 0.5 - C) / R;
          const d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          const dz = Math.sqrt(Math.max(0, 1 - d2));
          const n = valueNoise2(dx * 3.1 + idx * 5.7, dy * 3.1 - idx * 2.3, 19 + idx * 7);
          const base = n > 0.48 ? c1 : c2;
          const ndotl = dx * -0.58 + dy * -0.56 + dz * 0.59;
          const shade = ndotl > 0.45 ? 1.18 : ndotl > 0.05 ? 1.0 : ndotl > -0.25 ? 0.72 : 0.48;
          const col =
            shade < 0.75
              ? mix([base[0] * shade, base[1] * shade, base[2] * shade], [24, 30, 62], 0.35)
              : [Math.min(255, base[0] * shade), Math.min(255, base[1] * shade), Math.min(255, base[2] * shade)];
          const o = (y * S + x) * 4;
          data[o] = Math.round(col[0]!);
          data[o + 1] = Math.round(col[1]!);
          data[o + 2] = Math.round(col[2]!);
          data[o + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
    }
    return {
      id: spec.archetypeId,
      label: arch.label,
      canvas: out,
    };
  });

  return cachedCapsuleBitmaps;
}

const GLOBE_SIZE = 172;
const GLOBE_CX = GLOBE_SIZE / 2;
const GLOBE_CY = GLOBE_SIZE / 2;
const GLOBE_R = GLOBE_SIZE / 2 - 4;

function createInitialBodies(count: number): RigidCapsule[] {
  const bodies: RigidCapsule[] = [];
  const r = 21;
  // 按自然堆积层序排在球仓下半部，开启后靠重力瞬间落稳，绝不乱晃
  const slots = [
    [GLOBE_CX - 36, GLOBE_CY + 42],
    [GLOBE_CX + 2, GLOBE_CY + 52],
    [GLOBE_CX + 38, GLOBE_CY + 40],
    [GLOBE_CX - 22, GLOBE_CY + 8],
    [GLOBE_CX + 22, GLOBE_CY + 8],
    [GLOBE_CX - 48, GLOBE_CY + 6],
    [GLOBE_CX + 46, GLOBE_CY + 4],
  ];
  for (let i = 0; i < count; i++) {
    const [sx, sy] = slots[i % slots.length]!;
    bodies.push({
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      r,
      angle: ((i * 1.1) % 3) - 1.5,
      vAngle: 0,
      spriteIdx: i,
    });
  }
  return bodies;
}

export function PlanetAdoptionModal({
  open,
  planetNumber,
  planet,
  isDemoMode = false,
  readOnlyPreview = false,
  onConfirmName,
  onDismiss,
}: PlanetAdoptionModalProps) {
  const globeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PlanetRenderer | null>(null);
  const bodiesRef = useRef<RigidCapsule[]>([]);
  const timersRef = useRef<number[]>([]);
  const phaseRef = useRef<'gacha' | 'rolling' | 'dispensing' | 'naming' | 'sealing'>('gacha');

  const [phase, setPhase] = useState<'gacha' | 'rolling' | 'dispensing' | 'naming' | 'sealing'>('gacha');
  const [marqueeIdx, setMarqueeIdx] = useState(0);
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  phaseRef.current = phase;

  const firstTile = useMemo(
    () => planet.tiles.find((t) => t.revealOrder === 0) ?? planet.tiles[0]!,
    [planet],
  );
  const firstMediumCfg = MEDIUM_REGISTRY[firstTile.medium];
  const primaryMediumCfg = MEDIUM_REGISTRY[planet.archetype.primaryMedium];
  const secondaryMediumCfg = MEDIUM_REGISTRY[planet.archetype.secondaryMedium];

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
    setNameInput('');
    setErrorMsg(null);
    setSubmitting(false);
    setPhase('gacha');
    bodiesRef.current = createInitialBodies(GACHA_CAPSULE_SPECS.length);
    return () => clearTimers();
  }, [open, planet.seed]);

  // 顶部 64 种生态池名称滚动
  useEffect(() => {
    if (!open || (phase !== 'gacha' && phase !== 'rolling')) return;
    const interval = phase === 'rolling' ? 65 : 1100;
    const id = window.setInterval(() => {
      setMarqueeIdx((i) => (i + 1) % PLANET_ARCHETYPES.length);
    }, interval);
    return () => window.clearInterval(id);
  }, [open, phase]);

  // 2D 刚体圆球物理模拟（仅在 gacha / rolling 阶段运行；进入 dispensing 立即停机，把主线程全让给 3D 星球放大动画）
  useEffect(() => {
    if (!open || (phase !== 'gacha' && phase !== 'rolling')) return;
    const cv = globeCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const sprites = getGachaCapsuleBitmaps();
    if (bodiesRef.current.length === 0) {
      bodiesRef.current = createInitialBodies(sprites.length || GACHA_CAPSULE_SPECS.length);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const stepPhysics = (dt: number) => {
      const bodies = bodiesRef.current;
      const gravity = 580; // px/s^2
      const damping = phaseRef.current === 'rolling' ? 0.992 : 0.94;

      for (const b of bodies) {
        b.vy += gravity * dt;
        // 仅在点击旋钮的 0.45 秒搅拌期内施加底部向上涡流推力
        if (phaseRef.current === 'rolling') {
          const dx = b.x - GLOBE_CX;
          const dy = b.y - GLOBE_CY;
          b.vx += (-dy * 7.5 + (Math.random() - 0.5) * 420) * dt;
          b.vy += (dx * 5.2 - 860) * dt;
          b.vAngle += (b.vx * 0.015) * dt;
        }
        b.vx *= damping;
        b.vy *= damping;
        b.vAngle *= 0.95;

        // 极低速静止阈值，待机时彻底稳稳停在球仓底部，绝不微抖乱晃
        if (phaseRef.current === 'gacha' && Math.hypot(b.vx, b.vy) < 6) {
          b.vx *= 0.7;
          b.vy *= 0.7;
          b.vAngle *= 0.7;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.vAngle * dt;
      }

      // 3 次迭代解算：球体间刚体碰撞 + 圆形玻璃内壁约束
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i]!;
            const b = bodies[j]!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minDist = a.r + b.r;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const restitution = phaseRef.current === 'rolling' ? 0.55 : 0.22;
                const jImp = (-(1 + restitution) * velAlongNormal) * 0.5;
                a.vx -= jImp * nx;
                a.vy -= jImp * ny;
                b.vx += jImp * nx;
                b.vy += jImp * ny;
                a.vAngle -= (rvx * ny - rvy * nx) * 0.012;
                b.vAngle += (rvx * ny - rvy * nx) * 0.012;
              }
            }
          }
        }

        for (const b of bodies) {
          const dx = b.x - GLOBE_CX;
          const dy = b.y - GLOBE_CY;
          const dist = Math.hypot(dx, dy) || 0.001;
          const maxDist = GLOBE_R - b.r;
          if (dist > maxDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = GLOBE_CX + nx * maxDist;
            b.y = GLOBE_CY + ny * maxDist;
            const vn = b.vx * nx + b.vy * ny;
            if (vn > 0) {
              const bounce = phaseRef.current === 'rolling' ? 0.48 : 0.18;
              b.vx -= (1 + bounce) * vn * nx;
              b.vy -= (1 + bounce) * vn * ny;
              b.vAngle += (-ny * b.vx + nx * b.vy) * 0.008;
            }
          }
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, GLOBE_SIZE, GLOBE_SIZE);
      ctx.imageSmoothingEnabled = false;
      for (const b of bodiesRef.current) {
        const sp = sprites[b.spriteIdx];
        ctx.save();
        ctx.translate(Math.round(b.x), Math.round(b.y));
        ctx.rotate(b.angle);

        // 透明扭蛋圆壳底
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(24, 38, 64, 0.85)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(155, 198, 240, 0.72)';
        ctx.stroke();

        // 内部真实 3D 像素星球
        if (sp) {
          ctx.drawImage(sp.canvas, -b.r + 2, -b.r + 2, (b.r - 2) * 2, (b.r - 2) * 2);
        }

        // 扭蛋壳左上小高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(-b.r + 6, -b.r + 6, 4, 4);
        ctx.restore();
      }
    };

    let settledFrames = 0;

    const loop = (ts: number) => {
      rafId = window.requestAnimationFrame(loop);
      if (ts - lastTs < 32) return; // 锁定 ~30fps，丝滑且极低 CPU
      const dt = Math.max(0.001, Math.min(0.04, (ts - lastTs) / 1000));
      lastTs = ts;
      if (phaseRef.current === 'gacha' && settledFrames > 25) return;
      stepPhysics(dt);
      draw();
      if (phaseRef.current === 'gacha') {
        const maxSpeed = bodiesRef.current.reduce((m, b) => Math.max(m, Math.hypot(b.vx, b.vy)), 0);
        if (maxSpeed < 8) settledFrames += 1;
        else settledFrames = 0;
      } else {
        settledFrames = 0;
      }
    };
    draw();
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, phase]);

  // 舒展自然的 2.6 秒物理抽卡节奏：点击旋钮 → 真实物理搅拌 (1.4s) → 出蛋口滚落并平滑放大成正中大星球 (1.2s) → 授名台
  const handleTurnGacha = () => {
    if (phase !== 'gacha') return;
    clearTimers();
    for (const b of bodiesRef.current) {
      b.vx += (Math.random() - 0.5) * 260;
      b.vy -= 260 + Math.random() * 140;
      b.vAngle += (Math.random() - 0.5) * 8;
    }
    setPhase('rolling');
    const t1 = window.setTimeout(() => {
      setPhase('dispensing');
    }, 1400);
    const t2 = window.setTimeout(() => {
      setPhase('naming');
    }, 2600);
    timersRef.current.push(t1, t2);
  };

  // 弹窗打开后在后台分片异步预热 30 块地皮贴图（每片 5 块），彻底消除出蛋瞬间主线程同步卡死！
  const [previewRuntime, setPreviewRuntime] = useState<PlanetTileRuntime[]>([]);
  const previewBuiltSeedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      previewBuiltSeedRef.current = null;
      setPreviewRuntime([]);
      return;
    }
    if (previewBuiltSeedRef.current === planet.seed) return;

    let cancelled = false;
    const built: PlanetTileRuntime[] = new Array(planet.tiles.length);
    let cursor = 0;
    let timerId = 0;

    const buildChunk = () => {
      if (cancelled) return;
      const end = Math.min(planet.tiles.length, cursor + 5);
      for (let idx = cursor; idx < end; idx++) {
        const t = planet.tiles[idx]!;
        const bp = buildTileBlueprint(t.seed, t.medium);
        const previewTokens = idx % 3 === 0 ? 220_000 : 60_000;
        const st = resolveTileState(bp, previewTokens, 1, 'noon');
        const { thumb, miniature, glowAnchors } = resolvePlanetTileVisual(st);
        built[idx] = {
          index: idx,
          lit: st.isLit,
          tokens: previewTokens,
          heroSpecies: st.heroSpecies,
          phase: idx * 0.41,
          thumb,
          miniature,
          landmarks: glowAnchors,
        };
      }
      cursor = end;
      if (cursor < planet.tiles.length) {
        timerId = window.setTimeout(buildChunk, 16);
      } else {
        previewBuiltSeedRef.current = planet.seed;
        setPreviewRuntime(built);
      }
    };

    timerId = window.setTimeout(buildChunk, 40);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [open, planet]);

  const planetCanvasBranch = phase === 'dispensing' ? 'dispensing' : phase === 'naming' || phase === 'sealing' ? 'naming' : 'none';

  useEffect(() => {
    if (!open || planetCanvasBranch === 'none' || previewRuntime.length === 0) return;
    const canvas = planetCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!rendererRef.current) rendererRef.current = new PlanetRenderer();
    const imgData = ctx.createImageData(PLANET_W, PLANET_H);

    let rafId = 0;
    let lastTs = 0;
    const startTs = performance.now();

    const loop = (ts: number) => {
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden) return;
      if (ts - lastTs < 42) return; // ~24fps，配合球面 LUT 轻盈丝滑
      lastTs = ts;
      const elapsed = Math.max(0, (ts - startTs) / 1000);
      const curPhase = phaseRef.current;
      const spinSpeed = curPhase === 'dispensing' ? 1.5 : curPhase === 'sealing' ? 1.3 : 0.36;
      rendererRef.current!.renderFrame(
        ctx,
        imgData,
        planet,
        previewRuntime,
        elapsed * spinSpeed,
        0.22 + Math.sin(elapsed * 0.5) * 0.08,
        -1,
        -1,
        true,
        elapsed,
        true,
      );
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, planet, previewRuntime, planetCanvasBranch]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!trimmed) {
      setErrorMsg('请先为这颗星球拟定一个专属名称');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    setPhase('sealing');
    try {
      await onConfirmName(trimmed);
    } catch (err) {
      setPhase('naming');
      setErrorMsg(err instanceof Error ? err.message : '铭刻失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const marqueeItem = PLANET_ARCHETYPES[marqueeIdx % PLANET_ARCHETYPES.length]!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="灵屿星核大扭蛋机"
    >
      <style>{`
        @keyframes lyDropAndExpand {
          0% { transform: translateY(118px) scale(0.2); opacity: 0.4; }
          32% { transform: translateY(126px) scale(0.32); opacity: 1; }
          100% { transform: translateY(0px) scale(1); opacity: 1; }
        }
      `}</style>

      <div className="px-console-chassis relative max-h-[92vh] w-full max-w-[560px] overflow-y-auto p-4 sm:p-5">
        <span className="px-console-screw pointer-events-none absolute top-1.5 left-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute top-1.5 right-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute bottom-1.5 left-1.5" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute right-1.5 bottom-1.5" aria-hidden="true" />

        <div className="flex items-center justify-between border-b-2 border-[var(--console-ink)] pb-3">
          <div className="flex items-center gap-2">
            <PixelIcon name="planet" size={16} />
            <span className="font-pixel text-sm font-bold">
              第 #{String(planetNumber).padStart(2, '0')} 颗星球 · {phase === 'naming' || phase === 'sealing' ? '领养授名仪式' : '星核大扭蛋机'}
            </span>
          </div>
          {onDismiss && !submitting && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-console-btn cursor-pointer px-2.5 py-1 text-xs font-bold"
            >
              稍后再定
            </button>
          )}
        </div>

        {/* 阶段 1 & 2：圆形大玻璃球仓像素扭蛋机 + 滚落直放成大星球 */}
        {phase !== 'naming' && phase !== 'sealing' ? (
          <div className="mt-3 flex flex-col items-center gap-3">
            <div className="px-lcd-panel flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs">
              <span className="font-pixel-en text-[11px] text-[#5be37d]">64 星核池</span>
              <span className="flex items-center gap-1.5 font-bold text-[#ffcb70]">
                <span
                  className="inline-block h-2.5 w-2.5 border border-[#080b12]"
                  style={{ backgroundColor: marqueeItem.primaryColor }}
                />
                <span
                  className="inline-block h-2.5 w-2.5 border border-[#080b12]"
                  style={{ backgroundColor: marqueeItem.secondaryColor }}
                />
                <span>{marqueeItem.label}</span>
              </span>
              <span className="font-pixel-en text-[10px] text-[var(--console-lcd-mute)]">8×8 组合</span>
            </div>

            <div className="px-lcd-panel relative flex h-[336px] w-full items-center justify-center overflow-hidden p-2">
              {/* 扭蛋机本体：出蛋直放时迅速淡出，把整块视窗让给滚落放大的专属星球 */}
              <div
                className={`relative h-[322px] w-[280px] select-none transition-all duration-500 ${
                  phase === 'dispensing' ? 'scale-90 opacity-10' : 'scale-100 opacity-100'
                }`}
              >
                {/* 圆形玻璃仓 2D 刚体物理画布 */}
                <div
                  style={{
                    left: '50%',
                    top: '35.8%',
                    width: `${GLOBE_SIZE}px`,
                    height: `${GLOBE_SIZE}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className="absolute overflow-hidden rounded-full bg-[#0e1628]"
                >
                  <canvas
                    ref={globeCanvasRef}
                    width={GLOBE_SIZE}
                    height={GLOBE_SIZE}
                    className="h-full w-full"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>

                {/* 圆形像素大扭蛋机贴图（玻璃反光自然罩在真实星球上方） */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/gacha-machine.png"
                  alt="灵屿圆形像素大扭蛋机"
                  className="pointer-events-none relative z-10 h-full w-full"
                  style={{ imageRendering: 'pixelated' }}
                />

                {/* 中央实体「星球扭蛋旋钮按钮」 */}
                <button
                  type="button"
                  disabled={phase !== 'gacha'}
                  onClick={handleTurnGacha}
                  title="点击转动星球扭蛋"
                  style={{
                    left: '50%',
                    top: '72.8%',
                    transform: `translate(-50%, -50%) rotate(${phase === 'gacha' ? '0deg' : '180deg'})`,
                  }}
                  className="absolute z-20 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-[#ffe094] bg-[#1b2437] shadow-[0_0_12px_rgba(235,176,67,0.6)] transition-transform duration-300 hover:scale-110 disabled:cursor-default"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/lingyu-icon.png"
                    alt="星球扭蛋按钮"
                    className="h-8 w-8"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </button>
              </div>

              {/* 阶段 2（dispensing）：出蛋口滚落并直接平滑放大成最终大星球 */}
              {phase === 'dispensing' && (
                <div
                  style={{
                    animation: 'lyDropAndExpand 1120ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
                    willChange: 'transform, opacity',
                  }}
                  className="absolute inset-0 z-30 flex items-center justify-center"
                >
                  <canvas
                    ref={planetCanvasRef}
                    width={PLANET_W}
                    height={PLANET_H}
                    className="h-[220px] w-[220px]"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
              )}
            </div>

            <div className="px-deck-well w-full p-2.5 text-xs leading-relaxed">
              <strong>培育规则：</strong>30 天启用一颗星球，每日写码消耗的有效 Token 将喂养 1 块专属地皮，次日凌晨 04:00 定格；集满 30 块正式封存入个人星系。
            </div>

            <button
              type="button"
              disabled={phase !== 'gacha'}
              onClick={handleTurnGacha}
              className="px-console-btn-amber flex w-full cursor-pointer items-center justify-center gap-2 py-2.5 text-sm font-bold disabled:opacity-75"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/lingyu-icon.png"
                alt=""
                className="h-4 w-4"
                style={{ imageRendering: 'pixelated' }}
              />
              <span>
                {phase === 'rolling'
                  ? '星核滚动中…'
                  : phase === 'dispensing'
                    ? '专属星球正在现身…'
                    : '转动星球扭蛋 · 抽取今日专属星球'}
              </span>
            </button>
          </div>
        ) : (
          /* 阶段 3：直接承接放大后的大星球授名界面 */
          <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-3.5">
            <div className="px-lcd-panel flex flex-col items-center gap-3 p-4">
              <canvas
                ref={planetCanvasRef}
                width={PLANET_W}
                height={PLANET_H}
                className="h-[216px] w-[216px]"
                style={{ imageRendering: 'pixelated' }}
              />

              <div className="grid w-full grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                <div className="border border-[#293856] bg-[#162034] px-2.5 py-1.5">
                  <div className="text-[var(--console-lcd-mute)]">星球种类</div>
                  <div className="font-bold text-[#ffcb70]">{planet.archetype.label}</div>
                </div>
                <div className="border border-[#293856] bg-[#162034] px-2.5 py-1.5">
                  <div className="text-[var(--console-lcd-mute)]">生态组成</div>
                  <div className="font-bold text-[#f3ecda]">
                    {planet.archetype.isPure
                      ? `${primaryMediumCfg.icon} 纯境${primaryMediumCfg.name}`
                      : `${primaryMediumCfg.name} × ${secondaryMediumCfg.name}`}
                  </div>
                </div>
                <div className="col-span-2 border border-[#293856] bg-[#162034] px-2.5 py-1.5 sm:col-span-1">
                  <div className="text-[var(--console-lcd-mute)]">首块地皮属性</div>
                  <div className="font-bold text-[#a9f5bc]">
                    {firstMediumCfg.icon} {firstMediumCfg.name}
                  </div>
                </div>
              </div>

              <div className="w-full text-center text-[11px] leading-relaxed text-[var(--console-lcd-mute)]">
                星体形态：{PLANET_SHAPE_LABELS[planet.shape]} · 30 天启用一颗星球，每日有效 Token 喂养 1 块地皮，次日 04:00 定格。
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold">
                为你的第 #{planetNumber} 颗星球正式命名
                <span className="ml-1.5 font-normal opacity-70">（铭刻后永久锁定，伴随整段 30 天旅程）</span>
              </label>
              <input
                type="text"
                value={nameInput}
                maxLength={24}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="请输入专属星球名称"
                disabled={submitting}
                autoFocus
                className="w-full border-2 border-[var(--console-ink)] bg-[var(--card)] px-3 py-2 text-sm font-bold text-[var(--fg)] outline-none focus:border-[#ebb043]"
              />
              {readOnlyPreview ? (
                <div className="text-[11px] opacity-70">当前为体验/预览模式，不会修改已锁定的正式星名。</div>
              ) : isDemoMode ? (
                <div className="text-[11px] opacity-70">当前为公开体验模式，星名会保存在本机浏览器中。</div>
              ) : null}
            </div>

            {errorMsg && (
              <div className="border-2 border-rose-500 bg-rose-950/60 px-3 py-1.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="px-console-btn-amber w-full cursor-pointer py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {submitting ? '正在铭刻星名…' : readOnlyPreview ? '完成扭蛋体验' : '确认领养 · 铭刻星名并启程'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
