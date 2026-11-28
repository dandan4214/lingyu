'use client';

import React from 'react';
import { PLANET_THEME_LABELS, type MediumType, type PlanetTheme } from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import type { ArchivedPlanetRecord } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

export function GalaxyView({
  currentPlanet,
  archivedPlanets,
  viewingArchiveId,
  onContinueCurrent,
  onOpenSealCeremony,
  onInspectArchive,
}: {
  currentPlanet: {
    planetNumber: number;
    planetName: string;
    planetSeed: string;
    theme: PlanetTheme;
    litDays: number;
    totalTokens: number;
  };
  archivedPlanets: ArchivedPlanetRecord[];
  viewingArchiveId: string | null;
  onContinueCurrent: () => void;
  onOpenSealCeremony: () => void;
  onInspectArchive: (archived: ArchivedPlanetRecord) => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center overflow-y-auto px-6 pt-20 pb-12">
      <div className="flex w-full max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">🌌 我的个人星系</h1>
            <p className="text-xs text-[var(--mute)]">
              每 30 个有效使用日封存一颗独一无二的灵屿星球 · 已封存 {archivedPlanets.length} 颗，正在培育第{' '}
              {currentPlanet.planetNumber} 颗
            </p>
          </div>
        </div>

        {/* 当前正在培育的星球卡片 */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--card)]/90 p-5 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/15 text-2xl">
                🪐
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold">{currentPlanet.planetName}</span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    第 {currentPlanet.planetNumber} 颗 · 培育中
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--mute)]">
                  {currentPlanet.planetSeed} · {PLANET_THEME_LABELS[currentPlanet.theme]} · 累计{' '}
                  {fmtTokens(currentPlanet.totalTokens)} Token
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {currentPlanet.litDays >= 30 && (
                <button
                  onClick={onOpenSealCeremony}
                  className="cursor-pointer rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-amber-600"
                >
                  ✨ 30 天圆满 · 封存星球
                </button>
              )}
              <button
                onClick={onContinueCurrent}
                className="cursor-pointer rounded-full bg-[var(--fg)] px-4 py-1.5 text-xs font-medium text-[var(--bg)] hover:opacity-90"
              >
                继续培育 →
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-[var(--mute)]">
              <span>培育进度</span>
              <span className="font-mono font-semibold text-[var(--fg)]">{currentPlanet.litDays} / 30 天</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--pill)]">
              <div
                style={{ width: `${Math.min(100, (currentPlanet.litDays / 30) * 100)}%` }}
                className="h-full rounded-full bg-[var(--fg)] transition-all duration-300"
              />
            </div>
          </div>
        </div>

        {/* 已封存的历史星球列表 */}
        <div className="flex flex-col gap-3">
          <div className="text-xs font-semibold text-[var(--mute)]">
            ✨ 已封存星球博物馆（{archivedPlanets.length} 颗）
          </div>
          {archivedPlanets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--card)]/40 py-12 text-center">
              <div className="text-3xl opacity-60">✨</div>
              <div className="text-sm font-medium">还没有已封存的星球</div>
              <p className="max-w-sm text-xs text-[var(--mute)]">
                点亮当前星球的全部 30 块地皮后，即可举行封存仪式将它永久收藏到你的个人星系，并开启下一颗全新星球！
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {archivedPlanets.map((pl) => {
                const entries = (Object.entries(pl.mediumCounts) as Array<[MediumType, number]>).sort(
                  (a, b) => b[1] - a[1],
                );
                const totalM = Math.max(1, entries.reduce((acc, [, n]) => acc + n, 0));
                const isViewing = viewingArchiveId === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`flex flex-col gap-3 rounded-2xl border bg-[var(--card)]/90 p-4 shadow-sm transition ${
                      isViewing ? 'border-amber-400 ring-2 ring-amber-400/30' : 'border-[var(--line)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold">{pl.planetName}</span>
                          <span className="rounded-full bg-[var(--pill)] px-2 py-0.5 text-[10px] text-[var(--mute)]">
                            #{pl.planetNumber}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--mute)]">
                          {pl.planetSeed} · {PLANET_THEME_LABELS[pl.theme]}
                        </div>
                      </div>
                      <button
                        onClick={() => onInspectArchive(pl)}
                        className="cursor-pointer rounded-full border border-[var(--line)] bg-[var(--bg)] px-3 py-1 text-xs font-medium hover:bg-[var(--pill)]"
                      >
                        🔭 回看星体
                      </button>
                    </div>

                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--pill)]">
                      {entries.map(([m, c]) => (
                        <div
                          key={m}
                          style={{
                            width: `${(c / totalM) * 100}%`,
                            backgroundColor: MEDIUM_REGISTRY[m].chip,
                          }}
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mute)]">
                      <span>
                        累计 <b className="font-mono text-[var(--fg)]">{fmtTokens(pl.totalTokens)}</b> · 巅峰{' '}
                        <b className="font-mono text-[var(--fg)]">{fmtTokens(pl.peakDayTokens)}</b>
                      </span>
                      <span>
                        {AMBIENCE_REGISTRY[pl.dominantAmbience].label}型 · 封存于 {pl.sealedAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
