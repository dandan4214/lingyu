import { accountResponse, cloudEnabled, cloudFailure } from '@/server/cloud';
import {
  PLANET_CODE_MAX_REDEEM_BYTES,
  readJsonBodyWithLimit,
  redeemPlanetCodeShortReceipt,
} from '@/server/planetCode';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

/**
 * POST /api/planet-code/redeem
 * 原浏览器携带 pairId + 19 位短回执码 + redeemNonce（配合 HttpOnly Cookie）兑换匿名聚合数据。
 * 服务端严格锁定 pairId + browser session + auth.uid()，跨浏览器或跨账号直接拒绝。
 */
export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) {
    return accountResponse({ error: guard.error, code: 'FORBIDDEN_ORIGIN' }, guard.status);
  }
  if (!cloudEnabled()) {
    return accountResponse(
      { error: '当前环境未启用云端短回执服务', code: 'CLOUD_UNAVAILABLE' },
      404,
    );
  }
  try {
    const body = await readJsonBodyWithLimit<{
      pairId?: string;
      receiptKey?: string;
      redeemNonce?: string;
    }>(req, PLANET_CODE_MAX_REDEEM_BYTES);

    const result = await redeemPlanetCodeShortReceipt(req, {
      pairId: typeof body.pairId === 'string' ? body.pairId : '',
      receiptKey: typeof body.receiptKey === 'string' ? body.receiptKey : '',
      redeemNonce: typeof body.redeemNonce === 'string' ? body.redeemNonce : '',
    });

    return accountResponse({
      ok: true,
      payload: result.payload,
      idempotentRetry: result.idempotentRetry,
      expiresAt: result.expiresAt,
    });
  } catch (error) {
    return cloudFailure(error);
  }
}
