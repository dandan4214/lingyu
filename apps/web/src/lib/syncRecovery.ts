import type {
  DiagnosticErrorCode,
  DiagnosticHostCategory,
  DiagnosticRetryState,
  DiagnosticServerResponseCategory,
  DiagnosticStage,
  StoredDiagnosticRecord,
} from '@lingyu/collector';
import type { AnalyticsErrorCategory, AnalyticsFunnelStage } from './analytics';

export type SyncRecoveryKind =
  | 'no_tools'
  | 'tools_no_logs'
  | 'network_queued'
  | 'network_unqueued'
  | 'auth_revoked'
  | 'auth_expired'
  | 'parse_error'
  | 'server_error'
  | 'invalid_key'
  | 'watcher_degraded';

export type SyncRetryMode = 'local_scan' | 'cloud_pull' | 'planet_code_verify';

export interface SyncRecoveryState {
  kind: SyncRecoveryKind;
  stage: AnalyticsFunnelStage;
  category: AnalyticsErrorCategory;
  severity: 'info' | 'warn' | 'error';
  title: string;
  detail: string;
  diagId?: string | null;
  queuedPending: boolean;
  detectedToolsCount?: number;
  retryMode?: SyncRetryMode;
  showRetry: boolean;
  retryLabel: string;
  showReauth: boolean;
  showDiagId: boolean;
  showFeedback: boolean;
}

export function createNoToolsRecovery(retryMode: SyncRetryMode = 'local_scan'): SyncRecoveryState {
  return {
    kind: 'no_tools',
    stage: 'detect_host',
    category: 'no_tools',
    severity: 'info',
    title: '暂未发现本机 AI 编程工具',
    detail: '当前未检测到支持的 7 款工具目录。安装并打开任一工具后重新检测即可，不会影响继续领养星球。',
    queuedPending: false,
    detectedToolsCount: 0,
    retryMode,
    showRetry: retryMode === 'local_scan',
    retryLabel: '重新检测',
    showReauth: false,
    showDiagId: false,
    showFeedback: false,
  };
}

export function createToolsNoLogsRecovery(
  detectedToolsCount: number,
  retryMode: SyncRetryMode = 'local_scan',
): SyncRecoveryState {
  return {
    kind: 'tools_no_logs',
    stage: 'detect_host',
    category: 'tools_no_logs',
    severity: 'info',
    title: `已发现 ${detectedToolsCount} 款工具，但尚无可用记录`,
    detail: '工具目录已在位，目前还没有读到可统计的 Token 记录。使用工具写一段代码后再检测即可，不会伪造 0 Token。',
    queuedPending: false,
    detectedToolsCount,
    retryMode,
    showRetry: true,
    retryLabel: retryMode === 'cloud_pull' ? '刷新云端进度' : '重新检测',
    showReauth: false,
    showDiagId: false,
    showFeedback: false,
  };
}

export function createNetworkRecovery(options: {
  queuedPending: boolean;
  retryMode: SyncRetryMode;
  stage?: AnalyticsFunnelStage;
  diagId?: string | null;
}): SyncRecoveryState {
  const retryLabel =
    options.retryMode === 'cloud_pull'
      ? '重新拉取云端'
      : options.retryMode === 'planet_code_verify'
        ? '立即重试'
        : '立即重试';
  if (options.queuedPending) {
    return {
      kind: 'network_queued',
      stage: options.stage ?? 'upload',
      category: 'network_queued',
      severity: 'warn',
      title: '暂时无法联网同步',
      detail: '已保存待同步，联网后自动补传。你也可以检查网络后点「立即重试」。',
      diagId: options.diagId ?? null,
      queuedPending: true,
      retryMode: options.retryMode,
      showRetry: true,
      retryLabel,
      showReauth: false,
      showDiagId: Boolean(options.diagId),
      showFeedback: false,
    };
  }
  return {
    kind: 'network_unqueued',
    stage: options.stage ?? (options.retryMode === 'cloud_pull' ? 'cloud_pull' : 'upload'),
    category: 'network_unqueued',
    severity: 'warn',
    title: '暂时无法连接云端',
    detail: '当前网络不可达，已保留你页面上的进度。网络恢复后再试即可。',
    diagId: options.diagId ?? null,
    queuedPending: false,
    retryMode: options.retryMode,
    showRetry: true,
    retryLabel,
    showReauth: false,
    showDiagId: Boolean(options.diagId),
    showFeedback: false,
  };
}

