import type { CollectorToolId } from '@lingyu/collector';

export const ROBOT_BOUND_STORAGE_KEY = 'lingyu-robot-bound';
export const ENABLED_TOOLS_STORAGE_KEY = 'lingyu-enabled-tools';

export type RobotBindingStep =
  | 'consent'
  | 'scanning'
  | 'tools-confirm'
  | 'code-intro'
  | 'code-paste'
  | 'code-preview'
  | 'memory-offer'
  | 'account'
  | 'ready';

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

export interface BindableToolInfo {
  id: CollectorToolId;
  label: string;
  hint: string;
}

export const BINDABLE_TOOLS_CATALOG: readonly BindableToolInfo[] = [
  { id: 'claude-code', label: 'Claude Code', hint: 'Anthropic CLI 本地日志' },
  { id: 'codex', label: 'Codex', hint: 'OpenAI Codex 本地日志' },
  { id: 'antigravity', label: 'Antigravity', hint: 'Antigravity / Kettu 对话用量' },
  { id: 'workbuddy', label: 'WorkBuddy', hint: 'WorkBuddy 本地日志' },
  { id: 'gemini-cli', label: 'Gemini CLI', hint: 'Google Gemini CLI 本地日志' },
  { id: 'opencode', label: 'OpenCode', hint: 'OpenCode 本地记录' },
  { id: 'cline', label: 'Cline', hint: 'Cline / Roo Code 扩展记录' },
] as const;

export function getToolDisplayLabel(id: CollectorToolId): string {
  return BINDABLE_TOOLS_CATALOG.find((t) => t.id === id)?.label ?? id;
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

export function loadEnabledTools(storage?: StorageLike | null): CollectorToolId[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ENABLED_TOOLS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((v): v is CollectorToolId => typeof v === 'string');
  } catch {
    return null;
  }
}

export function saveEnabledTools(
  storage: StorageLike | null | undefined,
  tools: ReadonlyArray<CollectorToolId>,
): void {
  if (!storage) return;
  try {
    storage.setItem(ENABLED_TOOLS_STORAGE_KEY, JSON.stringify([...new Set(tools)]));
  } catch {
    // ignore storage restrictions
  }
}

export interface RobotBindingFlowState {
  step: RobotBindingStep;
  detectedTools: CollectorToolId[];
  selectedTools: CollectorToolId[];
  offer: RobotMemoryOffer | null;
  forgedMemory: boolean;
  memoryHandled: boolean;
  bridgeTodayTokens: number;
  error: string | null;
}

export const INITIAL_ROBOT_BINDING_STATE: RobotBindingFlowState = {
  step: 'consent',
  detectedTools: [],
  selectedTools: [],
  offer: null,
  forgedMemory: false,
  memoryHandled: false,
  bridgeTodayTokens: 0,
  error: null,
};

export type RobotBindingEvent =
  | { type: 'start-scan' }
  | { type: 'scan-done'; detectedTools: CollectorToolId[]; offer: RobotMemoryOffer | null }
  | {
      type: 'bridge-synced';
      detectedTools: CollectorToolId[];
      todayEffectiveTokens: number;
      offer: RobotMemoryOffer | null;
    }
  | { type: 'toggle-tool'; tool: CollectorToolId }
  | { type: 'confirm-tools'; needsAccount?: boolean }
  | { type: 'memory-forged'; needsAccount?: boolean }
  | { type: 'memory-skipped'; needsAccount?: boolean }
  | { type: 'skip-binding' }
  | { type: 'continue-without-account' }
  | { type: 'error'; message: string }
  | { type: 'reset' };

/**
 * 小机器人本地绑定纯函数状态机：
 * consent → (点击授权并扫描本机工具) → scanning →
 *   tools-confirm（展示具体发现的工具名单并支持勾选，默认全选）→ (点击确认绑定) →
 *     - 若 offer.eligible === true → memory-offer → (收入/跳过) → account 或 ready
 *     - 否则 → account 或 ready（已登录用户直接到 ready）
 */
export function reduceRobotBindingState(
  state: RobotBindingFlowState,
  event: RobotBindingEvent,
): RobotBindingFlowState {
  switch (event.type) {
    case 'reset':
      return { ...INITIAL_ROBOT_BINDING_STATE };
    case 'start-scan':
      return {
        ...state,
        step: 'scanning',
        error: null,
      };
    case 'scan-done': {
      const uniqueTools = [...new Set(event.detectedTools)];
      return {
        ...state,
        step: 'tools-confirm',
        detectedTools: uniqueTools,
        selectedTools: uniqueTools,
        offer: event.offer && event.offer.eligible && event.offer.pastDays > 0 ? event.offer : null,
        error: null,
      };
    }
    case 'bridge-synced': {
      const uniqueTools = [...new Set(event.detectedTools)];
      return {
        ...state,
        step: 'code-preview',
        detectedTools: uniqueTools,
        selectedTools: uniqueTools,
        bridgeTodayTokens: Math.max(0, Math.round(event.todayEffectiveTokens || 0)),
        offer: event.offer && event.offer.eligible && event.offer.pastDays > 0 ? event.offer : null,
        memoryHandled: false,
        error: null,
      };
    }
    case 'toggle-tool': {
      const exists = state.selectedTools.includes(event.tool);
      const nextSelected = exists
        ? state.selectedTools.filter((t) => t !== event.tool)
        : [...state.selectedTools, event.tool];
      return {
        ...state,
        selectedTools: nextSelected,
      };
    }
    case 'confirm-tools':
      if (state.offer && state.offer.eligible && state.offer.pastDays > 0) {
        return {
          ...state,
          step: 'memory-offer',
          error: null,
        };
      }
      return {
        ...state,
        step: event.needsAccount ? 'account' : 'ready',
        error: null,
      };
    case 'memory-forged':
      return {
        ...state,
        step: event.needsAccount ? 'account' : 'ready',
        forgedMemory: true,
        memoryHandled: true,
        error: null,
      };
    case 'memory-skipped':
      return {
        ...state,
        step: event.needsAccount ? 'account' : 'ready',
        forgedMemory: false,
        memoryHandled: true,
        error: null,
      };
    case 'skip-binding':
      return { ...state, step: 'account' };
    case 'continue-without-account':
      return state.step === 'account' ? { ...state, step: 'ready' } : state;
    case 'error':
      return {
        ...state,
        error: event.message,
      };
  }
}
