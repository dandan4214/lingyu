export type StoryAct = 0 | 1 | 2;
export type StoryPhase = 'ready' | 'playing';

export interface StoryActConfig {
  readonly act: StoryAct;
  readonly key: 'drop' | 'planet' | 'launch';
  readonly headline: string;
  readonly subtext?: string;
  readonly hotspotLabel: string;
  /** 热点在 4:3 透明底舞台内的百分比定位 */
  readonly hotspotX: number;
  readonly hotspotY: number;
  /** 本幕纯像素引擎演出时长（毫秒） */
  readonly durationMs: number;
}

export const ACT1_DROP_DURATION_MS = 1350;
export const ACT2_PLANET_DURATION_MS = 1500;
export const ACT3_DIVE_DURATION_MS = 750;

/**
 * 3 幕纯手动交互新用户引导配置（全部透明底纯像素代码引擎渲染，彻底无 MP4）：
 * - 第 1 幕：点水滴 → 4 股星光水流同时注入 2×2 四块地皮，一步跃升展现 4 套满阶 S4 王牌奇观
 * - 第 2 幕：点 2×2 满阶群岛 → 26 块多地貌微缩地皮汇拢成 3D 自转像素星球
 * - 第 3 幕：点 3D 星球 → 0.75s 干脆俯冲直接进入下一步
 */
export const STORY_ACTS: readonly StoryActConfig[] = [
  {
    act: 0,
    key: 'drop',
    headline: '采集今天的 Token 消耗，点亮专属地形',
    subtext: '只计数字，不读也不传任何代码内容',
    hotspotLabel: '点击水滴',
    hotspotX: 50,
    hotspotY: 18,
    durationMs: ACT1_DROP_DURATION_MS,
  },
  {
    act: 1,
    key: 'planet',
    headline: '攒够 30 块地形，领取你的专属星球',
    subtext: '每天一块不同地貌，满 30 块收进个人星系',
    hotspotLabel: '点击群岛',
    hotspotX: 50,
    hotspotY: 58,
    durationMs: ACT2_PLANET_DURATION_MS,
  },
  {
    act: 2,
    key: 'launch',
    headline: '现在，开启你的第一颗星球',
    hotspotLabel: '点击星球',
    hotspotX: 50,
    hotspotY: 50,
    durationMs: ACT3_DIVE_DURATION_MS,
  },
] as const;

export interface StoryState {
  act: StoryAct;
  phase: StoryPhase;
  finished: boolean;
}

export const INITIAL_STORY_STATE: StoryState = {
  act: 0,
  phase: 'ready',
  finished: false,
};

export type StoryEvent =
  | { type: 'click'; reducedMotion?: boolean }
  | { type: 'media-ended' }
  | { type: 'jump'; act: StoryAct }
  | { type: 'reset' };

/**
 * 纯手动 3 幕推进状态机：
 * - 第 1~2 幕点击 → 进入 playing；播完（media-ended）→ 直接停在下一幕 ready 待机态（绝不自动连播）
 * - 第 3 幕点击 → 进入 playing（约 0.75s 俯冲动效）；播完（media-ended）→ finished = true 直接触发 onFinish
 * - reducedMotion 下：第 1~2 幕点击直接切至下一幕 ready，第 3 幕点击直接 finished = true
 */
export function reduceStoryState(state: StoryState, event: StoryEvent): StoryState {
  if (event.type === 'reset') {
    return { ...INITIAL_STORY_STATE };
  }

  if (event.type === 'jump') {
    return {
      act: event.act,
      phase: 'ready',
      finished: false,
    };
  }

  if (state.finished) return state;

  if (event.type === 'click') {
    if (state.phase === 'playing') return state;
    if (event.reducedMotion) {
      if (state.act < 2) {
        return {
          act: (state.act + 1) as StoryAct,
          phase: 'ready',
          finished: false,
        };
      }
      return {
        act: 2,
        phase: 'ready',
        finished: true,
      };
    }
    return {
      act: state.act,
      phase: 'playing',
      finished: false,
    };
  }

  // media-ended
  if (state.phase !== 'playing') return state;
  if (state.act < 2) {
    return {
      act: (state.act + 1) as StoryAct,
      phase: 'ready',
      finished: false,
    };
  }
  return {
    act: 2,
    phase: 'ready',
    finished: true,
  };
}
