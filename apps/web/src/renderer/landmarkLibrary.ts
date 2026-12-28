import { hashString, type MediumType } from '@lingyu/engine';
import { hex, MEDIUM_REGISTRY, mix, pack, type RGB } from './palettes.ts';
import type { PixelSprite } from './sprites.ts';

export type LandmarkCategory = 'wonder' | 'nature' | 'sanctuary';

export interface LandmarkGlowPoint {
  /** 相对于锚点 (anchorX, anchorY) 的像素偏移 */
  dx: number;
  dy: number;
  color: string;
  isBeacon?: boolean;
}

export type LandmarkAnimFx =
  | {
      type: 'armillary_orbit';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
    }
  | {
      type: 'floating_balloon';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      palette: 'crimson' | 'teal' | 'amber' | 'indigo';
      phase: number;
      amp: number;
      tetherTo?: { dx: number; dy: number };
      gondola?: boolean;
    }
  | {
      type: 'chimney_smoke';
      dx: number;
      dy: number;
      seed: number;
    }
  | {
      type: 'fireflies';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
      color: string;
    }
  | {
      type: 'drifting_clouds';
      dx: number;
      dy: number;
      span: number;
      count: number;
    }
  | {
      type: 'lava_bubbles';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
    }
  | {
      type: 'swimming_fish';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
      color?: string;
    }
  | {
      type: 'waterfall_spray';
      dx: number;
      dy: number;
      height: number;
      width?: number;
    }
  | {
      type: 'snowfall';
      dx: number;
      dy: number;
      span: number;
      count: number;
    }
  | {
      type: 'aurora_ribbon';
      dx: number;
      dy: number;
      span: number;
      intensity?: number;
    }
  | {
      type: 'purple_spores';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
    }
  | {
      type: 'flying_dragonfly';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
    }
  | {
      type: 'hourglass_drips';
      dx: number;
      dy: number;
      height: number;
    }
  | {
      type: 'rotating_ferris_wheel';
      dx: number;
      dy: number;
      r: number;
      spokes: number;
    }
  | {
      type: 'lava_cascade';
      dx: number;
      dy: number;
      height: number;
      width?: number;
    }
  | {
      type: 'fountain_cascade';
      dx: number;
      dy: number;
      rx: number;
      height: number;
    }
  | {
      type: 'snowglobe_glitter';
      dx: number;
      dy: number;
      r: number;
      count: number;
      color?: string;
    }
  | {
      type: 'volcanic_ash_dust';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
    }
  | {
      type: 'musical_notes';
      dx: number;
      dy: number;
      rx: number;
      height: number;
      count: number;
      color?: string;
    }
  | {
      type: 'drifting_petals';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
      variant: 'sakura' | 'dandelion' | 'maple' | 'leaf' | 'golden_pollen';
    }
  | {
      type: 'ocean_spray';
      dx: number;
      dy: number;
      rx: number;
      count: number;
    }
  | {
      type: 'water_bubbles';
      dx: number;
      dy: number;
      rx: number;
      height: number;
      count: number;
      color?: string;
    }
  | {
      type: 'ambient_ghosts';
      dx: number;
      dy: number;
      rx: number;
      height: number;
      count: number;
      color?: string;
    }
  | {
      type: 'rotating_wheel';
      dx: number;
      dy: number;
      r: number;
      variant: 'windmill' | 'waterwheel' | 'gear' | 'clock';
      color?: string;
    }
  | {
      type: 'wandering_critters';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
      variant:
        | 'villager'
        | 'sheep'
        | 'bird_walk'
        | 'bird_fly'
        | 'beetle'
        | 'lizard'
        | 'bug'
        | 'camel'
        | 'penguin'
        | 'polar_bear'
        | 'frog'
        | 'beaver'
        | 'shooting_star';
    }
  | {
      type: 'pearl_shimmer';
      dx: number;
      dy: number;
      r: number;
    }
  | {
      type: 'harp_pluck';
      dx: number;
      dy: number;
      width: number;
      height: number;
    }
  | {
      type: 'crystal_glint';
      dx: number;
      dy: number;
      rx: number;
      ry: number;
      count: number;
      color?: string;
    }
  | {
      type: 'spooky_grin';
      dx: number;
      dy: number;
    }
  | {
      type: 'rolling_wave';
      dx: number;
      dy: number;
      rx: number;
      count: number;
    };

