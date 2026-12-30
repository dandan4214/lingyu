import {
  buildTileBlueprint,
  createRng,
  hashString,
  MIN_ACTIVE_TOKENS,
  resolveTileState,
  type AmbienceType,
  type MediumType,
  type PlanetConfig,
  type ResolvedTileState,
  type TileBlueprint,
} from '@lingyu/engine';

type TileMeta = PlanetConfig['tiles'][number];

/** 默认公开访客的唯一示范星（未选择自己的星、非分享归档）开局 30/30 全量点亮 */
export const DEMO_SINGLE_PLANET_LIT_DAYS = 30;
/** 公开 Demo 访客自己寻星（未绑定真实用量）开局 0/30，全部 0 Token 未点亮 */
export const DEMO_OWN_PLANET_LIT_DAYS = 0;
/** Lab 沙盒模式默认点亮天数 */
export const LAB_SANDBOX_DEFAULT_LIT_DAYS = 18;

export interface DemoTileRecord {
  tokens: number;
  ambience: AmbienceType;
  forceEgg: boolean;
  mediumOverride?: MediumType;
}

export interface DemoPlanetInitResult {
  records: DemoTileRecord[];
  featuredIdx: number;
  initialLitCount: number;
}

export interface ResolvedSandboxTileEntry {
  meta: TileMeta;
  rec: DemoTileRecord;
  bp: TileBlueprint;
  st: ResolvedTileState;
  lit: boolean;
  logicalDate: string | null;
  frozen: boolean;
  landmarkId: string | null;
  dailyNote: string | null;
  hourly: Record<string, number>;
}

/**
 * 确定性构建演示/沙盒星球的 30 块地皮初始数据：
 * - 默认公开示范星（publicDemo && !labMode && !hasOwnDemoPlanet）：30/30 全量点亮，
 *   每块都具有落在自身正确地貌上的实质成长与可读层次（>= 1k Token，覆盖 L2–L7 / S2–S4）。
 * - 公开 Demo 访客自己寻星（publicDemo && !labMode && hasOwnDemoPlanet）：0/30 未点亮，
 *   全部 0 Token，绝不伪造用量，浏览/点击地块不隐式成长。
 * - Lab 沙盒（labMode）：确定性生成 30 块素材，由显式沙盒控件（+下一天/全亮/重置）控制点亮天数。
 */
export function buildInitialDemoTileRecords(
  planet: PlanetConfig,
  options: {
    publicDemo: boolean;
    labMode: boolean;
    hasOwnDemoPlanet: boolean;
  },
): DemoPlanetInitResult {
  const rng = createRng(hashString(`INIT_REC:${planet.seed}:${planet.theme}`));
  const ambs: AmbienceType[] = ['morning', 'noon', 'dusk', 'night'];

  if (options.publicDemo && !options.labMode && options.hasOwnDemoPlanet) {
    const featuredIdx = planet.tiles.find((t) => t.revealOrder === 0)?.index ?? 0;
    const records: DemoTileRecord[] = planet.tiles.map(() => ({
      tokens: 0,
      ambience: ambs[Math.floor(rng() * ambs.length)]!,
      forceEgg: false,
    }));
    return {
      records,
      featuredIdx,
      initialLitCount: DEMO_OWN_PLANET_LIT_DAYS,
    };
  }

  const featuredIdx =
    (options.publicDemo && !options.labMode
      ? planet.tiles.find((t) => t.medium === 'coast' && t.revealOrder < DEMO_SINGLE_PLANET_LIT_DAYS)?.index ??
        planet.tiles.find((t) => t.revealOrder < DEMO_SINGLE_PLANET_LIT_DAYS)?.index
      : undefined) ??
    planet.tiles.find((t) => t.revealOrder === 17)?.index ??
    planet.tiles.find((t) => t.revealOrder === 0)?.index ??
    0;

  const records: DemoTileRecord[] = planet.tiles.map((_, idx) => ({
    tokens: idx === featuredIdx ? 280_000 : Math.round(Math.pow(10, 4.1 + rng() * 2.7)),
    ambience: ambs[Math.floor(rng() * ambs.length)]!,
    forceEgg: false,
  }));

  return {
    records,
    featuredIdx,
    initialLitCount:
      options.publicDemo && !options.labMode
        ? DEMO_SINGLE_PLANET_LIT_DAYS
        : LAB_SANDBOX_DEFAULT_LIT_DAYS,
  };
}

