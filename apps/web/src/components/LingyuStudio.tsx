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
import { ROBOT_FORM_LABELS, type RobotAnimRow, type RobotBiomeForm } from '@/renderer/companionRobot';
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [robotPreview, setRobotPreview] = useState<RobotAnimRow | 'dive' | null>(null);
  const [robotForm, setRobotForm] = useState<RobotBiomeForm>('gardener');
  // 谷歌地图式降落过渡状态：idle | diving(太空拉近) | landing(平面→45°展开) | ascending(升空回星球)
  const [phase, setPhase] = useState<'idle' | 'diving' | 'landing' | 'ascending'>('idle');
  const stageRef = useRef<HTMLDivElement | null>(null);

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
    // 若用户直接拖动 Token 滑块或调试当前地皮，而该地皮尚未点亮，则自动点亮以确保滑块与小机器人立即生效！
    if (
      ((patch.tokens !== undefined && patch.tokens >= 1000) || patch.forceEgg || patch.mediumOverride) &&
      !resolvedAll[selectedIdx]?.lit
    ) {
      setLitCount((c) => Math.max(c, (planet.tiles[selectedIdx]?.revealOrder ?? 0) + 1));
    }
  };

  const activeAmbience: AmbienceType = view === 'tile' ? curState.ambience : planetDark ? 'night' : 'noon';
  const isDark = view === 'planet' ? planetDark : AMBIENCE_REGISTRY[curState.ambience].isDark;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.ambience = activeAmbience;
  }, [isDark, activeAmbience]);

  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaRendererRef = useRef<DioramaRenderer | null>(null);
  const rotRef = useRef({ y: 0.4, x: 0.22, dragging: false, moved: 0, lastX: 0, lastY: 0, hover: -1 });

  useEffect(() => {
    if (!dioramaRendererRef.current) dioramaRendererRef.current = new DioramaRenderer();
    dioramaRendererRef.current.loadState(curState);
  }, [curState, regrowKey]);

  useEffect(() => {
    dioramaRendererRef.current?.setRobotActionPreview(robotPreview);
  }, [robotPreview, view]);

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
    let raf = 0, t = 0, last = performance.now(), formTick = 0;
    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67; last = now; t += dt / 60;
      dioramaRendererRef.current!.renderFrame(ctx, imgData, t, dt, wind, windDir);
      formTick += 1;
      if (formTick % 18 === 0) {
        const f = dioramaRendererRef.current!.getRobotForm();
        setRobotForm((prev) => (prev === f ? prev : f));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, wind, windDir, curState]);

  // 原生非被动 wheel / gesture 监听：100% 锁死只在中央舞台区域内缩放，绝不触发整个 Web 页面缩放！
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const setter = view === 'planet' ? setPlanetZoom : setTileZoom;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.ctrlKey ? -e.deltaY * 0.012 : -e.deltaY * 0.0018;
      setter((z) => Math.max(0.55, Math.min(2.4, Number((z + step).toFixed(2)))));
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
    if (hit >= 0 && stageRef.current) {
      const stageRect = stageRef.current.getBoundingClientRect();
      setHoverInfo({ idx: hit, x: e.clientX - stageRect.left, y: e.clientY - stageRect.top - 12 });
    } else {
      setHoverInfo(null);
    }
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
  const curZoom = view === 'planet' ? planetZoom : tileZoom;
  const setCurZoom = view === 'planet' ? setPlanetZoom : setTileZoom;

  return (
    <main className="flex h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
      {/* 中央全屏大舞台：星球与地皮放大居中显示，缩放严格锁定在舞台内部 */}
      <section
        ref={stageRef}
        className="relative flex h-full min-w-0 flex-1 touch-none flex-col items-center justify-center overflow-hidden"
      >
        {/* 顶部悬浮极简视图切换栏 */}
        <header className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur">
            <span>灵屿 · Token 星球</span>
          </div>

          <div className="pointer-events-auto inline-flex rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 p-1 text-xs font-medium shadow-sm backdrop-blur">
            <button
              onClick={() => (view === 'tile' ? backToPlanet() : setView('planet'))}
              className={`cursor-pointer rounded-full px-3.5 py-1 transition ${view === 'planet' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🪐 星球总览（30 块）
            </button>
            <button
              onClick={() => openTile(selectedIdx)}
              className={`cursor-pointer rounded-full px-3.5 py-1 transition ${view === 'tile' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🧊 地皮 #{selectedIdx + 1} 生态箱
            </button>
          </div>

          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="pointer-events-auto cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
          >
            {sidebarOpen ? '收起状态栏 ⇥' : '⇤ 展开状态栏'}
          </button>
        </header>

        {/* 舞台核心画布 */}
        {view === 'planet' ? (
          <canvas
            ref={planetCanvasRef}
            width={PLANET_W}
            height={PLANET_H}
            style={{
              width: 'min(78vh, 72vw)',
              height: 'min(78vh, 72vw)',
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
        ) : (
          <canvas
            ref={tileCanvasRef}
            width={DIORAMA_W}
            height={DIORAMA_H}
            style={{
              width: 'min(84vh, 76vw)',
              aspectRatio: `${DIORAMA_W} / ${DIORAMA_H}`,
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
        )}

        {/* 星球悬停地皮浮签 */}
        {view === 'planet' && hoverInfo && (
          <div
            style={{ left: hoverInfo.x, top: hoverInfo.y }}
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-white shadow backdrop-blur dark:bg-zinc-100/90 dark:text-zinc-900"
          >
            地皮 #{hoverInfo.idx + 1} · {MEDIUM_REGISTRY[resolvedAll[hoverInfo.idx]!.st.medium].icon}{' '}
            {resolvedAll[hoverInfo.idx]!.lit
              ? `${resolvedAll[hoverInfo.idx]!.st.title} · ${fmtTokens(resolvedAll[hoverInfo.idx]!.st.tokens)}`
              : '未点亮（点击俯冲进入）'}
          </div>
        )}

        {/* 底部轻浮标题与缩放胶囊 */}
        <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex items-end justify-between gap-3">
          <div className="pointer-events-auto rounded-2xl border border-[var(--line)]/60 bg-[var(--card)]/85 px-3.5 py-2 shadow-sm backdrop-blur">
            {view === 'planet' ? (
              <>
                <div className="text-sm font-semibold">
                  {planet.name} · {PLANET_THEME_LABELS[planet.theme]}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  拖拽旋转 · 滚轮/双指局部缩放 · 点击任意板块俯冲着陆
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold">
                  地皮 #{selectedIdx + 1} · {curState.title} · {medCfg.icon} {medCfg.name}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  点击小机器人或任意物件互动（戳小机器人比心 / 拖动 Token 看它奔赴施工 / 火山喷火 / 帆船溅水 / 灯塔开关灯）
                </div>
              </>
            )}
          </div>

          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--card)]/90 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur">
            <button onClick={() => setCurZoom((z) => Math.max(0.55, Number((z - 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">−</button>
            <button onClick={() => setCurZoom(1)} className="cursor-pointer px-1 tabular-nums text-[var(--mute)]">{Math.round(curZoom * 100)}%</button>
            <button onClick={() => setCurZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))} className="cursor-pointer px-1.5 font-semibold">+</button>
          </div>
        </div>
      </section>

      {/* 右侧交互状态栏：所有参数、地皮索引与状态控制均收纳于此，绝不遮挡或挤压中央画布 */}
      {sidebarOpen && (
        <aside className="flex h-full w-[320px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-[var(--line)] bg-[var(--card)] p-4">
          {view === 'planet' ? (
            <>
              <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--mute)]">星球档案</span>
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[11px] font-medium">
                    已亮 {litCount} / 30
                  </span>
                </div>
                <div className="text-base font-semibold">{planet.name}</div>
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-[var(--mute)]">
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">{PLANET_THEME_LABELS[planet.theme]}</span>
                  {planet.ring === 'asteroid_belt' && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">小行星带</span>}
                  {planet.ring !== 'none' && planet.ring !== 'asteroid_belt' && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">星环</span>}
                  {planet.moons.some((m) => m.isStation) && <span className="rounded-full bg-[var(--pill)] px-2 py-0.5">轨道空间站</span>}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[var(--mute)]">
                  <span>30 块地皮实时矩阵</span>
                  <span>点击直达</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {resolvedAll.map(({ meta, st, lit }, i) => (
                    <button
                      key={meta.index}
                      onClick={() => openTile(i)}
                      style={lit ? { backgroundColor: MEDIUM_REGISTRY[st.medium].chip } : undefined}
                      title={`地皮 #${i + 1} · ${MEDIUM_REGISTRY[st.medium].name} · ${lit ? st.title : '未点亮'}`}
                      className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-xs transition hover:-translate-y-0.5 ${
                        lit ? 'border-transparent font-semibold text-white' : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mute)]'
                      } ${i === selectedIdx ? 'ring-2 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--card)]' : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-3">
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
                    <span>模拟点亮天数</span>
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
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2 border-b border-[var(--line)] pb-3">
                <button
                  onClick={backToPlanet}
                  className="w-full cursor-pointer rounded-xl bg-[var(--fg)] px-3 py-2 text-xs font-medium text-[var(--bg)] transition hover:opacity-90"
                >
                  ← 升空回星球总览
                </button>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-semibold">
                    地皮 #{selectedIdx + 1} · {medCfg.icon} {medCfg.name}
                  </span>
                  <div className="inline-flex gap-1">
                    <button
                      onClick={() => openTile((selectedIdx + 29) % 30)}
                      className="cursor-pointer rounded-md border border-[var(--line)] px-2 py-0.5 text-xs hover:bg-[var(--pill)]"
                      title="上一块地皮"
                    >
                      ‹
                    </button>
                    <button
                      onClick={() => openTile((selectedIdx + 1) % 30)}
                      className="cursor-pointer rounded-md border border-[var(--line)] px-2 py-0.5 text-xs hover:bg-[var(--pill)]"
                      title="下一块地皮"
                    >
                      ›
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px]">
                    🔍 剖面：{medCfg.subsurfaceLabel}
                  </span>
                  {curState.hasOasis && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                      💧 涌出绿洲
                    </span>
                  )}
                  {curState.hiddenDiscovery && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      ✨ {curState.hiddenDiscovery}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label className="flex justify-between text-xs text-[var(--mute)]">
                    <span>本块地皮 Token（实时同步星球）</span>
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
                  <label className="text-xs text-[var(--mute)]">专属彩蛋 & 重新长出</label>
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

                <div className="flex flex-col gap-1.5 border-t border-[var(--line)] pt-3">
                  <label className="flex items-center justify-between text-xs text-[var(--mute)]">
                    <span>🤖 小机器人生态形态</span>
                    <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)]">
                      {ROBOT_FORM_LABELS[robotForm]}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {([
                      [null, '🤖 全域自主漫游'],
                      ['dive', '🤿 潜入海水剖面'],
                      [0, '👀 待机 (idle)'],
                      [1, '🏃 行走/滑行 (walk)'],
                      [2, '🛸 漂浮/悬浮 (hover)'],
                      [3, '🔨 施工/照料 (work)'],
                      [4, '💖 开心 (happy)'],
                      [5, '💤 休眠 (sleep)'],
                    ] as const).map(([mode, label]) => (
                      <button
                        key={String(mode)}
                        onClick={() => setRobotPreview(mode)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left transition ${
                          robotPreview === mode
                            ? 'border-[var(--fg)] bg-[var(--fg)] font-medium text-[var(--bg)]'
                            : 'border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:bg-[var(--pill)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </aside>
      )}
    </main>
  );
}
