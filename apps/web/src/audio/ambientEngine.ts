import type { MediumType } from '@lingyu/engine';
import { JOURNEY_AUDIO_POS_KEY, JourneyAudio, type JourneyStage } from './journeyAudio.ts';

export type UiChimeKind = 'lock' | 'grow' | 'select';

export interface BiomeSoundscapeMeta {
  title: string;
  subtitle: string;
  fullLabel: string;
}

export const BIOME_SOUNDSCAPE_LABELS: Record<MediumType, BiomeSoundscapeMeta> = {
  water: {
    title: '水域',
    subtitle: '远海缓浪',
    fullLabel: '水域 · 远海缓浪',
  },
  coast: {
    title: '滨海',
    subtitle: '潮拍礁岸',
    fullLabel: '滨海 · 潮拍礁岸',
  },
  swamp: {
    title: '毒沼',
    subtitle: '暖沼咕嘟',
    fullLabel: '毒沼 · 暖沼咕嘟',
  },
  land: {
    title: '陆地',
    subtitle: '林风拂叶',
    fullLabel: '陆地 · 林风拂叶',
  },
  sand: {
    title: '流沙',
    subtitle: '沙漏细流',
    fullLabel: '流沙 · 沙漏细流',
  },
  lava: {
    title: '岩浆',
    subtitle: '熔流低涌',
    fullLabel: '岩浆 · 熔流低涌',
  },
  ice: {
    title: '冰海',
    subtitle: '冰川轻吟',
    fullLabel: '冰海 · 冰川轻吟',
  },
  starlight: {
    title: '星海',
    subtitle: '深空星息',
    fullLabel: '星海 · 深空星息',
  },
};

/** 各地貌双级温暖低通截止频率（Hz，严格控制在 350–1400Hz，彻底切除 >2kHz 刺耳嘶声） */
export const BIOME_LOWPASS_CUTOFF_HZ: Record<MediumType, number> = {
  water: 1120,
  coast: 1350,
  swamp: 920,
  land: 1280,
  sand: 1350,
  lava: 380,
  ice: 1380,
  starlight: 1180,
};

export interface AmbientAudioPreferences {
  volume: number;
  ambientEnabled: boolean;
  lofiEnabled: boolean;
  soundAllowed?: boolean;
}

export interface AmbientAudioState extends AmbientAudioPreferences {
  /** 运行时总开关：默认 false（静音），绝不未经用户点击自动发声 */
  enabled: boolean;
  biome: MediumType;
  isDark: boolean;
  supported: boolean;
}

export const AUDIO_PREFS_STORAGE_KEY = 'lingyu:ambient-audio:v1';
export const CROSSFADE_SECONDS = 1.4;

/** 默认音量下调至 0.35，打开即安静退在背景里，绝不冲耳 */
export const DEFAULT_AUDIO_PREFERENCES: AmbientAudioPreferences = {
  volume: 0.35,
  ambientEnabled: true,
  lofiEnabled: true,
};

