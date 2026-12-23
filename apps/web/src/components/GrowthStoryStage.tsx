'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  MAX_CAP_TOKENS,
  MIN_ACTIVE_TOKENS,
  resolveTileState,
  TILES_PER_PLANET,
} from '@lingyu/engine';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer, resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { computeAlignAngles, PLANET_H, PLANET_W, PlanetRenderer } from '@/renderer/planetRenderer';
import { PixelIcon } from './PixelIcons';

export type StoryAct = 0 | 1 | 2 | 3;
type ActPhase = 'ready' | 'playing' | 'done';

const STORY_PLANET = generatePlanet('LINGYU-FIRST-LIGHT', { themeOverride: 'archipelago' });
const FIRST_TILE = STORY_PLANET.tiles.find((tile) => tile.revealOrder === 0)!;
const FIRST_BLUEPRINT = buildTileBlueprint('AUDIT-COAST-coral-lighthouse-S4', FIRST_TILE.medium);
const HERO_LANDMARK = 'coral-lighthouse';

const GROWTH_TOKENS = [MIN_ACTIVE_TOKENS, 60_000, 800_000, MAX_CAP_TOKENS] as const;
const GROWTH_LABELS = ['S1 · 1k 破土', 'S2 · 60k 生长', 'S3 · 800k 成形', 'S4 · 6M 满阶'] as const;

interface ActMeta {
  short: string;
  shot: string;
  title: string;
  readyDetail: string;
  doneDetail: string;
  triggerLabel: string;
  nextLabel: string;
  canvasHint: string;
  videoSrc?: string;
  readyPoster: string;
  donePoster: string;
}

const ACTS: readonly ActMeta[] = [
  {
    short: '凝滴',
    shot: '第一幕 · 落入微光',
    title: '每次写下的代码，都会化作微光落进土地',
    readyDetail: '你与 AI 的每一次协作，都会凝成一滴星光。点击画面中的水滴，点亮今天的土地——仅统计有效用量，绝不读取代码原文。',
    doneDetail: '满 1,000 有效 Token，今天的地皮便会悄悄破土，最初的轮廓在眼前苏醒。',
    triggerLabel: '点亮第一滴微光',
    nextLabel: '下一步：看它长大',
    canvasHint: '点击水滴，点亮地皮',
    videoSrc: '/assets/story/act1-drop.mp4',
    readyPoster: '/assets/story/act1-poster.jpg',
    donePoster: '/assets/story/act2-poster.png',
  },
  {
    short: '生长',
    shot: '第二幕 · 原位生长',
    title: '持续编码，奇观会在原地向上生长',
    readyDetail: '同一天内产生的有效用量，都会不断滋养今天这块地皮。点击继续注入能量，看它从最初的雏形长成完整奇观。',
    doneDetail: '珊瑚白崖灯塔已长至满阶。今天的每一分专注，都会完整沉淀在这块专属土地上。',
    triggerLabel: '继续滋养地皮',
    nextLabel: '下一步：汇聚成星',
    canvasHint: '点击注入能量',
    videoSrc: '/assets/story/act2-grow.mp4',
    readyPoster: '/assets/story/act2-poster.png',
    donePoster: '/assets/story/act3-poster.png',
  },
  {
    short: '成星',
    shot: '第三幕 · 汇拢成星',
    title: '30 个写码的日子，汇成一颗专属星球',
    readyDetail: '每天凌晨 04:00 定格当日记忆。点击拉远视角，看 30 块不同地貌的土地彼此靠拢，拼成只属于你的像素星球。',
    doneDetail: '30 块地皮合拢成星，它将被正式封存并归档进你的个人星系，随后开启下一颗新星的旅程。',
    triggerLabel: '汇拢 30 块地皮',
    nextLabel: '下一步：启程领养',
    canvasHint: '点击汇拢成星',
    videoSrc: '/assets/story/act3-planet.mp4',
    readyPoster: '/assets/story/act3-poster.png',
    donePoster: '/assets/story/act4-poster.png',
  },
  {
    short: '启程',
    shot: '第四幕 · 唤醒新星',
    title: '现在，轮到你开启第一颗星球',
    readyDetail: '属于你的专属星球正在星海深处等待唤醒。点击下方按钮，降落到你的第一块土地，开始记录这段写码旅程。',
    doneDetail: '第一块土地已就绪。日常写代码时，有效用量会自动汇聚于此，次日凌晨 04:00 定格并开启下一块。',
    triggerLabel: '开启我的第一颗星球',
    nextLabel: '进入领养仪式',
    canvasHint: '点击开启我的第一颗星球',
    readyPoster: '/assets/story/act4-poster.png',
    donePoster: '/assets/story/act2-poster.png',
  },
];

