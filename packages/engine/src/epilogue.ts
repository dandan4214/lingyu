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
    adj: '清晨微光里的',
    scene: '你习惯在清晨薄雾未散时打开编辑器',
    vibe: '带着晨露般的清醒',
  },
  noon: {
    adj: '午后晴空下的',
    scene: '你在日光最亮的时候一步步推进手头的事',
    vibe: '踏实又明亮',
  },
  dusk: {
    adj: '黄昏晚霞中的',
    scene: '你总在日落霞光漫过窗台时迎来灵感',
    vibe: '温柔又专注',
  },
  night: {
    adj: '深夜星光下的',
    scene: '当整座城市睡着，你的屏幕还亮着暖光',
    vibe: '安静而笃定',
  },
};

const THEME_SOUL: Record<PlanetTheme, { noun: string; imagery: string }> = {
  terran: { noun: '绿野生态', imagery: '山谷、树林与晴海一块块长了出来' },
  archipelago: { noun: '蔚蓝群岛', imagery: '珊瑚礁、水车坊与灯塔连成海岛航线' },
  desert_oasis: { noun: '沙海绿洲', imagery: '金色沙丘里长出了风车、泉眼与古驿' },
  frost_tundra: { noun: '冰雪冻原', imagery: '雪松、冰屋与极光把冬日留在了星面上' },
  volcanic: { noun: '火山熔岩', imagery: '黑曜锻坊与地热炉火点亮了整片山谷' },
  ice_fire: { noun: '冰火双面', imagery: '清冽冰原与滚烫熔岩在同一颗星上相遇' },
  toxic_mire: { noun: '荧光菌泽', imagery: '荧光蘑菇与萤火小径在雾气里悄悄发亮' },
  astral_sea: { noun: '星尘夜海', imagery: '八音盒、银河列车与摩天轮漂浮在夜空中' },
};

const MEDIUM_LABEL_CN: Record<MediumType, string> = {
  land: '青翠陆地',
  water: '深蓝海洋',
  coast: '阳光滨海',
  sand: '金色沙原',
  lava: '火山熔岩',
  swamp: '荧光菌沼',
  ice: '极地冰海',
  starlight: '液态星海',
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
    summaryLine = `留下了 1 条今日小记：「${only.length > 42 ? `${only.slice(0, 41)}…` : only}」。`;
  } else if (focusTags.length > 0) {
    summaryLine = `共写下 ${cleaned.length} 天小记，主要忙于「${focusTags.join(' · ')}」。`;
  } else {
    const latest = cleaned[cleaned.length - 1]!.text;
    summaryLine = `共记下 ${cleaned.length} 天足迹，最近一条写着：「${latest.length > 34 ? `${latest.slice(0, 33)}…` : latest}」。`;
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
        `「${amb.adj}${soul.noun}」`,
        `「第 #${input.planetNumber} 颗封存小星」`,
        `「${amb.adj}三十天成长记录」`,
      ]
    : [
        `「正在长大的${soul.noun}」`,
        `「${amb.adj}星球日记」`,
        `「第 #${input.planetNumber} 颗星的第 ${Math.max(1, input.litDays)} 天」`,
      ];
  const headline = headlinePool[h % headlinePool.length]!;

  const peakNote =
    input.peakDayTokens && input.peakDayTokens >= 100_000
      ? `最忙的一天用掉了 ${fmtEnergy(input.peakDayTokens)} Token，`
      : '';

  const notesSummary = summarizeDailyNotes(input.dailyNotes);
  const bodyBase = isComplete
    ? `${amb.scene}。30 个活跃日、累计 ${fmtEnergy(input.totalTokens)} Token，养出了这颗以${topMediumStr}为主的「${input.planetName}」——${peakNote}${soul.imagery}。愿这颗收进星系的小星球，替你记住这段${amb.vibe}的时光。`
    : `${amb.scene}。已经点亮 ${input.litDays}/30 块地块，累计 ${fmtEnergy(input.totalTokens)} Token——${peakNote}${soul.imagery}。每天敲下的代码，都在慢慢把这片${topMediumStr}养得更热闹。`;
  const body = notesSummary ? `${bodyBase} ${notesSummary.summaryLine}` : bodyBase;

  const signature = isComplete
    ? `ARCHIVE #${String(input.planetNumber).padStart(2, '0')} · 30/30 DAYS SEALED · ${fmtEnergy(input.totalTokens)} TOKENS`
    : `PLANET #${String(input.planetNumber).padStart(2, '0')} · ${input.litDays}/30 DAYS LIT · ${fmtEnergy(input.totalTokens)} TOKENS`;

  const tagline = isComplete
    ? `用 30 天的 AI 编程用量（${fmtEnergy(input.totalTokens)} Token），在灵屿养成了第 #${input.planetNumber} 颗像素星球「${input.planetName}」`
    : `我在灵屿把每天的 AI 用量养成像素星球：已点亮 ${input.litDays}/30 天，累计 ${fmtEnergy(input.totalTokens)} Token 🪐`;

  return { headline, body, signature, tagline, notesSummary };
}
