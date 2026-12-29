import { NextResponse } from 'next/server';
import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  extractCloudSyncToken,
  syncCloudUsageFromSession,
  syncCloudUsageWithToken,
} from '@/server/cloud';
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
  if (cloudEnabled()) {
    const syncToken = extractCloudSyncToken(req);
    if (!syncToken) {
      const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
      if (!guard.ok) {
        return accountResponse({ error: guard.error }, guard.status);
      }
    }
    try {
      const body = (await req.json()) as {
        buckets?: IncomingHourlyBucket[];
        historyBuckets?: IncomingHourlyBucket[];
        usageInsights?: UsageInsightsSummary | null;
        insights?: UsageInsightsSummary | null;
        deviceId?: string;
      };
      if (!Array.isArray(body.buckets)) {
        return accountResponse({ error: 'buckets array is required' }, 400);
      }
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId : undefined;
      const historyBuckets = Array.isArray(body.historyBuckets) ? body.historyBuckets : undefined;
      const result = syncToken
        ? await syncCloudUsageWithToken(
            syncToken,
            body.buckets,
            body.usageInsights ?? body.insights ?? null,
            { deviceId, historyBuckets },
          )
        : await syncCloudUsageFromSession(
            body.buckets,
            body.usageInsights ?? body.insights ?? null,
            { deviceId, historyBuckets },
          );
      return accountResponse(result);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return accountResponse({ error: '请求体 JSON 格式错误' }, 400);
      }
      return cloudFailure(error);
    }
  }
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
      insights?: UsageInsightsSummary | null;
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
          usageInsights: body.usageInsights ?? body.insights ?? undefined,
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
