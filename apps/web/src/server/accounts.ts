import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { generatePlanet, type PlanetTheme } from '@lingyu/engine';
import {
  buildPlanetSnapshot,
  DEFAULT_ACCOUNT_ID,
  loadProfile,
  resolveDataRootDir,
  sanitizeAccountId,
  saveProfile,
  type PlanetSnapshotResponse,
} from './store.ts';

export const ACCOUNT_COOKIE_NAME = 'lingyu_account_id';

export interface AccountRecord {
  id: string;
  displayName: string;
  avatarEmoji: string;
  /** 账号专属本地/云端同步令牌（供 CLI / 桌宠定向写入该账号星球） */
  syncToken: string;
  createdAt: string;
}

export interface AccountSummary extends AccountRecord {
  planetNumber: number;
  planetSeed: string;
  planetName: string;
  theme: PlanetTheme;
  themeOverride: PlanetTheme | 'auto';
  litDays: number;
  totalTokens: number;
  archivedCount: number;
}

interface AccountsRegistryFile {
  activeAccountId?: string;
  accounts: AccountRecord[];
}

function resolveAccountsFilePath(customDir?: string): string {
  return path.join(resolveDataRootDir(customDir), 'accounts.json');
}

function makeDefaultAccount(): AccountRecord {
  return {
    id: DEFAULT_ACCOUNT_ID,
    displayName: '默认星主',
    avatarEmoji: '🪐',
    syncToken: `ly_tok_${crypto.randomBytes(12).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
}

function saveAccountsFile(data: AccountsRegistryFile, customDir?: string): void {
  const filePath = resolveAccountsFilePath(customDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function loadAccounts(customDir?: string): AccountRecord[] {
  const filePath = resolveAccountsFilePath(customDir);
  if (!fs.existsSync(filePath)) {
    const initial: AccountsRegistryFile = { accounts: [makeDefaultAccount()] };
    saveAccountsFile(initial, customDir);
    return initial.accounts;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<AccountsRegistryFile>;
    const list = Array.isArray(parsed.accounts) ? parsed.accounts.filter((a) => a && typeof a.id === 'string') : [];
    const hasDefault = list.some((a) => a.id === DEFAULT_ACCOUNT_ID);
    const normalized = hasDefault ? list : [makeDefaultAccount(), ...list];
    if (!hasDefault) {
      saveAccountsFile({ accounts: normalized }, customDir);
    }
    return normalized;
  } catch {
    const fallback: AccountsRegistryFile = { accounts: [makeDefaultAccount()] };
    saveAccountsFile(fallback, customDir);
    return fallback.accounts;
  }
}

export function getAccountSummary(account: AccountRecord, customDir?: string, now = new Date()): AccountSummary {
  const profile = loadProfile(customDir, account.id);
  const snap = buildPlanetSnapshot(profile, now);
  const planet = generatePlanet(
    snap.planetSeed,
    snap.themeOverride === 'auto' ? {} : { themeOverride: snap.themeOverride },
  );
  return {
    ...account,
    planetNumber: snap.planetNumber,
    planetSeed: snap.planetSeed,
    planetName: snap.planetName || planet.name,
    theme: planet.theme,
    themeOverride: snap.themeOverride,
    litDays: snap.litDays,
    totalTokens: snap.totalTokens,
    archivedCount: snap.archivedPlanets.length,
  };
}

export function listAccountSummaries(customDir?: string, now = new Date()): AccountSummary[] {
  return loadAccounts(customDir).map((acc) => getAccountSummary(acc, customDir, now));
}

/**
 * 创建全新独立账号，并立刻初始化独属于该账号的星球种子、生态母题与独立存档目录
 */
export function createAccount(
  input: {
    displayName: string;
    avatarEmoji?: string;
    planetSeed?: string;
    themeOverride?: PlanetTheme | 'auto';
  },
  options: { customDir?: string; now?: Date } = {},
): { account: AccountSummary; snapshot: PlanetSnapshotResponse } {
  const now = options.now ?? new Date();
  const displayName = input.displayName.trim().slice(0, 24);
  if (!displayName) {
    throw new Error('请填写账号昵称');
  }

  const accounts = loadAccounts(options.customDir);
  const id = `acc_${crypto.randomBytes(4).toString('hex')}`;
  const avatarEmoji = (input.avatarEmoji || '✨').trim().slice(0, 4) || '✨';
  const account: AccountRecord = {
    id,
    displayName,
    avatarEmoji,
    syncToken: `ly_tok_${crypto.randomBytes(12).toString('hex')}`,
    createdAt: now.toISOString(),
  };

  // 初始化该账号完全独立的星球档案（每个账号拥有独属于自己的随机种子 / 生态母题）
  const profile = loadProfile(options.customDir, id);
  const customSeed = input.planetSeed?.trim().slice(0, 48);
  if (customSeed) {
    profile.planetSeed = customSeed;
  }
  if (input.themeOverride) {
    profile.themeOverride = input.themeOverride;
  }
  saveProfile(profile, options.customDir, id);

  accounts.push(account);
  saveAccountsFile({ activeAccountId: account.id, accounts }, options.customDir);

  return {
    account: getAccountSummary(account, options.customDir, now),
    snapshot: buildPlanetSnapshot(profile, now),
  };
}

export function setActiveAccountId(accountId: string, customDir?: string): AccountRecord {
  const accounts = loadAccounts(customDir);
  const safeId = sanitizeAccountId(accountId);
  const target = accounts.find((a) => a.id === safeId) ?? accounts.find((a) => a.id === DEFAULT_ACCOUNT_ID) ?? accounts[0]!;
  saveAccountsFile({ activeAccountId: target.id, accounts }, customDir);
  return target;
}

export function renameAccount(
  accountId: string,
  displayName: string,
  options: { customDir?: string; now?: Date } = {},
): AccountSummary {
  const safeId = sanitizeAccountId(accountId);
  const trimmed = displayName.trim().slice(0, 24);
  if (!trimmed) throw new Error('昵称不能为空');
  const accounts = loadAccounts(options.customDir);
  const target = accounts.find((a) => a.id === safeId);
  if (!target) throw new Error('目标账号不存在');
  target.displayName = trimmed;
  saveAccountsFile({ accounts }, options.customDir);
  return getAccountSummary(target, options.customDir, options.now ?? new Date());
}

export function findAccountByIdOrToken(
  opts: { accountId?: string | null; syncToken?: string | null },
  customDir?: string,
): AccountRecord {
  const accounts = loadAccounts(customDir);
  if (opts.syncToken) {
    const byToken = accounts.find((a) => a.syncToken === opts.syncToken);
    if (byToken) return byToken;
  }
  if (opts.accountId) {
    const safeId = sanitizeAccountId(opts.accountId);
    const byId = accounts.find((a) => a.id === safeId);
    if (byId) return byId;
  }
  return accounts.find((a) => a.id === DEFAULT_ACCOUNT_ID) ?? accounts[0]!;
}

function parseCookieHeader(cookieHeader: string | null, key: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === key) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * 统一解析当前 HTTP 请求归属的账号：
 * 优先级：Bearer/x-lingyu-token 同步令牌 > x-lingyu-account 请求头 > lingyu_account_id Cookie > 默认主账号
 */
export function resolveRequestAccount(req: Request, customDir?: string): AccountRecord {
  const auth = req.headers.get('authorization');
  const bearer = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null;
  const tokenHeader = req.headers.get('x-lingyu-token')?.trim() || bearer;
  const accountHeader = req.headers.get('x-lingyu-account')?.trim() || null;
  const cookieAccount = parseCookieHeader(req.headers.get('cookie'), ACCOUNT_COOKIE_NAME);

  return findAccountByIdOrToken(
    {
      syncToken: tokenHeader,
      accountId: accountHeader || cookieAccount,
    },
    customDir,
  );
}
