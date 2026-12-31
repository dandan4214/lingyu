'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CoachInstallPackage, INSTALL_PACKAGE_HEIGHT, INSTALL_PACKAGE_WIDTH } from './CoachInstallPackage';
import { MacInstallGuideTrigger } from './MacInstallGuideModal';
import { CompanionRobot, paintRobotRocket, type RobotMotionPreset } from '@/renderer/companionRobot';
import { pack } from '@/renderer/palettes';
import { drawPixelHeart } from '@/renderer/robotPixelFx';
import { trackEvent } from '@/lib/analytics';
import { DESKTOP_COMPANION_PROMISE, MAC_DESKTOP_DOWNLOAD_URL } from '@/lib/desktopDownload';
import { getCoachFlightTiming, type CoachRobotPose } from '@/lib/coachRobot';
import { farewellCoachMessage, planetCoachMessage, tileCoachMessage } from '@/lib/coachDialogue';

export type FirstLaunchStep = 'planet' | 'tile' | 'note' | 'sync' | 'usage' | 'share' | 'care' | 'install';

interface CoachProps extends RobotCoachProps {
  step: FirstLaunchStep;
  hasNext: boolean;
  nativePet: boolean;
  planetName: string;
  planetShape: string;
  primaryTerrain: string;
  todayTokens: number;
  tileTokens: number;
  litDays: number;
  growth: string;
  lit: boolean;
  demo: boolean;
  tileStage?: number;
  landmarkName?: string;
  localSyncConnected?: boolean;
  cloudWeb?: boolean;
  onNext: () => void;
  onOpenTile: () => void;
  onDownloadStart: () => void;
  depthArrival?: boolean;
  arrivalOrigin?: DOMRect;
  onArrivalSettled?: () => void;
}

function getMessage(props: CoachProps): string {
  const { step, lit, nativePet } = props;
  switch (step) {
    case 'planet':
      return planetCoachMessage(props.planetName, props.planetShape, props.primaryTerrain);
    case 'tile':
      return tileCoachMessage({
        ...props,
        stage: props.tileStage,
        landmarkName: props.landmarkName,
      });
    case 'note':
      return lit ? '点「记一句」，简单写下今天做了什么。以后回看这块地块，就能想起今天的进展。'
        : '点亮地块后，就可以在「记一句」写下今天做了什么。';
    case 'sync':
      return props.cloudWeb && !nativePet
        ? '在网页端，点「刷新同步」只能刷新云端数据；连接真实本机采集设备或开启 macOS 桌面端后，写代码的新增用量才会自动更新上来。'
        : '如果今天的用量还没跟上，点「刷新同步」就能重新读取本机的统计。';
    case 'usage':
      return '点「用量看板」，就能查看今天用了多少 Token，还能按工具和模型看分布。';
    case 'share':
      return '想给朋友看看你的星球？点「分享」，就能制作一张星球卡片。';
    case 'care':
      return farewellCoachMessage(props.tileStage ?? 0);
    case 'install':
      return `喏，这是 macOS 安装包。${DESKTOP_COMPANION_PROMISE}`;
  }
}

const ROBOT_W = 40;
const ROBOT_H = 52;

type Flight = 'launch' | 'land' | null;