export interface LandmarkStageSpec {
  stage: 1 | 2 | 3 | 4;
  label: string;
  /** 触发该成长形态的最低活跃度 R ∈ [0, 1] */
  minRichness: number;
  /** 相对于 /assets/landmarks/ 或绝对 /assets/... 路径 */
  src: string;
  /** 原生像素多帧精灵动画路径（如风车帆翼/水车轮叶/齿轮/表针 4 帧原生旋转，零假贴片叠加！） */
  frames?: string[];
  /** 原生多帧动画播放帧率（默认 4 fps，保留经典像素步进韵律） */
  fps?: number;
  glows?: LandmarkGlowPoint[];
  animFx?: LandmarkAnimFx[];
}

export type LandmarkWaterLayer = 'surface' | 'half_submerged' | 'submerged';
export type LandmarkMotion = 'none' | 'tree_sway' | 'water_bob' | 'vortex_spin' | 'breathe';

export interface LandmarkScatterPropSpec {
  id: string;
  src: string;
  anchorX: number;
  anchorY: number;
  /** 从哪一成长阶段开始解锁（严格遵守生长位置锁定不变量，已出现散件绝不位移） */
  minStage: 1 | 2 | 3 | 4;
  countMin: number;
  countMax: number;
  /** 是否继承主奇观的水下折射透视 */
  inheritWaterLayer?: boolean;
  /** 微风/水流摇曳弹性 */
  flex?: number;
}

export interface LandmarkMeta {
  id: string;
  /** 语义别名 / 历史兼容 ID，用于解耦历史文件名 ID 与语义名称的映射 */
  aliases?: string[];
  name: string;
  subtitle: string;
  theme: string;
  medium: MediumType;
  category: LandmarkCategory;
  /** 像素资产逻辑画幅 */
  logicalWidth: number;
  logicalHeight: number;
  /** 底部等距中心锚点（对齐地块 (bx, by)） */
  anchorX: number;
  anchorY: number;
  /** 地表占位半径（UV 空间），用于自动避让附属物、平整地基与机器人绕行 */
  footprintRadius: number;
  /** 接触阴影形态：diamond=整块建筑菱形影，soft=无底座散落/自然群落柔和微影，none=无阴影 */
  groundShadow?: 'diamond' | 'soft' | 'none';
  /** 地貌级程序化地形改造模式（如 rice_terraces 梯田水化、volcanic_fossil_bed 火山玄武岩化石台地） */
  terrainOverlay?: 'rice_terraces' | 'volcanic_fossil_bed';
  /** 纯水域深度层级：submerged=底座柔和沉水主体清晰；half_submerged=下半轻融水面；surface=浮于水面 */
  waterLayer?: LandmarkWaterLayer;
  /** 物理动态模式：none=稳如磐石(绝不乱抖)；tree_sway=植物随风摇曳；water_bob=随波漂浮起伏；vortex_spin=漩涡旋转；breathe=生物轻柔呼吸/颤动 */
  motion?: LandmarkMotion;
  /** 按 tileSeed 决定的安全随机锚点偏移半径（UV 空间，0 表示锁定中心） */
  anchorJitter?: number;
  /** 是否允许按 tileSeed 做 50% 概率水平镜像翻转以丰富随机构图 */
  allowFlip?: boolean;
  /** 进阶模块化随机散件：按 tileSeed 在整块地皮上独立随机摆布并参与 2.5D 深度排序 */
  scatterProps?: LandmarkScatterPropSpec[];
  /** 来源标签（如 sample-generated / itch / voxel / custom） */
  sourceTag?: string;
  /** 4 阶成长形态定义 */
  stages: LandmarkStageSpec[];
}

export interface LandmarkRegistry {
  version: number;
  landmarks: LandmarkMeta[];
}

export interface DecodedLandmarkPixel {
  /** 相对于 anchorX 的水平偏移 */
  dx: number;
  /** 相对于 anchorY 的垂直偏移（向上为负） */
  dy: number;
  rgb: RGB;
  /** 是否为发光像素（夜间不压暗） */
  emissive: boolean;
}

