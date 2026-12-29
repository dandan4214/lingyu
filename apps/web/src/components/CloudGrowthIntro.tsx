'use client';

import { GrowthStoryStage } from './GrowthStoryStage';

export function CloudGrowthIntro({
  onRegister,
  onLogin,
}: {
  onRegister: () => void;
  onLogin: () => void;
}) {
  return (
    <main className="min-h-dvh w-full bg-[#13192b] text-[#f5efe0]">
      <GrowthStoryStage
        variant="pre-auth"
        journeySound
        onFinish={onRegister}
        onSkip={onRegister}
        onLogin={onLogin}
      />
    </main>
  );
}
