import type { MediumType, PlanetArchetype, PlanetTheme } from './types.ts';

export const ALL_PLANET_MEDIA: readonly MediumType[] = [
  'land',
  'coast',
  'water',
  'sand',
  'ice',
  'lava',
  'swamp',
  'starlight',
] as const;

const MEDIUM_THEME_MAP: Record<MediumType, PlanetTheme> = {
  land: 'terran',
  coast: 'archipelago',
  water: 'archipelago',
  sand: 'desert_oasis',
  ice: 'frost_tundra',
  lava: 'volcanic',
  swamp: 'toxic_mire',
  starlight: 'astral_sea',
};

const MEDIUM_COLOR_MAP: Record<MediumType, string> = {
  land: '#59b390',
  coast: '#4da6d6',
  water: '#2b6cb0',
  sand: '#e89b2d',
  ice: '#8ad8f0',
  lava: '#d95b43',
  swamp: '#9b72cf',
  starlight: '#7b8fe8',
};

/**
 * 8 × 8 = 64 种主次地貌星球生态名称矩阵（行=主地貌，列=次地貌）
 */
const ARCHETYPE_NAME_MATRIX: Record<MediumType, Record<MediumType, string>> = {
  land: {
    land: '苍翠原野星',
    coast: '翠岸晴湾星',
    water: '青屿沧海星',
    sand: '绿野沙洲星',
    ice: '松雪寒原星',
    lava: '焦林火谷星',
    swamp: '幽林菌泽星',
    starlight: '青原星露星',
  },
  coast: {
    land: '碧滩林岸星',
    coast: '珊瑚晴岸星',
    water: '潮汐群岛星',
    sand: '金沙海角星',
    ice: '寒潮冻湾星',
    lava: '黑礁炽岸星',
    swamp: '雾港红树星',
    starlight: '星汐银滩星',
  },
  water: {
    land: '深海翠岛星',
    coast: '蔚蓝礁岸星',
    water: '万顷沧海星',
    sand: '沧溟沙渚星',
    ice: '浮冰寒洋星',
    lava: '沸海熔渊星',
    swamp: '暗潮幽海星',
    starlight: '星海琉璃星',
  },
  sand: {
    land: '沙海绿洲星',
    coast: '赤漠海湾星',
    water: '漠海孤泉星',
    sand: '无垠金漠星',
    ice: '霜漠寒沙星',
    lava: '焦沙赤原星',
    swamp: '荒漠毒泉星',
    starlight: '沙海星尘星',
  },
  ice: {
    land: '冰雪冻原星',
    coast: '霜湾冰岸星',
    water: '寒海浮冰星',
    sand: '冰原霜漠星',
    ice: '极境永冻星',
    lava: '冰火双面星',
    swamp: '冻沼幽霜星',
    starlight: '极光星冰星',
  },
  lava: {
    land: '熔岩烬林星',
    coast: '炽岸黑沙星',
    water: '火海沸渊星',
    sand: '赤熔荒漠星',
    ice: '烈焰寒极星',
    lava: '赤焰熔核星',
    swamp: '硫火毒渊星',
    starlight: '星焰余烬星',
  },
  swamp: {
    land: '迷雾菌泽星',
    coast: '幽湾雾泽星',
    water: '暗水幽泽星',
    sand: '荒沼浊沙星',
    ice: '寒雾冻泽星',
    lava: '毒焰焦泽星',
    swamp: '深渊菌境星',
    starlight: '星孢幽泽星',
  },
  starlight: {
    land: '星原翠境星',
    coast: '星湾银岸星',
    water: '星澜沧镜星',
    sand: '星辉金沙星',
    ice: '星霜冰境星',
    lava: '星火熔核星',
    swamp: '星雾菌海星',
    starlight: '星尘秘境星',
  },
};

function deriveThemeForPair(primary: MediumType, secondary: MediumType): PlanetTheme {
  if ((primary === 'ice' && secondary === 'lava') || (primary === 'lava' && secondary === 'ice')) {
    return 'ice_fire';
  }
  return MEDIUM_THEME_MAP[primary];
}

export const PLANET_ARCHETYPES: readonly PlanetArchetype[] = ALL_PLANET_MEDIA.flatMap((primary) =>
  ALL_PLANET_MEDIA.map((secondary): PlanetArchetype => ({
    id: `${primary}_x_${secondary}`,
    primaryMedium: primary,
    secondaryMedium: secondary,
    label: ARCHETYPE_NAME_MATRIX[primary][secondary],
    isPure: primary === secondary,
    theme: deriveThemeForPair(primary, secondary),
    primaryColor: MEDIUM_COLOR_MAP[primary],
    secondaryColor: MEDIUM_COLOR_MAP[secondary],
  })),
);

export function getPlanetArchetype(primary: MediumType, secondary: MediumType): PlanetArchetype {
  return (
    PLANET_ARCHETYPES.find((a) => a.primaryMedium === primary && a.secondaryMedium === secondary) ??
    PLANET_ARCHETYPES[0]!
  );
}

export function getArchetypeForTheme(theme: PlanetTheme): PlanetArchetype {
  switch (theme) {
    case 'terran':
      return getPlanetArchetype('land', 'water');
    case 'archipelago':
      return getPlanetArchetype('water', 'coast');
    case 'desert_oasis':
      return getPlanetArchetype('sand', 'land');
    case 'frost_tundra':
      return getPlanetArchetype('ice', 'land');
    case 'volcanic':
      return getPlanetArchetype('lava', 'sand');
    case 'ice_fire':
      return getPlanetArchetype('ice', 'lava');
    case 'toxic_mire':
      return getPlanetArchetype('swamp', 'land');
    case 'astral_sea':
      return getPlanetArchetype('starlight', 'ice');
  }
}
