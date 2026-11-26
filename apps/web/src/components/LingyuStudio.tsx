'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  createRng,
  generatePlanet,
  hashString,
  resolveTileState,
  type AmbienceType,
  type LiquidType,
  type MediumType,
  type MvpCivStyle,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, type WindMode } from '@/renderer/dioramaRenderer';
import { PLANET_H, PLANET_W, PlanetRenderer, type PlanetTileRuntime } from '@/renderer/planetRenderer';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const ALL_MEDIA: MediumType[] = ['water', 'lava', 'sand', 'land', 'coast', 'swamp', 'ice', 'starlight'];

export default function LingyuStudio() {
  const [view, setView] = useState<'planet' | 'tile'>('planet');
  const [planetSeed, setPlanetSeed] = useState('LY-2026-A7');
  const [liquidOverride, setLiquidOverride] = useState<'auto' | LiquidType>('auto');
  const [planetDark, setPlanetDark] = useState(false);
  const [litCount, setLitCount] = useState(18);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{ idx: number; x: number; y: number } | null>(null);

  // 地皮视图状态
  const [tileSeed, setTileSeed] = useState('LY-2026-A7/T12');
  const [medium, setMedium] = useState<MediumType>('water');
  const [tokens, setTokens] = useState(3_200_000);
  const [civMain, setCivMain] = useState<MvpCivStyle>('forest');
  const [civSub, setCivSub] = useState<MvpCivStyle>('lantern');
  const [ambience, setAmbience] = useState<AmbienceType>('noon');
  const [wind, setWind] = useState<WindMode>('breezy');
  const [windDir, setWindDir] = useState<1 | -1>(1);
  const [regrowKey, setRegrowKey] = useState(0);
  const [previewEgg, setPreviewEgg] = useState(false);

  // 生成确定性星球配置
  const planet = useMemo(
    () => generatePlanet(planetSeed, liquidOverride === 'auto' ? {} : { liquidOverride }),
    [planetSeed, liquidOverride],
  );

  // 为 30 块地皮生成稳定的模拟进度与代表物（真实线上将来自 Supabase）
  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    const rng = createRng(hashString(`RT:${planet.seed}`));
    const heroByMedium: Record<MediumType, string[]> = {
      land: ['sakura', 'oak', 'maple', 'windmill', 'teahouse'],
      coast: ['palm', 'lighthouse', 'beachHut'],
      water: ['sailboat', 'lighthouse', 'irregularIsland'],
      lava: ['obsidian', 'volcanoMount', 'goldOreRock'],
      swamp: ['giantShroom', 'tentacle'],
      sand: ['cactus', 'pyramid'],
      starlight: ['starCrystal', 'orrery'],
      ice: ['iceberg', 'iceCrystal', 'igloo'],
    };
    return planet.tiles.map((t) => {
      const simV = Math.round(Math.pow(10, 4.0 + rng() * 2.9));
      const pool = heroByMedium[t.medium];
      return {
        index: t.index,
        lit: t.revealOrder < litCount,
        tokens: simV,
        heroSpecies: pool[Math.floor(rng() * pool.length)]!,
        phase: rng() * Math.PI * 2,
      };
    });
  }, [planet, litCount]);

  // 生成确定性满级蓝图（改变 Token 时不重建，保证位置与物种严格锁定！）
  const blueprint = useMemo(
    () => buildTileBlueprint(tileSeed, medium, civMain, civSub),
    [tileSeed, medium, civMain, civSub],
  );

  // 解析当前 Token 对应的单调生长状态
  const tileState = useMemo(
    () => resolveTileState(blueprint, tokens, 18, ambience, { forceEasterEgg: previewEgg }),
    [blueprint, tokens, ambience, previewEgg],
  );

  // 深色主题同步到 html 根元素
  const isDark = view === 'planet' ? planetDark : AMBIENCE_REGISTRY[ambience].isDark;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Canvas 与渲染器引用
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const planetRendererRef = useRef<PlanetRenderer | null>(null);
  const dioramaRendererRef = useRef<DioramaRenderer | null>(null);
  const rotRef = useRef({ y: 0.4, x: 0.22, dragging: false, moved: 0, lastX: 0, lastY: 0, hover: -1 });

  // 同步最新地皮状态到离屏缓存渲染器
  useEffect(() => {
    if (!dioramaRendererRef.current) dioramaRendererRef.current = new DioramaRenderer();
    dioramaRendererRef.current.loadState(tileState);
  }, [tileState, regrowKey]);

  // 星球渲染循环
  useEffect(() => {
    if (view !== 'planet') return;
    const cv = planetCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!planetRendererRef.current) planetRendererRef.current = new PlanetRenderer();
    const imgData = ctx.createImageData(PLANET_W, PLANET_H);
    let raf = 0;
    let t = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67;
      last = now;
      t += dt / 60;
      if (!rotRef.current.dragging) rotRef.current.y += 0.004 * dt;
      planetRendererRef.current!.renderFrame(
        ctx,
        imgData,
        planet,
        runtimeTiles,
        rotRef.current.y,
        rotRef.current.x,
        rotRef.current.hover,
        selectedIdx,
        planetDark,
        t,
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, planet, runtimeTiles, selectedIdx, planetDark]);

  // 2.5D 深层剖面生态箱渲染循环
  useEffect(() => {
    if (view !== 'tile') return;
    const cv = tileCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    if (!dioramaRendererRef.current) {
      dioramaRendererRef.current = new DioramaRenderer();
      dioramaRendererRef.current.loadState(tileState);
    }
    const imgData = ctx.createImageData(DIORAMA_W, DIORAMA_H);
    let raf = 0;
    let t = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 16.67;
      last = now;
      t += dt / 60;
      dioramaRendererRef.current!.renderFrame(ctx, imgData, t, dt, wind, windDir);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, wind, windDir, tileState]);

  const openTile = (idx: number) => {
    const meta = planet.tiles[idx]!;
    const rt = runtimeTiles[idx]!;
    setSelectedIdx(idx);
    setTileSeed(meta.seed);
    setMedium(meta.medium);
    setCivMain(planet.civMain);
    setCivSub(planet.civSub);
    setTokens(rt.lit ? rt.tokens : 500);
    setView('tile');
  };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true;
    rotRef.current.moved = 0;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePlanetPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.floor(((e.clientX - rect.left) / rect.width) * PLANET_W);
    const py = Math.floor(((e.clientY - rect.top) / rect.height) * PLANET_H);
    if (rotRef.current.dragging) {
      const dx = e.clientX - rotRef.current.lastX;
      const dy = e.clientY - rotRef.current.lastY;
      rotRef.current.moved += Math.abs(dx) + Math.abs(dy);
      rotRef.current.y += dx * 0.012;
      rotRef.current.x = Math.max(-1.2, Math.min(1.2, rotRef.current.x + dy * 0.01));
      rotRef.current.lastX = e.clientX;
      rotRef.current.lastY = e.clientY;
    }
    const hit =
      planetRendererRef.current && px >= 0 && px < PLANET_W && py >= 0 && py < PLANET_H
        ? (planetRendererRef.current.hitMap[py * PLANET_W + px] ?? -1)
        : -1;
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
    dioramaRendererRef.current?.shakeAt(mx, my);
  };

  const medCfg = MEDIUM_REGISTRY[medium];

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center px-4 py-4">
      {/* 顶部极简导航 */}
      <header className="flex flex-wrap items-center justify-center gap-3 pb-2">
        <div className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <span>灵屿 · Token 星球</span>
          <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--mute)]">
            M2 · 离屏深层剖面渲染器
          </span>
        </div>
        <div className="inline-flex rounded-full bg-[var(--pill)] p-1 text-xs font-medium">
          <button
            onClick={() => setView('planet')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 transition ${
              view === 'planet' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'
            }`}
          >
            🪐 星球总览（30 块）
          </button>
          <button
            onClick={() => setView('tile')}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 transition ${
              view === 'tile' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'
            }`}
          >
            🧊 2.5D 深层生态箱
          </button>
        </div>
      </header>

      {/* 视图 1：星球总览 */}
      {view === 'planet' && (
        <section className="flex w-full flex-col items-center">
          <div className="relative flex items-center justify-center">
            <canvas
              ref={planetCanvasRef}
              width={PLANET_W}
              height={PLANET_H}
              style={{ width: PLANET_W * 2.15, height: PLANET_H * 2.15 }}
              className="pixel-canvas max-w-full cursor-grab active:cursor-grabbing"
              onPointerDown={handlePlanetPointerDown}
              onPointerMove={handlePlanetPointerMove}
              onPointerUp={handlePlanetPointerUp}
              onPointerLeave={() => {
                rotRef.current.hover = -1;
                setHoverInfo(null);
              }}
            />
            {hoverInfo && (
              <div
                style={{ left: hoverInfo.x, top: hoverInfo.y }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs text-white shadow backdrop-blur dark:bg-zinc-100/90 dark:text-zinc-900"
              >
                地皮 #{hoverInfo.idx + 1} · {MEDIUM_REGISTRY[planet.tiles[hoverInfo.idx]!.medium].icon}{' '}
                {MEDIUM_REGISTRY[planet.tiles[hoverInfo.idx]!.medium].name} ·{' '}
                {runtimeTiles[hoverInfo.idx]!.lit ? `${fmtTokens(runtimeTiles[hoverInfo.idx]!.tokens)} Token（点击进入）` : '未点亮'}
              </div>
            )}
          </div>

          <div className="mt-1 text-center">
            <h1 className="text-lg font-semibold">
              {planet.name} · {MEDIUM_REGISTRY[planet.liquid].name}星球
            </h1>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              已点亮 {litCount} / 30 块 · 主文明 {planet.civMain === 'forest' ? '🌲 林语' : '🏮 烟火'} · 副文明{' '}
              {planet.civSub === 'forest' ? '🌲 林语' : '🏮 烟火'} {planet.ring !== 'none' ? '· 带星环' : ''}
            </p>
          </div>

          {/* 30 格时间轴 */}
          <div className="mt-3 flex max-w-4xl flex-wrap justify-center gap-1">
            {planet.tiles.map((t, i) => {
              const rt = runtimeTiles[i]!;
              return (
                <button
                  key={t.index}
                  onClick={() => openTile(i)}
                  style={rt.lit ? { backgroundColor: MEDIUM_REGISTRY[t.medium].chip } : undefined}
                  title={`地皮 #${i + 1} · ${MEDIUM_REGISTRY[t.medium].name}`}
                  className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border text-[10px] transition hover:-translate-y-0.5 ${
                    rt.lit
                      ? 'border-transparent font-semibold text-white'
                      : 'border-[var(--line)] bg-[var(--card)] text-[var(--mute)]'
                  } ${i === selectedIdx ? 'ring-2 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--bg)]' : ''}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          {/* 控制坞 */}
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
                <button
                  onClick={() => setLitCount((c) => Math.min(30, c + 1))}
                  className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                >
                  + 下一天
                </button>
                <button
                  onClick={() => setLitCount(30)}
                  className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]"
                >
                  全亮
                </button>
                <button
                  onClick={() => setLitCount(0)}
                  className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs text-[var(--fg)]"
                >
                  重置
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">星球液体介质</label>
              <select
                value={liquidOverride}
                onChange={(e) => setLiquidOverride(e.target.value as 'auto' | LiquidType)}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
              >
                <option value="auto">按种子随机</option>
                <option value="water">🌊 海洋（水）</option>
                <option value="ice">❄️ 冰海</option>
                <option value="lava">🌋 岩浆</option>
                <option value="swamp">🍄 毒沼</option>
                <option value="sand">🏜️ 流沙</option>
                <option value="starlight">✨ 液态星光</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">舞台底色</label>
              <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                <button
                  onClick={() => setPlanetDark(false)}
                  className={`cursor-pointer rounded-full px-3 py-1 ${!planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                >
                  浅灰底
                </button>
                <button
                  onClick={() => setPlanetDark(true)}
                  className={`cursor-pointer rounded-full px-3 py-1 ${planetDark ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                >
                  深空底
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 视图 2：2.5D 深层剖面生态箱 */}
      {view === 'tile' && (
        <section className="flex w-full flex-col items-center">
          <canvas
            ref={tileCanvasRef}
            width={DIORAMA_W}
            height={DIORAMA_H}
            style={{ width: DIORAMA_W * 2.25, height: DIORAMA_H * 2.25 }}
            className="pixel-canvas max-w-full cursor-pointer"
            onClick={handleTileClick}
          />

          <div className="mt-1 text-center">
            <h1 className="text-lg font-semibold">
              {tileState.title} · {medCfg.icon} {medCfg.name}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--mute)]">{tileState.note}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <span className="rounded-full bg-[var(--pill)] px-2.5 py-0.5 text-[11px]">
                🔍 深层剖面：{medCfg.subsurfaceLabel}
              </span>
              {tileState.hasOasis && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                  💧 涌出绿洲
                </span>
              )}
              {tileState.hiddenDiscovery && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  ✨ 隐藏发现：{tileState.hiddenDiscovery}
                </span>
              )}
            </div>
          </div>

          {/* 2.5D 生态箱控制坞 */}
          <div className="mt-4 grid w-full grid-cols-1 gap-4 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label className="flex justify-between text-xs text-[var(--mute)]">
                <span>当日 Token（原地连续生长）</span>
                <b className="tabular-nums text-[var(--fg)]">{fmtTokens(tokens)}</b>
              </label>
              <input
                type="range"
                min={2.7}
                max={7.1}
                step={0.01}
                value={Math.max(2.7, Math.min(7.1, Math.log10(Math.max(500, tokens))))}
                onChange={(e) => setTokens(Math.round(Math.pow(10, Number(e.target.value))))}
                className="w-full accent-[var(--fg)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">地皮介质（地表 + 深层剖面分支）</label>
              <select
                value={medium}
                onChange={(e) => setMedium(e.target.value as MediumType)}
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
              <label className="text-xs text-[var(--mute)]">文明倾向（主 70% / 副 30%）</label>
              <div className="flex gap-1.5">
                <select
                  value={civMain}
                  onChange={(e) => setCivMain(e.target.value as MvpCivStyle)}
                  className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs"
                >
                  <option value="forest">🌲 林语</option>
                  <option value="lantern">🏮 烟火</option>
                </select>
                <select
                  value={civSub}
                  onChange={(e) => setCivSub(e.target.value as MvpCivStyle)}
                  className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs"
                >
                  <option value="lantern">🏮 烟火</option>
                  <option value="forest">🌲 林语</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">时段氛围</label>
              <div className="inline-flex w-fit rounded-full bg-[var(--pill)] p-0.5 text-xs">
                {(['morning', 'noon', 'dusk', 'night'] as const).map((a) => (
                  <button
                    key={a}
                    onClick={() => setAmbience(a)}
                    className={`cursor-pointer rounded-full px-3 py-1 ${
                      ambience === a ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'
                    }`}
                  >
                    {AMBIENCE_REGISTRY[a].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">风力 / 风向（点树可弹性摇树）</label>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                  {([['calm', '无风'], ['breezy', '微风'], ['storm', '风暴']] as const).map(([v, label]) => (
                    <button
                      key={v}
                      onClick={() => setWind(v)}
                      className={`cursor-pointer rounded-full px-2.5 py-1 ${
                        wind === v ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-xs">
                  <button
                    onClick={() => setWindDir(-1)}
                    className={`cursor-pointer rounded-full px-2 py-1 ${windDir === -1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                  >
                    ←
                  </button>
                  <button
                    onClick={() => setWindDir(1)}
                    className={`cursor-pointer rounded-full px-2 py-1 ${windDir === 1 ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                  >
                    →
                  </button>
                </div>
                <button
                  onClick={() => setRegrowKey((k) => k + 1)}
                  className="cursor-pointer rounded-full bg-[var(--pill)] px-2.5 py-1 text-xs"
                >
                  重新长出
                </button>
                <button
                  onClick={() => setPreviewEgg((v) => !v)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium ${
                    previewEgg
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-[var(--pill)] text-[var(--fg)]'
                  }`}
                >
                  ✨ {previewEgg ? '已亮彩蛋' : '预览稀有彩蛋'}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-[var(--mute)]">地皮种子 / 返回</label>
              <div className="flex gap-1.5">
                <input
                  value={tileSeed}
                  onChange={(e) => setTileSeed(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                />
                <button
                  onClick={() => setTileSeed(`T-${Math.floor(Math.random() * 1e6)}`)}
                  className="cursor-pointer rounded-full bg-[var(--pill)] px-2.5 py-1.5 text-xs"
                >
                  🎲
                </button>
                <button
                  onClick={() => setView('planet')}
                  className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                >
                  ← 回星球
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
