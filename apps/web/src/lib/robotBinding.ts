import type { CollectorToolId } from '@lingyu/collector';
import type { SyncRecoveryState } from './syncRecovery';

export const ROBOT_BOUND_STORAGE_KEY = 'lingyu-robot-bound';
export const ENABLED_TOOLS_STORAGE_KEY = 'lingyu-enabled-tools';
export const ROBOT_DEFERRED_STORAGE_KEY = 'lingyu-robot-binding-deferred';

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
    const trimmed = scope?.trim();
    if (trimmed && trimmed !== 'default') {
      // 显式账号作用域（如云端邮箱）严格隔离，绝不回退读取全局布尔，杜绝同浏览器多账号串号
      return storage.getItem(getRobotBoundKey(trimmed)) === '1';
    }
    return storage.getItem(ROBOT_BOUND_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markRobotBound(storage?: StorageLike | null, scope?: string): void {
  if (!storage) return;
  try {
    const trimmed = scope?.trim();
    if (trimmed && trimmed !== 'default') {
      storage.setItem(getRobotBoundKey(trimmed), '1');
    } else {
      storage.setItem(ROBOT_BOUND_STORAGE_KEY, '1');
    }
    storage.removeItem?.(ROBOT_DEFERRED_STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export function isRobotBindingDeferred(storage?: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(ROBOT_DEFERRED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markRobotBindingDeferred(storage?: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(ROBOT_DEFERRED_STORAGE_KEY, '1');
  } catch {
    // ignore storage restrictions
  }
}

export function clearRobotBindingDeferred(storage?: StorageLike | null): void {
  if (!storage || !storage.removeItem) return;
  try {
    storage.removeItem(ROBOT_DEFERRED_STORAGE_KEY);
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
  /** 最近一次本地扫描命中的记录数与有效 Token（用于区分“未发现工具”与“已发现但尚无记录”，绝不伪造 0 Token 同步成功） */
  scanRawEntriesFound: number | null;
  scanTotalEffectiveTokens: number | null;
  scanRecovery: SyncRecoveryState | null;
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
  scanRawEntriesFound: null,
  scanTotalEffectiveTokens: null,
  scanRecovery: null,
  error: null,
};

export type RobotBindingEvent =
  | { type: 'start-scan' }
  | {
      type: 'scan-done';
      detectedTools: CollectorToolId[];
      offer: RobotMemoryOffer | null;
      rawEntriesFound?: number | null;
      totalEffectiveTokens?: number | null;
      recovery?: SyncRecoveryState | null;
    }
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
  | { type: 'go-back' }
  | { type: 'skip-binding' }
  | { type: 'continue-without-account' }
  | { type: 'error'; message: string; recovery?: SyncRecoveryState | null }
  | { type: 'reset' };

/**
 * 小机器人本地绑定纯函数状态机：
 * consent → (点击授权并扫描本机工具) → scanning →
 *   tools-confirm（展示具体发现的工具名单并支持勾选，默认全选）→ (点击确认绑定) →
 *     - 若 offer.eligible === true → memory-offer → (收入/跳过) → account 或 ready
 *     - 否则 → account 或 ready（已登录用户直接到 ready）
 * 支持保留进度的返回上一步（go-back）与异常恢复状态（scanRecovery）。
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
        scanRecovery: null,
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
        scanRawEntriesFound: event.rawEntriesFound ?? null,
        scanTotalEffectiveTokens: event.totalEffectiveTokens ?? null,
        scanRecovery: event.recovery ?? null,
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
        scanRecovery: null,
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
    case 'go-back': {
      if (state.step === 'code-preview') return { ...state, step: 'code-paste', error: null };
      if (state.step === 'code-paste') return { ...state, step: 'code-intro', error: null };
      if (state.step === 'tools-confirm') return { ...state, step: 'consent', error: null };
      if (state.step === 'memory-offer') return { ...state, step: 'tools-confirm', error: null };
      if (state.step === 'account') {
        return {
          ...state,
          step: state.detectedTools.length > 0 || state.scanRecovery ? 'tools-confirm' : 'consent',
          error: null,
        };
      }
      return state;
    }
    case 'skip-binding':
      return { ...state, step: 'account' };
    case 'continue-without-account':
      return state.step === 'account' ? { ...state, step: 'ready' } : state;
    case 'error':
      return {
        ...state,
        scanRecovery: event.recovery ?? state.scanRecovery,
        error: event.message,
      };
  }
}