/**
 * 统一解析沙盒/示范星的 30 块地皮展示状态（总览、30 格进度阵列、底栏、地块详情、时间轴、看板、分享均共用此唯一数据源）：
 * - 用户端公开 Demo（publicDemo && !labMode）：单块是否点亮严格由该块真实记录 tokens >= MIN_ACTIVE_TOKENS 决定，
 *   不再用按 revealOrder 批量解锁的 litCount 截断/连带点亮，彻底保证总览与详情数据一致且单块演示不污染其他地块。
 * - Lab 沙盒（labMode）：保留由显式 litCount 控件预览 0..30 天累计进度的能力。
 */
export function resolveSandboxTileEntries(
  planet: PlanetConfig,
  tileRecords: ReadonlyArray<DemoTileRecord>,
  options: {
    publicDemo: boolean;
    labMode: boolean;
    litCount: number;
    demoTileNotes: Record<number, string>;
  },
): ResolvedSandboxTileEntry[] {
  return planet.tiles.map((meta, idx) => {
    const rec = tileRecords[idx] ?? { tokens: 0, ambience: 'noon' as AmbienceType, forceEgg: false };
    const effectiveMedium = rec.mediumOverride ?? meta.medium;
    const isLitByRule =
      options.publicDemo && !options.labMode
        ? rec.tokens >= MIN_ACTIVE_TOKENS
        : meta.revealOrder < options.litCount && rec.tokens >= MIN_ACTIVE_TOKENS;
    const bp = buildTileBlueprint(meta.seed, effectiveMedium);
    const st = resolveTileState(bp, isLitByRule ? rec.tokens : 0, meta.revealOrder + 1, rec.ambience, {
      forceEasterEgg: rec.forceEgg,
    });
    return {
      meta,
      rec,
      bp,
      st,
      lit: isLitByRule && st.isLit,
      logicalDate: null,
      frozen: false,
      landmarkId: null,
      dailyNote: options.demoTileNotes[idx] ?? null,
      hourly: {},
    };
  });
}

/**
 * 显式「模拟成长」目标地块选择：
 * 始终在当前选中地块上演示 S1→S4 成长阶梯（满星态下原地演示，不连带点亮或改写其他 29 块）。
 */
export function pickDemoSurgeTargetIndex(planet: PlanetConfig, selectedIdx: number): number {
  if (selectedIdx >= 0 && selectedIdx < planet.tiles.length) {
    return selectedIdx;
  }
  return planet.tiles.find((t) => t.revealOrder === 0)?.index ?? 0;
}

/**
 * 决定公开 Demo 下各注册/登录/绑定 CTA 的可见性：
 * 无云端配置的纯静态 Demo 严禁展示不可用的云端注册/登录/绑定按钮。
 */
export function resolveDemoCtaCapabilities(input: {
  publicDemo: boolean;
  labMode: boolean;
  hasCloudLogin: boolean;
  hasCloudRegister: boolean;
}): {
  showRegisterCta: boolean;
  showLoginSync: boolean;
  showPlanetCodeBinding: boolean;
  showNoCloudNotice: boolean;
} {
  if (!input.publicDemo || input.labMode) {
    return {
      showRegisterCta: false,
      showLoginSync: false,
      showPlanetCodeBinding: false,
      showNoCloudNotice: false,
    };
  }
  const cloudReady = input.hasCloudLogin || input.hasCloudRegister;
  return {
    showRegisterCta: input.hasCloudRegister,
    showLoginSync: input.hasCloudLogin,
    showPlanetCodeBinding: cloudReady,
    showNoCloudNotice: !cloudReady,
  };
}
