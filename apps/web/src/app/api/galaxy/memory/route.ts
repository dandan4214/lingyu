import { NextResponse } from 'next/server';
import { scanLocalUsage } from '@lingyu/collector';
import {
  accountResponse,
  clearCloudMemoryHistoryPool,
  cloudEnabled,
  cloudFailure,
  sanitizeIncomingBuckets,
  withCloudState,
} from '@/server/cloud';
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
  // 公网托管服务器无用户本机日志目录，优先检查云端搭桥回传的历史小时桶
  if (process.env.VERCEL === '1') {
    if (cloudEnabled()) {
      try {
        const now = new Date();
        const summary = await withCloudState(
          ({ profile, zone }) => summarizePastHistoryForMemory(profile, profile.bridgePastBuckets ?? [], now, zone),
          false,
        );
        return accountResponse(summary);
      } catch (error) {
        return cloudFailure(error);
      }
    }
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
          ({ profile, zone }) =>
            summarizePastHistoryForMemory(
              profile,
              scan.buckets.length > 0 ? scan.buckets : (profile.bridgePastBuckets ?? []),
              now,
              zone,
            ),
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
  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'forge' | 'skip';
      memorySeed?: string;
      memoryTheme?: 'auto' | 'terran' | 'archipelago' | 'desert_oasis' | 'frost_tundra' | 'volcanic' | 'ice_fire' | 'toxic_mire' | 'astral_sea';
      historyBuckets?: Array<{ logicalDate: string; hour: number; tokens: number }>;
    };
    const action = body.action === 'skip' ? 'skip' : 'forge';
    const seedOverride = typeof body.memorySeed === 'string' && body.memorySeed.trim() ? body.memorySeed.trim().slice(0, 64) : undefined;
    const themeOverride = typeof body.memoryTheme === 'string' ? body.memoryTheme : undefined;
    const explicitHistoryBuckets = Array.isArray(body.historyBuckets)
      ? sanitizeIncomingBuckets(body.historyBuckets)
      : [];
    const forgeOpts = seedOverride || themeOverride ? { seedOverride, themeOverride } : undefined;
    const now = new Date();

    if (action === 'skip') {
      if (cloudEnabled()) {
        try {
          const snapshot = await withCloudState(
            (state) => {
              clearCloudMemoryHistoryPool(state);
              return dismissMemoryPlanetOfferForProfile(state.profile, now, state.zone);
            },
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

    if (process.env.VERCEL === '1') {
      if (!cloudEnabled()) {
        return NextResponse.json({ error: '公网网页端无法读取本机历史日志，请在桌面客户端中凝结回忆星' }, { status: 400 });
      }
      try {
        const result = await withCloudState(
          (state) => {
            const res = forgeMemoryPlanetForProfile(
              state.profile,
              explicitHistoryBuckets.length > 0 ? explicitHistoryBuckets : (state.profile.bridgePastBuckets ?? []),
              now,
              { ...(forgeOpts ?? {}), timeZone: state.zone },
            );
            clearCloudMemoryHistoryPool(state);
            return res;
          },
          true,
        );
        return accountResponse({ ok: true, ...result });
      } catch (error) {
        return cloudFailure(error);
      }
    }

    const scan = explicitHistoryBuckets.length > 0 ? null : scanLocalUsage({ days: MEMORY_HISTORY_SCAN_DAYS });
    if (cloudEnabled()) {
      try {
        const result = await withCloudState(
          (state) => {
            const res = forgeMemoryPlanetForProfile(
              state.profile,
              explicitHistoryBuckets.length > 0
                ? explicitHistoryBuckets
                : scan && scan.buckets.length > 0
                  ? scan.buckets
                  : (state.profile.bridgePastBuckets ?? []),
              now,
              { ...(forgeOpts ?? {}), timeZone: state.zone },
            );
            clearCloudMemoryHistoryPool(state);
            return res;
          },
          true,
        );
        return accountResponse({ ok: true, ...result });
      } catch (error) {
        return cloudFailure(error);
      }
    }
    const account = resolveRequestAccount(req);
    const result = await withAccountWriteLock(
      () =>
        forgeMemoryPlanetLocal(
          explicitHistoryBuckets.length > 0 ? explicitHistoryBuckets : (scan?.buckets ?? []),
          { accountId: account.id, now },
        ),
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
