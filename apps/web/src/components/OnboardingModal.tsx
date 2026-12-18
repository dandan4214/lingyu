'use client';

import React, { useState } from 'react';
import Link from 'next/link';

export interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  litDays: number;
}

const STEPS = [
  {
    badge: 'STEP 01 · 隐私优先',
    title: '把每天的 AI 创造力，长成一颗 2.5D 像素星球',
    desc: '灵屿仅在本地统计你使用 Claude Code / Cursor / Codex / Gemini 等 AI 工具的 Token 消耗量，绝不读取、绝不上传任何对话内容或源代码。',
    highlight: '🔒 100% Local-First · 零聊天内容上传 · 纯数字驱动',
  },
  {
    badge: 'STEP 02 · 30 天成长仪式',
    title: '每日 1,000 Token 萌芽，次日凌晨 04:00 定格',
    desc: '每天累计达到 1k Token 即可点亮今日地皮，随着 Token 增长解锁 L0–L7 繁茂度与 136 套手绘 2.5D 像素奇观；集齐 30 块地皮后可举行封存仪式，永久收藏进你的个人星系。',
    highlight: '🌱 1k 萌芽 → 🏛️ 奇观四阶进化 → ✨ 30 天封存入星系',
  },
  {
    badge: 'STEP 03 · 一键开启陪伴',
    title: '支持常驻「桌宠悬浮陪伴态」与名片分享',
    desc: '运行本地采集命令即可实时同步你的今日 Token；也可以随时切入极简无干扰的「桌宠悬浮态」，把像素星球放在桌面一角安静陪你写代码。',
    highlight: 'pnpm collect',
    isCommand: true,
  },
];

export function OnboardingModal({ open, onClose, litDays }: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (!open) return null;

  const cur = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText('pnpm collect');
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900 text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 进度条 */}
        <div className="flex gap-1.5 bg-zinc-950/60 px-6 pt-5">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-all ${i <= step ? 'bg-amber-400' : 'bg-zinc-800'}`}
            />
          ))}
        </div>

        <div className="space-y-4 px-6 py-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-300">
            <span>🪐</span>
            <span>{cur.badge}</span>
          </div>

          <h2 className="text-lg font-bold leading-snug text-white">{cur.title}</h2>
          <p className="text-xs leading-relaxed text-zinc-300">{cur.desc}</p>

          {cur.isCommand ? (
            <div className="flex items-center justify-between rounded-xl border border-zinc-700/80 bg-zinc-950 px-4 py-3">
              <code className="font-mono text-xs text-emerald-300">$ {cur.highlight}</code>
              <button
                onClick={handleCopyCmd}
                className="cursor-pointer rounded-md bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700"
              >
                {copiedCmd ? '✓ 已复制' : '复制命令'}
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs font-medium text-amber-200/90">
              {cur.highlight}
            </div>
          )}

          {litDays > 0 && (
            <div className="text-[11px] text-emerald-400/90">
              ✓ 检测到你已点亮 {litDays} 天地皮，继续保持你的创造力节律！
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950/50 px-6 py-3.5">
          <button
            onClick={onClose}
            className="cursor-pointer text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            跳过引导
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="cursor-pointer rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                上一步
              </button>
            )}
            {isLast ? (
              <>
                <Link
                  href="/companion"
                  onClick={onClose}
                  className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25"
                >
                  🫧 体验桌宠悬浮态
                </Link>
                <button
                  onClick={onClose}
                  className="cursor-pointer rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                >
                  开始探索星球
                </button>
              </>
            ) : (
              <button
                onClick={() => setStep((s) => s + 1)}
                className="cursor-pointer rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                下一步 →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
