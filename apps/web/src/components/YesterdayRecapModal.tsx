'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  type ResolvedTileState,
} from '@lingyu/engine';
import { AMBIENCE_REGISTRY, MEDIUM_REGISTRY } from '@/renderer/palettes';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer } from '@/renderer/dioramaRenderer';
import { PixelIcon } from '@/components/PixelIcons';
import { landmarkStore } from '@/renderer/landmarkLibrary';

function fmtTokens(v: number): string {
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`;
}

export interface YesterdayRecapProps {
  open: boolean;
  logicalDate: string;
  tileIndex: number;
  planetName: string;
  tileState: ResolvedTileState;
  displayTitle?: string;
  landmarkId?: string | null;
  dailyNote?: string | null;
  onSaveDailyNote?: (note: string) => Promise<void> | void;
  onClose: () => void;
  onInspectTile: () => void;
  onOpenShare: () => void;
}

export function YesterdayRecapModal({
  open,
  logicalDate,
  tileIndex,
  planetName,
  tileState,
  displayTitle,
  landmarkId,
  dailyNote,
  onSaveDailyNote,
  onClose,
  onInspectTile,
  onOpenShare,
}: YesterdayRecapProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [noteDraft, setNoteDraft] = useState(dailyNote ?? '');
  const [savingNote, setSavingNote] = useState(false);
  const [savedTip, setSavedTip] = useState(false);

  useEffect(() => {
    setNoteDraft(dailyNote ?? '');
    setSavedTip(false);
  }, [dailyNote, logicalDate, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let raf = 0;

    const startRender = async () => {
      await landmarkStore.ensureRegistry();
      if (cancelled) return;
      const cv = canvasRef.current;
      if (!cv) return;
      cv.width = DIORAMA_W;
      cv.height = DIORAMA_H;
      const ctx = cv.getContext('2d');
      if (!ctx) return;

      const renderer = new DioramaRenderer({ enableLandmarks: true });
      renderer.setShowGrid(false);
      renderer.setLandmarkConfig(null, null, landmarkId ?? null);
      renderer.loadState(tileState);
      const img = ctx.createImageData(DIORAMA_W, DIORAMA_H);

      let last = performance.now();
      const loop = (now: number) => {
        if (cancelled) return;
        raf = requestAnimationFrame(loop);
        if (now - last < 62) return; // ~16fps 轻量节能
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        renderer.renderFrame(ctx, img, now / 1000, dt, 'breezy', 1);
      };
      raf = requestAnimationFrame(loop);
    };

    void startRender();
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [open, tileState, landmarkId]);

  if (!open) return null;

  const medCfg = MEDIUM_REGISTRY[tileState.medium];
  const ambCfg = AMBIENCE_REGISTRY[tileState.ambience];
  const tileNumber = String(tileIndex + 1).padStart(2, '0');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="recap-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(29rem,calc(100%-2rem))] max-w-none overflow-auto bg-transparent p-0 pb-2 pr-2 backdrop:bg-[#080c16]/75"
    >
      <article className="px-paper-surface px-paper-frame p-3 sm:p-4">
        <header className="flex items-center justify-between gap-3 pb-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <PixelIcon name="cassette" size={16} />
            昨日定格
            <time dateTime={logicalDate} className="tabular-nums text-[#5d5345]">{logicalDate}</time>
          </p>
          <button
            type="button"
            autoFocus
            aria-label="关闭回顾"
            onClick={onClose}
            className="px-btn-paper grid size-8 shrink-0 cursor-pointer place-items-center"
          >
            <PixelIcon name="close" />
          </button>
        </header>

        <figure>
          <div className="px-deck-screen relative grid h-[min(28dvh,15rem)] min-h-32 place-items-center overflow-hidden">
            <canvas
              ref={canvasRef}
              aria-label={displayTitle ?? tileState.title}
              className="pixel-canvas h-full min-h-0 w-full object-contain"
            />
            <span className="tabular-nums absolute bottom-2 left-2 bg-[#131a28] px-2 py-1 text-[11px] text-[#f7dda6]">
              #{tileNumber} / {tileState.tier.code}
            </span>
          </div>
          <figcaption className="flex flex-wrap items-end justify-between gap-2 py-3">
            <div className="min-w-0">
              <h2 id="recap-title" className="text-[22px] font-bold leading-tight">{displayTitle ?? tileState.title}</h2>
              <p className="mt-1 text-xs text-[#5d5345]">{planetName}</p>
            </div>
            <span className="border-2 border-[#805028] px-2 py-1 text-xs text-[#805028]">04:00 定格</span>
          </figcaption>
        </figure>

        <dl className="grid grid-cols-3 divide-x divide-[#b9a98e] border-y border-[#b9a98e] py-2 text-center text-sm">
          <div>
            <dt className="text-xs text-[#5d5345]">有效 Token</dt>
            <dd className="tabular-nums mt-1">{fmtTokens(tileState.tokens)}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#5d5345]">地貌</dt>
            <dd className="mt-1">{medCfg.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#5d5345]">活跃时段</dt>
            <dd className="mt-1">{ambCfg.label}</dd>
          </div>
        </dl>

        {onSaveDailyNote && (
          <div className="mt-3 border-2 border-[#b9a98e] bg-[#f7f2e4] p-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5d5345]">
              <span className="font-semibold text-[#2c2520]">昨日一句话（选填）</span>
              {savedTip && <span className="text-[#2d7a4f]">已写入档案</span>}
            </div>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                maxLength={120}
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  setSavedTip(false);
                }}
                placeholder="记一句昨天干了什么、Token 主要用在哪…"
                className="min-w-0 flex-1 border border-[#b9a98e] bg-white px-2.5 py-1.5 text-xs text-[#241d18] outline-none focus:border-[#2c2520]"
              />
              <button
                type="button"
                disabled={savingNote}
                onClick={async () => {
                  setSavingNote(true);
                  try {
                    await onSaveDailyNote(noteDraft);
                    setSavedTip(true);
                  } finally {
                    setSavingNote(false);
                  }
                }}
                className="px-btn-paper shrink-0 cursor-pointer px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
              >
                {savingNote ? '保存中' : '记下'}
              </button>
            </div>
          </div>
        )}

        <footer className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <button
            type="button"
            onClick={() => {
              onClose();
              onInspectTile();
            }}
            className="px-btn-stamp flex min-h-10 cursor-pointer items-center justify-center gap-2 px-2"
          >
            <PixelIcon name="tile" /> 查看地皮
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShare();
            }}
            className="px-btn-paper flex min-h-10 cursor-pointer items-center justify-center gap-2 px-2"
          >
            <PixelIcon name="link" /> 分享星球
          </button>
        </footer>
      </article>
    </dialog>
  );
}
