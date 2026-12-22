'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  buildSharedPlanetUrl,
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
  type ResolvedTileState,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, hex, MEDIUM_REGISTRY, PALETTES, type RGB } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, getBlockThick, ISO_CY, ISO_RX, ISO_RY, resolvePlanetTileVisual, type WindMode } from '@/renderer/dioramaRenderer';
import { landmarkStore, type LandmarkMeta } from '@/renderer/landmarkLibrary';
import { ROBOT_FORM_LABELS, type RobotAnimRow, type RobotBiomeForm } from '@/renderer/companionRobot';
import {
  computeAlignAngles,
  PLANET_H,
  PLANET_W,
  PlanetRenderer,
  type PlanetLandmarkAnchor,
  type PlanetTileRuntime,
} from '@/renderer/planetRenderer';
import { PixelLaneTransition } from '@/components/PixelLaneTransition';
import { TimelineModal } from '@/components/TimelineModal';
import { SealCeremonyModal } from '@/components/SealCeremonyModal';
import { GalaxyView } from '@/components/GalaxyView';
import { ShareCardModal } from '@/components/ShareCardModal';
import { TileGrowthMeter } from '@/components/TileGrowthMeter';
import { OnboardingModal } from '@/components/OnboardingModal';
import { PixelIcon } from '@/components/PixelIcons';
import { YesterdayRecapModal } from '@/components/YesterdayRecapModal';
import AccountSwitcherModal from '@/components/AccountSwitcherModal';
import type { AccountSummary } from '@/server/accounts';
import type { ArchivedPlanetRecord, PlanetSnapshotResponse } from '@/server/store';

const DEMO_GROWTH_STEPS = [
  { delay: 80, tokens: 6_000, name: '破土' },
  { delay: 950, tokens: 160_000, name: '萌芽' },
  { delay: 1850, tokens: 1_400_000, name: '繁荣' },
  { delay: 2750, tokens: 6_000_000, name: '奇境' },
] as const;

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const ALL_MEDIA: MediumType[] = ['water', 'coast', 'land', 'lava', 'sand', 'swamp', 'ice', 'starlight'];
const ALL_THEMES: PlanetTheme[] = ['terran', 'archipelago', 'desert_oasis', 'frost_tundra', 'volcanic', 'ice_fire', 'toxic_mire', 'astral_sea'];
const TILE_DEFAULT_ZOOM = 1.18;
const TILE_MIN_ZOOM = 0.55;
const PLANET_MAX_ZOOM = 2.2;

let sharedNeighborRenderer: DioramaRenderer | null = null;
const NEIGHBOR_BW_CACHE = new Map<string, ImageData>();

/**
 * 全场唯一等距星空粒子波浪底网：以生态箱中心为对称原点，
 * 将静态蓝图网格升级为带轻微 3D 起伏波浪与星光呼吸闪烁的宇宙粒子海（60fps Canvas 轻渲染），
 * 自动随当前地貌切换柔和星尘色温，并向四周柔和径向虚化，与浮空像素孤岛浑然一体！
 */
function StageWideIsoGrid({
  isDark,
  visible,
  blockThick,
  medium,
}: {
  isDark: boolean;
  visible: boolean;
  blockThick: number;
  medium: MediumType;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    // 与原 SVG 340%×340% 逻辑视野严格对齐，使用适中分辨率确保 60fps 丝滑且像素粒子锐利
    const padX = DIORAMA_W * 1.2;
    const padY = DIORAMA_H * 1.2;
    const vbX = -padX;
    const vbY = -padY;
    const vbW = DIORAMA_W + padX * 2;
    const vbH = DIORAMA_H + padY * 2;
    const scale = 0.85;
    const cw = Math.round(vbW * scale);
    const ch = Math.round(vbH * scale);
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw;
      cv.height = ch;
    }

    const cx = DIORAMA_W >> 1;
    const baseCy = ISO_CY + blockThick;

    // 随地貌微调星尘高光色（低调克制，绝不抢主地皮风头）
    const biomeTint: Record<MediumType, [number, number, number]> = {
      ice: [168, 228, 255],
      lava: [255, 168, 112],
      starlight: [188, 174, 255],
      water: [122, 218, 245],
      coast: [152, 224, 232],
      sand: [244, 206, 146],
      swamp: [156, 222, 184],
      land: [176, 226, 178],
    };
    const [tr, tg, tb] = isDark ? biomeTint[medium] : [68, 96, 128];
    const [br, bg, bb] = isDark ? [136, 192, 235] : [88, 112, 138];

    // 预生成高密度对称等距粒子点阵（步长 0.075，约 3200+ 颗细腻微星点，呈现市面高端音乐声波可视化质感）
    interface WaveNode {
      baseX: number;
      baseY: number;
      rNorm: number; // 距地皮中心 (u=0.5, v=0.5) 的归一化径向距离（用于由内向外的同心声波扩散）
      ang: number;   // 方位角（用于极细微的频谱起伏变化）
      fade: number;
      phase: number;
    }
    const nodes: WaveNode[] = [];
    const step = 0.075;
    const minUV = -1.65;
    const maxUV = 2.65;
    const maxR = ISO_RX * 2.75;
    for (let u = minUV; u <= maxUV + 1e-4; u += step) {
      for (let v = minUV; v <= maxUV + 1e-4; v += step) {
        const bx = cx + (u - v) * ISO_RX;
        const by = baseCy + (u + v - 1) * ISO_RY;
        // 在等距投影反演的真实平面半径上做径向距离计算，保证声波环与地皮等距视角 100% 贴合（2:1 椭圆环）
        const dist = Math.hypot((bx - cx) * 0.92, (by - baseCy) * 1.84);
        if (dist > maxR) continue;
        const rNorm = dist / maxR; // 0(中心) -> 1(最外缘)
        const tFade = Math.max(0, 1 - rNorm);
        const fade = tFade * tFade * (3 - 2 * tFade);
        nodes.push({
          baseX: bx,
          baseY: by,
          rNorm,
          ang: Math.atan2(v - 0.5, u - 0.5),
          fade,
          phase: u * 4.3 + v * 6.1,
        });
      }
    }

    let raf = 0;
    const start = performance.now();
    const render = (now: number) => {
      const t = (now - start) * 0.001;
      ctx.clearRect(0, 0, cw, ch);

      // 模拟舒缓音乐节拍包络（中心向外周期性推出细腻的声波振动环）
      const beatPulse = 0.72 + 0.28 * Math.sin(t * 2.1);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]!;
        // 由中心向四周扩散的双谐波音乐振动波：
        // 主声波环（清晰节奏脉冲）+ 细密高频副谐波（细腻振颤质感）+ 极轻微方位角频谱微调
        const radial1 = Math.sin(n.rNorm * 17.5 - t * 3.1);
        const ringCrest = Math.pow(Math.max(0, radial1), 3); // 利落的声波峰顶，非大波浪
        const harmonic2 = Math.sin(n.rNorm * 31.0 - t * 4.7 + Math.cos(n.ang * 4) * 0.35);
        const fineVib = Math.max(0, harmonic2) * 0.28;

        // 随距离柔和衰减，中心附近振动最灵动、外围渐归宁静
        const env = (1 - n.rNorm * 0.58) * beatPulse;
        const energy = Math.min(1, (ringCrest * 0.82 + fineVib) * env);

        // 克制精致的垂直振动抬升（最大约 3.8px，呈现声波弹跳而非大浪起伏）
        const liftY = energy * 3.8 + radial1 * 0.55 * env;

        const sx = (n.baseX - vbX) * scale;
        const sy = (n.baseY - liftY - vbY) * scale;

        const twinkle = 0.82 + 0.18 * Math.sin(t * 2.6 + n.phase);
        const alpha = n.fade * (0.12 + energy * 0.74) * twinkle * (isDark ? 1 : 0.76);
        if (alpha < 0.025) continue;

        const mixT = Math.min(1, energy * 1.15);
        const r = Math.round(br + (tr - br) * mixT);
        const g = Math.round(bg + (tg - bg) * mixT);
        const b = Math.round(bb + (tb - bb) * mixT);

        // 细密星尘点：静息态 1px 细腻微点，声波环经过瞬间微涨至 1.8px 亮起！
        const size = energy > 0.52 ? 1.8 : energy > 0.24 ? 1.35 : 1.0;
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.fillRect(Math.round(sx - size * 0.5), Math.round(sy - size * 0.5), size, size);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [isDark, visible, blockThick, medium]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute -inset-[120%] z-0 h-[340%] w-[340%]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

/**
 * 真实邻地「黑白光影生态箱复制品」（带 LRU 缓存 + 错峰异步渲染，彻底消除切屏主线程卡顿）
 */
function PixelCornerNeighborBlock({
  tileState,
  label,
  shiftX,
  shiftY,
  zIndex,
  opacity,
  isDark,
  staggerIdx,
  onClick,
}: {
  tileState: ResolvedTileState;
  label: string;
  shiftX: number;
  shiftY: number;
  zIndex: number;
  opacity: number;
  isDark: boolean;
  staggerIdx: number;
  onClick: () => void;
}) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const cacheKey = `${tileState.tileSeed}:${tileState.medium}:${tileState.tokens}:${tileState.ambience}:${isDark ? 1 : 0}`;
    const cached = NEIGHBOR_BW_CACHE.get(cacheKey);
    if (cached) {
      ctx.putImageData(cached, 0, 0);
      return;
    }

    let cancelled = false;
    // 错峰异步烘焙（每块间隔 45ms），确保切换板块瞬间主画布与火箭动画 60fps 零卡顿！
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (!sharedNeighborRenderer) {
        sharedNeighborRenderer = new DioramaRenderer({ enableLandmarks: false });
        sharedNeighborRenderer.setShowGrid(false);
        sharedNeighborRenderer.setHideRobot(true);
      }
      const img = ctx.createImageData(DIORAMA_W, DIORAMA_H);
      sharedNeighborRenderer.loadState(tileState);
      sharedNeighborRenderer.renderFrame(ctx, img, 1.2, 0, 'calm', 1);

      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]!;
        if (a === 0) continue;
        const luma = d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114;
        const norm = Math.max(0, Math.min(1, (luma - 28) / 205));
        const bw = isDark ? Math.round(38 + norm * 142) : Math.round(112 + norm * 134);
        d[i] = bw;
        d[i + 1] = bw;
        d[i + 2] = Math.min(255, bw + 3);
      }
      if (NEIGHBOR_BW_CACHE.size > 48) NEIGHBOR_BW_CACHE.clear();
      NEIGHBOR_BW_CACHE.set(cacheKey, img);
      if (!cancelled) ctx.putImageData(img, 0, 0);
    }, 30 + staggerIdx * 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tileState, isDark, staggerIdx]);

  return (
    <div
      style={{
        transform: `translate(${shiftX}%, ${shiftY}%)`,
        zIndex,
        opacity,
      }}
      className="pointer-events-none absolute inset-0 transition-opacity duration-300"
    >
      <button
        type="button"
        onClick={onClick}
        title={`点击发射小机器人飞往 ${label}`}
        style={{
          clipPath: 'polygon(50% 10%, 90% 44%, 90% 78%, 50% 96%, 10% 78%, 10% 44%)',
        }}
        className="group pointer-events-auto relative h-full w-full cursor-pointer transition-all duration-300 ease-out hover:-translate-y-2 hover:opacity-100"
      >
        <canvas
          ref={cvRef}
          width={DIORAMA_W}
          height={DIORAMA_H}
          style={{
            maskImage: 'radial-gradient(ellipse 78% 76% at 50% 54%, rgba(0,0,0,0.94) 48%, rgba(0,0,0,0.22) 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 78% 76% at 50% 54%, rgba(0,0,0,0.94) 48%, rgba(0,0,0,0.22) 100%)',
            filter: isDark
              ? 'drop-shadow(0 20px 28px rgba(0,0,0,0.5))'
              : 'drop-shadow(0 20px 28px rgba(15,23,42,0.12))',
          }}
          className="pixel-canvas h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="pointer-events-none absolute top-[54%] left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-[var(--line)]/60 bg-[var(--card)]/88 px-2.5 py-0.5 text-[11px] font-medium text-[var(--fg)] opacity-0 shadow-sm backdrop-blur transition-all duration-200 group-hover:opacity-100">
          🚀 {label}
        </span>
      </button>
    </div>
  );
}

