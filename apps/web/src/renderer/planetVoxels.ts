import { hashString, type MediumType } from '@lingyu/engine';

export interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  color: number; // 0xRRGGBB
  emissive?: boolean;
}

export type VoxelArchetypeId =
  | 'land_windmill'
  | 'land_sakura'
  | 'land_castle'
  | 'sand_pyramid'
  | 'sand_oasis'
  | 'sand_tower'
  | 'coast_lighthouse'
  | 'coast_ship'
  | 'water_pearl'
  | 'water_octopus'
  | 'water_coral'
  | 'lava_forge'
  | 'lava_crystal'
  | 'ice_castle'
  | 'ice_igloo'
  | 'swamp_mushroom'
  | 'swamp_cauldron'
  | 'starlight_musicbox'
  | 'starlight_observatory';

class VoxelBuilder {
  private map = new Map<string, VoxelBlock>();

  put(x: number, y: number, z: number, color: number, emissive = false): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    this.map.set(`${rx},${ry},${rz}`, { x: rx, y: ry, z: rz, color, emissive });
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, emissive = false): void {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          this.put(x, y, z, color, emissive);
        }
      }
    }
  }

  cyl(cx: number, cz: number, y0: number, y1: number, r: number, color: number, emissive = false): void {
    const r2 = r * r + 0.25;
    const ri = Math.ceil(r);
    for (let y = y0; y <= y1; y++) {
      for (let dz = -ri; dz <= ri; dz++) {
        for (let dx = -ri; dx <= ri; dx++) {
          if (dx * dx + dz * dz <= r2) {
            this.put(cx + dx, y, cz + dz, color, emissive);
          }
        }
      }
    }
  }

  build(): VoxelBlock[] {
    return Array.from(this.map.values());
  }
}

