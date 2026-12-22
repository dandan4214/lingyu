'use client';

import React, { useState } from 'react';
import { PLANET_THEME_LABELS, type PlanetTheme } from '@lingyu/engine';
import type { AccountSummary } from '@/server/accounts';

const ALL_THEMES: PlanetTheme[] = [
  'terran',
  'archipelago',
  'desert_oasis',
  'frost_tundra',
  'volcanic',
  'ice_fire',
  'toxic_mire',
  'astral_sea',
];

const AVATAR_CHOICES = ['🪐', '🚀', '🌙', '🌋', '❄️', '🏝️', '🍄', '✨'];

function fmtTokens(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

export interface AccountSwitcherModalProps {
  open: boolean;
  accounts: AccountSummary[];
  activeAccountId: string;
  busy: boolean;
  onClose: () => void;
  onSwitch: (accountId: string) => Promise<void>;
  onCreate: (input: {
    displayName: string;
    avatarEmoji: string;
    themeOverride: PlanetTheme | 'auto';
  }) => Promise<void>;
}

export default function AccountSwitcherModal({
  open,
  accounts,
  activeAccountId,
  busy,
  onClose,
  onSwitch,
  onCreate,
}: AccountSwitcherModalProps) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🚀');
  const [theme, setTheme] = useState<PlanetTheme | 'auto'>('auto');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrMsg('请先输入新账号昵称');
      return;
    }
    setErrMsg(null);
    try {
      await onCreate({
        displayName: name.trim(),
        avatarEmoji: emoji,
        themeOverride: theme,
      });
      setName('');
      setTheme('auto');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '创建失败');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 text-[var(--fg)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">👤 分账号专属星球仓库</h2>
            <p className="mt-0.5 text-xs text-[var(--mute)]">
              每个账号独立存储专属星球类型、30 块地皮进度与个人星系，数据完全隔离互不串扰。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--mute)] hover:bg-[var(--pill)] hover:text-[var(--fg)]"
          >
            ✕
          </button>
        </div>

        {/* 已有账号列表 */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-semibold text-[var(--mute)]">已创建的星主账号（{accounts.length}）</div>
          <div className="flex flex-col gap-2">
            {accounts.map((acc) => {
              const isActive = acc.id === activeAccountId;
              const cliCmd =
                acc.id === 'default'
                  ? 'pnpm collect'
                  : `pnpm collect -- --token ${acc.syncToken}`;
              return (
                <div
                  key={acc.id}
                  className={`flex flex-col gap-2 rounded-xl border p-3 transition ${
                    isActive
                      ? 'border-amber-500/70 bg-amber-500/8'
                      : 'border-[var(--line)] bg-[var(--bg)]/60 hover:border-[var(--fg)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--pill)] text-lg">
                        {acc.avatarEmoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold">{acc.displayName}</span>
                          {isActive && (
                            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                              当前登录
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-[var(--mute)]">
                          {acc.planetName} · {PLANET_THEME_LABELS[acc.theme]} · {acc.litDays}/30 天 · 星系 {acc.archivedCount} 颗 · {fmtTokens(acc.totalTokens)}
                        </div>
                      </div>
                    </div>
                    {!isActive && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSwitch(acc.id)}
                        className="shrink-0 cursor-pointer rounded-full bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)] hover:opacity-90 disabled:opacity-50"
                      >
                        切换
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--card)]/80 px-2.5 py-1.5 font-mono text-[10px] text-[var(--mute)]">
                    <span className="truncate">{cliCmd}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(cliCmd);
                        setCopiedId(acc.id);
                        setTimeout(() => setCopiedId((prev) => (prev === acc.id ? null : prev)), 1800);
                      }}
                      className="shrink-0 cursor-pointer rounded bg-[var(--pill)] px-2 py-0.5 text-[10px] text-[var(--fg)] hover:opacity-80"
                    >
                      {copiedId === acc.id ? '已复制 ✓' : '复制同步命令'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 新建独立账号 */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)]/50 p-3.5">
          <div className="text-xs font-semibold">✨ 新建账号（开启一颗独属于该账号的星球）</div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AVATAR_CHOICES.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border text-sm transition ${
                  emoji === em
                    ? 'border-amber-500 bg-amber-500/15'
                    : 'border-[var(--line)] bg-[var(--card)] hover:bg-[var(--pill)]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              placeholder="输入账号昵称（如：工作号 / 个人号）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs outline-none focus:border-amber-500"
            />
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as PlanetTheme | 'auto')}
              className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs"
            >
              <option value="auto">专属星球类型：随机抽选</option>
              {ALL_THEMES.map((th) => (
                <option key={th} value={th}>
                  {PLANET_THEME_LABELS[th]}
                </option>
              ))}
            </select>
          </div>

          {errMsg && <div className="text-[11px] text-rose-500">{errMsg}</div>}

          <button
            type="submit"
            disabled={busy}
            className="w-full cursor-pointer rounded-xl bg-amber-500 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
          >
            {busy ? '正在生成专属星球…' : '✨ 创建账号并进入专属星球'}
          </button>
        </form>
      </div>
    </div>
  );
}
