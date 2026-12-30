import { accountResponse, cloudEnabled, cloudFailure } from '@/server/cloud';
import {
  PLANET_CODE_MAX_REDEEM_BYTES,
  exchangePlanetCodeEnrollment,
  readJsonBodyWithLimit,
} from '@/server/planetCode';

export const dynamic = 'force-dynamic';

/**
 * POST /api/planet-code/enroll-exchange
 * 本机采集组件凭 0600 落盘的 claimSecret 兑换仅限 usage:write 的设备级独立凭证。
 * - 用户未完成网页账号确认前返回 202 pending_approval（绝不提前签发任何凭证）；
 * - 仅在原浏览器完成账号确认批准后单次签发，短期内可恢复同一响应；
 * - 响应绝不经过 Agent 对话、命令行参数或浏览器前端存储。
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse(
      { error: '当前环境未启用云端入网服务', code: 'CLOUD_UNAVAILABLE' },
      404,
    );
  }
  try {
    const body = await readJsonBodyWithLimit<{
      pairId?: string;
      claimSecret?: string;
      deviceId?: string;
      deviceLabel?: string;
    }>(req, PLANET_CODE_MAX_REDEEM_BYTES);

    const result = await exchangePlanetCodeEnrollment(req, {
      pairId: typeof body.pairId === 'string' ? body.pairId : '',
      claimSecret: typeof body.claimSecret === 'string' ? body.claimSecret : '',
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
      deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined,
    });

    if (result.status === 'pending_approval') {
      return accountResponse(
        { ok: false, status: 'pending_approval', code: 'ENROLL_PENDING_APPROVAL' },
        202,
      );
    }

    return accountResponse({
      ok: true,
      deviceId: result.deviceId,
      accessToken: result.accessToken,
      accessExpiresAt: result.accessExpiresAt,
      refreshToken: result.refreshToken,
      refreshExpiresAt: result.refreshExpiresAt,
      bindingLogicalDate: result.bindingLogicalDate,
      accountZone: result.accountZone,
      scope: result.scope,
    });
  } catch (error) {
    return cloudFailure(error);
  }
}
