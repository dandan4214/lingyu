import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import {
  ingestHourlyUsage,
  withAccountWriteLock,
  type IncomingHourlyBucket,
  type UsageInsightsSummary,
} from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (cloudEnabled()) return accountResponse({ error: '请在已登录的客户端同步本机日志' }, 403);
  const guard = verifyLocalWriteRequest(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const account = resolveRequestAccount(req);
    const body = (await req.json()) as {
      buckets?: IncomingHourlyBucket[];
      mode?: 'set' | 'add';
      usageInsights?: UsageInsightsSummary | null;
    };
    if (!Array.isArray(body.buckets)) {
      return NextResponse.json({ error: 'buckets array is required' }, { status: 400 });
    }
    const result = await withAccountWriteLock(
      () =>
        ingestHourlyUsage(body.buckets!, {
          mode: body.mode === 'add' ? 'add' : 'set',
          accountId: account.id,
          source: 'collector',
          deferUntilAdopted: true,
          usageInsights: body.usageInsights ?? undefined,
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
