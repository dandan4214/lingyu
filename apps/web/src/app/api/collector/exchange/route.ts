import { classifyServerResponseCategory } from '@lingyu/collector';
import {
  CloudError,
  accountResponse,
  cloudEnabled,
  cloudFailure,
  exchangeCloudCollectorPairCode,
} from '@/server/cloud';
import { recordServerDiagnosticSafely } from '@/server/diagnostics';

export const dynamic = 'force-dynamic';

/**
 * POST /api/collector/exchange
 * 采集器使用一次性配对码兑换仅限 usage:write 的设备级短效 access + 轮换 refresh 凭证（无需网页会话）
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  let deviceId = '';
  try {
    const body = (await req.json()) as {
      pairCode?: string;
      deviceId?: string;
      deviceLabel?: string;
    };
    const pairCode = typeof body.pairCode === 'string' ? body.pairCode.trim() : '';
    deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    const deviceLabel = typeof body.deviceLabel === 'string' ? body.deviceLabel.trim() : '';
    if (!pairCode || !deviceId) {
      const diag = await recordServerDiagnosticSafely({
        stage: 'pairing',
        targetEndpoint: 'collector_exchange',
        errorCode: 'PAIR_CODE_INVALID',
        hostCategory: 'cli',
        serverResponseCategory: 'http_400',
        deviceId: deviceId || null,
      });
      return accountResponse(
        { error: '缺少配对码或设备标识', code: 'INVALID_PAIR_CODE', ...diag },
        400,
      );
    }
    const issued = await exchangeCloudCollectorPairCode({ pairCode, deviceId, deviceLabel });
    return accountResponse({ ok: true, ...issued });
  } catch (error) {
    if (error instanceof SyntaxError) {
      const diag = await recordServerDiagnosticSafely({
        stage: 'pairing',
        targetEndpoint: 'collector_exchange',
        errorCode: 'SERVER_INVALID_PAYLOAD',
        hostCategory: 'cli',
        serverResponseCategory: 'http_400',
      });
      return accountResponse({ error: '请求体 JSON 格式错误', ...diag }, 400);
    }
    const status = error instanceof CloudError ? error.status : 503;
    const code = error instanceof CloudError ? error.code : undefined;
    const diag = await recordServerDiagnosticSafely({
      stage: 'pairing',
      targetEndpoint: 'collector_exchange',
      errorCode: code === 'INVALID_PAIR_CODE' ? 'PAIR_CODE_INVALID' : 'PAIR_HTTP_ERROR',
      hostCategory: 'cli',
      serverResponseCategory: classifyServerResponseCategory(status, code),
      deviceId: deviceId || null,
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
