'use client';

import React, { useEffect, useMemo } from 'react';
import type { AmbienceType, MediumType } from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { AMBIENCE_PIXEL_ICON, MEDIUM_PIXEL_ICON, PixelIcon } from '@/components/PixelIcons';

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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="30 天成长时间轴"
        className="px-console-chassis relative flex max-h-[88vh] w-full max-w-3xl flex-col gap-3.5 overflow-y-auto p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--console-ink)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <PixelIcon name="card" size={15} />
              <h2 className="font-pixel text-sm font-bold">{planetName} · 30 天成长时间轴</h2>
            </div>
            <p className="mt-1 text-xs opacity-75">
              已点亮 {litCount} / 30 天 · 累计有效 Token {fmtTokens(totalTokens)} · 点任意一天可看当天地块
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭时间轴"
            className="px-console-btn flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center"
          >
            <PixelIcon name="close" size={12} />
          </button>
        </div>

        {/* 24 小时作息 LCD 点阵热力图 */}
        <div className="px-lcd-panel flex flex-col gap-2 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-pixel font-bold text-[#ffcb70]">24 小时活跃时段</span>
            <span className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--console-lcd-mute)]">
              <span className="inline-flex items-center gap-1"><PixelIcon name="sunrise" size={11} /> 05–10 清晨</span>
              <span className="inline-flex items-center gap-1"><PixelIcon name="sun" size={11} /> 11–16 正午</span>
              <span className="inline-flex items-center gap-1"><PixelIcon name="sunset" size={11} /> 17–20 黄昏</span>
              <span className="inline-flex items-center gap-1"><PixelIcon name="moon" size={11} /> 21–04 深夜</span>
            </span>
          </div>
          <div
            className="grid h-24 grid-cols-24 items-end gap-1 pt-2"
            style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
          >
            {hourlyTotals.map((val, hour) => {
              const pct = val > 0 ? Math.max(12, Math.round((val / maxHourVal) * 100)) : 6;
              const barCol =
                hour >= 5 && hour <= 10
                  ? 'bg-[#ebb043]'
                  : hour >= 11 && hour <= 16
                    ? 'bg-[#5be37d]'
                    : hour >= 17 && hour <= 20
                      ? 'bg-[#f07a48]'
                      : 'bg-[#7b9cff]';
              return (
                <div key={hour} className="flex h-full flex-col items-center justify-end gap-1">
                  <div
                    title={`${String(hour).padStart(2, '0')}:00 · ${fmtTokens(val)} Token`}
                    style={{ height: `${pct}%` }}
                    className={`w-full border border-[#080b12] ${val > 0 ? barCol : 'bg-[#1f2b42]'}`}
                  />
                  <span className="font-pixel-en text-[9px] text-[var(--console-lcd-mute)]">
                    {hour % 4 === 0 ? String(hour).padStart(2, '0') : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 30 格硬边像素日历卡 */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                className={`flex cursor-pointer flex-col gap-1 border-2 p-2 text-left transition ${
                  it.lit
                    ? 'border-[var(--console-ink)] bg-[var(--console-btn-bg)] text-[var(--console-btn-fg)] shadow-[2px_2px_0_var(--console-ink)] hover:-translate-y-0.5'
                    : 'border-dashed border-[var(--console-ink)]/45 bg-black/5 opacity-60 hover:opacity-85'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-pixel-en font-bold">D{String(it.revealOrder + 1).padStart(2, '0')}</span>
                  <span className="inline-flex items-center gap-1">
                    {it.lit ? (
                      <>
                        <PixelIcon name={AMBIENCE_PIXEL_ICON[it.ambience]} size={11} />
                        <PixelIcon name={MEDIUM_PIXEL_ICON[it.medium]} size={11} />
                      </>
                    ) : (
                      '—'
                    )}
                  </span>
                </div>
                <div className="truncate text-[11px] font-bold">
                  {it.lit ? it.title : `#${it.tileIndex + 1} 未破土`}
                </div>
                <div className="flex items-center justify-between text-[10px] opacity-75">
                  <span className="font-mono">{it.logicalDate ?? '待点亮'}</span>
                  <span
                    className="px-1 font-mono font-bold"
                    style={it.lit ? { backgroundColor: `${med.chip}28`, color: med.chip } : undefined}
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
