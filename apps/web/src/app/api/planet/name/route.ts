import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import {
  applyPlanetName,
  lockPlanetName,
  PlanetNameLockedError,
  PlanetAdoptionConflictError,
  withAccountWriteLock,
} from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as { name?: string; candidateIndex?: number; candidateSeed?: string; roundId?: string };
    const name = typeof body?.name === 'string' ? body.name : '';
    const candidateIndex =
      body?.candidateIndex === undefined || body?.candidateIndex === null
        ? undefined
        : Number(body.candidateIndex);
    const selection = {
      candidateIndex,
      candidateSeed: body?.candidateSeed,
      roundId: body?.roundId,
    };
    if (cloudEnabled()) {
      try {
        return accountResponse(
          await withCloudState(
            ({ profile, zone }) => applyPlanetName(profile, name, new Date(), { ...selection, timeZone: zone }),
            true,
          ),
        );
      } catch (error) {
        if (error instanceof PlanetNameLockedError || error instanceof PlanetAdoptionConflictError) {
          return accountResponse({ error: error.message }, error.statusCode);
        }
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const snapshot = await withAccountWriteLock(
      () => lockPlanetName(name, { accountId: account.id, ...selection }),
      undefined,
      account.id,
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    const status = err instanceof PlanetNameLockedError || err instanceof PlanetAdoptionConflictError ? err.statusCode : 400;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '命名失败' },
      { status },
    );
  }
}