export function createAuthRecovery(options: {
  revoked: boolean;
  stage?: AnalyticsFunnelStage;
  diagId?: string | null;
  queuedPending?: boolean;
}): SyncRecoveryState {
  return {
    kind: options.revoked ? 'auth_revoked' : 'auth_expired',
    stage: options.stage ?? 'token_refresh',
    category: options.revoked ? 'auth_revoked' : 'auth_expired',
    severity: 'error',
    title: options.revoked ? '本机采集授权已撤销' : '采集授权已失效',
    detail: options.queuedPending
      ? '本地待同步记录已完整保留，不会清空。重新授权后会自动继续上传。'
      : '请重新授权本机采集凭证；已有的星球与队列进度不会被清空。',
    diagId: options.diagId ?? null,
    queuedPending: Boolean(options.queuedPending),
    showRetry: false,
    retryLabel: '立即重试',
    showReauth: true,
    showDiagId: Boolean(options.diagId),
    showFeedback: false,
  };
}

export function createParseOrServerRecovery(options: {
  isParse: boolean;
  stage?: AnalyticsFunnelStage;
  retryMode: SyncRetryMode;
  diagId?: string | null;
  queuedPending?: boolean;
}): SyncRecoveryState {
  const retryLabel =
    options.retryMode === 'cloud_pull'
      ? '刷新云端进度'
      : options.isParse
        ? '重新检测'
        : '立即重试';
  if (options.isParse) {
    return {
      kind: 'parse_error',
      stage: options.stage ?? 'read_parse',
      category: 'parse_error',
      severity: 'warn',
      title: '部分本地记录读取或解析异常',
      detail: '已跳过损坏条目并保护现有进度。如多次出现，可复制诊断编号并通过问题反馈告知我们。',
      diagId: options.diagId ?? null,
      queuedPending: Boolean(options.queuedPending),
      retryMode: options.retryMode,
      showRetry: true,
      retryLabel,
      showReauth: false,
      showDiagId: Boolean(options.diagId),
      showFeedback: true,
    };
  }
  return {
    kind: 'server_error',
    stage: options.stage ?? 'server_validate_merge',
    category: 'server_error',
    severity: 'error',
    title: '同步服务暂时出现异常',
    detail: options.queuedPending
      ? '已保存待同步，联网恢复后会自动补传。也可稍后重试，或复制诊断编号反馈给我们。'
      : '本次同步未能完成，已保留你的现有星球进度。请稍后重试，或复制诊断编号反馈给我们。',
    diagId: options.diagId ?? null,
    queuedPending: Boolean(options.queuedPending),
    retryMode: options.retryMode,
    showRetry: true,
    retryLabel,
    showReauth: false,
    showDiagId: Boolean(options.diagId),
    showFeedback: true,
  };
}

export function createInvalidKeyRecovery(detail: string, diagId?: string | null): SyncRecoveryState {
  return {
    kind: 'invalid_key',
    stage: 'pairing',
    category: 'invalid_key',
    severity: 'error',
    title: '星球码回执未通过校验',
    detail,
    diagId: diagId ?? null,
    queuedPending: false,
    retryMode: 'planet_code_verify',
    showRetry: true,
    retryLabel: '重新校验',
    showReauth: false,
    showDiagId: Boolean(diagId),
    showFeedback: true,
  };
}

export function createWatcherDegradedRecovery(diagId?: string | null): SyncRecoveryState {
  return {
    kind: 'watcher_degraded',
    stage: 'watcher_fallback',
    category: 'watcher_degraded',
    severity: 'info',
    title: '已自动切为定时检查',
    detail: '本机实时文件监听暂不可用，已安全降级为定时轮询，正常采集不受影响。',
    diagId: diagId ?? null,
    queuedPending: false,
    showRetry: false,
    retryLabel: '立即重试',
    showReauth: false,
    showDiagId: Boolean(diagId),
    showFeedback: false,
  };
}

export function deriveRecoveryFromHttpFailure(input: {
  status?: number | null;
  code?: string | null;
  diagId?: string | null;
  isNetworkError?: boolean;
  queuedPending?: boolean;
  retryMode: SyncRetryMode;
  stage?: AnalyticsFunnelStage;
}): SyncRecoveryState {
  if (input.isNetworkError || input.status === 0 || input.status == null) {
    return createNetworkRecovery({
      queuedPending: Boolean(input.queuedPending),
      retryMode: input.retryMode,
      stage: input.stage,
      diagId: input.diagId,
    });
  }
  if (input.status === 401 || input.status === 403) {
    const revoked = input.code === 'DEVICE_REVOKED';
    return createAuthRecovery({
      revoked,
      stage: input.stage ?? 'upload',
      diagId: input.diagId,
      queuedPending: input.queuedPending,
    });
  }
  return createParseOrServerRecovery({
    isParse: false,
    stage: input.stage ?? 'server_validate_merge',
    retryMode: input.retryMode,
    diagId: input.diagId,
    queuedPending: input.queuedPending,
  });
}

/**
 * 将后端最近一条未恢复的结构化诊断记录映射为前端恢复状态（若已恢复或过旧则返回 null）
 */
