export const ROBOT_BOUND_STORAGE_KEY = 'lingyu-robot-bound';

export type RobotBindingStep = 'consent' | 'scanning' | 'memory-offer' | 'ready';

export interface RobotMemoryOffer {
  eligible: boolean;
  pastDays: number;
  totalTokens: number;
  earliestDate: string | null;
  latestDate: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function getRobotBoundKey(scope?: string): string {
  const trimmed = scope?.trim();
  return trimmed && trimmed !== 'default'
    ? `${ROBOT_BOUND_STORAGE_KEY}:${trimmed}`
    : ROBOT_BOUND_STORAGE_KEY;
}

export function isRobotBound(storage?: StorageLike | null, scope?: string): boolean {
  if (!storage) return false;
  try {
    return (
      storage.getItem(getRobotBoundKey(scope)) === '1' ||
      storage.getItem(ROBOT_BOUND_STORAGE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function markRobotBound(storage?: StorageLike | null, scope?: string): void {
  if (!storage) return;
  try {
    storage.setItem(getRobotBoundKey(scope), '1');
    storage.setItem(ROBOT_BOUND_STORAGE_KEY, '1');
  } catch {
    // ignore storage restrictions
  }
}

export function clearRobotBound(storage?: StorageLike | null, scope?: string): void {
  if (!storage || !storage.removeItem) return;
  try {
    storage.removeItem(getRobotBoundKey(scope));
    storage.removeItem(ROBOT_BOUND_STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export interface RobotBindingFlowState {
  step: RobotBindingStep;
  offer: RobotMemoryOffer | null;
  forgedMemory: boolean;
  error: string | null;
}

export const INITIAL_ROBOT_BINDING_STATE: RobotBindingFlowState = {
  step: 'consent',
  offer: null,
  forgedMemory: false,
  error: null,
};

export type RobotBindingEvent =
  | { type: 'confirm' }
  | { type: 'scan-done'; offer: RobotMemoryOffer | null }
  | { type: 'memory-forged' }
  | { type: 'memory-skipped' }
  | { type: 'error'; message: string }
  | { type: 'reset' };

/**
 * 小机器人首次绑定与授权纯函数状态机：
 * consent → (点击确认并绑定) → scanning →
 *   - 若 offer.eligible === true → memory-offer → (收入/跳过) → ready
 *   - 否则 → ready（直接带路进入全屏寻星）
 */
export function reduceRobotBindingState(
  state: RobotBindingFlowState,
  event: RobotBindingEvent,
): RobotBindingFlowState {
  switch (event.type) {
    case 'reset':
      return { ...INITIAL_ROBOT_BINDING_STATE };
    case 'confirm':
      return {
        ...state,
        step: 'scanning',
        error: null,
      };
    case 'scan-done':
      if (event.offer && event.offer.eligible && event.offer.pastDays > 0) {
        return {
          ...state,
          step: 'memory-offer',
          offer: event.offer,
          error: null,
        };
      }
      return {
        ...state,
        step: 'ready',
        offer: null,
        error: null,
      };
    case 'memory-forged':
      return {
        ...state,
        step: 'ready',
        forgedMemory: true,
        error: null,
      };
    case 'memory-skipped':
      return {
        ...state,
        step: 'ready',
        forgedMemory: false,
        error: null,
      };
    case 'error':
      return {
        ...state,
        error: event.message,
      };
  }
}