export interface DecodedLandmarkBitmap {
  src: string;
  width: number;
  height: number;
  pixels: DecodedLandmarkPixel[];
  maxD: number;
  heightPx: number;
}

/** 根据当日活跃度 R 确定奇观主景的成长阶段（1..4） */
export function pickLandmarkStage(meta: LandmarkMeta, richness: number, forcedStage?: 1 | 2 | 3 | 4 | null): LandmarkStageSpec {
  if (forcedStage) {
    const found = meta.stages.find((s) => s.stage === forcedStage);
    if (found) return found;
  }
  const sorted = [...meta.stages].sort((a, b) => a.minRichness - b.minRichness);
  let chosen = sorted[0]!;
  for (const s of sorted) {
    if (richness >= s.minRichness) chosen = s;
  }
  return chosen;
}

/** 按主 ID 或语义别名查找奇观元数据 */
export function findLandmarkByIdOrAlias(
  registry: LandmarkRegistry | null,
  idOrAlias: string | null | undefined,
): LandmarkMeta | null {
  if (!registry || !idOrAlias) return null;
  return (
    registry.landmarks.find((l) => l.id === idOrAlias || (Array.isArray(l.aliases) && l.aliases.includes(idOrAlias))) ??
    null
  );
}

/**
 * 为某块地皮确定性分配 1 座奇观主景：
 * 1. 支持显式指定 overrideId（沙盒/预览试玩，支持主 ID 与 aliases）
 * 2. 优先读取已持久化的 persistedId（保证历史已点亮/已封存星球永远锁定原奇观，不受池子扩容影响！）
 * 3. 兜底采用 Rendezvous Hash（HRW 最高随机权重哈希），彻底消除 `% candidates.length` 在池子扩容或顺序变化时的雪崩漂移，
 *    并支持 excludeIds 尽量保证同一颗星球内不抽到重复奇观。
 */
export function selectLandmarkForTile(
  registry: LandmarkRegistry | null,
  medium: MediumType,
  tileSeed: string,
  overrideId?: string | null,
  options?: {
    persistedId?: string | null;
    excludeIds?: ReadonlySet<string>;
  },
): LandmarkMeta | null {
  if (!registry || registry.landmarks.length === 0) return null;
  if (overrideId === 'none') return null;
  if (overrideId && overrideId !== 'auto') {
    const exact = findLandmarkByIdOrAlias(registry, overrideId);
    // 严格地貌隔离：即使在实验槽手动选中沙漠奇观，切到冰海/水域/陆地等其他介质时也绝不穿帮！
    if (exact && exact.medium === medium) return exact;
    return null;
  }
  if (options?.persistedId) {
    const persisted = findLandmarkByIdOrAlias(registry, options.persistedId);
    if (persisted && persisted.medium === medium) return persisted;
  }
  const allCandidates = registry.landmarks.filter((l) => l.medium === medium);
  if (allCandidates.length === 0) return null;
  let candidates = allCandidates;
  if (options?.excludeIds && options.excludeIds.size > 0) {
    const fresh = allCandidates.filter((l) => !options.excludeIds!.has(l.id));
    if (fresh.length > 0) candidates = fresh;
  }
  // Rendezvous Hash (HRW)：每个候选独立计算权重，与数组顺序完全无关，扩容时仅约 1/N 变动
  let best = candidates[0]!;
  let bestWeight = hashString(`${tileSeed}:landmark:hrw:${best.id}`);
  for (let i = 1; i < candidates.length; i++) {
    const cand = candidates[i]!;
    const w = hashString(`${tileSeed}:landmark:hrw:${cand.id}`);
    if (w > bestWeight || (w === bestWeight && cand.id < best.id)) {
      best = cand;
      bestWeight = w;
    }
  }
  return best;
}

/**
 * 将解码后的外部 PNG 像素主景转换为原生 PixelSprite：
 * 完美复用现有 Uint32Array 渲染管线的深度排序、实时昼夜调色、接触阴影、点击弹跳与蓝图扫描！
 */
