import {
  clamp,
  MEDIUM_TAXONOMY,
  resolveRobotFormForMedium,
  type MediumType,
  type ResolvedSlot,
  type ResolvedTileState,
  type RobotFormId,
} from '@lingyu/engine';
import { blendPixel, hex, mix, pack, type RGB } from './palettes.ts';

export type RobotState =
  | 'sleep'
  | 'patrol'
  | 'moveToSite'
  | 'work'
  | 'happy'
  | 'moveToFish'
  | 'fishing'
  | 'approachEdgeToDive'
  | 'divingIn'
  | 'swimSubsurface'
  | 'surfacingOut'
  | 'rocketLaunch'
  | 'rocketLand';
export type RobotAnimRow = 0 | 1 | 2 | 3 | 4 | 5; // 0:idle 1:walk 2:hover/swim 3:work 4:happy 5:sleep

/** 8 种地皮 + 双地形动态切换对应的专属视觉形态（与 @lingyu/engine MEDIUM_TAXONOMY 共用单一类型） */
export type RobotBiomeForm = RobotFormId;

export const ROBOT_FORM_LABELS: Record<RobotBiomeForm, string> = {
  gardener: '🌿 园丁徒步',
  beach_walker: '👒 沙滩漫步',
  swimmer: '🛟 浮圈漂游',
  diver: '🤿 深海潜游',
  magma_shield: '🔥 熔岩护盾',
  desert_rover: '🏜️ 沙地履带',
  swamp_hazmat: '🧪 毒沼气垫',
  ice_skater: '⛸️ 冰面滑行',
  astral_float: '🪐 星环浮游',
};

export interface RobotParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  col: RGB;
  kind: 'px' | 'heart' | 'z' | 'bubble';
}

export interface RobotFramePixel {
  x: number; // -8..7 relative to anchor (8, 15)
  y: number; // -15..0 relative to anchor (8, 15)
  c: RGB;
  emissive: boolean;
}

export interface RobotObstacle {
  u: number;
  v: number;
  /** 归一化碰撞半径（建筑 ~0.075..0.11，树木/岩石 ~0.05） */
  r: number;
}

export interface RobotTerrainContext {
  medium: MediumType;
  /** 当前 (u, v) 是否处于开阔水面（含滨海海面、纯水域非岛屿区、流沙绿洲） */
  isWaterSurface: boolean;
  /** 严格按 MEDIUM_TAXONOMY 判定当前地皮是否允许潜入剖面（固态岩层/熔岩/毒沼严格为 false） */
  canDiveSubsurface: boolean;
  /** 判断剖面指定侧 (side, t) 是否属于合法可游动水体（彻底禁止游进滨海的岩质/沙滩层！） */
  isSubsurfaceWaterAt: (side: 0 | 1, t: number) => boolean;
  /** 判断某 (u, v) 是否在当前地皮随机不规则轮廓内 */
  isInside: (u: number, v: number) => boolean;
  /** 地表建筑/树木/巨石障碍物列表，用于切向绕行与硬碰撞避障（彻底杜绝穿模！） */
  obstacles?: ReadonlyArray<RobotObstacle>;
  isWaterAt?: (u: number, v: number) => boolean;
}

export const ROBOT_CELL = 16;
export const ROBOT_COLS = 4;
export const ROBOT_ROWS = 6;

/**
 * 16×16 基础像素小机器人帧生成器（严格对齐《companion_robot_spec.md》6行×4列规格）
 * 设计师交付 64×96px 的 public/sprites/robot/robot_sheet.png 后会自动无感替换基础机身，
 * 同时生态专属配饰（潜水头盔/浮圈/火盾/冰刀/星环）依然会动态叠加！
 */
function buildProceduralRobotSheet(): RobotFramePixel[][][] {
  const bodyL = hex('#f2efe8');
  const bodyM = hex('#d7d6d2');
  const bodyD = hex('#9ea4b0');
  const visor = hex('#1d2436');
  const eyeGlow = hex('#7ef3ff');
  const eyeHappy = hex('#ffe066');
  const accent = hex('#f28549');
  const beacon = hex('#ffe47a');
  const legCol = hex('#4b5263');
  const hoverC = hex('#8ae6ff');
  const toolCol = hex('#ffd166');

  const sheet: RobotFramePixel[][][] = [];

  for (let row = 0; row < ROBOT_ROWS; row++) {
    const frames: RobotFramePixel[][] = [];
    const frameCount = row >= 4 ? 2 : 4;
    for (let f = 0; f < ROBOT_COLS; f++) {
      const fi = f % frameCount;
      const map = new Map<string, RobotFramePixel>();
      const put = (gx: number, gy: number, c: RGB, emissive = false) => {
        if (gx < 0 || gx >= ROBOT_CELL || gy < 0 || gy >= ROBOT_CELL) return;
        map.set(`${gx},${gy}`, { x: gx - 8, y: gy - 15, c, emissive });
      };

      const isSleep = row === 5;
      const isHover = row === 2;
      const isWalk = row === 1;
      const isWork = row === 3;
      const isHappy = row === 4;

      const bobY = isSleep
        ? 2
        : isHappy
          ? fi === 0 ? -2 : 0
          : isHover
            ? (fi === 1 || fi === 2 ? -2 : -1)
            : isWalk
              ? (fi % 2 === 0 ? 0 : -1)
              : fi === 2 ? 1 : 0;

      const antX = 8 + (isWalk || isWork ? (fi % 2 === 0 ? 0 : -1) : fi === 1 ? 1 : 0);
      if (!isSleep) {
        put(antX, 2 + bobY, bodyD);
        put(antX, 1 + bobY, fi % 2 === 0 ? beacon : accent, fi % 2 === 0);
      } else {
        put(9, 4 + bobY, bodyD);
      }

      for (let y = 3; y <= 8; y++) {
        for (let x = 5; x <= 11; x++) {
          if ((y === 3 || y === 8) && (x === 5 || x === 11)) continue;
          const c = x <= 7 && y <= 5 ? bodyL : x >= 10 || y === 8 ? bodyD : bodyM;
          put(x, y + bobY, c);
        }
      }

      for (let y = 4; y <= 7; y++) {
        for (let x = 7; x <= 11; x++) {
          put(x, y + bobY, visor);
        }
      }

      if (isSleep) {
        put(8, 6 + bobY, bodyD, false);
        put(10, 6 + bobY, bodyD, false);
      } else if (isHappy) {
        put(8, 5 + bobY, eyeHappy, true);
        put(10, 5 + bobY, eyeHappy, true);
        put(7, 6 + bobY, eyeHappy, true);
        put(11, 6 + bobY, eyeHappy, true);
      } else if (row === 0 && fi === 3) {
        put(8, 6 + bobY, eyeGlow, true);
        put(10, 6 + bobY, eyeGlow, true);
      } else {
        put(8, 5 + bobY, eyeGlow, true);
        put(8, 6 + bobY, eyeGlow, true);
        put(10, 5 + bobY, eyeGlow, true);
        put(10, 6 + bobY, eyeGlow, true);
      }

      for (let x = 6; x <= 10; x++) put(x, 9 + bobY, accent);

      for (let y = 10; y <= 12; y++) {
        for (let x = 6; x <= 10; x++) {
          put(x, y + bobY, x <= 7 ? bodyL : x === 10 ? bodyD : bodyM);
        }
      }
      put(5, 10 + bobY, accent);
      put(5, 11 + bobY, bodyD);

      if (isWork) {
        if (fi === 0) {
          put(11, 8 + bobY, bodyD);
          put(12, 6 + bobY, toolCol, true);
          put(12, 7 + bobY, toolCol, true);
          put(11, 5 + bobY, beacon, true);
          put(13, 5 + bobY, beacon, true);
        } else if (fi === 1) {
          put(11, 9 + bobY, bodyD);
          put(12, 9 + bobY, toolCol, true);
          put(13, 8 + bobY, toolCol, true);
          put(14, 8 + bobY, beacon, true);
          put(14, 9 + bobY, accent, true);
        } else if (fi === 2) {
          put(11, 10 + bobY, bodyD);
          put(12, 11 + bobY, toolCol, true);
          put(13, 10 + bobY, beacon, true);
          put(14, 9 + bobY, beacon, true);
          put(14, 11 + bobY, eyeGlow, true);
          put(15, 10 + bobY, beacon, true);
        } else {
          put(11, 9 + bobY, bodyD);
          put(12, 8 + bobY, toolCol, true);
          put(13, 7 + bobY, toolCol, true);
        }
      } else if (isHappy) {
        put(4, 7 + bobY, bodyL);
        put(5, 8 + bobY, bodyL);
        put(11, 8 + bobY, bodyL);
        put(12, 7 + bobY, bodyL);
      } else {
        put(11, 10 + bobY, bodyD);
      }

      if (isHover) {
        const ringW = fi % 2 === 0 ? 3 : 2;
        for (let dx = -ringW; dx <= ringW; dx++) put(8 + dx, 14, hoverC, true);
        put(8, 13 + bobY, beacon, true);
      } else if (isSleep) {
        put(7, 15, legCol);
        put(9, 15, legCol);
      } else if (isWalk) {
        const step = fi === 0 ? -1 : fi === 2 ? 1 : 0;
        put(7 + step, 13 + bobY, legCol);
        put(7 + step, 14, legCol);
        put(9 - step, 13 + bobY, legCol);
        put(9 - step, 14, legCol);
      } else {
        put(7, 13 + bobY, legCol);
        put(7, 14, legCol);
        put(9, 13 + bobY, legCol);
        put(9, 14, legCol);
      }

      frames.push([...map.values()]);
    }
    sheet.push(frames);
  }
  return sheet;
}

const PROCEDURAL_SHEET = buildProceduralRobotSheet();

let customSheet: RobotFramePixel[][][] | null = null;
let customSheetTried = false;

/** 获取灵屿像素小机器人指定动作行与帧号的像素列表（供加载舞台、分享海报等复用同源精灵） */
export function getRobotSpritePixels(row: RobotAnimRow, frame: number): readonly RobotFramePixel[] {
  const sheet = customSheet ?? PROCEDURAL_SHEET;
  const rowFrames = sheet[row] ?? sheet[0]!;
  const idx = ((Math.floor(frame) % rowFrames.length) + rowFrames.length) % rowFrames.length;
  return rowFrames[idx]!;
}

/**
 * 将灵屿 16×16 同源像素小机器人以整数倍锐利缩放绘制到 Canvas 2D。
 * `anchorX, anchorY` 为脚底中心锚点（对应像素网格 x=8, y=15）。
 */
