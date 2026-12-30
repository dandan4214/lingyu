import {
  drawPixelHeart2D,
  drawPixelSparkle2D,
  drawRobotPeekCling2D,
  type RobotAnimRow,
} from './companionRobot';

export type RobotCelebrationKind = 'step' | 'love';

export interface RobotCelebrationBurst {
  seq: number;
  kind: RobotCelebrationKind;
}

/** 纯 Canvas 整数像素小爱心（0 系统 Emoji） */
export const drawPixelHeart = drawPixelHeart2D;

/** 纯 Canvas 整数像素四角星芒 */
export const drawPixelSparkle = drawPixelSparkle2D;

/**
 * 计算并绘制小机器人完成一步后的欢快跳动 + 头顶像素爱心/星芒正反馈：
 * - kind === 'step'（~1.2s）：单次轻快小跳 + 1 颗像素星芒/小爱心
 * - kind === 'love'（~1.6s）：开心连跳挥手 + 3 颗粉红像素小爱心 + 暖金星尘
 * 返回当前帧应叠加的额外垂直跳跃高度（像素）与建议动作行。
 */
export function computeRobotCelebrationMotion(
  ageSec: number,
  kind: RobotCelebrationKind,
): { active: boolean; extraLiftY: number; overrideRow: RobotAnimRow | null; overrideFrame: number } {
  const duration = kind === 'love' ? 1.65 : 1.2;
  if (ageSec < 0 || ageSec > duration) {
    return { active: false, extraLiftY: 0, overrideRow: null, overrideFrame: 0 };
  }
  if (kind === 'step') {
    const jumpPhase = Math.min(1, ageSec / 0.52);
    const extraLiftY = ageSec <= 0.52 ? Math.round(Math.sin(jumpPhase * Math.PI) * 11) : 0;
    return {
      active: true,
      extraLiftY,
      overrideRow: 4,
      overrideFrame: Math.floor(ageSec * 8) % 2,
    };
  }
  // love: 连续两次欢快小跳
  let extraLiftY = 0;
  if (ageSec < 0.45) {
    extraLiftY = Math.round(Math.sin((ageSec / 0.45) * Math.PI) * 13);
  } else if (ageSec >= 0.52 && ageSec < 0.98) {
    extraLiftY = Math.round(Math.sin(((ageSec - 0.52) / 0.46) * Math.PI) * 10);
  }
  return {
    active: true,
    extraLiftY,
    overrideRow: 4,
    overrideFrame: Math.floor(ageSec * 9) % 2,
  };
}

export function drawRobotCelebrationParticles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  ageSec: number,
  kind: RobotCelebrationKind,
  px = 2,
): void {
  const duration = kind === 'love' ? 1.65 : 1.2;
  if (ageSec < 0 || ageSec > duration) return;

  if (kind === 'step') {
    const p = ageSec / duration;
    const fade = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
    drawPixelHeart(ctx, cx + Math.round(Math.sin(p * 5) * 4), headY - Math.round(p * 18), px, fade);
    drawPixelSparkle(ctx, cx - Math.round(14 + p * 8), headY + 4 - Math.round(p * 12), Math.max(1, px - 1), '#ffdf7e', fade);
    drawPixelSparkle(ctx, cx + Math.round(14 + p * 7), headY + 2 - Math.round(p * 14), Math.max(1, px - 1), '#7ef3ff', fade);
    return;
  }

  // love: 3 颗错峰飘起的像素小爱心 + 4 颗暖金星尘
  const hearts = [
    { delay: 0, dx: -10, drift: -6, speed: 22 },
    { delay: 0.16, dx: 9, drift: 7, speed: 20 },
    { delay: 0.34, dx: 0, drift: -3, speed: 24 },
  ];
  for (const h of hearts) {
    const local = ageSec - h.delay;
    if (local < 0 || local > 1.2) continue;
    const t = local / 1.2;
    const alpha = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.82);
    const hx = cx + h.dx + Math.round(Math.sin(t * 4.5) * 3 + h.drift * t);
    const hy = headY - Math.round(t * h.speed);
    drawPixelHeart(ctx, hx, hy, px, alpha);
  }

  const sparkles = [
    { ang: -2.4, r0: 14, r1: 28, color: '#ffdf7e' },
    { ang: -0.7, r0: 14, r1: 28, color: '#ffdf7e' },
    { ang: -1.9, r0: 16, r1: 32, color: '#7ef3ff' },
    { ang: -1.2, r0: 16, r1: 30, color: '#fff4c2' },
  ];
  const sp = Math.min(1, ageSec / 1.1);
  const sAlpha = Math.max(0, 1 - sp);
  for (const s of sparkles) {
    const dist = s.r0 + (s.r1 - s.r0) * sp;
    drawPixelSparkle(
      ctx,
      cx + Math.round(Math.cos(s.ang) * dist),
      headY + 6 + Math.round(Math.sin(s.ang) * dist * 0.7),
      Math.max(1, px - 1),
      s.color,
      sAlpha,
    );
  }
}

/**
 * 绘制「双手扒着屏幕右边缘探出头」的像素小机器人（复用 companionRobot.drawRobotPeekCling2D）。
 */
export function drawPeekingRightEdgeRobot(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number,
  hovered: boolean,
  reducedMotion: boolean,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;

  const scale = 3;
  const edgeX = width - scale * 2;
  const centerY = Math.round(height * 0.62);
  drawRobotPeekCling2D(ctx, 'right', edgeX, centerY, scale, elapsedSec, {
    hovered,
    reducedMotion,
    outlineColor: '#090e1c',
    emissiveGlow: true,
  });

  if (hovered) {
    const floatY = reducedMotion ? 0 : Math.round(Math.sin(elapsedSec * 5) * 2);
    drawPixelHeart(ctx, edgeX - 30, Math.round(height * 0.22) + floatY, 2, 0.95);
    if (!reducedMotion && Math.floor(elapsedSec * 4) % 2 === 0) {
      drawPixelSparkle(ctx, edgeX - 44, Math.round(height * 0.34), 1, '#ffdf7e', 0.9);
    }
  }
}
