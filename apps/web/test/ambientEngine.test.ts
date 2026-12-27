import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediumType } from '@lingyu/engine';
import {
  AmbientSoundEngine,
  BIOME_SOUNDSCAPE_LABELS,
  DEFAULT_AUDIO_PREFERENCES,
  clampVolume,
  getBiomeSoundscapeLabel,
  parseStoredPreferences,
  playUiChime,
} from '../src/audio/ambientEngine.ts';

const ALL_BIOMES: MediumType[] = [
  'coast',
  'water',
  'land',
  'sand',
  'lava',
  'swamp',
  'ice',
  'starlight',
];

test('BIOME_SOUNDSCAPE_LABELS 完整覆盖 8 大地貌且无空文案', () => {
  for (const biome of ALL_BIOMES) {
    const meta = BIOME_SOUNDSCAPE_LABELS[biome];
    assert.ok(meta, `missing soundscape meta for ${biome}`);
    assert.ok(meta.title.length > 0);
    assert.ok(meta.subtitle.length > 0);
    assert.equal(getBiomeSoundscapeLabel(biome), meta.fullLabel);
  }
});

test('clampVolume 与 parseStoredPreferences 对非法/越界值安全降级', () => {
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(1.8), 1);
  assert.equal(clampVolume(Number.NaN), DEFAULT_AUDIO_PREFERENCES.volume);
  assert.equal(clampVolume(0.456), 0.46);

  assert.deepEqual(parseStoredPreferences(null), DEFAULT_AUDIO_PREFERENCES);
  assert.deepEqual(parseStoredPreferences('{bad json'), DEFAULT_AUDIO_PREFERENCES);
  assert.deepEqual(
    parseStoredPreferences(
      JSON.stringify({ volume: 0.8, ambientEnabled: false, lofiEnabled: true }),
    ),
    { volume: 0.8, ambientEnabled: false, lofiEnabled: true },
  );
  assert.deepEqual(
    parseStoredPreferences(JSON.stringify({ volume: 9, ambientEnabled: 'yes' })),
    {
      volume: 1,
      ambientEnabled: DEFAULT_AUDIO_PREFERENCES.ambientEnabled,
      lofiEnabled: DEFAULT_AUDIO_PREFERENCES.lofiEnabled,
    },
  );
});

test('AmbientSoundEngine 在 SSR/无 AudioContext 环境下默认静音、状态可更新且安全降级', async () => {
  const engine = new AmbientSoundEngine('lava', true);
  const initial = engine.getState();

  assert.equal(initial.enabled, false);
  assert.equal(initial.supported, false);
  assert.equal(initial.biome, 'lava');
  assert.equal(initial.isDark, true);
  assert.equal(initial.volume, DEFAULT_AUDIO_PREFERENCES.volume);

  const states: string[] = [];
  const unsubscribe = engine.subscribe((next) => {
    states.push(`${next.biome}:${next.isDark ? 'dark' : 'day'}:${next.volume}:${next.ambientEnabled}:${next.lofiEnabled}`);
  });

  // 无浏览器 AudioContext 时开启不会抛错，且保持静音
  const started = await engine.setEnabled(true);
  assert.equal(started, false);
  assert.equal(engine.getState().enabled, false);

  // 地貌、日夜、音量与子开关状态均可正常切换并通知订阅者
  engine.setBiome('starlight');
  engine.setDarkMode(false);
  engine.setVolume(0.72);
  engine.setAmbientEnabled(false);
  engine.setLofiEnabled(false);

  const updated = engine.getState();
  assert.equal(updated.biome, 'starlight');
  assert.equal(updated.isDark, false);
  assert.equal(updated.volume, 0.72);
  assert.equal(updated.ambientEnabled, false);
  assert.equal(updated.lofiEnabled, false);
  assert.ok(states.length >= 5);

  // SSR 下调用微音效与 close() 均不抛错
  assert.doesNotThrow(() => playUiChime('lock'));
  assert.doesNotThrow(() => engine.playUiChime('grow'));
  assert.doesNotThrow(() => engine.close());

  unsubscribe();
});
