import type { MediumType } from '@lingyu/engine';

export type UiChimeKind = 'lock' | 'grow' | 'select';

export interface BiomeSoundscapeMeta {
  title: string;
  subtitle: string;
  fullLabel: string;
}

export const BIOME_SOUNDSCAPE_LABELS: Record<MediumType, BiomeSoundscapeMeta> = {
  coast: {
    title: '滨海',
    subtitle: '潮汐海浪',
    fullLabel: '滨海 · 潮汐海浪',
  },
  water: {
    title: '水域',
    subtitle: '静水涟漪',
    fullLabel: '水域 · 静水涟漪',
  },
  land: {
    title: '陆地',
    subtitle: '林间微风',
    fullLabel: '陆地 · 林间微风',
  },
  sand: {
    title: '流沙',
    subtitle: '荒漠远风',
    fullLabel: '流沙 · 荒漠远风',
  },
  lava: {
    title: '岩浆',
    subtitle: '暖炉篝火',
    fullLabel: '岩浆 · 暖炉篝火',
  },
  swamp: {
    title: '毒沼',
    subtitle: '细雨夜幕',
    fullLabel: '毒沼 · 细雨夜幕',
  },
  ice: {
    title: '冰海',
    subtitle: '极地雪风',
    fullLabel: '冰海 · 极地雪风',
  },
  starlight: {
    title: '星海',
    subtitle: '深空微风',
    fullLabel: '星海 · 深空微风',
  },
};

export interface AmbientAudioPreferences {
  volume: number;
  ambientEnabled: boolean;
  lofiEnabled: boolean;
}

export interface AmbientAudioState extends AmbientAudioPreferences {
  /** 运行时总开关：默认 false（静音），绝不未经用户点击自动发声 */
  enabled: boolean;
  biome: MediumType;
  isDark: boolean;
  supported: boolean;
}

export const AUDIO_PREFS_STORAGE_KEY = 'lingyu:ambient-audio:v1';
export const CROSSFADE_SECONDS = 1.2;

export const DEFAULT_AUDIO_PREFERENCES: AmbientAudioPreferences = {
  volume: 0.55,
  ambientEnabled: true,
  lofiEnabled: true,
};

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_PREFERENCES.volume;
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

export function getBiomeSoundscapeLabel(biome: MediumType): string {
  return BIOME_SOUNDSCAPE_LABELS[biome]?.fullLabel ?? BIOME_SOUNDSCAPE_LABELS.coast.fullLabel;
}

export function parseStoredPreferences(raw: string | null): AmbientAudioPreferences {
  if (!raw) return { ...DEFAULT_AUDIO_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<AmbientAudioPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_AUDIO_PREFERENCES };
    return {
      volume:
        typeof parsed.volume === 'number'
          ? clampVolume(parsed.volume)
          : DEFAULT_AUDIO_PREFERENCES.volume,
      ambientEnabled:
        typeof parsed.ambientEnabled === 'boolean'
          ? parsed.ambientEnabled
          : DEFAULT_AUDIO_PREFERENCES.ambientEnabled,
      lofiEnabled:
        typeof parsed.lofiEnabled === 'boolean'
          ? parsed.lofiEnabled
          : DEFAULT_AUDIO_PREFERENCES.lofiEnabled,
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFERENCES };
  }
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

interface BiomeVoiceHandle {
  biome: MediumType;
  outputGain: GainNode;
  dispose: () => void;
}

// 日间温暖大七/九和弦进行（Fmaj7 → G6 → Em7 → Am9）
const DAY_CHORDS_HZ: ReadonlyArray<ReadonlyArray<number>> = [
  [174.61, 220.0, 261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66, 329.63, 440.0],
  [164.81, 196.0, 246.94, 293.66, 392.0],
  [220.0, 261.63, 329.63, 392.0, 493.88],
];

