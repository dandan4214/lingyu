export type InitialLoadState = 'loading' | 'ready' | 'error';

export type StudioStageMode = 'loading' | 'error' | 'ready';

export interface StudioStageInput {
  dataMode: 'real' | 'sandbox';
  publicDemo: boolean;
  labMode: boolean;
  demoHydrated: boolean;
  viewingArchive: boolean;
  hasSnapshot: boolean;
  initialLoadState: InitialLoadState;
  accountSwitching: boolean;
}

/**
 * 决定 LingyuStudio 主舞台应当渲染加载态、错误重试态还是正式星球/地皮画布。
 * 核心不变量：
 * 1. 真实模式下在首次快照到达前（或切换账号期间）绝不渲染默认示范星；
 * 2. 真实模式下首次拉取失败时停留在错误重试态，绝不回退默认星；
 * 3. 已有真实快照后，后续手动刷新/同步失败原地保留用户真实星球；
 * 4. 公开 Demo 模式在 sessionStorage 恢复完成前保持加载门控，避免先闪 LY-2026-A7 再跳变。
 */
export function resolveStudioStageMode(input: StudioStageInput): StudioStageMode {
  if (input.viewingArchive) {
    return 'ready';
  }
  if (input.publicDemo && !input.labMode) {
    return input.demoHydrated ? 'ready' : 'loading';
  }
  if (input.dataMode === 'real') {
    if (input.accountSwitching) {
      return 'loading';
    }
    if (!input.hasSnapshot) {
      return input.initialLoadState === 'error' ? 'error' : 'loading';
    }
    return 'ready';
  }
  return 'ready';
}

export type CompanionStageMode = 'loading' | 'error' | 'demo' | 'real';

export interface CompanionStageInput {
  canQueryAccount: boolean;
  publicDemo: boolean;
  hasSnapshot: boolean;
  snapshotLoaded: boolean;
  loadError: string | null;
}

/**
 * 决定 CompanionWidget（/companion）的渲染状态。
 * - 已有真实快照时始终返回 'real'（后续同步失败原地保留当前星球）；
 * - 等待首帧快照时返回 'loading'；
 * - 首帧拉取失败（非 401 未登录）返回 'error'，绝不回退 LY-2026-A7；
 * - 仅在纯公开无账号模式或公开 Demo 确认未登录时返回 'demo'。
 */
export function resolveCompanionStageMode(input: CompanionStageInput): CompanionStageMode {
  if (input.hasSnapshot) {
    return 'real';
  }
  if (!input.canQueryAccount) {
    return 'demo';
  }
  if (!input.snapshotLoaded) {
    return 'loading';
  }
  if (input.loadError) {
    return 'error';
  }
  if (input.publicDemo) {
    return 'demo';
  }
  return 'error';
}

export type SharedStageMode = 'loading' | 'ready';

export interface SharedStageInput {
  resolved: boolean;
  hasPayload: boolean;
}

/**
 * 决定 SharedPlanetView（/share#p=...）是否已完成客户端 URL 解码。
 * 解码完成前严禁渲染默认示范星。
 */
export function resolveSharedStageMode(input: SharedStageInput): SharedStageMode {
  return input.resolved && input.hasPayload ? 'ready' : 'loading';
}
