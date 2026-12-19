import { hashString } from './prng.ts';
import type { AmbienceType, MediumType, PlanetTheme } from './types.ts';

export interface PlanetEpilogueInput {
  planetNumber: number;
  planetSeed: string;
  planetName: string;
  theme: PlanetTheme;
  dominantAmbience: AmbienceType;
  litDays: number;
  totalTokens: number;
  peakDayTokens?: number;
  mediumCounts?: Partial<Record<MediumType, number>>;
}

export interface PlanetEpilogue {
  /** 诗意主标题（用于海报与封存展柜大字） */
  headline: string;
  /** 2-3 句细腻文学感结语（随作息时段、星球主题、累计能量与地貌生态定制） */
  body: string;
  /** 策展落款 */
  signature: string;
  /** 极简一句话金句（适合分享配文与桌宠微语） */
  tagline: string;
}

const AMBIENCE_POETRY: Record<AmbienceType, { adj: string; scene: string; vibe: string }> = {
  morning: {
    adj: '晨曦微光里的',
    scene: '你习惯在清晨第一缕薄雾尚未散去时敲下灵感',
    vibe: '带着露水般的清醒与笃定',
  },
  noon: {
    adj: '正午晴空下的',
    scene: '你在日光最明朗的时刻专注推进每一段构想',
    vibe: '沉稳、明亮、充满生长的力量',
  },
  dusk: {
    adj: '暮色琥珀中的',
    scene: '你总在日落霞光漫过窗台时迎来思绪的丰收',
    vibe: '温柔而炽热地把零散想法织成星图',
  },
  night: {
    adj: '深夜星穹下的',
    scene: '当整座城市沉入梦乡，你的屏幕仍亮着不熄的星火',
    vibe: '安静、深邃，像独自点亮一座宇宙灯塔',
  },
};

const THEME_SOUL: Record<PlanetTheme, { noun: string; imagery: string }> = {
  terran: { noun: '生机沃土', imagery: '山谷、森林与碧海在指尖次第苏醒' },
  archipelago: { noun: '蔚蓝群岛', imagery: '珊瑚礁、潮汐磨坊与海风灯塔连成群岛航线' },
  desert_oasis: { noun: '流金绿洲', imagery: '炽烈沙海里绽放出风车、泉眼与古老遗迹' },
  frost_tundra: { noun: '极光冰境', imagery: '晶莹雪松与极光穹顶封存了最澄澈的思考' },
  volcanic: { noun: '炽焰熔核', imagery: '黑曜齿轮与地热炉火锻造出高密度的创造能量' },
  ice_fire: { noun: '冰火双生', imagery: '冷峻理性与滚烫灵感在同一颗星球上奇迹共存' },
  toxic_mire: { noun: '荧光秘沼', imagery: '幽绿孢子与奇异生灵在迷雾深处悄然繁衍' },
  astral_sea: { noun: '星辉幻海', imagery: '八音盒、星轨列车与银河摩天轮悬浮在无垠夜空' },
};

const MEDIUM_LABEL_CN: Record<MediumType, string> = {
  land: '青翠陆地',
  water: '深蓝海洋',
  coast: '阳光滨海',
  sand: '金色沙原',
  lava: '熔岩火域',
  swamp: '荧光幽沼',
  ice: '极地冰海',
  starlight: '星辉秘境',
};

function fmtEnergy(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

export function generatePlanetEpilogue(input: PlanetEpilogueInput): PlanetEpilogue {
  const amb = AMBIENCE_POETRY[input.dominantAmbience] ?? AMBIENCE_POETRY.noon;
  const soul = THEME_SOUL[input.theme] ?? THEME_SOUL.terran;
  const h = hashString(`${input.planetSeed}:${input.planetNumber}`);

  const topMedium = (Object.entries(input.mediumCounts ?? {}) as Array<[MediumType, number]>)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  const topMediumStr = topMedium ? MEDIUM_LABEL_CN[topMedium] : soul.noun;

  const isComplete = input.litDays >= 30;
  const headlinePool = isComplete
    ? [
        `「${amb.adj}${soul.noun}终章」`,
        `「献给第 #${input.planetNumber} 颗被点亮的星」`,
        `「${amb.adj}三十日创造力标本」`,
      ]
    : [
        `「正在生长的${soul.noun}」`,
        `「${amb.adj}灵屿生长手记」`,
        `「第 #${input.planetNumber} 颗星球的第 ${Math.max(1, input.litDays)} 页」`,
      ];
  const headline = headlinePool[h % headlinePool.length]!;

  const peakNote =
    input.peakDayTokens && input.peakDayTokens >= 100_000
      ? `最炽热的一天曾倾注 ${fmtEnergy(input.peakDayTokens)} Token，`
      : '';

  const body = isComplete
    ? `${amb.scene}。历经整整 30 个有效创造日，你以 ${fmtEnergy(input.totalTokens)} Token 浇灌出这颗以${topMediumStr}为主调的「${input.planetName}」——${peakNote}${soul.imagery}。愿这枚被时间封存的微缩宇宙，记住你每一段${amb.vibe}的旅程。`
    : `${amb.scene}。截至目前，你已点亮 ${input.litDays}/30 块生态地皮，累计汇聚 ${fmtEnergy(input.totalTokens)} Token——${peakNote}${soul.imagery}。每一次与 AI 的深度共创，都在悄悄把这片${topMediumStr}推向更丰盈的明天。`;

  const signature = isComplete
    ? `ARCHIVE #${String(input.planetNumber).padStart(2, '0')} · 30/30 DAYS SEALED · ${fmtEnergy(input.totalTokens)} TOKENS`
    : `PLANET #${String(input.planetNumber).padStart(2, '0')} · ${input.litDays}/30 DAYS LIT · ${fmtEnergy(input.totalTokens)} TOKENS`;

  const tagline = isComplete
    ? `我用 30 天的 AI 创造力（${fmtEnergy(input.totalTokens)} Token），在「灵屿」亲手封存了第 #${input.planetNumber} 颗像素星球「${input.planetName}」！`
    : `我在「灵屿」把每天的 AI Token 养成 2.5D 像素星球：已点亮 ${input.litDays}/30 天，累计 ${fmtEnergy(input.totalTokens)} Token 🪐`;

  return { headline, body, signature, tagline };
}
