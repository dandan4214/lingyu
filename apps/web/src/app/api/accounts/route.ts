import { NextResponse } from 'next/server';
import { accountResponse, cloudEnabled, cloudFailure, requireCloudAccount } from '@/server/cloud';
import type { PlanetTheme } from '@lingyu/engine';
import {
  ACCOUNT_COOKIE_NAME,
  createAccount,
  findAccountByIdOrToken,
  getAccountSummary,
  listAccountSummaries,
  renameAccount,
  resolveRequestAccount,
  setActiveAccountId,
} from '@/server/accounts';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { buildPlanetSnapshot, loadProfile } from '@/server/store';

export const dynamic = 'force-dynamic';

function attachAccountCookie(res: NextResponse, accountId: string): NextResponse {
  res.cookies.set(ACCOUNT_COOKIE_NAME, accountId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export async function GET(req: Request) {
  if (cloudEnabled()) {
    try {
      const { user } = await requireCloudAccount();
      return accountResponse({ activeAccountId: user.id, accounts: [] });
    } catch (error) {
      return cloudFailure(error);
    }
  }
  const active = resolveRequestAccount(req);
  const accounts = listAccountSummaries();
  const activeAccount = accounts.find((a) => a.id === active.id) ?? getAccountSummary(active);
  return NextResponse.json({
    activeAccountId: activeAccount.id,
    activeAccount,
    accounts,
  });
}

export async function POST(req: Request) {
  if (cloudEnabled()) return accountResponse({ error: '请通过云端账号入口登录或退出' }, 409);
  const guard = verifyLocalWriteRequest(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  try {
    const body = (await req.json()) as {
      action?: 'create' | 'switch' | 'rename';
      accountId?: string;
      displayName?: string;
      avatarEmoji?: string;
      planetSeed?: string;
      themeOverride?: PlanetTheme | 'auto';
    };

    if (body.action === 'create') {
      const created = createAccount({
        displayName: body.displayName || '',
        avatarEmoji: body.avatarEmoji,
        planetSeed: body.planetSeed,
        themeOverride: body.themeOverride,
      });
      const accounts = listAccountSummaries();
      const res = NextResponse.json({
        activeAccountId: created.account.id,
        activeAccount: created.account,
        accounts,
        snapshot: created.snapshot,
      });
      return attachAccountCookie(res, created.account.id);
    }

    if (body.action === 'switch') {
      if (!body.accountId) {
        return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
      }
      const target = findAccountByIdOrToken({ accountId: body.accountId });
      setActiveAccountId(target.id);
      const accounts = listAccountSummaries();
      const activeAccount = accounts.find((a) => a.id === target.id) ?? getAccountSummary(target);
      const snapshot = buildPlanetSnapshot(loadProfile(undefined, target.id));
      const res = NextResponse.json({
        activeAccountId: target.id,
        activeAccount,
        accounts,
        snapshot,
      });
      return attachAccountCookie(res, target.id);
    }

    if (body.action === 'rename') {
      const current = resolveRequestAccount(req);
      const targetId = body.accountId || current.id;
      const updated = renameAccount(targetId, body.displayName || '');
      const accounts = listAccountSummaries();
      return NextResponse.json({
        activeAccountId: current.id,
        activeAccount: updated,
        accounts,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '账号操作失败' },
      { status: 400 },
    );
  }
}
