import type { MediumType } from './types.ts';

/** 地皮表层物理大类 */
export type SurfaceClass =
  | 'terrestrial_solid' // 固态陆表（陆地、流沙）
  | 'aquatic_open'      // 开阔水域（纯水域）
  | 'amphibious_dual'   // 双地形复合（滨海：陆+海；冰海：冰+海；流沙绿洲：沙+水）
  | 'hazard_fluid'      // 高危流质（岩浆、毒沼）
  | 'zero_g_astral';    // 零重力星液（液态星光）

/** 深层剖面物理大类（直接决定小机器人是否允许潜入剖面！） */
export type SubsurfaceClass =
  | 'solid_strata'      // 固态土石/砂岩/泥层：严禁潜游！
  | 'magma_crust'       // 炽热玄武岩与熔岩囊：严禁潜游！
  | 'transparent_water' // 透明海水/冰下水体：允许潜水探游
  | 'hybrid_coast'      // 半海半岩复合剖面：仅允许在海水段潜游，严禁穿入岩质段！
  | 'astral_nebula';    // 透明星海液层：允许零重力星环浮游

/** 小机器人基础移动方式 */
export type RobotLocomotion = 'walk' | 'skate' | 'tread' | 'swim_surface' | 'hover' | 'dive' | 'zero_g';

/** 小机器人 9 种生态专属形态 ID */
export type RobotFormId =
  | 'gardener'
  | 'beach_walker'
  | 'swimmer'
  | 'diver'
  | 'magma_shield'
  | 'desert_rover'
  | 'swamp_hazmat'
  | 'ice_skater'
  | 'astral_float';

/** 单个地皮介质的完整物理分类与小机器人能力契约（新增介质只需在此追加 1 条记录！） */
export interface MediumTaxonomySpec {
  id: MediumType;
  name: string;
  surfaceClass: SurfaceClass;
  subsurfaceClass: SubsurfaceClass;
  /** 是否属于双地形复合地皮（脚下会随坐标在干地/水面间动态切换形态） */
  isDualTerrain: boolean;
  /** 小机器人在该介质【干地/主体】上的形态与移动方式 */
  primaryForm: RobotFormId;
  primaryLocomotion: RobotLocomotion;
  /** 小机器人在该介质【水面/绿洲/冰水】上的形态（无水面则为 null） */
  waterSurfaceForm: RobotFormId | null;
  /** 是否允许潜入深层剖面（solid_strata / magma_crust 严格为 false！） */
  allowSubsurfaceDive: boolean;
  /** 潜入剖面时的专属形态（allowSubsurfaceDive=false 时必须为 null） */
  subsurfaceForm: RobotFormId | null;
  /** 在该介质上允许执行的核心行为清单 */
  allowedActions: ReadonlyArray<'patrol' | 'build' | 'tend' | 'swim' | 'hover' | 'dive' | 'react' | 'sleep'>;
  /** 明确禁止的行为（防止物理穿帮） */
  forbiddenActions: ReadonlyArray<string>;
}

/**
 * 灵屿 · 地皮介质分类 × 小机器人能力唯一真相源（Single Source of Truth）
 * 未来新增任何新介质，只需在此表登记物理分类，渲染器与机器人状态机自动推导所有允许/禁止动作！
 */
