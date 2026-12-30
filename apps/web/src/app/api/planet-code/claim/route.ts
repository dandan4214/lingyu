import { accountResponse, cloudEnabled, cloudFailure } from '@/server/cloud';
import {
  PLANET_CODE_MAX_CLAIM_BYTES,
  claimPlanetCodeSession,
  readJsonBodyWithLimit,
} from '@/server/planetCode';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

/**
 * POST /api/planet-code/claim
 * 账号完成用量与零号星落档后调用：将短码会话永久锁定至当前账号并立即擦除临时 payload。
 */
export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) {
    return accountResponse({ error: guard.error, code: 'FORBIDDEN_ORIGIN' }, guard.status);
  }
  if (!cloudEnabled()) {
    return accountResponse({ ok: true });
  }
  try {
    const body = await readJsonBodyWithLimit<{
      pairId?: string;
      redeemNonce?: string;
    }>(req, PLANET_CODE_MAX_CLAIM_BYTES);

    const result = await claimPlanetCodeSession({
      pairId: typeof body.pairId === 'string' ? body.pairId : '',
      redeemNonce: typeof body.redeemNonce === 'string' ? body.redeemNonce : '',
    });
    return accountResponse(result);
  } catch (error) {
    return cloudFailure(error);
  }
}
