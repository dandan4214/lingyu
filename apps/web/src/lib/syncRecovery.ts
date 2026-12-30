import type {
  DiagnosticErrorCode,
  DiagnosticHostCategory,
  DiagnosticRetryState,
  DiagnosticServerResponseCategory,
  DiagnosticStage,
  DiagnosticTargetEndpoint,
  StoredDiagnosticRecord,
} from '@lingyu/collector';
import type { AnalyticsErrorCategory, AnalyticsFunnelStage, AnalyticsSurface } from './analytics';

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

export interface FeedbackPrefillPayload {
  text: string;
  diagId?: string | null;
  diagStage?: DiagnosticStage | null;
  targetEndpoint?: DiagnosticTargetEndpoint | null;
  sourceSurface: AnalyticsSurface;
}

export interface SyncRecoveryState {
  kind: SyncRecoveryKind;
  stage: AnalyticsFunnelStage;
  targetEndpoint?: DiagnosticTargetEndpoint;
  category: AnalyticsErrorCategory;
  severity: 'info' | 'warn' | 'error';
  title: string;
  detail: string;
  diagId?: string | null;
  queuedPending: boolean;
  detectedToolsCount?: number;
  retryAttempted?: boolean;
  retryMode?: SyncRetryMode;
  showRetry: boolean;
  retryLabel: string;
  showReplaceCode?: boolean;
  replaceCodeLabel?: string;
  showReauth: boolean;
  showDiagId: boolean;
  showFeedback: boolean;
}

export function mapFunnelStageToDiagnosticStage(stage: AnalyticsFunnelStage): DiagnosticStage {
  return stage === 'cloud_pull' ? 'upload' : stage;
}

/**
 * 根据真实观测到的步骤与状态生成一段可编辑人话反馈草稿：
 * - 绝不包含原始日志、文件路径、URL query、堆栈或凭证；
 * - 仅在确实检测到工具、确实重试过或确实存在诊断编号时才写入对应描述。
 */
