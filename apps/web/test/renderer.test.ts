import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTileBlueprint, resolveTileState, type MediumType } from '@lingyu/engine';
import { MEDIUM_REGISTRY, AMBIENCE_REGISTRY, mix, type RGB } from '../src/renderer/palettes.ts';
import { buildSpriteFromSlot } from '../src/renderer/sprites.ts';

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

test('buildSpriteFromSlot：8 种介质全量物种与等距建筑调色板绝不越界（零 undefined）', () => {
  const ambTone = (c: RGB): RGB => mix(c, [255, 240, 220], 0.1);
  const allMedia: MediumType[] = ['land', 'coast', 'water', 'lava', 'sand', 'swamp', 'ice', 'starlight'];
  for (const m of allMedia) {
    for (let s = 0; s < 5; s++) {
      const bp = buildTileBlueprint(`SPRITE-SMOKE-${m}-${s}`, m);
      const st = resolveTileState(bp, 8_000_000, 15, 'noon', { forceEasterEgg: true });
      for (const slot of st.activeSlots) {
        const sp = buildSpriteFromSlot(slot, 160, 120, 1, ambTone);
        assert.ok(sp.n > 0, `物种 ${slot.species} 应生成有效像素`);
      }
    }
  }
  const sampleSlot = resolveTileState(buildTileBlueprint('SPRITE-BASE', 'land'), 8_000_000, 15, 'noon').activeSlots[0]!;
  for (const species of ['pyramid', 'desertPalace', 'sandCastle', 'sandstoneArch', 'teahouse', 'pagoda', 'beachHut', 'stiltHouse', 'igloo']) {
    const sp = buildSpriteFromSlot({ ...sampleSlot, species }, 160, 120, 1, ambTone);
    assert.ok(sp.n > 0, `建筑 ${species} 应生成有效像素`);
  }
});