export function deriveRecoveryFromDiagnosticRecord(
  items: ReadonlyArray<StoredDiagnosticRecord>,
  options: {
    retryMode: SyncRetryMode;
    hasActiveDevice?: boolean;
    queuedPending?: boolean;
  },
): SyncRecoveryState | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const latest = items[0]!;
  if (latest.eventKind === 'recovered' || latest.resolvedAt) return null;

  // 超过 24 小时的旧记录不再强提示，避免过时噪音
  const lastMs = Date.parse(latest.lastSeenAt);
  if (Number.isFinite(lastMs) && Date.now() - lastMs > 24 * 3_600_000) return null;

  const diagId = latest.diagId;
  if (latest.errorCode === 'DEVICE_REVOKED') {
    return createAuthRecovery({
      revoked: true,
      stage: latest.stage === 'token_refresh' ? 'token_refresh' : 'upload',
      diagId,
      queuedPending: options.queuedPending,
    });
  }
  if (
    latest.errorCode === 'REFRESH_EXPIRED' ||
    latest.errorCode === 'AUTH_INVALID' ||
    latest.errorCode === 'SERVER_AUTH_REJECTED' ||
    (latest.errorCode === 'TOKEN_EXPIRED' && latest.retryState === 'blocked_auth')
  ) {
    return createAuthRecovery({
      revoked: false,
      stage: latest.stage === 'token_refresh' ? 'token_refresh' : 'upload',
      diagId,
      queuedPending: options.queuedPending,
    });
  }
  if (latest.stage === 'watcher_fallback') {
    return createWatcherDegradedRecovery(diagId);
  }
  if (latest.errorCode === 'NO_TOOLS_DETECTED') {
    return createNoToolsRecovery(options.retryMode);
  }
  if (latest.errorCode === 'TOOLS_NO_USAGE_LOGS') {
    return createToolsNoLogsRecovery(1, options.retryMode);
  }
  if (
    latest.stage === 'read_parse' ||
    latest.errorCode === 'LOG_PARSE_ERROR' ||
    latest.errorCode === 'LOG_READ_ERROR' ||
    latest.errorCode === 'SQLITE_READ_ERROR'
  ) {
    return createParseOrServerRecovery({
      isParse: true,
      stage: 'read_parse',
      retryMode: options.retryMode,
      diagId,
      queuedPending: options.queuedPending,
    });
  }
  if (
    latest.errorCode === 'UPLOAD_NETWORK_ERROR' ||
    latest.errorCode === 'UPLOAD_TIMEOUT' ||
    latest.errorCode === 'REFRESH_NETWORK_ERROR'
  ) {
    return createNetworkRecovery({
      queuedPending: Boolean(options.queuedPending),
      retryMode: options.retryMode,
      stage: latest.stage === 'token_refresh' ? 'token_refresh' : 'upload',
      diagId,
    });
  }
  if (latest.stage === 'upload' || latest.stage === 'server_validate_merge' || latest.stage === 'aggregate') {
    return createParseOrServerRecovery({
      isParse: false,
      stage: latest.stage === 'upload' ? 'upload' : 'server_validate_merge',
      retryMode: options.retryMode,
      diagId,
      queuedPending: options.queuedPending,
    });
  }
  return null;
}

/**
 * 网页端客户端侧非阻塞第一方诊断上报（仅白名单枚举，失败绝不阻塞、绝不递归）
 */
export async function reportWebDiagnosticBestEffort(input: {
  diagId?: string | null;
  eventKind?: 'failure' | 'degraded' | 'recovered';
  stage: DiagnosticStage;
  errorCode: DiagnosticErrorCode;
  hostCategory?: DiagnosticHostCategory;
  serverResponseCategory?: DiagnosticServerResponseCategory;
  retryState?: DiagnosticRetryState;
  retryCount?: number;
  resolvedDiagId?: string | null;
}): Promise<string | null> {
  try {
    const res = await fetch('/api/collector/diagnostics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: [
          {
            ...(input.diagId ? { diagId: input.diagId } : {}),
            eventKind: input.eventKind ?? 'failure',
            stage: input.stage,
            errorCode: input.errorCode,
            compatVersion: '0.2.0',
            hostCategory: input.hostCategory ?? 'web',
            serverResponseCategory: input.serverResponseCategory ?? 'none',
            retryState: input.retryState ?? 'none',
            retryCount: input.retryCount ?? 0,
            occurredAt: new Date().toISOString(),
            ...(input.resolvedDiagId ? { resolvedDiagId: input.resolvedDiagId } : {}),
          },
        ],
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return input.diagId ?? null;
    const data = (await res.json().catch(() => null)) as { diagIds?: string[] } | null;
    return data?.diagIds?.[0] ?? input.diagId ?? null;
  } catch {
    return input.diagId ?? null;
  }
}
