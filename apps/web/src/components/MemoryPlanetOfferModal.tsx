'use client';

import React, { useState } from 'react';
import { PixelIcon } from '@/components/PixelIcons';
import type { ArchivedPlanetRecord } from '@/server/store';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

export interface MemoryPlanetOfferInfo {
  pastDays: number;
  totalTokens: number;
  earliestDate: string | null;
  latestDate: string | null;
}

interface MemoryPlanetOfferModalProps {
  open: boolean;
  offer: MemoryPlanetOfferInfo | null;
  forgedPlanet: ArchivedPlanetRecord | null;
  busy: boolean;
  error: string | null;
  onForge: () => void;
  onSkip: () => void;
  onInspectForged: (planet: ArchivedPlanetRecord) => void;
  onCloseAfterForge: () => void;
}

export function MemoryPlanetOfferModal({
  open,
  offer,
  forgedPlanet,
  busy,
  error,
  onForge,
  onSkip,
  onInspectForged,
  onCloseAfterForge,
}: MemoryPlanetOfferModalProps) {
  const [confirmingSkip, setConfirmingSkip] = useState(false);

  if (!open || (!offer && !forgedPlanet)) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d1a]/75 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-planet-offer-title"
        className="px-console-chassis relative w-full max-w-[460px] p-5 text-[var(--console-ink)]"
      >
        <span className="px-console-screw pointer-events-none absolute top-2 left-2" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute top-2 right-2" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute bottom-2 left-2" aria-hidden="true" />
        <span className="px-console-screw pointer-events-none absolute right-2 bottom-2" aria-hidden="true" />

        {forgedPlanet ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="px-console-led shrink-0" />
              <span className="px-console-plate font-pixel-en px-2 py-0.5 text-[10px]">MEMORY #00</span>
            </div>

            <div className="space-y-1.5">
              <h2 id="memory-planet-offer-title" className="text-lg font-bold text-[#1e1b18]">
                你的 0 号回忆星已凝结完成！
              </h2>
              <p className="text-xs leading-6 text-[#544d46]">
                已为你将过去的编程足迹封存为 <strong className="text-[#1e1b18]">{forgedPlanet.planetName}</strong> 并收入个人星系。你的第 1 颗正式星球依然从今天干干净净起步。
              </p>
            </div>

            <div className="px-lcd-panel grid grid-cols-2 gap-2 px-3 py-2.5 text-xs">
              <div>
                <div className="text-[10px] text-[var(--console-lcd-mute)]">已点亮地皮</div>
                <div className="font-pixel-en mt-0.5 text-sm font-bold text-[#ffcb70]">
                  {forgedPlanet.litDays} / 30 天
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--console-lcd-mute)]">累计有效 Token</div>
                <div className="font-pixel-en mt-0.5 text-sm font-bold text-[#f3ecda]">
                  {fmtTokens(forgedPlanet.totalTokens)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onCloseAfterForge}
                className="px-console-btn cursor-pointer px-3.5 py-2 text-xs font-bold"
              >
                返回今日地皮
              </button>
              <button
                type="button"
                onClick={() => onInspectForged(forgedPlanet)}
                className="px-console-btn-amber flex cursor-pointer items-center gap-1.5 px-4 py-2 text-xs font-bold"
              >
                <PixelIcon name="planet" size={13} />
                <span>立即参观回忆星</span>
              </button>
            </div>
          </div>
        ) : offer ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-console-led shrink-0" />
                <span className="px-console-plate font-pixel-en px-2 py-0.5 text-[10px]">FIRST GIFT · #00</span>
              </div>
              {offer.earliestDate && offer.latestDate && (
                <span className="font-pixel-en text-[10px] text-[#6d655c]">
                  {offer.earliestDate} ~ {offer.latestDate}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <h2 id="memory-planet-offer-title" className="text-lg font-bold text-[#1e1b18]">
                发现你过去 {offer.pastDays} 天的 AI 编程足迹
              </h2>
              <p className="text-xs leading-6 text-[#544d46]">
                要不要把这段历史记录先凝结成一颗专属的 <strong className="text-[#1e1b18]">「0 号回忆星」</strong>，送进你的个人星系作为见面礼？
              </p>
            </div>

            <div className="px-lcd-panel grid grid-cols-2 gap-2 px-3 py-2.5 text-xs">
              <div>
                <div className="text-[10px] text-[var(--console-lcd-mute)]">可点亮纪念地皮</div>
                <div className="font-pixel-en mt-0.5 text-sm font-bold text-[#ffcb70]">
                  {offer.pastDays} / 30 块
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--console-lcd-mute)]">历史有效 Token</div>
                <div className="font-pixel-en mt-0.5 text-sm font-bold text-[#f3ecda]">
                  {fmtTokens(offer.totalTokens)}
                </div>
              </div>
            </div>

            <p className="border-l-2 border-[#c8963c] pl-2.5 text-[11px] leading-5 text-[#5f574f]">
              只读取本机 Token 统计数字，不上传代码或对话。回忆星独立存放在个人星系中，<strong>不会占用或覆盖你第 1 颗正式星球从今天开始的 30 天养成</strong>。
            </p>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#9e2b35]">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {confirmingSkip ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSkip}
                  className="px-console-btn cursor-pointer px-3 py-2 text-xs font-bold text-[#7c3430] disabled:opacity-50"
                >
                  {busy ? '处理中…' : '确认从零开始'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmingSkip(true)}
                  className="px-console-btn cursor-pointer px-3 py-2 text-xs font-bold disabled:opacity-50"
                >
                  不了，从今天从零开始
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={onForge}
                className="px-console-btn-amber flex cursor-pointer items-center gap-1.5 px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <PixelIcon name="sparkle" size={13} />
                <span>{busy ? '正在凝结星辰…' : '凝结 0 号回忆星'}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
