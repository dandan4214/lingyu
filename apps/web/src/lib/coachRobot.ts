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

/** Claim once per verified owner. A legacy browser marker can migrate to one real owner. */
export function claimFirstPetCoachEntry(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  scope: string,
  startsMini: boolean,
): PetCoachInitialStep {
  const key = `${PET_COACH_KEY}:${scope}`;
  const legacyOwnerKey = `${PET_COACH_KEY}:legacy-owner`;
  try {
    if (storage?.getItem(key)) return null;
    storage?.setItem(key, '1');
    if (storage?.getItem(PET_COACH_KEY) || storage?.getItem('lingyu:pending-coach-farewell')) {
      if (scope === 'demo') return null;
      const legacyOwner = storage.getItem(legacyOwnerKey);
      if (legacyOwner === scope) return null;
      if (!legacyOwner) {
        storage.setItem(legacyOwnerKey, scope);
        return null;
      }
    }
  } catch { /* run once for this mounted companion if storage is unavailable */ }
  return startsMini ? 'pet-orbit' : 'pet-drag';
}

export function getCoachFlightTiming(distance: number) {
  return {
    ignition: 170,
    travel: Math.round(Math.min(1160, Math.max(420, 280 + distance * 1.9))),
    landing: 190,
  };
}
