'use client';

import { useEffect, useRef } from 'react';

const WIDTH = 112;
const HEIGHT = 90;

export function CoachInstallPackage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let elapsed = 0;
    let previous = 0;

    const face = (color: string, points: number[][]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [i, [x, y]] of points.entries()) {
        if (i === 0) ctx.moveTo(x!, y!);
        else ctx.lineTo(x!, y!);
      }
      ctx.closePath();
      ctx.fill();
    };

    function draw(time: number) {
      if (!ctx || !node) return;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      const cast = Math.min(1, time / 0.48);
      const pull = Math.max(0, Math.min(1, (time - 0.72) / 0.85));
      const eased = pull * pull * (3 - 2 * pull);
      const swing = time > 1.57 && time < 4 ? Math.sin((time - 1.57) * 8) * Math.max(0, 3 - time * .72) : 0;
      const hookX = Math.round(38 + 48 * cast - 14 * eased + swing);
      const hookY = Math.round(58 - 22 * Math.sin(cast * Math.PI) - 23 * eased);
      const rodX = Math.round(40 + 17 * cast - 4 * eased);
      const rodY = Math.round(40 - 19 * Math.sin(cast * Math.PI) - 13 * eased);

      ctx.lineWidth = 1;
      ctx.strokeStyle = '#bddaff';
      ctx.beginPath();
      ctx.moveTo(rodX + .5, rodY + .5);
      ctx.quadraticCurveTo(hookX + 3, rodY + (pull === 0 ? 14 : 2), hookX + .5, hookY + .5);
      ctx.stroke();
      ctx.strokeStyle = '#b49bff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(31, 54);
      ctx.quadraticCurveTo(rodX - 9, rodY + 5, rodX, rodY);
      ctx.stroke();

      if (time >= .56) {
        const x = hookX;
        const y = hookY + 4;
        ctx.fillStyle = '#fff1ac';
        ctx.fillRect(x - 1, hookY, 3, 5);
        face('#7cdaff', [[x, y], [x + 22, y + 11], [x, y + 22], [x - 22, y + 11]]);
        face('#30598d', [[x - 22, y + 11], [x, y + 22], [x, y + 38], [x - 22, y + 27]]);
        face('#534998', [[x, y + 22], [x + 22, y + 11], [x + 22, y + 27], [x, y + 38]]);
        face('#c1f7ff', [[x, y + 1], [x + 22, y + 11], [x + 20, y + 12], [x, y + 3], [x - 20, y + 12], [x - 22, y + 11]]);
        face('#ffdd82', [[x - 5, y + 5], [x + 11, y + 13], [x + 7, y + 15], [x - 9, y + 7]]);
        ctx.fillStyle = '#fff6b5';
        ctx.fillRect(x + 2, y + 25, 4, 3);
        ctx.fillStyle = '#86dfff';
        ctx.fillRect(x - 12, y + 24, 7, 2);
      }
      node.dataset.phase = time < .56 ? 'cast' : time < 1.57 ? 'lift' : 'suspended';
    }

    const frame = (now: number) => {
      if (!document.hidden && previous) elapsed += Math.min(50, now - previous);
      previous = now;
      draw(motion.matches ? 4 : elapsed / 1000);
      if (!motion.matches && elapsed < 4000) raf = requestAnimationFrame(frame);
    };
    const restart = () => {
      cancelAnimationFrame(raf);
      if (motion.matches) draw(4);
      else raf = requestAnimationFrame(frame);
    };
    restart();
    motion.addEventListener('change', restart);
    return () => {
      cancelAnimationFrame(raf);
      motion.removeEventListener('change', restart);
    };
  }, []);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true"
    data-testid="coach-install-package" className="block h-[90px] w-[112px] [image-rendering:pixelated]" />;
}
