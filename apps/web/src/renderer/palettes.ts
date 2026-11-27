import { clamp, type AmbienceType, type MediumType } from '@lingyu/engine';

export type RGB = [number, number, number];

export function hex(h: string): RGB {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function pack(c: RGB): number {
  return (
    (255 << 24) |
    (clamp(Math.round(c[2]), 0, 255) << 16) |
    (clamp(Math.round(c[1]), 0, 255) << 8) |
    clamp(Math.round(c[0]), 0, 255)
  ) >>> 0;
}

export function blendPixel(buf: Uint32Array, idx: number, c: RGB, alpha: number): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0) return;
  const old = buf[idx] ?? 0;
  const oldA = (old >>> 24) & 255;
  if (oldA === 0) {
    const outA = clamp(Math.round(a * 255), 0, 255);
    buf[idx] =
      ((outA << 24) |
        (clamp(Math.round(c[2]), 0, 255) << 16) |
        (clamp(Math.round(c[1]), 0, 255) << 8) |
        clamp(Math.round(c[0]), 0, 255)) >>>
      0;
    return;
  }
  const or = old & 255;
  const og = (old >> 8) & 255;
  const ob = (old >> 16) & 255;
  if (oldA < 255) {
    const oa = oldA / 255;
    const outA = a + oa * (1 - a);
    const r = (c[0] * a + or * oa * (1 - a)) / outA;
    const g = (c[1] * a + og * oa * (1 - a)) / outA;
    const b = (c[2] * a + ob * oa * (1 - a)) / outA;
    buf[idx] =
      ((clamp(Math.round(outA * 255), 0, 255) << 24) |
        (clamp(Math.round(b), 0, 255) << 16) |
        (clamp(Math.round(g), 0, 255) << 8) |
        clamp(Math.round(r), 0, 255)) >>>
      0;
    return;
  }
  buf[idx] = pack([or + (c[0] - or) * a, og + (c[1] - og) * a, ob + (c[2] - ob) * a]);
}

const RAW_PALETTES = {
  bark: ['#2b1715', '#4a2a24', '#6b4136', '#8a5a4a'],
  charBark: ['#1d181a', '#30272a', '#493a3e', '#655052'],
  silverB: ['#49516b', '#6d7899', '#99a5c7', '#ccd6f0'],
  sakura: ['#a9566f', '#cf7a93', '#e9a2b6', '#f6c6d3', '#fff0f4'],
  maple: ['#7f351c', '#a6502a', '#d07a37', '#e9a24f', '#f6cf7c'],
  oak: ['#264a1c', '#3c6d27', '#589334', '#7db648', '#a9d76b'],
  pine: ['#183528', '#25503b', '#367052', '#4d916a', '#74b58b'],
  snowPine: ['#2c484c', '#456a70', '#6d9299', '#b8d4db', '#eff8fb'],
  bush: ['#224418', '#3a6a24', '#589132', '#7fb846', '#abd96e'],
  tea: ['#24462f', '#386643', '#528958', '#78ad6f', '#a7d190'],
  willow: ['#2e5430', '#487946', '#6aa15f', '#92c47d', '#c1e3a6'],
  palm: ['#2a5223', '#427532', '#619c42', '#87be5a', '#b6dc7d'],
  fireLeaf: ['#6e1b18', '#a82d1d', '#dc5422', '#f58b33', '#ffe07a'],
  obsidian: ['#221c2e', '#3a2e52', '#5b4680', '#8d6cc0', '#d1b5ff'],
  shroom: ['#4e2a6e', '#763e9e', '#a35ad1', '#cf8bf5', '#f2d4ff'],
  cactus: ['#245435', '#367549', '#4f9960', '#74bd7c', '#a7de9e'],
  starLeaf: ['#374a8c', '#536ec2', '#7d9cf0', '#b2ccff', '#eef6ff'],
  iceCrys: ['#3d769e', '#5ca0c9', '#88c7e8', '#c2e8fa', '#f2fbff'],
  gold: ['#7a4a0c', '#a86f14', '#d49b22', '#efc247', '#fff0a0'],
  wood: ['#4a2c1c', '#6e4428', '#93623a', '#b8854f'],
  roofF: ['#3a2a22', '#5a3b2b', '#7d5236', '#a06c45'],
  wallL: ['#7a2a1e', '#a13a28', '#c4553a', '#d97a5a'],
  roofL: ['#1f2e30', '#2f4446', '#45605f', '#628078'],
  stone: ['#52525b', '#71717a', '#a1a1aa', '#d4d4d8'],
  basalt: ['#242026', '#38323b', '#524957', '#716578'],
  whiteW: ['#9ea6b2', '#c4ccd6', '#e4e9ef', '#ffffff'],
  sandB: ['#b38b52', '#cfa467', '#e5be82', '#f5d9a6'],
} as const;

