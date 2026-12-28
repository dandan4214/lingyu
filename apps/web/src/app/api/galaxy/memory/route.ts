import { NextResponse } from 'next/server';
import { scanLocalUsage } from '@lingyu/collector';
import { accountResponse, cloudEnabled, cloudFailure, withCloudState } from '@/server/cloud';
import { resolveRequestAccount } from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import {
  dismissMemoryPlanetOfferForProfile,
  dismissMemoryPlanetOfferLocal,
  forgeMemoryPlanetForProfile,
  forgeMemoryPlanetLocal,
  loadProfile,
  summarizePastHistoryForMemory,
  withAccountWriteLock,
} from '@/server/store';

export const dynamic = 'force-dynamic';

// 扫描近 60 天（约两个月）本机历史日志，store 层仍严格截取其中最近最多 30 个有效活跃日（≥ 1,000 Token）凝结 0 号回忆星
const MEMORY_HISTORY_SCAN_DAYS = 60;

/**
 * GET /api/galaxy/memory
 * 探测本机是否存在足够的历史 Claude Code / Codex 日志（>= 2 天），供首次引导弹窗邀请用户凝结「0 号回忆星」
 */
export async function GET(req: Request) {
  // 公网托管服务器无用户本机日志目录，直接返回不可用
  if (process.env.VERCEL === '1') {
    return NextResponse.json({
      eligible: false,
      pastDays: 0,
      totalTokens: 0,
      earliestDate: null,
      latestDate: null,
    });
  }

  try {
    const scan = scanLocalUsage({ days: MEMORY_HISTORY_SCAN_DAYS });
    const now = new Date();
    if (cloudEnabled()) {
      try {
        const summary = await withCloudState(
          ({ profile }) => summarizePastHistoryForMemory(profile, scan.buckets, now),
          false,
        );
        return accountResponse(summary);
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const profile = loadProfile(undefined, account.id);
    return NextResponse.json(summarizePastHistoryForMemory(profile, scan.buckets, now));
  } catch {
    return NextResponse.json({
      eligible: false,
      pastDays: 0,
      totalTokens: 0,
      earliestDate: null,
      latestDate: null,
    });
  }
}

/**
 * POST /api/galaxy/memory
 * action: 'forge' -> 按用户确认凝结 0 号回忆星送入个人星系（不污染第 1 颗正式星）
 * action: 'skip'  -> 用户选择从今天从零开始，永久关闭提示
 */
export async function POST(req: Request) {
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  if (process.env.VERCEL === '1') {
    return NextResponse.json({ error: '公网网页端无法读取本机历史日志，请在桌面客户端中凝结回忆星' }, { status: 400 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { action?: 'forge' | 'skip' };
    const action = body.action === 'skip' ? 'skip' : 'forge';
    const now = new Date();

    if (action === 'skip') {
      if (cloudEnabled()) {
        try {
          const snapshot = await withCloudState(
            ({ profile }) => dismissMemoryPlanetOfferForProfile(profile, now),
            true,
          );
          return accountResponse({ ok: true, skipped: true, snapshot });
        } catch (error) {
          return cloudFailure(error);
        }
      }
      const account = resolveRequestAccount(req);
      const snapshot = await withAccountWriteLock(
        () => dismissMemoryPlanetOfferLocal({ accountId: account.id, now }),
        undefined,
        account.id,
      );
      return NextResponse.json({ ok: true, skipped: true, snapshot });
    }

    const scan = scanLocalUsage({ days: MEMORY_HISTORY_SCAN_DAYS });
    if (cloudEnabled()) {
      try {
        const result = await withCloudState(
          ({ profile }) => forgeMemoryPlanetForProfile(profile, scan.buckets, now),
          true,
        );
        return accountResponse({ ok: true, ...result });
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const result = await withAccountWriteLock(
      () => forgeMemoryPlanetLocal(scan.buckets, { accountId: account.id, now }),
      undefined,
      account.id,
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '凝结回忆星失败，请稍后重试' },
      { status: 500 },
    );
  }
}