function buildArchetype(id: VoxelArchetypeId): VoxelBlock[] {
  const b = new VoxelBuilder();
  switch (id) {
    case 'land_windmill': {
      b.cyl(0, 0, 0, 2, 2.1, 0xc8c0b4);
      b.cyl(0, 0, 3, 6, 1.5, 0xf2ece1);
      b.cyl(0, 0, 7, 8, 1.6, 0xc94a3a);
      b.put(0, 9, 0, 0xffe07d, true);
      // 暖光门窗
      b.put(0, 1, 2, 0x6e472b);
      b.put(0, 4, 2, 0xffe488, true);
      // 3D 十字大风车帆翼（面向 +Z）
      b.put(0, 6, 2, 0x6b4428);
      for (let k = 1; k <= 4; k++) {
        b.put(k, 6, 3, 0x6b4428);
        b.put(k, 7, 3, 0xfdf8ee);
        b.put(-k, 6, 3, 0x6b4428);
        b.put(-k, 5, 3, 0xfdf8ee);
        b.put(0, 6 + k, 3, 0x6b4428);
        b.put(-1, 6 + k, 3, 0xfdf8ee);
        b.put(0, 6 - k, 3, 0x6b4428);
        b.put(1, 6 - k, 3, 0xfdf8ee);
      }
      break;
    }
    case 'land_sakura': {
      // 树干
      b.box(0, 0, 0, 0, 4, 0, 0x5e3c28);
      b.put(1, 4, 0, 0x5e3c28);
      b.put(-1, 3, 0, 0x5e3c28);
      // 蓬松多层粉樱花冠
      b.cyl(0, 0, 5, 6, 3.1, 0xf7a8c4);
      b.cyl(0, 0, 7, 7, 2.3, 0xffcce0);
      b.cyl(0, 0, 8, 8, 1.2, 0xffe6f0);
      // 树旁朱红小鸟居
      b.box(-3, 0, 2, -3, 2, 2, 0xd43b2f);
      b.box(-1, 0, 2, -1, 2, 2, 0xd43b2f);
      b.box(-3, 3, 2, -1, 3, 2, 0xe84838);
      b.put(-2, 1, 2, 0xffe896, true);
      break;
    }
    case 'land_castle': {
      b.box(-2, 0, -2, 2, 4, 2, 0xb8bec8);
      // 四角塔楼 + 蓝尖顶
      for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
        b.box(cx, 5, cz, cx, 6, cz, 0xcfd6e0);
        b.put(cx, 7, cz, 0x3b6db3);
      }
      // 中央主塔与红旗
      b.box(-1, 5, -1, 1, 7, 1, 0xdbe0e8);
      b.put(0, 8, 0, 0x2d5896);
      b.put(0, 9, 0, 0xe64838);
      b.put(1, 9, 0, 0xe64838);
      b.put(0, 2, 2, 0xffe68c, true);
      b.put(0, 6, 1, 0xffe68c, true);
      break;
    }
    case 'sand_pyramid': {
      b.box(-3, 0, -3, 3, 1, 3, 0xd9a85b);
      b.box(-2, 2, -2, 2, 3, 2, 0xe8be72);
      b.box(-1, 4, -1, 1, 5, 1, 0xf2cf85);
      b.put(0, 6, 0, 0xfff099, true);
      b.put(0, 7, 0, 0xfff7c2, true);
      b.put(0, 0, 3, 0x6b4726);
      break;
    }
    case 'sand_oasis': {
      b.cyl(0, 0, 0, 0, 3.0, 0x3bc2d4);
      b.cyl(0, 0, 0, 0, 1.5, 0x7beeff, true);
      // 两株弯曲棕榈树
      for (const [ox, oz, dir] of [[-2, -1, -1], [2, 1, 1]] as const) {
        b.put(ox, 1, oz, 0x8a5b32);
        b.put(ox, 2, oz, 0x8a5b32);
        b.put(ox + dir, 3, oz, 0x9c6a3b);
        b.put(ox + dir, 4, oz, 0x9c6a3b);
        const cx = ox + dir;
        b.put(cx, 5, oz, 0x52a84c);
        b.put(cx - 1, 5, oz, 0x6ac45c);
        b.put(cx + 1, 5, oz, 0x6ac45c);
        b.put(cx, 5, oz - 1, 0x6ac45c);
        b.put(cx, 5, oz + 1, 0x6ac45c);
        b.put(cx - 2, 4, oz, 0x458f40);
        b.put(cx + 2, 4, oz, 0x458f40);
      }
      break;
    }
    case 'sand_tower': {
      b.box(-1, 0, -1, 1, 2, 1, 0xd9a85b);
      b.box(-1, 3, -1, 1, 6, 1, 0xebd098);
      b.put(0, 7, 0, 0xffd25a, true);
      b.put(0, 8, 0, 0xfff2a6, true);
      b.put(0, 9, 0, 0xd9a85b);
      break;
    }
    case 'coast_lighthouse': {
      b.cyl(0, 0, 0, 1, 2.2, 0x9ba5b0);
      b.cyl(0, 0, 2, 3, 1.4, 0xf7f7f7);
      b.cyl(0, 0, 4, 5, 1.3, 0xd94338);
      b.cyl(0, 0, 6, 7, 1.2, 0xf7f7f7);
      // 发光玻璃灯室 + 红尖顶
      b.box(-1, 8, -1, 1, 8, 1, 0xfff2a0, true);
      b.put(0, 9, 0, 0xd94338);
      b.put(0, 10, 0, 0xffdd78, true);
      break;
    }
    case 'coast_ship': {
      b.box(-3, 0, -1, 3, 1, 1, 0x7a4a2a);
      b.put(4, 1, 0, 0x945c35);
      b.put(-3, 2, 0, 0x663c20);
      // 船桅与白帆
      b.box(0, 2, 0, 0, 8, 0, 0x5c361d);
      b.box(1, 3, -2, 1, 6, 2, 0xfaf5eb);
      b.put(0, 9, 0, 0xe04838);
      b.put(-2, 2, 1, 0xffe488, true);
      break;
    }
    case 'water_pearl': {
      // 张开的巨贝上下瓣
      b.cyl(0, 0, 0, 0, 3.0, 0xdba8d0);
      for (let x = -2; x <= 2; x++) {
        for (let y = 1; y <= 5; y++) {
          b.put(x, y, -2, (x + y) % 2 === 0 ? 0xf2c2e6 : 0xc78ec0);
        }
      }
      // 中央大发光虹彩珍珠
      b.box(-1, 1, -1, 1, 3, 1, 0xe8fbff, true);
      b.put(0, 4, 0, 0xffffff, true);
      break;
    }
    case 'water_octopus': {
      // 紫色圆顶章鱼头
      b.cyl(0, 0, 2, 5, 2.1, 0x9b45a8);
      b.cyl(0, 0, 6, 6, 1.3, 0xba62c7);
      b.put(-1, 3, 2, 0xffcf54, true);
      b.put(1, 3, 2, 0xffcf54, true);
      // 6 条向外舒展的触腕
      for (const [dx, dz] of [[-3, 0], [3, 0], [0, 3], [0, -3], [-2, 2], [2, 2]] as const) {
        b.put(dx, 0, dz, 0x7d328a);
        b.put(Math.sign(dx) * 2, 1, Math.sign(dz) * 2, 0x9b45a8);
      }
      break;
    }
    case 'water_coral': {
      b.cyl(0, 0, 0, 1, 2.6, 0x3b8fa8);
      b.box(-2, 1, 0, -2, 5, 0, 0xf27999);
      b.put(-3, 4, 0, 0xffa6be);
      b.box(1, 1, 1, 1, 6, 1, 0x45d4c6);
      b.put(2, 5, 1, 0x8ef5eb, true);
      b.box(0, 1, -2, 0, 4, -2, 0xf5b84c);
      break;
    }
    case 'lava_forge': {
      // 黑曜火山锥 + 顶部炽热岩浆核
      b.cyl(0, 0, 0, 2, 3.0, 0x362d38);
      b.cyl(0, 0, 3, 5, 2.0, 0x473b4a);
      b.cyl(0, 0, 6, 6, 1.3, 0x2b232e);
      b.box(-1, 6, -1, 1, 7, 1, 0xff7b29, true);
      b.put(0, 8, 0, 0xffe680, true);
      // 侧面岩浆流
      for (let y = 1; y <= 5; y++) {
        b.put(0, y, 2, y % 2 === 0 ? 0xff9233 : 0xffe075, true);
      }
      break;
    }
    case 'lava_crystal': {
      b.cyl(0, 0, 0, 1, 2.5, 0x2f2733);
      for (let y = 1; y <= 8; y++) b.put(0, y, 0, y >= 6 ? 0xffe680 : 0xff622b, true);
      for (let y = 1; y <= 5; y++) b.put(-2, y, 1, 0xff8a3d, true);
      for (let y = 1; y <= 6; y++) b.put(2, y, -1, 0xff5226, true);
      break;
    }
    case 'ice_castle': {
      b.box(-2, 0, -2, 2, 3, 2, 0xa8e0f5);
      b.box(-1, 4, -1, 1, 6, 1, 0xd4f4ff);
      b.put(0, 7, 0, 0xffffff, true);
      b.put(0, 8, 0, 0x9ef0ff, true);
      for (const [cx, cz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
        b.put(cx, 4, cz, 0xd4f4ff);
        b.put(cx, 5, cz, 0x8ae8ff, true);
      }
      break;
    }
    case 'ice_igloo': {
      b.cyl(0, 0, 0, 2, 2.2, 0xe8f6fc);
      b.cyl(0, 0, 3, 3, 1.3, 0xffffff);
      b.put(0, 1, 2, 0xffe488, true);
      // 旁侧雪松
      b.put(3, 0, -1, 0x5c3c28);
      b.box(2, 1, -2, 4, 2, 0, 0x3b7a5e);
      b.put(3, 3, -1, 0xffffff);
      b.put(3, 4, -1, 0xffffff);
      break;
    }
    case 'swamp_mushroom': {
      // 荧光巨菇柄 + 巨型发光紫帽
      b.box(0, 0, 0, 0, 4, 0, 0xd8f5e0);
      b.cyl(0, 0, 5, 6, 3.0, 0x8f45c9);
      b.cyl(0, 0, 7, 7, 1.8, 0xb568f0);
      b.put(-2, 6, 1, 0x7affc8, true);
      b.put(2, 6, -1, 0x7affc8, true);
      b.put(0, 7, 1, 0xb8ffea, true);
      // 小荧光菇
      b.put(-2, 0, 2, 0xd8f5e0);
      b.put(-2, 1, 2, 0x7affc8, true);
      break;
    }
    case 'swamp_cauldron': {
      // 小木屋 + 沸腾荧光绿大坩埚
      b.box(-3, 0, -2, -1, 3, 1, 0x5c422e);
      b.box(-3, 4, -2, -1, 4, 1, 0x386643);
      b.put(-2, 2, 1, 0xffe280, true);
      b.cyl(2, 1, 0, 2, 1.6, 0x2b2930);
      b.cyl(2, 1, 3, 3, 1.2, 0x6bff8e, true);
      b.put(2, 4, 1, 0xbaffc9, true);
      break;
    }
    case 'starlight_musicbox': {
      // 午夜蓝鎏金八音盒 + 敞盖 + 发光水晶舞者
      b.box(-2, 0, -2, 2, 2, 2, 0x232d5c);
      b.box(-2, 2, -2, 2, 2, 2, 0xf2c94c);
      // 敞开的星图盖子
      b.box(-2, 3, -2, 2, 6, -2, 0x1a224a);
      b.put(-1, 5, -1, 0xb8e6ff, true);
      b.put(1, 4, -1, 0xffe896, true);
      // 中央旋转水晶舞者尖塔
      b.box(0, 3, 0, 0, 6, 0, 0xe8f4ff, true);
      b.put(0, 7, 0, 0xfff0a6, true);
      break;
    }
    case 'starlight_observatory': {
      b.cyl(0, 0, 0, 2, 2.3, 0x424d78);
      b.cyl(0, 0, 3, 5, 1.8, 0xc8d4f0);
      b.put(0, 6, 0, 0xf5d061, true);
      // 斜指星空的黄金望远镜筒
      b.put(1, 5, 1, 0xf5d061);
      b.put(2, 6, 2, 0xf5d061);
      b.put(3, 7, 3, 0xfff5b8, true);
      break;
    }
  }
  return b.build();
}