export function buildHumanFeedbackDraft(
  state: SyncRecoveryState,
  surface: AnalyticsSurface,
): FeedbackPrefillPayload {
  const parts: string[] = [];
  const hasTools = typeof state.detectedToolsCount === 'number' && state.detectedToolsCount > 0;
  const endpoint = state.targetEndpoint ?? (state.stage === 'cloud_pull' ? 'web_state_read' : undefined);

  if (state.kind === 'parse_error') {
    parts.push(
      hasTools
        ? `已检测到 ${state.detectedToolsCount} 款工具，读取或解析本地用量记录时出现异常。`
        : '读取或解析本地用量记录时出现异常。',
    );
  } else if (state.kind === 'auth_revoked' || state.kind === 'auth_expired') {
    parts.push(
      state.kind === 'auth_revoked'
        ? '本机采集授权已被撤销，当前无法继续上传用量。'
        : '本机采集授权已失效，需要重新授权后才能同步。',
    );
  } else if (state.kind === 'network_queued') {
    parts.push(
      hasTools
        ? '工具已检测到，上传用量时联网失败，本地记录已暂存待补传。'
        : '上传用量时联网失败，本地记录已暂存待补传。',
    );
  } else if (state.kind === 'network_unqueued') {
    parts.push(
      endpoint === 'web_state_read'
        ? '网页读取云端星球状态时联网失败。'
        : '连接同步服务时联网失败。',
    );
  } else if (state.kind === 'invalid_key') {
    parts.push('在星球码绑定步骤校验回执时未通过。');
  } else if (state.kind === 'server_error') {
    if (endpoint === 'web_state_read') {
      parts.push('网页读取云端星球状态时服务返回异常。');
    } else if (endpoint === 'collector_exchange') {
      parts.push('设备配对授权时服务返回异常。');
    } else if (endpoint === 'collector_refresh') {
      parts.push('设备凭证续期时服务返回异常。');
    } else {
      parts.push(hasTools ? '工具已检测到，上传用量时失败。' : '同步上传用量时失败。');
    }
  } else if (state.kind === 'watcher_degraded') {
    parts.push('本机实时监听降级为定时检查。');
  } else if (state.kind === 'tools_no_logs') {
    parts.push(
      hasTools
        ? `已检测到 ${state.detectedToolsCount} 款工具，但暂未读到新的用量记录。`
        : '已检测到工具，但暂未读到新的用量记录。',
    );
  } else {
    parts.push('本机暂未检测到已安装的 AI 编程工具。');
  }

  if (state.retryAttempted) {
    parts.push('重试后仍未同步。');
  }
  if (state.diagId) {
    parts.push(`诊断编号：${state.diagId}`);
  }

  return {
    text: parts.join(''),
    diagId: state.diagId ?? null,
    diagStage: mapFunnelStageToDiagnosticStage(state.stage),
    targetEndpoint: endpoint ?? null,
    sourceSurface: surface,
  };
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
  targetEndpoint?: DiagnosticTargetEndpoint;
  detectedToolsCount?: number;
  retryAttempted?: boolean;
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
      targetEndpoint: options.targetEndpoint ?? 'usage_hourly',
      category: 'network_queued',
      severity: 'warn',
      title: '暂时无法联网同步',
      detail: '已保存待同步，联网后自动补传。你也可以检查网络后点「立即重试」。',
      diagId: options.diagId ?? null,
      queuedPending: true,
      detectedToolsCount: options.detectedToolsCount,
      retryAttempted: options.retryAttempted,
      retryMode: options.retryMode,
      showRetry: true,
      retryLabel,
      showReauth: false,
      showDiagId: Boolean(options.diagId),
      showFeedback: true,
    };
  }
  return {
    kind: 'network_unqueued',
    stage: options.stage ?? (options.retryMode === 'cloud_pull' ? 'cloud_pull' : 'upload'),
    targetEndpoint: options.targetEndpoint ?? (options.retryMode === 'cloud_pull' ? 'web_state_read' : 'usage_hourly'),
    category: 'network_unqueued',
    severity: 'warn',
    title: '暂时无法连接云端',
    detail: '当前网络不可达，已保留你页面上的进度。网络恢复后再试即可。',
    diagId: options.diagId ?? null,
    queuedPending: false,
    detectedToolsCount: options.detectedToolsCount,
    retryAttempted: options.retryAttempted,
    retryMode: options.retryMode,
    showRetry: true,
    retryLabel,
    showReauth: false,
    showDiagId: Boolean(options.diagId),
    showFeedback: true,
  };
}

export function createAuthRecovery(options: {
  revoked: boolean;
  stage?: AnalyticsFunnelStage;
  targetEndpoint?: DiagnosticTargetEndpoint;
  diagId?: string | null;
  queuedPending?: boolean;
}): SyncRecoveryState {
  return {
    kind: options.revoked ? 'auth_revoked' : 'auth_expired',
    stage: options.stage ?? 'token_refresh',
    targetEndpoint: options.targetEndpoint ?? (options.stage === 'token_refresh' ? 'collector_refresh' : 'usage_hourly'),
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
    showFeedback: true,
  };
}

