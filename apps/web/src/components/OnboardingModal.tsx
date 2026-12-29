'use client';

import { useEffect, useState } from 'react';
import { GrowthStoryStage } from './GrowthStoryStage';

interface Props {
  open: boolean;
  onClose: () => void;
  onStart: () => void;
  publicDemo: boolean;
  desktop: boolean;
  finishLabel?: string;
  journeySound?: boolean;
}

export function OnboardingModal({ open, onClose, onStart, journeySound }: Props) {
  const [openSeq, setOpenSeq] = useState(0);

  useEffect(() => {
    if (open) {
      setOpenSeq((n) => n + 1);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="灵屿成长引导">
      <GrowthStoryStage
        variant="modal"
        journeySound={journeySound}
        onFinish={onStart}
        onSkip={onClose}
        resetKey={openSeq}
      />
    </div>
  );
}
