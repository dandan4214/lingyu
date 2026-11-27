import { clamp, type MediumType, type ResolvedSlot, type ResolvedTileState } from '@lingyu/engine';
import { blendPixel, hex, mix, pack, type RGB } from './palettes.ts';

export type RobotState = 'sleep' | 'patrol' | 'moveToSite' | 'work' | 'happy';
export type RobotAnimRow = 0 | 1 | 2 | 3 | 4 | 5; // 0:idle 1:walk 2:hover 3:work 4:happy 5:sleep

export interface RobotParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  col: RGB;
  kind: 'px' | 'heart' | 'z';
}

export interface RobotFramePixel {
  x: number; // -8..7 relative to anchor (8, 15)
  y: number; // -15..0 relative to anchor (8, 15)
  c: RGB;
  emissive: boolean;
}

export const ROBOT_CELL = 16;
export const ROBOT_COLS = 4;
export const ROBOT_ROWS = 6;

/**
 * 16×16 像素小机器人占位帧生成器（严格对齐《companion_robot_spec.md》6行×4列规格）
 * 设计师交付 64×96px 的 public/sprites/robot/robot_sheet.png 后会自动无感替换！
 */
function buildProceduralRobotSheet(): RobotFramePixel[][][] {
  const bodyL = hex('#f2efe8'); // 暖白陶瓷亮面
  const bodyM = hex('#d7d6d2'); // 暖白陶瓷中调
  const bodyD = hex('#9ea4b0'); // 钛灰暗面
  const visor = hex('#1d2436'); // 深靛蓝眼屏
  const eyeGlow = hex('#7ef3ff'); // 亮青色电子眼（自发光）
  const eyeHappy = hex('#ffe066'); // 开心暖黄眼（自发光）
  const accent = hex('#f28549'); // 珊瑚橘天线/小围巾
  const beacon = hex('#ffe47a'); // 天线顶灯（自发光）
  const legCol = hex('#4b5263'); // 小短腿/底盘
  const hoverC = hex('#8ae6ff'); // 水面/岩浆悬浮光环（自发光）
  const toolCol = hex('#ffd166'); // 迷你建造工具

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

      // 身体上下呼吸 / 悬浮 / 跳跃偏移
      const bobY = isSleep
        ? 2
        : isHappy
          ? fi === 0 ? -2 : 0
          : isHover
            ? (fi === 1 || fi === 2 ? -2 : -1)
            : isWalk
              ? (fi % 2 === 0 ? 0 : -1)
              : fi === 2 ? 1 : 0;

      // 1. 天线（顶部轻微左右摇摆）
      const antX = 8 + (isWalk || isWork ? (fi % 2 === 0 ? 0 : -1) : fi === 1 ? 1 : 0);
      if (!isSleep) {
        put(antX, 2 + bobY, bodyD);
        put(antX, 1 + bobY, fi % 2 === 0 ? beacon : accent, fi % 2 === 0);
      } else {
        put(9, 4 + bobY, bodyD);
      }

      // 2. 圆角方头（x: 5..11, y: 3..8）
      for (let y = 3; y <= 8; y++) {
        for (let x = 5; x <= 11; x++) {
          if ((y === 3 || y === 8) && (x === 5 || x === 11)) continue;
          const c = x <= 7 && y <= 5 ? bodyL : x >= 10 || y === 8 ? bodyD : bodyM;
          put(x, y + bobY, c);
        }
      }

      // 3. 眼屏（偏右 3/4 侧面朝向，x: 6..11, y: 4..7）
      for (let y = 4; y <= 7; y++) {
        for (let x = 7; x <= 11; x++) {
          put(x, y + bobY, visor);
        }
      }

      // 眼屏表情（自发光）
      if (isSleep) {
        put(8, 6 + bobY, bodyD, false);
        put(10, 6 + bobY, bodyD, false);
      } else if (isHappy) {
        // 弯弯笑眼 ^ ^
        put(8, 5 + bobY, eyeHappy, true);
        put(10, 5 + bobY, eyeHappy, true);
        put(7, 6 + bobY, eyeHappy, true);
        put(11, 6 + bobY, eyeHappy, true);
      } else if (row === 0 && fi === 3) {
        // 待机眨眼
        put(8, 6 + bobY, eyeGlow, true);
        put(10, 6 + bobY, eyeGlow, true);
      } else {
        // 炯炯有神双像素眼
        put(8, 5 + bobY, eyeGlow, true);
        put(8, 6 + bobY, eyeGlow, true);
        put(10, 5 + bobY, eyeGlow, true);
        put(10, 6 + bobY, eyeGlow, true);
      }

      // 4. 珊瑚橘小围巾 / 领口点缀（y: 9）
      for (let x = 6; x <= 10; x++) put(x, 9 + bobY, accent);

      // 5. 紧凑小机身 + 背后小工具包（x: 6..10, y: 10..12）
      for (let y = 10; y <= 12; y++) {
        for (let x = 6; x <= 10; x++) {
          put(x, y + bobY, x <= 7 ? bodyL : x === 10 ? bodyD : bodyM);
        }
      }
      // 小背包
      put(5, 10 + bobY, accent);
      put(5, 11 + bobY, bodyD);

      // 6. 小手臂与工作工具（大幅度挥锤/光束摆动，施工动作一眼可见！）
      if (isWork) {
        if (fi === 0) {
          // 蓄力举锤高高抬起
          put(11, 8 + bobY, bodyD);
          put(12, 6 + bobY, toolCol, true);
          put(12, 7 + bobY, toolCol, true);
          put(11, 5 + bobY, beacon, true);
          put(13, 5 + bobY, beacon, true);
        } else if (fi === 1) {
          // 向前挥下敲击
          put(11, 9 + bobY, bodyD);
          put(12, 9 + bobY, toolCol, true);
          put(13, 8 + bobY, toolCol, true);
          put(14, 8 + bobY, beacon, true);
          put(14, 9 + bobY, accent, true);
        } else if (fi === 2) {
          // 敲击瞬间迸发火花！
          put(11, 10 + bobY, bodyD);
          put(12, 11 + bobY, toolCol, true);
          put(13, 10 + bobY, beacon, true);
          put(14, 9 + bobY, beacon, true);
          put(14, 11 + bobY, eyeGlow, true);
          put(15, 10 + bobY, beacon, true);
        } else {
          // 回弹准备下一锤
          put(11, 9 + bobY, bodyD);
          put(12, 8 + bobY, toolCol, true);
          put(13, 7 + bobY, toolCol, true);
        }
      } else if (isHappy) {
        // 双手高举欢呼
        put(4, 7 + bobY, bodyL);
        put(5, 8 + bobY, bodyL);
        put(11, 8 + bobY, bodyL);
        put(12, 7 + bobY, bodyL);
      } else {
        put(11, 10 + bobY, bodyD);
      }

      // 7. 脚部 / 水上悬浮光环
      if (isHover) {
        // 收起双脚，底部亮起反重力气垫光环
        const ringW = fi % 2 === 0 ? 3 : 2;
        for (let dx = -ringW; dx <= ringW; dx++) {
          put(8 + dx, 14, hoverC, true);
        }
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

// 可选：当设计师交付 public/sprites/robot/robot_sheet.png 时自动热加载覆盖占位帧
let customSheet: RobotFramePixel[][][] | null = null;
let customSheetTried = false;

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
            // 高亮纯色像素默认视为夜晚自发光（也可后续扩展独立 emissive PNG）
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
  img.onerror = () => {
    // 设计师正式图尚未放入 public/sprites/robot/robot_sheet.png，静默使用内置 16×16 占位精灵
  };
  img.src = '/sprites/robot/robot_sheet.png';
}

export class CompanionRobot {
  public u = 0.5;
  public v = 0.55;
  public facing: 1 | -1 = 1;
  public state: RobotState = 'patrol';
  /** 调试/动作预览锁：非 null 时强制锁定展示指定动画行（0~5）并播放对应粒子 */
  public forcedRow: RobotAnimRow | null = null;
  public hovering = false;
  public screenX = 0;
  public screenY = 0;

  private targetU = 0.5;
  private targetV = 0.55;
  private targetKind: 'building' | 'plant' | 'roam' = 'roam';
  private stateTimer = 0;
  private animTime = 0;
  private particleCd = 0;
  public particles: RobotParticle[] = [];

  constructor() {
    tryLoadCustomRobotSheet();
  }

  public resetForTile(state: ResolvedTileState): void {
    this.particles = [];
    this.u = 0.48;
    this.v = 0.58;
    this.facing = 1;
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

  /** Token 增长/变化时立刻派发施工工单：若已在目标旁则持续挥锤迸发火花，不打断动作！ */
  public dispatchWorkOrder(slot: ResolvedSlot): void {
    const offU = slot.u > 0.5 ? -0.07 : 0.07;
    const offV = slot.v > 0.5 ? -0.05 : 0.05;
    const nextU = clamp(slot.u + offU, 0.14, 0.86);
    const nextV = clamp(slot.v + offV, 0.14, 0.86);
    this.targetKind = slot.role === 'hero' || slot.role === 'landmark' ? 'building' : 'plant';
    const dist = Math.hypot(nextU - this.u, nextV - this.v);
    this.targetU = nextU;
    this.targetV = nextV;
    if (dist < 0.08) {
      // 已经在目标地标旁：立刻进入/延长施工挥锤状态并迸发一簇火花！
      this.state = 'work';
      this.stateTimer = Math.max(this.stateTimer, 2.8);
      this.facing = slot.u - slot.v >= this.u - this.v ? 1 : -1;
      if (this.particles.length < 18) {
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

  /** 用户直接点击小机器人时的可爱互动反馈 */
  public onClick(): void {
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
    // 优先挑选主地标/建筑，其余随机巡检
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx] ?? candidates[0] ?? null;
  }

  public update(
    dt: number,
    state: ResolvedTileState,
    isWaterOrHazard: (u: number, v: number, medium: MediumType) => boolean,
    projectPos: (u: number, v: number) => { x: number; y: number },
  ): void {
    const dtSec = dt / 60;
    this.animTime += dtSec;
    this.stateTimer -= dtSec;
    this.particleCd -= dtSec;

    this.hovering = isWaterOrHazard(this.u, this.v, state.medium);

    if (this.forcedRow !== null) {
      // 逐个动作预览模式：原地循环演示该动作并定时发射对应粒子
      if (this.forcedRow === 1 || this.forcedRow === 2) {
        // 小跑/悬浮演示时缓慢来回小幅巡游，方便观察步态与转向
        const patrolX = 0.5 + Math.sin(this.animTime * 0.9) * 0.16;
        this.facing = Math.cos(this.animTime * 0.9) >= 0 ? 1 : -1;
        this.u = patrolX;
        this.v = 0.56;
      } else if (this.forcedRow === 3 && this.particleCd <= 0) {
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
      } else if (this.forcedRow === 4 && this.particleCd <= 0) {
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
      } else if (this.forcedRow === 5 && this.particleCd <= 0) {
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
    } else if (this.state === 'happy') {
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
        this.stateTimer = 1.2;
      }
    } else if (this.state === 'moveToSite') {
      const du = this.targetU - this.u;
      const dv = this.targetV - this.v;
      const dist = Math.hypot(du, dv);
      const speed = (this.hovering ? 0.16 : 0.13) * dtSec;
      if (dist <= 0.025 || this.stateTimer <= 0) {
        this.state = 'work';
        this.stateTimer = 3.2 + Math.random() * 2.2;
      } else {
        this.u = clamp(this.u + (du / dist) * speed, 0.12, 0.88);
        this.v = clamp(this.v + (dv / dist) * speed, 0.12, 0.88);
        // 根据等距屏幕横坐标方向决定朝向
        this.facing = du - dv >= 0 ? 1 : -1;
      }
    } else if (this.state === 'work') {
      if (this.particleCd <= 0) {
        this.particleCd = 0.24;
        const isBuild = this.targetKind === 'building';
        this.particles.push({
          x: this.screenX + this.facing * 5,
          y: this.screenY - 7,
          vx: this.facing * (0.25 + Math.random() * 0.45),
          vy: -0.45 - Math.random() * 0.4,
          life: 0,
          maxLife: 0.65,
          col: isBuild ? [255, 224, 108] : [132, 232, 152],
          kind: 'px',
        });
      }
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
        this.stateTimer = 2.0 + Math.random() * 2.0;
        this.targetU = 0.18 + Math.random() * 0.64;
        this.targetV = 0.18 + Math.random() * 0.64;
      }
    } else {
      // patrol：巡逻漫步，偶尔自动挑选新目标去照料/建造
      const du = this.targetU - this.u;
      const dv = this.targetV - this.v;
      const dist = Math.hypot(du, dv);
      if (dist > 0.03) {
        const speed = 0.085 * dtSec;
        this.u = clamp(this.u + (du / dist) * speed, 0.14, 0.86);
        this.v = clamp(this.v + (dv / dist) * speed, 0.14, 0.86);
        this.facing = du - dv >= 0 ? 1 : -1;
      }
      if (this.stateTimer <= 0) {
        const slot = this.pickInterestingSlot(state);
        if (slot && Math.random() < 0.72) {
          this.dispatchWorkOrder(slot);
        } else {
          this.targetU = 0.18 + Math.random() * 0.64;
          this.targetV = 0.18 + Math.random() * 0.64;
          this.stateTimer = 2.5 + Math.random() * 2.5;
        }
      }
    }

    const pos = projectPos(this.u, this.v);
    this.screenX = Math.round(pos.x);
    this.screenY = Math.round(pos.y);

    // 更新机器人专属粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dtSec;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'px') p.vy += 0.035 * dt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }
  }

  public getAnimRow(): RobotAnimRow {
    if (this.forcedRow !== null) return this.forcedRow;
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
    const sheet = customSheet ?? PROCEDURAL_SHEET;
    const row = this.getAnimRow();
    const fps = row === 5 ? 2 : row === 0 ? 4 : row === 4 ? 6 : 8;
    const frameIdx = Math.floor(this.animTime * fps) % ROBOT_COLS;
    const pixels = sheet[row]?.[frameIdx] ?? PROCEDURAL_SHEET[0]![0]!;

    // 脚底柔和投影
    const shadowY = this.screenY + 1;
    for (let dx = -3; dx <= 3; dx++) {
      const sx = this.screenX + dx;
      if (sx >= 0 && sx < w && shadowY >= 0 && shadowY < h) {
        blendPixel(frameBuf, shadowY * w + sx, [16, 20, 28], this.hovering ? 0.2 : 0.34);
      }
    }

    // 绘制 16×16 精灵（按 facing 水平镜像；夜晚自发光像素不被压暗）
    for (const p of pixels) {
      const px = this.screenX + p.x * this.facing;
      const py = this.screenY + p.y;
      if (px < 0 || px >= w || py < 0 || py >= h) continue;
      const col = p.emissive ? p.c : ambTone(p.c);
      frameBuf[py * w + px] = pack(col);
      if (isNight && p.emissive) {
        // 深夜时眼屏与天线灯散发出轻微暖/青光晕
        if (px + 1 < w) blendPixel(frameBuf, py * w + px + 1, p.c, 0.22);
        if (px - 1 >= 0) blendPixel(frameBuf, py * w + px - 1, p.c, 0.22);
      }
    }

    // 绘制火花/生长水珠/爱心/zZ 粒子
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
      } else if (px >= 0 && px < w && py >= 0 && py < h) {
        blendPixel(frameBuf, py * w + px, mix(p.col, [255, 255, 255], 0.25), a);
      }
    }
  }
}