export function buildLandmarkPixelSprite(
  meta: LandmarkMeta,
  stage: LandmarkStageSpec,
  bitmap: DecodedLandmarkBitmap,
  bx: number,
  by: number,
  depth: number,
  ambTone: (c: RGB) => RGB,
  options?: { flipX?: boolean; speciesOverride?: string; flexOverride?: number },
): PixelSprite {
  const n = bitmap.pixels.length;
  const px = new Int16Array(n);
  const py = new Int16Array(n);
  const col = new Uint32Array(n);
  const hf = new Float32Array(n);
  const leaf = new Uint8Array(n);
  const alive = new Uint8Array(n);
  const regrowAt = new Float32Array(n);
  const edge = new Uint8Array(n);

  const flipSign = options?.flipX ? -1 : 1;
  const totalH = Math.max(1, bitmap.heightPx);
  const groundTop = hex(MEDIUM_REGISTRY[meta.medium].top[0]);
  const groundBase = hex(MEDIUM_REGISTRY[meta.medium].top[2]);
  // 按地貌精细控制色调融入比例：避免水域把朱红鸟居染灰、避免岩浆黑岩把火山建筑染糊、避免冰海把暖木屋漂白！
  const harmonyMix =
    meta.medium === 'sand'
      ? 0.1
      : meta.medium === 'land' || meta.medium === 'coast' || meta.medium === 'swamp'
        ? 0.07
        : 0.04;
  const allowBaseFeather =
    meta.medium === 'sand' || meta.medium === 'land' || meta.medium === 'coast' || meta.medium === 'swamp';
  for (let i = 0; i < n; i++) {
    const p = bitmap.pixels[i]!;
    px[i] = p.dx * flipSign;
    py[i] = p.dy;
    let rgb = p.rgb;
    if (!p.emissive) {
      // 1. 轻度融入当前地皮主色调（统一氛围同时保留奇观鲜明本色）
      rgb = mix(rgb, groundTop, harmonyMix);
      // 2. 仅在泥土/沙地类地皮对底部 3px 做微融，让建筑自然扎根地表（水域/岩浆/冰海/星光不涂抹底边）
      if (allowBaseFeather && p.dy >= -2) {
        const baseBlend = p.dy >= 0 ? 0.28 : 0.15;
        rgb = mix(rgb, groundBase, baseBlend);
      }
      rgb = ambTone(rgb);
    }
    col[i] = pack(rgb);
    hf[i] = Math.max(0, Math.min(1, -p.dy / totalH));
    leaf[i] = 0;
    alive[i] = 1;
    regrowAt[i] = 0;
    edge[i] = 0;
  }

  const glows = (options?.speciesOverride ? [] : (stage.glows ?? [])).map((g) => ({
    x: g.dx * flipSign,
    y: g.dy,
    c: hex(g.color),
    isBeacon: g.isBeacon,
  }));

  return {
    bx,
    by,
    depth,
    kind: 'building',
    species: options?.speciesOverride ?? `landmark:${meta.id}:s${stage.stage}`,
    sheddable: false,
    // 严格按 meta.motion 决定物理弹性：只有明确为 tree_sway 的真树木/花草/巨藻/海葵才会随风弯曲，石头/悬崖/建筑绝不乱抖！
    flex:
      options?.flexOverride ??
      (meta.motion === 'tree_sway'
        ? 0.48
        : meta.motion === 'none' || meta.motion === 'water_bob' || meta.motion === 'vortex_spin' || meta.motion === 'breathe'
          ? 0
          : meta.id === 'giant-banyan-treehouse' ||
              meta.id === 'sakura-shrine-hill' ||
              meta.id === 'crescent-moon-cradle' ||
              meta.id === 'dragonblood-mesa' ||
              meta.id === 'giant-dandelion-meadow' ||
              meta.id === 'kelp-forest-sanctuary' ||
              meta.id === 'bald-cypress-knees' ||
              meta.id === 'ember-crimson-maple-grove' ||
              meta.id === 'flame-fern-primeval-forest'
            ? 0.46
            : 0),
    shakePos: 0,
    shakeVel: 0,
    shakes: 0,
    jumpY: 0,
    jumpVel: 0,
    lightOn: stage.stage >= 3,
    cx: 0,
    cy: -Math.round(totalH * 0.45),
    maxD: Math.max(14, bitmap.maxD),
    height: totalH,
    n,
    px,
    py,
    col,
    hf,
    leaf,
    alive,
    regrowAt,
    edge,
    glows,
  };
}

