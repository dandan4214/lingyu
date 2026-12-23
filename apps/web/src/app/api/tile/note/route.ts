import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { applyTileDailyNote, saveTileDailyNote, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as {
      logicalDate?: string | null;
      tileIndex?: number | null;
      note?: string;
    };
    const note = typeof body?.note === 'string' ? body.note : '';
    const payload = {
      logicalDate: typeof body?.logicalDate === 'string' ? body.logicalDate : null,
      tileIndex: typeof body?.tileIndex === 'number' ? body.tileIndex : null,
      note,
    };
    if (cloudEnabled()) {
      try {
        return accountResponse(
          await withCloudState(({ profile }) => applyTileDailyNote(profile, payload), true),
        );
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const snapshot = await withAccountWriteLock(
      () => saveTileDailyNote(payload, { accountId: account.id }),
      undefined,
      account.id,
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '保存每日一句话失败' },
      { status: 400 },
    );
  }
}
