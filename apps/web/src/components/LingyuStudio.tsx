'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  createRng,
  generatePlanet,
  hashString,
  PLANET_THEME_LABELS,
  resolveTileState,
  type AmbienceType,
  type MediumType,
  type PlanetTheme,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, renderTileSurfaceThumbnail, type WindMode } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const ALL_MEDIA: MediumType[] = ['water', 'coast', 'land', 'lava', 'sand', 'swamp', 'ice', 'starlight'];
const ALL_THEMES: PlanetTheme[] = ['terran', 'archipelago', 'desert_oasis', 'frost_tundra', 'volcanic', 'ice_fire', 'toxic_mire', 'astral_sea'];

interface TileRecord {
  tokens: number;
  ambience: AmbienceType;
  forceEgg: boolean;
  mediumOverride?: MediumType;
}

export default function LingyuStudio() {
  const [view, setView] = useState<'planet' | 'tile'>('planet');
  const [planetSeed, setPlanetSeed] = useState('LY-2026-A7');
  const [themeOverride, setThemeOverride] = useState<'auto' | PlanetTheme>('auto');
  const [planetDark, setPlanetDark] = useState(false);
  const [litCount, setLitCount] = useState(18);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [wind, setWind] = useState<WindMode>('breezy');
  const [windDir, setWindDir] = useState<1 | -1>(1);
  const [regrowKey, setRegrowKey] = useState(0);
  const [planetZoom, setPlanetZoom] = useState(1);
  const [tileZoom, setTileZoom] = useState(1);
  // 谷歌地图式降落过渡状态：idle | diving(太空拉近) | landing(平面→45°展开) | ascending(升空回星球)
  const [phase, setPhase] = useState<'idle' | 'diving' | 'landing' | 'ascending'>('idle');
  const planetStageRef = useRef<HTMLDivElement | null>(null);
  const tileStageRef = useRef<HTMLDivElement | null>(null);

  // 1. 生成确定性星球配置
  const planet = useMemo(
    () => generatePlanet(planetSeed, themeOverride === 'auto' ? {} : { themeOverride }),
    [planetSeed, themeOverride],
  );

  // 2. 单一数据源：30 块地皮的真实养成记录（修改任意地皮 Token/彩蛋，星球总览实时同步！）
  const [tileRecords, setTileRecords] = useState<TileRecord[]>(() =>
    Array.from({ length: 30 }, () => ({ tokens: 1_200_000, ambience: 'noon' as AmbienceType, forceEgg: false })),
  );

  useEffect(() => {
    const rng = createRng(hashString(`INIT_REC:${planet.seed}:${planet.theme}`));
    const ambs: AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];
    setTileRecords(
      planet.tiles.map(() => ({
        tokens: Math.round(Math.pow(10, 4.0 + rng() * 2.9)),
        ambience: ambs[Math.floor(rng() * ambs.length)]!,
        forceEgg: false,
      })),
    );
  }, [planet]);

  // 3. 真实计算全部 30 块地皮的蓝图与状态（彻底解决“星球与地皮不绑定”）
  const resolvedAll = useMemo(() => {
    return planet.tiles.map((meta, idx) => {
      const rec = tileRecords[idx] ?? { tokens: 0, ambience: 'noon' as AmbienceType, forceEgg: false };
      const effectiveMedium = rec.mediumOverride ?? meta.medium;
      const lit = meta.revealOrder < litCount;
      const bp = buildTileBlueprint(meta.seed, effectiveMedium);
      const st = resolveTileState(bp, lit ? rec.tokens : 0, meta.revealOrder + 1, rec.ambience, {
        forceEasterEgg: rec.forceEgg,
      });
      return { meta, rec, bp, st, lit };
    });
  }, [planet, tileRecords, litCount]);

  // 提供给星球总览的运行时数组：每块地皮实时生成 24×24 表面微缩贴图，直接映射到球面 Voronoi 区块！
  const runtimeTiles: PlanetTileRuntime[] = useMemo(
    () =>
      resolvedAll.map(({ meta, st, lit }) => ({
        index: meta.index,
        lit: lit && st.isLit,
        tokens: st.tokens,
        heroSpecies: st.heroSpecies,
        phase: (hashString(meta.seed) % 628) / 100,
        thumb: renderTileSurfaceThumbnail(st),
      })),
    [resolvedAll],
  );

  const curEntry = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const curState = curEntry.st;
  const curRec = curEntry.rec;

  const updateCurrentTile = (patch: Partial<TileRecord>) => {
    setTileRecords((prev) => prev.map((r, i) => (i === selectedIdx ? { ...r, ...patch } : r)));
  };

  const isDark = view === 'planet' ? planetDark : AMBIENCE_REGISTRY[curState.ambience].isDark;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaRendererRef = useRef<DioramaRenderer | null>(null);
  const rotRef = useRef({ y: 0.4, x: 0.22, dragging: false, moved: 0, lastX: 0, lastY: 0, hover: -1 });

  useEffect(() => {
    if (!dioramaRendererRef.current) dioramaRendererRef.current = new DioramaRenderer();
    dioramaRendererRef.current.loadState(curState);
  }, [curState, regrowKey]);

  // 星球渲染循环
  useEffect(() => {
    if (view !== 'planet') return;
    const cv = planetCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!planetRendererRef.current) planetRendererRef.current = new PlanetRenderer();
    const imgData = ctx.createImageData(PLANET_W, PLANET_H);
    let raf = 0, t = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67; last = now; t += dt / 60;
      if (!rotRef.current.dragging) rotRef.current.y += 0.004 * dt;
      // 如果用户在生态箱里改了某块地的介质，星球总览也实时反映新介质
      const syncedPlanet = {
        ...planet,
        tiles: planet.tiles.map((m, i) => ({ ...m, medium: tileRecords[i]?.mediumOverride ?? m.medium })),
      };
      planetRendererRef.current!.renderFrame(
        ctx, imgData, syncedPlanet, runtimeTiles,
        rotRef.current.y, rotRef.current.x, rotRef.current.hover, selectedIdx, planetDark, t,
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, planet, tileRecords, runtimeTiles, selectedIdx, planetDark]);

  // 2.5D 深层生态箱渲染循环
  useEffect(() => {
    if (view !== 'tile') return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!dioramaRendererRef.current) {
      dioramaRendererRef.current = new DioramaRenderer();
      dioramaRendererRef.current.loadState(curState);
    }
    const imgData = ctx.createImageData(DIORAMA_W, DIORAMA_H);
    let raf = 0, t = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67; last = now; t += dt / 60;
      dioramaRendererRef.current!.renderFrame(ctx, imgData, t, dt, wind, windDir);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, wind, windDir, curState]);

  // 原生非被动 wheel / gesture 监听：100% 锁死只在画布区域内缩放，绝不触发整个 Web 页面缩放！
  useEffect(() => {
    const el = view === 'planet' ? planetStageRef.current : tileStageRef.current;
    if (!el) return;
    const setter = view === 'planet' ? setPlanetZoom : setTileZoom;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.ctrlKey ? -e.deltaY * 0.012 : -e.deltaY * 0.0018;
      setter((z) => Math.max(0.6, Math.min(2.2, Number((z + step).toFixed(2)))));
    };
    const preventGesture = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventGesture, { passive: false } as AddEventListenerOptions);
    el.addEventListener('gesturechange', preventGesture, { passive: false } as AddEventListenerOptions);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventGesture);
      el.removeEventListener('gesturechange', preventGesture);
    };
  }, [view]);

  const openTile = (idx: number) => {
    if (phase !== 'idle') return;
    setSelectedIdx(idx);
    if (!resolvedAll[idx]?.lit) {
      setLitCount((c) => Math.max(c, (planet.tiles[idx]?.revealOrder ?? 0) + 1));
    }
    if (view === 'planet') {
      // 阶段 1：太空急速拉近
      setPhase('diving');
      window.setTimeout(() => {
        setView('tile');
        // 阶段 2：从俯视平面平滑倾斜展开为 45° 立体生态箱
        setPhase('landing');
        requestAnimationFrame(() => {
          requestAnimationFrame(() => setPhase('idle'));
        });
      }, 320);
    } else {
      setView('tile');
    }
  };

  const backToPlanet = () => {
    if (phase !== 'idle') return;
    setPhase('ascending');
    window.setTimeout(() => {
      setView('planet');
      setPhase('idle');
    }, 240);
  };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true; rotRef.current.moved = 0;
    rotRef.current.lastX = e.clientX; rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    if (rotRef.current.dragging) {
      const dx = e.clientX - rotRef.current.lastX, dy = e.clientY - rotRef.current.lastY;
      rotRef.current.moved += Math.abs(dx) + Math.abs(dy);
      rotRef.current.y += dx * 0.012;
      // 修复上下拖拽反向：向下拖动时球面跟着向下旋转
      rotRef.current.x = Math.max(-1.2, Math.min(1.2, rotRef.current.x - dy * 0.01));
      rotRef.current.lastX = e.clientX; rotRef.current.lastY = e.clientY;
    }
    const hit = planetRendererRef.current && px >= 0 && px < PLANET_W && py >= 0 && py < PLANET_H
      ? (planetRendererRef.current.hitMap[py * PLANET_W + px] ?? -1) : -1;
    rotRef.current.hover = hit;
    if (hit >= 0) setHoverInfo({ idx: hit, x: e.clientX - rect.left, y: e.clientY - rect.top });
    else setHoverInfo(null);
  };
  const handlePlanetPointerUp = () => {
    const wasClick = rotRef.current.dragging && rotRef.current.moved < 6;
    rotRef.current.dragging = false;
    if (wasClick && rotRef.current.hover >= 0) openTile(rotRef.current.hover);
  };

  const handleTileClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * DIORAMA_W;
    const my = ((e.clientY - rect.top) / rect.height) * DIORAMA_H;
    dioramaRendererRef.current?.interactAt(mx, my);
  };

  const medCfg = MEDIUM_REGISTRY[curState.medium];

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center px-4 py-4">
      <header className="flex flex-wrap items-center justify-center gap-3 pb-2">
        <div className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <span>灵屿 · Token 星球</span>
          <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--mute)]">
            星球 ↔ 地皮 实时绑定 · 沙盒交互版
          </span>
        </div>
        <div className="inline-flex rounded-full bg-[var(--pill)] p-1 text-xs font-medium">
          <button
            onClick={() => setView('planet')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 transition ${view === 'planet' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
          >
            🪐 星球总览（30 块）
          </button>
          <button
            onClick={() => setView('tile')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 transition ${view === 'tile' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
          >
            🧊 地皮 #{selectedIdx + 1} 生态箱
          </button>
        </div>
      </header>

      {/* 视图 1：星球总览（固定 440px 视口框，内部 transform 缩放绝不挤压下方控制框） */}
      {view === 'planet' && (
        <section className="flex w-full flex-col items-center">
          <div
            ref={planetStageRef}
            className="relative flex h-[440px] w-full touch-none items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)]/50"
          >
            <canvas
              ref={planetCanvasRef}
              width={PLANET_W}
              height={PLANET_H}
              style={{
                width: Math.round(PLANET_W * 1.95),
                height: Math.round(PLANET_H * 1.95),
                transform: phase === 'diving' ? 'scale(2.6)' : `scale(${planetZoom})`,
                opacity: phase === 'diving' ? 0 : 1,
                transition: phase === 'diving' ? 'transform 320ms cubic-bezier(0.22,1,0.36,1), opacity 300ms ease-in' : 'transform 90ms ease-out',
              }}
              className="pixel-canvas cursor-grab active:cursor-grabbing"
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              onPointerLeave={() => { rotRef.current.hover = -1; setHoverInfo(null); }}
            />
            <div className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--card)]/90 px-2 py-1 text-xs shadow-sm backdrop-blur">
              <button onClick={() => setPlanetZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">−</button>
              <button onClick={() => setPlanetZoom(1)} className="cursor-pointer px-1 tabular-nums text-[var(--mute)]">{Math.round(planetZoom * 100)}%</button>
              <button onClick={() => setPlanetZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">+</button>
            </div>
            {hoverInfo && (
              <div
                style={{ left: hoverInfo.x, top: hoverInfo.y }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-white shadow backdrop-blur dark:bg-zinc-100/90 dark:text-zinc-900"
              >
                地皮 #{hoverInfo.idx + 1} · {MEDIUM_REGISTRY[resolvedAll[hoverInfo.idx]!.st.medium].icon}{' '}
                {resolvedAll[hoverInfo.idx]!.lit ? `${resolvedAll[hoverInfo.idx]!.st.title} · ${fmtTokens(resolvedAll[hoverInfo.idx]!.st.tokens)}` : '未点亮（点击进入）'}
              </div>
            )}
          </div>

          <div className="mt-1 text-center">
            <h1 className="text-lg font-semibold">
              {planet.name} · {PLANET_THEME_LABELS[planet.theme]}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              已点亮 {litCount} / 30 块 · 每块地皮的真实地标与 Token 状态直接同步展示在球面上
              {planet.ring === 'asteroid_belt' ? ' · 小行星带' : planet.ring !== 'none' ? ' · 星环' : ''}
              {planet.moons.some((m) => m.isStation) ? ' · 轨道空间站' : ''}
            </p>
          </div>

          <div className="mt-3 flex max-w-4xl flex-wrap justify-center gap-1">
            {resolvedAll.map(({ meta, st, lit }, i) => (
              <button
                key={meta.index}
                onClick={() => openTile(i)}
                style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                title={`地皮 #${i + 1} · ${MEDIUM_REGISTRY[st.medium].name} · ${lit ? st.title : '未点亮'}`}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border text-[10px] transition hover:-translate-y-0.5 ${
                  lit ? 'border-transparent font-semibold text-white' : 'border-[var(--line)] bg-[var(--card)] text-[var(--mute)]'
                } ${i === selectedIdx ? 'ring-2 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--bg)]' : ''}`}
              >
                {i + 1}
              </button>
            ))}
          </div>

          <div className="mt-4 grid w-full grid-cols-1 gap-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">星球种子</label>
              <div className="flex gap-1.5">
                <input
                  value={planetSeed}
                  onChange={(e) => setPlanetSeed(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                />
                <button
                  onClick={() => setPlanetSeed(`LY-${Math.floor(1000 + Math.random() * 9000)}`)}
                  className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                >
                  🎲 换一颗
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="flex justify-between text-xs text-[var(--mute)]">
                <span>模拟进度</span>
                <b className="text-[var(--fg)]">{litCount} / 30 天</b>
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setLitCount((c) => Math.min(30, c + 1))} className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]">+ 下一天</button>
                <button onClick={() => setLitCount(30)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]">全亮</button>
                <button onClick={() => setLitCount(0)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]">重置</button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">星球母题（8 种复合生态）</label>
              <select
                value={themeOverride}
                onChange={(e) => setThemeOverride(e.target.value as 'auto' | PlanetTheme)}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
              >
                <option value="auto">按种子随机</option>
                {ALL_THEMES.map((th) => (
                  <option key={th} value={th}>{PLANET_THEME_LABELS[th]}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">舞台底色</label>
              <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                <button onClick={() => setPlanetDark(false)} className={`cursor-pointer rounded-full px-3 py-1 ${!planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>浅灰底</button>
                <button onClick={() => setPlanetDark(true)} className={`cursor-pointer rounded-full px-3 py-1 ${planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>深空底</button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 视图 2：2.5D 深层剖面生态箱（固定 460px 视口框 + 谷歌地图式着陆 45° 展开过渡） */}
      {view === 'tile' && (
        <section className="flex w-full flex-col items-center">
          <div
            ref={tileStageRef}
            className="relative flex h-[460px] w-full touch-none items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)]/50"
          >
            <canvas
              ref={tileCanvasRef}
              width={DIORAMA_W}
              height={DIORAMA_H}
              style={{
                width: Math.round(DIORAMA_W * 1.95),
                height: Math.round(DIORAMA_H * 1.95),
                transform:
                  phase === 'landing'
                    ? 'perspective(950px) rotateX(48deg) rotateZ(-24deg) scale(1.28)'
                    : phase === 'ascending'
                      ? 'perspective(950px) rotateX(32deg) scale(0.72)'
                      : `perspective(950px) rotateX(0deg) rotateZ(0deg) scale(${tileZoom})`,
                opacity: phase === 'landing' || phase === 'ascending' ? 0.15 : 1,
                transition:
                  phase === 'landing'
                    ? 'none'
                    : phase === 'ascending'
                      ? 'transform 240ms ease-in, opacity 220ms ease-in'
                      : 'transform 520ms cubic-bezier(0.22,1,0.36,1), opacity 380ms ease-out',
              }}
              className="pixel-canvas cursor-pointer"
              onClick={handleTileClick}
            />
            <div className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--card)]/90 px-2 py-1 text-xs shadow-sm backdrop-blur">
              <button onClick={() => setTileZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">−</button>
              <button onClick={() => setTileZoom(1)} className="cursor-pointer px-1 tabular-nums text-[var(--mute)]">{Math.round(tileZoom * 100)}%</button>
              <button onClick={() => setTileZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">+</button>
            </div>
          </div>

          <div className="mt-1 text-center">
            <h1 className="text-lg font-semibold">
              地皮 #{selectedIdx + 1} · {curState.title} · {medCfg.icon} {medCfg.name}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              点击任意物件试试互动（火山喷火 / 帆船溅水 / 灯塔与房屋开关灯 / 触手冒毒泡 / 鲸鱼海龟冒爱心 / 点水面惊鱼）
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px]">
                🔍 深层剖面：{medCfg.subsurfaceLabel}
              </span>
              {curState.hasOasis && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                  💧 涌出绿洲
                </span>
              )}
              {curState.hiddenDiscovery && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  ✨ 专属稀有彩蛋：{curState.hiddenDiscovery}
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 grid w-full grid-cols-1 gap-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label className="flex justify-between text-xs text-[var(--mute)]">
                <span>本块地皮 Token（实时同步至星球）</span>
                <b className="tabular-nums text-[var(--fg)]">{fmtTokens(curRec.tokens)}</b>
              </label>
              <input
                type="range"
                min={2.7}
                max={7.1}
                step={0.01}
                value={Math.max(2.7, Math.min(7.1, Math.log10(Math.max(500, curRec.tokens))))}
                onChange={(e) => updateCurrentTile({ tokens: Math.round(Math.pow(10, Number(e.target.value))) })}
                className="w-full accent-[var(--fg)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">地皮介质（调试切换，同步回星球）</label>
              <select
                value={curState.medium}
                onChange={(e) => updateCurrentTile({ mediumOverride: e.target.value as MediumType })}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
              >
                {ALL_MEDIA.map((m) => (
                  <option key={m} value={m}>
                    {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name}（{MEDIUM_REGISTRY[m].subsurfaceLabel}）
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">时段氛围</label>
              <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                {(['morning', 'noon', 'dusk', 'night'] as const).map((a) => (
                  <button
                    key={a}
                    onClick={() => updateCurrentTile({ ambience: a })}
                    className={`cursor-pointer rounded-full px-3 py-1 ${curRec.ambience === a ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                  >
                    {AMBIENCE_REGISTRY[a].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">风力 / 风向</label>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                  {([['calm', '无风'], ['breezy', '微风'], ['storm', '风暴']] as const).map(([v, label]) => (
                    <button key={v} onClick={() => setWind(v)} className={`cursor-pointer rounded-full px-2.5 py-1 ${wind === v ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>{label}</button>
                  ))}
                </div>
                <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                  <button onClick={() => setWindDir(-1)} className={`cursor-pointer rounded-full px-2 py-1 ${windDir === -1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>←</button>
                  <button onClick={() => setWindDir(1)} className={`cursor-pointer rounded-full px-2 py-1 ${windDir === 1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}>→</button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">稀有彩蛋 & 重置</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => updateCurrentTile({ forceEgg: !curRec.forceEgg })}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ${curRec.forceEgg ? 'bg-amber-400 text-zinc-950' : 'bg-[var(--pill)] text-[var(--fg)]'}`}
                >
                  ✨ {curRec.forceEgg ? '已亮彩蛋' : '预览专属彩蛋'}
                </button>
                <button onClick={() => setRegrowKey((k) => k + 1)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs">重新长出</button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">返回星球查看同步变化</label>
              <button onClick={backToPlanet} className="w-fit cursor-pointer rounded-full bg-[var(--fg)] px-4 py-1.5 text-xs font-medium text-[var(--bg)]">
                ← 升空回星球总览
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
