import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  exchangeCloudCollectorPairCode,
} from '@/server/cloud';

export const dynamic = 'force-dynamic';

/**
 * POST /api/collector/exchange
 * 采集器使用一次性配对码兑换仅限 usage:write 的设备级短效 access + 轮换 refresh 凭证（无需网页会话）
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  try {
    const body = (await req.json()) as {
      pairCode?: string;
      deviceId?: string;
      deviceLabel?: string;
    };
    const pairCode = typeof body.pairCode === 'string' ? body.pairCode.trim() : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
    const deviceLabel = typeof body.deviceLabel === 'string' ? body.deviceLabel.trim() : '';
    if (!pairCode || !deviceId) {
      return accountResponse({ error: '缺少配对码或设备标识', code: 'INVALID_PAIR_CODE' }, 400);
    }
    const issued = await exchangeCloudCollectorPairCode({ pairCode, deviceId, deviceLabel });
    return accountResponse({ ok: true, ...issued });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return accountResponse({ error: '请求体 JSON 格式错误' }, 400);
    }
    return cloudFailure(error);
  }
}