export const MEDIUM_TAXONOMY: Record<MediumType, MediumTaxonomySpec> = {
  land: {
    id: 'land',
    name: '陆地',
    surfaceClass: 'terrestrial_solid',
    subsurfaceClass: 'solid_strata',
    isDualTerrain: false,
    primaryForm: 'gardener',
    primaryLocomotion: 'walk',
    waterSurfaceForm: null,
    allowSubsurfaceDive: false,
    subsurfaceForm: null,
    allowedActions: ['patrol', 'build', 'tend', 'react', 'sleep'],
    forbiddenActions: ['严禁在固态岩土剖面内潜游', '严禁水面游泳'],
  },
  sand: {
    id: 'sand',
    name: '流沙',
    surfaceClass: 'amphibious_dual',
    subsurfaceClass: 'solid_strata',
    isDualTerrain: true,
    primaryForm: 'desert_rover',
    primaryLocomotion: 'tread',
    waterSurfaceForm: 'swimmer',
    allowSubsurfaceDive: false,
    subsurfaceForm: null,
    allowedActions: ['patrol', 'build', 'tend', 'swim', 'react', 'sleep'],
    forbiddenActions: ['严禁穿入砂岩/化石地下剖面潜游（仅可在地表绿洲水面漂游）'],
  },
  coast: {
    id: 'coast',
    name: '滨海',
    surfaceClass: 'amphibious_dual',
    subsurfaceClass: 'hybrid_coast',
    isDualTerrain: true,
    primaryForm: 'beach_walker',
    primaryLocomotion: 'walk',
    waterSurfaceForm: 'swimmer',
    allowSubsurfaceDive: true,
    subsurfaceForm: 'diver',
    allowedActions: ['patrol', 'build', 'tend', 'swim', 'dive', 'react', 'sleep'],
    forbiddenActions: ['严禁游入陆地/沙滩对应的岩质剖面段（仅限海水侧安全区间潜游）'],
  },
  water: {
    id: 'water',
    name: '纯水域',
    surfaceClass: 'aquatic_open',
    subsurfaceClass: 'transparent_water',
    isDualTerrain: true, // 海面 + 随机隆起海岛
    primaryForm: 'gardener',
    primaryLocomotion: 'walk',
    waterSurfaceForm: 'swimmer',
    allowSubsurfaceDive: true,
    subsurfaceForm: 'diver',
    allowedActions: ['patrol', 'build', 'swim', 'dive', 'react', 'sleep'],
    forbiddenActions: ['严禁在开阔海面直接双足陆行（必须自动切浮圈漂游或潜水）'],
  },
  ice: {
    id: 'ice',
    name: '冰海',
    surfaceClass: 'amphibious_dual',
    subsurfaceClass: 'transparent_water',
    isDualTerrain: true,
    primaryForm: 'ice_skater',
    primaryLocomotion: 'skate',
    waterSurfaceForm: 'swimmer',
    allowSubsurfaceDive: true,
    subsurfaceForm: 'diver',
    allowedActions: ['patrol', 'build', 'swim', 'dive', 'react', 'sleep'],
    forbiddenActions: ['严禁穿入实体冰山内部'],
  },
  lava: {
    id: 'lava',
    name: '岩浆',
    surfaceClass: 'hazard_fluid',
    subsurfaceClass: 'magma_crust',
    isDualTerrain: false,
    primaryForm: 'magma_shield',
    primaryLocomotion: 'hover',
    waterSurfaceForm: null,
    allowSubsurfaceDive: false,
    subsurfaceForm: null,
    allowedActions: ['patrol', 'build', 'hover', 'react', 'sleep'],
    forbiddenActions: ['严禁潜入熔岩地壳剖面', '严禁无护盾直接双足踩入岩浆'],
  },
  swamp: {
    id: 'swamp',
    name: '毒沼',
    surfaceClass: 'hazard_fluid',
    subsurfaceClass: 'solid_strata',
    isDualTerrain: false,
    primaryForm: 'swamp_hazmat',
    primaryLocomotion: 'hover',
    waterSurfaceForm: null,
    allowSubsurfaceDive: false,
    subsurfaceForm: null,
    allowedActions: ['patrol', 'build', 'tend', 'hover', 'react', 'sleep'],
    forbiddenActions: ['严禁潜入毒沼泥层剖面', '严禁水面游泳'],
  },
  starlight: {
    id: 'starlight',
    name: '液态星光',
    surfaceClass: 'zero_g_astral',
    subsurfaceClass: 'astral_nebula',
    isDualTerrain: false,
    primaryForm: 'astral_float',
    primaryLocomotion: 'zero_g',
    waterSurfaceForm: null,
    allowSubsurfaceDive: true,
    subsurfaceForm: 'astral_float',
    allowedActions: ['patrol', 'build', 'hover', 'dive', 'react', 'sleep'],
    forbiddenActions: ['严禁出现重力步行动作（全程零重力星环浮游）'],
  },
};

/** 统一推导工具：根据地皮介质 + 当前是否在水面/水下，返回合法的机器人形态 */
export function resolveRobotFormForMedium(
  medium: MediumType,
  opts: { inSubsurface: boolean; isWaterSurface: boolean },
): RobotFormId {
  const spec = MEDIUM_TAXONOMY[medium];
  if (opts.inSubsurface && spec.allowSubsurfaceDive && spec.subsurfaceForm) {
    return spec.subsurfaceForm;
  }
  if (opts.isWaterSurface && spec.waterSurfaceForm) {
    return spec.waterSurfaceForm;
  }
  return spec.primaryForm;
}
