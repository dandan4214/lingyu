'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTileBlueprint,
  generatePlanet,
  MAX_CAP_TOKENS,
  resolveTileState,
  TILES_PER_PLANET,
} from '@lingyu/engine';
import { resolvePlanetTileVisual } from '@/renderer/dioramaRenderer';
import { landmarkStore } from '@/renderer/landmarkLibrary';
import { computeAlignAngles, PLANET_H, PLANET_W, PlanetRenderer } from '@/renderer/planetRenderer';
import {
  ACT4_DIVE_DURATION_MS,
  INITIAL_STORY_STATE,
  reduceStoryState,
  STORY_ACTS,
  type StoryAct,
  type StoryState,
} from '@/lib/growthStory';

export type { StoryAct };

const STORY_PLANET = generatePlanet('LINGYU-FIRST-LIGHT', { themeOverride: 'archipelago' });
const FIRST_TILE = STORY_PLANET.tiles.find((tile) => tile.revealOrder === 0)!;
const FIRST_BLUEPRINT = buildTileBlueprint('AUDIT-COAST-coral-lighthouse-S4', FIRST_TILE.medium);
const HERO_LANDMARK = 'coral-lighthouse';

const FX_W = 400;
const FX_H = 300;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface GrowthStoryStageProps {
  /** 'pre-auth' 用于注册前首屏，'modal' 用于工作台内引导 */
  variant: 'pre-auth' | 'modal';
  /** 完成全部四幕（第 4 幕点击星球俯冲结束）后进入下一步 */
  onFinish: () => void;
  /** 点击右上角「跳过」或按 Escape */
  onSkip: () => void;
  /** 可选：pre-auth 模式下右上角并列极低调「已有账号」入口 */
  onLogin?: () => void;
  /** 可选：每次重新打开时重置到第一幕 */
  resetKey?: number;
  /** 兼容旧调用方保留（当前精简版不再展示多余按钮或说明） */
  finishLabel?: string;
  dailyModeNote?: string;
}