/** 判定像素是否属于高亮度暖金/霓虹发光点（夜间保留微光质感） */
function isLuminousPixel(r: number, g: number, b: number): boolean {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
  // 高亮暖金/星辉青色像素在夜晚保留自发光
  return maxC >= 235 && sat >= 0.45 && (r >= 220 || b >= 220);
}

/**
 * 浏览器端异步奇观美术库加载器（带全局 LRU 内存淘汰上限 + 变更订阅）
 * 即使美术库扩充至数百上千套奇观，解码位图常驻内存也恒定控制在 <= 36 张（< 2MB）！
 */
const MAX_CACHED_BITMAPS = 160;

class LandmarkAssetStore {
  private registry: LandmarkRegistry | null = null;
  private registryPromise: Promise<LandmarkRegistry | null> | null = null;
  private bitmaps = new Map<string, DecodedLandmarkBitmap>();
  private loadingSrcs = new Set<string>();
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  public getRegistry(): LandmarkRegistry | null {
    return this.registry;
  }

  /** 供离线验收/单测直接注入注册表与解码位图（零浏览器 DOM 依赖） */
  public hydrateRegistry(reg: LandmarkRegistry): void {
    this.registry = reg;
  }

  public hydrateBitmap(src: string, anchorX: number, anchorY: number, bmp: DecodedLandmarkBitmap): void {
    this.bitmaps.set(`${src}@${anchorX},${anchorY}`, bmp);
  }

  private readonly bootTag = Date.now();

  public load(): Promise<LandmarkRegistry | null> {
    return this.ensureRegistry();
  }

  public async ensureRegistry(): Promise<LandmarkRegistry | null> {
    if (this.registry) return this.registry;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
    if (!this.registryPromise) {
      this.registryPromise = fetch(`/assets/landmarks/registry.json?v=${this.bootTag}`, { cache: 'no-store' })
        .then((res) => (res.ok ? (res.json() as Promise<LandmarkRegistry>) : null))
        .then((data) => {
          this.registry = data;
          this.emit();
          return data;
        })
        .catch(() => null);
    }
    return this.registryPromise;
  }

  public getBitmap(src: string, anchorX: number, anchorY: number): DecodedLandmarkBitmap | null {
    const key = `${src}@${anchorX},${anchorY}`;
    const cached = this.bitmaps.get(key);
    if (cached) {
      // LRU 刷新最近访问顺序
      this.bitmaps.delete(key);
      this.bitmaps.set(key, cached);
      return cached;
    }
    if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
    if (this.loadingSrcs.has(key)) return null;

    this.loadingSrcs.add(key);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        const pixels: DecodedLandmarkPixel[] = [];
        let maxAbsX = 0;
        let minDy = 0;
        let maxDy = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const a = data[idx + 3] ?? 0;
            if (a < 140) continue;
            const r = data[idx] ?? 0;
            const g = data[idx + 1] ?? 0;
            const b = data[idx + 2] ?? 0;
            const dx = x - anchorX;
            const dy = y - anchorY;
            if (Math.abs(dx) > maxAbsX) maxAbsX = Math.abs(dx);
            if (dy < minDy) minDy = dy;
            if (dy > maxDy) maxDy = dy;
            pixels.push({
              dx,
              dy,
              rgb: [r, g, b],
              emissive: isLuminousPixel(r, g, b),
            });
          }
        }
        if (this.bitmaps.size >= MAX_CACHED_BITMAPS) {
          const oldestKey = this.bitmaps.keys().next().value;
          if (oldestKey) this.bitmaps.delete(oldestKey);
        }
        this.bitmaps.set(key, {
          src,
          width: w,
          height: h,
          pixels,
          maxD: Math.max(12, maxAbsX),
          heightPx: Math.max(16, maxDy - minDy),
        });
        this.emit();
      } finally {
        this.loadingSrcs.delete(key);
      }
    };
    img.onerror = () => {
      this.loadingSrcs.delete(key);
    };
    img.src = src.includes('?') ? src : `${src}?v=${this.bootTag}`;
    return null;
  }
}

export const landmarkStore = new LandmarkAssetStore();
