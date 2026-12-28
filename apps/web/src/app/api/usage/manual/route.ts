import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, mergeCloudUsage, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { getLogicalDate, ingestHourlyUsage, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as {
      logicalDate?: string;
      hour?: number;
      tokens?: number;
      mode?: 'add' | 'set';
    };
    const tokens = Number(body.tokens);
    if (!Number.isFinite(tokens) || tokens < 0) {
      return NextResponse.json({ error: 'tokens must be a non-negative number' }, { status: 400 });
    }
    const now = new Date();
    const todayLogicalDate = getLogicalDate(now);
    const logicalDate =
      typeof body.logicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.logicalDate)
        ? body.logicalDate
        : todayLogicalDate;

    // P1-4：真实模式手动录入仅允许补录今日逻辑日，防止伪造历史日期刷满 30 天
    if (logicalDate !== todayLogicalDate) {
      return NextResponse.json(
        { error: `真实模式仅允许手动补录今日（${todayLogicalDate}）Token，不支持修改历史日期` },
        { status: 400 },
      );
    }

    const hour =
      typeof body.hour === 'number' && Number.isInteger(body.hour) && body.hour >= 0 && body.hour <= 23
        ? body.hour
        : now.getHours();

    if (cloudEnabled()) {
      try {
        const result = await withCloudState((state, accountId) => ({
          accountId,
          ...mergeCloudUsage(state, [{ logicalDate, hour, tokens }], {
            manualMode: body.mode === 'set' ? 'set' : 'add',
          }, now),
        }), true);
        return accountResponse(result);
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const result = await withAccountWriteLock(
      () =>
        ingestHourlyUsage([{ logicalDate, hour, tokens }], {
          mode: body.mode === 'set' ? 'set' : 'add',
          now,
          accountId: account.id,
          source: 'manual',
          deferUntilAdopted: true,
        }),
      undefined,
      account.id,
    );
    return NextResponse.json({ accountId: account.id, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request body' },
      { status: 400 },
    );
  }
}