export function paintRobotRocket(
  putR: (x: number, y: number, color: RGB, emissive?: boolean) => void,
  time: number,
  landing = false,
): void {
  const nose = hex('#f26430');
  const noseHi = hex('#ff9c5a');
  const hullL = hex('#f4f6fa');
  const hullM = hex('#d7dce6');
  const hullD = hex('#9aa4b5');
  const visor = hex('#1d2436');
  const eye = hex('#7ef3ff');
  // 尖锥火箭头
  putR(0, -16, noseHi, true);
  for (let x = -1; x <= 1; x++) putR(x, -15, x <= 0 ? noseHi : nose);
  for (let x = -2; x <= 2; x++) putR(x, -14, x <= 0 ? noseHi : nose);
  // 圆柱白机身（-13..-3）
  for (let y = -13; y <= -3; y++) {
    for (let x = -3; x <= 3; x++) {
      if (y === -13 && Math.abs(x) === 3) continue;
      const c = x <= -1 ? hullL : x >= 2 ? hullD : hullM;
      putR(x, y, c);
    }
  }
  // 机身中央小机器人专属舷窗 + 亮青双眼（一眼认出是本体变身！）
  for (let y = -11; y <= -8; y++) {
    for (let x = -2; x <= 2; x++) putR(x, y, visor);
  }
  putR(-1, -10, eye, true);
  putR(1, -10, eye, true);
  // 机身橙色腰带 + 左右尾翼
  for (let x = -3; x <= 3; x++) putR(x, -6, nose);
  for (const sx of [-4, 4]) {
    putR(sx, -5, nose);
    putR(sx, -4, nose);
    putR(sx, -3, nose);
    putR(sx + (sx < 0 ? -1 : 1), -3, noseHi);
    putR(sx + (sx < 0 ? -1 : 1), -2, nose);
  }
  // 底部喷口 + 动态闪烁等离子尾焰
  for (let x = -2; x <= 2; x++) putR(x, -2, hex('#475569'));
  const flameLen = 4 + (Math.floor(Math.max(0, time) * 24) % 4);
  for (let fy = 0; fy < flameLen; fy++) {
    const fw = fy < 2 ? 2 : fy < 4 ? 1 : 0;
    for (let fx = -fw; fx <= fw; fx++) {
      const fc: RGB =
        fy === 0
          ? [255, 255, 235]
          : fy <= 2
            ? [255, 214, 92]
            : landing
              ? [110, 228, 255]
              : [255, 118, 48];
      putR(fx, -1 + fy, fc, true);
    }
  }
}

export function drawRobotSprite2D(
  ctx: CanvasRenderingContext2D,
  row: RobotAnimRow,
  frame: number,
  anchorX: number,
  anchorY: number,
  scale: number,
  opts?: {
    flipX?: boolean;
    outlineColor?: string;
    emissiveGlow?: boolean;
  },
): void {
  const pixels = getRobotSpritePixels(row, frame);
  const s = Math.max(1, Math.round(scale));
  const flip = Boolean(opts?.flipX);
  const ax = Math.round(anchorX);
  const ay = Math.round(anchorY);

  if (opts?.outlineColor) {
    const occupied = new Set<string>();
    for (const p of pixels) {
      const px = flip ? -p.x - 1 : p.x;
      occupied.add(`${px},${p.y}`);
    }
    const outlineSet = new Set<string>();
    ctx.fillStyle = opts.outlineColor;
    for (const p of pixels) {
      const px = flip ? -p.x - 1 : p.x;
      const py = p.y;
      const neighbors: [number, number][] = [
        [px - 1, py],
        [px + 1, py],
        [px, py - 1],
        [px, py + 1],
      ];
      for (const [nx, ny] of neighbors) {
        const key = `${nx},${ny}`;
        if (!occupied.has(key) && !outlineSet.has(key)) {
          outlineSet.add(key);
          ctx.fillRect(ax + nx * s, ay + ny * s, s, s);
        }
      }
    }
  }

  for (const p of pixels) {
    const px = flip ? -p.x - 1 : p.x;
    const dx = ax + px * s;
    const dy = ay + p.y * s;
    if (opts?.emissiveGlow && p.emissive) {
      ctx.fillStyle = `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, 0.32)`;
      ctx.fillRect(dx - Math.max(1, Math.floor(s * 0.5)), dy - Math.max(1, Math.floor(s * 0.5)), s * 2, s * 2);
    }
    ctx.fillStyle = `rgb(${p.c[0]}, ${p.c[1]}, ${p.c[2]})`;
    ctx.fillRect(dx, dy, s, s);
  }
}

export type RobotPeekEdge = 'right' | 'left';

/**
 * 纯像素「双手扒边探头」姿态绘制（严格整数像素、0 模糊、0 系统 Emoji）：
 * - `edge === 'right'`：双手紧扒屏幕最右边缘（`edgeX`），圆头盔、亮眼目镜与天线向左探出；
 * - `edge === 'left'`：双手紧扒内容区右侧边缘（`edgeX`），圆头盔与天线向右探出陪伴；
 * - 支持周期眨眼、天线微晃、悬停探出并举起一只小手轻挥、开心 `^ ^` 眉眼。
 */
