import { NextResponse } from 'next/server';
import {
  classifyServerResponseCategory,
  type DiagnosticErrorCode,
  type DiagnosticStage,
} from '@lingyu/collector';
import {
  CloudError,
  accountResponse,
  cloudEnabled,
  extractCloudSyncToken,
  syncCloudUsageFromSession,
  syncCloudUsageWithToken,
} from '@/server/cloud';
import { recordServerDiagnosticSafely } from '@/server/diagnostics';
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
    let deviceId: string | undefined;
    try {
      const body = (await req.json()) as {
        buckets?: IncomingHourlyBucket[];
        historyBuckets?: IncomingHourlyBucket[];
        usageInsights?: UsageInsightsSummary | null;
        insights?: UsageInsightsSummary | null;
        deviceId?: string;
      };
      deviceId = typeof body.deviceId === 'string' ? body.deviceId : undefined;
      if (!Array.isArray(body.buckets)) {
        const diag = await recordServerDiagnosticSafely({
          stage: 'server_validate_merge',
          targetEndpoint: 'usage_hourly',
          errorCode: 'SERVER_INVALID_PAYLOAD',
          hostCategory: syncToken ? 'cli' : 'web',
          serverResponseCategory: 'http_400',
          deviceId: deviceId ?? null,
          rawTokenForAssociation: syncToken,
          useSessionAuth: !syncToken,
        });
        return accountResponse({ error: 'buckets array is required', code: 'SERVER_INVALID_PAYLOAD', ...diag }, 400);
      }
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
      if (result.receipt?.rejectedFormalKeys?.some((item) => item.reason === 'invalid')) {
        void recordServerDiagnosticSafely({
          stage: 'server_validate_merge',
          targetEndpoint: 'usage_hourly',
          errorCode: 'SERVER_BUCKET_REJECTED',
          hostCategory: syncToken ? 'cli' : 'web',
          serverResponseCategory: 'http_2xx',
          deviceId: deviceId ?? null,
          rawTokenForAssociation: syncToken,
          useSessionAuth: !syncToken,
        });
      }
      return accountResponse(result);
    } catch (error) {
      if (error instanceof SyntaxError) {
        const diag = await recordServerDiagnosticSafely({
          stage: 'server_validate_merge',
          targetEndpoint: 'usage_hourly',
          errorCode: 'SERVER_INVALID_PAYLOAD',
          hostCategory: syncToken ? 'cli' : 'web',
          serverResponseCategory: 'http_400',
          deviceId: deviceId ?? null,
          rawTokenForAssociation: syncToken,
          useSessionAuth: !syncToken,
        });
        return accountResponse({ error: '请求体 JSON 格式错误', code: 'SERVER_INVALID_PAYLOAD', ...diag }, 400);
      }
      const status = error instanceof CloudError ? error.status : 503;
      const code = error instanceof CloudError ? error.code : undefined;
      const stage: DiagnosticStage =
        status === 401 || status === 403 ? 'upload' : 'server_validate_merge';
      const errCode: DiagnosticErrorCode =
        code === 'DEVICE_REVOKED'
          ? 'DEVICE_REVOKED'
          : code === 'TOKEN_EXPIRED'
            ? 'TOKEN_EXPIRED'
            : status === 401 || status === 403
              ? 'SERVER_AUTH_REJECTED'
              : status === 409
                ? 'SERVER_MERGE_CONFLICT'
                : status === 400
                  ? 'SERVER_INVALID_PAYLOAD'
                  : 'SERVER_DB_ERROR';
      const diag = await recordServerDiagnosticSafely({
        stage,
        targetEndpoint: 'usage_hourly',
        errorCode: errCode,
        hostCategory: syncToken ? 'cli' : 'web',
        serverResponseCategory: classifyServerResponseCategory(status, code),
        retryState: status === 401 || status === 403 ? 'blocked_auth' : 'scheduled',
        deviceId: deviceId ?? null,
        rawTokenForAssociation: syncToken,
        useSessionAuth: !syncToken,
      });
      if (error instanceof CloudError) {
        return accountResponse(
          {
            error: error.message,
            ...(error.code ? { code: error.code } : {}),
            ...diag,
          },
          error.status,
        );
      }
      return accountResponse({ error: '云端请求失败，请稍后重试', ...diag }, 503);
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
      const diag = await recordServerDiagnosticSafely({
        stage: 'server_validate_merge',
        errorCode: 'SERVER_INVALID_PAYLOAD',
        hostCategory: 'cli',
        serverResponseCategory: 'http_400',
      });
      return NextResponse.json({ error: 'buckets array is required', code: 'SERVER_INVALID_PAYLOAD', ...diag }, { status: 400 });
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
  } catch {
    const diag = await recordServerDiagnosticSafely({
      stage: 'server_validate_merge',
      errorCode: 'SERVER_INVALID_PAYLOAD',
      hostCategory: 'cli',
      serverResponseCategory: 'http_400',
    });
    return NextResponse.json(
      { error: '请求格式无效，请重试', code: 'SERVER_INVALID_PAYLOAD', ...diag },
      { status: 400 },
    );
  }
}