export function CoachRobot({ pose, flight, talking, celebrateHeart }: {
  pose: (position?: boolean) => CoachRobotPose | null;
  flight: Flight;
  talking: boolean;
  celebrateHeart?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appearance = useRef({ pose, flight, talking, celebrateHeart });
  appearance.current = { pose, flight, talking, celebrateHeart };

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const puppet = new CompanionRobot();
    const image = ctx.createImageData(20, 26);
    const pixels = new Uint32Array(image.data.buffer);
    let raf = 0;
    let last = -Infinity;

    const draw = (now: number) => {
      const current = appearance.current;
      const source = current.pose(false);
      const time = now / 1000;
      const nod = current.talking && !motion.matches ? Math.round(Math.sin(time * 13)) : 0;
      pixels.fill(0);
      if (current.flight && !motion.matches) {
        paintRobotRocket((x, y, color) => {
          const col = 10 + x * (source?.facing ?? 1);
          const row = 17 + y;
          if (col >= 0 && col < 20 && row >= 0 && row < 26) pixels[row * 20 + col] = pack(color);
        }, time, current.flight === 'land');
      } else {
        puppet.screenX = 10;
        puppet.screenY = 20 + nod;
        puppet.facing = source?.facing ?? 1;
        puppet.form = source?.form ?? 'gardener';
        puppet.forcedMode = current.celebrateHeart || nod > 0 ? 4 : 0;
        puppet.draw(pixels, 20, 26, (color) => color, false);
      }
      ctx.putImageData(image, 0, 0);
      if (current.celebrateHeart && !current.flight) {
        const floatY = motion.matches ? 0 : Math.round(Math.sin(time * 4.5) * 1.5);
        drawPixelHeart(ctx, 10, 4 + floatY, 1, 0.96);
      }
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || now - last < 60) return;
      last = now;
      draw(now);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={canvas} width={20} height={26} aria-hidden="true" className="block h-[52px] w-10 [image-rendering:pixelated]" />;
}

interface RobotCoachProps {
  sceneRef?: RefObject<HTMLElement | null>;
  inTransit?: boolean;
  returning?: boolean;
  onReturned?: () => void;
  pose: (position?: boolean) => CoachRobotPose | null;
  onSkip?: () => void;
}

interface Layout {
  x: number;
  y: number;
  bubbleX: number;
  bubbleY: number;
  tail: 'left' | 'right' | 'top' | 'bottom';
  width: number;
  height: number;
  target: DOMRect | null;
  packageDock?: { x: number; y: number; viewportBottom: number };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function placeDialogue(rect: DOMRect, target: DOMRect | null): Layout {
  const left = Math.max(4, rect.left + 6);
  const right = Math.min(innerWidth - 4, rect.right - 6);
  const top = Math.max(4, rect.top + 6);
  const bottom = Math.min(innerHeight - 4, rect.bottom - 6);
  const width = Math.min(260, Math.max(100, right - left));
  const height = Math.min(151, Math.max(72, bottom - top - ROBOT_H - 12));
  const gap = 8;
  const tx = target ? target.left + target.width / 2 : left + (right - left) * .25;
  const ty = target ? target.top + target.height / 2 : top + (bottom - top) * .45;
  const rx = clamp(tx - ROBOT_W / 2, left, right - ROBOT_W);
  const ry = clamp(ty - ROBOT_H / 2, top, bottom - ROBOT_H);
  const horizontalY = clamp(ry - 17, top, bottom - height);
  const verticalX = clamp(rx + ROBOT_W / 2 - width / 2, left, right - width);
  const options = [
    { x: rx, y: ry, bx: rx + ROBOT_W + gap, by: horizontalY, tail: 'left' },
    { x: rx, y: ry, bx: rx - width - gap, by: horizontalY, tail: 'right' },
    { x: rx, y: ry, bx: verticalX, by: ry - height - gap, tail: 'bottom' },
    { x: rx, y: ry, bx: verticalX, by: ry + ROBOT_H + gap, tail: 'top' },
  ] as const;
  const sensible = !target ? options : options.map((option) => {
    const padding = 12;
    if (option.tail === 'bottom') {
      const y = clamp(target.top - ROBOT_H - padding, top + height + gap, bottom - ROBOT_H);
      return { ...option, y, by: y - height - gap };
    }
    if (option.tail === 'top') {
      const y = clamp(target.bottom + padding, top, bottom - ROBOT_H - height - gap);
      return { ...option, y, by: y + ROBOT_H + gap };
    }
    const x = option.tail === 'left'
      ? Math.max(rx, target.right + padding)
      : Math.min(rx, target.left - ROBOT_W - padding);
    return { ...option, x, bx: option.tail === 'left' ? x + ROBOT_W + gap : x - width - gap };
  });
  const fits = (o: typeof sensible[number]) =>
    o.x >= left && o.x + ROBOT_W <= right && o.y >= top && o.y + ROBOT_H <= bottom &&
    o.bx >= left && o.bx + width <= right && o.by >= top && o.by + height <= bottom;
  const clearsTarget = (o: typeof sensible[number]) => !target ||
    o.bx + width <= target.left || o.bx >= target.right || o.by + height <= target.top || o.by >= target.bottom;
  const chosen = sensible.find((o) => fits(o) && clearsTarget(o)) ?? options.find(fits);
  const x = chosen?.x ?? rx;
  const y = chosen?.y ?? clamp(ry, top, bottom - ROBOT_H - height - gap);
  return { x, y, bubbleX: (chosen?.bx ?? verticalX) - x, bubbleY: (chosen?.by ?? y + ROBOT_H + gap) - y,
    tail: chosen?.tail ?? 'top', width, height, target };
}

function placeInstallDialogue(rect: DOMRect): Layout {
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft ?? 0;
  const viewportTop = viewport?.offsetTop ?? 0;
  const viewportRight = viewportLeft + (viewport?.width ?? innerWidth);
  const viewportBottom = viewportTop + (viewport?.height ?? innerHeight);
  const left = Math.max(viewportLeft, rect.left) + 12;
  const right = Math.min(viewportRight, rect.right) - 12;
  const top = Math.max(viewportTop, rect.top) + 8;
  const bottom = Math.min(viewportBottom, rect.bottom);
  const lane = INSTALL_PACKAGE_WIDTH + 12;
  const sideBySide = right - left >= 210 + lane;
  const width = Math.min(260, right - left - (sideBySide ? lane : 0));
  const height = 138;
  const preferredX = left + (right - left) * .23;
  const packageX = sideBySide ? clamp(preferredX, left, right - width - lane) : left;
  const x = packageX + (INSTALL_PACKAGE_WIDTH - ROBOT_W) / 2;
  const preferredY = top + (bottom - top) * .38;
  const y = sideBySide
    ? clamp(preferredY, top, bottom - height - 20)
    : clamp(preferredY, top + height + 12, bottom - ROBOT_H - INSTALL_PACKAGE_HEIGHT - 24);
  const bubbleX = sideBySide ? packageX + lane - x : left - x;
  const bubbleY = sideBySide ? 0 : -height - 12;
  const dockY = y + ROBOT_H + 8;
  // Reserve the full rise lane, including the shell's controls below the scene.
  const controls = Array.from(document.querySelectorAll('[data-testid="studio-controls"] button, [data-testid="studio-controls"] a'))
    .map((control) => control.getBoundingClientRect())
    .filter((control) => control.width > 0 && control.height > 0 && control.bottom >= dockY);
  const margin = 5;
  const laneLeft = viewportLeft + margin;
  const laneRight = viewportRight - INSTALL_PACKAGE_WIDTH - margin;
  const dockX = [packageX, ...controls.map((control) => control.left - INSTALL_PACKAGE_WIDTH - margin)]
    .filter((candidate) => candidate >= laneLeft && candidate <= Math.min(laneRight, packageX) &&
      controls.every((control) =>
        candidate + INSTALL_PACKAGE_WIDTH + margin <= control.left || candidate >= control.right + margin))
    .sort((a, b) => Math.abs(a - packageX) - Math.abs(b - packageX))[0] ?? packageX;
  return {
    x, y, bubbleX, bubbleY, width, height,
    tail: sideBySide ? 'left' : 'bottom',
    target: null,
    packageDock: { x: dockX, y: dockY, viewportBottom },
  };
}

export function useCoachTyping(message: string) {
  const [entered, setEntered] = useState({ message: '', count: 0 });
  const letters = Array.from(message);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let count = 0;
    setEntered({ message, count: reduced ? letters.length : 0 });
    if (reduced || letters.length === 0) return;
    const timer = window.setInterval(() => {
      count++;
      setEntered({ message, count });
      if (count === letters.length) window.clearInterval(timer);
    }, 27);
    return () => window.clearInterval(timer);
  }, [message, letters.length]);

  const count = entered.message === message ? entered.count : 0;
  return { text: letters.slice(0, count).join(''), reading: count < letters.length };
}

