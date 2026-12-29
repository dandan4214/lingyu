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

export function getCoachFlightTiming(distance: number) {
  return {
    ignition: 170,
    travel: Math.round(Math.min(1160, Math.max(420, 280 + distance * 1.9))),
    landing: 190,
  };
}
