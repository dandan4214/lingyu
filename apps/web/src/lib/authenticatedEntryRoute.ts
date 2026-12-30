import type { InitialLoadState } from './planetStageState.ts';
import type { PlanetSnapshotResponse } from '../server/store.ts';

export type AuthenticatedEntryDestination =
  | 'loading'
  | 'error'
  | 'workspace'
  | 'adoption'
  | 'binding';

export interface AuthenticatedEntryInput {
  publicDemo: boolean;
  labMode: boolean;
  cloud: boolean;
  hasSnapshot: boolean;
  initialLoadState: InitialLoadState;
  accountSwitching: boolean;
  pendingSyncFlushing: boolean;
  snapshot: PlanetSnapshotResponse | null;
  localRobotBound: boolean;
  bindingDeferred: boolean;
  hasBindingResume: boolean;
}

export interface AuthenticatedEntryDecision {
  destination: AuthenticatedEntryDestination;
  /** 综合服务端权威证据与老档兼容后，当前账号是否视为已完成本机绑定 */
  effectiveRobotBound: boolean;
}

/**
 * 登录后单一权威入口路由判定（在首帧渲染前执行，杜绝先闪正式星球再弹引导/二次绑定）：
 * 1. 演示模式或 Lab 沙盒不介入，直接进入 workspace；
 * 2. 真实模式下在快照未就绪、正在切换账号或正在补刷暂存绑定数据时，统一停留在 loading 态；
 * 3. 已领养星球（planetNameLocked === true）的老账号一律直达 workspace，绝不误拦已有星球或回退引导；
 * 4. 已完成绑定（服务端 bindingEvidence / lastSyncAt / 历史点亮 / 归档星 / 有效本地账号作用域标记）但未领养的，直达 adoption（寻星命名），绝不重复绑定或回放初始教学；
 * 5. 确实未绑定且未领养的，直接从缺失的 binding 步骤继续，不再把已登录账号丢回公共访客 4 幕教学。
 */
export function resolveAuthenticatedEntryRoute(
  input: AuthenticatedEntryInput,
): AuthenticatedEntryDecision {
  if (input.publicDemo || input.labMode) {
    return {
      destination: 'workspace',
      effectiveRobotBound: input.localRobotBound,
    };
  }

  if (input.accountSwitching || input.pendingSyncFlushing) {
    return {
      destination: 'loading',
      effectiveRobotBound: false,
    };
  }

  if (!input.hasSnapshot || !input.snapshot) {
    return {
      destination: input.initialLoadState === 'error' ? 'error' : 'loading',
      effectiveRobotBound: false,
    };
  }

  const snap = input.snapshot;
  const serverEvidenceBound = Boolean(
    snap.bindingEvidence?.hasBinding ||
      snap.planetNameLocked ||
      snap.lastSyncAt ||
      snap.usageInsights ||
      snap.litDays > 0 ||
      snap.archivedPlanets.length > 0,
  );

  // 云端模式以服务端权威证据为主，兼顾本机当前账号作用域刚完成的绑定标记；绝不凭今日 Token=0 否认已绑
  const effectiveRobotBound = input.cloud
    ? Boolean(serverEvidenceBound || input.hasBindingResume || input.localRobotBound)
    : Boolean(input.localRobotBound || serverEvidenceBound);

  if (snap.planetNameLocked) {
    return {
      destination: 'workspace',
      effectiveRobotBound,
    };
  }

  if (effectiveRobotBound || input.bindingDeferred) {
    return {
      destination: 'adoption',
      effectiveRobotBound,
    };
  }

  return {
    destination: 'binding',
    effectiveRobotBound: false,
  };
}
