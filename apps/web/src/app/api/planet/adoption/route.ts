import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { applyAdoptionDraw, loadProfile, PlanetAdoptionConflictError, saveProfile, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const guard = verifyLocalWriteRequest(request, { allowSyncToken: false });
  if (!guard.ok) return accountResponse({ error: guard.error }, guard.status);

  const body = await request.json().catch(() => null);
  if (body?.action !== 'open' && body?.action !== 'refresh') {
    return accountResponse({ error: '无效的寻星操作' }, 400);
  }
  const refresh = body.action === 'refresh';

  try {
    if (cloudEnabled()) {
      return accountResponse(await withCloudState(
        ({ profile }) => applyAdoptionDraw(profile, refresh),
        true,
      ));
    }
    const { id } = resolveRequestAccount(request);
    const draw = await withAccountWriteLock(() => {
      const profile = loadProfile(undefined, id);
      const result = applyAdoptionDraw(profile, refresh);
      saveProfile(profile, undefined, id);
      return result;
    }, undefined, id);
    return accountResponse(draw);
  } catch (error) {
    if (error instanceof PlanetAdoptionConflictError) {
      return accountResponse({ error: error.message }, error.statusCode);
    }
    return cloudFailure(error);
  }
}
