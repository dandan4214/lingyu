'use client';

import React from 'react';
import { PLANET_THEME_LABELS, type AmbienceType, type MediumType, type PlanetTheme } from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

export function SealCeremonyModal({
  open,
  planetNumber,
  planetName,
  planetSeed,
  theme,
  litDays,
  totalTokens,
  peakDayTokens,
  dominantAmbience,
  mediumCounts,
  busy,
  isSandboxPreview,
  onClose,
  onConfirmSeal,
}: {
  open: boolean;
  planetNumber: number;
  planetName: string;
  planetSeed: string;
  theme: PlanetTheme;
  litDays: number;
  totalTokens: number;
  peakDayTokens: number;
  dominantAmbience: AmbienceType;
  mediumCounts: Partial<Record<MediumType, number>>;
  busy: boolean;
  isSandboxPreview: boolean;
  onClose: () => void;
  onConfirmSeal: () => void;
}) {
  if (!open) return null;

  const entries = (Object.entries(mediumCounts) as Array<[MediumType, number]>).sort((a, b) => b[1] - a[1]);
  const totalBlocks = Math.max(1, entries.reduce((acc, [, n]) => acc + n, 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-md flex-col gap-4 rounded-3xl border border-amber-300/50 bg-[var(--card)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-2xl">
            🪐
          </div>
          <span className="rounded-full bg-amber-400/15 px-3 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            第 {planetNumber} 颗灵屿 · 30 天圆满封存仪式
          </span>
          <h2 className="text-xl font-bold">{planetName}</h2>
          <p className="font-mono text-xs text-[var(--mute)]">
            {planetSeed} · {PLANET_THEME_LABELS[theme]}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[var(--bg)] p-2.5">
            <div className="text-[11px] text-[var(--mute)]">累计 Token</div>
            <div className="font-mono text-sm font-bold">{fmtTokens(totalTokens)}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg)] p-2.5">
            <div className="text-[11px] text-[var(--mute)]">单日巅峰</div>
            <div className="font-mono text-sm font-bold">{fmtTokens(peakDayTokens)}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg)] p-2.5">
            <div className="text-[11px] text-[var(--mute)]">主力时段</div>
            <div className="text-sm font-bold">{AMBIENCE_REGISTRY[dominantAmbience].label}</div>
          </div>
        </div>

        {/* 30 块生态色带 */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[11px] text-[var(--mute)]">
            <span>生态地貌光谱</span>
            <span>{litDays} / 30 块已点亮</span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--pill)]">
            {entries.map(([m, count]) => (
              <div
                key={m}
                title={`${MEDIUM_REGISTRY[m].name} ${count} 块`}
                style={{
                  width: `${(count / totalBlocks) * 100}%`,
                  backgroundColor: MEDIUM_REGISTRY[m].chip,
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] text-[var(--mute)]">
            {entries.slice(0, 5).map(([m, count]) => (
              <span key={m} className="rounded-full bg-[var(--pill)] px-2 py-0.5">
                {MEDIUM_REGISTRY[m].icon} {MEDIUM_REGISTRY[m].name} ×{count}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmSeal}
            className="w-full cursor-pointer rounded-xl bg-[var(--fg)] py-2.5 text-sm font-semibold text-[var(--bg)] shadow-sm transition hover:opacity-90 disabled:opacity-50"
          >
            {busy
              ? '封存归档中…'
              : isSandboxPreview
                ? '✨ 预览确认（切换至真实养成后可正式封存）'
                : `🌌 封存入个人星系，开启第 ${planetNumber + 1} 颗星球`}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-xl py-1.5 text-xs text-[var(--mute)] hover:text-[var(--fg)]"
          >
            稍后再封存
          </button>
        </div>
      </div>
    </div>
  );
}
