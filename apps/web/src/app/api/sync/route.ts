import { NextResponse } from 'next/server';
import {
  classifyServerResponseCategory,
  deriveHostCategoryFromTools,
  scanLocalUsage,
  type DiagnosticErrorCode,
  type DiagnosticStage,
  type ScanResult,
} from '@lingyu/collector';
import {
  CloudError,
  accountResponse,
  cloudEnabled,
  getInstallationId,
  requireCloudAccount,
  syncCloudUsage,
  withCloudState,
} from '@/server/cloud';
import { recordServerDiagnosticSafely } from '@/server/diagnostics';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { buildPlanetSnapshot, ingestHourlyUsage, loadProfile, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

async function maybeRecordScanDiagnostics(scan: ScanResult, useSessionAuth: boolean) {
  const d = scan.diagnostics;
  if (!d) return { diagId: null as string | null, diagStage: null as DiagnosticStage | null, diagErrorCode: null as DiagnosticErrorCode | null };
  const hostCategory = deriveHostCategoryFromTools(
    d.affectedTools.length > 0 ? d.affectedTools : scan.insights.detectedTools,
    'desktop',
  );
  let stage: DiagnosticStage | null = null;
  let errorCode: DiagnosticErrorCode | null = null;
  if (d.sqliteErrors > 0) {
    stage = 'read_parse';
    errorCode = 'SQLITE_READ_ERROR';
  } else if (d.readErrors > 0) {
    stage = 'read_parse';
    errorCode = 'LOG_READ_ERROR';
  } else if (d.parseErrors > 0) {
    stage = 'read_parse';
    errorCode = 'LOG_PARSE_ERROR';
  } else if (d.unreadableDirs > 0) {
    stage = 'detect_host';
    errorCode = 'HOST_DIR_UNREADABLE';
  }
  if (!stage || !errorCode) {
    return { diagId: null, diagStage: null, diagErrorCode: null };
  }
  const recorded = await recordServerDiagnosticSafely({
    stage,
    targetEndpoint: 'local_collector',
    errorCode,
    hostCategory,
    serverResponseCategory: 'http_2xx',
    deviceId: getInstallationId(),
    useSessionAuth,
  });
  return { diagId: recorded.diagId, diagStage: stage, diagErrorCode: errorCode };
}

/**
 * 本地一键扫描本机 7 类 AI 编程工具日志并定向写入当前登录账号的星球档案（纯数字、零隐私上传）
 */
export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { days?: number; intent?: string };
    const automatic = body.intent !== 'binding' && body.intent !== 'manual';
    const days = typeof body.days === 'number' && Number.isFinite(body.days) ? Math.max(1, Math.min(90, body.days)) : 30;
    if (cloudEnabled()) {
      try {
        const { user } = await requireCloudAccount();
        // 公网托管网页端没有本机 AI 工具日志目录，直接安全返回当前账号即可
        if (process.env.VERCEL === '1') {
          return accountResponse({
            accountId: user.id,
            cloudWeb: true,
            claudeFilesScanned: 0,
            codexFilesScanned: 0,
            antigravityFilesScanned: 0,
            workbuddyFilesScanned: 0,
            geminiFilesScanned: 0,
            opencodeFilesScanned: 0,
            clineFilesScanned: 0,
            rawEntriesFound: 0,
            bucketsScanned: 0,
            totalEffectiveTokens: 0,
            usageInsights: null,
          });
        }
        let accountZone: string | undefined;
        if (automatic) {
          const info = await withCloudState(({ profile, zone }) => ({
            zone,
            snapshot: buildPlanetSnapshot(profile, new Date(), zone),
          }));
          accountZone = info.zone;
          if (!info.snapshot.planetNameLocked) {
            return accountResponse({ accountId: user.id, snapshot: info.snapshot });
          }
        } else {
          accountZone = await withCloudState(({ zone }) => zone, false);
        }
        const scan = scanLocalUsage({ days, timeZone: accountZone });
        const scanDiag = await maybeRecordScanDiagnostics(scan, true);
        return accountResponse({
          claudeFilesScanned: scan.claudeFilesScanned,
          codexFilesScanned: scan.codexFilesScanned,
          antigravityFilesScanned: scan.antigravityFilesScanned,
          workbuddyFilesScanned: scan.workbuddyFilesScanned,
          geminiFilesScanned: scan.geminiFilesScanned,
          opencodeFilesScanned: scan.opencodeFilesScanned,
          clineFilesScanned: scan.clineFilesScanned,
          rawEntriesFound: scan.rawEntriesFound,
          bucketsScanned: scan.buckets.length,
          totalEffectiveTokens: scan.totalEffectiveTokens,
          scanDiagnostics: scan.diagnostics,
          ...(scanDiag.diagId ? { diagId: scanDiag.diagId, diagStage: scanDiag.diagStage, diagErrorCode: scanDiag.diagErrorCode, diagRecorded: true } : {}),
          usageInsights: scan.insights,
          ...(await syncCloudUsage(scan.buckets, scan.insights)),
        });
      } catch (error) {
        const status = error instanceof CloudError ? error.status : 503;
        const code = error instanceof CloudError ? error.code : undefined;
        const diag = await recordServerDiagnosticSafely({
          stage: status === 401 || status === 403 ? 'upload' : 'server_validate_merge',
          targetEndpoint: 'local_sync',
          errorCode: status === 401 || status === 403 ? 'SERVER_AUTH_REJECTED' : status === 409 ? 'SERVER_MERGE_CONFLICT' : 'SERVER_DB_ERROR',
          hostCategory: 'desktop',
          serverResponseCategory: classifyServerResponseCategory(status, code),
          retryState: status === 401 || status === 403 ? 'blocked_auth' : 'scheduled',
          deviceId: getInstallationId(),
          useSessionAuth: true,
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
        return accountResponse({ error: '云端同步暂不可用，请稍后重试', ...diag }, 503);
      }
    }
    const account = resolveRequestAccount(req);
    if (automatic) {
      const snapshot = buildPlanetSnapshot(loadProfile(undefined, account.id));
      if (!snapshot.planetNameLocked) return NextResponse.json({ accountId: account.id, snapshot });
    }
    const scan = scanLocalUsage({ days });
    const scanDiag = await maybeRecordScanDiagnostics(scan, false);
    const ingested = await withAccountWriteLock(
      () =>
        ingestHourlyUsage(scan.buckets, {
          mode: 'set',
          accountId: account.id,
          source: 'collector',
          deferUntilAdopted: true,
          usageInsights: scan.insights,
        }),
      undefined,
      account.id,
    );
    return NextResponse.json({
      accountId: account.id,
      claudeFilesScanned: scan.claudeFilesScanned,
      codexFilesScanned: scan.codexFilesScanned,
      antigravityFilesScanned: scan.antigravityFilesScanned,
      workbuddyFilesScanned: scan.workbuddyFilesScanned,
      geminiFilesScanned: scan.geminiFilesScanned,
      opencodeFilesScanned: scan.opencodeFilesScanned,
      clineFilesScanned: scan.clineFilesScanned,
      rawEntriesFound: scan.rawEntriesFound,
      bucketsScanned: scan.buckets.length,
      totalEffectiveTokens: scan.totalEffectiveTokens,
      scanDiagnostics: scan.diagnostics,
      ...(scanDiag.diagId ? { diagId: scanDiag.diagId, diagStage: scanDiag.diagStage, diagErrorCode: scanDiag.diagErrorCode, diagRecorded: true } : {}),
      usageInsights: scan.insights,
      ...ingested,
    });
  } catch {
    const diag = await recordServerDiagnosticSafely({
      stage: 'aggregate',
      targetEndpoint: 'local_collector',
      errorCode: 'AGGREGATE_ERROR',
      hostCategory: 'desktop',
      serverResponseCategory: 'http_5xx',
    });
    return NextResponse.json(
      { error: '本地日志扫描同步失败，请稍后重试', code: 'AGGREGATE_ERROR', ...diag },
      { status: 500 },
    );
  }
}