export function drawRobotPeekCling2D(
  ctx: CanvasRenderingContext2D,
  edge: RobotPeekEdge,
  edgeX: number,
  centerY: number,
  scale: number,
  elapsedSec: number,
  opts?: {
    hovered?: boolean;
    happy?: boolean;
    reducedMotion?: boolean;
    outlineColor?: string;
    emissiveGlow?: boolean;
  },
): void {
  const s = Math.max(1, Math.round(scale));
  const hovered = Boolean(opts?.hovered);
  const happy = Boolean(opts?.happy);
  const reduced = Boolean(opts?.reducedMotion);
  const outlineColor = opts?.outlineColor ?? '#090e1c';
  const emissiveGlow = opts?.emissiveGlow ?? true;
  const dir = edge === 'right' ? 1 : -1; // right: body in negative x; left: mirrored into positive x

  const bodyL = hex('#f2efe8');
  const bodyM = hex('#d7d6d2');
  const bodyD = hex('#9ea4b0');
  const visor = hex('#1d2436');
  const eyeGlow = hex('#7ef3ff');
  const eyeHappy = hex('#ffe066');
  const accent = hex('#f28549');
  const beacon = hex('#ffe47a');
  const fingerHi = hex('#fff6e5');

  const pixels = new Map<string, { x: number; y: number; c: RGB; emissive: boolean }>();
  const put = (gx: number, gy: number, c: RGB, emissive = false) => {
    const mx = dir === 1 ? gx : -gx;
    pixels.set(`${mx},${gy}`, { x: mx, y: gy, c, emissive });
  };

  // 轻微呼吸起伏 + 悬停时向外多探出 2 格
  const bobY = reduced ? 0 : Math.round(Math.sin(elapsedSec * (hovered ? 4.2 : 2.2)) * (hovered ? 1 : 0.7));
  const peekShift = hovered ? -2 : 0;
  const waveOn = hovered && !reduced;
  const waveFrame = Math.floor(elapsedSec * 6.5) % 2;
  const blinkCycle = elapsedSec % 3.6;
  const isBlinking = !reduced && !happy && !hovered && blinkCycle > 3.42;
  const antSway = reduced ? 0 : Math.round(Math.sin(elapsedSec * 3.4));
  const beaconLit = reduced ? true : Math.floor(elapsedSec * 2.4) % 2 === 0;

  // 1. 探出的躯干与橙色围领（位于两手后方）
  const bx = peekShift;
  for (let x = -7; x <= -2; x++) {
    put(bx + x, -1 + bobY, accent);
  }
  for (let y = 0; y <= 3; y++) {
    for (let x = -6; x <= -2; x++) {
      if (y === 3 && x === -6) continue;
      const c = x <= -5 ? bodyL : x >= -2 || y === 3 ? bodyD : bodyM;
      put(bx + x, y + bobY, c);
    }
  }
  put(bx - 4, 1 + bobY, beacon, true);

  // 2. 圆头盔（向左探出）
  for (let y = -8; y <= -2; y++) {
    for (let x = -11; x <= -3; x++) {
      if ((y === -8 || y === -2) && (x === -11 || x === -3)) continue;
      const c = x <= -8 && y <= -6 ? bodyL : x >= -4 || y === -2 ? bodyD : bodyM;
      put(bx + x, y + bobY, c);
    }
  }

  // 3. 头顶小天线（轻晃 + 亮灯）
  const antX = bx - 7 + antSway;
  put(antX, -9 + bobY, bodyD);
  put(antX, -10 + bobY, bodyD);
  put(antX, -11 + bobY, beaconLit ? beacon : accent, beaconLit);

  // 4. 暗色目镜面板
  for (let y = -7; y <= -3; y++) {
    for (let x = -10; x <= -5; x++) {
      put(bx + x, y + bobY, visor);
    }
  }

  // 5. 亮眼像素目镜（开心/悬停为暖金 ^ ^，常态亮青双眼 + 周期自然眨眼）
  if (happy || hovered) {
    put(bx - 9, -6 + bobY, eyeHappy, true);
    put(bx - 7, -6 + bobY, eyeHappy, true);
    put(bx - 10, -5 + bobY, eyeHappy, true);
    put(bx - 6, -5 + bobY, eyeHappy, true);
  } else if (isBlinking) {
    put(bx - 9, -5 + bobY, eyeGlow, true);
    put(bx - 7, -5 + bobY, eyeGlow, true);
  } else {
    put(bx - 9, -6 + bobY, eyeGlow, true);
    put(bx - 9, -5 + bobY, eyeGlow, true);
    put(bx - 7, -6 + bobY, eyeGlow, true);
    put(bx - 7, -5 + bobY, eyeGlow, true);
  }

  // 6. 上方小手：常态紧扒边缘线 x=0，悬停时举起轻挥！
  if (waveOn) {
    const wy = -9 + bobY + (waveFrame === 0 ? -1 : 0);
    put(bx - 12, wy + 2, bodyD);
    put(bx - 12, wy + 1, bodyM);
    put(bx - 13, wy, bodyL);
    put(bx - 12, wy, fingerHi);
    put(bx - 13, wy - 1, accent);
  } else {
    // 上方小手紧扒在边缘线上（x=-2..0）
    put(-3, -4 + bobY, bodyD);
    put(-2, -5 + bobY, bodyM);
    put(-1, -5 + bobY, bodyL);
    put(0, -5 + bobY, fingerHi);
    put(-2, -4 + bobY, bodyL);
    put(-1, -4 + bobY, accent);
    put(0, -4 + bobY, bodyL);
    put(-1, -3 + bobY, bodyD);
    put(0, -3 + bobY, bodyD);
  }

  // 7. 下方小手：始终牢牢扒住边缘线（x=-2..0）
  put(-3, 2 + bobY, bodyD);
  put(-2, 1 + bobY, bodyM);
  put(-1, 1 + bobY, bodyL);
  put(0, 1 + bobY, fingerHi);
  put(-2, 2 + bobY, bodyL);
  put(-1, 2 + bobY, accent);
  put(0, 2 + bobY, bodyL);
  put(-1, 3 + bobY, bodyD);
  put(0, 3 + bobY, bodyD);

  const ax = Math.round(edgeX);
  const ay = Math.round(centerY);

  // 锐利 1px 像素描边
  if (outlineColor) {
    const outlineSet = new Set<string>();
    ctx.fillStyle = outlineColor;
    for (const p of pixels.values()) {
      const neighbors: [number, number][] = [
        [p.x - 1, p.y],
        [p.x + 1, p.y],
        [p.x, p.y - 1],
        [p.x, p.y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        const key = `${nx},${ny}`;
        if (!pixels.has(key) && !outlineSet.has(key)) {
          outlineSet.add(key);
          ctx.fillRect(ax + nx * s, ay + ny * s, s, s);
        }
      }
    }
  }

  for (const p of pixels.values()) {
    const dx = ax + p.x * s;
    const dy = ay + p.y * s;
    if (emissiveGlow && p.emissive) {
      ctx.fillStyle = `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, 0.34)`;
      ctx.fillRect(dx - Math.max(1, Math.floor(s * 0.5)), dy - Math.max(1, Math.floor(s * 0.5)), s * 2, s * 2);
    }
    ctx.fillStyle = `rgb(${p.c[0]}, ${p.c[1]}, ${p.c[2]})`;
    ctx.fillRect(dx, dy, s, s);
  }
}

/**
 * 将 `paintRobotRocket` 以整数像素锐利缩放绘制到 Canvas 2D，支持按飞行切线角度旋转。
 */
export function drawRobotRocket2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  time: number,
  opts?: {
    angleRad?: number;
    landing?: boolean;
    outlineColor?: string;
    emissiveGlow?: boolean;
  },
): void {
  const s = Math.max(1, Math.round(scale));
  const outlineColor = opts?.outlineColor ?? '#090e1c';
  const emissiveGlow = opts?.emissiveGlow ?? true;
  const pixels = new Map<string, { x: number; y: number; c: RGB; emissive: boolean }>();

  paintRobotRocket(
    (x, y, c, emissive = false) => {
      // paintRobotRocket y ranges roughly -16..+6; recenter around y=-7
      const ry = y + 7;
      pixels.set(`${x},${ry}`, { x, y: ry, c, emissive });
    },
    time,
    Boolean(opts?.landing),
  );

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  if (opts?.angleRad) {
    ctx.rotate(opts.angleRad);
  }

  if (outlineColor) {
    const outlineSet = new Set<string>();
    ctx.fillStyle = outlineColor;
    for (const p of pixels.values()) {
      const neighbors: [number, number][] = [
        [p.x - 1, p.y],
        [p.x + 1, p.y],
        [p.x, p.y - 1],
        [p.x, p.y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        const key = `${nx},${ny}`;
        if (!pixels.has(key) && !outlineSet.has(key)) {
          outlineSet.add(key);
          ctx.fillRect(nx * s, ny * s, s, s);
        }
      }
    }
  }

  for (const p of pixels.values()) {
    const dx = p.x * s;
    const dy = p.y * s;
    if (emissiveGlow && p.emissive) {
      ctx.fillStyle = `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, 0.36)`;
      ctx.fillRect(dx - Math.max(1, Math.floor(s * 0.5)), dy - Math.max(1, Math.floor(s * 0.5)), s * 2, s * 2);
    }
    ctx.fillStyle = `rgb(${p.c[0]}, ${p.c[1]}, ${p.c[2]})`;
    ctx.fillRect(dx, dy, s, s);
  }

  ctx.restore();
}

export type RobotMotionPreset =
  | 'idle-blink'
  | 'wave-greet'
  | 'hover-present'
  | 'curious-scan'
  | 'happy-hop-heart'
  | 'peek-cling'
  | 'rocket-flight'
  | 'patrol-tend';

export const ROBOT_MOTION_PRESETS: Record<
  RobotMotionPreset,
  { label: string; usage: string; viewportEdgeOnly?: boolean }
> = {
  'idle-blink': {
    label: '眨眼微呼吸待机',
    usage: '等待用户输入、邮箱验证等候',
  },
  'wave-greet': {
    label: '热情招手',
    usage: '欢迎开场、重逢问候',
  },
  'hover-present': {
    label: '轻浮介绍',
    usage: '注册/绑定右侧介绍陪伴、讲解按钮与数据',
  },
  'curious-scan': {
    label: '天线青色波纹张望',
    usage: '扫描工具、验证短码、加载等候',
  },
  'happy-hop-heart': {
    label: '欢快连跳 + 像素爱心星芒',
    usage: '完成步骤、短码通过、地块成长快放赞叹、终幕守护告别',
  },
  'peek-cling': {
    label: '双手紧扒窗边探头',
    usage: '试玩导览右缘返回注册（仅限紧贴视口物理边缘 0px）',
    viewportEdgeOnly: true,
  },
  'rocket-flight': {
    label: '点火喷焰弧线飞行',
    usage: '跨页面/跨锚点连续飞行衔接',
  },
  'patrol-tend': {
    label: '地块小跑巡逻照看',
    usage: '日常主界面地块守护',
  },
};

const PRESET_HEART_GRID: readonly string[] = [
  '.11.11.',
  '1231221',
  '1222221',
  '.12221.',
  '..121..',
  '...1...',
];

const PRESET_SPARKLE_GRID: readonly string[] = [
  '..1..',
  '..2..',
  '12321',
  '..2..',
  '..1..',
];

/** 纯 Canvas 整数像素小爱心（0 系统 Emoji） */
export function drawPixelHeart2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  px = 2,
  alpha = 1,
): void {
  if (alpha <= 0.02) return;
  const rows = PRESET_HEART_GRID.length;
  const cols = PRESET_HEART_GRID[0]!.length;
  const x0 = Math.round(cx - (cols * px) / 2);
  const y0 = Math.round(cy - (rows * px) / 2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  for (let r = 0; r < rows; r++) {
    const line = PRESET_HEART_GRID[r]!;
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '1' ? '#4d1226' : ch === '3' ? '#ffd6e2' : '#ff6b91';
      ctx.fillRect(x0 + c * px, y0 + r * px, px, px);
    }
  }
  ctx.restore();
}

/** 纯 Canvas 整数像素四角星芒 */
export function drawPixelSparkle2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  px = 2,
  color = '#ffdf7e',
  alpha = 1,
): void {
  if (alpha <= 0.02) return;
  const rows = PRESET_SPARKLE_GRID.length;
  const cols = PRESET_SPARKLE_GRID[0]!.length;
  const x0 = Math.round(cx - (cols * px) / 2);
  const y0 = Math.round(cy - (rows * px) / 2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  for (let r = 0; r < rows; r++) {
    const line = PRESET_SPARKLE_GRID[r]!;
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '3' ? '#fff9dc' : ch === '2' ? color : '#b8832c';
      ctx.fillRect(x0 + c * px, y0 + r * px, px, px);
    }
  }
  ctx.restore();
}

/** 纯 Canvas 天线青色扫描波纹（供 curious-scan 模组使用） */
function drawAntennaScanRipples2D(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  scale: number,
  elapsedSec: number,
  reducedMotion: boolean,
): void {
  const px = Math.max(1, Math.round(scale * 0.5));
  if (reducedMotion) {
    ctx.fillStyle = 'rgba(126, 243, 255, 0.72)';
    ctx.fillRect(Math.round(tipX - px * 2), Math.round(tipY - px * 3), px * 5, px);
    return;
  }
  for (let wave = 0; wave < 2; wave++) {
    const phase = (elapsedSec * 1.15 + wave * 0.5) % 1;
    const radius = 5 + phase * (scale * 5.5);
    const alpha = (1 - phase) * 0.9;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = wave === 0 ? '#7ef3ff' : '#c6fcff';
    for (let i = -3; i <= 3; i++) {
      const ang = -Math.PI / 2 + i * 0.24;
      const rx = Math.round(tipX + Math.cos(ang) * radius);
      const ry = Math.round(tipY + Math.sin(ang) * radius * 0.85);
      ctx.fillRect(rx, ry, px, px);
    }
    ctx.restore();
  }
}

/**
 * 统一 8 大像素动作模组渲染入口（严格整数像素、0 系统 Emoji、兼容 prefers-reduced-motion）。
 */