export function RobotCoach({
  sceneRef, step, message, inTransit, returning, returnOrigin, onReturned, pose, onSkip, nextLabel, onNext, celebrateHeart, motionPreset, download, installScene, depthArrival, arrivalOrigin, onArrivalSettled,
}: RobotCoachProps & {
  step: string;
  message: string;
  returnOrigin?: DOMRect;
  nextLabel?: string;
  onNext?: () => void;
  celebrateHeart?: boolean;
  motionPreset?: RobotMotionPreset;
  download?: () => void;
  installScene?: boolean;
  depthArrival?: boolean;
  arrivalOrigin?: DOMRect;
  onArrivalSettled?: () => void;
}) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [settledStep, setSettledStep] = useState<string | null>(null);
  const [flightPhase, setFlightPhase] = useState<'ignition' | 'flight' | 'landing' | null>(null);
  const carrierRef = useRef<HTMLDivElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const flightContext = useRef({ pose, layout, onReturned, onArrivalSettled });
  flightContext.current = { pose, layout, onReturned, onArrivalSettled };
  const depthFlight = useRef(Boolean(depthArrival));
  const skipFlight = useRef<(() => void) | null>(null);
  const dialogVisible = settledStep === step && !inTransit && !returning;
  const { text, reading } = useCoachTyping(dialogVisible ? message : '');

  useLayoutEffect(() => {
    const scene = sceneRef?.current ?? document.documentElement;
    let lastPlacement = '';
    function place() {
      const anchor = document.querySelector(`[data-tour-anchor="${step}"]`);
      const bounds = anchor?.getBoundingClientRect();
      const target = bounds && bounds.width && bounds.height &&
        bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight ? bounds : null;
      const rect = scene.getBoundingClientRect();
      const toolbar = document.querySelector('.studio-floating-buttons:not([hidden])')?.getBoundingClientRect();
      const sceneAboveTools = toolbar && toolbar.top > rect.top + 160 && toolbar.top < rect.bottom
        ? new DOMRect(rect.x, rect.y, rect.width, toolbar.top - rect.top - 4)
        : rect;
      if (!returnOrigin && (rect.width < 100 || rect.height < 120)) return;
      const vp = window.visualViewport;
      const installLayout = installScene ? placeInstallDialogue(rect) : undefined;
      const placement = [rect.x, rect.y, rect.width, rect.height, target?.x, target?.y, target?.width, target?.height,
        (installScene ? rect : sceneAboveTools).bottom, installLayout?.packageDock?.x, vp?.width, vp?.height, vp?.offsetLeft, vp?.offsetTop].join(',');
      if (placement === lastPlacement) return;
      lastPlacement = placement;
      setLayout(installLayout ?? placeDialogue(sceneAboveTools, target));
    }
    const observer = new ResizeObserver(place);
    observer.observe(scene);
    const anchor = document.querySelector(`[data-tour-anchor="${step}"]`);
    if (anchor) observer.observe(anchor);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    window.addEventListener('scroll', place, true);
    place();
    const follow = window.setInterval(place, 90);
    return () => {
      window.clearInterval(follow);
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [sceneRef, step, inTransit, installScene, returnOrigin]);

  const ready = layout !== null;
  useLayoutEffect(() => {
    if (!ready || (inTransit && !returning)) return;
    const carrier = carrierRef.current;
    if (!carrier) return;
    setSettledStep(null);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let playback: Animation | undefined;
    let travelTimer = 0;
    let landingTimer = 0;
    let frame = 0;
    const stopTimers = () => {
      window.clearTimeout(travelTimer);
      window.clearTimeout(landingTimer);
    };
    const pointAtRobot = () => {
      const { pose, layout } = flightContext.current;
      const point = pose();
      return point && layout ? {
        x: clamp(point.x - ROBOT_W / 2, 0, innerWidth - ROBOT_W),
        y: clamp(point.y - 34, 0, innerHeight - ROBOT_H),
      } : { x: layout?.x ?? 0, y: layout?.y ?? 0 };
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      stopTimers();
      setFlightPhase(null);
      setSettledStep(step);
      if (depthFlight.current) {
        depthFlight.current = false;
        flightContext.current.onArrivalSettled?.();
      }
      if (returning) flightContext.current.onReturned?.();
      else {
        playback?.cancel();
        carrier.style.visibility = '';
        const rect = carrier.getBoundingClientRect();
        lastPoint.current = { x: rect.left, y: rect.top };
      }
    };
    const start = () => {
      const current = flightContext.current.layout;
      if (!current) return;
      const waypoint = { x: current.x, y: current.y };
      const startPoint = returnOrigin ?? lastPoint.current ?? pointAtRobot();
      const end = returning ? pointAtRobot() : waypoint;
      if (motion.matches || typeof carrier.animate !== 'function') {
        finish();
        return;
      }
      if (depthFlight.current) {
        const scale = arrivalOrigin ? arrivalOrigin.width / ROBOT_W : 2.4;
        const startX = arrivalOrigin
          ? arrivalOrigin.x + (arrivalOrigin.width - ROBOT_W) / 2
          : Math.min(innerWidth - 70, innerWidth * .75) - ROBOT_W / 2;
        const startY = arrivalOrigin
          ? arrivalOrigin.y + (arrivalOrigin.height - ROBOT_H) / 2
          : innerHeight * .48;
        setFlightPhase('flight');
        carrier.style.visibility = '';
        playback = carrier.animate([
          { left: `${startX}px`, top: `${startY}px`, transform: `scale(${scale})`, offset: 0, easing: 'ease-in' },
          { left: '50vw', top: '33vh', transform: 'scale(.38)', offset: .52, easing: 'ease-out' },
          { left: `${end.x - 15}px`, top: `${end.y - 16}px`, transform: 'scale(.85)', offset: .84 },
          { left: `${end.x}px`, top: `${end.y}px`, transform: 'scale(1)', offset: 1 },
        ], { duration: 1650, fill: 'both' });
        landingTimer = window.setTimeout(() => setFlightPhase('landing'), 1410);
        playback.onfinish = finish;
        return;
      }
      const distance = Math.hypot(end.x - startPoint.x, end.y - startPoint.y);
      const { ignition, travel, landing } = getCoachFlightTiming(distance);
      const duration = ignition + travel + landing;
      const coords = ({ x, y }: typeof waypoint) => ({ left: `${x}px`, top: `${y}px` });
      const arc = { x: (startPoint.x + end.x) / 2, y: Math.max(2, (startPoint.y + end.y) / 2 - Math.min(36, distance / 5)) };
      setFlightPhase('ignition');
      carrier.style.visibility = '';
      playback = carrier.animate([
        { ...coords(startPoint), offset: 0 },
        { ...coords(startPoint), offset: ignition / duration, easing: 'ease-in' },
        { ...coords(arc), offset: (ignition + travel * .52) / duration, easing: 'ease-out' },
        { ...coords(end), offset: (ignition + travel) / duration },
        { ...coords(end), offset: 1 },
      ], { duration, fill: 'both' });
      travelTimer = window.setTimeout(() => setFlightPhase('flight'), ignition);
      landingTimer = window.setTimeout(() => setFlightPhase('landing'), ignition + travel);
      playback.onfinish = finish;
    };
    skipFlight.current = finish;
    if (motion.matches) finish();
    else {
      if (!lastPoint.current) carrier.style.visibility = 'hidden';
      frame = requestAnimationFrame(start);
    }
    const onMotionChange = () => { if (motion.matches) finish(); };
    motion.addEventListener('change', onMotionChange);
    return () => {
      if (carrier.isConnected && carrier.style.visibility !== 'hidden') {
        const rect = carrier.getBoundingClientRect();
        lastPoint.current = { x: rect.left, y: rect.top };
      }
      skipFlight.current = null;
      cancelAnimationFrame(frame);
      stopTimers();
      playback?.cancel();
      motion.removeEventListener('change', onMotionChange);
    };
  }, [ready, step, returning, inTransit, returnOrigin]);

  useEffect(() => {
    if (!depthArrival && !download) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (depthArrival) skipFlight.current?.();
      else onNext?.();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [depthArrival, download, onNext]);

  if (!layout) return null;
  const horizontal = layout.tail === 'left' || layout.tail === 'right';
  const tailStyle = horizontal
    ? { top: clamp(20 - layout.bubbleY, 8, layout.height - 14), [layout.tail]: -5 }
    : { left: clamp(20 - layout.bubbleX, 8, layout.width - 14), [layout.tail]: -5 };
  const installing = dialogVisible && Boolean(download);
  return createPortal(
    <>
      {installing && layout.packageDock && <CoachInstallPackage {...layout.packageDock} />}
      <div className="pointer-events-none fixed inset-0 z-[48]" data-testid="first-launch-coach" data-coach-step={installing ? 'install' : step}>
        {depthArrival && !dialogVisible && (
          <button type="button" onClick={() => skipFlight.current?.()}
            className="px-console-btn pointer-events-auto absolute right-4 bottom-4 min-h-10 px-3 text-xs font-bold">
            跳过飞行
          </button>
        )}
        {!inTransit && !returning && layout.target && (
          <span aria-hidden="true" data-testid="coach-target" className="absolute border-2 border-[#ffdb92]"
            style={{ top: layout.target.top, left: layout.target.left, width: layout.target.width, height: layout.target.height }} />
        )}
        <div ref={carrierRef} className="absolute"
          style={{ left: layout.x, top: layout.y }}>
          <div
            data-testid="coach-rocket"
            data-flight-phase={flightPhase ?? 'idle'}
            data-robot-preset={flightPhase ? 'rocket-flight' : (motionPreset ?? (celebrateHeart ? 'happy-hop-heart' : 'hover-present'))}
            aria-hidden="true"
          >
            <CoachRobot
              pose={pose}
              flight={flightPhase === 'landing' ? 'land' : flightPhase ? 'launch' : null}
              talking={dialogVisible && reading}
              celebrateHeart={Boolean(celebrateHeart && dialogVisible)}
            />
          </div>
          {dialogVisible && (
            <section aria-label="小机器人对话" data-testid="coach-bubble"
              className="absolute flex flex-col border border-[#52678d] bg-[#161f36] text-[#f5efe0] shadow-[2px_2px_0_#090d16]"
              style={{ left: layout.bubbleX, top: layout.bubbleY, width: layout.width, height: layout.height }}>
              <span aria-hidden="true" className="absolute size-2 rotate-45 border border-[#52678d] bg-[#161f36]" style={tailStyle} />
              <div data-testid="coach-dialog-copy" className="flex min-h-0 min-w-0 flex-1 flex-col px-2.5 py-1.5">
                <p className="sr-only" role="status">{message}</p>
                <p aria-hidden="true" className="pointer-events-auto min-h-0 flex-1 overflow-y-auto text-[13px] leading-relaxed">
                  <span data-testid="coach-typed">{text}</span>
                </p>
                <div className="pointer-events-auto mt-1 flex shrink-0 flex-col items-end gap-0.5 text-xs">
                  <div className="flex flex-wrap justify-end gap-x-3">
                    {!reading && download && (
                      <a href={MAC_DESKTOP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer"
                        data-testid="coach-mac-download"
                        className="lingyu-no-drag min-h-7 content-center font-semibold text-[#ffdb92]"
                        onClick={() => { trackEvent('download_dmg_click'); download(); }}>
                        下载 macOS
                      </a>
                    )}
                    {!reading && onNext && <button type="button" data-testid="coach-next" className="lingyu-no-drag min-h-7 cursor-pointer font-semibold text-[#ffdb92]" onClick={onNext}>{nextLabel}</button>}
                  </div>
                  {!reading && download && (
                    <MacInstallGuideTrigger variant="coach" testId="coach-mac-install-guide" />
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </>, document.body,
  );
}

export function FirstLaunchCoach(props: CoachProps) {
  const isTileGrowthCelebration = props.step === 'tile' && props.lit && (props.tileStage ?? 0) >= 2;
  const celebrate = props.step === 'care' || isTileGrowthCelebration;
  const motionPreset: RobotMotionPreset = celebrate
    ? 'happy-hop-heart'
    : props.step === 'planet'
      ? 'wave-greet'
      : 'hover-present';

  return <RobotCoach {...props} step={props.step === 'install' ? 'care' : props.step} message={getMessage(props)}
    installScene={props.step === 'install' || (props.step === 'care' && props.hasNext)}
    download={props.step === 'install' ? props.onDownloadStart : undefined}
    celebrateHeart={celebrate}
    motionPreset={motionPreset}
    onSkip={props.step === 'planet' ? props.onSkip : undefined}
    nextLabel={
      props.step === 'install'
        ? '稍后'
        : props.step === 'care'
          ? props.hasNext ? '看看安装包' : '完成'
        : props.step === 'planet'
          ? '进入地块'
          : props.hasNext
            ? '下一步'
            : '完成'
    }
    onNext={
      props.step === 'planet'
        ? props.onOpenTile
        : props.onNext
    } />;
}
