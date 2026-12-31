'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

export const INSTALL_PACKAGE_WIDTH = 48;
export const INSTALL_PACKAGE_HEIGHT = 48;

export function CoachInstallPackage({ x, y, viewportBottom }: {
  x: number;
  y: number;
  viewportBottom: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;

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

    // The original isometric package, drawn once at native pixel resolution.
    const x = INSTALL_PACKAGE_WIDTH / 2;
    const y = 7;
    ctx.fillStyle = '#fff1ac';
    ctx.fillRect(x - 1, y - 4, 3, 5);
    face('#7cdaff', [[x, y], [x + 22, y + 11], [x, y + 22], [x - 22, y + 11]]);
    face('#30598d', [[x - 22, y + 11], [x, y + 22], [x, y + 38], [x - 22, y + 27]]);
    face('#534998', [[x, y + 22], [x + 22, y + 11], [x + 22, y + 27], [x, y + 38]]);
    face('#c1f7ff', [[x, y + 1], [x + 22, y + 11], [x + 20, y + 12], [x, y + 3], [x - 20, y + 12], [x - 22, y + 11]]);
    face('#ffdd82', [[x - 5, y + 5], [x + 11, y + 13], [x + 7, y + 15], [x - 9, y + 7]]);
    ctx.fillStyle = '#fff6b5';
    ctx.fillRect(x + 2, y + 25, 4, 3);
    ctx.fillStyle = '#86dfff';
    ctx.fillRect(x - 12, y + 24, 7, 2);
  }, []);
  return <canvas ref={canvas} width={INSTALL_PACKAGE_WIDTH} height={INSTALL_PACKAGE_HEIGHT} aria-hidden="true"
    data-testid="coach-install-package" className="coach-install-package"
    style={{ left: x, top: y, '--package-rise': `${Math.max(0, viewportBottom - y) + 4}px` } as CSSProperties} />;
}
