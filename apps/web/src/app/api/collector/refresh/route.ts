import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  refreshCloudDeviceCredential,
} from '@/server/cloud';

export const dynamic = 'force-dynamic';

/**
 * POST /api/collector/refresh
 * 采集器使用设备级 refreshToken 轮换新 accessToken 与 refreshToken（独立于网页登录态，撤销立即生效）
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      refreshToken?: string;
    };
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
    if (!deviceId || !refreshToken) {
      return accountResponse({ error: '缺少设备标识或续期凭证', code: 'INVALID_TOKEN' }, 400);
    }
    const refreshed = await refreshCloudDeviceCredential({ deviceId, refreshToken });
    return accountResponse({ ok: true, ...refreshed });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return accountResponse({ error: '请求体 JSON 格式错误' }, 400);
    }
    return cloudFailure(error);
  }
}
