import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOURNEY_AUDIO_POS_KEY, JourneyAudio } from '../src/audio/journeyAudio.ts';
import {
  AUDIO_PREFS_STORAGE_KEY,
  AmbientSoundEngine,
  parseStoredPreferences,
} from '../src/audio/ambientEngine.ts';

function withFakeBrowserEnv(
  options: {
    rejectPlay?: boolean;
    storedPrefs?: Record<string, unknown>;
  },
  fn: (ctx: {
    tracks: Array<{ src: string; volume: number; currentTime: number; paused: boolean; playCalls: number }>;
    tick: (ms: number) => void;
    dispatchWindow: (type: 'pointerdown' | 'keydown') => void;
    setRejectPlay: (reject: boolean) => void;
    listeners: Map<string, Set<() => void>>;
    storage: Map<string, string>;
  }) => Promise<void> | void,
) {
  let rejectPlay = Boolean(options.rejectPlay);
  const tracks: Array<{
    src: string;
    volume: number;
    currentTime: number;
    paused: boolean;
    playCalls: number;
  }> = [];

  class FakeAudio {
    src = '';
    preload = '';
    loop = false;
    volume = 1;
    currentTime = 0;
    paused = true;
    playCalls = 0;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      tracks.push(this);
    }
    play() {
      this.playCalls++;
      if (rejectPlay) {
        this.paused = true;
        return Promise.reject(new Error('NotAllowedError'));
      }
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    removeAttribute() {
      this.src = '';
    }
    load() {}
  }

  let time = 0;
  let id = 0;
  const frames = new Map<number, (time: number) => void>();
  const listeners = new Map<string, Set<() => void>>();
  const storage = new Map<string, string>();
  const session = new Map<string, string>();
  if (options.storedPrefs) {
    storage.set(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(options.storedPrefs));
  }

  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const audioDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'Audio');

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      performance: { now: () => time },
      requestAnimationFrame: (cb: (time: number) => void) => {
        frames.set(++id, cb);
        return id;
      },
      cancelAnimationFrame: (frameId: number) => {
        frames.delete(frameId);
      },
      addEventListener: (type: string, cb: () => void) => {
        const set = listeners.get(type) ?? new Set();
        set.add(cb);
        listeners.set(type, set);
      },
      removeEventListener: (type: string, cb: () => void) => {
        listeners.get(type)?.delete(cb);
      },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storage.set(k, v);
        },
      },
      sessionStorage: {
        getItem: (k: string) => session.get(k) ?? null,
        setItem: (k: string, v: string) => {
          session.set(k, v);
        },
        removeItem: (k: string) => {
          session.delete(k);
        },
      },
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { hidden: false },
  });
  Object.defineProperty(globalThis, 'Audio', { configurable: true, value: FakeAudio });

  const tick = (ms: number) => {
    time += ms;
    const pending = Array.from(frames.values());
    frames.clear();
    pending.forEach((callback) => callback(time));
  };

  const dispatchWindow = (type: 'pointerdown' | 'keydown') => {
    const cbs = Array.from(listeners.get(type) ?? []);
    cbs.forEach((cb) => cb());
  };

  const cleanup = () => {
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
    else Reflect.deleteProperty(globalThis, 'window');
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor);
    else Reflect.deleteProperty(globalThis, 'document');
    if (audioDescriptor) Object.defineProperty(globalThis, 'Audio', audioDescriptor);
    else Reflect.deleteProperty(globalThis, 'Audio');
  };

  return Promise.resolve()
    .then(() =>
      fn({
        tracks,
        tick,
        dispatchWindow,
        setRejectPlay: (val) => {
          rejectPlay = val;
        },
        listeners,
        storage,
      }),
    )
    .finally(cleanup);
}

test('已有声音偏好不会隐式静音，明确静音与音量会持久化读回', () => {
  assert.equal(parseStoredPreferences('{"volume":0.35}').soundAllowed, undefined);
  assert.equal(parseStoredPreferences('{"soundAllowed":false,"volume":0.5}').soundAllowed, false);
  assert.equal(parseStoredPreferences('{"soundAllowed":false,"volume":0.5}').volume, 0.5);
  assert.equal(parseStoredPreferences('{"soundAllowed":true}').soundAllowed, true);
});