export function createParseOrServerRecovery(options: {
  isParse: boolean;
  stage?: AnalyticsFunnelStage;
  targetEndpoint?: DiagnosticTargetEndpoint;
  detectedToolsCount?: number;
  retryAttempted?: boolean;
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
      targetEndpoint: options.targetEndpoint ?? 'local_collector',
      category: 'parse_error',
      severity: 'warn',
      title: '部分本地记录读取或解析异常',
      detail: '已跳过损坏条目并保护现有进度。如多次出现，可复制诊断编号并通过问题反馈告知我们。',
      diagId: options.diagId ?? null,
      queuedPending: Boolean(options.queuedPending),
      detectedToolsCount: options.detectedToolsCount,
      retryAttempted: options.retryAttempted,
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
    targetEndpoint: options.targetEndpoint ?? (options.retryMode === 'cloud_pull' ? 'web_state_read' : 'usage_hourly'),
    category: 'server_error',
    severity: 'error',
    title: '同步服务暂时出现异常',
    detail: options.queuedPending
      ? '已保存待同步，联网恢复后会自动补传。也可稍后重试，或复制诊断编号反馈给我们。'
      : '本次同步未能完成，已保留你的现有星球进度。请稍后重试，或复制诊断编号反馈给我们。',
    diagId: options.diagId ?? null,
    queuedPending: Boolean(options.queuedPending),
    detectedToolsCount: options.detectedToolsCount,
    retryAttempted: options.retryAttempted,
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
    retryLabel: '重试绑定',
    showReplaceCode: true,
    replaceCodeLabel: '换一个码',
    showReauth: false,
    showDiagId: Boolean(diagId),
    showFeedback: true,
  };
}

export type PlanetCodeRedeemFailureReason =
  | 'network'
  | 'expired'
  | 'session_mismatch'
  | 'account_mismatch'
  | 'already_used'
  | 'not_found'
  | 'rate_limited'
  | 'wrong_input'
  | 'invalid_format'
  | 'server_error';