const VOXEL_CACHE = new Map<VoxelArchetypeId, VoxelBlock[]>();

export function getVoxelArchetype(id: VoxelArchetypeId): VoxelBlock[] {
  let cached = VOXEL_CACHE.get(id);
  if (!cached) {
    cached = buildArchetype(id);
    VOXEL_CACHE.set(id, cached);
  }
  return cached;
}

const BIOME_DEFAULTS: Record<MediumType, VoxelArchetypeId[]> = {
  land: ['land_windmill', 'land_sakura', 'land_castle'],
  sand: ['sand_pyramid', 'sand_oasis', 'sand_tower'],
  coast: ['coast_lighthouse', 'coast_ship', 'land_windmill'],
  water: ['water_pearl', 'water_octopus', 'water_coral'],
  lava: ['lava_forge', 'lava_crystal'],
  ice: ['ice_castle', 'ice_igloo'],
  swamp: ['swamp_mushroom', 'swamp_cauldron'],
  starlight: ['starlight_musicbox', 'starlight_observatory'],
};

/**
 * 将全 8 大地貌 136 套奇观语义精准映射到对应真 3D 像素体素原型（确定性、零闪烁）
 */
export function selectVoxelArchetype(
  medium: MediumType,
  tileSeed: string,
  landmarkId?: string | null,
): VoxelArchetypeId {
  const id = (landmarkId ?? '').toLowerCase();
  if (id) {
    if (id.includes('windmill') || id.includes('windcatcher')) return 'land_windmill';
    if (id.includes('sakura') || id.includes('cherry') || id.includes('shrine') || id.includes('maple')) return 'land_sakura';
    if (id.includes('castle') || id.includes('clocktower') || id.includes('fortress') || id.includes('wall')) return 'land_castle';
    if (id.includes('pyramid') || id.includes('sphinx')) return 'sand_pyramid';
    if (id.includes('oasis') || id.includes('palm') || id.includes('cactus')) return 'sand_oasis';
    if (id.includes('lighthouse') || id.includes('beacon')) return medium === 'sand' ? 'sand_tower' : 'coast_lighthouse';
    if (id.includes('ship') || id.includes('galleon') || id.includes('boat') || id.includes('pier')) return 'coast_ship';
    if (id.includes('pearl') || id.includes('clam')) return 'water_pearl';
    if (id.includes('octopus') || id.includes('jellyfish') || id.includes('squid')) return 'water_octopus';
    if (id.includes('coral') || id.includes('anemone') || id.includes('kelp')) return 'water_coral';
    if (id.includes('forge') || id.includes('gear') || id.includes('volcano') || id.includes('caldera')) return 'lava_forge';
    if (id.includes('crystal') || id.includes('obsidian') || id.includes('phoenix')) return 'lava_crystal';
    if (id.includes('igloo') || id.includes('pine') || id.includes('village') || id.includes('camp')) return 'ice_igloo';
    if (id.includes('ice') || id.includes('glacier') || id.includes('carousel')) return 'ice_castle';
    if (id.includes('witch') || id.includes('cauldron') || id.includes('distillery')) return 'swamp_cauldron';
    if (id.includes('mushroom') || id.includes('spore') || id.includes('lotus')) return 'swamp_mushroom';
    if (id.includes('music') || id.includes('harp') || id.includes('loom')) return 'starlight_musicbox';
    if (id.includes('observatory') || id.includes('astrolabe') || id.includes('sundial') || id.includes('rail')) return 'starlight_observatory';
  }
  const pool = BIOME_DEFAULTS[medium] ?? BIOME_DEFAULTS.land;
  return pool[hashString(tileSeed) % pool.length]!;
}
