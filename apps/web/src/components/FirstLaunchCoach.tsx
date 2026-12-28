'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { paintRobotRocket } from '@/renderer/companionRobot';

export type FirstLaunchStep = 'planet' | 'tile' | 'note' | 'sync' | 'usage' | 'share' | 'pet';

interface CoachProps {
  step: FirstLaunchStep;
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

function getMessage({ step, todayTokens, tileTokens, litDays, growth, lit, demo }: CoachProps): string {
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
      return '点「桌宠」，我就可以到小窗里陪你写代码啦。';
  }
}

function CoachRocket() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 36, 56);
    paintRobotRocket((x, y, [r, g, b]) => {
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(18 + x * 2, 35 + y * 2, 2, 2);
    }, 0);
  }, []);
  return (
    <canvas
      ref={canvas}
      width={36}
      height={56}
      aria-hidden="true"
      className="h-14 w-9 shrink-0 motion-safe:animate-[lyCoachHover_2s_ease-in-out_infinite] [image-rendering:pixelated]"
    />
  );
}

export function FirstLaunchCoach(props: CoachProps) {
  const { step, onNext, onSkip, onOpenTile } = props;
  const message = getMessage(props);
  const letters = Array.from(message);
  const [entered, setEntered] = useState<{ message: string; count: number }>({ message: '', count: 0 });
  const [point, setPoint] = useState<{ top: number; left: number; target: DOMRect | null } | null>(null);
  const card = useRef<HTMLDivElement>(null);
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
    const anchor = ['planet', 'tile'].includes(step) ? null : document.querySelector(`[data-tour-anchor="${step}"]`);
    const place = () => {
      const box = card.current;
      if (!box) return;
      const target = anchor?.getBoundingClientRect();
      const visible = target && target.width > 0 && target.height > 0 &&
        target.bottom <= window.innerHeight && target.right <= window.innerWidth && target.top >= 0 && target.left >= 0
        ? target : null;
      const clamp = (v: number, max: number) => Math.max(12, Math.min(v, max - 12));
      const left = clamp(visible ? visible.left + (visible.width - box.offsetWidth) / 2 : window.innerWidth - box.offsetWidth - 32,
        window.innerWidth - box.offsetWidth);
      const defaultTop = Math.min(window.innerHeight * 0.16, 132);
      const targetTop = visible && visible.top >= box.offsetHeight + 28 ? visible.top - box.offsetHeight - 16 : (visible?.bottom ?? defaultTop) + 16;
      setPoint({ left, top: clamp(targetTop, window.innerHeight - box.offsetHeight), target: visible });
    };
    const observer = new ResizeObserver(place);
    if (card.current) observer.observe(card.current);
    if (anchor) observer.observe(anchor);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [step]);

  const count = entered.message === message ? entered.count : 0;
  const reading = count < letters.length;
  return (
    <div className="pointer-events-none fixed inset-0 z-[48]" data-testid="first-launch-coach" data-coach-step={step}>
      {point?.target && (
        <span
          aria-hidden="true"
          className="absolute border-2 border-[#ffdb92] shadow-[2px_2px_0_#111827] motion-safe:transition-all motion-safe:duration-300"
          style={{ top: point.target.top - 3, left: point.target.left - 3, width: point.target.width + 6, height: point.target.height + 6 }}
        />
      )}
      <div
        ref={card}
        className="pointer-events-auto absolute flex w-[min(344px,calc(100vw_-_24px))] items-center gap-2 border border-[#52678d] bg-[#161f36] px-3 py-2.5 text-[#f5efe0] shadow-[3px_3px_0_#090d16] motion-safe:transition-[top,left] motion-safe:duration-300"
        style={{ left: point?.left ?? 12, top: point?.top ?? 90 }}
      >
        <CoachRocket />
        <div className="min-w-0 flex-1">
          <p className="sr-only" role="status">{message}</p>
          <p aria-hidden="true" className="grid text-[13px] leading-relaxed sm:text-sm">
            <span className="invisible col-start-1 row-start-1">{message}</span>
            <span className="col-start-1 row-start-1" data-testid="coach-typed">{letters.slice(0, count).join('')}</span>
          </p>
          <div className="mt-1 flex flex-wrap justify-end gap-x-3 text-xs">
            <button type="button" className="min-h-8 cursor-pointer text-[#b4c4e0] underline underline-offset-4" onClick={onSkip}>跳过讲解</button>
            {reading ? (
              <button type="button" className="min-h-8 cursor-pointer font-semibold text-[#ffdb92]" onClick={() => { window.clearInterval(typingTimer.current); setEntered({ message, count: letters.length }); }}>
                显示全文
              </button>
            ) : (
              <button
                type="button"
                data-testid="coach-next"
                className="min-h-8 cursor-pointer font-semibold text-[#ffdb92]"
                onClick={step === 'planet' ? onOpenTile : onNext}
              >
                {step === 'planet' ? '进入地块' : step === 'pet' || (step === 'share' && props.demo) ? '完成' : '下一条'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
