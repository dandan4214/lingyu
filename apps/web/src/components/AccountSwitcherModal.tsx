'use client';

import React, { useEffect, useState } from 'react';
import { PLANET_THEME_LABELS, type PlanetTheme } from '@lingyu/engine';
import { PIXEL_AVATAR_CHOICES, PixelAvatarIcon, PixelIcon, type PixelAvatarId } from '@/components/PixelIcons';
import type { AccountSummary } from '@/server/accounts';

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
  const [avatarId, setAvatarId] = useState<PixelAvatarId>('planet');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrMsg('请先输入新星主昵称');
      return;
    }
    setErrMsg(null);
    try {
      await onCreate({
        displayName: name.trim(),
        avatarEmoji: avatarId,
        themeOverride: 'auto',
      });
      setName('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '创建失败');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="切换星主存档卡带"
        className="px-console-chassis flex max-h-[86vh] w-full max-w-md flex-col gap-4 overflow-y-auto p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--console-ink)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <PixelIcon name="cassette" size={15} />
              <h2 className="font-pixel text-sm font-bold">切换存档</h2>
            </div>
            <p className="mt-1 text-xs opacity-75">
              每个账号独立保存星球与星系，互不影响
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="px-console-btn flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={12} />
          </button>
        </div>

        {/* 已有存档卡带列表 */}
        <div className="flex flex-col gap-2">
          <div className="font-pixel text-[11px] opacity-75">已有存档（{accounts.length}）</div>
          {accounts.map((acc) => {
            const isActive = acc.id === activeAccountId;
            return (
              <div
                key={acc.id}
                className={`px-lcd-panel flex items-center justify-between gap-2.5 p-3 ${
                  isActive ? 'outline-2 outline-[#ebb043]' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#080b12] bg-[#1b2740]">
                    <PixelAvatarIcon avatar={acc.avatarEmoji} size={24} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-[#f3ecda]">{acc.displayName}</span>
                      {isActive && (
                        <span className="border border-[#080b12] bg-[#5be37d] px-1.5 py-0.5 text-[10px] font-bold text-[#0e1a12]">
                          使用中
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--console-lcd-mute)]">
                      {acc.planetName} · {PLANET_THEME_LABELS[acc.theme]} · {acc.litDays}/30 · {fmtTokens(acc.totalTokens)}
                    </div>
                  </div>
                </div>
                {!isActive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSwitch(acc.id)}
                    className="px-btn-deck shrink-0 cursor-pointer px-3 py-1 text-xs font-bold disabled:opacity-50"
                  >
                    切换
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* 新建极简存档卡带 */}
        <form onSubmit={(e) => void handleSubmit(e)} className="px-deck-well flex flex-col gap-3 p-3.5">
          <div className="font-pixel text-xs font-bold">新建存档</div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PIXEL_AVATAR_CHOICES.map((id) => (
              <button
                key={id}
                type="button"
                aria-label={`选择像素头像 ${id}`}
                onClick={() => setAvatarId(id)}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center border-2 transition ${
                  avatarId === id
                    ? 'border-[var(--console-ink)] bg-[#ebb043] shadow-[2px_2px_0_var(--console-ink)]'
                    : 'border-[var(--console-ink)]/50 bg-[var(--console-btn-bg)] hover:border-[var(--console-ink)]'
                }`}
              >
                <PixelAvatarIcon avatar={id} size={20} />
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="输入昵称（如：工作号 / 个人号）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              className="min-w-0 flex-1 border-2 border-[var(--console-ink)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-[#ebb043]"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-console-btn-amber shrink-0 cursor-pointer px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              {busy ? '生成中…' : '创建'}
            </button>
          </div>

          {errMsg && <div className="text-[11px] font-bold text-rose-500">{errMsg}</div>}
        </form>
      </div>
    </div>
  );
}
