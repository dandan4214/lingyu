import { classifyServerResponseCategory, type DiagnosticErrorCode } from '@lingyu/collector';
import {
  CloudError,
  accountResponse,
  cloudEnabled,
  refreshCloudDeviceCredential,
} from '@/server/cloud';
import { recordServerDiagnosticSafely } from '@/server/diagnostics';

export const dynamic = 'force-dynamic';

/**
 * POST /api/collector/refresh
 * 采集器使用设备级 refreshToken 轮换新 accessToken 与 refreshToken（独立于网页登录态，撤销立即生效）
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  let deviceId = '';
  let refreshToken = '';
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      refreshToken?: string;
    };
    deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
    if (!deviceId || !refreshToken) {
      const diag = await recordServerDiagnosticSafely({
        stage: 'token_refresh',
        targetEndpoint: 'collector_refresh',
        errorCode: 'AUTH_INVALID',
        hostCategory: 'cli',
        serverResponseCategory: 'http_400',
        retryState: 'blocked_auth',
        deviceId: deviceId || null,
      });
      return accountResponse({ error: '缺少设备标识或续期凭证', code: 'INVALID_TOKEN', ...diag }, 400);
    }
    const refreshed = await refreshCloudDeviceCredential({ deviceId, refreshToken });
    return accountResponse({ ok: true, ...refreshed });
  } catch (error) {
    if (error instanceof SyntaxError) {
      const diag = await recordServerDiagnosticSafely({
        stage: 'token_refresh',
        targetEndpoint: 'collector_refresh',
        errorCode: 'SERVER_INVALID_PAYLOAD',
        hostCategory: 'cli',
        serverResponseCategory: 'http_400',
      });
      return accountResponse({ error: '请求体 JSON 格式错误', ...diag }, 400);
    }
    const status = error instanceof CloudError ? error.status : 503;
    const code = error instanceof CloudError ? error.code : undefined;
    const errCode: DiagnosticErrorCode =
      code === 'DEVICE_REVOKED'
        ? 'DEVICE_REVOKED'
        : code === 'REFRESH_EXPIRED'
          ? 'REFRESH_EXPIRED'
          : status === 401 || status === 403
            ? 'AUTH_INVALID'
            : 'REFRESH_HTTP_ERROR';
    const diag = await recordServerDiagnosticSafely({
      stage: 'token_refresh',
      targetEndpoint: 'collector_refresh',
      errorCode: errCode,
      hostCategory: 'cli',
      serverResponseCategory: classifyServerResponseCategory(status, code),
      retryState: status === 401 || status === 403 ? 'blocked_auth' : 'scheduled',
      deviceId: deviceId || null,
      rawTokenForAssociation: refreshToken || null,
    });
    if (error instanceof CloudError) {
      return accountResponse(
        {
          error: error.message,
          ...(error.code ? { code: error.code } : {}),
          ...diag,
        },
        error.status,
      );
    }
    return accountResponse({ error: '云端请求失败，请稍后重试', ...diag }, 503);
  }
}
