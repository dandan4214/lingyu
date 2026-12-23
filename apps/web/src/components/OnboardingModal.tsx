'use client';

import { useEffect, useRef, useState } from 'react';
import { GrowthStoryStage } from './GrowthStoryStage';

interface Props {
  open: boolean;
  onClose: () => void;
  onStart: () => void;
  publicDemo: boolean;
  desktop: boolean;
  finishLabel?: string;
}

export function OnboardingModal({ open, onClose, onStart, publicDemo, desktop, finishLabel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [openSeq, setOpenSeq] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) {
      setOpenSeq((n) => n + 1);
      element.showModal();
    }
    if (!open && element?.open) element.close();
  }, [open]);

  const dailyModeNote = publicDemo
    ? '当前是公开演示，网页不会读取你电脑上的日志。运行桌面端或本地 Web 后会自动同步自己的用量。'
    : desktop
      ? '桌面端每 3 分钟自动静默同步本机用量，也可以随时在状态栏手动刷新。'
      : '在同一台电脑上运行灵屿本地 Web 服务，用状态栏的「刷新同步」即可读取最新用量。';

  return (
    <dialog
      ref={dialog}
      aria-label="灵屿成长引导"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="px-deck-panel fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100%-1.5rem))] overflow-auto p-4 text-[#efe8d5] backdrop:bg-[#0b0e1a]/80 sm:p-6"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#344266] pb-2.5">
        <div className="flex items-center gap-2 font-pixel text-base text-[#ffdb92]">
          <span>灵屿 · 成长引导</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-btn-deck min-h-9 cursor-pointer px-3 text-xs text-[#d6def2]"
        >
          跳过引导
        </button>
      </div>

      {open && (
        <GrowthStoryStage
          variant="modal"
          finishLabel={finishLabel ?? '开始种下第一块地皮'}
          onFinish={onStart}
          onSkip={onClose}
          dailyModeNote={dailyModeNote}
          resetKey={openSeq}
        />
      )}
    </dialog>
  );
}
