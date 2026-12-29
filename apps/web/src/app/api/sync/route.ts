import { NextResponse } from 'next/server';
import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  getCloudPlanet,
  requireCloudAccount,
  syncCloudUsage,
  withCloudState,
} from '@/server/cloud';
import { scanLocalUsage } from '@lingyu/collector';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { buildPlanetSnapshot, ingestHourlyUsage, loadProfile, withAccountWriteLock } from '@/server/store';

export const dynamic = 'force-dynamic';

/**
 * 本地一键扫描本机 Claude Code / Codex 日志并定向写入当前登录账号的星球档案（纯数字、零隐私上传）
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
        return accountResponse({
          claudeFilesScanned: scan.claudeFilesScanned,
          codexFilesScanned: scan.codexFilesScanned,
          antigravityFilesScanned: scan.antigravityFilesScanned,
          workbuddyFilesScanned: scan.workbuddyFilesScanned,
          geminiFilesScanned: scan.geminiFilesScanned,
          opencodeFilesScanned: scan.opencodeFilesScanned,
          clineFilesScanned: scan.clineFilesScanned,
          bucketsScanned: scan.buckets.length,
          totalEffectiveTokens: scan.totalEffectiveTokens,
          usageInsights: scan.insights,
          ...(await syncCloudUsage(scan.buckets, scan.insights)),
        });
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    if (automatic) {
      const snapshot = buildPlanetSnapshot(loadProfile(undefined, account.id));
      if (!snapshot.planetNameLocked) return NextResponse.json({ accountId: account.id, snapshot });
    }
    const scan = scanLocalUsage({ days });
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
      bucketsScanned: scan.buckets.length,
      totalEffectiveTokens: scan.totalEffectiveTokens,
      usageInsights: scan.insights,
      ...ingested,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '本地日志扫描同步失败' },
      { status: 500 },
    );
  }
}
