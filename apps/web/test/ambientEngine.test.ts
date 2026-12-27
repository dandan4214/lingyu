import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediumType } from '@lingyu/engine';
import {
  AmbientSoundEngine,
  BIOME_LOWPASS_CUTOFF_HZ,
  BIOME_SOUNDSCAPE_LABELS,
  DEFAULT_AUDIO_PREFERENCES,
  clampVolume,
  getBiomeSoundscapeLabel,
  parseStoredPreferences,
  playUiChime,
} from '../src/audio/ambientEngine.ts';

const EXPECTED_ASMR_LABELS: Record<MediumType, string> = {
  water: '水域 · 远海缓浪',
  coast: '滨海 · 潮拍礁岸',
  swamp: '毒沼 · 暖沼咕嘟',
  land: '陆地 · 林风拂叶',
  sand: '流沙 · 沙漏细流',
  lava: '岩浆 · 熔流低涌',
  ice: '冰海 · 冰川轻吟',
  starlight: '星海 · 深空星息',
};

const ALL_BIOMES = Object.keys(EXPECTED_ASMR_LABELS) as MediumType[];

test('默认音量为 0.35 且 8 大地貌低通截止频率均在 350Hz–1400Hz 暖色区间', () => {
  assert.equal(DEFAULT_AUDIO_PREFERENCES.volume, 0.35);
  assert.equal(DEFAULT_AUDIO_PREFERENCES.ambientEnabled, true);
  assert.equal(DEFAULT_AUDIO_PREFERENCES.lofiEnabled, true);

  for (const biome of ALL_BIOMES) {
    const cutoff = BIOME_LOWPASS_CUTOFF_HZ[biome];
    assert.ok(
      cutoff >= 350 && cutoff <= 1400,
      `expected ${biome} lowpass cutoff in [350, 1400], got ${cutoff}`,
    );
  }
  assert.ok(BIOME_LOWPASS_CUTOFF_HZ.coast <= 1350);
});

test('BIOME_SOUNDSCAPE_LABELS 完整覆盖 8 大地貌 ASMR 声景名且文案一致', () => {
  for (const biome of ALL_BIOMES) {
    const meta = BIOME_SOUNDSCAPE_LABELS[biome];
    assert.ok(meta, `missing soundscape meta for ${biome}`);
    assert.ok(meta.title.length > 0);
    assert.ok(meta.subtitle.length > 0);
    assert.equal(meta.fullLabel, EXPECTED_ASMR_LABELS[biome]);
    assert.equal(getBiomeSoundscapeLabel(biome), EXPECTED_ASMR_LABELS[biome]);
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
  assert.equal(initial.volume, 0.35);

  const states: string[] = [];
  const unsubscribe = engine.subscribe((next) => {
    states.push(
      `${next.biome}:${next.isDark ? 'dark' : 'day'}:${next.volume}:${next.ambientEnabled}:${next.lofiEnabled}`,
    );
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

test('AmbientSoundEngine 静音后会在淡出结束挂起 AudioContext，且 close() 清理定时器', async () => {
  let suspendCount = 0;
  let resumeCount = 0;
  let closeCount = 0;

  const makeParam = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });

  const makeNode = () => ({
    gain: makeParam(),
    frequency: makeParam(),
    Q: makeParam(),
    threshold: makeParam(),
    knee: makeParam(),
    ratio: makeParam(),
    attack: makeParam(),
    release: makeParam(),
    type: 'sine',
    loop: false,
    buffer: null as unknown,
    connect() {},
    disconnect() {},
    start() {},
    stop() {},
  });

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    sampleRate = 44100;
    destination = {};
    createGain = () => makeNode();
    createBiquadFilter = () => makeNode();
    createDynamicsCompressor = () => makeNode();
    createOscillator = () => makeNode();
    createBufferSource = () => makeNode();
    createBuffer = (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    });
    suspend = async () => {
      suspendCount += 1;
      this.state = 'suspended';
    };
    resume = async () => {
      resumeCount += 1;
      this.state = 'running';
    };
    close = async () => {
      closeCount += 1;
      this.state = 'closed';
    };
  }

  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const prevWindow = g.window;
  g.window = { AudioContext: MockAudioContext };

  try {
    const engine = new AmbientSoundEngine('coast', false);
    const ok = await engine.setEnabled(true);
    assert.equal(ok, true);

    await engine.setEnabled(false);
    await new Promise((r) => setTimeout(r, 320));
    assert.equal(suspendCount, 1, '静音淡出后应自动 suspend AudioContext 释放 CPU');

    const okAgain = await engine.setEnabled(true);
    assert.equal(okAgain, true);
    assert.equal(resumeCount, 1, '再次开启应调用 resume 恢复 AudioContext');

    engine.close();
    assert.equal(closeCount, 1, 'close() 应释放底层 AudioContext');
  } finally {
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
  }
});
