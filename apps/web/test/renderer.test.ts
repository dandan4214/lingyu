import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDIUM_REGISTRY, AMBIENCE_REGISTRY } from '../src/renderer/palettes.ts';

test('MEDIUM_REGISTRY 完整覆盖全部 8 种介质', () => {
  const keys = Object.keys(MEDIUM_REGISTRY).sort();
  assert.deepEqual(keys, ['coast', 'ice', 'land', 'lava', 'sand', 'starlight', 'swamp', 'water']);
  for (const k of keys) {
    const cfg = MEDIUM_REGISTRY[k as keyof typeof MEDIUM_REGISTRY];
    assert.ok(cfg.subsurfaceLabel.length > 0);
  }
});

test('AMBIENCE_REGISTRY 完整覆盖 4 种时段氛围', () => {
  assert.deepEqual(Object.keys(AMBIENCE_REGISTRY).sort(), ['dusk', 'morning', 'night', 'noon']);
  assert.equal(AMBIENCE_REGISTRY.night.isDark, true);
  assert.equal(AMBIENCE_REGISTRY.noon.isDark, false);
});
