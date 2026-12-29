'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CompanionRobot, paintRobotRocket } from '@/renderer/companionRobot';
import { pack } from '@/renderer/palettes';
import type { CoachRobotPose } from '@/lib/coachRobot';

export type FirstLaunchStep = 'planet' | 'tile' | 'note' | 'sync' | 'usage' | 'share' | 'pet';

interface CoachProps extends RobotCoachProps {
  step: FirstLaunchStep;
  hasNext: boolean;
  nativePet: boolean;
  onOpenPet: () => void;
  todayTokens: number;
  tileTokens: number;
  litDays: number;
  growth: string;
  lit: boolean;
  demo: boolean;
  onNext: () => void;
  onOpenTile: () => void;
}

const number = new Intl.NumberFormat('zh-CN');

function getMessage({ step, todayTokens, tileTokens, litDays, growth, lit, demo, nativePet }: CoachProps): string {
  const today = `${demo ? '今天的演示用量是' : '今天记录了'} ${number.format(todayTokens)} Token`;
  switch (step) {
    case 'planet':
      return `您好老大，这就是我们的星球了！${today}，星球已点亮 ${litDays}/30 块地块。${lit ? `当前地块已进入「${growth}」。` : '今天的地块还在等着破土。'}接下来点击地块，进入我们的第一块养护地块吧。`;
    case 'tile':
      return `${today}。这块地块已记录 ${number.format(tileTokens)} Token，${lit ? `正在「${growth}」阶段` : '还在等着破土'}。我会一直在旁边照看它，明天也要继续努力哦。`;
    case 'note':
      return lit ? '点「记一句」，简单写下今天做了什么。以后回看这块地块，就能想起今天的进展。'
        : '点亮地块后，就可以在「记一句」写下今天做了什么。';
    case 'sync':
      return '如果今天的用量还没跟上，点「刷新同步」就能重新读取本机的统计。';
    case 'usage':
      return '点「用量看板」，就能查看今天用了多少 Token，还能按工具和模型看分布。';
    case 'share':
      return '想给朋友看看你的星球？点「分享」，就能制作一张星球卡片。';
    case 'pet':
      return nativePet
        ? '桌宠就是我！点这里，我就能飞到桌面的小窗里陪你写代码。'
        : '桌宠就是我！点这里，打开网页版陪伴小窗，我就能在另一个视图里陪你。';
  }
}

const ROBOT_W = 40;
const ROBOT_H = 52;
const FLIGHT_MS = 540;

type Flight = 'launch' | 'land' | null;