const MASTER_GAIN_SCALE = 0.72;
/** 环境音内部基准增益下调约 60%（0.88 → 0.35），确保舒适背景听感 */
const AMBIENT_BUS_GAIN = 0.35;
const LOFI_BUS_GAIN = 0.36;
const CHIME_BUS_GAIN = 0.42;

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
      ...(typeof parsed.soundAllowed === 'boolean' ? { soundAllowed: parsed.soundAllowed } : {}),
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
  private ambientLimiter: DynamicsCompressorNode | null = null;
  private lofiBus: GainNode | null = null;
  private chimeBus: GainNode | null = null;

  private brownBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;

  private activeVoice: BiomeVoiceHandle | null = null;
  private fadingVoices = new Set<BiomeVoiceHandle>();
  private cleanupTimers = new Set<ReturnType<typeof setTimeout>>();

  private lofiTimer: ReturnType<typeof setTimeout> | null = null;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private lofiChordIdx = 0;
  private journey = new JourneyAudio();
  private journeyStage: JourneyStage = 'home';
  private journeyArmed = false;
  private journeyOwnsBuses = false;
  private studioMounted = false;
  private controls = 0;
  private soundRequest = 0;
  private pageHidden = false;
  private gestureUnlockCleanup: (() => void) | null = null;

  private disarmGestureUnlock() {
    if (!this.gestureUnlockCleanup) return;
    const cleanup = this.gestureUnlockCleanup;
    this.gestureUnlockCleanup = null;
    cleanup();
  }

  private armGestureUnlock() {
    if (typeof window === 'undefined' || this.gestureUnlockCleanup) return;
    if (this.state.soundAllowed === false) return;
    const onGesture = () => {
      this.disarmGestureUnlock();
      if (this.state.soundAllowed === false || !this.state.enabled || this.pageHidden) return;
      if (this.journeyStage !== 'home') {
        this.journeyArmed = true;
        this.journey.retryOnGesture();
        this.syncJourney();
      } else {
        void this.activateHomeAmbient();
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true });
    this.gestureUnlockCleanup = () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('keydown', onGesture, { capture: true });
    };
  }

  private async activateHomeAmbient(): Promise<void> {
    if (!this.state.enabled || this.journeyOwnsBuses || this.pageHidden) return;
    const request = this.soundRequest;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        if (request === this.soundRequest && this.state.enabled && this.state.soundAllowed !== false) {
          this.armGestureUnlock();
        }
        return;
      }
    }
    if (request !== this.soundRequest || ctx !== this.ctx) return;
    if (!this.state.enabled || this.journeyOwnsBuses || this.pageHidden) return;
    if (ctx.state !== 'running') {
      this.armGestureUnlock();
      return;
    }
    if (!this.activeVoice && this.state.ambientEnabled) {
      this.crossfadeToBiome(this.state.biome, 0.9);
    }
    this.applyBusGains(0.35);
    if (this.state.lofiEnabled) {
      this.scheduleLofiLoop();
    }
  }

  attachStudio() {
    this.studioMounted = true;
    const visibility = () => {
      this.pageHidden = document.hidden;
      if (this.pageHidden) this.journey.stopChime();
      this.syncJourney();
      this.applyBusGains();
      if (this.pageHidden) this.stopLofiLoop();
      else if (!this.journeyOwnsBuses) this.scheduleLofiLoop();
    };
    window.addEventListener('pagehide', visibilityOnExit);
    window.addEventListener('pageshow', visibility);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    const engine = this;
    function visibilityOnExit() {
      engine.pageHidden = true;
      engine.journey.stopChime();
      engine.syncJourney();
      engine.applyBusGains();
      engine.stopLofiLoop();
    }
    return () => {
      window.removeEventListener('pagehide', visibilityOnExit);
      window.removeEventListener('pageshow', visibility);
      document.removeEventListener('visibilitychange', visibility);
      this.studioMounted = false;
      this.close();
    };
  }

  attachControl(listener: (state: AmbientAudioState) => void) {
    const unsubscribe = this.subscribe(listener);
    this.controls++;
    return () => {
      unsubscribe();
      this.controls--;
      queueMicrotask(() => {
        if (!this.studioMounted && this.controls === 0) this.close();
      });
    };
  }

  beginJourney() {
    this.setJourneyStage('story');
    if (this.state.soundAllowed === false) return;
    this.disarmGestureUnlock();
    this.journey.retryOnGesture();
    if (!this.journeyArmed || !this.state.enabled) {
      void this.setEnabled(true);
    } else {
      this.syncJourney();
    }
  }

  /**
   * 跨页接续（如从主界面跳往 /companion?coach=1）前暂存当前播放秒数，
   * 让目标页无缝续播同一段引导轻音乐。
   */
  saveJourneyCursor() {
    if (typeof window === 'undefined') return;
    const pos = this.journey.getCurrentTime();
    if (pos <= 0) return;
    try {
      window.sessionStorage?.setItem(JOURNEY_AUDIO_POS_KEY, String(pos));
    } catch {
      // ignore storage restrictions
    }
  }

  /**
   * 桌面端原生桌宠窗口接管教学时，主窗口静默暂停并让出引导音轨，
   * 暂不切回正式声景，避免双窗口叠加播放。
   */
  yieldJourneyToChildWindow() {
    this.disarmGestureUnlock();
    this.journeyOwnsBuses = true;
    this.stopLofiLoop();
    this.applyBusGains(0.12);
    this.journey.pause();
  }

  /**
   * 在桌宠界面（/companion?coach=1 或桌面端桌宠教学）继续播放引导轻音乐：
   * - 若存在跨页播放游标则从原位置续播并清除游标；
   * - 若用户未显式静音则维持柔和压低音量（coach 档），被 Autoplay 拦截则挂一次性手势解锁监听；
   * - 直到桌宠讲解完成/跳过调用 setJourneyStage('home') 才平滑淡出并交接正式背景音乐。
   */
  continueJourneyAtCoach() {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage?.getItem(JOURNEY_AUDIO_POS_KEY);
        if (raw) {
          window.sessionStorage?.removeItem(JOURNEY_AUDIO_POS_KEY);
          const parsed = Number(raw);
          if (Number.isFinite(parsed) && parsed > 0) {
            this.journey.setPendingStartTime(parsed);
          }
        }
      } catch {
        // ignore storage restrictions
      }
    }
    if (this.state.soundAllowed === false || this.state.volume <= 0) {
      this.setJourneyStage('coach');
      return;
    }
    this.journeyArmed = true;
    this.journey.retryOnGesture();
    if (!this.state.enabled) {
      this.state = { ...this.state, enabled: true };
      this.emit();
    }
    this.journeyStage = 'coach';
    this.journeyOwnsBuses = true;
    this.stopLofiLoop();
    this.applyBusGains(0.12);
    this.syncJourney();
  }

  /**
   * 启动页像素图标浮现时触发：
   * - 只要用户未显式设为静音（soundAllowed !== false），立即尝试播放轻柔星光音与引导轻音乐；
   * - 若被浏览器 Autoplay 策略拦截，静默捕获并挂载一次性全局 pointerdown/keydown 监听，在首次交互时无缝拉起。
   */
  startBootAudio() {
    this.setJourneyStage('boot');
    if (this.state.soundAllowed === false || this.state.volume <= 0 || this.pageHidden) {
      return;
    }
    this.journey.playBootChime(this.state.volume);
    this.journeyArmed = true;
    this.journey.retryOnGesture();
    if (!this.state.enabled) {
      this.state = { ...this.state, enabled: true };
      this.emit();
    }
    this.syncJourney();
  }

  setJourneyStage(stage: JourneyStage) {
    if (stage === 'coach' && !this.journeyArmed) {
      if (this.state.soundAllowed === false) {
        stage = 'home';
      } else {
        this.journeyArmed = true;
      }
    }
    if (stage === this.journeyStage) return;
    this.journeyStage = stage;
    if (stage !== 'home') {
      this.journeyOwnsBuses = true;
      this.stopLofiLoop();
      this.applyBusGains(0.12);
    }
    this.syncJourney();
  }

  playBootChime() {
    if (this.state.soundAllowed !== false) this.journey.playBootChime(this.state.volume);
  }

  private syncJourney() {
    this.journey.update(
      this.journeyStage,
      this.state.volume,
      this.journeyArmed &&
        this.state.enabled &&
        this.state.lofiEnabled &&
        !this.pageHidden &&
        this.state.volume > 0,
      () => {
        if (!this.journeyOwnsBuses || this.journeyStage !== 'home') return;
        this.journeyOwnsBuses = false;
        this.journeyArmed = false;
        if (this.state.enabled && !this.pageHidden) {
          void this.activateHomeAmbient();
        } else {
          this.applyBusGains(0.35);
        }
      },
      () => {
        if (this.state.soundAllowed !== false && this.state.enabled) {
          this.armGestureUnlock();
        }
      },
    );
  }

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
        soundAllowed: this.state.soundAllowed,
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

      // 环境音总输出端接入柔和软限幅，防止潮浪/水泡/远鸟偶发叠加时突兀冲耳
      const ambientLimiter = ctx.createDynamicsCompressor();
      ambientLimiter.threshold.value = -18;
      ambientLimiter.knee.value = 24;
      ambientLimiter.ratio.value = 3.5;
      ambientLimiter.attack.value = 0.02;
      ambientLimiter.release.value = 0.25;
      ambientLimiter.connect(masterGain);

      const ambientBus = ctx.createGain();
      ambientBus.gain.value = this.state.ambientEnabled ? AMBIENT_BUS_GAIN : 0.0001;
      ambientBus.connect(ambientLimiter);

      const lofiBus = ctx.createGain();
      lofiBus.gain.value = this.state.lofiEnabled ? LOFI_BUS_GAIN : 0.0001;
      lofiBus.connect(masterGain);

      const chimeBus = ctx.createGain();
      chimeBus.gain.value = CHIME_BUS_GAIN;
      chimeBus.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.ambientBus = ambientBus;
      this.ambientLimiter = ambientLimiter;
      this.lofiBus = lofiBus;
      this.chimeBus = chimeBus;
      this.brownBuffer = this.createNoiseBuffer(ctx, 'brown', 6);
      this.pinkBuffer = this.createNoiseBuffer(ctx, 'pink', 6);
      return ctx;
    } catch {
      return null;
    }
  }

  /**
   * 生成温暖无缝循环噪声缓冲（布朗噪声为主，严禁直接使用原始白噪声）：
   * - brown：-6dB/oct 漏积分 + 一阶去直流 + 尾部等功率交叉淡化无缝衔接
   * - pink：Paul Kellet 粉红噪声 + 去直流 + 无缝衔接（仅用于经重度带通/低通的细沙与树叶）
   */
  private createNoiseBuffer(
    ctx: AudioContext,
    kind: 'brown' | 'pink',
    seconds: number,
  ): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'brown') {
      let last = 0;
      let dcPrevX = 0;
      let dcPrevY = 0;
      let peak = 0.0001;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // 漏积分器，-6dB/oct 自然滚降
        last = (last + 0.022 * white) / 1.022;
        // 一阶平滑去直流滤波器
        const dcBlocked = last - dcPrevX + 0.996 * dcPrevY;
        dcPrevX = last;
        dcPrevY = dcBlocked;
        data[i] = dcBlocked;
        const abs = Math.abs(dcBlocked);
        if (abs > peak) peak = abs;
      }
      const norm = 0.42 / peak;
      for (let i = 0; i < length; i++) {
        data[i] *= norm;
      }
    } else {
      // Paul Kellet 近似粉红噪声滤波器
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      let dcPrevX = 0;
      let dcPrevY = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
        b6 = white * 0.115926;
        const dcBlocked = pink - dcPrevX + 0.996 * dcPrevY;
        dcPrevX = pink;
        dcPrevY = dcBlocked;
        data[i] = dcBlocked;
      }
    }

    // 首尾 80ms 平滑交叉淡化，彻底消除循环接缝咔哒声
    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.08), Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }

    return buffer;
  }

  private createLoopNoise(ctx: AudioContext, kind: 'brown' | 'pink'): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = kind === 'brown' ? this.brownBuffer : this.pinkBuffer;
    src.loop = true;
    src.start(ctx.currentTime);
    return src;
  }

  /**
   * 极远、柔和克制的「远方海鸥/海鸟轻鸣」ASMR：
   * 柔和正弦滑音弧线 + 轻度带通柔化，模拟远海海鸥悠远轻叫，音量极低、绝不尖锐。
   */
  private triggerDistantSeabird(ctx: AudioContext, dest: AudioNode, volumeScale = 1): void {
    const now = ctx.currentTime;
    const emitSingleCall = (offsetSec: number, gainFactor: number) => {
      const t0 = now + offsetSec;
      const baseHz = 880 + Math.random() * 180;
      const peakHz = baseHz * (1.18 + Math.random() * 0.1);
      const endHz = baseHz * (0.76 + Math.random() * 0.08);
      const riseDur = 0.16 + Math.random() * 0.06;
      const fallDur = 0.42 + Math.random() * 0.16;
      const totalDur = riseDur + fallDur;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz, t0);
      osc.frequency.exponentialRampToValueAtTime(peakHz, t0 + riseDur);
      osc.frequency.exponentialRampToValueAtTime(endHz, t0 + totalDur);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1020;
      bp.Q.value = 1.15;

      const env = ctx.createGain();
      const peakGain = (0.022 + Math.random() * 0.01) * volumeScale * gainFactor;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + riseDur * 0.85);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur + 0.12);

      osc.connect(bp);
      bp.connect(env);
      env.connect(dest);
      osc.start(t0);
      osc.stop(t0 + totalDur + 0.16);
    };

    emitSingleCall(0, 1);
    // 约 35% 概率在远方轻轻应和一声更轻的回响
    if (Math.random() < 0.35) {
      emitSingleCall(0.68 + Math.random() * 0.28, 0.56);
    }
  }

  /**
   * 极远、极轻柔的「林间小鸟轻啾」ASMR：
   * 1–2 个温润短促的纯正弦轻滑音，经低通柔化，赋予林风呼吸感与生命力。
   */
  private triggerDistantForestBird(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const notes = Math.random() < 0.55 ? 2 : 1;
    const basePool = [987.77, 1046.5, 1174.66];
    const startBase = basePool[Math.floor(Math.random() * basePool.length)] ?? 1046.5;

    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (0.16 + Math.random() * 0.08);
      const dur = 0.11 + Math.random() * 0.06;
      const f0 = startBase * (i === 0 ? 1 : 0.94 + Math.random() * 0.14);
      const f1 = f0 * (i === 0 ? 1.12 : 0.88);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1220;
      lp.Q.value = 0.65;

      const env = ctx.createGain();
      const peak = (0.016 + Math.random() * 0.008) * (i === 0 ? 1 : 0.72);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + 0.022);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.09);

      osc.connect(lp);
      lp.connect(env);
      env.connect(dest);
      osc.start(t0);
      osc.stop(t0 + dur + 0.12);
    }
  }

  private buildBiomeVoice(ctx: AudioContext, biome: MediumType): BiomeVoiceHandle {
    const outputGain = ctx.createGain();
    outputGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    if (this.ambientBus) {
      outputGain.connect(this.ambientBus);
    }

    // 双级串联温暖低通滤波（24dB/oct，Q ≤ 0.72），彻底切除 2kHz 以上刺耳高频嘶声
    const cutoffHz = BIOME_LOWPASS_CUTOFF_HZ[biome] ?? 1200;
    const warmLp1 = ctx.createBiquadFilter();
    warmLp1.type = 'lowpass';
    warmLp1.frequency.value = cutoffHz;
    warmLp1.Q.value = 0.68;

    const warmLp2 = ctx.createBiquadFilter();
    warmLp2.type = 'lowpass';
    warmLp2.frequency.value = cutoffHz;
    warmLp2.Q.value = 0.65;

    warmLp1.connect(warmLp2);
    warmLp2.connect(outputGain);
    const voiceInput: AudioNode = warmLp1;

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [outputGain, warmLp1, warmLp2];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let disposed = false;

    const schedulePeriodic = (
      minMs: number,
      maxMs: number,
      fn: () => void,
      initialDelayRangeMs?: [number, number],
    ) => {
      let first = true;
      const tick = () => {
        if (disposed) return;
        const [lo, hi] = first && initialDelayRangeMs ? initialDelayRangeMs : [minMs, maxMs];
        first = false;
        const delay = lo + Math.random() * Math.max(0, hi - lo);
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

    const addLfo = (freq: number, depth: number, target: AudioParam) => {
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

    if (biome === 'water') {
      // 水域 · 远海缓浪：超暖深海布朗噪声 + 0.07–0.09Hz（约 12 秒周期）双 LFO 慢速起伏 + 远方海鸟轻鸣
      const noise = this.createLoopNoise(ctx, 'brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      lp.Q.value = 0.65;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.62;

      noise.connect(lp);
      lp.connect(swellGain);
      swellGain.connect(voiceInput);

      addLfo(0.076, 115, lp.frequency);
      addLfo(0.088, 0.18, swellGain.gain);
      sources.push(noise);
      nodes.push(noise, lp, swellGain);

      // 极稀疏远方海鸟轻鸣（约 8–15 秒偶发 1 声）
      schedulePeriodic(
        8000,
        15000,
        () => {
          if (!this.ctx || disposed) return;
          this.triggerDistantSeabird(this.ctx, voiceInput, 0.9);
        },
        [4500, 9000],
      );
    } else if (biome === 'coast') {
      // 滨海 · 潮拍礁岸：温暖底层远浪 + 每 7–10 秒一次低沉潮涌、轻柔拍岸与 2.5 秒退潮细浪 + 远方海鸥轻鸣
      const bedNoise = this.createLoopNoise(ctx, 'brown');
      const bedLp = ctx.createBiquadFilter();
      bedLp.type = 'lowpass';
      bedLp.frequency.value = 250;
      bedLp.Q.value = 0.6;
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.28;

      bedNoise.connect(bedLp);
      bedLp.connect(bedGain);
      bedGain.connect(voiceInput);
      addLfo(0.08, 0.06, bedGain.gain);
      sources.push(bedNoise);
      nodes.push(bedNoise, bedLp, bedGain);

      // 每 7–10 秒一次低沉潮涌 + 浪峰轻柔拍岸 + 2.5 秒温柔退潮
      schedulePeriodic(
        7000,
        10000,
        () => {
          if (!this.ctx || !this.brownBuffer || !this.pinkBuffer || disposed) return;
          const now = this.ctx.currentTime;
          const surgeDur = 2.1;
          const ebbDur = 2.5;
          const totalDur = surgeDur + ebbDur + 0.3;

          // 低沉潮涌层（布朗噪声）
          const surge = this.ctx.createBufferSource();
          surge.buffer = this.brownBuffer;
          surge.loop = true;
          const surgeLp = this.ctx.createBiquadFilter();
          surgeLp.type = 'lowpass';
          surgeLp.Q.value = 0.65;
          surgeLp.frequency.setValueAtTime(170, now);
          surgeLp.frequency.exponentialRampToValueAtTime(620, now + surgeDur);
          surgeLp.frequency.exponentialRampToValueAtTime(210, now + surgeDur + ebbDur);

          const surgeEnv = this.ctx.createGain();
          surgeEnv.gain.setValueAtTime(0.0001, now);
          surgeEnv.gain.linearRampToValueAtTime(0.56, now + surgeDur * 0.92);
          surgeEnv.gain.exponentialRampToValueAtTime(0.0001, now + surgeDur + ebbDur);

          surge.connect(surgeLp);
          surgeLp.connect(surgeEnv);
          surgeEnv.connect(voiceInput);
          surge.start(now, Math.random() * 3, totalDur);

          // 浪峰轻柔拍岸与退潮细浪（粉红噪声重度低通 ≤ 1200Hz，丝滑不刺耳）
          const foam = this.ctx.createBufferSource();
          foam.buffer = this.pinkBuffer;
          foam.loop = true;
          const foamLp = this.ctx.createBiquadFilter();
          foamLp.type = 'lowpass';
          foamLp.Q.value = 0.6;
          const crest = now + surgeDur * 0.88;
          foamLp.frequency.setValueAtTime(520, crest);
          foamLp.frequency.exponentialRampToValueAtTime(1180, crest + 0.35);
          foamLp.frequency.exponentialRampToValueAtTime(320, crest + ebbDur);

          const foamEnv = this.ctx.createGain();
          foamEnv.gain.setValueAtTime(0.0001, crest);
          foamEnv.gain.linearRampToValueAtTime(0.24, crest + 0.28);
          foamEnv.gain.exponentialRampToValueAtTime(0.0001, crest + ebbDur);

          foam.connect(foamLp);
          foamLp.connect(foamEnv);
          foamEnv.connect(voiceInput);
          foam.start(crest, Math.random() * 3, ebbDur + 0.2);
        },
        [1200, 2600],
      );

      // 极稀疏远方海鸥轻鸣（约 7–15 秒偶发 1 声）
      schedulePeriodic(
        7000,
        15000,
        () => {
          if (!this.ctx || disposed) return;
          this.triggerDistantSeabird(this.ctx, voiceInput, 1.0);
        },
        [4000, 8500],
      );
    } else if (biome === 'swamp') {
      // 毒沼 · 暖沼咕嘟：极轻湿润超低频底床 + 稀疏圆润 ASMR 水泡上浮破开（150Hz → 420–520Hz）
      const bed = this.createLoopNoise(ctx, 'brown');
      const bedLp = ctx.createBiquadFilter();
      bedLp.type = 'lowpass';
      bedLp.frequency.value = 210;
      bedLp.Q.value = 0.65;
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.26;

      bed.connect(bedLp);
      bedLp.connect(bedGain);
      bedGain.connect(voiceInput);
      addLfo(0.06, 0.05, bedGain.gain);
      sources.push(bed);
      nodes.push(bed, bedLp, bedGain);

      // 每 0.7–2.5 秒随机冒出 1–3 个错落圆润水泡
      schedulePeriodic(
        700,
        2500,
        () => {
          if (!this.ctx || disposed) return;
          const now = this.ctx.currentTime;
          const count = 1 + Math.floor(Math.random() * 3);
          let offset = 0;

          for (let i = 0; i < count; i++) {
            const t0 = now + offset;
            const durSec = 0.045 + Math.random() * 0.045; // 45–90ms
            const startHz = 150 + Math.random() * 55;
            const endHz = 420 + Math.random() * 100; // 420–520Hz

            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(startHz, t0);
            osc.frequency.exponentialRampToValueAtTime(endHz, t0 + durSec);

            const env = this.ctx.createGain();
            const peak = (0.036 + Math.random() * 0.022) * (i === 0 ? 1 : 0.78);
            env.gain.setValueAtTime(0.0001, t0);
            env.gain.linearRampToValueAtTime(peak, t0 + durSec * 0.3);
            env.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec + 0.025);

            osc.connect(env);
            env.connect(voiceInput);
            osc.start(t0);
            osc.stop(t0 + durSec + 0.035);

            offset += 0.11 + Math.random() * 0.16;
          }
        },
        [500, 1200],
      );
    } else if (biome === 'land') {
      // 陆地 · 林风拂叶：极轻森林低风（≤ 360Hz）+ 6–10 秒阵风树叶摩挲（520–1050Hz，风过即静）+ 远方林鸟轻啾
      const wind = this.createLoopNoise(ctx, 'brown');
      const windLp = ctx.createBiquadFilter();
      windLp.type = 'lowpass';
      windLp.frequency.value = 280;
      windLp.Q.value = 0.6;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.30;

      wind.connect(windLp);
      windLp.connect(windGain);
      windGain.connect(voiceInput);
      addLfo(0.08, 60, windLp.frequency);
      addLfo(0.07, 0.07, windGain.gain);
      sources.push(wind);
      nodes.push(wind, windLp, windGain);

      // 6–10 秒阵风起伏的柔和树叶摩挲，风过即静
      schedulePeriodic(
        6000,
        10000,
        () => {
          if (!this.ctx || !this.pinkBuffer || disposed) return;
          const now = this.ctx.currentTime;
          const riseSec = 1.6 + Math.random() * 0.8;
          const fallSec = 2.2 + Math.random() * 1.0;
          const totalSec = riseSec + fallSec;

          const leaf = this.ctx.createBufferSource();
          leaf.buffer = this.pinkBuffer;
          leaf.loop = true;

          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 0.95;
          bp.frequency.setValueAtTime(560, now);
          bp.frequency.exponentialRampToValueAtTime(980, now + riseSec);
          bp.frequency.exponentialRampToValueAtTime(540, now + totalSec);

          const env = this.ctx.createGain();
          const peak = 0.22 + Math.random() * 0.08;
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(peak, now + riseSec);
          env.gain.exponentialRampToValueAtTime(0.0001, now + totalSec);

          leaf.connect(bp);
          bp.connect(env);
          env.connect(voiceInput);
          leaf.start(now, Math.random() * 3, totalSec + 0.15);
        },
        [1000, 2500],
      );

      // 极稀疏远方林间小鸟轻啾（8–16 秒偶发 1 声）
      schedulePeriodic(
        8000,
        16000,
        () => {
          if (!this.ctx || disposed) return;
          this.triggerDistantForestBird(this.ctx, voiceInput);
        },
        [4500, 9500],
      );
    } else if (biome === 'sand') {
      // 流沙 · 沙漏细流：平滑布朗+粉红混合经温暖带通 650–1350Hz + 5–8 秒翻沙漏慢呼吸包络
      const brown = this.createLoopNoise(ctx, 'brown');
      const pink = this.createLoopNoise(ctx, 'pink');

      const brownMix = ctx.createGain();
      brownMix.gain.value = 0.52;
      const pinkMix = ctx.createGain();
      pinkMix.gain.value = 0.34;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 960;
      bp.Q.value = 0.78;

      const trickleGain = ctx.createGain();
      trickleGain.gain.value = 0.42;

      brown.connect(brownMix);
      pink.connect(pinkMix);
      brownMix.connect(bp);
      pinkMix.connect(bp);
      bp.connect(trickleGain);
      trickleGain.connect(voiceInput);

      // 约 6.5 秒（0.15Hz）温柔翻沙漏呼吸起伏
      addLfo(0.15, 170, bp.frequency);
      addLfo(0.14, 0.09, trickleGain.gain);
      sources.push(brown, pink);
      nodes.push(brown, pink, brownMix, pinkMix, bp, trickleGain);
    } else if (biome === 'lava') {
      // 岩浆 · 熔流低涌：超低频 65–200Hz 温热厚重流体缓慢翻涌 + 极稀疏低沉熔岩热泡闷响（75Hz → 155Hz）
      const noise = this.createLoopNoise(ctx, 'brown');
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 48;
      hp.Q.value = 0.6;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 135;
      lp.Q.value = 0.72;

      const flowGain = ctx.createGain();
      flowGain.gain.value = 0.72;

      noise.connect(hp);
      hp.connect(lp);
      lp.connect(flowGain);
      flowGain.connect(voiceInput);

      addLfo(0.11, 45, lp.frequency);
      addLfo(0.08, 0.14, flowGain.gain);
      sources.push(noise);
      nodes.push(noise, hp, lp, flowGain);

      // 极稀疏低沉熔岩热泡闷响（彻底去除尖锐噼啪白噪）
      schedulePeriodic(
        1800,
        4200,
        () => {
          if (!this.ctx || disposed) return;
          const now = this.ctx.currentTime;
          const durSec = 0.15 + Math.random() * 0.09;
          const startHz = 72 + Math.random() * 14;
          const endHz = 142 + Math.random() * 18;

          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(startHz, now);
          osc.frequency.exponentialRampToValueAtTime(endHz, now + durSec);

          const env = this.ctx.createGain();
          const peak = 0.068 + Math.random() * 0.032;
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(peak, now + durSec * 0.35);
          env.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.08);

          osc.connect(env);
          env.connect(voiceInput);
          osc.start(now);
          osc.stop(now + durSec + 0.1);
        },
        [900, 2000],
      );
    } else if (biome === 'ice') {
      // 冰海 · 冰川轻吟：极轻极地低风垫（≤ 340Hz）+ 每隔 3.5–6.5 秒空灵冰晶泛音
      const wind = this.createLoopNoise(ctx, 'brown');
      const windLp = ctx.createBiquadFilter();
      windLp.type = 'lowpass';
      windLp.frequency.value = 260;
      windLp.Q.value = 0.65;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.30;

      wind.connect(windLp);
      windLp.connect(windGain);
      windGain.connect(voiceInput);

      addLfo(0.09, 55, windLp.frequency);
      addLfo(0.07, 0.06, windGain.gain);
      sources.push(wind);
      nodes.push(wind, windLp, windGain);

      const crystalNotes = [659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      schedulePeriodic(
        3500,
        6500,
        () => {
          if (!this.ctx || disposed) return;
          const now = this.ctx.currentTime;
          const freq = crystalNotes[Math.floor(Math.random() * crystalNotes.length)] ?? 880.0;
          const decaySec = 2.6 + Math.random() * 0.9;

          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.026, now + 0.12);
          env.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

          osc.connect(env);
          env.connect(voiceInput);
          osc.start(now);
          osc.stop(now + decaySec + 0.08);
        },
        [1400, 2800],
      );
    } else {
      // starlight：星海 · 深空星息（几乎零噪点的超暖宇宙低频双音共鸣垫 + 0.06Hz 呼吸 + 极稀疏星尘柔铃）
      const dust = this.createLoopNoise(ctx, 'brown');
      const dustLp = ctx.createBiquadFilter();
      dustLp.type = 'lowpass';
      dustLp.frequency.value = 175;
      dustLp.Q.value = 0.6;
      const dustGain = ctx.createGain();
      dustGain.gain.value = 0.10;

      dust.connect(dustLp);
      dustLp.connect(dustGain);
      dustGain.connect(voiceInput);

      const droneA = ctx.createOscillator();
      droneA.type = 'sine';
      droneA.frequency.value = 110; // A2
      const droneB = ctx.createOscillator();
      droneB.type = 'sine';
      droneB.frequency.value = 164.81; // E3
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.036;

      droneA.connect(droneGain);
      droneB.connect(droneGain);
      droneGain.connect(voiceInput);

      droneA.start(ctx.currentTime);
      droneB.start(ctx.currentTime);

      addLfo(0.06, 0.014, droneGain.gain);
      sources.push(dust, droneA, droneB);
      nodes.push(dust, dustLp, dustGain, droneA, droneB, droneGain);

      const stardustNotes = [523.25, 659.25, 783.99, 987.77];
      schedulePeriodic(
        4500,
        8500,
        () => {
          if (!this.ctx || disposed) return;
          const now = this.ctx.currentTime;
          const freq = stardustNotes[Math.floor(Math.random() * stardustNotes.length)] ?? 659.25;
          const decaySec = 2.8 + Math.random() * 0.8;

          const osc = this.ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;

          const env = this.ctx.createGain();
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.022, now + 0.1);
          env.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

          osc.connect(env);
          env.connect(voiceInput);
          osc.start(now);
          osc.stop(now + decaySec + 0.08);
        },
        [2000, 4200],
      );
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
    if (!this.state.enabled || this.journeyOwnsBuses || this.pageHidden || !this.state.lofiEnabled || !this.ctx || !this.lofiBus) {
      return;
    }

    const triggerChord = () => {
      if (!this.state.enabled || this.journeyOwnsBuses || this.pageHidden || !this.state.lofiEnabled || !this.ctx || !this.lofiBus) {
        return;
      }
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const dark = this.state.isDark;
      const chords = dark ? NIGHT_CHORDS_HZ : DAY_CHORDS_HZ;
      const chord = chords[this.lofiChordIdx % chords.length] ?? chords[0];
      this.lofiChordIdx = (this.lofiChordIdx + 1) % chords.length;

      const stepSec = dark ? 4.8 : 3.8;
      // 柔化电钢和弦低通至 ~850–960Hz，与 8 大地貌 ASMR 叠放温暖融洽
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = dark ? 850 : 940;
      filter.Q.value = 0.55;
      filter.connect(this.lofiBus);

      // 柔和电钢琴和弦垫音（交错 30ms 微琶音，避免生硬齐奏）
      chord.forEach((freq, idx) => {
        const start = now + idx * 0.03;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        const peak = idx === 0 ? 0.056 : 0.031;
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(peak, start + 0.48);
        env.gain.exponentialRampToValueAtTime(0.0001, start + stepSec * 0.96);

        osc.connect(env);
        env.connect(filter);
        osc.start(start);
        osc.stop(start + stepSec);
      });

      // 偶发极轻柔五声音阶高音点缀
      if (Math.random() < 0.5) {
        const pool = dark ? NIGHT_MELODY_POOL : DAY_MELODY_POOL;
        const noteHz = pool[Math.floor(Math.random() * pool.length)] ?? 523.25;
        const start = now + stepSec * 0.48;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(noteHz, start);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.022, start + 0.1);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
        osc.connect(env);
        env.connect(filter);
        osc.start(start);
        osc.stop(start + 1.55);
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
    const masterTarget = this.state.enabled && !this.journeyOwnsBuses && !this.pageHidden
      ? Math.max(0.0001, this.state.volume * MASTER_GAIN_SCALE)
      : 0.0001;
    const ambientTarget = this.state.ambientEnabled ? AMBIENT_BUS_GAIN : 0.0001;
    const lofiTarget = this.state.lofiEnabled ? LOFI_BUS_GAIN : 0.0001;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(masterTarget, now, Math.max(0.04, rampSec * 0.35));

    this.ambientBus.gain.cancelScheduledValues(now);
    this.ambientBus.gain.setTargetAtTime(ambientTarget, now, Math.max(0.04, rampSec * 0.35));

    this.lofiBus.gain.cancelScheduledValues(now);
    this.lofiBus.gain.setTargetAtTime(lofiTarget, now, Math.max(0.04, rampSec * 0.35));
  }

  private clearSuspendTimer(): void {
    if (this.suspendTimer) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  async setEnabled(enabled: boolean): Promise<boolean> {
    const request = ++this.soundRequest;
    this.disarmGestureUnlock();
    this.state = { ...this.state, soundAllowed: enabled };
    this.savePreferences();
    if (!enabled) {
      this.state = { ...this.state, enabled: false };
      this.journey.stopChime();
      this.syncJourney();
      this.stopLofiLoop();
      this.applyBusGains(0.2);
      this.clearSuspendTimer();
      if (this.ctx && this.ctx.state === 'running') {
        const ctxRef = this.ctx;
        this.suspendTimer = setTimeout(() => {
          this.suspendTimer = null;
          if (!this.state.enabled && this.ctx === ctxRef && ctxRef.state === 'running') {
            void ctxRef.suspend().catch(() => {});
          }
        }, 260);
      }
      this.emit();
      return false;
    }

    this.clearSuspendTimer();
    const ctx = this.ensureContext();
    const inJourney = this.journeyStage !== 'home';
    if (inJourney && typeof window !== 'undefined') {
      this.journeyArmed = true;
      this.state = { ...this.state, enabled: true };
      this.journey.retryOnGesture();
      this.syncJourney();
      this.emit();
    }
    if (!ctx) {
      this.state = { ...this.state, supported: false };
      this.emit();
      return this.state.enabled;
    }
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // MP3 playback has its own browser permission and can still succeed.
      if (request !== this.soundRequest || inJourney) return this.state.enabled;
      this.state = { ...this.state, enabled: false };
      this.emit();
      return false;
    }

    if (request !== this.soundRequest || ctx !== this.ctx) return this.state.enabled;
    this.state = { ...this.state, enabled: true, supported: true };
    if (!this.journeyOwnsBuses && !this.activeVoice) {
      this.crossfadeToBiome(this.state.biome, 0.9);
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
    if (this.state.enabled && !this.journeyOwnsBuses && this.ctx) {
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
    this.syncJourney();
    this.emit();
  }

  setAmbientEnabled(ambientEnabled: boolean): void {
    if (this.state.ambientEnabled === ambientEnabled) return;
    this.state = { ...this.state, ambientEnabled };
    this.savePreferences();
    if (this.state.enabled && !this.journeyOwnsBuses && ambientEnabled && !this.activeVoice && this.ctx) {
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
    this.syncJourney();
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
      tone(659.25, 0, 0.09, 0.068, 'triangle');
      tone(987.77, 0.065, 0.14, 0.062, 'sine');
    } else if (kind === 'grow') {
      tone(523.25, 0, 0.11, 0.062, 'triangle');
      tone(659.25, 0.08, 0.12, 0.062, 'triangle');
      tone(783.99, 0.16, 0.18, 0.065, 'sine');
    } else {
      tone(440, 0, 0.055, 0.045, 'triangle');
    }
  }

  close(): void {
    this.soundRequest++;
    this.disarmGestureUnlock();
    this.journey.close();
    this.journeyStage = 'home';
    this.journeyOwnsBuses = false;
    this.journeyArmed = false;
    this.pageHidden = false;
    this.stopLofiLoop();
    this.clearSuspendTimer();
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
      this.ambientLimiter = null;
      this.lofiBus = null;
      this.chimeBus = null;
      this.brownBuffer = null;
      this.pinkBuffer = null;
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
