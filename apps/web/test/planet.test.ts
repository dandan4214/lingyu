import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

test('136 套奇观命名唯一、非空、简短自然且无 AI 味禁用词', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const regPath = path.resolve(dir, '../public/assets/landmarks/registry.json');
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf8')) as {
    landmarks: Array<{ id: string; name: string }>;
  };
  const banned = ['秘境', '圣境', '圣丘', '圣坛', '穹顶', '苍穹', '星辉', '矩阵', '赋能', '沉浸', '水化', '冰雪大世界', '佛怒', '奇观'];
  assert.equal(reg.landmarks.length, 136);
  const seen = new Set<string>();
  for (const lm of reg.landmarks) {
    const name = (lm.name ?? '').trim();
    assert.ok(name.length >= 3 && name.length <= 7, `unexpected landmark name length (${lm.id}): ${name}`);
    assert.ok(!seen.has(name), `duplicate landmark name: ${name}`);
    seen.add(name);
    for (const bad of banned) {
      assert.ok(!name.includes(bad), `landmark ${lm.id} contains banned word ${bad}: ${name}`);
    }
  }
  assert.equal(seen.size, 136);
});
