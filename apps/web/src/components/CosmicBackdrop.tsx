'use client';

import React, { useEffect, useRef } from 'react';

interface CosmicBackdropProps {
  dark: boolean;
  paused?: boolean;
  className?: string;
}

interface Star {
  x: number; // 0..1
  y: number; // 0..1
  size: 1 | 2;
  cross: boolean;
  phase: number;
  speed: number;
  color: string;
}

interface Meteor {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
  color: string;
}

interface Asteroid {
  x: number; // 0..1
  y: number; // 0..1
  speed: number;
  size: 2 | 3 | 4;
  tint: string;
  hi: string;
  driftY: number;
  phase: number;
}

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  color: string;
}

/**
 * 全屏 2.5D 复古像素宇宙昼夜背景（底图 + 16fps 轻量动态像素天象）
 * - 100% 铺满整个容器，彻底消除正方形星球画布的硬边界
 * - 白天：暖米白高空云海底图 + 斜向缓移像素陨石碎岩带 + 暖金微光尘埃
 * - 黑夜：深靛蓝像素星河底图 + 呼吸闪烁像素星群/十字星芒 + 间歇像素流星
 */
export function CosmicBackdrop({ dark, paused = false, className = '' }: CosmicBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;

    // 确定性伪随机，保证画面分布优雅且不抖动
    let seed = 20261224;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const starPalette = ['#f8fbff', '#dceaff', '#ffe9b8', '#c6d8ff', '#e4d4ff'];
    const stars: Star[] = Array.from({ length: 52 }, () => ({
      x: rand(),
      y: rand(),
      size: rand() > 0.72 ? 2 : 1,
      cross: rand() > 0.84,
      phase: rand() * Math.PI * 2,
      speed: 0.9 + rand() * 1.6,
      color: starPalette[Math.floor(rand() * starPalette.length)]!,
    }));

    const asteroids: Asteroid[] = Array.from({ length: 14 }, (_, i) => {
      const bandY = 0.14 + (i / 14) * 0.72 + (rand() - 0.5) * 0.08;
      return {
        x: rand(),
        y: Math.max(0.06, Math.min(0.94, bandY)),
        speed: 0.012 + rand() * 0.016,
        size: (rand() > 0.65 ? 4 : rand() > 0.35 ? 3 : 2) as 2 | 3 | 4,
        tint: rand() > 0.5 ? '#8e887f' : '#a29684',
        hi: rand() > 0.5 ? '#d8cfc0' : '#ebe1cf',
        driftY: 0.002 + rand() * 0.003,
        phase: rand() * Math.PI * 2,
      };
    });

    const dusts: Dust[] = Array.from({ length: 20 }, () => ({
      x: rand(),
      y: rand(),
      vx: 0.004 + rand() * 0.006,
      vy: (rand() - 0.5) * 0.002,
      phase: rand() * Math.PI * 2,
      color: rand() > 0.45 ? '#e9c37a' : '#c6d6e8',
    }));

    const meteors: Meteor[] = [
      { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, length: 22, color: '#fff4d6' },
      { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, length: 18, color: '#b8e8ff' },
    ];
    let nextMeteorAt = 1.4;

    const PIXEL_SCALE = 2; // 2x 像素颗粒，兼顾清晰像素感与极低像素填充开销
    let w = 1;
    let h = 1;

    const resize = () => {
      const rect = cv.getBoundingClientRect();
      const nw = Math.max(120, Math.floor(rect.width / PIXEL_SCALE));
      const nh = Math.max(90, Math.floor(rect.height / PIXEL_SCALE));
      if (nw !== w || nh !== h) {
        w = nw;
        h = nh;
        cv.width = w;
        cv.height = h;
      }
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(cv);

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (paused || (typeof document !== 'undefined' && document.hidden)) {
        last = now;
        return;
      }
      const deltaMs = now - last;
      if (deltaMs < 62) return; // ~16fps 节能像素帧率
      const dt = Math.min(0.12, Math.max(0, deltaMs / 1000));
      last = now;
      elapsed += dt;

      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);

      if (dark) {
        // 黑夜：呼吸闪烁像素星点 + 十字星芒 + 间歇流星
        for (const s of stars) {
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase));
          ctx.globalAlpha = twinkle;
          ctx.fillStyle = s.color;
          const sx = Math.floor(s.x * w);
          const sy = Math.floor(s.y * h);
          ctx.fillRect(sx, sy, s.size, s.size);
          if (s.cross && twinkle > 0.72) {
            ctx.globalAlpha = (twinkle - 0.55) * 0.9;
            ctx.fillRect(sx - 1, sy, 1, 1);
            ctx.fillRect(sx + s.size, sy, 1, 1);
            ctx.fillRect(sx, sy - 1, 1, 1);
            ctx.fillRect(sx, sy + s.size, 1, 1);
          }
        }

        // 间歇像素流星（从右上方斜向左下优雅划过）
        if (elapsed >= nextMeteorAt) {
          const slot = meteors.find((m) => !m.active);
          if (slot) {
            slot.active = true;
            slot.x = w * (0.35 + rand() * 0.6);
            slot.y = h * (0.04 + rand() * 0.32);
            const spd = 95 + rand() * 55;
            slot.vx = -spd * 0.88;
            slot.vy = spd * 0.48;
            slot.life = 0;
            slot.maxLife = 0.65 + rand() * 0.35;
            slot.length = 14 + Math.floor(rand() * 12);
            slot.color = rand() > 0.45 ? '#fff3d1' : '#a8e6ff';
          }
          nextMeteorAt = elapsed + 2.4 + rand() * 3.4;
        }

        for (const m of meteors) {
          if (!m.active) continue;
          m.life += dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.life >= m.maxLife || m.x < -30 || m.y > h + 30) {
            m.active = false;
            continue;
          }
          const fade = Math.sin((m.life / m.maxLife) * Math.PI);
          const norm = Math.hypot(m.vx, m.vy) || 1;
          const dx = -m.vx / norm;
          const dy = -m.vy / norm;
          for (let step = 0; step < m.length; step++) {
            const ratio = 1 - step / m.length;
            ctx.globalAlpha = fade * ratio * 0.92;
            ctx.fillStyle = step === 0 ? '#ffffff' : m.color;
            const px = Math.round(m.x + dx * step);
            const py = Math.round(m.y + dy * step);
            ctx.fillRect(px, py, step < 2 ? 2 : 1, step < 2 ? 2 : 1);
          }
        }
      } else {
        // 白天：斜向缓移像素陨石碎岩带 + 暖金微光尘埃
        for (const d of dusts) {
          d.x = (d.x + d.vx * dt) % 1;
          d.y = (d.y + d.vy * dt + 1) % 1;
          const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 1.4 + d.phase));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = d.color;
          ctx.fillRect(Math.floor(d.x * w), Math.floor(d.y * h), 1, 1);
        }

        for (const a of asteroids) {
          a.x += a.speed * dt;
          a.y -= a.driftY * dt; // 沿左下 -> 右上星环轨道优雅掠过
          if (a.x > 1.06 || a.y < -0.06) {
            a.x = -0.06;
            a.y = 0.24 + ((a.y + 0.53) % 0.72);
          }
          const ax = Math.round(a.x * w);
          const ay = Math.round(a.y * h + Math.sin(elapsed * 0.9 + a.phase) * 1.1);
          // 沿轨道的极淡香槟金星尘尾迹
          ctx.globalAlpha = 0.18;
          ctx.fillStyle = a.hi;
          ctx.fillRect(ax - a.size - 2, ay + 1, a.size + 1, 1);
          ctx.globalAlpha = 0.10;
          ctx.fillRect(ax - a.size - 6, ay + 2, 4, 1);
          // 立体多像素小陨石块（不规则斜切轮廓 + 受光亮面 + 暗面阴影）
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = a.tint;
          ctx.fillRect(ax, ay, a.size, a.size);
          if (a.size >= 3) {
            ctx.fillRect(ax + 1, ay - 1, a.size - 1, 1);
            ctx.fillRect(ax - 1, ay + 1, 1, a.size - 1);
          }
          ctx.globalAlpha = 0.90;
          ctx.fillStyle = a.hi;
          ctx.fillRect(ax, ay, Math.max(1, a.size - 1), 1);
        }
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [dark, paused]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* 静态像素宇宙底图（昼夜平滑淡入切换，100% 铺满整个容器无硬边） */}
      <img
        src="/assets/bg-planet-day.png"
        alt=""
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
          dark ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ imageRendering: 'pixelated' }}
      />
      <img
        src="/assets/bg-planet-night.png"
        alt=""
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
          dark ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ imageRendering: 'pixelated' }}
      />
      {/* 顶部/底部轻微柔雾融合，确保 HUD 与星球始终清晰可读 */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: dark
            ? 'radial-gradient(circle at 50% 50%, rgba(11,16,34,0.08) 0%, rgba(8,12,24,0.34) 100%)'
            : 'radial-gradient(circle at 50% 50%, rgba(255,252,245,0.04) 0%, rgba(235,230,218,0.22) 100%)',
        }}
      />
      {/* 全屏动态像素天象层（16fps） */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}
