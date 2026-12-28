export type StoryAct = 0 | 1 | 2 | 3;
export type StoryPhase = 'ready' | 'playing';

export interface StoryActConfig {
  readonly act: StoryAct;
  readonly key: 'drop' | 'grow' | 'planet' | 'launch';
  readonly headline: string;
  readonly subtext?: string;
  readonly hotspotLabel: string;
  /** 热点在 4:3 透明底舞台内的百分比定位 */
  readonly hotspotX: number;
  readonly hotspotY: number;
  /** 本幕纯像素引擎演出时长（毫秒） */
  readonly durationMs: number;
}

export const ACT1_DROP_DURATION_MS = 1200;
export const ACT2_GROW_DURATION_MS = 1700;
export const ACT3_PLANET_DURATION_MS = 1500;
export const ACT4_DIVE_DURATION_MS = 750;

/**
 * 四幕新用户引导配置（全部采用透明底纯像素代码引擎渲染，彻底弃用 MP4 视频）：
 * - 严格 0 系统 Emoji
 * - 明确声明仅统计数字、绝不读取或上传任何代码内容
 * - 无「下一步」按钮文案、无自动连播
 */
export const STORY_ACTS: readonly StoryActConfig[] = [
  {
    act: 0,
    key: 'drop',
    headline: '采集今天的 Token 消耗，点亮这块土地',
    subtext: '只计数字，不读也不传任何代码内容',
    hotspotLabel: '点击水滴',
    hotspotX: 50,
    hotspotY: 26,
    durationMs: ACT1_DROP_DURATION_MS,
  },
  {
    act: 1,
    key: 'grow',
    headline: '今天 Token 越多，岛上的风景越丰富',
    subtext: '同一天的用量持续累积，最高长成完整奇观',
    hotspotLabel: '点击小岛',
    hotspotX: 50,
    hotspotY: 56,
    durationMs: ACT2_GROW_DURATION_MS,
  },
  {
    act: 2,
    key: 'planet',
    headline: '攒够 30 块地形，领取你的专属星球',
    subtext: '每天一块不同地貌，满 30 块收进个人星系',
    hotspotLabel: '点击小岛',
    hotspotX: 50,
    hotspotY: 52,
    durationMs: ACT3_PLANET_DURATION_MS,
  },
  {
    act: 3,
    key: 'launch',
    headline: '现在，开启你的第一颗星球',
    hotspotLabel: '点击星球',
    hotspotX: 50,
    hotspotY: 50,
    durationMs: ACT4_DIVE_DURATION_MS,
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
 * 纯手动四幕推进状态机：
 * - 第 1~3 幕点击 → 进入 playing；播完（media-ended）→ 直接停在下一幕 ready 待机态（绝不自动连播）
 * - 第 4 幕点击 → 进入 playing（约 0.75s 俯冲动效）；播完（media-ended）→ finished = true 直接触发 onFinish
 * - reducedMotion 下：第 1~3 幕点击直接切至下一幕 ready，第 4 幕点击直接 finished = true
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
      if (state.act < 3) {
        return {
          act: (state.act + 1) as StoryAct,
          phase: 'ready',
          finished: false,
        };
      }
      return {
        act: 3,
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
  if (state.act < 3) {
    return {
      act: (state.act + 1) as StoryAct,
      phase: 'ready',
      finished: false,
    };
  }
  return {
    act: 3,
    phase: 'ready',
    finished: true,
  };
}
