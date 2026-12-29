export type JourneyStage =
  | 'boot'
  | 'home'
  | 'story'
  | 'binding'
  | 'adoption'
  | 'arrival'
  | 'coach';

const STAGE_LEVEL: Record<JourneyStage, number> = {
  boot: 0.24,
  home: 0,
  story: 0.27,
  binding: 0.24,
  adoption: 0.34,
  arrival: 0.24,
  /** 进入「我的星球」后的小机器人讲解期：柔和压低至约 0.65×，不中断旋律 */
  coach: 0.175,
};

const MUSIC_URL = '/assets/audio/lingyu-onboarding.mp3';
const CHIME_URL = '/assets/audio/lingyu-boot-chime.mp3';
export const JOURNEY_AUDIO_POS_KEY = 'lingyu:journey-audio-pos:v1';

function disposeAudio(audio: HTMLAudioElement) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

/** Owns one HTML media transport for the whole journey, including auth remounts. */
export class JourneyAudio {
  private music: HTMLAudioElement | null = null;
  private chime: HTMLAudioElement | null = null;
  private animation = 0;
  private target = 0;
  private requested = false;
  private blocked = false;
  private playAttempt = 0;
  private pendingStartTime: number | null = null;

  isBlocked(): boolean {
    return this.blocked;
  }

  getCurrentTime(): number {
    return this.music && Number.isFinite(this.music.currentTime) ? this.music.currentTime : 0;
  }

  setPendingStartTime(seconds: number | null) {
    this.pendingStartTime =
      typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  }

  update(
    stage: JourneyStage,
    volume: number,
    active: boolean,
    onHome: () => void,
    onBlocked?: () => void,
  ) {
    if (typeof window === 'undefined') return;
    const gain = active ? STAGE_LEVEL[stage] * volume : 0;
    if (!active) this.pause();
    if (stage === 'home' && (!this.music || !this.requested)) {
      this.releaseMusic();
      onHome();
      return;
    }
    if (!this.music && gain > 0) {
      this.music = new Audio();
      this.music.preload = 'none';
      this.music.loop = true;
      this.music.volume = 0;
      this.music.src = MUSIC_URL;
      if (this.pendingStartTime !== null) {
        const resumeAt = this.pendingStartTime;
        this.pendingStartTime = null;
        try {
          this.music.currentTime = resumeAt;
        } catch {
          const el = this.music;
          const applySeek = () => {
            try {
              el.currentTime = resumeAt;
            } catch {
              // ignore seek before metadata
            }
          };
          el.addEventListener?.('loadedmetadata', applySeek, { once: true });
        }
      }
    }
    const audio = this.music;
    if (!audio) return;
    if (gain > 0 && !this.requested && !this.blocked) {
      this.requested = true;
      const attempt = ++this.playAttempt;
      void Promise.resolve(audio.play()).catch(() => {
        if (this.music !== audio || attempt !== this.playAttempt) return;
        this.requested = false;
        this.blocked = true;
        onBlocked?.();
        if (stage === 'home') onHome();
      });
    }

    if (this.target === gain && this.animation && stage !== 'home') return;
    this.target = gain;
    window.cancelAnimationFrame(this.animation);
    this.animation = 0;
    const finish = () => {
      if (stage === 'home') {
        this.releaseMusic();
        onHome();
      }
    };
    if (audio.volume === gain || !this.requested) {
      audio.volume = gain;
      finish();
      return;
    }
    const from = audio.volume;
    const start = window.performance.now();
    const duration = stage === 'home' || stage === 'coach' ? 650 : 380;
    const frame = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      audio.volume = from + (gain - from) * progress;
      if (progress < 1) this.animation = window.requestAnimationFrame(frame);
      else {
        this.animation = 0;
        finish();
      }
    };
    this.animation = window.requestAnimationFrame(frame);
  }

  retryOnGesture() {
    this.blocked = false;
  }

  playBootChime(volume: number) {
    if (typeof window === 'undefined' || (typeof document !== 'undefined' && document.hidden) || !volume || this.chime) {
      return;
    }
    const audio = new Audio();
    this.chime = audio;
    audio.preload = 'none';
    audio.volume = volume * 0.28;
    audio.onended = audio.onerror = () => this.stopChime();
    audio.src = CHIME_URL;
    void Promise.resolve(audio.play()).catch(() => {
      if (this.chime === audio) this.stopChime();
    });
  }

  stopChime() {
    if (!this.chime) return;
    const audio = this.chime;
    this.chime = null;
    audio.onended = audio.onerror = null;
    disposeAudio(audio);
  }

  pause() {
    this.requested = false;
    this.playAttempt++;
    this.music?.pause();
  }

  private releaseMusic() {
    if (!this.music) return;
    window.cancelAnimationFrame(this.animation);
    this.animation = 0;
    this.requested = false;
    this.playAttempt++;
    this.target = 0;
    this.blocked = false;
    const audio = this.music;
    this.music = null;
    disposeAudio(audio);
  }

  close() {
    this.stopChime();
    this.releaseMusic();
  }
}
