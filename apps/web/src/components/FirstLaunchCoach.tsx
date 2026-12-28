'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { paintRobotRocket } from '@/renderer/companionRobot';

export type FirstLaunchStep = 'planet' | 'tile' | 'note' | 'sync' | 'usage' | 'share' | 'pet';

interface CoachProps {
  step: FirstLaunchStep;
  sceneRef: RefObject<HTMLElement | null>;
  inTransit: boolean;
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
  onSkip: () => void;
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

const ROCKET_W = 36;
const ROCKET_H = 56;

function CoachRocket({ talking }: { talking: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const speaking = useRef(talking);
  speaking.current = talking;

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let last = -Infinity;
    function draw(time: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, ROCKET_W, ROCKET_H);
      const nod = speaking.current && !motion.matches ? Math.round(Math.sin(time * 14)) * 2 : 0;
      const blink = !motion.matches && Math.floor(time * 12) % 31 === 30;
      paintRobotRocket((x, y, [r, g, b]) => {
        ctx.fillStyle = blink && y === -10 && Math.abs(x) === 1 ? '#1d2436' : `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(18 + x * 2, 35 + y * 2 + nod, 2, 2);
      }, time);
    }
    const animate = (now: number) => {
      raf = window.requestAnimationFrame(animate);
      if (document.hidden || now - last < 65) return;
      last = now;
      draw(now / 1000);
    };
    const reset = () => {
      window.cancelAnimationFrame(raf);
      draw(0);
      if (!motion.matches) raf = window.requestAnimationFrame(animate);
    };
    reset();
    motion.addEventListener('change', reset);
    return () => {
      motion.removeEventListener('change', reset);
      window.cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <canvas
      ref={canvas}
      width={ROCKET_W}
      height={ROCKET_H}
      aria-hidden="true"
      className="block h-14 w-9 motion-safe:animate-[lyCoachHover_2s_ease-in-out_infinite] [image-rendering:pixelated]"
    />
  );
}

interface Layout {
  scene: HTMLElement;
  left: number;
  top: number;
  width: number;
  height: number;
  flightLeft: number;
  flightTop: number;
  target: DOMRect | null;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function FirstLaunchCoach(props: CoachProps) {
  const { step, sceneRef, inTransit, onNext, onSkip, onOpenTile, onOpenPet } = props;
  const message = getMessage(props);
  const letters = Array.from(message);
  const [entered, setEntered] = useState<{ message: string; count: number }>({ message: '', count: 0 });
  const [layout, setLayout] = useState<Layout | null>(null);
  const [hasDeparted, setHasDeparted] = useState(false);
  const [reduceFlight, setReduceFlight] = useState(false);
  const typingTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let count = 0;
    setEntered({ message, count: reduced ? letters.length : 0 });
    if (reduced) return;
    const timer = window.setInterval(() => {
      count = Math.min(letters.length, count + 1);
      setEntered({ message, count });
      if (count === letters.length) window.clearInterval(timer);
    }, 27);
    typingTimer.current = timer;
    return () => window.clearInterval(timer);
  }, [message, letters.length]);

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const anchor = document.querySelector(`[data-tour-anchor="${step}"]`);
    const place = () => {
      const rect = scene.getBoundingClientRect();
      const left = Math.max(0, rect.left);
      const right = Math.min(window.innerWidth, rect.right);
      const top = Math.max(0, rect.top);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      if (right - left < 90 || bottom - top < 60) return;
      const border = 10;
      const targetRect = anchor?.getBoundingClientRect();
      const target = targetRect && targetRect.width > 0 && targetRect.height > 0 &&
        targetRect.bottom <= window.innerHeight && targetRect.right <= window.innerWidth &&
        targetRect.top >= 0 && targetRect.left >= 0 ? targetRect : null;
      const width = Math.min(312, Math.floor(right - left - border * 2));
      const toolbarTarget = Boolean(target && target.top < top);
      const cardTop = top + (bottom - top >= 220 ? (toolbarTarget ? 106 : 70) : border);
      const flightX = target ? target.left + target.width / 2 - ROCKET_W / 2
        : rect.left + rect.width * (step === 'tile' ? 0.36 : 0.25) - ROCKET_W / 2;
      const flightY = target ? (toolbarTarget ? top + 48 : target.top - ROCKET_H - 17)
        : rect.top + rect.height * (step === 'tile' ? 0.61 : 0.50) - ROCKET_H / 2;
      setLayout({
        scene,
        left: right - width - border,
        top: cardTop,
        width,
        height: Math.floor(bottom - cardTop - border),
        flightLeft: clamp(flightX, left + 6, right - ROCKET_W - 6) - rect.left,
        flightTop: clamp(flightY, top + 4, bottom - ROCKET_H - 8) - rect.top,
        target,
      });
    };
    const observer = new ResizeObserver(place);
    observer.observe(scene);
    if (anchor) observer.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [sceneRef, step, inTransit]);

  const positioned = layout !== null;
  useEffect(() => {
    if (!positioned) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceFlight(motion.matches);
    update();
    motion.addEventListener('change', update);
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setHasDeparted(true));
    });
    return () => {
      motion.removeEventListener('change', update);
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [positioned]);

  const count = entered.message === message ? entered.count : 0;
  const reading = count < letters.length;
  if (!layout) return null;
  return (
    <>
      {createPortal(
        <div className="pointer-events-none absolute inset-0 z-[34] overflow-hidden" aria-hidden="true">
          <div
            data-testid="coach-rocket"
            className="absolute motion-safe:transition-[top,left] motion-safe:duration-700 motion-safe:ease-in-out"
            style={{ left: hasDeparted || reduceFlight ? layout.flightLeft : -ROCKET_W, top: layout.flightTop }}
          >
            <CoachRocket talking={!inTransit && reading} />
          </div>
        </div>,
        layout.scene,
      )}
      {!inTransit && createPortal(
        <div className="pointer-events-none fixed inset-0 z-[48]" data-testid="first-launch-coach" data-coach-step={step}>
          {layout.target && (
            <span
              aria-hidden="true"
              data-testid="coach-target"
              className="absolute border-2 border-[#ffdb92] shadow-[2px_2px_0_#111827]"
              style={{
                top: Math.max(0, layout.target.top - 2),
                left: Math.max(0, layout.target.left - 2),
                width: Math.min(layout.target.width + 4, window.innerWidth - Math.max(0, layout.target.left - 2)),
                height: Math.min(layout.target.height + 4, window.innerHeight - Math.max(0, layout.target.top - 2)),
              }}
            />
          )}
          <section
            aria-label="小机器人对话"
            data-testid="coach-bubble"
            className="absolute flex flex-col border border-[#52678d] bg-[#161f36] px-3 py-2 text-[#f5efe0] shadow-[2px_2px_0_#090d16]"
            style={{ left: layout.left, top: layout.top, width: layout.width, maxHeight: layout.height }}
          >
            <span aria-hidden="true" className="absolute -bottom-1 -left-1 h-2 w-2 border-b border-l border-[#52678d] bg-[#161f36]" />
            <p className="sr-only" role="status">{message}</p>
            <p aria-hidden="true" className="pointer-events-auto grid min-h-0 overflow-y-auto text-[13px] leading-relaxed sm:text-sm">
              <span className="invisible col-start-1 row-start-1">{message}</span>
              <span className="col-start-1 row-start-1" data-testid="coach-typed">{letters.slice(0, count).join('')}</span>
            </p>
            <div className="pointer-events-auto mt-1 flex shrink-0 flex-wrap justify-end gap-x-3 text-xs">
              <button type="button" className="min-h-8 cursor-pointer text-[#b4c4e0] underline underline-offset-4" onClick={onSkip}>跳过讲解</button>
              {reading ? (
                <button type="button" className="min-h-8 cursor-pointer font-semibold text-[#ffdb92]" onClick={() => { window.clearInterval(typingTimer.current); setEntered({ message, count: letters.length }); }}>
                  显示全文
                </button>
              ) : (
                <>
                  {step === 'pet' && (
                    <button type="button" data-testid="coach-open-pet" className="min-h-8 cursor-pointer font-semibold text-[#ffdb92]" onClick={onOpenPet}>
                      打开桌宠
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="coach-next"
                    className="min-h-8 cursor-pointer font-semibold text-[#ffdb92]"
                    onClick={step === 'planet' ? onOpenTile : onNext}
                  >
                    {step === 'planet' ? '进入地块' : props.hasNext ? '下一条' : '完成'}
                  </button>
                </>
              )}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