export function GrowthStoryStage({
  variant,
  onFinish,
  onSkip,
  onLogin,
  resetKey = 0,
}: GrowthStoryStageProps) {
  const [story, setStory] = useState<StoryState>(INITIAL_STORY_STATE);
  const [reducedMotion, setReducedMotion] = useState(false);

  const videoRefs = useRef<(HTMLVideoElement | null)[]>([null, null, null]);
  const planetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const storyRef = useRef<StoryState>(story);
  const diveStartRef = useRef<number>(0);
  const diveStartRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotYRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetY);
  const planetRotXRef = useRef<number>(computeAlignAngles(FIRST_TILE.center, 0).targetX);
  const finishTriggeredRef = useRef<boolean>(false);

  storyRef.current = story;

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

  // 组件卸载时彻底暂停视频释放解码资源
  useEffect(() => {
    return () => {
      pauseAllVideos();
    };
  }, [pauseAllVideos]);

  // resetKey 变化时回到第 1 幕待机态
  useEffect(() => {
    pauseAllVideos();
    finishTriggeredRef.current = false;
    setStory(INITIAL_STORY_STATE);
  }, [resetKey, pauseAllVideos]);

  // 第 4 幕俯冲完成（或 reducedMotion 下点击第 4 幕）瞬间直接调用 onFinish
  useEffect(() => {
    if (story.finished && !finishTriggeredRef.current) {
      finishTriggeredRef.current = true;
      onFinish();
    }
  }, [story.finished, onFinish]);

  const jumpToAct = useCallback(
    (targetAct: StoryAct) => {
      pauseAllVideos();
      finishTriggeredRef.current = false;
      setStory((prev) => reduceStoryState(prev, { type: 'jump', act: targetAct }));
    },
    [pauseAllVideos],
  );

  const handleStageClick = useCallback(() => {
    const cur = storyRef.current;
    if (cur.phase === 'playing' || cur.finished) return;

    const next = reduceStoryState(cur, { type: 'click', reducedMotion });
    if (reducedMotion) {
      pauseAllVideos();
      setStory(next);
      return;
    }

    if (cur.act === 3) {
      diveStartRef.current = performance.now();
      diveStartRotYRef.current = planetRotYRef.current;
      setStory(next);
      return;
    }

    const video = videoRefs.current[cur.act];
    if (!video) {
      // 视频未挂载时安全切到下一幕待机态
      setStory(reduceStoryState(next, { type: 'media-ended' }));
      return;
    }

    setStory(next);
    try {
      video.currentTime = 0;
    } catch {
      // ignore
    }
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setStory((latest) => reduceStoryState(latest, { type: 'media-ended' }));
      });
    }
  }, [reducedMotion, pauseAllVideos]);

  const handleVideoEnded = useCallback((videoAct: 0 | 1 | 2) => {
    setStory((prev) => {
      if (prev.act !== videoAct || prev.phase !== 'playing') return prev;
      return reduceStoryState(prev, { type: 'media-ended' });
    });
  }, []);

  // 键盘无障碍：Enter / Space 触发当前幕点击，Escape 跳过
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const activeTag = document.activeElement?.tagName;
        const isTopControl =
          activeTag === 'BUTTON' &&
          document.activeElement?.getAttribute('data-story-stage') !== 'true';
        if (isTopControl) return;
        event.preventDefault();
        handleStageClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStageClick, onSkip]);

  // 第 4 幕：实时自转 3D 像素星球 + 点击后 0.75s 加速俯冲星光跃迁，结束瞬间触发 onFinish
  useEffect(() => {
    if (story.act !== 3) return;
    const planetCanvas = planetCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    const planetCtx = planetCanvas?.getContext('2d');
    const fxCtx = fxCanvas?.getContext('2d');
    if (!planetCanvas || !fxCanvas || !planetCtx || !fxCtx) return;

    const planetImage = planetCtx.createImageData(PLANET_W, PLANET_H);
    const planetRenderer = new PlanetRenderer();

    const precomputed = STORY_PLANET.tiles.map((tile) => {
      const tokens =
        tile.index === FIRST_TILE.index ? MAX_CAP_TOKENS : 42_000 + tile.revealOrder * 24_000;
      const blueprint =
        tile.index === FIRST_TILE.index
          ? FIRST_BLUEPRINT
          : buildTileBlueprint(tile.seed, tile.medium);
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
    void landmarkStore.load();

    let raf = 0;
    let lastFrameMs = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed) return;
      raf = window.requestAnimationFrame(tick);
      if (now - lastFrameMs < 33) return; // ~30fps 丝滑低功耗
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;

      const tSec = now / 1000;
      const cur = storyRef.current;

      let scale = 1;
      let opacity = 1;
      let diveProgress = 0;

      if (cur.phase === 'ready') {
        if (!reducedMotion) {
          planetRotYRef.current += dt * 0.34;
        }
      } else if (cur.phase === 'playing') {
        const elapsedMs = Math.max(0, now - diveStartRef.current);
        diveProgress = Math.min(1, elapsedMs / ACT4_DIVE_DURATION_MS);
        const easeIn = diveProgress * diveProgress * diveProgress;
        const align = computeAlignAngles(FIRST_TILE.center, diveStartRotYRef.current);

        // 加速自转 + 放大俯冲跃迁
        planetRotYRef.current =
          lerp(diveStartRotYRef.current, align.targetY, Math.min(1, diveProgress * 1.4)) +
          easeIn * 1.35;
        planetRotXRef.current = lerp(planetRotXRef.current, align.targetX, Math.min(1, dt * 8));
        scale = 1 + easeIn * 2.8;
        opacity = Math.max(0, 1 - Math.max(0, (diveProgress - 0.45) / 0.55));

        if (elapsedMs >= ACT4_DIVE_DURATION_MS) {
          setStory((prev) => reduceStoryState(prev, { type: 'media-ended' }));
        }
      }

      planetCanvas.style.transform = `scale(${scale.toFixed(3)})`;
      planetCanvas.style.opacity = opacity.toFixed(3);

      if (opacity > 0.01) {
        const runtime = cachedVisuals.map(({ tile, state, visual }) => ({
          index: tile.index,
          lit: true,
          tokens: state.tokens,
          heroSpecies: state.activeSlots[0]?.species ?? 'tree',
          phase: tile.index * 0.7,
          thumb: visual.thumb,
          miniature: visual.miniature,
          landmarks: visual.glowAnchors,
        }));
        planetRenderer.renderFrame(
          planetCtx,
          planetImage,
          STORY_PLANET,
          runtime,
          planetRotYRef.current,
          planetRotXRef.current,
          -1,
          -1,
          true,
          tSec,
          true,
        );
      }

      // 顶层像素星光跃迁速度线（仅在俯冲 playing 阶段绘制）
      fxCtx.clearRect(0, 0, FX_W, FX_H);
      fxCtx.imageSmoothingEnabled = false;
      if (cur.phase === 'playing' && diveProgress > 0.02) {
        const cx = FX_W / 2;
        const cy = FX_H / 2;
        const alpha = Math.sin(Math.min(1, diveProgress) * Math.PI) * 0.9;
        fxCtx.save();
        fxCtx.globalAlpha = alpha;
        for (let i = 0; i < 20; i++) {
          const ang = (i / 20) * Math.PI * 2 + diveProgress * 0.4;
          const r1 = 38 + diveProgress * 115;
          const r2 = r1 + 14 + diveProgress * 24;
          fxCtx.fillStyle = i % 2 === 0 ? '#ffdb92' : '#8cecff';
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r1), Math.round(cy + Math.sin(ang) * r1), 3, 3);
          fxCtx.fillRect(Math.round(cx + Math.cos(ang) * r2), Math.round(cy + Math.sin(ang) * r2), 2, 2);
        }
        fxCtx.restore();
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      unsub();
      window.cancelAnimationFrame(raf);
    };
  }, [story.act, reducedMotion]);

  const meta = STORY_ACTS[story.act]!;
  const isPlaying = story.phase === 'playing';
  const isPreAuth = variant === 'pre-auth';

  return (
    <div
      data-testid="growth-story-stage"
      data-story-act={story.act}
      data-story-phase={story.phase}
      className="fixed inset-0 z-[110] flex h-dvh w-screen flex-col items-center justify-between overflow-hidden bg-[#13192b] px-4 py-6 text-[#f5efe0] select-none sm:px-8 sm:py-8"
    >
      <style>{`
        @keyframes lyHotspotPulse {
          0%, 100% {
            transform: translate(-50%, -50%) scale(1);
            opacity: 0.92;
          }
          50% {
            transform: translate(-50%, -50%) scale(1.08);
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ly-story-hotspot {
            animation: none !important;
          }
        }
      `}</style>

      {/* 顶部极简导航：居中 4 颗像素步骤点 + 右上角安静跳过 / 已有账号 */}
      <header className="grid w-full max-w-[960px] shrink-0 grid-cols-[1fr_auto_1fr] items-center">
        <div aria-hidden="true" />
        <nav
          aria-label="引导进度"
          data-testid="story-step-dots"
          className="flex items-center justify-center gap-2.5"
        >
          {STORY_ACTS.map((item) => {
            const isCurrent = item.act === story.act;
            const isPassed = item.act < story.act;
            return (
              <button
                key={item.key}
                type="button"
                aria-label={`第 ${item.act + 1} 幕`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => jumpToAct(item.act)}
                className="flex h-6 cursor-pointer items-center justify-center px-0.5 focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
              >
                <span
                  className={`block h-2 transition-all duration-150 ${
                    isCurrent
                      ? 'w-6 bg-[#ffdb92]'
                      : isPassed
                        ? 'w-2 bg-[#7297d4]'
                        : 'w-2 bg-[#2b3654]'
                  }`}
                  style={{ boxShadow: '0 0 0 1px #0a0f1d' }}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-end gap-4 justify-self-end text-xs sm:text-sm">
          {isPreAuth && onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="min-h-9 cursor-pointer px-1 text-[#8fa3c7] transition-colors hover:text-[#f5efe0] focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
            >
              已有账号
            </button>
          )}
          <button
            type="button"
            data-testid="story-skip-btn"
            onClick={onSkip}
            className="min-h-9 cursor-pointer px-1 text-[#8fa3c7] transition-colors hover:text-[#f5efe0] focus-visible:outline-2 focus-visible:outline-[#ffdb92]"
          >
            跳过
          </button>
        </div>
      </header>

      {/* 正中放大舞台（纯手动点击画面物件推进，无厚重边框） */}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center py-3 sm:py-5">
        <button
          type="button"
          data-story-stage="true"
          data-testid="story-stage-trigger"
          onClick={handleStageClick}
          disabled={isPlaying}
          aria-label={`${meta.hotspotLabel}：${meta.headline}`}
          className="group relative aspect-[4/3] w-[min(680px,86vw)] max-h-[58dvh] cursor-pointer overflow-hidden bg-[#13192b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffdb92] disabled:cursor-default"
        >
          {/* 预加载第 1~3 幕像素短片，保证点击瞬间零缓冲起播 */}
          {([0, 1, 2] as const).map((idx) => {
            const item = STORY_ACTS[idx]!;
            const showVideo = story.act === idx && isPlaying && !reducedMotion;
            return (
              <video
                key={item.videoSrc}
                ref={(el) => {
                  videoRefs.current[idx] = el;
                }}
                src={item.videoSrc}
                poster={item.posterSrc}
                muted
                playsInline
                preload="auto"
                onEnded={() => handleVideoEnded(idx)}
                aria-hidden={!showVideo}
                className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.12] object-cover transition-opacity duration-150 ${
                  showVideo ? 'opacity-100' : 'opacity-0'
                }`}
              />
            );
          })}

          {/* 第 1~3 幕待机画面（直接展示对应首帧海报，边缘柔和融入 #13192b） */}
          {story.act < 3 && !isPlaying && meta.posterSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={meta.posterSrc}
              alt={meta.headline}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]"
            />
          )}

          {/* 第 4 幕：无边框实时自转 3D 像素星球 + 0.75s 俯冲星光跃迁 */}
          {story.act === 3 && (
            <>
              <canvas
                ref={planetCanvasRef}
                width={PLANET_W}
                height={PLANET_H}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 m-auto h-[88%] w-auto object-contain [image-rendering:pixelated]"
              />
              <canvas
                ref={fxCanvasRef}
                width={FX_W}
                height={FX_H}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]"
              />
            </>
          )}

          {/* 边缘极柔和渐隐至深靛蓝底，彻底消融视频/画布边界 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 72% 70% at 50% 50%, rgba(19,25,43,0) 64%, rgba(19,25,43,0.92) 96%, #13192b 100%)',
            }}
          />

          {/* 物件像素微光热点与克制提示标签（仅 ready 待机态出现） */}
          {!isPlaying && (
            <span
              data-testid="story-hotspot"
              className="ly-story-hotspot pointer-events-none absolute flex flex-col items-center gap-2"
              style={{
                left: `${meta.hotspotX}%`,
                top: `${meta.hotspotY}%`,
                transform: 'translate(-50%, -50%)',
                animation: 'lyHotspotPulse 1.8s steps(3) infinite',
              }}
            >
              {/* 4 角硬边像素微光框 */}
              <span className="relative block h-14 w-14 sm:h-16 sm:w-16" aria-hidden="true">
                <span className="absolute left-0 top-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute left-0 top-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute right-0 top-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute right-0 top-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 left-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 left-0 h-0.5 w-2.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 right-0 h-2.5 w-0.5 bg-[#ffdb92]" />
                <span className="absolute bottom-0 right-0 h-0.5 w-2.5 bg-[#ffdb92]" />
              </span>
              <span className="whitespace-nowrap border border-[#ffdb92] bg-[#13192b]/90 px-2.5 py-0.5 text-xs font-medium tracking-wide text-[#ffdb92] shadow-[2px_2px_0_#090d16] transition-colors group-hover:bg-[#1e2947]">
                {meta.hotspotLabel}
              </span>
            </span>
          )}
        </button>
      </div>

      {/* 底部极简大白话主文案（无任何「下一步」按钮） */}
      <footer className="flex min-h-[64px] w-full max-w-[600px] shrink-0 flex-col items-center justify-start gap-2 pb-2 text-center">
        <h2
          data-testid="story-headline"
          className="text-lg font-semibold tracking-wide text-[#f5efe0] sm:text-[22px]"
        >
          {meta.headline}
        </h2>
        {meta.subtext && (
          <p
            data-testid="story-subtext"
            className="text-xs leading-relaxed text-[#93a4c7] sm:text-sm"
          >
            {meta.subtext}
          </p>
        )}
      </footer>
    </div>
  );
}