export function createPlanetCodeRedeemRecovery(options: {
  reason: PlanetCodeRedeemFailureReason;
  detail?: string;
  diagId?: string | null;
}): SyncRecoveryState {
  const { reason, diagId } = options;
  if (reason === 'network') {
    return {
      kind: 'network_unqueued',
      stage: 'pairing',
      category: 'network_unqueued',
      severity: 'warn',
      title: '网络连接失败，未能完成绑定',
      detail:
        options.detail ||
        '当前无法连接灵屿服务，你的 19 位短回执码仍可能有效。请检查网络后点「重试绑定」，或点「换一个码」重新生成。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: true,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: true,
    };
  }
  if (reason === 'expired') {
    return {
      kind: 'invalid_key',
      stage: 'pairing',
      category: 'invalid_key',
      severity: 'warn',
      title: '这个回执码已过期',
      detail:
        options.detail ||
        '星球码与短回执码仅在 10 分钟内有效。请点「换一个码」获取新命令并重新运行。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: false,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: false,
    };
  }
  if (reason === 'session_mismatch' || reason === 'account_mismatch') {
    return {
      kind: 'invalid_key',
      stage: 'pairing',
      category: 'invalid_key',
      severity: 'error',
      title:
        reason === 'account_mismatch'
          ? '回执码已归属其他账号'
          : '回执码与当前浏览器页面不匹配',
      detail:
        options.detail ||
        (reason === 'account_mismatch'
          ? '该短回执码已绑定其他灵屿账号，不能转移到当前账号。请点「换一个码」重新生成。'
          : '这个回执码不是由当前浏览器页面生成的（可能来自另一个浏览器、已刷新页面或已换过码）。请点「换一个码」重新复制运行。'),
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: false,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: true,
    };
  }
  if (reason === 'already_used') {
    return {
      kind: 'invalid_key',
      stage: 'pairing',
      category: 'invalid_key',
      severity: 'warn',
      title: '这个回执码已经使用过',
      detail:
        options.detail ||
        '该短回执码已完成绑定并归档，不能重复使用。如需再次同步，请点「换一个码」。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: false,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: false,
    };
  }
  if (reason === 'rate_limited') {
    return {
      kind: 'server_error',
      stage: 'pairing',
      category: 'server_error',
      severity: 'warn',
      title: '校验过于频繁，请稍后再试',
      detail:
        options.detail ||
        '短时间内校验次数过多，请稍候片刻后再点「重试绑定」或「换一个码」。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: true,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: false,
    };
  }
  if (reason === 'server_error') {
    return {
      kind: 'server_error',
      stage: 'pairing',
      category: 'server_error',
      severity: 'error',
      title: '灵屿校验服务暂时不可用',
      detail:
        options.detail ||
        '服务端暂时未能完成短回执码校验，你的短回执码仍在有效期内。请稍后点「重试绑定」，或点「换一个码」。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: true,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: true,
    };
  }
  if (reason === 'not_found') {
    return {
      kind: 'invalid_key',
      stage: 'pairing',
      category: 'invalid_key',
      severity: 'error',
      title: '未找到这个回执码',
      detail:
        options.detail ||
        '请核对是否贴错或输错字符（标准短码为 LY-KEY- 加 12 位字符），或确认本地命令已运行成功。修正后可点「重试绑定」，也可「换一个码」。',
      diagId: diagId ?? null,
      queuedPending: false,
      retryMode: 'planet_code_verify',
      showRetry: true,
      retryLabel: '重试绑定',
      showReplaceCode: true,
      replaceCodeLabel: '换一个码',
      showReauth: false,
      showDiagId: Boolean(diagId),
      showFeedback: true,
    };
  }
  return {
    kind: 'invalid_key',
    stage: 'pairing',
    category: 'invalid_key',
    severity: 'error',
    title: reason === 'wrong_input' ? '粘贴的内容不是短回执码' : '回执码内容不完整或有误',
    detail:
      options.detail ||
      '请粘贴本地 Agent 运行命令后输出的 19 位短回执码（LY-KEY- 加 12 位字符），修正后点「重试绑定」，或点「换一个码」。',
    diagId: diagId ?? null,
    queuedPending: false,
    retryMode: 'planet_code_verify',
    showRetry: true,
    retryLabel: '重试绑定',
    showReplaceCode: true,
    replaceCodeLabel: '换一个码',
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
  detectedToolsCount?: number;
  retryAttempted?: boolean;
  retryMode: SyncRetryMode;
  stage?: AnalyticsFunnelStage;
  targetEndpoint?: DiagnosticTargetEndpoint;
}): SyncRecoveryState {
  if (input.isNetworkError || input.status === 0 || input.status == null) {
    return createNetworkRecovery({
      queuedPending: Boolean(input.queuedPending),
      retryMode: input.retryMode,
      stage: input.stage,
      targetEndpoint: input.targetEndpoint,
      detectedToolsCount: input.detectedToolsCount,
      retryAttempted: input.retryAttempted,
      diagId: input.diagId,
    });
  }
  if (input.status === 401 || input.status === 403) {
    const revoked = input.code === 'DEVICE_REVOKED';
    return createAuthRecovery({
      revoked,
      stage: input.stage ?? 'upload',
      targetEndpoint: input.targetEndpoint,
      diagId: input.diagId,
      queuedPending: input.queuedPending,
    });
  }
  return createParseOrServerRecovery({
    isParse: false,
    stage: input.stage ?? 'server_validate_merge',
    targetEndpoint: input.targetEndpoint,
    detectedToolsCount: input.detectedToolsCount,
    retryAttempted: input.retryAttempted,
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
  const targetEndpoint = latest.targetEndpoint;
  const retryAttempted = (latest.retryCount ?? 0) > 0 || (latest.occurrenceCount ?? 1) > 1;
  if (latest.errorCode === 'DEVICE_REVOKED') {
    return createAuthRecovery({
      revoked: true,
      stage: latest.stage === 'token_refresh' ? 'token_refresh' : 'upload',
      targetEndpoint,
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
      targetEndpoint,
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
      targetEndpoint: targetEndpoint ?? 'local_collector',
      retryAttempted,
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
      targetEndpoint,
      retryAttempted,
      diagId,
    });
  }
  if (latest.stage === 'upload' || latest.stage === 'server_validate_merge' || latest.stage === 'aggregate') {
    return createParseOrServerRecovery({
      isParse: false,
      stage: latest.stage === 'upload' ? 'upload' : 'server_validate_merge',
      targetEndpoint,
      retryAttempted,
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
  targetEndpoint?: DiagnosticTargetEndpoint;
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
            ...(input.targetEndpoint ? { targetEndpoint: input.targetEndpoint } : {}),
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
