'use client';

import { GrowthStoryStage } from './GrowthStoryStage';

export function CloudGrowthIntro({ onRegister, onLogin }: { onRegister: () => void; onLogin: () => void }) {
  return (
    <main className="min-h-dvh bg-[#f4efe1] px-5 py-6 text-[#241f2e] md:flex md:items-center md:px-9 md:py-10">
      <div className="mx-auto w-full max-w-[1100px]">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-pixel text-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/lingyu-icon.png" width="34" height="34" alt="" className="[image-rendering:pixelated]" />
            灵屿
          </div>
          <div className="flex flex-wrap gap-x-4 text-sm font-semibold text-[#514369]">
            <button type="button" className="min-h-10 cursor-pointer underline underline-offset-4" onClick={onLogin}>
              已有账号
            </button>
            <button type="button" className="min-h-10 cursor-pointer underline underline-offset-4" onClick={onRegister}>
              跳过引导
            </button>
          </div>
        </header>

        <GrowthStoryStage
          variant="pre-auth"
          finishLabel="开始养成 · 邮箱注册"
          onFinish={onRegister}
          onSkip={onRegister}
        />
      </div>
    </main>
  );
}
