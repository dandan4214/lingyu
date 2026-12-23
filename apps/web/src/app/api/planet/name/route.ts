import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import {
  applyPlanetName,
  lockPlanetName,
  PlanetNameLockedError,
  withAccountWriteLock,
} from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as { name?: string };
    const name = typeof body?.name === 'string' ? body.name : '';
    if (cloudEnabled()) {
      try {
        return accountResponse(
          await withCloudState(({ profile }) => applyPlanetName(profile, name), true),
        );
      } catch (error) {
        if (error instanceof PlanetNameLockedError) {
          return accountResponse({ error: error.message }, error.statusCode);
        }
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const snapshot = await withAccountWriteLock(
      () => lockPlanetName(name, { accountId: account.id }),
      undefined,
      account.id,
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    const status = err instanceof PlanetNameLockedError ? err.statusCode : 400;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '命名失败' },
      { status },
    );
  }
}