test('新手全程连贯播放引导轻音乐：启动→引导→绑定→寻星→进场→机器人讲解压低，仅讲解结束后交接正式音乐', async () => {
  await withFakeBrowserEnv({}, ({ tracks, tick }) => {
    const player = new JourneyAudio();
    let handedOff = 0;
    const onHome = () => {
      handedOff++;
    };

    // 1. 启动页图标浮现即开始播放
    player.update('boot', 0.5, true, onHome);
    tick(400);
    assert.equal(tracks.length, 1);
    const track = tracks[0]!;
    assert.equal(track.paused, false);
    assert.ok(track.src.endsWith('/assets/audio/lingyu-onboarding.mp3'));
    track.currentTime = 4.2;

    // 2. 引导 -> 绑定 -> 寻星 -> 俯冲进场：复用同一音轨，不断音、不重头
    player.update('story', 0.5, true, onHome);
    tick(400);
    const storyVolume = track.volume;

    player.update('binding', 0.5, true, onHome);
    tick(400);
    assert.equal(tracks.length, 1);

    player.update('adoption', 0.5, true, onHome);
    tick(400);
    assert.ok(track.volume > storyVolume);

    // 俯冲进场不归零、不断音
    player.update('arrival', 0.5, true, onHome);
    tick(400);
    assert.ok(track.volume > 0.05);
    assert.equal(handedOff, 0);

    // 3. 机器人讲解阶段：柔和压低至约 0.65x，不中断旋律、不触发正式音乐交接
    player.update('coach', 0.5, true, onHome);
    tick(700);
    assert.equal(tracks.length, 1);
    assert.equal(track.currentTime, 4.2);
    assert.equal(track.paused, false);
    assert.ok(track.volume > 0.05 && track.volume < storyVolume);
    assert.equal(handedOff, 0);

    // 4. 完成/跳过机器人讲解进入 home：平滑淡出后释放并交接给正式星球/地块背景音乐
    player.update('home', 0.5, true, onHome);
    assert.equal(handedOff, 0);
    tick(700);
    assert.equal(track.paused, true);
    assert.equal(track.src, '');
    assert.equal(handedOff, 1);

    player.close();
  });
});

test('Autoplay 被拦截时静默降级并挂载一次性全局交互解锁，首次点击即无缝拉起音乐', async () => {
  await withFakeBrowserEnv({ rejectPlay: true }, async ({ tracks, dispatchWindow, setRejectPlay, listeners }) => {
    const engine = new AmbientSoundEngine('starlight', true);
    engine.startBootAudio();

    // 等待被拒 Promise 的微任务结算
    await new Promise((r) => setTimeout(r, 0));

    // 启动页尝试了 chime + onboarding，均被静默拦截且未抛异常
    const musicTrack = tracks.find((t) => t.src.endsWith('lingyu-onboarding.mp3'));
    assert.ok(musicTrack);
    assert.equal(musicTrack.paused, true);
    assert.equal(listeners.get('pointerdown')?.size, 1);
    assert.equal(listeners.get('keydown')?.size, 1);

    // 模拟用户首次点击页面，解除 Autoplay 拦截
    setRejectPlay(false);
    dispatchWindow('pointerdown');
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(musicTrack.paused, false);
    assert.equal(listeners.get('pointerdown')?.size ?? 0, 0);
    assert.equal(listeners.get('keydown')?.size ?? 0, 0);

    engine.close();
  });
});

test('用户曾显式静音时，刷新启动页尊重偏好不播音也不挂载解锁监听', async () => {
  await withFakeBrowserEnv(
    { storedPrefs: { soundAllowed: false, volume: 0.4 } },
    async ({ tracks, listeners }) => {
      const engine = new AmbientSoundEngine('coast', false);
      engine.startBootAudio();
      await new Promise((r) => setTimeout(r, 0));

      assert.equal(tracks.length, 0);
      assert.equal(engine.getState().enabled, false);
      assert.equal(listeners.get('pointerdown')?.size ?? 0, 0);

      engine.close();
    },
  );
});

