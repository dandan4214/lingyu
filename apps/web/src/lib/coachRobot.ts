import type { RobotBiomeForm } from '../renderer/companionRobot.ts';

export interface CoachRobotPose {
  x: number;
  y: number;
  form: RobotBiomeForm;
  facing: 1 | -1;
}

export function projectCoachPoint(canvas: HTMLCanvasElement, point: { x: number; y: number }) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + point.x / canvas.width * rect.width,
    y: rect.top + point.y / canvas.height * rect.height,
  };
}

export const PET_COACH_KEY = 'lingyu:pet-coach:v1';

export type PetCoachInitialStep = 'pet-drag' | 'pet-orbit' | null;

/**
 * 判定首次进入桌宠时是否自动触发独立讲解，并立即记录已见标记：
 * - 兼容既有 PET_COACH_KEY，已存在时绝不再自动弹出；
 * - 首次真实进入桌宠即刻写入 PET_COACH_KEY='1'，避免中途关闭、刷新或切回主页后反复弹出；
 * - 仅手动点击完整态「?」按钮时才显式重看。
 */
export function claimFirstPetCoachEntry(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  startsMini: boolean,
): PetCoachInitialStep {
  try {
    if (storage?.getItem(PET_COACH_KEY)) return null;
    storage?.setItem(PET_COACH_KEY, '1');
    return startsMini ? 'pet-orbit' : 'pet-drag';
  } catch {
    return startsMini ? 'pet-orbit' : 'pet-drag';
  }
}

export function getCoachFlightTiming(distance: number) {
  return {
    ignition: 170,
    travel: Math.round(Math.min(1160, Math.max(420, 280 + distance * 1.9))),
    landing: 190,
  };
}