export type PaletteKey = keyof typeof RAW_PALETTES;
export const PALETTES: Record<PaletteKey, RGB[]> = Object.fromEntries(
  Object.entries(RAW_PALETTES).map(([k, list]) => [k, list.map(hex)]),
) as Record<PaletteKey, RGB[]>;

export interface MediumVisualConfig {
  id: MediumType;
  name: string;
  icon: string;
  top: [string, string, string];
  sideL: [string, string];
  sideR: [string, string];
  sleep: string;
  chip: string;
  subsurfaceLabel: string;
}

/**
 * 介质视觉注册表：新增介质只需在此追加一项配置
 */
export const MEDIUM_REGISTRY: Record<MediumType, MediumVisualConfig> = {
  land: {
    id: 'land',
    name: '陆地',
    icon: '🌿',
    top: ['#6fa04e', '#7eb059', '#5f8e42'],
    sideL: ['#7c583c', '#4e3d35'],
    sideR: ['#98704e', '#645147'],
    sleep: '#8d9688',
    chip: '#6fa04e',
    subsurfaceLabel: '分层沃土 / 地下发光水晶洞穴与宝石矿',
  },
  coast: {
    id: 'coast',
    name: '滨海',
    icon: '🏖️',
    top: ['#86b062', '#d8c493', '#5ca8c4'],
    sideL: ['#8c7252', '#524943'],
    sideR: ['#a88c66', '#695d54'],
    sleep: '#8c999c',
    chip: '#6ca89e',
    subsurfaceLabel: '沙滩延沙 / 陆地延岩 / 浅海鱼群',
  },
  water: {
    id: 'water',
    name: '纯水域',
    icon: '🌊',
    top: ['#4d9bb8', '#62b2cf', '#3d86a3'],
    sideL: ['#2b6885', '#184259'],
    sideR: ['#3a7f9e', '#215673'],
    sleep: '#728894',
    chip: '#4d9bb8',
    subsurfaceLabel: '透明水下鱼群 / 水母 / 珊瑚 / 沉船',
  },
  lava: {
    id: 'lava',
    name: '岩浆',
    icon: '🌋',
    top: ['#2c252b', '#3b323a', '#f06224'],
    sideL: ['#221c22', '#171318'],
    sideR: ['#322a33', '#231d24'],
    sleep: '#6e6060',
    chip: '#d65a31',
    subsurfaceLabel: '火山地壳 / 发光岩浆囊 / 紫晶洞',
  },
  swamp: {
    id: 'swamp',
    name: '毒沼',
    icon: '🍄',
    top: ['#4b5e4c', '#5e4d69', '#6fa66a'],
    sideL: ['#303632', '#241e2b'],
    sideR: ['#424a44', '#342c3d'],
    sleep: '#717378',
    chip: '#73608a',
    subsurfaceLabel: '深层荧光孢子囊 / 沉没白骨与上升毒泡',
  },
  sand: {
    id: 'sand',
    name: '流沙',
    icon: '🏜️',
    top: ['#deb878', '#e8c78b', '#cfa564'],
    sideL: ['#ad854b', '#7a5a32'],
    sideR: ['#c99e5d', '#946f3f'],
    sleep: '#a89f8d',
    chip: '#d4ae6a',
    subsurfaceLabel: '沙漠考古地层 / 远古化石与地下暗河',
  },
  starlight: {
    id: 'starlight',
    name: '液态星光',
    icon: '✨',
    top: ['#2c3663', '#39467d', '#6478c4'],
    sideL: ['#1a2142', '#10152e'],
    sideR: ['#26305c', '#192042'],
    sleep: '#6b7085',
    chip: '#5468b5',
    subsurfaceLabel: '深空星海 / 旋转星云与浮晶',
  },
  ice: {
    id: 'ice',
    name: '冰海',
    icon: '❄️',
    top: ['#b7dce8', '#cde9f2', '#93c4d6'],
    sideL: ['#6aa0b8', '#3d748f'],
    sideR: ['#85bad1', '#518ca8'],
    sleep: '#93a2aa',
    chip: '#88c2d6',
    subsurfaceLabel: '透明冰壁 / 冰下暗流与极地鱼群',
  },
};

export interface AmbienceVisualConfig {
  id: AmbienceType;
  label: string;
  bg: string;
  tint: string;
  tintAmount: number;
  isDark: boolean;
}

export const AMBIENCE_REGISTRY: Record<AmbienceType, AmbienceVisualConfig> = {
  morning: { id: 'morning', label: '清晨', bg: '#E8F0F4', tint: '#c5e0f0', tintAmount: 0.16, isDark: false },
  noon: { id: 'noon', label: '正午', bg: '#F4F4F5', tint: '#ffffff', tintAmount: 0.0, isDark: false },
  dusk: { id: 'dusk', label: '黄昏', bg: '#F3E2D3', tint: '#eb9660', tintAmount: 0.2, isDark: false },
  night: { id: 'night', label: '深夜', bg: '#141414', tint: '#1b2235', tintAmount: 0.42, isDark: true },
};
