import { accountResponse, cloudEnabled, cloudFailure } from '@/server/cloud';
import {
  buildBrowserRedeemCookieOptions,
  createPlanetCodeSession,
} from '@/server/planetCode';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

/**
 * POST /api/planet-code/session
 * 为当前浏览器创建短时星球码绑定会话：
 * - 云端启用时签发 pairId + uploadToken（传给本地脚本）+ redeemNonce + HttpOnly Cookie（仅留原浏览器）；
 * - 无云端 Demo 环境下明确返回 legacy_offline，走既有离线回退。
 */
export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) {
    return accountResponse({ error: guard.error, code: 'FORBIDDEN_ORIGIN' }, guard.status);
  }
  if (!cloudEnabled()) {
    return accountResponse({ ok: true, mode: 'legacy_offline' });
  }
  try {
    const created = await createPlanetCodeSession(req);
    const res = accountResponse({
      ok: true,
      mode: 'short_code',
      pairId: created.pairId,
      uploadToken: created.uploadToken,
      redeemNonce: created.redeemNonce,
      expiresAt: created.expiresAt,
      ttlSeconds: created.ttlSeconds,
    });
    if (created.cookieSecretToSet) {
      res.cookies.set({
        ...buildBrowserRedeemCookieOptions(),
        value: created.cookieSecretToSet,
      });
    }
    return res;
  } catch (error) {
    return cloudFailure(error);
  }
}