const FX_W = 396;
const FX_H = 308;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export interface GrowthStoryStageProps {
  /** 'pre-auth' 用于注册前首屏（暖米白+深靛蓝），'modal' 用于进入后/工作台弹窗（深靛蓝观星机） */
  variant: 'pre-auth' | 'modal';
  /** 完结时主按钮文案，如「开始养成 · 邮箱注册」或「开始种下第一块地皮」 */
  finishLabel: string;
  /** 完成全部四幕后点击主按钮 */
  onFinish: () => void;
  /** 点击「跳过引导」 */
  onSkip: () => void;
  /** 可选：第四幕下方针对当前运行环境的补充说明 */
  dailyModeNote?: string;
  /** 可选：每次进入时重置到第一幕 */
  resetKey?: number;
}

export function GrowthStoryStage({
  variant,
  finishLabel,
  onFinish,
  onSkip,
  dailyModeNote,
  resetKey = 0,
}: GrowthStoryStageProps) {
  const [act, setAct] = useState<StoryAct>(0);
  const [phase, setPhase] = useState<ActPhase>('ready');
  const [growthStage, setGrowthStage] = useState<0 | 1 | 2 | 3>(0);
  const [litCount, setLitCount] = useState<number>(0);
  const [act4Landed, setAct4Landed] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const videoRefs = useRef<(HTMLVideoElement | null)[]>([null, null, null]);
  const planetCanvasRef = useRef<HTMLCanvasElement>(null);
  const landingDioramaRef = useRef<HTMLCanvasElement>(null);
  const diveFxCanvasRef = useRef<HTMLCanvasElement>(null);

  const actRef = useRef<StoryAct>(act);
  const phaseRef = useRef<ActPhase>(phase);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const diveStartRef = useRef<number>(0);
  const diveStartRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotXRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetX);

  actRef.current = act;
  phaseRef.current = phase;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const pauseAllVideos = useCallback(() => {
    videoRefs.current.forEach((v) => {
      if (!v) return;
      v.pause();
      try {
        v.currentTime = 0;
      } catch {
        // ignore seek error before metadata loads
      }
    });
  }, []);

  const resetAct4Layers = useCallback((landed: boolean) => {
    if (planetCanvasRef.current) {
      planetCanvasRef.current.style.opacity = landed ? '0' : '1';
      planetCanvasRef.current.style.transform = landed ? 'scale(3.8)' : 'scale(1)';
    }
    if (landingDioramaRef.current) {
      landingDioramaRef.current.style.opacity = landed ? '1' : '0';
      landingDioramaRef.current.style.transform = landed ? 'scale(1)' : 'scale(0.36)';
    }
  }, []);

  const enterAct = useCallback(
    (nextAct: StoryAct, autoPlay = false) => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      pauseAllVideos();
      setAct(nextAct);
      setAct4Landed(false);
      if (nextAct === 0) {
        setPhase('ready');
        setGrowthStage(0);
        setLitCount(0);
      } else if (nextAct === 1) {
        setPhase('ready');
        setGrowthStage(0);
        setLitCount(1);
      } else if (nextAct === 2) {
        setPhase('ready');
        setGrowthStage(3);
        setLitCount(1);
      } else {
        setPhase('ready');
        setGrowthStage(0);
        setLitCount(TILES_PER_PLANET);
        resetAct4Layers(false);
      }

      if (autoPlay && nextAct < 3) {
        const video = videoRefs.current[nextAct];
        if (video) {
          phaseRef.current = 'playing';
          setPhase('playing');
          try {
            video.currentTime = 0;
          } catch {
            // ignore
          }
          const p = video.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              phaseRef.current = 'ready';
              setPhase('ready');
            });
          }
        }
      }
    },
    [pauseAllVideos, resetAct4Layers],
  );

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    enterAct(0);
  }, [resetKey, enterAct]);

  const finishCurrentAct = useCallback(
    (finishedAct: StoryAct) => {
      if (finishedAct === 0) {
        setLitCount(1);
        setGrowthStage(0);
      } else if (finishedAct === 1) {
        setLitCount(1);
        setGrowthStage(3);
      } else if (finishedAct === 2) {
        setLitCount(TILES_PER_PLANET);
        setGrowthStage(3);
      } else {
        setLitCount(0);
        setGrowthStage(0);
        setAct4Landed(true);
        resetAct4Layers(true);
      }
      phaseRef.current = 'done';
      setPhase('done');

      // 前三幕播完后自动连贯切入下一幕（第 1→2→3 幕自动续播，第 3→4 幕停在启程等待玩家点击）
      if (!reducedMotion && finishedAct < 3) {
        if (autoAdvanceTimerRef.current !== null) {
          window.clearTimeout(autoAdvanceTimerRef.current);
        }
        const nextAct = (finishedAct + 1) as StoryAct;
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          enterAct(nextAct, nextAct < 3);
        }, 650);
      }
    },
    [enterAct, reducedMotion, resetAct4Layers],
  );

  const triggerActInteraction = useCallback(() => {
    if (phase === 'playing') return;

    if (act === 3) {
      if (phase === 'done') {
        onFinish();
        return;
      }
      if (reducedMotion) {
        finishCurrentAct(3);
        return;
      }
      diveStartRef.current = performance.now();
      diveStartRotYRef.current = planetRotYRef.current;
      phaseRef.current = 'playing';
      setPhase('playing');
      return;
    }

    if (phase === 'done') {
      enterAct((act + 1) as StoryAct);
      return;
    }

    if (reducedMotion) {
      finishCurrentAct(act);
      return;
    }

    const video = videoRefs.current[act];
    if (!video) {
      finishCurrentAct(act);
      return;
    }

    phaseRef.current = 'playing';
    setPhase('playing');
    try {
      video.currentTime = 0;
    } catch {
      // ignore
    }
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        finishCurrentAct(act);
      });
    }
  }, [act, phase, reducedMotion, enterAct, finishCurrentAct, onFinish]);

  const handleVideoTimeUpdate = useCallback((videoAct: 0 | 1 | 2, video: HTMLVideoElement) => {
    if (!video.duration || !Number.isFinite(video.duration)) return;
    const progress = Math.max(0, Math.min(1, video.currentTime / video.duration));

    if (videoAct === 0) {
      if (progress >= 0.55) {
        setLitCount(1);
        setGrowthStage(0);
      }
    } else if (videoAct === 1) {
      const stage = Math.min(3, Math.floor(progress * 4)) as 0 | 1 | 2 | 3;
      setGrowthStage(stage);
      setLitCount(1);
    } else if (videoAct === 2) {
      const lit = Math.max(1, Math.min(TILES_PER_PLANET, Math.round(1 + progress * (TILES_PER_PLANET - 1))));
      setLitCount(lit);
    }
  }, []);

  // 第四幕：完整 30/30 星球 → 逐块退化归零成光秃秃初始星球 → 谷歌地图式俯冲放大切入第 1 块空白地皮
  useEffect(() => {
    if (act !== 3) return;
    const planetCanvas = planetCanvasRef.current;
    const dioramaCanvas = landingDioramaRef.current;
    const fxCanvas = diveFxCanvasRef.current;
    const planetCtx = planetCanvas?.getContext('2d');
    const dioramaCtx = dioramaCanvas?.getContext('2d');
    const fxCtx = fxCanvas?.getContext('2d');
    if (!planetCanvas || !dioramaCanvas || !fxCanvas || !planetCtx || !dioramaCtx || !fxCtx) return;

    const planetImage = planetCtx.createImageData(PLANET_W, PLANET_H);
    const planetRenderer = new PlanetRenderer();

    const dioramaImage = dioramaCtx.createImageData(DIORAMA_W, DIORAMA_H);
    const dioramaRenderer = new DioramaRenderer();
    dioramaRenderer.setShowGrid(false);
    dioramaRenderer.setHideRobot(true);
    dioramaRenderer.loadState(resolveTileState(FIRST_BLUEPRINT, MIN_ACTIVE_TOKENS, 1, 'noon'));

    const precomputed = STORY_PLANET.tiles.map((tile) => {
      const tokens = tile.index === FIRST_TILE.index ? MAX_CAP_TOKENS : 35_000 + tile.revealOrder * 20_000;
      const blueprint = tile.index === FIRST_TILE.index ? FIRST_BLUEPRINT : buildTileBlueprint(tile.seed, tile.medium);
      const state = resolveTileState(blueprint, tokens, tile.revealOrder + 1, 'noon');
      return { tile, state };
    });

    let cachedVisuals = precomputed.map(({ tile, state }) => ({
      tile,
      state,
      visual: resolvePlanetTileVisual(state, {
        persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
      }),
    }));

    const unsub = landmarkStore.subscribe(() => {
      cachedVisuals = precomputed.map(({ tile, state }) => ({
        tile,
        state,
        visual: resolvePlanetTileVisual(state, {
          persistedLandmarkId: tile.index === FIRST_TILE.index ? HERO_LANDMARK : null,
        }),
      }));
    });
    void landmarkStore.ensureRegistry();

    let raf = 0;
    let lastFrameMs = 0;
    let lastLitReported = TILES_PER_PLANET;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastFrameMs < 40) return; // ~25fps 丝滑低功耗
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;

      const tSec = now / 1000;
      const curPhase = phaseRef.current;

      let currentLit = curPhase === 'ready' ? TILES_PER_PLANET : 0;
      let planetScale = 1;
      let planetOpacity = 1;
      let dioramaScale = 0.36;
      let dioramaOpacity = 0;
      let highlightFirstTile = false;
      let zoomProgress = 0;

      if (curPhase === 'ready') {
        if (!reducedMotion) {
          planetRotYRef.current += dt * 0.28;
        }
        currentLit = TILES_PER_PLANET;
      } else if (curPhase === 'playing') {
        const elapsed = (now - diveStartRef.current) / 1000;
        const align = computeAlignAngles(FIRST_TILE.center, diveStartRotYRef.current);

        // 0.0 - 1.25s: 30 块成熟地皮逐块退化归零，同时镜头平滑转正对准第 1 块地皮
        if (elapsed < 1.25) {
          const p = Math.min(1, elapsed / 1.25);
          const eased = 1 - Math.pow(1 - p, 2);
          currentLit = Math.max(0, Math.round(TILES_PER_PLANET * (1 - p)));
          planetRotYRef.current = lerp(diveStartRotYRef.current, align.targetY, eased);
          planetRotXRef.current = lerp(planetRotXRef.current, align.targetX, Math.min(1, dt * 6));
          highlightFirstTile = p > 0.65;
        } else if (elapsed < 1.6) {
          // 1.25 - 1.60s: 停在光秃秃的 0/30 初始星球，高亮锁定第 1 块地皮
          currentLit = 0;
          planetRotYRef.current = align.targetY;
          planetRotXRef.current = align.targetX;
          highlightFirstTile = true;
        } else {
          // 1.60 - 2.75s: 谷歌地图式俯冲放大，从初始星球无缝切入第 1 块待点亮地皮
          currentLit = 0;
          highlightFirstTile = true;
          planetRotYRef.current = align.targetY;
          planetRotXRef.current = align.targetX;
          zoomProgress = Math.min(1, (elapsed - 1.6) / 1.15);
          const easeInOut =
            zoomProgress < 0.5
              ? 4 * zoomProgress * zoomProgress * zoomProgress
              : 1 - Math.pow(-2 * zoomProgress + 2, 3) / 2;
          planetScale = 1 + easeInOut * 3.1;
          planetOpacity = Math.max(0, 1 - Math.max(0, (zoomProgress - 0.35) / 0.5));
          dioramaScale = 0.36 + easeInOut * 0.64;
          dioramaOpacity = Math.max(0, Math.min(1, (zoomProgress - 0.25) / 0.55));

          if (elapsed >= 2.8) {
            setLitCount(0);
            setAct4Landed(true);
            phaseRef.current = 'done';
            setPhase('done');
          }
        }

        if (currentLit !== lastLitReported) {
          lastLitReported = currentLit;
          setLitCount(currentLit);
        }
      } else {
        // done: 已俯冲降落到第 1 块初始空白地皮
        currentLit = 0;
        planetOpacity = 0;
        planetScale = 3.8;
        dioramaOpacity = 1;
        dioramaScale = 1;
      }

      planetCanvas.style.opacity = String(planetOpacity);
      planetCanvas.style.transform = `scale(${planetScale})`;
      dioramaCanvas.style.opacity = String(dioramaOpacity);
      dioramaCanvas.style.transform = `scale(${dioramaScale})`;

      if (planetOpacity > 0.01) {
        const runtime = cachedVisuals.map(({ tile, state, visual }) => {
          const isLit = tile.revealOrder < currentLit;
          return {
            index: tile.index,
            lit: isLit,
            tokens: isLit ? state.tokens : 0,
            heroSpecies: state.activeSlots[0]?.species ?? 'tree',
            phase: tile.index * 0.7,
            thumb: visual.thumb,
            miniature: visual.miniature,
            landmarks: visual.glowAnchors,
          };
        });
        planetRenderer.renderFrame(
          planetCtx,
          planetImage,
          STORY_PLANET,
          runtime,
          planetRotYRef.current,
          planetRotXRef.current,
          highlightFirstTile ? FIRST_TILE.index : -1,
          -1,
          currentLit >= TILES_PER_PLANET,
          tSec,
          true,
        );
      }

      if (dioramaOpacity > 0.01) {
        dioramaRenderer.renderFrame(dioramaCtx, dioramaImage, tSec, dt, 'calm', 1);
      }

      // 顶层像素定位准星 / 俯冲速度线 / 降落等待星尘
      fxCtx.clearRect(0, 0, FX_W, FX_H);
      fxCtx.imageSmoothingEnabled = false;
      const cx = FX_W / 2;
      const cy = FX_H / 2;

      if (curPhase === 'playing' && highlightFirstTile && zoomProgress === 0) {
        // 地图目标地皮锁定框 [ ]
        const box = 26 + (Math.floor(tSec * 8) % 2 === 0 ? 2 : 0);
        fxCtx.fillStyle = '#ffdb92';
        fxCtx.fillRect(cx - box, cy - box, 8, 2);
        fxCtx.fillRect(cx - box, cy - box, 2, 8);
        fxCtx.fillRect(cx + box - 8, cy - box, 8, 2);
        fxCtx.fillRect(cx + box - 2, cy - box, 2, 8);
        fxCtx.fillRect(cx - box, cy + box - 2, 8, 2);
        fxCtx.fillRect(cx - box, cy + box - 8, 2, 8);
        fxCtx.fillRect(cx + box - 8, cy + box - 2, 8, 2);
        fxCtx.fillRect(cx + box - 2, cy + box - 8, 2, 8);
      } else if (curPhase === 'playing' && zoomProgress > 0 && zoomProgress < 0.9) {
        // 俯冲像素径向速度线
        const alpha = Math.sin(zoomProgress * Math.PI) * 0.75;
        fxCtx.save();
        fxCtx.globalAlpha = alpha;
        fxCtx.fillStyle = '#9beaff';
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const r1 = 42 + zoomProgress * 90;
          const r2 = r1 + 18;
          fxCtx.fillRect(Math.round(cx + Math.cos(a) * r1), Math.round(cy + Math.sin(a) * r1), 3, 3);
          fxCtx.fillRect(Math.round(cx + Math.cos(a) * r2), Math.round(cy + Math.sin(a) * r2), 2, 2);
        }
        fxCtx.restore();
      } else if (curPhase === 'done') {
        // 降落后初始第 1 块地皮上方的柔和等待点亮星标
        const pulse = Math.floor(tSec * 2.5) % 2 === 0;
        fxCtx.fillStyle = pulse ? '#ffdb92' : '#9beaff';
        const y = 112 + (pulse ? 2 : 0);
        fxCtx.fillRect(cx - 1, y, 2, 7);
        fxCtx.fillRect(cx - 4, y + 4, 8, 2);
        fxCtx.fillRect(cx - 2, y + 6, 4, 2);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      unsub();
      cancelAnimationFrame(raf);
      dioramaRenderer.dispose();
    };
  }, [act, reducedMotion]);

  const meta = ACTS[act]!;
  const isPreAuth = variant === 'pre-auth';
  const activeDetail = phase === 'done' ? meta.doneDetail : meta.readyDetail;

  const primaryAction = () => {
    if (act === 3) {
      if (phase === 'ready') {
        triggerActInteraction();
      } else if (phase === 'done') {
        onFinish();
      }
      return;
    }
    if (phase === 'ready') {
      triggerActInteraction();
      return;
    }
    if (phase === 'done') {
      enterAct((act + 1) as StoryAct);
    }
  };

  const primaryButtonText =
    phase === 'playing'
      ? act === 3
        ? '正在唤醒你的第一颗星球…'
        : '短片播放中…'
      : phase === 'ready'
        ? meta.triggerLabel
        : act === 3
          ? finishLabel
          : meta.nextLabel;

  return (
    <section
      className={
        isPreAuth
          ? 'grid border-2 border-[#423a50] bg-[#fbf6e8] shadow-[4px_4px_0_#c8bda9] md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
          : 'grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
      }
    >
      {/* 左侧 / 上方：像素电影剧场舞台 */}
      <div
        className={
          isPreAuth
            ? 'min-w-0 bg-[#1b2238] p-3 text-[#eee5f0] md:p-5'
            : 'px-deck-screen min-w-0 p-3 text-[#eee5f0]'
        }
      >
        <figure className="relative m-0 overflow-hidden border-2 border-[#6a789e] bg-[#12182b]">
          {/* 顶部镜头铭牌 */}
          <figcaption className="flex items-center justify-between gap-2 border-b border-[#3a476b] bg-[#161e34] px-3 py-1.5 text-xs">
            <span className="font-pixel text-[#ffdb92]">{meta.shot}</span>
            {act === 3 && act4Landed && <span className="text-[#b8c4e0]">你的第 1 块初始地皮</span>}
          </figcaption>

          {/* 可交互舞台（4:3，与短片及地皮完美贴合） */}
          <button
            type="button"
            onClick={triggerActInteraction}
            disabled={phase === 'playing'}
            aria-label={meta.canvasHint}
            className="group relative block aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#12182b] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ffdb92] disabled:cursor-default"
          >
            {/* 预加载全部 3 段可灵像素短片，保证点击瞬间零缓冲开播 */}
            {([0, 1, 2] as const).map((idx) => {
              const item = ACTS[idx]!;
              const isCurrent = act === idx;
              const showVideo = isCurrent && (phase === 'playing' || (phase === 'done' && !reducedMotion));
              return (
                <video
                  key={item.videoSrc}
                  ref={(el) => {
                    videoRefs.current[idx] = el;
                  }}
                  src={item.videoSrc}
                  poster={item.readyPoster}
                  muted
                  playsInline
                  preload="auto"
                  onTimeUpdate={(e) => handleVideoTimeUpdate(idx, e.currentTarget)}
                  onEnded={() => finishCurrentAct(idx)}
                  aria-hidden={!showVideo}
                  className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.18] object-cover transition-opacity duration-150 ${
                    showVideo ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              );
            })}

            {/* 第 1~3 幕：ready 静态首帧 / reducedMotion 尾帧 */}
            {act < 3 && (phase === 'ready' || (phase === 'done' && reducedMotion)) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={phase === 'done' ? meta.donePoster : meta.readyPoster}
                alt={meta.title}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            )}

            {/* 第 4 幕：完整星球退化归零 → 谷歌地图式俯冲切入初始第 1 块地皮 */}
            {act === 3 && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-45"
                  style={{
                    backgroundImage: 'radial-gradient(rgba(168, 210, 255, 0.32) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                  }}
                />
                {/* 俯冲落点：初始待点亮第 1 块地皮（带柔和暗态等待点亮滤镜） */}
                <canvas
                  ref={landingDioramaRef}
                  width={DIORAMA_W}
                  height={DIORAMA_H}
                  style={{ opacity: 0, transform: 'scale(0.36)', filter: 'brightness(0.68) saturate(0.72)' }}
                  className="pixel-canvas pointer-events-none absolute inset-0 h-full w-full object-contain"
                  aria-hidden="true"
                />
                {/* 完整 30/30 → 0/30 退化并俯冲放大的 3D 星球 */}
                <canvas
                  ref={planetCanvasRef}
                  width={PLANET_W}
                  height={PLANET_H}
                  style={{ opacity: 1, transform: 'scale(1)' }}
                  className="pixel-canvas pointer-events-none absolute inset-0 m-auto h-[92%] w-auto object-contain"
                  aria-hidden="true"
                />
                {/* 地图锁定框与俯冲像素速度线 */}
                <canvas
                  ref={diveFxCanvasRef}
                  width={FX_W}
                  height={FX_H}
                  className="pixel-canvas pointer-events-none absolute inset-0 h-full w-full object-contain"
                  aria-hidden="true"
                />
              </>
            )}

            {/* 舞台内脉冲交互提示胶囊（ready 状态邀请用户点击参与） */}
            {phase === 'ready' && (
              <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap border-2 border-[#ffdb92] bg-[#141c33]/92 px-3.5 py-1.5 text-xs font-semibold text-[#ffdb92] shadow-[2px_2px_0_#090d16] transition group-hover:bg-[#1f2c4f]">
                {meta.canvasHint}
              </span>
            )}
          </button>
        </figure>

        {/* 舞台底部状态栏：近景显示成长阶，远景显示 30 格成星/归零阵列 */}
        <div className="mt-3 border-t border-[#4b587d] pt-2.5 text-xs">
          {act <= 1 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#d8e0f5]">
                  {litCount === 0
                    ? '滨海地皮 · 等待第一滴 Token'
                    : `滨海 · 珊瑚白崖灯塔（${GROWTH_LABELS[growthStage]}）`}
                </span>
                <strong className="tabular-nums text-[#ffdb92]">
                  {litCount === 0 ? '0 Token' : GROWTH_TOKENS[growthStage]!.toLocaleString()}
                </strong>
              </div>
              <div aria-hidden="true" className="grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((stageIdx) => {
                  const active = litCount > 0 && stageIdx <= growthStage;
                  return (
                    <span
                      key={stageIdx}
                      className={`h-2 border border-[#0b1020] ${active ? 'bg-[#ffdb92]' : 'bg-[#36415e]'}`}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#d8e0f5]">
                  {act === 3 && act4Landed
                    ? '你的第 1 块地皮 · 等待第一滴真实 Token'
                    : act === 3 && litCount === 0
                      ? '新星已唤醒 · 正在进入你的第一块土地'
                      : litCount >= TILES_PER_PLANET
                        ? '本月星球 · 30 块成熟示例'
                        : '新星唤醒中 · 即将进入首块地皮'}
                </span>
                <strong className="tabular-nums text-[#ffdb92]">
                  {litCount} / {TILES_PER_PLANET} 块
                </strong>
              </div>
              <div aria-hidden="true" className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[2px]">
                {Array.from({ length: TILES_PER_PLANET }, (_, i) => (
                  <span key={i} className={`h-2 ${i < litCount ? 'bg-[#ffdb92]' : 'bg-[#36415e]'}`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 右侧 / 下方：4 幕剧情控制与互动引导 */}
      <div
        className={
          isPreAuth
            ? 'flex min-w-0 flex-col justify-between border-t-2 border-[#423a50] p-5 sm:p-7 md:border-l-2 md:border-t-0'
            : 'flex min-w-0 flex-col justify-between p-1 sm:p-2'
        }
      >
        <div>
          {/* 4 幕胶囊导航 */}
          <nav aria-label="引导剧情幕次" className="mb-4 grid grid-cols-4 gap-1.5">
            {ACTS.map((item, idx) => {
              const current = idx === act;
              const visited = idx < act;
              return (
                <button
                  key={item.short}
                  type="button"
                  aria-current={current ? 'step' : undefined}
                  onClick={() => enterAct(idx as StoryAct)}
                  className={
                    isPreAuth
                      ? `min-h-10 cursor-pointer border-b-2 text-xs transition ${
                          current
                            ? 'border-[#423a50] font-bold text-[#241f2e]'
                            : visited
                              ? 'border-[#b99b5d] text-[#514369]'
                              : 'border-[#ded2dc] text-[#786f82]'
                        }`
                      : `px-btn-deck min-h-9 cursor-pointer px-1 text-xs ${
                          current
                            ? 'border-[#ffdb92] text-[#ffdb92]'
                            : visited
                              ? 'text-[#cde7ff]'
                              : 'text-[#9aa6c4]'
                        }`
                  }
                >
                  {idx + 1}. {item.short}
                </button>
              );
            })}
          </nav>

          {/* 当前幕标题与说明 */}
          <div aria-live="polite" className="space-y-3">
            <h2
              className={
                isPreAuth
                  ? 'flex items-center gap-2 text-xl font-bold leading-snug text-[#241f2e] md:text-2xl'
                  : 'flex items-center gap-2 text-lg font-bold leading-snug text-[#efe8d5] md:text-xl'
              }
            >
              <PixelIcon name={act === 0 ? 'tile' : act === 1 ? 'sprout' : act === 2 ? 'planet' : 'moon'} size={20} />
              <span>{meta.title}</span>
            </h2>
            <p
              className={
                isPreAuth
                  ? 'text-sm leading-6 text-[#595062]'
                  : 'text-sm leading-6 text-[#d4dcf0]'
              }
            >
              {activeDetail}
            </p>

            {/* 第四幕降落后：日常三步接收条 */}
            {act === 3 && phase === 'done' && (
              <div
                className={
                  isPreAuth
                    ? 'space-y-1.5 border-2 border-[#423a50] bg-[#f4efe1] p-3 text-xs leading-5 text-[#372f42]'
                    : 'px-deck-screen space-y-1.5 p-3 text-xs leading-5 text-[#dce4f7]'
                }
              >
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>1. 本机读取：</strong>
                  自动扫描 Claude Code / Codex 日志，只汇总有效 Token，不上传代码。
                </p>
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>2. 自动滴灌：</strong>
                  {dailyModeNote ?? '桌面端每 3 分钟静默同步，本地 Web 也可随时点「刷新同步」。'}
                </p>
                <p>
                  <strong className={isPreAuth ? 'text-[#241f2e]' : 'text-[#ffdb92]'}>3. 04:00 定格：</strong>
                  每日凌晨 04:00 定格昨日地皮并开启今天的新地块，集满 30 块封存成星。
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 底部操作区：主按钮 + 重看 / 跳过引导 */}
        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={phase === 'playing'}
            onClick={primaryAction}
            className={
              isPreAuth
                ? 'min-h-11 w-full cursor-pointer border-2 border-[#423a50] bg-[#eecc83] px-4 py-2 text-sm font-bold text-[#241f2e] shadow-[3px_3px_0_#423a50] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-default disabled:opacity-70'
                : 'px-btn-stamp min-h-11 w-full cursor-pointer px-4 py-2 text-sm font-bold disabled:cursor-default disabled:opacity-70'
            }
          >
            {primaryButtonText}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              {act > 0 && (
                <button
                  type="button"
                  onClick={() => enterAct((act - 1) as StoryAct)}
                  className={
                    isPreAuth
                      ? 'min-h-9 cursor-pointer font-semibold text-[#514369] underline underline-offset-4'
                      : 'min-h-9 cursor-pointer font-semibold text-[#b8c6e8] underline underline-offset-4'
                  }
                >
                  上一幕
                </button>
              )}
              <button
                type="button"
                onClick={() => enterAct(0)}
                className={
                  isPreAuth
                    ? 'min-h-9 cursor-pointer font-semibold text-[#514369] underline underline-offset-4'
                    : 'min-h-9 cursor-pointer font-semibold text-[#b8c6e8] underline underline-offset-4'
                }
              >
                从头观看引导
              </button>
            </div>
            <button
              type="button"
              onClick={onSkip}
              className={
                isPreAuth
                  ? 'min-h-9 cursor-pointer font-semibold text-[#6b5e7a] underline underline-offset-4'
                  : 'min-h-9 cursor-pointer font-semibold text-[#9aa8c7] underline underline-offset-4'
              }
            >
              跳过引导
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