test('主界面 pet 步骤跨页前往桌宠教学时延续引导配乐，桌宠讲解完成后淡出交接正式背景音乐', async () => {
  await withFakeBrowserEnv({}, async ({ tracks, tick }) => {
    // 1. 主界面机器人讲解中
    const studioEngine = new AmbientSoundEngine('starlight', true);
    studioEngine.startBootAudio();
    studioEngine.setJourneyStage('coach');
    tick(700);
    const studioMusic = tracks.find((t) => t.src.endsWith('lingyu-onboarding.mp3'));
    assert.ok(studioMusic);
    studioMusic.currentTime = 12.5;

    // 2. 点击「去看看桌宠」跳转前暂存播放游标，并销毁主页面实例模拟整页跳转
    studioEngine.saveJourneyCursor();
    assert.equal(window.sessionStorage.getItem(JOURNEY_AUDIO_POS_KEY), '12.5');
    studioEngine.close();

    // 3. 桌宠页 /companion?coach=1 接管教学，从原秒数续播引导轻音乐
    const petEngine = new AmbientSoundEngine('coast', false);
    petEngine.continueJourneyAtCoach();
    tick(700);
    const petTracks = tracks.filter((t) => t.src.endsWith('lingyu-onboarding.mp3'));
    const petMusic = petTracks[petTracks.length - 1]!;
    assert.equal(petMusic.paused, false);
    assert.equal(petMusic.currentTime, 12.5);
    assert.equal(window.sessionStorage.getItem(JOURNEY_AUDIO_POS_KEY), null);

    // 4. 桌宠讲解完成后进入 home：引导轻音乐平滑淡出并释放
    petEngine.setJourneyStage('home');
    tick(700);
    assert.equal(petMusic.paused, true);
    assert.equal(petMusic.src, '');

    petEngine.close();
  });
});

test('pet 步骤接续去看看桌宠与桌面端 openPetCoach 桥接完整存在', () => {
  const coachSrc = readFileSync(new URL('../src/components/FirstLaunchCoach.tsx', import.meta.url), 'utf8');
  const studioSrc = readFileSync(new URL('../src/components/LingyuStudio.tsx', import.meta.url), 'utf8');
  const companionSrc = readFileSync(new URL('../src/components/CompanionWidget.tsx', import.meta.url), 'utf8');
  const desktopMain = readFileSync(new URL('../../../desktop/main.cjs', import.meta.url), 'utf8');
  const desktopPreload = readFileSync(new URL('../../../desktop/preload.cjs', import.meta.url), 'utf8');

  assert.match(coachSrc, /去看看桌宠/);
  assert.match(coachSrc, /props\.onOpenPet/);
  assert.match(studioSrc, /openCoachPet/);
  assert.match(studioSrc, /\$\{COMPANION_PATH\}\?coach=1/);
  assert.match(studioSrc, /petCoachHandoff/);
  assert.match(companionSrc, /continueJourneyAtCoach/);
  assert.match(companionSrc, /onPetCoach/);
  assert.match(desktopMain, /lingyu:open-pet-coach/);
  assert.match(desktopMain, /lingyu:pet-coach/);
  assert.match(desktopPreload, /openPetCoach/);
  assert.match(desktopPreload, /onPetCoach/);
});

test('启动页 0.0s 立即触发启动音频，且 Electron 桌面端在 whenReady 前开启无手势自动播放', () => {
  const bootSplashSrc = readFileSync(
    new URL('../src/components/BootSplashScreen.tsx', import.meta.url),
    'utf8',
  );
  const desktopMainSrc = readFileSync(new URL('../../../desktop/main.cjs', import.meta.url), 'utf8');

  // 1. BootSplashScreen 挂载瞬间调用 chimeAtReveal()，不再等待 elapsedSec >= 0.4，且保留去重保护
  assert.match(bootSplashSrc, /chimeAttempted\.current/);
  assert.match(bootSplashSrc, /getAmbientEngine\(\)\.startBootAudio\(\)/);
  assert.equal(bootSplashSrc.includes('elapsedSec >= 0.4'), false);
  const callIdx = bootSplashSrc.indexOf('chimeAtReveal();');
  const reducedMotionIdx = bootSplashSrc.indexOf('if (reducedMotion)');
  assert.ok(callIdx > 0 && reducedMotionIdx > callIdx, 'chimeAtReveal() 应在 reducedMotion 分支前 0.0s 立即触发');

  // 2. desktop/main.cjs 在 app.whenReady() 之前设置 autoplay-policy = no-user-gesture-required
  const switchStmt = "app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');";
  const switchIdx = desktopMainSrc.indexOf(switchStmt);
  const readyIdx = desktopMainSrc.indexOf('app.whenReady()');
  assert.ok(switchIdx >= 0, 'desktop/main.cjs 必须开启 autoplay-policy: no-user-gesture-required');
  assert.ok(readyIdx > switchIdx, 'autoplay-policy 必须在 app.whenReady() 之前设置');
});