// 夜间慢速柔和 Lo-fi 和弦进行（Dm9 → G13 → Cmaj9 → A7sus4）
const NIGHT_CHORDS_HZ: ReadonlyArray<ReadonlyArray<number>> = [
  [146.83, 174.61, 220.0, 261.63, 329.63],
  [196.0, 246.94, 293.66, 329.63, 349.23],
  [130.81, 164.81, 196.0, 246.94, 293.66],
  [110.0, 164.81, 196.0, 293.66, 329.63],
];

const DAY_MELODY_POOL = [523.25, 587.33, 659.25, 783.99, 880.0];
const NIGHT_MELODY_POOL = [392.0, 440.0, 523.25, 587.33, 659.25];

export class AmbientSoundEngine {
  private state: AmbientAudioState;
  private listeners = new Set<(state: AmbientAudioState) => void>();

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private lofiBus: GainNode | null = null;
  private chimeBus: GainNode | null = null;

  private pinkBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  private activeVoice: BiomeVoiceHandle | null = null;
  private fadingVoices = new Set<BiomeVoiceHandle>();
  private cleanupTimers = new Set<ReturnType<typeof setTimeout>>();

  private lofiTimer: ReturnType<typeof setTimeout> | null = null;
  private lofiChordIdx = 0;

  constructor(initialBiome: MediumType = 'coast', initialDark = false) {
    const prefs = this.loadPreferences();
    this.state = {
      ...prefs,
      enabled: false,
      biome: initialBiome,
      isDark: initialDark,
      supported: getAudioContextCtor() !== null,
    };
  }