export function CoachRobot({ pose, flight, talking }: {
  pose: (position?: boolean) => CoachRobotPose | null;
  flight: Flight;
  talking: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appearance = useRef({ pose, flight, talking });
  appearance.current = { pose, flight, talking };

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
        puppet.screenY = 17 + nod;
        puppet.facing = source?.facing ?? 1;
        puppet.form = source?.form ?? 'gardener';
        puppet.forcedMode = nod > 0 ? 4 : 0;
        puppet.draw(pixels, 20, 26, (color) => color, false);
      }
      ctx.putImageData(image, 0, 0);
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
  pose: (position?: boolean) => CoachRobotPose | null;
  onSkip: () => void;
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

export function RobotCoach({
  sceneRef, step, message, inTransit, returning, pose, onSkip, nextLabel, onNext, action,
}: RobotCoachProps & {
  step: string;
  message: string;
  nextLabel?: string;
  onNext?: () => void;
  action?: { label: string; run: () => void };
}) {
  const [entered, setEntered] = useState({ message: '', count: 0 });
  const [layout, setLayout] = useState<Layout | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [departed, setDeparted] = useState(false);
  const [airborne, setAirborne] = useState(true);
  const [initialSettled, setInitialSettled] = useState(false);
  const typingTimer = useRef<number | undefined>(undefined);
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const letters = Array.from(message);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let count = 0;
    setEntered({ message, count: reduced ? letters.length : 0 });
    if (reduced) return;
    const timer = window.setInterval(() => {
      count++;
      setEntered({ message, count });
      if (count === letters.length) window.clearInterval(timer);
    }, 27);
    typingTimer.current = timer;
    return () => window.clearInterval(timer);
  }, [message, letters.length]);

  useLayoutEffect(() => {
    const scene = sceneRef?.current ?? document.documentElement;
    let lastPlacement = '';
    function place() {
      const anchor = document.querySelector(`[data-tour-anchor="${step}"]`);
      const bounds = anchor?.getBoundingClientRect();
      const target = bounds && bounds.width && bounds.height &&
        bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight ? bounds : null;
      const rect = scene.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 120) return;
      const placement = [rect.x, rect.y, rect.width, rect.height, target?.x, target?.y, target?.width, target?.height].join(',');
      if (placement === lastPlacement) return;
      lastPlacement = placement;
      setLayout(placeDialogue(rect, target));
    }
    const observer = new ResizeObserver(place);
    observer.observe(scene);
    const anchor = document.querySelector(`[data-tour-anchor="${step}"]`);
    if (anchor) observer.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    place();
    const follow = window.setInterval(place, 90);
    return () => {
      window.clearInterval(follow);
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [sceneRef, step, inTransit]);

  const ready = layout !== null;
  useLayoutEffect(() => {
    if (!ready) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const initial = poseRef.current();
    setOrigin(initial);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setDeparted(true));
    });
    if (motion.matches) setDeparted(true);
    const settled = window.setTimeout(() => setInitialSettled(true), motion.matches ? 0 : FLIGHT_MS + 35);
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); window.clearTimeout(settled); };
  }, [ready]);

  useLayoutEffect(() => {
    if (returning) setOrigin(poseRef.current());
  }, [returning]);

  useEffect(() => {
    setAirborne(true);
    const timer = window.setTimeout(() => setAirborne(false), FLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [step]);

  const count = entered.message === message ? entered.count : 0;
  const reading = count < letters.length;
  if (!layout) return null;
  const destination = (returning || !departed) ? origin : null;
  const horizontal = layout.tail === 'left' || layout.tail === 'right';
  const tailStyle = horizontal
    ? { top: clamp(20 - layout.bubbleY, 8, layout.height - 14), [layout.tail]: -5 }
    : { left: clamp(20 - layout.bubbleX, 8, layout.width - 14), [layout.tail]: -5 };
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[48]" data-testid="first-launch-coach" data-coach-step={step}>
      {!inTransit && !returning && layout.target && (
        <span aria-hidden="true" data-testid="coach-target" className="absolute border-2 border-[#ffdb92]"
          style={{ top: layout.target.top, left: layout.target.left, width: layout.target.width, height: layout.target.height }} />
      )}
      <div className="absolute motion-safe:transition-[left,top] motion-safe:duration-[540ms] motion-safe:ease-in-out"
        style={{ left: destination ? clamp(destination.x - 20, 0, innerWidth - 40) : layout.x,
          top: destination ? clamp(destination.y - 34, 0, innerHeight - 52) : layout.y }}>
        <div data-testid="coach-rocket" aria-hidden="true">
          <CoachRobot pose={pose} flight={returning ? 'land' : airborne || inTransit ? 'launch' : null} talking={!inTransit && !returning && reading} />
        </div>
        {!inTransit && !returning && departed && initialSettled && (
          <section aria-label="小机器人对话" data-testid="coach-bubble"
            className="absolute flex flex-col border border-[#52678d] bg-[#161f36] px-2.5 py-1.5 text-[#f5efe0] shadow-[2px_2px_0_#090d16]"
            style={{ left: layout.bubbleX, top: layout.bubbleY, width: layout.width, height: layout.height }}>
            <span aria-hidden="true" className="absolute size-2 rotate-45 border border-[#52678d] bg-[#161f36]" style={tailStyle} />
            <p className="sr-only" role="status">{message}</p>
            <p aria-hidden="true" className="pointer-events-auto min-h-0 flex-1 overflow-y-auto text-[13px] leading-relaxed">
              <span data-testid="coach-typed">{letters.slice(0, count).join('')}</span>
            </p>
            <div className="pointer-events-auto mt-1 flex shrink-0 flex-wrap justify-end gap-x-3 text-xs">
              <button type="button" className="lingyu-no-drag min-h-7 cursor-pointer text-[#b4c4e0] underline" onClick={onSkip}>跳过讲解</button>
              {reading ? (
                <button type="button" className="lingyu-no-drag min-h-7 cursor-pointer font-semibold text-[#ffdb92]" onClick={() => { window.clearInterval(typingTimer.current); setEntered({ message, count: letters.length }); }}>显示全文</button>
              ) : (
                <>
                  {action && <button type="button" data-testid="coach-open-pet" className="lingyu-no-drag min-h-7 cursor-pointer font-semibold text-[#ffdb92]" onClick={action.run}>{action.label}</button>}
                  {onNext && <button type="button" data-testid="coach-next" className="lingyu-no-drag min-h-7 cursor-pointer font-semibold text-[#ffdb92]" onClick={onNext}>{nextLabel}</button>}
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </div>, document.body,
  );
}

export function FirstLaunchCoach(props: CoachProps) {
  return <RobotCoach {...props} message={getMessage(props)}
    action={props.step === 'pet' ? { label: '打开桌宠', run: props.onOpenPet } : undefined}
    nextLabel={props.step === 'planet' ? '进入地块' : props.hasNext ? '下一条' : '完成'}
    onNext={props.step === 'planet' ? props.onOpenTile : props.onNext} />;
}
