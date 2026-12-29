import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { sealPlanet } from '@/server/store';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { sealCurrentPlanetAndStartNext, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as {
      nextSeed?: string;
      force?: boolean;
    };
    if (cloudEnabled()) {
      try {
        return accountResponse(await withCloudState(({ profile, zone }, accountId) => ({
          accountId,
          ...sealPlanet(profile, { nextSeed: body.nextSeed, deferUntilAdopted: true, timeZone: zone }),
        }), true));
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('当前仅点亮')) {
          return accountResponse({ error: error.message }, 400);
        }
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    // 生产环境禁止通过 force 跳过 30 天全亮封存门槛
    const allowForce = process.env.NODE_ENV !== 'production' && Boolean(body.force);
    const result = await withAccountWriteLock(
      () =>
        sealCurrentPlanetAndStartNext({
          nextSeed: body.nextSeed,
          force: allowForce,
          deferUntilAdopted: true,
          accountId: account.id,
        }),
      undefined,
      account.id,
    );
    return NextResponse.json({ accountId: account.id, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '封存星球失败' },
      { status: 400 },
    );
  }
}
