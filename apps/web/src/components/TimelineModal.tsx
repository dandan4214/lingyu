'use client';

import React, { useMemo } from 'react';
import type { AmbienceType, MediumType } from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';

export interface TimelineDayItem {
  tileIndex: number;
  revealOrder: number;
  medium: MediumType;
  lit: boolean;
  frozen: boolean;
  logicalDate: string | null;
  tokens: number;
  title: string;
  ambience: AmbienceType;
  hourly: Record<string, number>;
}

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

const AMB_ICON: Record<AmbienceType, string> = {
  morning: '🌅',
  noon: '☀️',
  dusk: '🌇',
  night: '🌙',
};

export function TimelineModal({
  open,
  planetName,
  items,
  onClose,
  onSelectTile,
}: {
  open: boolean;
  planetName: string;
  items: TimelineDayItem[];
  onClose: () => void;
  onSelectTile: (tileIndex: number) => void;
}) {
  const ordered = useMemo(() => [...items].sort((a, b) => a.revealOrder - b.revealOrder), [items]);

  // 汇总 0..23 小时作息分布
  const hourlyTotals = useMemo(() => {
    const arr = new Array<number>(24).fill(0);
    for (const it of items) {
      if (!it.lit) continue;
      for (const [hStr, tok] of Object.entries(it.hourly)) {
        const h = Number(hStr);
        if (Number.isInteger(h) && h >= 0 && h < 24 && Number.isFinite(tok) && tok > 0) {
          arr[h] = (arr[h] ?? 0) + tok;
        }
      }
    }
    return arr;
  }, [items]);

  const maxHourVal = Math.max(1, ...hourlyTotals);
  const litCount = items.filter((i) => i.lit).length;
  const totalTokens = items.reduce((acc, i) => acc + (i.lit ? i.tokens : 0), 0);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-semibold">📅 {planetName} · 30 天成长时间轴</h2>
            <p className="text-xs text-[var(--mute)]">
              已点亮 {litCount} / 30 天 · 累计有效 Token {fmtTokens(totalTokens)} · 点击任意已亮日期直达生态箱
            </p>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-full border border-[var(--line)] px-3 py-1 text-xs text-[var(--mute)] hover:text-[var(--fg)]"
          >
            关闭 ✕
          </button>
        </div>

        {/* 24 小时作息热力图 */}
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)]/70 bg-[var(--bg)]/60 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">⏱️ 24 小时 AI 编码作息热力图</span>
            <span className="text-[11px] text-[var(--mute)]">
              🌅 05–10 清晨 · ☀️ 11–16 正午 · 🌇 17–20 黄昏 · 🌙 21–04 深夜
            </span>
          </div>
          <div className="grid h-24 grid-cols-24 items-end gap-1 pt-2">
            {hourlyTotals.map((val, hour) => {
              const pct = val > 0 ? Math.max(10, Math.round((val / maxHourVal) * 100)) : 4;
              const barCol =
                hour >= 5 && hour <= 10
                  ? 'bg-amber-400/85'
                  : hour >= 11 && hour <= 16
                    ? 'bg-sky-400/85'
                    : hour >= 17 && hour <= 20
                      ? 'bg-orange-400/85'
                      : 'bg-indigo-400/85';
              return (
                <div key={hour} className="flex h-full flex-col items-center justify-end gap-1">
                  <div
                    title={`${String(hour).padStart(2, '0')}:00 · ${fmtTokens(val)} Token`}
                    style={{ height: `${pct}%` }}
                    className={`w-full rounded-t-sm transition-all ${val > 0 ? barCol : 'bg-[var(--line)]/50'}`}
                  />
                  <span className="font-mono text-[9px] text-[var(--mute)]">
                    {hour % 4 === 0 ? String(hour).padStart(2, '0') : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 30 格成长时间轴 */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {ordered.map((it) => {
            const med = MEDIUM_REGISTRY[it.medium];
            return (
              <button
                key={it.tileIndex}
                type="button"
                onClick={() => {
                  onSelectTile(it.tileIndex);
                  onClose();
                }}
                className={`flex flex-col gap-1 rounded-xl border p-2.5 text-left transition hover:-translate-y-0.5 ${
                  it.lit
                    ? 'cursor-pointer border-[var(--line)] bg-[var(--bg)]/80 hover:border-[var(--fg)]/40'
                    : 'cursor-pointer border-dashed border-[var(--line)]/70 bg-[var(--bg)]/30 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">Day {it.revealOrder + 1}</span>
                  <span>
                    {it.lit ? `${AMB_ICON[it.ambience]} ${med.icon}` : '🔒'}
                  </span>
                </div>
                <div className="truncate text-[11px] font-medium">
                  {it.lit ? it.title : `地皮 #${it.tileIndex + 1} · 未破土`}
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--mute)]">
                  <span className="font-mono">{it.logicalDate ?? '待点亮'}</span>
                  <span
                    className="rounded px-1 font-mono font-medium"
                    style={it.lit ? { backgroundColor: `${med.chip}26`, color: med.chip } : undefined}
                  >
                    {it.lit ? fmtTokens(it.tokens) : AMBIENCE_REGISTRY[it.ambience].label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
