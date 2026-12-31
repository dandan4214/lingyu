import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, getCloudPlanet, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import {
  applyPlanetSettings,
  buildPlanetSnapshot,
  loadProfile,
  PlanetSettingsLockedError,
  updatePlanetSettings,
  withAccountWriteLock,
} from '@/server/store';
import type { PlanetTheme } from '@lingyu/engine';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (cloudEnabled()) {
    try {
      const expectedEmail = req.headers.get('x-lingyu-workspace-account');
      let email: string | null = null;
      try {
        email = expectedEmail ? decodeURIComponent(expectedEmail) : null;
      } catch {
        return accountResponse({ error: '工作台账号标识无效' }, 400);
      }
      const { owner, snapshot } = await getCloudPlanet(email);
      const response = accountResponse(snapshot);
      response.headers.set('x-lingyu-planet-owner', `cloud:${owner}`);
      return response;
    } catch (error) {
      return cloudFailure(error);
    }
  }
  const account = resolveRequestAccount(req);
  const profile = loadProfile(undefined, account.id);
  return NextResponse.json(buildPlanetSnapshot(profile), {
    headers: { 'x-lingyu-planet-owner': `local:${encodeURIComponent(account.id)}` },
  });
}

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as {
      planetSeed?: string;
      themeOverride?: PlanetTheme | 'auto';
      resetDays?: boolean;
    };
    if (cloudEnabled()) {
      try {
        // Cloud settings can be changed before the first tile lights up.
        return accountResponse(await withCloudState(({ profile }) => applyPlanetSettings(profile, {
          planetSeed: body.planetSeed,
          themeOverride: body.themeOverride,
        }), true));
      } catch (error) {
        if (error instanceof PlanetSettingsLockedError) {
          return accountResponse({ error: error.message }, error.statusCode);
        }
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const snapshot = await withAccountWriteLock(
      () =>
        updatePlanetSettings(
          {
            planetSeed: body.planetSeed,
            themeOverride: body.themeOverride,
            resetDays: Boolean(body.resetDays),
          },
          { accountId: account.id },
        ),
      undefined,
      account.id,
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    const status = err instanceof PlanetSettingsLockedError ? err.statusCode : 400;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request body' },
      { status },
    );
  }
}