  private loadPreferences(): AmbientAudioPreferences {
    if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_PREFERENCES };
    try {
      return parseStoredPreferences(window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY));
    } catch {
      return { ...DEFAULT_AUDIO_PREFERENCES };
    }
  }

  private savePreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      const payload: AmbientAudioPreferences = {
        volume: this.state.volume,
        ambientEnabled: this.state.ambientEnabled,
        lofiEnabled: this.state.lofiEnabled,
      };
      window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 隐私模式或存储受限时静默忽略
    }
  }

  private emit(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  getState(): AmbientAudioState {
    return { ...this.state };
  }

  subscribe(listener: (state: AmbientAudioState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      const ambientBus = ctx.createGain();
      ambientBus.gain.value = this.state.ambientEnabled ? 0.88 : 0.0001;
      ambientBus.connect(masterGain);

      const lofiBus = ctx.createGain();
      lofiBus.gain.value = this.state.lofiEnabled ? 0.52 : 0.0001;
      lofiBus.connect(masterGain);

      const chimeBus = ctx.createGain();
      chimeBus.gain.value = 0.65;
      chimeBus.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.ambientBus = ambientBus;
      this.lofiBus = lofiBus;
      this.chimeBus = chimeBus;
      this.pinkBuffer = this.createNoiseBuffer(ctx, 'pink', 4);
      this.whiteBuffer = this.createNoiseBuffer(ctx, 'white', 4);
      return ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    kind: 'pink' | 'white',
    seconds: number,
  ): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Paul Kellet 近似粉红噪声滤波器，温暖柔和且循环衔接自然
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private createLoopNoise(ctx: AudioContext, kind: 'pink' | 'white'): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = kind === 'pink' ? this.pinkBuffer : this.whiteBuffer;
    src.loop = true;
    src.start(ctx.currentTime);
    return src;
  }

  private buildBiomeVoice(ctx: AudioContext, biome: MediumType): BiomeVoiceHandle {
    const outputGain = ctx.createGain();
    outputGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    if (this.ambientBus) {
      outputGain.connect(this.ambientBus);
    }

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [outputGain];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let disposed = false;

    const schedulePeriodic = (minMs: number, maxMs: number, fn: () => void) => {
      const tick = () => {
        if (disposed) return;
        const delay = minMs + Math.random() * (maxMs - minMs);
        const timer = setTimeout(() => {
          if (disposed || !this.state.enabled || !this.state.ambientEnabled) {
            if (!disposed) tick();
            return;
          }
          fn();
          tick();
        }, delay);
        timers.push(timer);
      };
      tick();
    };

    const addLfo = (
      freq: number,
      depth: number,
      target: AudioParam,
    ) => {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = depth;
      lfo.connect(gain);
      gain.connect(target);
      lfo.start(ctx.currentTime);
      sources.push(lfo);
      nodes.push(lfo, gain);
    };

    if (biome === 'coast') {
      // 滨海 · 潮汐海浪：低通粉红噪声 + 0.12Hz 海浪潮汐起伏 LFO
      const noise = this.createLoopNoise(ctx, 'pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 0.7;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.72;

      noise.connect(lp);
      lp.connect(waveGain);
      waveGain.connect(outputGain);

      addLfo(0.12, 220, lp.frequency);
      addLfo(0.12, 0.24, waveGain.gain);
      sources.push(noise);
      nodes.push(noise, lp, waveGain);
    } else if (biome === 'water') {
      // 水域 · 静水涟漪：柔和低通水波流动 + 偶发极轻水滴共鸣
      const noise = this.createLoopNoise(ctx, 'pink');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 0.85;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 880;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.62;

      noise.connect(bp);
      bp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(outputGain);

      addLfo(0.18, 90, bp.frequency);
      sources.push(noise);
      nodes.push(noise, bp, lp, bedGain);

      schedulePeriodic(2600, 5600, () => {
        if (!this.ctx || disposed) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const base = 520 + Math.random() * 240;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.42, now + 0.09);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.036, now + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(env);
        env.connect(outputGain);
        osc.start(now);
        osc.stop(now + 0.18);
      });
    } else if (biome === 'land') {
      // 陆地 · 林间微风：带通柔和树叶风声 + 慢速风势起伏
      const noise = this.createLoopNoise(ctx, 'pink');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.85;

      const gustGain = ctx.createGain();
      gustGain.gain.value = 0.68;

      noise.connect(bp);
      bp.connect(gustGain);
      gustGain.connect(outputGain);

      addLfo(0.09, 230, bp.frequency);
      addLfo(0.07, 0.2, gustGain.gain);
      sources.push(noise);
      nodes.push(noise, bp, gustGain);
    } else if (biome === 'sand') {
      // 流沙 · 荒漠远风：温暖宽频中低风声
      const noise = this.createLoopNoise(ctx, 'pink');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 290;
      bp.Q.value = 0.55;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 760;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.78;

      noise.connect(bp);
      bp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(outputGain);

      addLfo(0.07, 85, bp.frequency);
      addLfo(0.05, 0.16, bedGain.gain);
      sources.push(noise);
      nodes.push(noise, bp, lp, bedGain);
    } else if (biome === 'lava') {
      // 岩浆 · 暖炉篝火：温和壁炉低频暖噪 + 稀疏柔和火星轻响
      const noise = this.createLoopNoise(ctx, 'pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;
      lp.Q.value = 0.8;

      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.82;

      noise.connect(lp);
      lp.connect(warmGain);
      warmGain.connect(outputGain);

      addLfo(0.22, 42, lp.frequency);
      sources.push(noise);
      nodes.push(noise, lp, warmGain);

      schedulePeriodic(700, 2400, () => {
        if (!this.ctx || !this.whiteBuffer || disposed) return;
        const now = this.ctx.currentTime;
        const pop = this.ctx.createBufferSource();
        pop.buffer = this.whiteBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1500 + Math.random() * 1100;
        filter.Q.value = 2.4;

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.042, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

        pop.connect(filter);
        filter.connect(env);
        env.connect(outputGain);
        pop.start(now, Math.random() * 2.5, 0.03);
      });
    } else if (biome === 'swamp') {
      // 毒沼 · 细雨夜幕：舒缓雨幕白噪音
      const rain = this.createLoopNoise(ctx, 'white');
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 420;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2100;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.14;

      rain.connect(hp);
      hp.connect(lp);
      lp.connect(rainGain);
      rainGain.connect(outputGain);

      const mist = this.createLoopNoise(ctx, 'pink');
      const mistLp = ctx.createBiquadFilter();
      mistLp.type = 'lowpass';
      mistLp.frequency.value = 680;
      const mistGain = ctx.createGain();
      mistGain.gain.value = 0.48;

      mist.connect(mistLp);
      mistLp.connect(mistGain);
      mistGain.connect(outputGain);

      addLfo(0.14, 180, lp.frequency);
      sources.push(rain, mist);
      nodes.push(rain, hp, lp, rainGain, mist, mistLp, mistGain);
    } else if (biome === 'ice') {
      // 冰海 · 极地雪风：清冽微风 + 极轻微晶莹风铃泛音
      const noise = this.createLoopNoise(ctx, 'pink');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 960;
      bp.Q.value = 1.25;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.56;

      noise.connect(bp);
      bp.connect(windGain);
      windGain.connect(outputGain);

      addLfo(0.11, 240, bp.frequency);
      sources.push(noise);
      nodes.push(noise, bp, windGain);

      const chimeNotes = [1046.5, 1174.66, 1318.51, 1567.98];
      schedulePeriodic(3600, 7200, () => {
        if (!this.ctx || disposed) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = chimeNotes[Math.floor(Math.random() * chimeNotes.length)] ?? 1046.5;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.022, now + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        osc.connect(env);
        env.connect(outputGain);
        osc.start(now);
        osc.stop(now + 1.85);
      });
    } else {
      // starlight：星海 · 深空微风（温暖模拟宇宙低频星尘底噪）
      const noise = this.createLoopNoise(ctx, 'pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      const dustGain = ctx.createGain();
      dustGain.gain.value = 0.66;

      noise.connect(lp);
      lp.connect(dustGain);
      dustGain.connect(outputGain);

      const droneA = ctx.createOscillator();
      droneA.type = 'sine';
      droneA.frequency.value = 110;
      const droneB = ctx.createOscillator();
      droneB.type = 'sine';
      droneB.frequency.value = 164.81;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.028;

      droneA.connect(droneGain);
      droneB.connect(droneGain);
      droneGain.connect(outputGain);

      droneA.start(ctx.currentTime);
      droneB.start(ctx.currentTime);

      addLfo(0.08, 0.012, droneGain.gain);
      sources.push(noise, droneA, droneB);
      nodes.push(noise, lp, dustGain, droneA, droneB, droneGain);
    }

    return {
      biome,
      outputGain,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        for (const t of timers) clearTimeout(t);
        timers.length = 0;
        for (const src of sources) {
          try {
            src.stop();
          } catch {
            // already stopped
          }
        }
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {
            // already disconnected
          }
        }
      },
    };
  }

  private crossfadeToBiome(biome: MediumType, fadeSec = CROSSFADE_SECONDS): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientBus) return;

    if (this.activeVoice && this.activeVoice.biome === biome) {
      return;
    }

    const now = ctx.currentTime;
    const prev = this.activeVoice;
    if (prev) {
      this.activeVoice = null;
      this.fadingVoices.add(prev);
      try {
        prev.outputGain.gain.cancelScheduledValues(now);
        prev.outputGain.gain.setValueAtTime(
          Math.max(0.0001, prev.outputGain.gain.value),
          now,
        );
        prev.outputGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // ignore ramp error on closing context
      }
      const timer = setTimeout(() => {
        this.cleanupTimers.delete(timer);
        this.fadingVoices.delete(prev);
        prev.dispose();
      }, Math.ceil(fadeSec * 1000) + 120);
      this.cleanupTimers.add(timer);
    }

    const nextVoice = this.buildBiomeVoice(ctx, biome);
    this.activeVoice = nextVoice;
    try {
      nextVoice.outputGain.gain.cancelScheduledValues(now);
      nextVoice.outputGain.gain.setValueAtTime(0.0001, now);
      nextVoice.outputGain.gain.linearRampToValueAtTime(1.0, now + fadeSec);
    } catch {
      // ignore ramp error
    }
  }

  private scheduleLofiLoop(): void {
    this.stopLofiLoop();
    if (!this.state.enabled || !this.state.lofiEnabled || !this.ctx || !this.lofiBus) {
      return;
    }

    const triggerChord = () => {
      if (!this.state.enabled || !this.state.lofiEnabled || !this.ctx || !this.lofiBus) {
        return;
      }
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const dark = this.state.isDark;
      const chords = dark ? NIGHT_CHORDS_HZ : DAY_CHORDS_HZ;
      const chord = chords[this.lofiChordIdx % chords.length] ?? chords[0];
      this.lofiChordIdx = (this.lofiChordIdx + 1) % chords.length;

      const stepSec = dark ? 4.6 : 3.6;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = dark ? 680 : 960;
      filter.Q.value = 0.6;
      filter.connect(this.lofiBus);

      // 柔和电钢琴和弦垫音（交错 28ms 微琶音，避免生硬齐奏）
      chord.forEach((freq, idx) => {
        const start = now + idx * 0.028;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const peak = idx === 0 ? 0.075 : 0.042;
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(peak, start + 0.42);
        env.gain.exponentialRampToValueAtTime(0.0001, start + stepSec * 0.96);

        osc.connect(env);
        env.connect(filter);
        osc.start(start);
        osc.stop(start + stepSec);
      });

      // 偶发轻柔五声音阶高音点缀
      if (Math.random() < 0.58) {
        const pool = dark ? NIGHT_MELODY_POOL : DAY_MELODY_POOL;
        const noteHz = pool[Math.floor(Math.random() * pool.length)] ?? 523.25;
        const start = now + stepSec * 0.46;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(noteHz, start);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.032, start + 0.08);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);
        osc.connect(env);
        env.connect(filter);
        osc.start(start);
        osc.stop(start + 1.5);
      }

      this.lofiTimer = setTimeout(triggerChord, Math.round(stepSec * 1000));
    };

    triggerChord();
  }

  private stopLofiLoop(): void {
    if (this.lofiTimer) {
      clearTimeout(this.lofiTimer);
      this.lofiTimer = null;
    }
  }

  private applyBusGains(rampSec = 0.25): void {
    if (!this.ctx || !this.masterGain || !this.ambientBus || !this.lofiBus) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.state.enabled ? Math.max(0.0001, this.state.volume * 0.85) : 0.0001;
    const ambientTarget = this.state.ambientEnabled ? 0.88 : 0.0001;
    const lofiTarget = this.state.lofiEnabled ? 0.52 : 0.0001;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(masterTarget, now, Math.max(0.04, rampSec * 0.35));

    this.ambientBus.gain.cancelScheduledValues(now);
    this.ambientBus.gain.setTargetAtTime(ambientTarget, now, Math.max(0.04, rampSec * 0.35));

    this.lofiBus.gain.cancelScheduledValues(now);
    this.lofiBus.gain.setTargetAtTime(lofiTarget, now, Math.max(0.04, rampSec * 0.35));
  }

  async setEnabled(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      this.state = { ...this.state, enabled: false };
      this.stopLofiLoop();
      this.applyBusGains(0.2);
      this.emit();
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      this.state = { ...this.state, supported: false, enabled: false };
      this.emit();
      return false;
    }

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // 浏览器策略阻止自动恢复时不抛出 console error
      this.state = { ...this.state, enabled: false };
      this.emit();
      return false;
    }

    this.state = { ...this.state, enabled: true, supported: true };
    if (!this.activeVoice) {
      this.crossfadeToBiome(this.state.biome, 0.8);
    }
    this.applyBusGains(0.35);
    if (this.state.lofiEnabled) {
      this.scheduleLofiLoop();
    }
    this.emit();
    return true;
  }

  async toggle(): Promise<boolean> {
    return this.setEnabled(!this.state.enabled);
  }

  setBiome(biome: MediumType): void {
    if (this.state.biome === biome) return;
    this.state = { ...this.state, biome };
    if (this.state.enabled && this.ctx) {
      this.crossfadeToBiome(biome, CROSSFADE_SECONDS);
    }
    this.emit();
  }

  setDarkMode(isDark: boolean): void {
    if (this.state.isDark === isDark) return;
    this.state = { ...this.state, isDark };
    // 日夜切换时无需打断当前和弦，下一拍自动平滑切换为日/夜和弦进行
    this.emit();
  }

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    if (this.state.volume === clamped) return;
    this.state = { ...this.state, volume: clamped };
    this.savePreferences();
    this.applyBusGains(0.12);
    this.emit();
  }

  setAmbientEnabled(ambientEnabled: boolean): void {
    if (this.state.ambientEnabled === ambientEnabled) return;
    this.state = { ...this.state, ambientEnabled };
    this.savePreferences();
    if (this.state.enabled && ambientEnabled && !this.activeVoice && this.ctx) {
      this.crossfadeToBiome(this.state.biome, 0.6);
    }
    this.applyBusGains(0.25);
    this.emit();
  }

  setLofiEnabled(lofiEnabled: boolean): void {
    if (this.state.lofiEnabled === lofiEnabled) return;
    this.state = { ...this.state, lofiEnabled };
    this.savePreferences();
    if (this.state.enabled) {
      if (lofiEnabled) {
        this.scheduleLofiLoop();
      } else {
        this.stopLofiLoop();
      }
    }
    this.applyBusGains(0.25);
    this.emit();
  }

  playUiChime(kind: UiChimeKind): void {
    if (!this.state.enabled || !this.ctx || !this.chimeBus) return;
    if (this.ctx.state !== 'running') return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const tone = (
      freq: number,
      offsetSec: number,
      durSec: number,
      peak: number,
      type: OscillatorType = 'sine',
    ) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offsetSec);
      env.gain.setValueAtTime(0.0001, now + offsetSec);
      env.gain.linearRampToValueAtTime(peak, now + offsetSec + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offsetSec + durSec);
      osc.connect(env);
      env.connect(this.chimeBus!);
      osc.start(now + offsetSec);
      osc.stop(now + offsetSec + durSec + 0.02);
    };

    if (kind === 'lock') {
      tone(659.25, 0, 0.09, 0.085, 'triangle');
      tone(987.77, 0.065, 0.14, 0.08, 'sine');
    } else if (kind === 'grow') {
      tone(523.25, 0, 0.11, 0.075, 'triangle');
      tone(659.25, 0.08, 0.12, 0.075, 'triangle');
      tone(783.99, 0.16, 0.18, 0.08, 'sine');
    } else {
      tone(440, 0, 0.055, 0.055, 'triangle');
    }
  }

  close(): void {
    this.stopLofiLoop();
    for (const timer of this.cleanupTimers) {
      clearTimeout(timer);
    }
    this.cleanupTimers.clear();

    if (this.activeVoice) {
      this.activeVoice.dispose();
      this.activeVoice = null;
    }
    for (const voice of this.fadingVoices) {
      voice.dispose();
    }
    this.fadingVoices.clear();

    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.ambientBus = null;
      this.lofiBus = null;
      this.chimeBus = null;
      this.pinkBuffer = null;
      this.whiteBuffer = null;
      try {
        void ctx.close();
      } catch {
        // ignore close error
      }
    }

    if (this.state.enabled) {
      this.state = { ...this.state, enabled: false };
      this.emit();
    }
  }
}

let sharedEngine: AmbientSoundEngine | null = null;

export function getAmbientEngine(): AmbientSoundEngine {
  if (!sharedEngine) {
    sharedEngine = new AmbientSoundEngine();
  }
  return sharedEngine;
}

export function playUiChime(kind: UiChimeKind): void {
  if (typeof window === 'undefined') return;
  if (!sharedEngine) return;
  sharedEngine.playUiChime(kind);
}
