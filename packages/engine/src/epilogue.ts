import { hashString } from './prng.ts';
import type { AmbienceType, MediumType, PlanetTheme } from './types.ts';

export interface DailyNoteEntry {
  logicalDate?: string | null;
  tileIndex?: number;
  note: string;
  tokens?: number;
}

export interface DailyNotesSummary {
  /** 有记录的天数 */
  noteCount: number;
  /** 提取出的高频聚焦方向标签（如「架构重构」「前端像素」「Bug 排查」） */
  focusTags: string[];
  /** 用于分享卡与封存结语的 1-2 句凝练总结 */
  summaryLine: string;
  /** 精选代表性原话摘录（最多 3 条） */
  highlights: Array<{ date: string; text: string }>;
}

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
  dailyNotes?: DailyNoteEntry[];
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
  /** 基于每日一句话记录自动生成的卡片总结（无记录时为 null） */
  notesSummary: DailyNotesSummary | null;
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

const NOTE_TOPIC_RULES: Array<{ label: string; keywords: string[] }> = [
  { label: '界面与视觉', keywords: ['ui', '界面', '样式', '像素', '动画', '渲染', '视觉', '美术', '设计', '前端', '页面', '海报', '图标'] },
  { label: '架构与重构', keywords: ['架构', '重构', '拆分', '抽象', '引擎', '管线', '状态', '数据', '接口', 'api', '后端', '数据库', '同步'] },
  { label: '排障与修复', keywords: ['bug', '修复', '排查', '报错', '卡顿', '性能', '优化', '内存', '兼容', '问题', '调试', 'debug'] },
  { label: '测试与发布', keywords: ['测试', '单测', '验收', '构建', '打包', '部署', '上线', '发布', 'dmg', 'ci'] },
  { label: '文档与方案', keywords: ['文档', '方案', '规划', '需求', 'prd', '复盘', '总结', '笔记', '写作', '调研'] },
  { label: 'AI 与 Agent', keywords: ['agent', 'prompt', '模型', 'mcp', 'skill', '技能', 'workflow', 'claude', 'codex', 'gemini', 'token'] },
];

export function summarizeDailyNotes(rawNotes?: DailyNoteEntry[] | null): DailyNotesSummary | null {
  if (!rawNotes || rawNotes.length === 0) return null;
  const cleaned = rawNotes
    .map((n) => ({
      date: (n.logicalDate ?? '').trim(),
      text: (n.note ?? '').trim().replace(/\s+/g, ' '),
      tokens: n.tokens ?? 0,
    }))
    .filter((n) => n.text.length > 0);
  if (cleaned.length === 0) return null;

  const scores = new Map<string, number>();
  for (const item of cleaned) {
    const lower = item.text.toLowerCase();
    for (const rule of NOTE_TOPIC_RULES) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        scores.set(rule.label, (scores.get(rule.label) ?? 0) + 1);
      }
    }
  }
  const focusTags = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label]) => label);

  // 挑出最具代表性的最多 3 条（优先高 Token 日和最近记录，保持时间序）
  const sortedByWeight = [...cleaned].sort((a, b) => (b.tokens - a.tokens) || b.date.localeCompare(a.date));
  const picked = sortedByWeight
    .slice(0, 3)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({
      date: item.date ? item.date.slice(5) : '足迹',
      text: item.text.length > 36 ? `${item.text.slice(0, 35)}…` : item.text,
    }));

  let summaryLine: string;
  if (cleaned.length === 1) {
    const only = cleaned[0]!.text;
    summaryLine = `留下了 1 条今日足迹：「${only.length > 42 ? `${only.slice(0, 41)}…` : only}」。`;
  } else if (focusTags.length > 0) {
    summaryLine = `共写下 ${cleaned.length} 天创造手记，Token 主要投入在「${focusTags.join(' · ')}」等方向。`;
  } else {
    const latest = cleaned[cleaned.length - 1]!.text;
    summaryLine = `共记录了 ${cleaned.length} 天成长足迹，最近记下：「${latest.length > 34 ? `${latest.slice(0, 33)}…` : latest}」。`;
  }

  return {
    noteCount: cleaned.length,
    focusTags,
    summaryLine,
    highlights: picked,
  };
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

  const notesSummary = summarizeDailyNotes(input.dailyNotes);
  const bodyBase = isComplete
    ? `${amb.scene}。历经整整 30 个有效创造日，你以 ${fmtEnergy(input.totalTokens)} Token 浇灌出这颗以${topMediumStr}为主调的「${input.planetName}」——${peakNote}${soul.imagery}。愿这枚被时间封存的微缩宇宙，记住你每一段${amb.vibe}的旅程。`
    : `${amb.scene}。截至目前，你已点亮 ${input.litDays}/30 块生态地皮，累计汇聚 ${fmtEnergy(input.totalTokens)} Token——${peakNote}${soul.imagery}。每一次与 AI 的深度共创，都在悄悄把这片${topMediumStr}推向更丰盈的明天。`;
  const body = notesSummary ? `${bodyBase} ${notesSummary.summaryLine}` : bodyBase;

  const signature = isComplete
    ? `ARCHIVE #${String(input.planetNumber).padStart(2, '0')} · 30/30 DAYS SEALED · ${fmtEnergy(input.totalTokens)} TOKENS`
    : `PLANET #${String(input.planetNumber).padStart(2, '0')} · ${input.litDays}/30 DAYS LIT · ${fmtEnergy(input.totalTokens)} TOKENS`;

  const tagline = isComplete
    ? `我用 30 天的 AI 创造力（${fmtEnergy(input.totalTokens)} Token），在「灵屿」亲手封存了第 #${input.planetNumber} 颗像素星球「${input.planetName}」！`
    : `我在「灵屿」把每天的 AI Token 养成 2.5D 像素星球：已点亮 ${input.litDays}/30 天，累计 ${fmtEnergy(input.totalTokens)} Token 🪐`;

  return { headline, body, signature, tagline, notesSummary };
}