export function drawRobotPreset2D(
  ctx: CanvasRenderingContext2D,
  preset: RobotMotionPreset,
  anchorX: number,
  anchorY: number,
  scale: number,
  elapsedSec: number,
  opts?: {
    flipX?: boolean;
    edge?: RobotPeekEdge;
    hovered?: boolean;
    angleRad?: number;
    landing?: boolean;
    extraLiftY?: number;
    overrideRow?: RobotAnimRow | null;
    overrideFrame?: number;
    reducedMotion?: boolean;
    outlineColor?: string;
    emissiveGlow?: boolean;
    shadow?: boolean;
  },
): void {
  const reduced = Boolean(opts?.reducedMotion);
  const outlineColor = opts?.outlineColor ?? '#090e1c';
  const emissiveGlow = opts?.emissiveGlow ?? true;

  if (preset === 'peek-cling') {
    drawRobotPeekCling2D(ctx, opts?.edge ?? 'right', anchorX, anchorY, scale, elapsedSec, {
      hovered: opts?.hovered,
      reducedMotion: reduced,
      outlineColor,
      emissiveGlow,
    });
    return;
  }

  if (preset === 'rocket-flight') {
    drawRobotRocket2D(ctx, anchorX, anchorY, scale, elapsedSec, {
      angleRad: opts?.angleRad,
      landing: opts?.landing,
      outlineColor,
      emissiveGlow,
    });
    return;
  }

  let row: RobotAnimRow = 0;
  let frameIdx = 0;
  let liftY = 0;

  if (reduced) {
    row = preset === 'wave-greet' || preset === 'happy-hop-heart' ? 4 : preset === 'hover-present' ? 2 : 0;
    frameIdx = 0;
  } else if (opts?.hovered) {
    row = 4;
    frameIdx = Math.floor(elapsedSec * 5.2) % 2;
    liftY = Math.round(Math.abs(Math.sin(elapsedSec * 4.4)) * 4);
  } else {
    switch (preset) {
      case 'idle-blink':
        row = 0;
        frameIdx = Math.floor(elapsedSec * 2.8) % 4;
        liftY = Math.round(Math.sin(elapsedSec * 2.1) * 1.4);
        break;
      case 'wave-greet': {
        const cycle = elapsedSec % 5.0;
        if (cycle < 2.0) {
          row = 4;
          frameIdx = Math.floor(elapsedSec * 3.8) % 2;
        } else {
          row = 0;
          frameIdx = Math.floor(elapsedSec * 2.6) % 4;
        }
        liftY = Math.round(Math.sin(elapsedSec * 2.2) * 1.5);
        break;
      }
      case 'hover-present':
        row = 2;
        frameIdx = Math.floor(elapsedSec * 4.4) % 4;
        liftY = Math.round(4 + Math.sin(elapsedSec * 2.8) * 2.6);
        break;
      case 'curious-scan':
        row = 2;
        frameIdx = Math.floor(elapsedSec * 6.5) % 4;
        liftY = Math.round(5 + Math.sin(elapsedSec * 4.2) * 2.8);
        break;
      case 'happy-hop-heart':
        row = 4;
        frameIdx = Math.floor(elapsedSec * 6.0) % 2;
        liftY = Math.round(Math.abs(Math.sin(elapsedSec * 4.8)) * 6);
        break;
      case 'patrol-tend':
        row = 1;
        frameIdx = Math.floor(elapsedSec * 6.0) % 4;
        liftY = 0;
        break;
    }
  }

  if (opts?.overrideRow !== null && opts?.overrideRow !== undefined) {
    row = opts.overrideRow;
    frameIdx = opts.overrideFrame ?? 0;
  }
  liftY += opts?.extraLiftY ?? 0;

  if (opts?.shadow !== false) {
    const shadowW = Math.max(24, scale * 10 - Math.min(10, Math.floor(liftY * 0.5)) * 2);
    ctx.fillStyle = 'rgba(5, 8, 18, 0.54)';
    ctx.fillRect(Math.round(anchorX - shadowW / 2), Math.round(anchorY + 2), shadowW, 4);
  }

  drawRobotSprite2D(ctx, row, frameIdx, anchorX, anchorY - liftY, scale, {
    flipX: opts?.flipX,
    outlineColor,
    emissiveGlow,
  });

  const headTopY = Math.max(14, anchorY - liftY - scale * 14);
  if (preset === 'curious-scan') {
    drawAntennaScanRipples2D(ctx, anchorX, headTopY + scale, scale, elapsedSec, reduced);
  } else if (preset === 'happy-hop-heart') {
    const floatY = reduced ? 0 : Math.round(Math.sin(elapsedSec * 4.6) * 2);
    drawPixelHeart2D(ctx, anchorX, headTopY - 4 + floatY, Math.max(1, Math.round(scale * 0.5)), 0.96);
    if (!reduced && Math.floor(elapsedSec * 3.5) % 2 === 0) {
      drawPixelSparkle2D(ctx, anchorX + scale * 5, headTopY + scale * 2, 1, '#ffdf7e', 0.9);
      drawPixelSparkle2D(ctx, anchorX - scale * 5, headTopY + scale * 3, 1, '#7ef3ff', 0.82);
    }
  }
}

function tryLoadCustomRobotSheet(): void {
  if (customSheetTried || typeof window === 'undefined') return;
  customSheetTried = true;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (img.width < ROBOT_CELL * ROBOT_COLS || img.height < ROBOT_CELL * ROBOT_ROWS) return;
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    const parsed: RobotFramePixel[][][] = [];
    for (let row = 0; row < ROBOT_ROWS; row++) {
      const frames: RobotFramePixel[][] = [];
      for (let col = 0; col < ROBOT_COLS; col++) {
        const pxList: RobotFramePixel[] = [];
        for (let gy = 0; gy < ROBOT_CELL; gy++) {
          for (let gx = 0; gx < ROBOT_CELL; gx++) {
            const sx = col * ROBOT_CELL + gx;
            const sy = row * ROBOT_CELL + gy;
            const i = (sy * img.width + sx) * 4;
            if ((data[i + 3] ?? 0) < 128) continue;
            const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
            const emissive = r + g + b > 660;
            pxList.push({ x: gx - 8, y: gy - 15, c: [r, g, b], emissive });
          }
        }
        frames.push(pxList);
      }
      parsed.push(frames);
    }
    customSheet = parsed;
  };
  img.onerror = () => {};
  img.src = '/sprites/robot/robot_sheet.png';
}

export class CompanionRobot {
  public u = 0.5;
  public v = 0.55;
  public facing: 1 | -1 = 1;
  public state: RobotState = 'patrol';
  public form: RobotBiomeForm = 'gardener';
  /** 调试/动作预览锁：'dive' 表示锁定潜入海水剖面演示；0..5 表示锁定对应动画行；null 为正常自主巡游 */
  public forcedMode: RobotAnimRow | 'dive' | null = null;
  public hovering = false;

  /** 是否正潜入透明深层剖面（纯水域 / 滨海海水 / 冰海冰下 / 星海） */
  public inSubsurface = false;
  public subSide: 0 | 1 = 0;
  public subT = 0.45;
  public subDepth = 0.42;
  private subDir: 1 | -1 = 1;

  public screenX = 0;
  public screenY = 0;

  private targetU = 0.5;
  private targetV = 0.55;
  private targetKind: 'building' | 'plant' | 'roam' = 'roam';
  private pendingWorkSlot: ResolvedSlot | null = null;
  private rocketProgress = 0;
  private rocketDirX = 0;
  private rocketDirY = 0;
  private rocketOffsetX = 0;
  private rocketOffsetY = 0;