interface TileRecord {
  tokens: number;
  ambience: AmbienceType;
  forceEgg: boolean;
  mediumOverride?: MediumType;
}

export default function LingyuStudio({ publicDemo = false, cloud = false }: { publicDemo?: boolean; cloud?: boolean }) {
  const [dataMode, setDataMode] = useState<'real' | 'sandbox'>(publicDemo ? 'sandbox' : 'real');
  const [realSnapshot, setRealSnapshot] = useState<PlanetSnapshotResponse | null>(null);
  const [manualInput, setManualInput] = useState('50000');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [freezeCountdown, setFreezeCountdown] = useState('--:--:--');
  const [view, setView] = useState<'planet' | 'tile' | 'galaxy'>('tile');
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [sealOpen, setSealOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [isDesktopApp, setIsDesktopApp] = useState(false);

  // 探测原生桌面端桥接 + 监听后台静默采集器同步完成事件，自动无感刷新星球数据
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desk = window.lingyuDesktop;
    if (desk?.isDesktop) {
      setIsDesktopApp(true);
      const unsub = desk.onSyncDone?.(() => {
        void fetch('/api/planet', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data) setRealSnapshot(data as PlanetSnapshotResponse);
          })
          .catch(() => {});
      });
      return () => unsub?.();
    }
  }, []);

  // 首次访问真实模式且尚无点亮记录时，自动弹出 3 步新手隐私引导（记录在 localStorage，只弹一次）
  useEffect(() => {
    if (publicDemo || !realSnapshot) return;
    if (realSnapshot.litDays === 0 && typeof window !== 'undefined') {
      try {
        if (!window.localStorage.getItem('lingyu_onboarded_v1')) {
          setOnboardingOpen(true);
        }
      } catch {
        // ignore storage restrictions
      }
    }
  }, [publicDemo, realSnapshot]);

  const closeOnboarding = () => {
    setOnboardingOpen(false);
    try {
      window.localStorage.setItem('lingyu_onboarded_v1', '1');
    } catch {
      // ignore
    }
  };
  const [viewingArchive, setViewingArchive] = useState<ArchivedPlanetRecord | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string>('default');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [planetSeed, setPlanetSeed] = useState('LY-2026-A7');
  const [themeOverride, setThemeOverride] = useState<'auto' | PlanetTheme>('auto');
  const [realSeedDraft, setRealSeedDraft] = useState('LY-2026-A7');
  const settingsReqSeqRef = useRef(0);
  const [planetDark, setPlanetDark] = useState(false);
  const [litCount, setLitCount] = useState(18);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [surgeRunning, setSurgeRunning] = useState(false);
  const [surgeProgress, setSurgeProgress] = useState<{ tileIndex: number; stage: number } | null>(null);
  const surgeTimersRef = useRef<number[]>([]);
  const [recapOpen, setRecapOpen] = useState(false);
  const [shareOrigin, setShareOrigin] = useState('https://lingyu.dandantv.site');
  const [hoverInfo, setHoverInfo] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [wind, setWind] = useState<WindMode>('breezy');
  const [windDir, setWindDir] = useState<1 | -1>(1);
  const [regrowKey, setRegrowKey] = useState(0);
  const [planetZoom, setPlanetZoom] = useState(1);
  const [tileZoom, setTileZoom] = useState(TILE_DEFAULT_ZOOM);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [laneWipe, setLaneWipe] = useState<{ runId: number; medium: MediumType }>({ runId: 0, medium: 'land' });
  const [robotPreview, setRobotPreview] = useState<RobotAnimRow | 'dive' | null>(null);
  const [landmarkOverride, setLandmarkOverride] = useState<string>('auto');
  const [landmarkTick, setLandmarkTick] = useState(0);

  // 订阅奇观贴图加载完成事件（防抖批处理），30 块地皮奇观 PNG 解码完毕即自动刷新 3D 星球实景缩略贴图！
  useEffect(() => {
    void landmarkStore.ensureRegistry();
    let timer: number | null = null;
    const unsub = landmarkStore.subscribe(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setLandmarkTick((n) => n + 1);
      }, 80);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);
  const [landmarkStageOverride, setLandmarkStageOverride] = useState<1 | 2 | 3 | 4 | null>(null);
  const [availableLandmarks, setAvailableLandmarks] = useState<LandmarkMeta[]>([]);
  const [robotForm, setRobotForm] = useState<RobotBiomeForm>('gardener');
  const [orbitHud, setOrbitHud] = useState<{ lat: string; lon: string; active: boolean }>({ lat: '12.6°N', lon: '22.9°E', active: false });
  // 过渡状态：idle | aligning(星球正向转正) | wiping(14 泳道像素错落刷屏切屏) | hopping(小机器人火箭发射切邻地)
  const [phase, setPhase] = useState<'idle' | 'aligning' | 'wiping' | 'hopping'>('idle');
  const [stagePan, setStagePan] = useState<{ x: number; y: number; scaleMul: number; opacity: number; animate: boolean }>({
    x: 0,
    y: 0,
    scaleMul: 1,
    opacity: 1,
    animate: false,
  });
  const [warpLabel, setWarpLabel] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const zoomEdgeAccRef = useRef(0);
  const wheelActionsRef = useRef<{
    phase: 'idle' | 'aligning' | 'wiping' | 'hopping';
    selectedIdx: number;
    openTile: (idx: number) => void;
    backToPlanet: () => void;
  }>({
    phase: 'idle',
    selectedIdx: 0,
    openTile: () => {},
    backToPlanet: () => {},
  });

  // 1. 生成确定性星球配置（支持回看已封存的历史星球；真实模式与沙盒模式基因状态严格隔离）
  const realSettingsLocked = Boolean(
    realSnapshot && (realSnapshot.settingsLocked || realSnapshot.litDays > 0),
  );
  const activeSeed = viewingArchive
    ? viewingArchive.planetSeed
    : dataMode === 'real' && realSnapshot
      ? realSnapshot.planetSeed
      : planetSeed;
  const activeThemeOverride: 'auto' | PlanetTheme = viewingArchive
    ? viewingArchive.theme
    : dataMode === 'real' && realSnapshot
      ? realSnapshot.themeOverride
      : themeOverride;
  const planet = useMemo(
    () => generatePlanet(activeSeed, activeThemeOverride === 'auto' ? {} : { themeOverride: activeThemeOverride }),
    [activeSeed, activeThemeOverride],
  );

  // 2. 单一数据源：30 块地皮的真实养成记录（修改任意地皮 Token/彩蛋，星球总览实时同步！）
  const [tileRecords, setTileRecords] = useState<TileRecord[]>(() =>
    Array.from({ length: 30 }, () => ({ tokens: 1_200_000, ambience: 'noon' as AmbienceType, forceEgg: false })),
  );

  useEffect(() => {
    const { hostname, origin } = window.location;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) {
      setShareOrigin(origin);
    }
    return () => {
      for (const t of surgeTimersRef.current) window.clearTimeout(t);
      surgeTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    const rng = createRng(hashString(`INIT_REC:${planet.seed}:${planet.theme}`));
    const ambs: AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];
    const featuredIdx =
      (publicDemo ? planet.tiles.find((t) => t.medium === 'coast' && t.revealOrder < 18)?.index : undefined) ??
      planet.tiles.find((t) => t.revealOrder === 17)?.index ??
      planet.tiles.find((t) => t.revealOrder === 0)?.index ??
      0;
    setTileRecords(
      planet.tiles.map((meta, idx) => ({
        tokens: idx === featuredIdx ? 280_000 : Math.round(Math.pow(10, 4.1 + rng() * 2.7)),
        ambience: ambs[Math.floor(rng() * ambs.length)]!,
        forceEgg: false,
      })),
    );
    // 公开 Demo / 沙盒初始化时自动落到已点亮的代表地皮，杜绝首页出现「L0 / 今日 0 Token」穿帮
    if (dataMode === 'sandbox') {
      setSelectedIdx(featuredIdx);
    }
  }, [planet, dataMode, publicDemo]);

  /** 5 秒互动钩子：模拟今日写代码暴涨 Token，让访客亲眼看当前地皮从 S1 一路进化到 S4 满阶奇境 */
  const runTokenSurgeDemo = () => {
    for (const t of surgeTimersRef.current) window.clearTimeout(t);
    surgeTimersRef.current = [];

    const litTileMeta =
      (resolvedAll[selectedIdx]?.lit ? planet.tiles[selectedIdx] : null) ??
      planet.tiles.find((t) => t.revealOrder === Math.max(0, Math.min(litCount - 1, 17))) ??
      planet.tiles.find((t) => t.revealOrder === 0) ??
      planet.tiles[0]!;
    const targetIdx = litTileMeta.index;

    if (dataMode !== 'sandbox') {
      setDataMode('sandbox');
    }
    if (litCount <= litTileMeta.revealOrder) {
      setLitCount(Math.min(30, litTileMeta.revealOrder + 1));
    }
    setViewingArchive(null);
    if (view !== 'tile') {
      openTile(targetIdx);
    } else {
      setSelectedIdx(targetIdx);
    }

    setSurgeProgress({ tileIndex: targetIdx, stage: 0 });
    setSurgeRunning(true);
    for (const [index, step] of DEMO_GROWTH_STEPS.entries()) {
      const id = window.setTimeout(() => {
        setTileRecords((prev) =>
          prev.map((rec, i) => (i === targetIdx ? { ...rec, tokens: step.tokens, ambience: 'night' } : rec)),
        );
        setSurgeProgress({ tileIndex: targetIdx, stage: index + 1 });
        if (index === DEMO_GROWTH_STEPS.length - 1) {
          setSurgeRunning(false);
          window.setTimeout(() => {
            dioramaRendererRef.current?.interactAt(DIORAMA_W / 2, DIORAMA_H / 2);
          }, 120);
          setSyncNotice({
            text: '地皮已长到 S4。点「分享」可以生成 3D 星球链接。',
          });
        }
      }, step.delay);
      surgeTimersRef.current.push(id);
    }
  };

  const refreshAccounts = async () => {
    try {
      const res = await fetch('/api/accounts', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        activeAccountId: string;
        accounts: AccountSummary[];
      };
      setActiveAccountId(data.activeAccountId);
      setAccounts(data.accounts);
    } catch {
      // ignore transient error
    }
  };

  // 2.5 真实模式：启动时拉取本地持久化星球档案 + 每秒更新距次日 04:00 定格倒计时
  const refreshRealPlanet = async (showToast = false) => {
    setSyncBusy(true);
    try {
      const res = await fetch('/api/planet', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const snap = (await res.json()) as PlanetSnapshotResponse;
      if (!realSnapshot) {
        const config = generatePlanet(snap.planetSeed, snap.themeOverride === 'auto' ? {} : { themeOverride: snap.themeOverride });
        setSelectedIdx(snap.todayTileIndex ?? config.tiles.find((tile) => tile.revealOrder === 0)?.index ?? 0);
      }
      setRealSnapshot(snap);
      setRealSeedDraft(snap.planetSeed);
      if (showToast) {
        setSyncNotice({ text: `已同步：已亮 ${snap.litDays}/30 天 · 今日 ${fmtTokens(snap.todayTokens)}` });
      }
    } catch (err) {
      if (showToast) {
        const msg = err instanceof Error ? err.message : '网络异常';
        setSyncNotice({ text: `同步失败（${msg}），请确认 pnpm dev:web 正在运行`, isError: true });
      }
    } finally {
      setSyncBusy(false);
    }
  };

  /** 点击「↻ 刷新同步」时真正扫描本机 Claude Code / Codex 日志并写入当前账号星球 */
  const syncLocalLogsNow = async () => {
    setSyncBusy(true);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days: 30 }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        snapshot: PlanetSnapshotResponse;
        newlyLitCount: number;
        skippedArchivedCount: number;
        memoryPlanetCreated: ArchivedPlanetRecord | null;
        claudeFilesScanned: number;
        codexFilesScanned: number;
      };
      setRealSnapshot(data.snapshot);
      setRealSeedDraft(data.snapshot.planetSeed);
      if (data.snapshot.todayTileIndex !== null) {
        setSelectedIdx(data.snapshot.todayTileIndex);
      }
      void refreshAccounts();
      if (data.memoryPlanetCreated) {
        setSyncNotice({
          text: `🎞️ 发现 ${data.memoryPlanetCreated.litDays} 天历史足迹，已凝结为 0 号「${data.memoryPlanetCreated.planetName}」收藏进星系！今日启程第 1 颗星球`,
        });
      } else {
        const filesCount = data.claudeFilesScanned + data.codexFilesScanned;
        setSyncNotice({
          text: `✅ 已扫描 ${filesCount} 份本地日志 · 已亮 ${data.snapshot.litDays}/30 天（新破土 ${data.newlyLitCount} 块 · 今日 ${fmtTokens(data.snapshot.todayTokens)}）`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '网络异常';
      setSyncNotice({ text: `扫描同步失败（${msg}）`, isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSwitchAccount = async (targetAccountId: string) => {
    setAccountBusy(true);
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch', accountId: targetAccountId }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        activeAccountId: string;
        activeAccount: AccountSummary;
        accounts: AccountSummary[];
        snapshot: PlanetSnapshotResponse;
      };
      setActiveAccountId(data.activeAccountId);
      setAccounts(data.accounts);
      setRealSnapshot(data.snapshot);
      setRealSeedDraft(data.snapshot.planetSeed);
      setViewingArchive(null);
      setDataMode('real');
      setSelectedIdx(data.snapshot.todayTileIndex ?? 0);
      setAccountModalOpen(false);
      setSyncNotice({
        text: `👤 已切换至「${data.activeAccount.displayName}」的专属星球：${data.activeAccount.planetName}（${data.snapshot.litDays}/30 天）`,
      });
    } finally {
      setAccountBusy(false);
    }
  };

  const handleCreateAccount = async (input: {
    displayName: string;
    avatarEmoji: string;
    themeOverride: PlanetTheme | 'auto';
  }) => {
    setAccountBusy(true);
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...input }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        activeAccountId: string;
        activeAccount: AccountSummary;
        accounts: AccountSummary[];
        snapshot: PlanetSnapshotResponse;
      };
      setActiveAccountId(data.activeAccountId);
      setAccounts(data.accounts);
      setRealSnapshot(data.snapshot);
      setRealSeedDraft(data.snapshot.planetSeed);
      setViewingArchive(null);
      setDataMode('real');
      setView('planet');
      setSelectedIdx(0);
      setAccountModalOpen(false);
      setSyncNotice({
        text: `✨ 已为「${data.activeAccount.displayName}」开启专属星球：${data.activeAccount.planetName}（${PLANET_THEME_LABELS[data.activeAccount.theme]}）`,
      });
    } finally {
      setAccountBusy(false);
    }
  };

  useEffect(() => {
    if (!publicDemo) {
      void refreshRealPlanet(false);
      void refreshAccounts();
    }
  }, [publicDemo]);

  useEffect(() => {
    if (!realSnapshot?.nextFreezeIso) return;
    const updateTimer = () => {
      const diff = Math.max(0, Date.parse(realSnapshot.nextFreezeIso) - Date.now());
      const hrs = Math.floor(diff / 3_600_000);
      const mins = Math.floor((diff % 3_600_000) / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setFreezeCountdown(
        `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      );
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [realSnapshot?.nextFreezeIso]);

  const submitManualTokens = async (tokens: number) => {
    if (!Number.isFinite(tokens) || tokens <= 0) return;
    setSyncBusy(true);
    try {
      const res = await fetch('/api/usage/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens, mode: 'add' }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { newlyLitCount: number; snapshot: PlanetSnapshotResponse };
      setRealSnapshot(data.snapshot);
      if (data.snapshot.todayTileIndex !== null) {
        setSelectedIdx(data.snapshot.todayTileIndex);
      }
      setSyncNotice({
        text:
          data.newlyLitCount > 0
            ? `🎉 破土成功！今日地皮已点亮（+${fmtTokens(tokens)}）`
            : `✨ 已录入 +${fmtTokens(tokens)}，今日累计 ${fmtTokens(data.snapshot.todayTokens)}`,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const hint = raw.includes('fetch') || raw.includes('Network') ? '无法连接本地服务，请确认 pnpm dev:web 正在运行' : raw || '请重试';
      setSyncNotice({ text: `录入失败：${hint}`, isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  const persistRealPlanetSettings = async (patch: { planetSeed?: string; themeOverride?: PlanetTheme | 'auto' }) => {
    if (dataMode !== 'real') {
      if (patch.planetSeed !== undefined) setPlanetSeed(patch.planetSeed);
      if (patch.themeOverride !== undefined) setThemeOverride(patch.themeOverride);
      return;
    }
    if (realSettingsLocked) {
      setSyncNotice({
        text: '🔒 当前真实星球已破土，种子与母题已永久锁定（防止奇观换芯）；请切至「创意沙盒」体验其他星球。',
        isError: true,
      });
      return;
    }
    const reqSeq = ++settingsReqSeqRef.current;
    try {
      const res = await fetch('/api/planet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      // 丢弃乱序返回的旧响应，避免前端状态回退
      if (reqSeq !== settingsReqSeqRef.current) return;
      if (res.ok) {
        const snap = (await res.json()) as PlanetSnapshotResponse;
        setRealSnapshot(snap);
        setRealSeedDraft(snap.planetSeed);
        setSyncNotice({ text: `✨ 已更新开局星球基因：${snap.planetSeed}` });
      } else {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        if (realSnapshot) setRealSeedDraft(realSnapshot.planetSeed);
        setSyncNotice({ text: errBody?.error || '星球基因已锁定，无法修改', isError: true });
      }
    } catch {
      // ignore transient error
    }
  };

  // 3. 真实计算全部 30 块地皮的蓝图与状态（支持「回看封存星球」「真实养成」「创意沙盒」三源切换！）
  const resolvedAll = useMemo(() => {
    return planet.tiles.map((meta, idx) => {
      if (viewingArchive) {
        const arcTile = viewingArchive.tiles[idx];
        const lit = Boolean(arcTile?.lit);
        const tokens = arcTile?.tokens ?? 0;
        const ambience: AmbienceType = arcTile?.ambience ?? 'noon';
        const forceEgg = Boolean(arcTile?.easterEggUnlocked);
        const bp = buildTileBlueprint(meta.seed, meta.medium);
        const st = resolveTileState(bp, lit ? tokens : 0, meta.revealOrder + 1, ambience, {
          forceEasterEgg: forceEgg,
        });
        return {
          meta,
          rec: { tokens, ambience, forceEgg },
          bp,
          st,
          lit,
          logicalDate: arcTile?.logicalDate ?? null,
          frozen: true,
          landmarkId: arcTile?.landmarkId ?? null,
          hourly: arcTile?.hourly ?? {},
        };
      }
      if (dataMode === 'real' && realSnapshot) {
        const realTile = realSnapshot.tiles[idx];
        const lit = Boolean(realTile?.lit);
        const tokens = realTile?.tokens ?? 0;
        const ambience: AmbienceType = realTile?.ambience ?? 'noon';
        const forceEgg = Boolean(realTile?.easterEggUnlocked);
        const bp = buildTileBlueprint(meta.seed, meta.medium);
        const st = resolveTileState(bp, lit ? tokens : 0, meta.revealOrder + 1, ambience, {
          forceEasterEgg: forceEgg,
        });
        return {
          meta,
          rec: { tokens, ambience, forceEgg },
          bp,
          st,
          lit,
          logicalDate: realTile?.logicalDate ?? null,
          frozen: Boolean(realTile?.frozen),
          landmarkId: realTile?.landmarkId ?? null,
          hourly: realTile?.hourly ?? {},
        };
      }
      const rec = tileRecords[idx] ?? { tokens: 0, ambience: 'noon' as AmbienceType, forceEgg: false };
      const effectiveMedium = rec.mediumOverride ?? meta.medium;
      const lit = meta.revealOrder < litCount;
      const bp = buildTileBlueprint(meta.seed, effectiveMedium);
      const st = resolveTileState(bp, lit ? rec.tokens : 0, meta.revealOrder + 1, rec.ambience, {
        forceEasterEgg: rec.forceEgg,
      });
      return {
        meta,
        rec,
        bp,
        st,
        lit,
        logicalDate: null as string | null,
        frozen: false,
        landmarkId: null as string | null,
        hourly: {} as Record<string, number>,
      };
    });
  }, [planet, tileRecords, litCount, dataMode, realSnapshot, viewingArchive]);

  // 3.1 每日「昨日 04:00 定格回顾卡」：真实模式下找到最新一块已定格地皮，每个逻辑日首次打开自动轻弹一次
  const latestFrozenRecapEntry = useMemo(() => {
    if (publicDemo || dataMode !== 'real' || viewingArchive) return null;
    const frozenList = resolvedAll.filter((r) => r.lit && r.frozen && r.logicalDate);
    if (frozenList.length === 0) return null;
    frozenList.sort((a, b) => (b.logicalDate ?? '').localeCompare(a.logicalDate ?? ''));
    return frozenList[0] ?? null;
  }, [publicDemo, dataMode, viewingArchive, resolvedAll]);

  useEffect(() => {
    if (!latestFrozenRecapEntry?.logicalDate || !realSnapshot?.currentLogicalDate) return;
    if (typeof window === 'undefined') return;
    try {
      const storageKey = `lingyu:last-recap:${activeAccountId}`;
      const seenDate = window.localStorage.getItem(storageKey);
      // 同一逻辑日仅自动弹出一次，不打扰日常使用
      if (seenDate !== latestFrozenRecapEntry.logicalDate) {
        window.localStorage.setItem(storageKey, latestFrozenRecapEntry.logicalDate);
        setRecapOpen(true);
      }
    } catch {
      // ignore storage quota / privacy mode
    }
  }, [latestFrozenRecapEntry?.logicalDate, realSnapshot?.currentLogicalDate, activeAccountId]);

  // 3.2 纯前端 URL 编码的 3D 只读星球分享链接（零后端直达 /share#p=...）
  const liveShareUrl = useMemo(() => {
    const litEntries = resolvedAll.filter((r) => r.lit);
    const totalTokens = litEntries.reduce((acc, r) => acc + r.st.tokens, 0);
    const peakDayTokens = litEntries.reduce((mx, r) => (r.st.tokens > mx ? r.st.tokens : mx), 0);
    const ambWeights: Record<AmbienceType, number> = { morning: 0, noon: 0, dusk: 0, night: 0 };
    for (const r of litEntries) ambWeights[r.st.ambience] += r.st.tokens;
    const dominantAmbience =
      (Object.entries(ambWeights) as Array<[AmbienceType, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'noon';
    const curAcc = accounts.find((a) => a.id === activeAccountId);
    return buildSharedPlanetUrl(
      {
        ownerName: publicDemo ? undefined : curAcc?.displayName,
        planetNumber: viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1),
        planetSeed: activeSeed,
        themeOverride: activeThemeOverride,
        totalTokens,
        peakDayTokens,
        dominantAmbience,
        hasManualEntries: viewingArchive
          ? Boolean(viewingArchive.hasManualEntries)
          : Boolean(realSnapshot?.hasManualEntries),
        tiles: litEntries.map((r) => ({
          tileIndex: r.meta.index,
          tokens: r.st.tokens,
          ambience: r.st.ambience,
          landmarkId: r.landmarkId,
          easterEggUnlocked: r.st.hiddenDiscovery !== null,
        })),
      },
      shareOrigin,
    );
  }, [
    resolvedAll,
    accounts,
    activeAccountId,
    publicDemo,
    viewingArchive,
    realSnapshot,
    activeSeed,
    activeThemeOverride,
    shareOrigin,
  ]);

  const handleConfirmSeal = async () => {
    if (dataMode !== 'real') {
      setSealOpen(false);
      setSyncNotice({ text: '预览完成！切回「🌱 真实养成」点亮 30 天即可正式封存星球。' });
      return;
    }
    setSyncBusy(true);
    try {
      const res = await fetch('/api/galaxy/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { archived: ArchivedPlanetRecord; snapshot: PlanetSnapshotResponse };
      setRealSnapshot(data.snapshot);
      setRealSeedDraft(data.snapshot.planetSeed);
      setViewingArchive(null);
      setSealOpen(false);
      setView('galaxy');
      setSyncNotice({
        text: `🌌 第 ${data.archived.planetNumber} 颗星球「${data.archived.planetName}」已封存入星系，第 ${data.snapshot.planetNumber} 颗星球已启程！`,
      });
    } catch (err) {
      setSyncNotice({ text: `封存失败：${err instanceof Error ? err.message : '请重试'}`, isError: true });
    } finally {
      setSyncBusy(false);
    }
  };

  // 提供给星球总览的运行时数组：48×48 真实表面贴图 + 沿球面法线垂直生长的立体地标锚点！
  const runtimeTiles: PlanetTileRuntime[] = useMemo(() => {
    const landmarkStyle = (sp: string): Omit<PlanetLandmarkAnchor, 'u' | 'v'> | null => {
      if (sp === 'volcanoMount' || sp === 'eruptionPillar' || sp === 'magmaColossus') {
        return { baseCol: hex('#3b323d'), tipCol: hex('#ff9c38'), emissiveTip: true, height: 6, radius: 2 };
      }
      if (sp === 'pyramid' || sp === 'desertPalace' || sp === 'goldenSphinx') {
        return { baseCol: PALETTES.sandB[1]!, tipCol: hex('#ffe480'), emissiveTip: true, height: 5, radius: 2 };
      }
      if (sp === 'lighthouse' || sp === 'pagoda' || sp === 'teahouse' || sp === 'windmill') {
        return { baseCol: PALETTES.wallL[2]!, tipCol: hex('#fff0a6'), emissiveTip: true, height: 6, radius: 1 };
      }
      if (sp === 'iceberg' || sp === 'glacierWall' || sp === 'igloo') {
        return { baseCol: PALETTES.iceCrys[2]!, tipCol: hex('#e8faff'), emissiveTip: sp === 'igloo', height: 5, radius: 2 };
      }
      if (sp === 'orrery' || sp === 'starCrystal' || sp === 'floatingMonolith') {
        return { baseCol: PALETTES.starLeaf[2]!, tipCol: hex('#c7dcff'), emissiveTip: true, height: 6, radius: 1 };
      }
      if (sp === 'sakura' || sp === 'ancient' || sp === 'goldenTree' || sp === 'oak' || sp === 'maple') {
        const tip: RGB = sp === 'sakura' ? PALETTES.sakura[3]! : sp === 'goldenTree' ? hex('#ffe478') : PALETTES.oak[3]!;
        return { baseCol: PALETTES.bark[1]!, tipCol: tip, emissiveTip: sp === 'goldenTree', height: 4, radius: 1 };
      }
      if (sp === 'giantShroom' || sp === 'alchemyCauldron') {
        return { baseCol: hex('#4f3668'), tipCol: hex('#cf8bf5'), emissiveTip: true, height: 4, radius: 1 };
      }
      if (sp === 'bigTreeIsland') {
        return { baseCol: PALETTES.sandB[2]!, tipCol: PALETTES.oak[3]!, emissiveTip: false, height: 4, radius: 2 };
      }
      return null;
    };

    return resolvedAll.map(({ meta, st, lit, landmarkId }) => {
      const { thumb, miniature, glowAnchors } = resolvePlanetTileVisual(st, {
        persistedLandmarkId: landmarkId ?? null,
        landmarkOverride: meta.index === selectedIdx ? landmarkOverride : 'auto',
      });
      const landmarks: PlanetLandmarkAnchor[] = [];
      if (lit && st.isLit) {
        if (glowAnchors.length > 0) {
          landmarks.push(...glowAnchors);
        } else {
          const sorted = [...st.activeSlots]
            .filter((s) => s.role !== 'tuft')
            .sort((a, b) => (b.role === 'hero' ? 3 : b.role === 'landmark' ? 2 : 1) - (a.role === 'hero' ? 3 : a.role === 'landmark' ? 2 : 1));
          for (const sl of sorted) {
            const style = landmarkStyle(sl.species);
            if (style) landmarks.push({ u: sl.u, v: sl.v, ...style });
            if (landmarks.length >= 2) break;
          }
        }
      }
      return {
        index: meta.index,
        lit: lit && st.isLit,
        tokens: st.tokens,
        heroSpecies: st.heroSpecies,
        phase: (hashString(meta.seed) % 628) / 100,
        thumb,
        miniature,
        landmarks,
      };
    });
  }, [resolvedAll, selectedIdx, landmarkOverride, landmarkTick]);

  const syncedPlanet = useMemo(
    () => ({
      ...planet,
      tiles: planet.tiles.map((m, i) => ({ ...m, medium: resolvedAll[i]?.st.medium ?? m.medium })),
    }),
    [planet, resolvedAll],
  );

  const curEntry = resolvedAll[selectedIdx] ?? resolvedAll[0]!;
  const curState = curEntry.st;
  const curRec = curEntry.rec;

  // 仅取球面上最近的 4 块邻地做「外缘对半封角」排布：渲染真实邻地的完整黑白光影生态箱复制品！
  const neighborTiles = useMemo(() => {
    const cur = planet.tiles[selectedIdx];
    if (!cur) return [];
    const { x: cx, y: cy, z: cz } = cur.center;
    const stepX = ((ISO_RX * 1.76) / DIORAMA_W) * 100;
    const stepY = ((ISO_RY * 1.76) / DIORAMA_H) * 100;
    const coords: Array<{ du: number; dv: number; zIndex: number }> = [
      { du: -1, dv: 0, zIndex: 2 },   // 左上封角
      { du: 0, dv: -1, zIndex: 2 },   // 右上封角
      { du: 0, dv: 1, zIndex: 14 },   // 左下封角
      { du: 1, dv: 0, zIndex: 14 },   // 右下封角
    ];
    return planet.tiles
      .filter((t) => t.index !== selectedIdx)
      .map((t) => ({
        index: t.index,
        dot: t.center.x * cx + t.center.y * cy + t.center.z * cz,
      }))
      .sort((a, b) => b.dot - a.dot)
      .slice(0, 4)
      .map((item, i) => {
        const entry = resolvedAll[item.index]!;
        const c = coords[i]!;
        // 即使邻地暂未点亮，也按其真实蓝图展示丰富黑白光影轮廓，确保四邻内容饱满立体
        const previewState = entry.lit
          ? entry.st
          : resolveTileState(entry.bp, Math.max(entry.rec.tokens, 800_000), entry.meta.revealOrder + 1, entry.rec.ambience);
        return {
          index: item.index,
          du: c.du,
          dv: c.dv,
          shiftX: (c.du - c.dv) * stepX,
          shiftY: (c.du + c.dv) * stepY,
          zIndex: c.zIndex,
          tileState: previewState,
          label: `#${item.index + 1} · ${MEDIUM_REGISTRY[entry.st.medium].name}`,
        };
      });
  }, [planet.tiles, selectedIdx, resolvedAll]);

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
  const rotRef = useRef({
    y: 0.4,
    x: 0.22,
    velY: 0,
    velX: 0,
    dragging: false,
    moved: 0,
    lastX: 0,
    lastY: 0,
    hover: -1,
    align: null as null | {
      startY: number;
      startX: number;
      targetY: number;
      targetX: number;
      startMs: number;
      durMs: number;
      onDone: () => void;
    },
  });

  useEffect(() => {
    if (!dioramaRendererRef.current) dioramaRendererRef.current = new DioramaRenderer();
    dioramaRendererRef.current.loadState(curState);
  }, [curState, regrowKey]);

  const canDiveHere = MEDIUM_TAXONOMY[curState.medium].allowSubsurfaceDive;
  useEffect(() => {
    if (robotPreview === 'dive' && !canDiveHere) {
      setRobotPreview(null);
    }
  }, [canDiveHere, robotPreview]);

  useEffect(() => {
    dioramaRendererRef.current?.setRobotActionPreview(robotPreview);
  }, [robotPreview, view]);

  useEffect(() => {
    void landmarkStore.ensureRegistry().then((reg) => {
      if (reg) setAvailableLandmarks(reg.landmarks);
    });
    return () => {
      dioramaRendererRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (landmarkOverride !== 'auto' && landmarkOverride !== 'none') {
      const lm = availableLandmarks.find((l) => l.id === landmarkOverride);
      if (lm && lm.medium !== curState.medium) {
        setLandmarkOverride('auto');
      }
    }
  }, [curState.medium, landmarkOverride, availableLandmarks]);

  useEffect(() => {
    dioramaRendererRef.current?.setLandmarkConfig(landmarkOverride, landmarkStageOverride, curEntry.landmarkId);
  }, [landmarkOverride, landmarkStageOverride, curEntry.landmarkId, view]);

  useEffect(() => {
    dioramaRendererRef.current?.setShowGrid(showGrid);
  }, [showGrid, view]);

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
      const r = rotRef.current;
      if (r.align) {
        // 戴森球式正向转正插值：cubic-out 平滑将目标地皮转到镜头正中央 (0, 0, +1)
        const p = Math.min(1, (now - r.align.startMs) / r.align.durMs);
        const ease = 1 - Math.pow(1 - p, 3);
        r.y = r.align.startY + (r.align.targetY - r.align.startY) * ease;
        r.x = r.align.startX + (r.align.targetX - r.align.startX) * ease;
        if (p >= 1) {
          const cb = r.align.onDone;
          r.align = null;
          cb();
        }
      } else if (!r.dragging) {
        // 戴森球式惯性阻尼旋转 + 悬停轻微减速方便精准点选
        r.y += r.velY * dt;
        r.x = Math.max(-1.25, Math.min(1.25, r.x + r.velX * dt));
        const damp = Math.pow(0.91, dt);
        r.velY *= damp;
        r.velX *= damp;
        if (Math.abs(r.velY) < 0.0005) r.velY = 0;
        if (Math.abs(r.velX) < 0.0005) r.velX = 0;
        const autoSpeed = r.hover >= 0 ? 0.0012 : 0.0038;
        r.y += autoSpeed * dt;
      }
      // 如果用户在生态箱里改了某块地的介质，星球总览也实时反映新介质
      const syncedPlanet = {
        ...planet,
        tiles: planet.tiles.map((m, i) => ({ ...m, medium: tileRecords[i]?.mediumOverride ?? m.medium })),
      };
      planetRendererRef.current!.renderFrame(
        ctx, imgData, syncedPlanet, runtimeTiles,
        r.y, r.x, r.hover, selectedIdx, planetDark, t,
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

  // 原生非被动 wheel / gesture 监听：仅在星球与生态箱画布视图内锁死缩放（个人星系页保持正常纵向滚动）
  useEffect(() => {
    if (view === 'galaxy') return;
    const el = stageRef.current;
    if (!el) return;
    zoomEdgeAccRef.current = 0;
    const setter = view === 'planet' ? setPlanetZoom : setTileZoom;
    const minZ = view === 'planet' ? 0.65 : TILE_MIN_ZOOM;
    const maxZ = view === 'planet' ? PLANET_MAX_ZOOM : 2.3;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.ctrlKey ? -e.deltaY * 0.012 : -e.deltaY * 0.0018;
      setter((z) => {
        const next = Math.max(minZ, Math.min(maxZ, Number((z + step).toFixed(2))));
        const act = wheelActionsRef.current;
        if (act.phase === 'idle') {
          if (view === 'tile' && z <= TILE_MIN_ZOOM + 0.01 && step < 0) {
            // 生态箱缩到 55% 极值继续缩小 → 无缝升空回星球总览
            zoomEdgeAccRef.current += -step;
            if (zoomEdgeAccRef.current >= 0.08) {
              zoomEdgeAccRef.current = 0;
              window.setTimeout(() => act.backToPlanet(), 0);
            }
          } else if (view === 'planet' && z >= PLANET_MAX_ZOOM - 0.01 && step > 0) {
            // 星球总览放到 220% 极值继续放大 → 无缝俯冲进悬停/当前地皮生态箱
            zoomEdgeAccRef.current += step;
            if (zoomEdgeAccRef.current >= 0.08) {
              zoomEdgeAccRef.current = 0;
              const targetIdx = rotRef.current.hover >= 0 ? rotRef.current.hover : act.selectedIdx;
              window.setTimeout(() => act.openTile(targetIdx), 0);
            }
          } else {
            zoomEdgeAccRef.current = 0;
          }
        }
        return next;
      });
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

  const triggerPixelWipe = (medium: MediumType, onMidpoint: () => void) => {
    setPhase('wiping');
    setLaneWipe((prev) => ({ runId: prev.runId + 1, medium }));
    // 第 290ms 时全部 14 条泳道 100% 遮盖画面，在此刻静默切换视图（整体 ~580ms，节奏清晰利落！）
    window.setTimeout(() => {
      onMidpoint();
    }, 290);
    window.setTimeout(() => {
      setPhase('idle');
    }, 590);
  };

  /** 点击外缘封角黑白光影邻地：火箭直冲太空 → 镜头随火箭穿云（高空气流线 + 无感切换）→ 新板块柔滑浮现 → 火箭缓缓垂直反推降落！ */
  const hopToNeighbor = (nb: { index: number; du: number; dv: number; shiftX: number; shiftY: number; label: string }) => {
    if (phase !== 'idle') return;
    setPhase('hopping');
    setWarpLabel(nb.label);
    const dirX = Math.sign(nb.du - nb.dv);
    const dirY = Math.sign(nb.du + nb.dv);
    // 1. 立即原地变身火箭点火，垂直加速冲向太空
    dioramaRendererRef.current?.launchRobotRocket(dirX, dirY);
    // 2. 180ms 后镜头随火箭升空，旧板块柔和下沉淡出，高空气流线掠过
    window.setTimeout(() => {
      setStagePan({ x: -nb.shiftX * 0.08, y: 14, scaleMul: 0.93, opacity: 0, animate: true });
    }, 180);
    // 3. 430ms 时镜头处于高空云层（opacity: 0，完全无跳变），无感切换至新板块并由上往下柔和浮现，同时火箭从正上方缓慢垂直降落！
    window.setTimeout(() => {
      setStagePan({ x: nb.shiftX * 0.06, y: -10, scaleMul: 0.95, opacity: 0, animate: false });
      setSelectedIdx(nb.index);
      if (!resolvedAll[nb.index]?.lit) {
        setLitCount((c) => Math.max(c, (planet.tiles[nb.index]?.revealOrder ?? 0) + 1));
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setStagePan({ x: 0, y: 0, scaleMul: 1, opacity: 1, animate: true });
        });
      });
      window.setTimeout(() => {
        setWarpLabel(null);
        setPhase('idle');
      }, 420);
    }, 430);
  };

  const openTile = (idx: number) => {
    if (phase !== 'idle') return;
    setSelectedIdx(idx);
    if (dataMode === 'sandbox' && !resolvedAll[idx]?.lit) {
      setLitCount((c) => Math.max(c, (planet.tiles[idx]?.revealOrder ?? 0) + 1));
    }
    const targetMedium = tileRecords[idx]?.mediumOverride ?? planet.tiles[idx]?.medium ?? 'land';
    if (view === 'planet') {
      const targetMeta = planet.tiles[idx];
      const launchWipe = () =>
        triggerPixelWipe(targetMedium, () => {
          setTileZoom(TILE_DEFAULT_ZOOM);
          setView('tile');
        });
      if (targetMeta) {
        // 阶段 1：先正向转正将目标地皮对准镜头，再拉起 14 泳道像素错落刷屏切入生态箱
        const { targetY, targetX } = computeAlignAngles(targetMeta.center, rotRef.current.y);
        const angDist = Math.hypot(targetY - rotRef.current.y, targetX - rotRef.current.x);
        if (angDist > 0.08) {
          setPhase('aligning');
          rotRef.current.velY = 0;
          rotRef.current.velX = 0;
          rotRef.current.align = {
            startY: rotRef.current.y,
            startX: rotRef.current.x,
            targetY,
            targetX,
            startMs: performance.now(),
            durMs: Math.round(180 + Math.min(160, angDist * 95)),
            onDone: launchWipe,
          };
          return;
        }
      }
      launchWipe();
    } else {
      setTileZoom(TILE_DEFAULT_ZOOM);
      setView('tile');
    }
  };

  const backToPlanet = () => {
    if (phase !== 'idle') return;
    triggerPixelWipe(curState.medium, () => {
      setPlanetZoom(1);
      setView('planet');
    });
  };

  wheelActionsRef.current = { phase, selectedIdx, openTile, backToPlanet };

  const handlePlanetPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.align = null;
    rotRef.current.dragging = true; rotRef.current.moved = 0;
    rotRef.current.velY = 0; rotRef.current.velX = 0;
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
      const stepY = dx * 0.011;
      const stepX = -dy * 0.0095;
      rotRef.current.y += stepY;
      rotRef.current.x = Math.max(-1.25, Math.min(1.25, rotRef.current.x + stepX));
      // 记录惯性角速度，松手后像《戴森球计划》一样丝滑衰减滑行
      rotRef.current.velY = stepY * 0.72;
      rotRef.current.velX = stepX * 0.72;
      rotRef.current.lastX = e.clientX; rotRef.current.lastY = e.clientY;
      // 实时刷新球面经纬度标尺
      const latDeg = (rotRef.current.x * 180) / Math.PI;
      let lonDeg = (((-rotRef.current.y * 180) / Math.PI) % 360 + 540) % 360 - 180;
      if (Math.abs(lonDeg) < 0.05) lonDeg = 0;
      setOrbitHud({
        lat: `${Math.abs(latDeg).toFixed(1)}°${latDeg >= 0 ? 'N' : 'S'}`,
        lon: `${Math.abs(lonDeg).toFixed(1)}°${lonDeg >= 0 ? 'E' : 'W'}`,
        active: true,
      });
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
    setOrbitHud((h) => ({ ...h, active: false }));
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
    <main className={`relative flex w-screen overflow-hidden bg-[var(--bg)] text-[var(--fg)] ${publicDemo ? 'h-dvh' : 'h-screen'}`}>
      {/* 中央全屏大舞台：星球与地皮放大居中显示，缩放严格锁定在舞台内部 */}
      <section
        ref={stageRef}
        className="relative flex h-full min-w-0 flex-1 touch-none flex-col items-center justify-center overflow-hidden"
      >
        {/* 顶部悬浮极简视图切换栏（桌面客户端模式下自动避让 macOS 红绿灯并支持拖拽移动窗口） */}
        <header className={`pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2 ${isDesktopApp ? 'lingyu-drag-region pl-16' : ''}`}>
          <div className="lingyu-no-drag pointer-events-auto flex items-center gap-1.5">
            <div className="flex items-center gap-2 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur">
              <span>灵屿 · Token 星球</span>
            </div>
            {!publicDemo && !cloud && (() => {
              const curAcc = accounts.find((a) => a.id === activeAccountId);
              return (
                <button
                  type="button"
                  onClick={() => {
                    void refreshAccounts();
                    setAccountModalOpen(true);
                  }}
                  title="切换或新建独立星主账号（每个账号独享专属星球）"
                  className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
                >
                  <span>{curAcc?.avatarEmoji ?? '🪐'}</span>
                  <span className="max-w-[92px] truncate">{curAcc?.displayName ?? '默认星主'}</span>
                  <span className="text-[10px] text-[var(--mute)]">▾</span>
                </button>
              );
            })()}
          </div>

          <div className="lingyu-no-drag pointer-events-auto inline-flex rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 p-1 text-xs font-medium shadow-sm backdrop-blur">
            <button
              onClick={() => (view === 'tile' ? backToPlanet() : setView('planet'))}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'planet' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🪐 星球总览
            </button>
            <button
              onClick={() => openTile(selectedIdx)}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'tile' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              🧊 地皮 #{selectedIdx + 1}
            </button>
            <button
              onClick={() => setView('galaxy')}
              className={`cursor-pointer rounded-full px-3 py-1 transition ${view === 'galaxy' ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
            >
              {publicDemo ? '🌌 星系展览' : `🌌 个人星系（${realSnapshot?.archivedPlanets.length ?? 0}）`}
            </button>
          </div>

          <div className="lingyu-no-drag pointer-events-auto flex items-center gap-1.5">
            {!publicDemo && (dataMode === 'sandbox' || resolvedAll.filter((r) => r.lit).length >= 30) && !viewingArchive && (
              <button
                onClick={() => setSealOpen(true)}
                className="cursor-pointer rounded-full bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"
              >
                {dataMode === 'sandbox' ? '✨ 预览封存展柜' : '✨ 封存星球'}
              </button>
            )}
            {!publicDemo && latestFrozenRecapEntry && !viewingArchive && (
              <button
                onClick={() => setRecapOpen(true)}
                title="查看最近一次定格地皮"
                className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-700 shadow-sm backdrop-blur transition hover:bg-amber-500/25 dark:text-amber-300"
              >
                <PixelIcon name="cassette" className="mr-1" />昨日定格
              </button>
            )}
            {!publicDemo && (
              isDesktopApp ? (
                <button
                  onClick={() => window.lingyuDesktop?.togglePet?.()}
                  title="唤出或隐藏独立透明悬浮桌宠窗口"
                  className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
                >
                  🫧 悬浮桌宠
                </button>
              ) : (
                <Link
                  href="/companion"
                  title="切换至纯净桌宠悬浮陪伴态"
                  className="rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
                >
                  🫧 桌宠态
                </Link>
              )
            )}
            <button
              onClick={() => setShareOpen(true)}
              title="生成 3D 互动分享链接、高清像素海报与 GitHub 徽章"
              className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              {publicDemo ? '🔗 分享' : '📤 分享'}
            </button>
            <>
                <button
                  onClick={() => setOnboardingOpen(true)}
                  title="观看从水滴到星球的动态成长引导"
                  className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
                >
                  观看引导
                </button>
                {!publicDemo && <button
                  onClick={() => setTimelineOpen(true)}
                  className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
                >
                  📅 时间轴
                </button>}
              </>
            <button
              onClick={() => setSidebarOpen((o) => !o)}
              className="cursor-pointer rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1.5 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur transition hover:bg-[var(--card)]"
            >
              {sidebarOpen ? '收起 ⇥' : publicDemo ? '⇤ 沙盒' : '⇤ 状态栏'}
            </button>
          </div>
        </header>

        {/* 回看已封存历史星球的顶部提示条 */}
        {viewingArchive && view !== 'galaxy' && (
          <div className="pointer-events-auto absolute top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-400/60 bg-amber-50/95 px-3.5 py-1 text-xs text-amber-900 shadow-sm backdrop-blur dark:bg-amber-950/90 dark:text-amber-100">
            <span>🔭 正在回看已封存的第 #{viewingArchive.planetNumber} 颗星球「{viewingArchive.planetName}」</span>
            <button
              onClick={() => setViewingArchive(null)}
              className="cursor-pointer rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-600"
            >
              返回当前培育星球
            </button>
          </div>
        )}

        {/* 舞台核心画布 / 个人星系视图 */}
        {view === 'galaxy' ? (
          <GalaxyView
            currentPlanet={{
              planetNumber: realSnapshot?.planetNumber ?? 1,
              planetName: generatePlanet(
                realSnapshot?.planetSeed ?? planetSeed,
                (realSnapshot?.themeOverride ?? themeOverride) === 'auto'
                  ? {}
                  : { themeOverride: (realSnapshot?.themeOverride ?? themeOverride) as PlanetTheme },
              ).name,
              planetSeed: realSnapshot?.planetSeed ?? planetSeed,
              theme: generatePlanet(
                realSnapshot?.planetSeed ?? planetSeed,
                (realSnapshot?.themeOverride ?? themeOverride) === 'auto'
                  ? {}
                  : { themeOverride: (realSnapshot?.themeOverride ?? themeOverride) as PlanetTheme },
              ).theme,
              litDays: dataMode === 'real' ? (realSnapshot?.litDays ?? 0) : litCount,
              totalTokens:
                dataMode === 'real'
                  ? (realSnapshot?.totalTokens ?? 0)
                  : resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0),
            }}
            archivedPlanets={realSnapshot?.archivedPlanets ?? []}
            viewingArchiveId={viewingArchive?.id ?? null}
            isSandboxMode={dataMode === 'sandbox'}
            onContinueCurrent={() => {
              setViewingArchive(null);
              setView('planet');
            }}
            onOpenSealCeremony={() => {
              setViewingArchive(null);
              setSealOpen(true);
            }}
            onInspectArchive={(arc) => {
              setViewingArchive(arc);
              setView('planet');
            }}
            onPreviewArchiveCase={(arc) => {
              setViewingArchive(arc);
              setSealOpen(true);
            }}
          />
        ) : view === 'planet' ? (
          <canvas
            ref={planetCanvasRef}
            width={PLANET_W}
            height={PLANET_H}
            style={{
              width: 'min(78vh, 72vw)',
              height: 'min(78vh, 72vw)',
              transform: `scale(${planetZoom})`,
              transition: 'transform 90ms ease-out',
            }}
            className="pixel-canvas cursor-grab active:cursor-grabbing"
            onPointerDown={handlePlanetPointerDown}
            onPointerMove={handlePlanetPointerMove}
            onPointerUp={handlePlanetPointerUp}
            onPointerLeave={() => { rotRef.current.hover = -1; setHoverInfo(null); }}
          />
        ) : (
          <div
            className="relative flex items-center justify-center"
            style={{
              width: 'min(84vh, 76vw)',
              aspectRatio: `${DIORAMA_W} / ${DIORAMA_H}`,
              transform: `scale(${(tileZoom * stagePan.scaleMul).toFixed(3)}) translate(${stagePan.x}%, ${stagePan.y}%)`,
              opacity: stagePan.opacity,
              transition: stagePan.animate
                ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
                : phase === 'hopping'
                  ? 'none'
                  : 'transform 90ms ease-out',
            }}
          >
            {/* 全场唯一等距蓝图底网格：10×10 均匀格距 + 实时介质厚度对齐，直铺到 4 块黑白附属生态箱脚底下 */}
            <StageWideIsoGrid isDark={isDark} visible={showGrid} blockThick={getBlockThick(curState.medium)} medium={curState.medium} />

            {/* 4 块外缘「对半封角」真实邻地黑白光影复制品：带缓存与错峰异步烘焙，60fps 零卡顿 */}
            {neighborTiles.map((nb, idx) => {
              const nbOpacity = Math.min(0.92, Math.max(0.68, 0.74 + (TILE_DEFAULT_ZOOM - tileZoom) * 0.3));
              return (
                <PixelCornerNeighborBlock
                  key={nb.index}
                  tileState={nb.tileState}
                  label={nb.label}
                  shiftX={nb.shiftX}
                  shiftY={nb.shiftY}
                  zIndex={nb.zIndex}
                  isDark={isDark}
                  opacity={nbOpacity}
                  staggerIdx={idx}
                  onClick={() => hopToNeighbor(nb)}
                />
              );
            })}
            <canvas
              ref={tileCanvasRef}
              width={DIORAMA_W}
              height={DIORAMA_H}
              className="pixel-canvas relative z-10 h-full w-full cursor-pointer"
              onClick={handleTileClick}
            />
          </div>
        )}

        {/* 星穹铁道风格：14 条像素泳道错落右→左刷屏转场 */}
        <PixelLaneTransition runId={laneWipe.runId} medium={laneWipe.medium} />

        {/* 火箭跃迁高空气流穿梭微演出：在板块切换瞬间掠过轻盈像素气流线 + 航线胶囊，彻底消除生硬停顿 */}
        {view === 'tile' && warpLabel && (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            <style>{`@keyframes lySkyStreak{0%{transform:translateY(-15vh);opacity:0}25%{opacity:.75}100%{transform:translateY(110vh);opacity:0}}`}</style>
            {[14, 27, 41, 56, 70, 84].map((leftPct, i) => (
              <div
                key={leftPct}
                style={{
                  left: `${leftPct}%`,
                  animation: `lySkyStreak ${340 + (i % 3) * 60}ms linear ${i * 45}ms infinite`,
                }}
                className="absolute top-0 h-28 w-[2px] bg-gradient-to-b from-transparent via-sky-400/60 to-transparent"
              />
            ))}
            <div className="absolute top-20 left-1/2 -translate-x-1/2 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/90 px-3.5 py-1 text-xs font-medium text-[var(--fg)] shadow-sm backdrop-blur">
              🚀 轨道跃迁 · {warpLabel}
            </div>
          </div>
        )}

        {/* 戴森球式轨道锁定准星（正向转正阶段短暂亮起） */}
        {view === 'planet' && phase === 'aligning' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <div className="h-24 w-24 rounded-full border border-sky-300/80 shadow-[0_0_24px_rgba(125,211,252,0.45)] transition-all duration-200" />
          </div>
        )}

        {/* 戴森球式球面经纬度坐标标尺（拖拽旋转星球时柔和浮现，松手淡出） */}
        {view === 'planet' && (
          <div
            className={`pointer-events-none absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--line)]/70 bg-[var(--card)]/85 px-3 py-1 font-mono text-[11px] tabular-nums tracking-wider text-[var(--fg)] shadow-sm backdrop-blur transition-opacity duration-300 ${
              orbitHud.active || phase === 'aligning' ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {orbitHud.lat} · {orbitHud.lon}
          </div>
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

        {/* 底部轻浮标题与缩放胶囊（个人星系页隐藏） */}
        {view !== 'galaxy' && (
          <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex items-end justify-between gap-3">
          {(!publicDemo || sidebarOpen) && (
          <div className="pointer-events-auto rounded-2xl border border-[var(--line)]/60 bg-[var(--card)]/85 px-3.5 py-2 shadow-sm backdrop-blur">
            {view === 'planet' ? (
              <>
                <div className="text-sm font-semibold">
                  {planet.name} · {PLANET_THEME_LABELS[planet.theme]}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  拖拽旋转 · 滚轮放大至极值俯冲入地皮 · 点击任意板块直达生态箱
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold">
                  地皮 #{selectedIdx + 1} · {curState.title} · {medCfg.icon} {medCfg.name}
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  点击小机器人或物件互动 · 点击周边纯白空白邻地可让小机器人飞跃切换（3×3 九宫格邻域），缩至 55% 以下返回星球总览
                </div>
              </>
            )}
          </div>
          )}

          <div className="pointer-events-auto ml-auto inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--card)]/90 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur">
            <button
              onClick={() => {
                if (view === 'tile' && tileZoom <= TILE_MIN_ZOOM + 0.01) {
                  backToPlanet();
                  return;
                }
                setCurZoom((z) => Math.max(view === 'planet' ? 0.65 : TILE_MIN_ZOOM, Number((z - 0.18).toFixed(2))));
              }}
              className="cursor-pointer px-1.5 font-semibold"
              title={view === 'tile' && tileZoom <= TILE_MIN_ZOOM + 0.01 ? '继续缩小返回星球总览' : '缩小'}
            >
              −
            </button>
            <button
              onClick={() => setCurZoom(view === 'tile' ? TILE_DEFAULT_ZOOM : 1)}
              className="cursor-pointer px-1 tabular-nums text-[var(--mute)]"
              title={view === 'tile' ? '重置为主视角 118%' : '重置为 100%'}
            >
              {Math.round(curZoom * 100)}%
            </button>
            <button
              onClick={() => {
                if (view === 'planet' && planetZoom >= PLANET_MAX_ZOOM - 0.01) {
                  openTile(selectedIdx);
                  return;
                }
                setCurZoom((z) => Math.min(view === 'planet' ? PLANET_MAX_ZOOM : 2.3, Number((z + 0.18).toFixed(2))));
              }}
              className="cursor-pointer px-1.5 font-semibold"
              title={view === 'planet' && planetZoom >= PLANET_MAX_ZOOM - 0.01 ? '继续放大进入地皮生态箱' : '放大'}
            >
              +
            </button>
          </div>
          </div>
        )}
      </section>

      {/* 右侧交互状态栏：支持「🌱 真实养成」与「🛠️ 创意沙盒」双模式一键切换 */}
      {sidebarOpen && (
        <aside className={`flex w-[min(320px,100vw)] shrink-0 flex-col gap-4 overflow-y-auto border-l border-[var(--line)] bg-[var(--card)] p-4 ${publicDemo ? 'absolute inset-y-0 right-0 z-10 pt-40 sm:static sm:h-full sm:pt-4' : 'h-full'}`}>
          {/* 顶部模式切换胶囊 */}
          {publicDemo ? (
            <h2 className="text-sm font-semibold">创意沙盒</h2>
          ) : (
            <div className="grid grid-cols-2 rounded-xl bg-[var(--pill)] p-1 text-xs font-medium">
              <button
                onClick={() => setDataMode('real')}
                className={`cursor-pointer rounded-lg py-1.5 transition ${dataMode === 'real' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
              >
                🌱 真实养成
              </button>
              <button
                onClick={() => setDataMode('sandbox')}
                className={`cursor-pointer rounded-lg py-1.5 transition ${dataMode === 'sandbox' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)] hover:text-[var(--fg)]'}`}
              >
                🛠️ 创意沙盒
              </button>
            </div>
          )}

          {/* 真实养成专属控制卡：今日进度 + 04:00 定格倒计时 + 手动补录 + 本机采集器同步 */}
          {dataMode === 'real' && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--line)]/80 bg-[var(--bg)]/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  📅 {realSnapshot?.currentLogicalDate ?? '加载中…'}
                </span>
                <button
                  onClick={() => void syncLocalLogsNow()}
                  disabled={syncBusy}
                  title="立即扫描本机 Claude Code / Codex 日志并同步至当前账号"
                  className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] hover:bg-[var(--pill)] disabled:opacity-50"
                >
                  {syncBusy ? '扫描同步中…' : '↻ 刷新同步'}
                </button>
              </div>
              {realSnapshot && realSnapshot.pendingOverflowDays > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                  ✨ 当前星球已满 30 块待封存，已有 <b>{realSnapshot.pendingOverflowDays} 天</b> 新能量暂存，封存后将自动点亮下一颗新星。
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-[var(--card)] px-2.5 py-1.5">
                  <div className="text-[var(--mute)]">今日有效 Token</div>
                  <div className="font-mono text-sm font-semibold tabular-nums">
                    {fmtTokens(realSnapshot?.todayTokens ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--card)] px-2.5 py-1.5">
                  <div className="text-[var(--mute)]">距 04:00 定格</div>
                  <div className="font-mono text-sm font-semibold tabular-nums">{freezeCountdown}</div>
                </div>
              </div>

              {/* 手动补录今日 Token */}
              <div className="flex flex-col gap-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                  <span className="flex items-center gap-1.5">
                    <span>手动补录今日 Token</span>
                    {realSnapshot?.hasManualEntries && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        ✎ 含手动录入
                      </span>
                    )}
                  </span>
                  <span>累计 {fmtTokens(realSnapshot?.totalTokens ?? 0)}</span>
                </div>
                <div className="flex gap-1">
                  {[10_000, 100_000, 500_000].map((amt) => (
                    <button
                      key={amt}
                      disabled={syncBusy}
                      onClick={() => void submitManualTokens(amt)}
                      className="flex-1 cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--card)] py-1 text-[11px] font-medium hover:bg-[var(--pill)] disabled:opacity-50"
                    >
                      +{fmtTokens(amt)}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="输入 Token 数量"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-xs tabular-nums"
                  />
                  <button
                    disabled={syncBusy}
                    onClick={() => void submitManualTokens(Number(manualInput))}
                    className="cursor-pointer rounded-lg bg-[var(--fg)] px-3 py-1 text-xs font-medium text-[var(--bg)] disabled:opacity-50"
                  >
                    录入
                  </button>
                </div>
              </div>

              {/* 本机采集器同步指令（支持当前账号专属令牌） */}
              {!cloud && !isDesktopApp && (() => {
                const curAcc = accounts.find((a) => a.id === activeAccountId);
                const collectCmd =
                  curAcc && curAcc.id !== 'default'
                    ? `pnpm collect -- --token ${curAcc.syncToken}`
                    : 'pnpm collect';
                return (
                  <div className="flex flex-col gap-1 border-t border-[var(--line)]/60 pt-2">
                    <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                      <span>⚡ 本机 Claude / Codex 采集</span>
                      <button
                        onClick={() => {
                          void navigator.clipboard?.writeText(collectCmd);
                          setSyncNotice({ text: `已复制采集命令：${collectCmd}` });
                        }}
                        className="cursor-pointer text-[var(--fg)] underline-offset-2 hover:underline"
                      >
                        复制命令
                      </button>
                    </div>
                    <code className="block truncate rounded-lg bg-[var(--card)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--fg)]">
                      {collectCmd}
                    </code>
                  </div>
                );
              })()}

              {syncNotice && (
                <div
                  className={`rounded-lg px-2.5 py-1 text-[11px] ${
                    syncNotice.isError
                      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {syncNotice.text}
                </div>
              )}
            </div>
          )}

          {view === 'planet' ? (
            <>
              <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--mute)]">星球档案</span>
                  <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[11px] font-medium">
                    已亮 {dataMode === 'real' ? (realSnapshot?.litDays ?? 0) : litCount} / 30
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
                {dataMode === 'real' ? (
                  viewingArchive || realSettingsLocked ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/70 p-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--fg)]">🔒 星球基因已锁定</span>
                        <span className="font-mono text-[10px] text-[var(--mute)]">{activeSeed}</span>
                      </div>
                      <div className="text-[11px] text-[var(--mute)]">
                        母题：{PLANET_THEME_LABELS[planet.theme]} · 已破土的真实星球永久锁定种子与母题，防止已生长奇观换芯；如需随心换星请切换「创意沙盒」。
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs text-[var(--mute)]">新星开局种子（首块破土后自动锁定）</label>
                        <div className="flex gap-1.5">
                          <input
                            value={realSeedDraft}
                            onChange={(e) => setRealSeedDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && realSeedDraft.trim()) {
                                void persistRealPlanetSettings({ planetSeed: realSeedDraft.trim() });
                              }
                            }}
                            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                          />
                          <button
                            onClick={() => {
                              if (realSeedDraft.trim()) {
                                void persistRealPlanetSettings({ planetSeed: realSeedDraft.trim() });
                              }
                            }}
                            className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:bg-[var(--pill)]"
                          >
                            应用
                          </button>
                          <button
                            onClick={() => void persistRealPlanetSettings({ planetSeed: `LY-${Math.floor(1000 + Math.random() * 9000)}` })}
                            className="cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)]"
                          >
                            🎲 换一颗
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs text-[var(--mute)]">开局母题（首块破土后锁定）</label>
                        <select
                          value={activeThemeOverride}
                          onChange={(e) => void persistRealPlanetSettings({ themeOverride: e.target.value as 'auto' | PlanetTheme })}
                          className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                        >
                          <option value="auto">按种子随机</option>
                          {ALL_THEMES.map((th) => (
                            <option key={th} value={th}>{PLANET_THEME_LABELS[th]}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-[var(--mute)]">沙盒星球种子</label>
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
                  </>
                )}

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
                {dataMode === 'real' ? (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--line)]/70 bg-[var(--bg)]/60 px-3 py-2 text-xs">
                    <span className="text-[var(--mute)]">
                      {curEntry.logicalDate
                        ? `📅 ${curEntry.logicalDate}（${curEntry.frozen ? '已定格' : '今日生长中'}）`
                        : '尚未破土（累计达 1k Token 自动点亮）'}
                    </span>
                    <b className="font-mono tabular-nums">{fmtTokens(curRec.tokens)}</b>
                  </div>
                ) : (
                  <>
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
                  </>
                )}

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
                  <label className="text-xs text-[var(--mute)]">专属彩蛋、网格与重置</label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => updateCurrentTile({ forceEgg: !curRec.forceEgg })}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ${curRec.forceEgg ? 'bg-amber-400 text-zinc-950' : 'bg-[var(--pill)] text-[var(--fg)]'}`}
                    >
                      ✨ {curRec.forceEgg ? '已亮彩蛋' : '预览彩蛋'}
                    </button>
                    <button
                      onClick={() => setShowGrid((g) => !g)}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ${showGrid ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--pill)] text-[var(--fg)]'}`}
                    >
                      📐 {showGrid ? '网格已开' : '网格已关'}
                    </button>
                    <button onClick={() => setRegrowKey((k) => k + 1)} className="cursor-pointer rounded-full bg-[var(--pill)] px-3 py-1.5 text-xs">重新长出</button>
                  </div>
                </div>

                {availableLandmarks.length > 0 && (() => {
                  const biomeLandmarks = availableLandmarks.filter((l) => l.medium === curState.medium);
                  const selectedLm = biomeLandmarks.find((l) => l.id === landmarkOverride) ?? null;
                  const stageLabels = selectedLm
                    ? selectedLm.stages.map((s) => `${['①', '②', '③', '④'][s.stage - 1]}${s.label}`)
                    : ['①雏形', '②成型', '③繁荣', '④奇观'];
                  const knownCats = new Set(['wonder', 'nature', 'sanctuary']);
                  const categoryGroups = [
                    { key: 'wonder', title: '🏛️ 奇观建筑', items: biomeLandmarks.filter((l) => l.category === 'wonder') },
                    { key: 'nature', title: '🌿 自然生态', items: biomeLandmarks.filter((l) => l.category === 'nature') },
                    { key: 'sanctuary', title: '🏮 聚落秘境', items: biomeLandmarks.filter((l) => l.category === 'sanctuary') },
                    { key: 'other', title: '✨ 其他奇观', items: biomeLandmarks.filter((l) => !knownCats.has(l.category)) },
                  ].filter((g) => g.items.length > 0);

                  return (
                    <div className="flex flex-col gap-2.5 border-t border-[var(--line)] pt-3">
                      <div className="flex items-center justify-between text-xs text-[var(--mute)]">
                        <span className="font-medium text-[var(--fg)]">🏛️ 地皮介质与奇观美术库</span>
                        <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg)]">
                          全库 {availableLandmarks.length} 套 · 当前 {biomeLandmarks.length} 套
                        </span>
                      </div>

                      {/* 1. 按 8 大地皮介质归类切换页签（沙盒模式下点击直接切介质并只展开对应奇观池） */}
                      {dataMode === 'sandbox' && (
                        <div className="grid grid-cols-4 gap-1">
                          {ALL_MEDIA.map((m) => {
                            const cnt = availableLandmarks.filter((l) => l.medium === m).length;
                            const active = curState.medium === m;
                            return (
                              <button
                                key={m}
                                onClick={() => {
                                  updateCurrentTile({ mediumOverride: m });
                                  setLandmarkOverride('auto');
                                }}
                                className={`cursor-pointer rounded-lg px-1.5 py-1 text-center text-[10px] font-medium transition-colors ${
                                  active
                                    ? 'bg-[var(--fg)] text-[var(--bg)] shadow-sm'
                                    : 'bg-[var(--pill)] text-[var(--mute)] hover:text-[var(--fg)]'
                                }`}
                                title={`${MEDIUM_REGISTRY[m].name}（已入池 ${cnt} 套奇观）`}
                              >
                                {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name}
                                <span className="ml-0.5 opacity-70">{cnt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* 2. 当前介质专属池模式切换 */}
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-medium text-[var(--mute)]">
                          {MEDIUM_REGISTRY[curState.medium].icon} {MEDIUM_REGISTRY[curState.medium].name}专属池
                        </span>
                        <div className="inline-flex rounded-full bg-[var(--pill)] p-0.5 text-[10px]">
                          <button
                            onClick={() => setLandmarkOverride('auto')}
                            className={`cursor-pointer rounded-full px-2 py-0.5 font-medium ${landmarkOverride === 'auto' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                          >
                            🎲 自动入池
                          </button>
                          <button
                            onClick={() => setLandmarkOverride('none')}
                            className={`cursor-pointer rounded-full px-2 py-0.5 font-medium ${landmarkOverride === 'none' ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                          >
                            纯程序化
                          </button>
                        </div>
                      </div>

                      {/* 3. 按类别归类展示当前介质奇观 */}
                      <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)]/50 p-2">
                        {categoryGroups.map((grp) => (
                          <div key={grp.key} className="flex flex-col gap-1">
                            <span className="text-[10px] font-medium text-[var(--mute)]">{grp.title}</span>
                            <div className="flex flex-wrap gap-1">
                              {grp.items.map((lm) => (
                                <button
                                  key={lm.id}
                                  onClick={() => setLandmarkOverride(lm.id)}
                                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    landmarkOverride === lm.id
                                      ? 'bg-amber-400 text-zinc-950 shadow-sm'
                                      : 'bg-[var(--pill)] text-[var(--fg)] hover:opacity-85'
                                  }`}
                                  title={lm.subtitle}
                                >
                                  {lm.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 4. 四阶段形态进化预览条 */}
                      <div className="flex flex-col gap-1">
                        {selectedLm && (
                          <span className="text-[10px] text-[var(--mute)]">进化路线：{selectedLm.subtitle}</span>
                        )}
                        <div className="inline-flex w-fit flex-wrap rounded-full bg-[var(--pill)] p-0.5 text-[11px]">
                          {([
                            [null, '跟随能量'],
                            [1, stageLabels[0]!],
                            [2, stageLabels[1]!],
                            [3, stageLabels[2]!],
                            [4, stageLabels[3]!],
                          ] as const).map(([st, label]) => (
                            <button
                              key={String(st)}
                              onClick={() => setLandmarkStageOverride(st)}
                              className={`cursor-pointer rounded-full px-2 py-0.5 ${landmarkStageOverride === st ? 'bg-[var(--card)] text-[var(--fg)] shadow-sm' : 'text-[var(--mute)]'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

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
                    ] as const).map(([mode, label]) => {
                      const disabled = mode === 'dive' && !canDiveHere;
                      return (
                        <button
                          key={String(mode)}
                          disabled={disabled}
                          title={disabled ? '当前地皮为固态岩层/高危地壳，禁止水下潜游' : undefined}
                          onClick={() => !disabled && setRobotPreview(mode)}
                          className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                            disabled
                              ? 'cursor-not-allowed border-[var(--line)]/50 bg-[var(--bg)]/40 text-[var(--mute)]/50 line-through'
                              : robotPreview === mode
                                ? 'cursor-pointer border-[var(--fg)] bg-[var(--fg)] font-medium text-[var(--bg)]'
                                : 'cursor-pointer border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:bg-[var(--pill)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </aside>
      )}

      {/* M5：30 天成长时间轴 + 24 小时作息热力图弹窗 */}
      <TimelineModal
        open={timelineOpen}
        planetName={planet.name}
        items={resolvedAll.map((r) => ({
          tileIndex: r.meta.index,
          revealOrder: r.meta.revealOrder,
          medium: r.st.medium,
          lit: r.lit,
          frozen: r.frozen,
          logicalDate: r.logicalDate,
          tokens: r.st.tokens,
          title: r.st.title,
          ambience: r.st.ambience,
          hourly: r.hourly,
        }))}
        onClose={() => setTimelineOpen(false)}
        onSelectTile={(idx) => openTile(idx)}
      />

      {/* M5：2.5D 可旋转亚克力星球封存展柜（使用 useMemo 稳定 planet 引用，60fps 绝不卡顿） */}
      <SealCeremonyModal
        open={sealOpen}
        planetNumber={viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1)}
        planet={syncedPlanet}
        runtimeTiles={runtimeTiles}
        litDays={resolvedAll.filter((r) => r.lit).length}
        totalTokens={resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0)}
        peakDayTokens={resolvedAll.reduce((mx, r) => (r.lit && r.st.tokens > mx ? r.st.tokens : mx), 0)}
        dominantAmbience={(() => {
          const counts: Record<AmbienceType, number> = { morning: 0, noon: 0, dusk: 0, night: 0 };
          for (const r of resolvedAll) {
            if (r.lit) counts[r.st.ambience] += r.st.tokens;
          }
          return (Object.entries(counts) as Array<[AmbienceType, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'noon';
        })()}
        mediumCounts={(() => {
          const map: Partial<Record<MediumType, number>> = {};
          for (const r of resolvedAll) {
            if (r.lit) map[r.st.medium] = (map[r.st.medium] ?? 0) + 1;
          }
          return map;
        })()}
        busy={syncBusy}
        isSandboxPreview={dataMode !== 'real' || viewingArchive !== null}
        onClose={() => setSealOpen(false)}
        onConfirmSeal={() => void handleConfirmSeal()}
      />

        {/* 底部极简操作提示（仅当侧边栏打开时居中显示；侧边栏收起时由左下角 C 端陪伴卡片替代） */}
        {view === 'tile' && curEntry.lit && curState.medium === 'coast' && (
          <button type="button" className="px-btn-deck absolute bottom-[19rem] left-4 z-20 min-h-10 cursor-pointer px-3 text-xs sm:bottom-24 sm:left-auto sm:right-4" onClick={() => dioramaRendererRef.current?.startFishing()}>
            让机器人去钓鱼
          </button>
        )}
        {!sidebarOpen && view !== 'galaxy' && (() => {
          const litDaysNow = resolvedAll.filter((r) => r.lit).length;
          if (publicDemo) {
            const surgeStage = surgeProgress?.tileIndex === selectedIdx ? surgeProgress.stage : 0;
            const currentStep = DEMO_GROWTH_STEPS[surgeStage - 1];
            return (
              <section aria-label="地皮成长演示" className="px-deck-panel pointer-events-auto absolute bottom-4 left-4 z-20 w-[328px] max-w-[calc(100%-2.5rem)] space-y-3 p-3 text-[#efe8d5]">
                <header className="flex items-center justify-between gap-2">
                  <h2 className="flex min-w-0 items-center gap-2 text-base">
                    <PixelIcon name="planet" size={18} className="text-[#e89b2d]" />
                    <span className="truncate">{viewingArchive?.planetName ?? planet.name}</span>
                  </h2>
                  <span className="shrink-0 text-xs text-[#c8d1e3]">{litDaysNow}/30 天</span>
                </header>
                <div className="px-deck-screen p-2">
                  <TileGrowthMeter tokens={curEntry.lit ? curEntry.st.tokens : 0} />
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs" role="status">
                    <span className="font-semibold">
                      {currentStep ? `S${surgeStage} · ${currentStep.name}` : '当前地皮'}
                    </span>
                    <span className="tabular-nums text-[#ffcb70]">
                      {curEntry.lit ? fmtTokens(curEntry.st.tokens) : '—'} <span className="text-[#c8d1e3]">模拟 Token</span>
                    </span>
                  </div>
                  <ol aria-label="成长阶段" className="tabular-nums mt-2 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                    {DEMO_GROWTH_STEPS.map(({ name }, index) => (
                      <li
                        key={name}
                        aria-current={surgeStage === index + 1 ? 'step' : undefined}
                        className={surgeStage >= index + 1
                          ? 'border border-[#ffcb70] bg-[#e89b2d] text-[#1f1712]'
                          : 'border border-[#41567d] bg-[#25324b] text-[#efe8d5]'}
                      >
                        S{index + 1}
                      </li>
                    ))}
                  </ol>
                </div>
                <button
                  type="button"
                  onClick={runTokenSurgeDemo}
                  disabled={surgeRunning}
                  className="px-btn-stamp flex min-h-10 w-full items-center justify-center gap-2 px-2 text-sm enabled:cursor-pointer disabled:opacity-80"
                >
                  <PixelIcon name="sprout" size={16} />
                  {surgeRunning ? '地皮生长中…' : surgeStage > 0 ? '再看一次成长' : '模拟地皮成长'}
                </button>
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <button
                    type="button"
                    className="px-btn-deck min-h-9 cursor-pointer px-2"
                    onClick={() => (view === 'tile' ? backToPlanet() : openTile(selectedIdx))}
                  >
                    {view === 'tile' ? '返回星球' : '查看地皮'}
                  </button>
                  {surgeStage === DEMO_GROWTH_STEPS.length ? (
                    <button type="button" className="px-btn-deck min-h-9 cursor-pointer px-2" onClick={() => setShareOpen(true)}>
                      <PixelIcon name="link" className="mr-1" />分享星球
                    </button>
                  ) : (
                    <Link href="/companion" className="px-btn-deck grid min-h-9 place-items-center px-2">查看桌宠</Link>
                  )}
                </div>
              </section>
            );
          }
          const totalTokNow = resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0);
          const peakTokNow = resolvedAll.reduce((mx, r) => (r.lit && r.st.tokens > mx ? r.st.tokens : mx), 0);
          const ep = generatePlanetEpilogue({
            planetNumber: viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1),
            planetSeed: activeSeed,
            planetName: viewingArchive ? viewingArchive.planetName : planet.name,
            theme: planet.theme,
            dominantAmbience: curEntry.st.ambience,
            litDays: litDaysNow,
            totalTokens: totalTokNow,
            peakDayTokens: peakTokNow,
          });
          return (
            <div className="pointer-events-auto absolute bottom-5 left-5 z-20 flex w-[328px] max-w-[88vw] flex-col gap-2.5 rounded-2xl border border-[var(--line)]/75 bg-[var(--card)]/85 p-4 shadow-lg backdrop-blur-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-500">
                      {curEntry.st.tier.code}
                    </span>
                    <h2 className="truncate text-sm font-bold text-[var(--fg)]">
                      {viewingArchive ? viewingArchive.planetName : planet.name}
                    </h2>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    {ep.headline}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--pill)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--fg)]">
                  {litDaysNow}/30 天
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                <span>
                  {dataMode === 'real' ? '今日' : '当前地皮'}{' '}
                  <strong className="font-mono text-[var(--fg)]">
                    {fmtTokens(dataMode === 'real' ? (realSnapshot?.todayTokens ?? curEntry.st.tokens) : curEntry.st.tokens)}
                  </strong>{' '}
                  Token
                </span>
                <span className="font-mono text-[10px]">
                  {dataMode === 'real' ? `距 04:00 定格 ${freezeCountdown}` : '创意沙盒'}
                </span>
              </div>

              <TileGrowthMeter tokens={curEntry.lit ? curEntry.st.tokens : 0} />

              <div className="flex items-center gap-1.5 pt-0.5 text-[11px]">
                <button
                  onClick={() => (view === 'tile' ? backToPlanet() : openTile(selectedIdx))}
                  className="flex-1 cursor-pointer rounded-xl bg-[var(--fg)] px-3 py-1.5 font-semibold text-[var(--bg)] shadow-sm transition hover:opacity-90"
                >
                  {view === 'tile' ? '🪐 返回星球总览' : '🧊 进入今日地皮'}
                </button>
                <button
                  onClick={() => setShareOpen(true)}
                  className="cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 font-medium text-[var(--fg)] transition hover:bg-[var(--pill)]"
                >
                  🔗 分享
                </button>
                {isDesktopApp ? (
                  <button
                    onClick={() => window.lingyuDesktop?.togglePet?.()}
                    className="cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 font-medium text-[var(--fg)] transition hover:bg-[var(--pill)]"
                  >
                    🫧 悬浮宠
                  </button>
                ) : (
                  <Link
                    href="/companion"
                    className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 font-medium text-[var(--fg)] transition hover:bg-[var(--pill)]"
                  >
                    🫧 桌宠
                  </Link>
                )}
              </div>
            </div>
          );
        })()}

      {/* v5：高清像素星球分享名片 + GitHub README 动态徽章弹窗 */}
      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        planetNumber={viewingArchive ? viewingArchive.planetNumber : (realSnapshot?.planetNumber ?? 1)}
        planetSeed={activeSeed}
        planetName={viewingArchive ? viewingArchive.planetName : planet.name}
        theme={planet.theme}
        litDays={resolvedAll.filter((r) => r.lit).length}
        todayTokens={dataMode === 'real' ? (realSnapshot?.todayTokens ?? curEntry.st.tokens) : curEntry.st.tokens}
        totalTokens={resolvedAll.reduce((acc, r) => acc + (r.lit ? r.st.tokens : 0), 0)}
        peakDayTokens={resolvedAll.reduce((mx, r) => (r.lit && r.st.tokens > mx ? r.st.tokens : mx), 0)}
        tierLabel={`${curEntry.st.tier.code} ${curEntry.st.tier.backendName}`}
        landmarkName={curEntry.st.title}
        medium={curEntry.st.medium}
        ambience={curEntry.st.ambience}
        litFlags={resolvedAll.map((r) => r.lit)}
        mediumCounts={(() => {
          const map: Partial<Record<MediumType, number>> = {};
          for (const r of resolvedAll) {
            if (r.lit) map[r.st.medium] = (map[r.st.medium] ?? 0) + 1;
          }
          return map;
        })()}
        hasManualEntries={
          viewingArchive ? Boolean(viewingArchive.hasManualEntries) : Boolean(realSnapshot?.hasManualEntries)
        }
        shareUrl={liveShareUrl}
        sourceCanvasRef={view === 'tile' ? tileCanvasRef : planetCanvasRef}
      />

      {latestFrozenRecapEntry && (
        <YesterdayRecapModal
          open={recapOpen}
          logicalDate={latestFrozenRecapEntry.logicalDate!}
          tileIndex={latestFrozenRecapEntry.meta.index}
          planetName={planet.name}
          tileState={latestFrozenRecapEntry.st}
          landmarkId={latestFrozenRecapEntry.landmarkId}
          onClose={() => setRecapOpen(false)}
          onInspectTile={() => openTile(latestFrozenRecapEntry.meta.index)}
          onOpenShare={() => setShareOpen(true)}
        />
      )}

      <AccountSwitcherModal
        open={accountModalOpen}
        accounts={accounts}
        activeAccountId={activeAccountId}
        busy={accountBusy}
        onClose={() => setAccountModalOpen(false)}
        onSwitch={handleSwitchAccount}
        onCreate={handleCreateAccount}
      />

      {/* v5：C 端新手隐私与采集引导弹窗 */}
      <OnboardingModal
        open={onboardingOpen}
        onClose={closeOnboarding}
        onStart={() => { closeOnboarding(); openTile(selectedIdx); }}
        publicDemo={publicDemo}
        desktop={isDesktopApp}
      />
    </main>
  );
}
