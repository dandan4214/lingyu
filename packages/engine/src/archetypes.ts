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
    land: '绿野星',
    coast: '晴湾星',
    water: '青屿海',
    sand: '沙洲原',
    ice: '霜松原',
    lava: '烬谷星',
    swamp: '青苔沼',
    starlight: '落星原',
  },
  coast: {
    land: '碧林湾',
    coast: '珊瑚角',
    water: '潮汐岛',
    sand: '琥珀湾',
    ice: '白霜岸',
    lava: '黑礁湾',
    swamp: '雾港林',
    starlight: '银汐滩',
  },
  water: {
    land: '翠岛海',
    coast: '蔚蓝礁',
    water: '碧海星',
    sand: '浅沙海',
    ice: '浮冰洋',
    lava: '沸海渊',
    swamp: '幽潮海',
    starlight: '琉璃海',
  },
  sand: {
    land: '绿洲原',
    coast: '赤沙湾',
    water: '孤泉漠',
    sand: '金沙星',
    ice: '霜沙原',
    lava: '焦沙谷',
    swamp: '暮沙沼',
    starlight: '星沙原',
  },
  ice: {
    land: '雪原星',
    coast: '冻湾岸',
    water: '寒冰海',
    sand: '冰漠原',
    ice: '永冻星',
    lava: '冰火原',
    swamp: '霜雾沼',
    starlight: '星冰原',
  },
  lava: {
    land: '熔林星',
    coast: '炽岩岸',
    water: '火海渊',
    sand: '赤熔原',
    ice: '冰焰星',
    lava: '熔核星',
    swamp: '硫火沼',
    starlight: '星烬原',
  },
  swamp: {
    land: '菌泽星',
    coast: '雾泽湾',
    water: '暗水泽',
    sand: '荒泽原',
    ice: '寒雾泽',
    lava: '焦烟泽',
    swamp: '萤沼星',
    starlight: '星孢泽',
  },
  starlight: {
    land: '青星原',
    coast: '星银湾',
    water: '星镜海',
    sand: '星漠原',
    ice: '星霜海',
    lava: '星焰谷',
    swamp: '星雾泽',
    starlight: '星尘海',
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