  /** 原地变身像素火箭点火，垂直加速直冲太空飞出画布顶部！ */
  public startRocketLaunch(dirX = 0, dirY = 0): void {
    this.inSubsurface = false;
    this.forcedMode = null;
    this.state = 'rocketLaunch';
    this.rocketProgress = 0;
    this.rocketDirX = clamp(dirX, -1, 1);
    this.rocketDirY = clamp(dirY, -1, 1);
    this.rocketOffsetX = 0;
    this.rocketOffsetY = 0;
    this.facing = dirX >= 0 ? 1 : -1;
    // 点火瞬间脚底爆出一圈浓厚烟尘与火花
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      this.particles.push({
        x: this.screenX + Math.cos(ang) * 3,
        y: this.screenY - 1,
        vx: Math.cos(ang) * 0.65,
        vy: -0.12 - Math.random() * 0.25,
        life: 0,
        maxLife: 0.6,
        col: i % 2 === 0 ? [242, 245, 250] : [255, 198, 92],
        kind: 'px',
      });
    }
  }

  /** 切换到新板块后：从正上方高空缓慢、轻柔地原地垂直反推降落到新地皮！ */
  public startRocketLand(fromDirX = 0, fromDirY = 0): void {
    this.inSubsurface = false;
    this.forcedMode = null;
    this.u = 0.5;
    this.v = 0.52;
    this.targetU = 0.5;
    this.targetV = 0.52;
    this.state = 'rocketLand';
    this.rocketProgress = 0;
    this.rocketDirX = clamp(fromDirX, -1, 1);
    this.rocketDirY = clamp(fromDirY, -1, 1);
    this.rocketOffsetX = 0;
    this.rocketOffsetY = -190;
  }
  private stateTimer = 0;
  private spawnPending = false;
  private fishingRequested = false;
  private fishingWater: { u: number; v: number } | null = null;
  private fishingScreen: { x: number; y: number } | null = null;
  private animTime = 0;
  /** 防朝向高频翻转抽搐冷却（秒） */
  private facingCooldown = 0;
  /** 绕障切向锁定方向（避免迎面顶住障碍物时每帧正负反复翻转卡死） */
  private orbitSign: 1 | -1 | 0 = 0;
  /** 卡顿检测计时与锚点 */
  private stuckTimer = 0;
  private stuckAnchorU = 0.5;
  private stuckAnchorV = 0.5;
  private particleCd = 0;
  public particles: RobotParticle[] = [];

  constructor() {
    // 设计师交付正式 64×96 PNG 放入 public/sprites/robot/robot_sheet.png 后，开启 loadCustomRobotSheet() 即可零改动热替换
    void tryLoadCustomRobotSheet;
  }

  public resetForTile(state: ResolvedTileState): void {
    this.particles = [];
    this.inSubsurface = false;
    this.pendingWorkSlot = null;
    this.spawnPending = true;
    this.fishingRequested = false;
    this.fishingWater = null;
    this.fishingScreen = null;
    // 随机出生在地皮任意合法区域
    this.u = 0.16 + Math.random() * 0.68;
    this.v = 0.16 + Math.random() * 0.68;
    this.targetU = this.u;
    this.targetV = this.v;
    this.facing = Math.random() < 0.5 ? 1 : -1;
    this.animTime = 0;

    if (!state.isLit) {
      this.state = 'sleep';
      this.stateTimer = 99;
      return;
    }

    const target = this.pickInterestingSlot(state);
    if (target) {
      this.dispatchWorkOrder(target);
    } else {
      this.state = 'patrol';
      this.stateTimer = 2.0;
    }
  }

  /** 规划连贯潜入路径：严格受 MEDIUM_TAXONOMY.allowSubsurfaceDive 约束，且只瞄准合法水域边缘（绝不潜入岩质层！） */
  public planDiveToEdge(medium: MediumType, isSubWaterAt?: (side: 0 | 1, t: number) => boolean): void {
    if (this.inSubsurface || !MEDIUM_TAXONOMY[medium].allowSubsurfaceDive) return;
    // 在左右两个前缘寻找一个真正属于水体的入水点
    let chosenSide: 0 | 1 | null = null;
    let chosenT = 0.5;
    for (let attempt = 0; attempt < 24; attempt++) {
      const s: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
      const t = 0.18 + Math.random() * 0.64;
      if (!isSubWaterAt || isSubWaterAt(s, t)) {
        chosenSide = s;
        chosenT = t;
        break;
      }
    }
    if (chosenSide === null) return;
    this.subSide = chosenSide;
    this.subT = chosenT;
    this.targetU = this.subSide === 0 ? this.subT : 0.92;
    this.targetV = this.subSide === 0 ? 0.92 : 1 - this.subT;
    this.state = 'approachEdgeToDive';
    this.stateTimer = 8.0;
  }

  /** 仅用于允许潜水的介质强制预览或测试：固态岩层介质严格拒绝潜入！ */
  public enterSubsurface(medium: MediumType, isSubWaterAt?: (side: 0 | 1, t: number) => boolean): boolean {
    if (!MEDIUM_TAXONOMY[medium].allowSubsurfaceDive) {
      this.inSubsurface = false;
      return false;
    }
    let chosenSide: 0 | 1 = 0;
    let chosenT = 0.45;
    if (isSubWaterAt) {
      let found = false;
      for (let attempt = 0; attempt < 28; attempt++) {
        const s: 0 | 1 = attempt < 14 ? 0 : 1;
        const t = 0.18 + Math.random() * 0.64;
        if (isSubWaterAt(s, t)) {
          chosenSide = s;
          chosenT = t;
          found = true;
          break;
        }
      }
      if (!found) {
        this.inSubsurface = false;
        return false;
      }
    }
    this.inSubsurface = true;
    this.state = 'swimSubsurface';
    this.subSide = chosenSide;
    this.subT = chosenT;
    this.subDepth = 0.28 + Math.random() * 0.34;
    this.subDir = Math.random() < 0.5 ? 1 : -1;
    this.facing = this.subDir;
    this.stateTimer = 6.0 + Math.random() * 5.0;
    return true;
  }

  /** Token 增长/变化时派发施工工单：若正在水下则先平滑上浮到水面边缘，再走去工地，绝不闪现！ */
  public dispatchWorkOrder(slot: ResolvedSlot): void {
    if (this.inSubsurface) {
      this.pendingWorkSlot = slot;
      this.state = 'surfacingOut';
      this.stateTimer = 4.0;
      return;
    }
    this.pendingWorkSlot = null;
    const offU = slot.u > 0.5 ? -0.07 : 0.07;
    const offV = slot.v > 0.5 ? -0.05 : 0.05;
    const nextU = clamp(slot.u + offU, 0.1, 0.9);
    const nextV = clamp(slot.v + offV, 0.1, 0.9);
    this.targetKind = slot.role === 'hero' || slot.role === 'landmark' ? 'building' : 'plant';
    const dist = Math.hypot(nextU - this.u, nextV - this.v);
    this.targetU = nextU;
    this.targetV = nextV;
    if (dist < 0.08) {
      this.state = 'work';
      this.stateTimer = Math.max(this.stateTimer, 2.8);
      this.facing = slot.u - slot.v >= this.u - this.v ? 1 : -1;
      if (this.particles.length < 20) {
        this.particles.push({
          x: this.screenX + this.facing * 6,
          y: this.screenY - 7,
          vx: this.facing * (0.35 + Math.random() * 0.45),
          vy: -0.55 - Math.random() * 0.4,
          life: 0,
          maxLife: 0.65,
          col: this.targetKind === 'building' ? [255, 224, 108] : [132, 232, 152],
          kind: 'px',
        });
      }
      return;
    }
    this.state = 'moveToSite';
    this.stateTimer = 6.0;
  }

  public requestFishing(): void {
    this.fishingRequested = true;
  }

  public onClick(): void {
    if (this.inSubsurface || ['approachEdgeToDive', 'rocketLaunch', 'rocketLand'].includes(this.state)) return;
    this.fishingScreen = null;
    this.state = 'happy';
    this.stateTimer = 1.6;
    this.particles.push({
      x: this.screenX,
      y: this.screenY - 15,
      vx: 0,
      vy: -0.35,
      life: 0,
      maxLife: 1.25,
      col: [255, 118, 152],
      kind: 'heart',
    });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      this.particles.push({
        x: this.screenX,
        y: this.screenY - 10,
        vx: Math.cos(ang) * 0.55,
        vy: Math.sin(ang) * 0.35 - 0.3,
        life: 0,
        maxLife: 0.75,
        col: [255, 232, 122],
        kind: 'px',
      });
    }
  }

  private pickInterestingSlot(state: ResolvedTileState): ResolvedSlot | null {
    const candidates = state.activeSlots.filter((s) => s.role !== 'tuft');
    if (candidates.length === 0) return null;
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx] ?? candidates[0] ?? null;
  }

  /** 严格按 @lingyu/engine 的 MEDIUM_TAXONOMY 单一真相源推导专属生态形态 */
  public resolveBiomeForm(ctx: RobotTerrainContext): RobotBiomeForm {
    return resolveRobotFormForMedium(ctx.medium, {
      inSubsurface: this.inSubsurface,
      isWaterSurface: ctx.isWaterSurface,
    });
  }

  private pickRandomSpot(
    isInside: (u: number, v: number) => boolean,
    obstacles: ReadonlyArray<RobotObstacle> = [],
  ): { u: number; v: number } {
    for (let k = 0; k < 28; k++) {
      const u = 0.08 + Math.random() * 0.84;
      const v = 0.08 + Math.random() * 0.84;
      if (!isInside(u, v)) continue;
      if (obstacles.some((ob) => Math.hypot(u - ob.u, v - ob.v) < ob.r + 0.02)) continue;
      return { u, v };
    }
    for (let u = 0.12; u < 0.9; u += 0.08) {
      for (let v = 0.12; v < 0.9; v += 0.08) {
        if (isInside(u, v) && !obstacles.some((ob) => Math.hypot(u - ob.u, v - ob.v) < ob.r + 0.02)) return { u, v };
      }
    }
    return { u: this.u, v: this.v };
  }

  /**
   * 带切向绕行与硬碰撞推离的步进移动：
   * 遇到金字塔、房子、树干、巨石时平滑沿边缘绕过，并在步进后严格推离碰撞体，彻底杜绝穿模！
   */
  private stepWithAvoidance(
    targetU: number,
    targetV: number,
    speed: number,
    ctx: RobotTerrainContext,
  ): void {
    const obstacles = ctx.obstacles ?? [];
    const du = targetU - this.u;
    const dv = targetV - this.v;
    const dist = Math.hypot(du, dv);
    if (dist < 1e-5) return;
    let dirU = du / dist;
    let dirV = dv / dist;

    // 1. 切向绕行转向（提前 0.055 感应障碍物，并用锁定 orbitSign 避免每帧左右反复翻转抽搐！）
    let nearAnyObstacle = false;
    for (const ob of obstacles) {
      const ox = this.u - ob.u;
      const oy = this.v - ob.v;
      const od = Math.hypot(ox, oy);
      const senseR = ob.r + 0.055;
      if (od > 1e-4 && od < senseR) {
        nearAnyObstacle = true;
        const push = (senseR - od) / senseR;
        const nx = ox / od;
        const ny = oy / od;
        const tx = -ny;
        const ty = nx;
        if (this.orbitSign === 0) {
          this.orbitSign = tx * dirU + ty * dirV >= 0 ? 1 : -1;
        }
        dirU += (nx * 1.15 + tx * this.orbitSign * 1.35) * push;
        dirV += (ny * 1.15 + ty * this.orbitSign * 1.35) * push;
      }
    }
    if (!nearAnyObstacle) {
      this.orbitSign = 0;
    }

    const dLen = Math.hypot(dirU, dirV) || 1;
    dirU /= dLen;
    dirV /= dLen;

    // 对整个步进线段检测碰撞。已被新建筑覆盖时只允许逐步向外走。
    let nu = this.u;
    let nv = this.v;
    const orbit = this.orbitSign || 1;
    for (const angle of [0, orbit * 0.55, -orbit * 0.55, orbit * 1.1, -orbit * 1.1, orbit * 1.65, -orbit * 1.65, Math.PI]) {
      const offsetU = (dirU * Math.cos(angle) - dirV * Math.sin(angle)) * Math.min(speed, dist);
      const offsetV = (dirU * Math.sin(angle) + dirV * Math.cos(angle)) * Math.min(speed, dist);
      const nextU = clamp(this.u + offsetU, 0.07, 0.93);
      const nextV = clamp(this.v + offsetV, 0.07, 0.93);
      if (!ctx.isInside(nextU, nextV)) continue;
      const du = nextU - this.u;
      const dv = nextV - this.v;
      const lengthSquared = du * du + dv * dv;
      if (lengthSquared < 1e-12) continue;
      const blocked = obstacles.some((ob) => {
        const startU = this.u - ob.u;
        const startV = this.v - ob.v;
        const startDist = Math.hypot(startU, startV);
        const r = ob.r + 0.008;
        if (startDist < r) return Math.hypot(nextU - ob.u, nextV - ob.v) <= startDist;
        const t = clamp(-(startU * du + startV * dv) / lengthSquared, 0, 1);
        return Math.hypot(startU + t * du, startV + t * dv) < r;
      });
      if (blocked) continue;
      nu = nextU;
      nv = nextV;
      break;
    }

    // 3. 朝向死区 + 防抖冷却（屏幕横向位移极小时不翻转，彻底消除左右抽搐！）
    const screenDx = nu - this.u - (nv - this.v);
    if (Math.abs(screenDx) > 0.0018 && this.facingCooldown <= 0) {
      const nextFacing: 1 | -1 = screenDx >= 0 ? 1 : -1;
      if (nextFacing !== this.facing) {
        this.facing = nextFacing;
        this.facingCooldown = 0.24;
      }
    }
    this.u = nu;
    this.v = nv;
  }

  public update(
    dt: number,
    state: ResolvedTileState,
    ctx: RobotTerrainContext,
    projectSurface: (u: number, v: number) => { x: number; y: number },
    projectSubsurface: (side: 0 | 1, t: number, depthFrac: number) => { x: number; y: number },
  ): void {
    const dtSec = clamp(dt, 0, 3) / 60;
    if (this.spawnPending) {
      this.spawnPending = false;
      if (!ctx.isInside(this.u, this.v) || ctx.obstacles?.some((ob) => Math.hypot(this.u - ob.u, this.v - ob.v) < ob.r + 0.008)) {
        const spot = this.pickRandomSpot(ctx.isInside, ctx.obstacles);
        this.u = spot.u;
        this.v = spot.v;
      }
    }
    if (this.fishingRequested) {
      this.fishingRequested = false;
      if (state.isLit && !this.inSubsurface && ['coast', 'water', 'sand'].includes(ctx.medium) &&
          !['rocketLaunch', 'rocketLand', 'approachEdgeToDive'].includes(this.state)) this.planFishing(ctx);
    }
    this.animTime += dtSec;
    this.stateTimer -= dtSec;
    this.particleCd -= dtSec;
    if (this.facingCooldown > 0) this.facingCooldown = Math.max(0, this.facingCooldown - dtSec);

    // 0. 火箭发射 / 火箭着陆最高优先级动画（原地变身像素小火箭升空 & 新地皮反推降落）
    if (this.state === 'rocketLaunch' || this.state === 'rocketLand') {
      const pos = projectSurface(this.u, this.v);
      this.screenX = Math.round(pos.x);
      this.screenY = Math.round(pos.y);
      if (this.state === 'rocketLaunch') {
        // 垂直发射直冲太空（420ms）：短暂点火蓄力微震 → 强力加速垂直冲出画布顶部
        this.rocketProgress = Math.min(1, this.rocketProgress + dtSec / 0.42);
        const p = this.rocketProgress;
        if (p < 0.2) {
          this.rocketOffsetX = Math.sin(p * 160) * 1.1;
          this.rocketOffsetY = 1;
        } else {
          const f = (p - 0.2) / 0.8;
          this.rocketOffsetX = 0;
          this.rocketOffsetY = -Math.pow(f, 2.35) * 235;
        }
        if (this.particles.length < 40) {
          const rx = this.screenX + this.rocketOffsetX;
          const ry = this.screenY + this.rocketOffsetY;
          this.particles.push({
            x: rx + (Math.random() - 0.5) * 3,
            y: ry + 2,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 0.75 + Math.random() * 0.65,
            life: 0,
            maxLife: 0.48,
            col: Math.random() < 0.55 ? [255, 196, 82] : [235, 240, 248],
            kind: 'px',
          });
        }
      } else {
        // 缓慢、优雅地从高空原地垂直反推降落（~0.95 秒，SpaceX 风格柔和悬停减速触地）
        this.rocketProgress = Math.min(1, this.rocketProgress + dtSec / 0.95);
        const p = this.rocketProgress;
        const easeOut = 1 - Math.pow(1 - p, 2.8);
        this.rocketOffsetX = Math.sin(p * Math.PI * 3) * (1 - p) * 0.8;
        this.rocketOffsetY = -(1 - easeOut) * 190;
        if (this.rocketProgress < 0.92 && this.particles.length < 32) {
          this.particles.push({
            x: this.screenX + (Math.random() - 0.5) * 3,
            y: this.screenY + this.rocketOffsetY + 2,
            vx: (Math.random() - 0.5) * 0.45,
            vy: 0.5 + Math.random() * 0.4,
            life: 0,
            maxLife: 0.35,
            col: Math.random() < 0.6 ? [125, 232, 255] : [255, 214, 110],
            kind: 'px',
          });
        }
        if (this.rocketProgress >= 1) {
          this.rocketOffsetX = 0;
          this.rocketOffsetY = 0;
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            this.particles.push({
              x: this.screenX + Math.cos(ang) * 3,
              y: this.screenY,
              vx: Math.cos(ang) * 0.5,
              vy: -0.18 - Math.random() * 0.15,
              life: 0,
              maxLife: 0.48,
              col: [240, 242, 246],
              kind: 'px',
            });
          }
          this.state = 'happy';
          this.stateTimer = 0.55;
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]!;
        pt.life += dtSec;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.life >= pt.maxLife) this.particles.splice(i, 1);
      }
      return;
    }

    const allowDive = MEDIUM_TAXONOMY[state.medium].allowSubsurfaceDive && ctx.canDiveSubsurface;
    if (!allowDive && this.inSubsurface) {
      // 防御兜底：一旦切换到固态岩层/熔岩/毒沼等禁止潜游的介质，立刻强制回到地表！
      this.inSubsurface = false;
      this.state = 'patrol';
    }

    if (this.forcedMode === 'dive') {
      if (allowDive) {
        if (!this.inSubsurface) this.enterSubsurface(state.medium, ctx.isSubsurfaceWaterAt);
        if (this.inSubsurface) {
          this.state = 'swimSubsurface';
          this.stateTimer = 10;
        }
      } else {
        this.inSubsurface = false;
      }
    } else if (this.forcedMode !== null) {
      this.inSubsurface = false;
    }

    this.form = this.resolveBiomeForm(ctx);
    this.hovering =
      this.inSubsurface ||
      ctx.isWaterSurface ||
      this.form === 'magma_shield' ||
      this.form === 'swamp_hazmat' ||
      this.form === 'astral_float';

    if (this.forcedMode !== null && this.forcedMode !== 'dive') {
      // 逐个动作预览模式
      if (this.forcedMode === 1 || this.forcedMode === 2) {
        const patrolX = 0.5 + Math.sin(this.animTime * 0.9) * 0.18;
        this.facing = Math.cos(this.animTime * 0.9) >= 0 ? 1 : -1;
        this.u = patrolX;
        this.v = 0.56;
      } else if (this.forcedMode === 3 && this.particleCd <= 0) {
        this.particleCd = 0.22;
        this.particles.push({
          x: this.screenX + this.facing * 6,
          y: this.screenY - 7,
          vx: this.facing * (0.35 + Math.random() * 0.4),
          vy: -0.5 - Math.random() * 0.35,
          life: 0,
          maxLife: 0.65,
          col: [255, 224, 108],
          kind: 'px',
        });
      } else if (this.forcedMode === 4 && this.particleCd <= 0) {
        this.particleCd = 0.9;
        this.particles.push({
          x: this.screenX,
          y: this.screenY - 15,
          vx: 0,
          vy: -0.32,
          life: 0,
          maxLife: 1.1,
          col: [255, 118, 152],
          kind: 'heart',
        });
      } else if (this.forcedMode === 5 && this.particleCd <= 0) {
        this.particleCd = 1.1;
        this.particles.push({
          x: this.screenX + 4,
          y: this.screenY - 13,
          vx: 0.12,
          vy: -0.22,
          life: 0,
          maxLife: 1.3,
          col: [200, 220, 245],
          kind: 'z',
        });
      }
    } else if (!state.isLit) {
      this.inSubsurface = false;
      this.state = 'sleep';
      if (this.particleCd <= 0) {
        this.particleCd = 1.6;
        this.particles.push({
          x: this.screenX + 4,
          y: this.screenY - 13,
          vx: 0.12,
          vy: -0.22,
          life: 0,
          maxLife: 1.4,
          col: [200, 220, 245],
          kind: 'z',
        });
      }
    } else if (this.state === 'approachEdgeToDive') {
      // 连贯过渡 1：先慢慢游/走到前缘水面，到达边缘后再平滑下潜！
      const du = this.targetU - this.u;
      const dv = this.targetV - this.v;
      const dist = Math.hypot(du, dv);
      const speed = 0.14 * dtSec;
      if (this.stateTimer <= 0 && dist > 0.03) {
        this.state = 'patrol';
        this.targetU = this.u;
        this.targetV = this.v;
        this.stateTimer = 1;
      } else if (dist <= 0.03 && ctx.isSubsurfaceWaterAt(this.subSide, this.subT)) {
        this.inSubsurface = true;
        this.subDepth = 0.02;
        this.subDir = Math.random() < 0.5 ? 1 : -1;
        this.facing = this.subDir;
        this.state = 'divingIn';
        this.stateTimer = 2.0;
        // 入水水花
        for (let k = 0; k < 4; k++) {
          this.particles.push({
            x: this.screenX + (Math.random() - 0.5) * 6,
            y: this.screenY - 2,
            vx: (Math.random() - 0.5) * 0.4,
            vy: -0.45 - Math.random() * 0.25,
            life: 0,
            maxLife: 0.65,
            col: [220, 248, 255],
            kind: 'bubble',
          });
        }
      } else {
        this.stepWithAvoidance(this.targetU, this.targetV, speed, ctx);
        this.emitAmbientTrail();
      }
    } else if (this.state === 'divingIn') {
      // 连贯过渡 2：从水面 (depth=0.02) 平滑下潜到水下巡游深度
      this.subDepth = Math.min(0.45, this.subDepth + 0.22 * dtSec);
      if (this.subDepth >= 0.38 || this.stateTimer <= 0) {
        this.state = 'swimSubsurface';
        this.stateTimer = 6.0 + Math.random() * 5.0;
      }
    } else if (this.state === 'surfacingOut') {
      // 连贯过渡 3：从当前水下深度平滑上浮至水面边缘，再自然无缝走上顶面！
      this.subDepth = Math.max(0.0, this.subDepth - 0.26 * dtSec);
      if (this.particleCd <= 0) {
        this.particleCd = 0.28;
        this.particles.push({
          x: this.screenX,
          y: this.screenY - 11,
          vx: (Math.random() - 0.5) * 0.15,
          vy: -0.4,
          life: 0,
          maxLife: 0.8,
          col: [220, 248, 255],
          kind: 'bubble',
        });
      }
      if (this.subDepth <= 0.02 || this.stateTimer <= 0) {
        this.inSubsurface = false;
        // 精确无缝衔接回当前边缘对应的顶面坐标（零位移闪现！）
        this.u = this.subSide === 0 ? clamp(this.subT, 0.1, 0.9) : 0.92;
        this.v = this.subSide === 0 ? 0.92 : clamp(1 - this.subT, 0.1, 0.9);
        if (this.pendingWorkSlot) {
          const sl = this.pendingWorkSlot;
          this.pendingWorkSlot = null;
          this.dispatchWorkOrder(sl);
        } else {
          this.state = 'patrol';
          const spot = this.pickRandomSpot(ctx.isInside, ctx.obstacles);
          this.targetU = spot.u;
          this.targetV = spot.v;
          this.stateTimer = 2.6 + Math.random() * 2.4;
        }
      }
    } else if (this.inSubsurface) {
      // 在透明海水 / 冰下 / 深空星海剖面中自由潜游，并实时检测前方是否为岩质层；若两侧均受阻立刻平滑上浮，避免原地抽搐！
      const stepT = 0.08 * dtSec;
      const nextT = this.subT + this.subDir * stepT;
      const nextOk = nextT <= 0.86 && nextT >= 0.14 && ctx.isSubsurfaceWaterAt(this.subSide, nextT);
      if (!nextOk) {
        const revDir = (this.subDir * -1) as 1 | -1;
        const revT = this.subT + revDir * stepT;
        const revOk = revT <= 0.86 && revT >= 0.14 && ctx.isSubsurfaceWaterAt(this.subSide, revT);
        if (!revOk || !ctx.isSubsurfaceWaterAt(this.subSide, this.subT)) {
          this.state = 'surfacingOut';
          this.stateTimer = 2.0;
        } else {
          this.subDir = revDir;
          this.subT = revT;
        }
      } else {
        this.subT = nextT;
      }
      this.subDepth = clamp(this.subDepth + Math.sin(this.animTime * 1.6) * 0.04 * dtSec, 0.2, 0.72);
      this.facing = this.subDir;
      if (this.particleCd <= 0) {
        this.particleCd = 0.45;
        this.particles.push({
          x: this.screenX + this.facing * 2,
          y: this.screenY - 11,
          vx: (Math.random() - 0.5) * 0.15,
          vy: -0.35 - Math.random() * 0.2,
          life: 0,
          maxLife: 1.1,
          col: ctx.medium === 'starlight' ? [210, 225, 255] : [215, 248, 255],
          kind: 'bubble',
        });
      }
      if (this.stateTimer <= 0 && this.forcedMode !== 'dive') {
        // 潜游结束，平滑上浮至水面边缘，绝不闪现！
        this.state = 'surfacingOut';
        this.stateTimer = 4.0;
      }
    } else if (this.state === 'happy') {
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
        this.stateTimer = 1.2;
      }
    } else if (this.state === 'moveToFish' || this.state === 'fishing') {
      const reached = Math.hypot(this.targetU - this.u, this.targetV - this.v) < 0.025;
      if (this.stateTimer <= 0 || !this.fishingWater) {
        this.state = 'patrol';
        this.stateTimer = 1;
        this.targetU = this.u;
        this.targetV = this.v;
        this.fishingScreen = null;
      } else if (this.state === 'moveToFish' && reached) {
        this.state = 'fishing';
        this.stateTimer = 8;
        this.fishingScreen = projectSurface(this.fishingWater.u, this.fishingWater.v);
        this.facing = this.fishingScreen.x >= this.screenX ? 1 : -1;
      } else if (this.state === 'moveToFish') {
        this.stepWithAvoidance(this.targetU, this.targetV, 0.15 * dtSec, ctx);
      }
    } else if (this.state === 'moveToSite') {
      const du = this.targetU - this.u;
      const dv = this.targetV - this.v;
      const dist = Math.hypot(du, dv);
      const speed = (this.hovering || this.form === 'ice_skater' ? 0.17 : 0.13) * dtSec;
      if (dist <= 0.03 || this.stateTimer <= 0) {
        this.state = 'work';
        this.stateTimer = 3.2 + Math.random() * 2.2;
        this.stuckTimer = 0;
      } else {
        this.stepWithAvoidance(this.targetU, this.targetV, speed, ctx);
        this.emitAmbientTrail();
        // 卡顿自愈：若连续 0.45s 几乎原地踏步（如目标点落在大型奇观碰撞体内），直接就地开始施工！
        if (Math.hypot(this.u - this.stuckAnchorU, this.v - this.stuckAnchorV) < 0.008) {
          this.stuckTimer += dtSec;
          if (this.stuckTimer >= 0.45) {
            this.state = 'work';
            this.stateTimer = 2.8 + Math.random() * 1.8;
            this.stuckTimer = 0;
            this.orbitSign = 0;
          }
        } else {
          this.stuckAnchorU = this.u;
          this.stuckAnchorV = this.v;
          this.stuckTimer = 0;
        }
      }
    } else if (this.state === 'work') {
      if (this.particleCd <= 0) {
        this.particleCd = 0.24;
        const isBuild = this.targetKind === 'building';
        const workCol: RGB =
          this.form === 'magma_shield'
            ? [255, 165, 65]
            : this.form === 'ice_skater'
              ? [180, 240, 255]
              : this.form === 'swamp_hazmat'
                ? [175, 245, 120]
                : this.form === 'astral_float'
                  ? [205, 218, 255]
                  : isBuild
                    ? [255, 224, 108]
                    : [132, 232, 152];
        this.particles.push({
          x: this.screenX + this.facing * 5,
          y: this.screenY - 7,
          vx: this.facing * (0.25 + Math.random() * 0.45),
          vy: -0.45 - Math.random() * 0.4,
          life: 0,
          maxLife: 0.65,
          col: workCol,
          kind: 'px',
        });
      }
      if (this.stateTimer <= 0) {
        // 完成施工后：严格按 MEDIUM_TAXONOMY 判断是否允许潜水，绝不在岩层潜水
        if (allowDive && Math.random() < 0.26) {
          this.planDiveToEdge(ctx.medium, ctx.isSubsurfaceWaterAt);
        } else {
          this.state = 'patrol';
          this.stateTimer = 2.2 + Math.random() * 2.4;
          const spot = this.pickRandomSpot(ctx.isInside, ctx.obstacles);
          this.targetU = spot.u;
          this.targetV = spot.v;
        }
      }
    } else {
      // patrol：全域随机漫游（任何山顶、海边、沙丘、水面都可以去）
      const du = this.targetU - this.u;
      const dv = this.targetV - this.v;
      const dist = Math.hypot(du, dv);
      if (dist > 0.035) {
        const speed = (this.form === 'ice_skater' ? 0.13 : 0.1) * dtSec;
        this.stepWithAvoidance(this.targetU, this.targetV, speed, ctx);
        this.emitAmbientTrail();
        // 巡逻卡顿自愈：若连续 0.45s 被障碍物挡住无法前进，立刻重选空旷巡逻点
        if (Math.hypot(this.u - this.stuckAnchorU, this.v - this.stuckAnchorV) < 0.008) {
          this.stuckTimer += dtSec;
          if (this.stuckTimer >= 0.45) {
            const spot = this.pickRandomSpot(ctx.isInside, ctx.obstacles);
            this.targetU = spot.u;
            this.targetV = spot.v;
            this.stuckTimer = 0;
            this.orbitSign = 0;
          }
        } else {
          this.stuckAnchorU = this.u;
          this.stuckAnchorV = this.v;
          this.stuckTimer = 0;
        }
      } else if (this.stateTimer > 1.0) {
        // 到达巡逻点后仅短暂停顿 0.8~1.0 秒东张西望，随即继续干活或漫游，不呆立发愣
        this.stateTimer = 0.9;
      }
      if (this.stateTimer <= 0) {
        if (allowDive && Math.random() < 0.24) {
          this.planDiveToEdge(ctx.medium, ctx.isSubsurfaceWaterAt);
        } else {
          const slot = this.pickInterestingSlot(state);
          if (slot && Math.random() < 0.62) {
            this.dispatchWorkOrder(slot);
          } else {
            const spot = this.pickRandomSpot(ctx.isInside, ctx.obstacles);
            this.targetU = spot.u;
            this.targetV = spot.v;
            this.stateTimer = 2.4 + Math.random() * 2.6;
          }
        }
      }
    }

    let pos = projectSurface(this.u, this.v);
    if (this.inSubsurface) {
      const underwater = projectSubsurface(this.subSide, this.subT, this.subDepth);
      const front = 0.92;
      const edge = projectSurface(this.subSide === 0 ? this.subT : front, this.subSide === 0 ? front : 1 - this.subT);
      const blend = clamp(this.subDepth / 0.18, 0, 1);
      pos = { x: edge.x + (underwater.x - edge.x) * blend, y: edge.y + (underwater.y - edge.y) * blend };
    }
    this.screenX = Math.round(pos.x);
    this.screenY = Math.round(pos.y);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dtSec;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'px') p.vy += 0.035 * dt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }
  }

  /** 各生态专属移动尾迹（水花 / 冰晶 / 沙尘 / 毒泡 / 星尘 / 熔岩火星） */
  private emitAmbientTrail(): void {
    if (this.particleCd > 0) return;
    if (this.form === 'swimmer') {
      this.particleCd = 0.35;
      this.particles.push({ x: this.screenX - this.facing * 4, y: this.screenY - 1, vx: -this.facing * 0.15, vy: -0.05, life: 0, maxLife: 0.6, col: [230, 250, 255], kind: 'px' });
    } else if (this.form === 'ice_skater') {
      this.particleCd = 0.28;
      this.particles.push({ x: this.screenX - this.facing * 3, y: this.screenY - 1, vx: -this.facing * 0.2, vy: -0.18, life: 0, maxLife: 0.55, col: [215, 245, 255], kind: 'px' });
    } else if (this.form === 'desert_rover') {
      this.particleCd = 0.32;
      this.particles.push({ x: this.screenX - this.facing * 3, y: this.screenY - 1, vx: -this.facing * 0.18, vy: -0.15, life: 0, maxLife: 0.5, col: [230, 198, 145], kind: 'px' });
    } else if (this.form === 'magma_shield') {
      this.particleCd = 0.26;
      this.particles.push({ x: this.screenX, y: this.screenY - 1, vx: (Math.random() - 0.5) * 0.2, vy: 0.12, life: 0, maxLife: 0.45, col: [255, 145, 55], kind: 'px' });
    } else if (this.form === 'swamp_hazmat') {
      this.particleCd = 0.4;
      this.particles.push({ x: this.screenX - this.facing * 2, y: this.screenY - 2, vx: 0, vy: -0.25, life: 0, maxLife: 0.8, col: [175, 240, 110], kind: 'bubble' });
    } else if (this.form === 'astral_float') {
      this.particleCd = 0.24;
      this.particles.push({ x: this.screenX - this.facing * 3, y: this.screenY - 6, vx: -this.facing * 0.1, vy: -0.08, life: 0, maxLife: 0.75, col: [205, 222, 255], kind: 'px' });
    }
  }

  private planFishing(ctx: RobotTerrainContext): void {
    if (!ctx.isWaterAt) return;
    let best = Infinity;
    for (let u = 0.12; u < 0.88; u += 0.06) {
      for (let v = 0.12; v < 0.88; v += 0.06) {
        const distance = Math.hypot(this.u - u, this.v - v);
        if (distance >= best || !ctx.isInside(u, v) || ctx.isWaterAt(u, v) ||
            ctx.obstacles?.some((ob) => Math.hypot(u - ob.u, v - ob.v) < ob.r + 0.035)) continue;
        for (const [du, dv] of [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]] as const) {
          if (!ctx.isInside(u + du, v + dv) || !ctx.isWaterAt(u + du, v + dv)) continue;
          best = distance;
          this.fishingWater = { u: u + du, v: v + dv };
          this.targetU = u;
          this.targetV = v;
          this.state = 'moveToFish';
          this.stateTimer = 12;
          this.fishingScreen = null;
          break;
        }
      }
    }
  }

  public getAnimRow(): RobotAnimRow {
    if (this.forcedMode === 'dive') return 2;
    if (this.forcedMode !== null) return this.forcedMode;
    if (this.state === 'sleep') return 5;
    if (this.state === 'happy') return 4;
    if (this.state === 'work') return 3;
    if (this.hovering) return 2;
    if (this.state === 'moveToSite' || Math.hypot(this.targetU - this.u, this.targetV - this.v) > 0.03) return 1;
    return 0;
  }

  public draw(
    frameBuf: Uint32Array,
    w: number,
    h: number,
    ambTone: (c: RGB) => RGB,
    isNight: boolean,
  ): void {
    if (this.state === 'fishing' && this.fishingScreen) {
      const x0 = this.screenX + this.facing * 5;
      const y0 = this.screenY - 5;
      const x1 = this.fishingScreen.x;
      const y1 = this.fishingScreen.y + Math.sin(this.animTime * 4);
      const rodX = x0 + this.facing * 8;
      const rodY = y0 - 7;
      for (const [ax, ay, bx, by, ink] of [[x0, y0, rodX, rodY, '#eacb82'], [rodX, rodY, x1, y1, '#d9e9e8']] as const) {
        const count = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1));
        const color = pack(hex(ink));
        for (let i = 0; i <= count; i++) {
          const x = Math.round(ax + (bx - ax) * i / count);
          const y = Math.round(ay + (by - ay) * i / count);
          if (x >= 0 && x < w && y >= 0 && y < h) frameBuf[y * w + x] = color;
        }
      }
      const x = Math.round(x1);
      const y = Math.round(y1);
      if (x >= 0 && x < w && y >= 0 && y < h) frameBuf[y * w + x] = pack(hex('#ff9469'));
    }
    // 火箭发射/着陆专属绘制：小机器人本体收拢变身为带舷窗双眼与喷射尾焰的像素火箭！
    if (this.state === 'rocketLaunch' || this.state === 'rocketLand') {
      const rx = Math.round(this.screenX + this.rocketOffsetX);
      const ry = Math.round(this.screenY + this.rocketOffsetY);
      const altFade = clamp(1 - Math.abs(this.rocketOffsetY) / 110, 0.08, 0.36);
      const shadowRad = Math.max(1, Math.round(3 * (altFade / 0.36)));
      for (let dx = -shadowRad; dx <= shadowRad; dx++) {
        const sx = this.screenX + dx;
        const sy = this.screenY + 1;
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          blendPixel(frameBuf, sy * w + sx, [16, 20, 28], altFade);
        }
      }
      const putR = (ox: number, oy: number, col: RGB, emissive = false) => {
        const px = rx + ox;
        const py = ry + oy;
        if (px >= 0 && px < w && py >= 0 && py < h) {
          frameBuf[py * w + px] = pack(emissive ? col : ambTone(col));
        }
      };
      paintRobotRocket(putR, this.animTime, this.state === 'rocketLand');
      // 绘制尾焰烟尘粒子
      for (const p of this.particles) {
        const a = clamp(1 - p.life / p.maxLife, 0, 1);
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        if (px >= 0 && px < w && py >= 0 && py < h) blendPixel(frameBuf, py * w + px, p.col, a);
      }
      return;
    }

    const sheet = customSheet ?? PROCEDURAL_SHEET;
    const row = this.getAnimRow();
    const fps = row === 5 ? 2 : row === 0 ? 4 : row === 4 ? 6 : 8;
    const frameIdx = Math.floor(Math.max(0, this.animTime) * fps) % ROBOT_COLS;
    const pixels = sheet[row]?.[frameIdx] ?? PROCEDURAL_SHEET[0]![0]!;

    // 脚底投影（水下潜游时不画硬地投影）
    if (!this.inSubsurface) {
      const shadowY = this.screenY + 1;
      for (let dx = -3; dx <= 3; dx++) {
        const sx = this.screenX + dx;
        if (sx >= 0 && sx < w && shadowY >= 0 && shadowY < h) {
          blendPixel(frameBuf, shadowY * w + sx, [16, 20, 28], this.hovering ? 0.18 : 0.34);
        }
      }
    }

    // 绘制 16×16 基础小机器人
    for (const p of pixels) {
      const px = this.screenX + p.x * this.facing;
      const py = this.screenY + p.y;
      if (px < 0 || px >= w || py < 0 || py >= h) continue;
      const col = p.emissive ? p.c : ambTone(p.c);
      frameBuf[py * w + px] = pack(col);
      if (isNight && p.emissive) {
        if (px + 1 < w) blendPixel(frameBuf, py * w + px + 1, p.c, 0.22);
        if (px - 1 >= 0) blendPixel(frameBuf, py * w + px - 1, p.c, 0.22);
      }
    }

    // 叠加 8 种生态专属形态装扮（无论用占位图还是设计师正式图都能自然贴合！）
    this.drawBiomeOverlay(frameBuf, w, h, ambTone);

    // 绘制粒子
    for (const p of this.particles) {
      const a = clamp(1 - p.life / p.maxLife, 0, 1);
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (p.kind === 'heart') {
        const pts = [[-1, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]] as const;
        for (const [dx, dy] of pts) {
          const x = px + dx, y = py + dy;
          if (x >= 0 && x < w && y >= 0 && y < h) blendPixel(frameBuf, y * w + x, p.col, a);
        }
      } else if (p.kind === 'z') {
        const pts = [[-1, -1], [0, -1], [1, -1], [0, 0], [-1, 1], [0, 1], [1, 1]] as const;
        for (const [dx, dy] of pts) {
          const x = px + dx, y = py + dy;
          if (x >= 0 && x < w && y >= 0 && y < h) blendPixel(frameBuf, y * w + x, p.col, a * 0.85);
        }
      } else if (p.kind === 'bubble') {
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) {
          const x = px + dx, y = py + dy;
          if (x >= 0 && x < w && y >= 0 && y < h) blendPixel(frameBuf, y * w + x, p.col, a * 0.8);
        }
      } else if (px >= 0 && px < w && py >= 0 && py < h) {
        blendPixel(frameBuf, py * w + px, mix(p.col, [255, 255, 255], 0.25), a);
      }
    }
  }

  private drawBiomeOverlay(frameBuf: Uint32Array, w: number, h: number, ambTone: (c: RGB) => RGB): void {
    const put = (ox: number, oy: number, c: RGB, alpha = 1, emissive = false) => {
      const px = this.screenX + ox * this.facing;
      const py = this.screenY + oy;
      if (px < 0 || px >= w || py < 0 || py >= h) return;
      const col = emissive ? c : ambTone(c);
      if (alpha >= 0.99) frameBuf[py * w + px] = pack(col);
      else blendPixel(frameBuf, py * w + px, col, alpha);
    };

    if (this.form === 'gardener') {
      // 头顶两片小嫩芽
      put(-1, -14, hex('#7ed957'));
      put(1, -14, hex('#5cb844'));
    } else if (this.form === 'beach_walker') {
      // 沙滩草帽
      for (let dx = -4; dx <= 4; dx++) put(dx, -12, hex('#ecd08b'));
      for (let dx = -2; dx <= 2; dx++) put(dx, -13, hex('#d9b061'));
      put(0, -12, hex('#e85d5d'));
    } else if (this.form === 'swimmer') {
      // 红白相间救生浮圈 + 水面涟漪
      for (let dx = -4; dx <= 4; dx++) {
        put(dx, -3, Math.abs(dx) % 2 === 0 ? hex('#ff6b6b') : [255, 255, 255]);
      }
      const rip = Math.sin(this.animTime * 5) > 0 ? 5 : 4;
      put(-rip, -1, [225, 248, 255], 0.75, true);
      put(rip, -1, [225, 248, 255], 0.75, true);
    } else if (this.form === 'diver') {
      // 透明潜水玻璃头盔罩 + 探照光束
      for (let dx = -4; dx <= 4; dx++) {
        put(dx, -13, [195, 242, 255], 0.55, true);
        put(dx, -6, [195, 242, 255], 0.45, true);
      }
      for (let dy = -12; dy <= -7; dy++) {
        put(-4, dy, [195, 242, 255], 0.55, true);
        put(4, dy, [195, 242, 255], 0.55, true);
      }
      // 迷你探照光
      for (let len = 5; len <= 10; len++) {
        put(len, -9, [255, 245, 175], (1 - (len - 4) / 7) * 0.45, true);
        put(len, -8, [255, 245, 175], (1 - (len - 4) / 7) * 0.35, true);
      }
    } else if (this.form === 'magma_shield') {
      // 熔岩橙金耐热护盾环 + 底部喷射焰流
      const pulse = 0.55 + 0.35 * Math.sin(this.animTime * 8);
      for (let dx = -4; dx <= 4; dx++) put(dx, -2, [255, 130, 45], pulse, true);
      put(-5, -6, [255, 185, 80], pulse * 0.7, true);
      put(5, -6, [255, 185, 80], pulse * 0.7, true);
      put(0, -1, [255, 232, 120], 0.9, true);
    } else if (this.form === 'desert_rover') {
      // 防风沙琥珀护目镜 + 底部沙地履带
      put(0, -10, hex('#ffb74d'), 0.95, true);
      put(2, -10, hex('#ffb74d'), 0.95, true);
      for (let dx = -3; dx <= 3; dx++) put(dx, 0, hex('#5a4a3a'));
    } else if (this.form === 'swamp_hazmat') {
      // 荧光绿防毒滤镜 + 紫色沼泽气垫
      put(0, -10, hex('#9dff57'), 0.9, true);
      put(2, -10, hex('#9dff57'), 0.9, true);
      for (let dx = -4; dx <= 4; dx++) put(dx, -1, hex('#c07cff'), 0.75, true);
    } else if (this.form === 'ice_skater') {
      // 暖红耳罩 + 冰蓝色滑冰刀
      put(-3, -10, hex('#ff6b6b'));
      put(3, -10, hex('#ff6b6b'));
      for (let dx = -2; dx <= 2; dx++) put(dx, -13, hex('#ff6b6b'));
      put(-2, 0, [215, 248, 255], 0.95, true);
      put(2, 0, [215, 248, 255], 0.95, true);
    } else if (this.form === 'astral_float') {
      // 环绕旋转迷你星环
      const a = this.animTime * 3.5;
      const rx = Math.round(Math.cos(a) * 5);
      const ry = Math.round(Math.sin(a) * 2) - 7;
      put(rx, ry, [255, 240, 170], 0.95, true);
      put(-rx, -14 - ry, [175, 205, 255], 0.9, true);
      for (let dx = -4; dx <= 4; dx++) put(dx, -2, [165, 195, 255], 0.45, true);
    }
  }
}
