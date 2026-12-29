'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  hashString,
  MIN_ACTIVE_TOKENS,
  resolveTileState,
  type PlanetTheme,
} from '@lingyu/engine';
import {
  PLANET_H,
  PLANET_W,
  PlanetRenderer,
  type PlanetTileRuntime,
} from '@/renderer/planetRenderer';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import type { IncomingHourlyBucket } from '@/server/store';

function getClientLogicalDate(now = new Date()): string {
  const shifted = new Date(now.getTime() - 4 * 3600 * 1000);
  const yyyy = shifted.getFullYear();
  const mm = String(shifted.getMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface MemoryPlanetPreviewCanvasProps {
  seed: string;
  theme: PlanetTheme | 'auto';
  pastActiveDays: number;
  buckets?: ReadonlyArray<IncomingHourlyBucket>;
  size?: number;
}

export function MemoryPlanetPreviewCanvas({
  seed,
  theme,
  pastActiveDays,
  buckets = [],
  size = 172,
}: MemoryPlanetPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const planet = useMemo(
    () => generatePlanet(seed, theme === 'auto' ? {} : { themeOverride: theme }),
    [seed, theme],
  );

  // 从过往历史小时桶按逻辑日汇总每天有效 Token，用于真实点亮预览球面对应天数块
  const pastDailyTokens = useMemo(() => {
    const today = getClientLogicalDate(new Date());
    const byDate = new Map<string, number>();
    for (const b of buckets) {
      if (!b || b.logicalDate >= today) continue;
      byDate.set(b.logicalDate, (byDate.get(b.logicalDate) ?? 0) + Math.max(0, b.tokens));
    }
    return [...byDate.entries()]
      .filter(([, total]) => total >= MIN_ACTIVE_TOKENS)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([, total]) => total);
  }, [buckets]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const renderer = new PlanetRenderer();
    const img = ctx.createImageData(PLANET_W, PLANET_H);
    const activeCount = Math.max(1, Math.min(30, pastActiveDays || pastDailyTokens.length));

    const runtimeTiles: PlanetTileRuntime[] = planet.tiles.map((meta) => {
      const lit = meta.revealOrder < activeCount;
      const tokens = lit
        ? (pastDailyTokens[meta.revealOrder] ?? 180_000)
        : 0;
      const bp = buildTileBlueprint(meta.seed, meta.medium);
      const st = resolveTileState(bp, tokens, meta.revealOrder + 1, 'noon', {
        forceEasterEgg: false,
      });
      const { thumb, miniature, miniatureAnchor, glowAnchors } = resolvePlanetTileVisual(st);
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

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = -Infinity;
    let yaw = 0.65;
    let disposed = false;

    const draw = (tSec: number) => {
      renderer.renderFrame(ctx, img, planet, runtimeTiles, yaw, 0.22, -1, -1, true, tSec, true);
      ctx.putImageData(img, 0, 0);
    };

    draw(0);
    if (reducedMotion) return;

    const loop = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(loop);
      if (document.hidden || now - lastDraw < 62) return;
      const dt = lastDraw < 0 ? 0.062 : Math.min(0.12, (now - lastDraw) / 1000);
      lastDraw = now;
      yaw += dt * 0.42;
      draw(now / 1000);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [planet, pastActiveDays, pastDailyTokens]);

  return (
    <canvas
      ref={canvasRef}
      width={PLANET_W}
      height={PLANET_H}
      data-testid="memory-planet-3d-preview"
      aria-label={`零号回忆星 3D 预览：${planet.name}`}
      className="block shrink-0 [image-rendering:pixelated]"
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
}
