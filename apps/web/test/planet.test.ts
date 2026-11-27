import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlanet } from '@lingyu/engine';
import { computeAlignAngles } from '../src/renderer/planetRenderer.ts';

test('computeAlignAngles：任意球面地皮中心均沿最短路径精确正向转至镜头正前方 (0, 0, +1)', () => {
  const planet = generatePlanet('LY-ALIGN-CHECK');
  for (const tile of planet.tiles) {
    const curY = 1.2;
    const { targetY, targetX } = computeAlignAngles(tile.center, curY);

    // 必须走最短角路径（|targetY - curY| <= π）
    assert.ok(Math.abs(targetY - curY) <= Math.PI + 1e-6, `tile ${tile.index} took long way around`);

    // 仅测试非极点钳位区间内的地皮精确对准 (0, 0, +1)
    if (Math.abs(tile.center.y) < 0.9) {
      const cosY = Math.cos(targetY), sinY = Math.sin(targetY);
      const cosX = Math.cos(targetX), sinX = Math.sin(targetX);
      const { x, y, z } = tile.center;
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      assert.ok(Math.abs(x1) < 1e-5, `x1=${x1}`);
      assert.ok(Math.abs(y2) < 1e-5, `y2=${y2}`);
      assert.ok(z2 > 0.999, `z2=${z2}`);
    }
  }
});
