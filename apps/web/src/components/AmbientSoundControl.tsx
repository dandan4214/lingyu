'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { MediumType } from '@lingyu/engine';
import {
  getAmbientEngine,
  getBiomeSoundscapeLabel,
  type AmbientAudioState,
} from '@/audio/ambientEngine';
import { PixelIcon } from '@/components/PixelIcons';
import { trackEvent } from '@/lib/analytics';

export interface AmbientSoundControlProps {
  biome: MediumType;
  isDark: boolean;
  compact?: boolean;
  journey?: boolean;
}

export function AmbientSoundControl({
  biome,
  isDark,
  compact = false,
  journey = false,
}: AmbientSoundControlProps) {
  const engineRef = useRef(getAmbientEngine());
  const [audio, setAudio] = useState<AmbientAudioState>(() => engineRef.current.getState());
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncPopoverAlign = () => {
    if (typeof window === 'undefined' || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    // 若右侧对齐会超出视口左边界（如窄屏换行到左端），自动改为左对齐
    setAlignLeft(rect.right < 248);
  };

  useEffect(() => {
    const engine = engineRef.current;
    const unsubscribe = engine.attachControl(setAudio);
    setAudio(engine.getState());
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!journey) engineRef.current.setBiome(biome);
  }, [biome, journey]);

  useEffect(() => {
    if (!journey) engineRef.current.setDarkMode(isDark);
  }, [isDark, journey]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimer.current) {
        clearTimeout(hoverCloseTimer.current);
      }
    };
  }, []);

  const soundscapeLabel = journey ? '引导配乐' : getBiomeSoundscapeLabel(biome);

  const handleEnter = () => {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    syncPopoverAlign();
    setOpen(true);
  };

  const handleLeave = () => {
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = setTimeout(() => {
      setOpen(false);
    }, 180);
  };

  const handleToggleSound = () => {
    const nextEnabled = !audio.enabled;
    trackEvent('sound_toggle', { enabled: nextEnabled });
    void engineRef.current.toggle();
  };

  const panelClass = isDark
    ? 'border-[#3a4a70] bg-[#12192d]/95 text-[#eaf0ff] shadow-[4px_4px_0_#060912]'
    : 'border-[#332c24] bg-[#f7f1e3]/98 text-[#221c16] shadow-[4px_4px_0_#332c24]';

  const rowDividerClass = isDark ? 'border-[#253150]' : 'border-[#d6cab2]';
  const mutedTextClass = isDark ? 'text-[#92a5cc]' : 'text-[#6c5f4c]';

  return (
    <div
      ref={rootRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <div
        className={`inline-flex items-stretch ${compact ? 'h-7' : 'h-8'} ${
          audio.enabled ? 'px-console-btn-amber' : 'px-console-btn'
        }`}
      >
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={journey ? (audio.enabled ? '静音引导声音' : '开启引导声音') : audio.enabled ? '静音环境声景' : '开启环境声景'}
          aria-pressed={audio.enabled}
          title={audio.enabled ? `静音：${soundscapeLabel}` : `开启声景：${soundscapeLabel}`}
          className={`flex cursor-pointer items-center justify-center ${
            compact ? 'px-1.5' : 'px-2'
          }`}
        >
          <PixelIcon name={audio.enabled ? 'soundOn' : 'soundOff'} size={compact ? 12 : 13} />
        </button>
        <button
          type="button"
          onClick={() => {
            syncPopoverAlign();
            setOpen((v) => !v);
          }}
          aria-label={journey ? '展开引导声音设置' : '展开声景设置'}
          aria-expanded={open}
          title="展开声景与 Lofi 设置"
          className={`flex cursor-pointer items-center justify-center border-l border-current/20 ${
            compact ? 'px-1 text-[9px]' : 'px-1.5 text-[10px]'
          } leading-none opacity-80 hover:opacity-100`}
        >
          ▾
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={journey ? '引导配乐设置' : '声景与 Lofi 氛围乐设置'}
          className={`absolute top-full z-50 mt-2 w-[232px] max-w-[calc(100vw-24px)] border-2 p-3 text-xs ${
            alignLeft ? 'left-0' : 'right-0'
          } ${panelClass}`}
        >
          <div className={`flex items-center justify-between gap-2 border-b pb-2 ${rowDividerClass}`}>
            <div className="min-w-0">
              <div className={`font-pixel-en text-[10px] tracking-wider uppercase ${mutedTextClass}`}>
                SOUNDSCAPE
              </div>
              <div className="truncate font-bold">{soundscapeLabel}</div>
            </div>
            <button
              type="button"
              onClick={handleToggleSound}
              className={`shrink-0 cursor-pointer border px-2 py-0.5 text-[11px] font-bold ${
                audio.enabled
                  ? 'border-[#080b12] bg-[#ebb043] text-[#1e1610]'
                  : isDark
                    ? 'border-[#3a4a70] bg-[#1a2440] text-[#b9c7e6]'
                    : 'border-[#332c24] bg-[#e9dfc9] text-[#3a3026]'
              }`}
            >
              {audio.enabled ? '已开启' : '已静音'}
            </button>
          </div>

          {/* 总音量滑杆 */}
          <div className="mt-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className={mutedTextClass}>总音量</span>
              <span className="font-mono font-bold tabular-nums">
                {Math.round(audio.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(audio.volume * 100)}
              aria-label="总音量"
              onChange={(e) => {
                const next = Number(e.target.value) / 100;
                engineRef.current.setVolume(next);
              }}
              className="h-2 w-full cursor-pointer accent-[#ebb043]"
            />
          </div>

          {/* 分层开关：环境白噪音 / Lofi 氛围乐 */}
          <div className={`mt-2.5 space-y-1.5 border-t pt-2.5 ${rowDividerClass}`}>
            <button
              type="button"
              role="switch"
              aria-checked={audio.ambientEnabled}
              onClick={() => engineRef.current.setAmbientEnabled(!audio.ambientEnabled)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5 text-left"
            >
              <span>自然 ASMR</span>
              <span
                className={`inline-block border px-1.5 py-0.5 text-[10px] font-bold ${
                  audio.ambientEnabled
                    ? 'border-[#080b12] bg-[#5be37d] text-[#0d2214]'
                    : isDark
                      ? 'border-[#3a4a70] bg-[#19223a] text-[#7f92ba]'
                      : 'border-[#b9ab92] bg-[#e9dfc9] text-[#7a6d59]'
                }`}
              >
                {audio.ambientEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={audio.lofiEnabled}
              onClick={() => engineRef.current.setLofiEnabled(!audio.lofiEnabled)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 py-0.5 text-left"
            >
              <span className="flex items-center gap-1.5">
                <span>{journey ? '引导配乐 / Lofi' : 'Lofi 氛围乐'}</span>
                <span className={`text-[10px] ${mutedTextClass}`}>
                  {isDark ? '夜' : '昼'}
                </span>
              </span>
              <span
                className={`inline-block border px-1.5 py-0.5 text-[10px] font-bold ${
                  audio.lofiEnabled
                    ? 'border-[#080b12] bg-[#5be37d] text-[#0d2214]'
                    : isDark
                      ? 'border-[#3a4a70] bg-[#19223a] text-[#7f92ba]'
                      : 'border-[#b9ab92] bg-[#e9dfc9] text-[#7a6d59]'
                }`}
              >
                {audio.lofiEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
