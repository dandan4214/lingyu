'use client';

import React from 'react';
import type { AmbienceType, MediumType } from '@lingyu/engine';

export type PixelIconName =
  | 'planet'
  | 'galaxy'
  | 'telescope'
  | 'rocket'
  | 'tile'
  | 'link'
  | 'copy'
  | 'check'
  | 'download'
  | 'sprout'
  | 'card'
  | 'cassette'
  | 'badge'
  | 'close'
  | 'external'
  | 'sun'
  | 'sunrise'
  | 'sunset'
  | 'moon'
  | 'qr'
  | 'arrowLeft'
  | 'sync'
  | 'note'
  | 'pet'
  | 'menu'
  | 'sparkle'
  | 'dice'
  | 'chart'
  | 'shield'
  | 'soundOn'
  | 'soundOff'
  | 'gear'
  | 'coffee'
  | 'mail'
  | 'leaf'
  | 'wave'
  | 'island'
  | 'dune'
  | 'flame'
  | 'mushroom'
  | 'snowflake'
  | 'lock'
  | 'calendar'
  | 'bolt';

export type PixelAvatarId =
  | 'planet'
  | 'rocket'
  | 'moon'
  | 'lava'
  | 'ice'
  | 'coast'
  | 'swamp'
  | 'starlight';

export const PIXEL_AVATAR_CHOICES: readonly PixelAvatarId[] = [
  'planet',
  'rocket',
  'moon',
  'lava',
  'ice',
  'coast',
  'swamp',
  'starlight',
];

export const MEDIUM_PIXEL_ICON: Record<MediumType, PixelIconName> = {
  land: 'leaf',
  water: 'wave',
  coast: 'island',
  sand: 'dune',
  lava: 'flame',
  swamp: 'mushroom',
  ice: 'snowflake',
  starlight: 'sparkle',
};

export const AMBIENCE_PIXEL_ICON: Record<AmbienceType, PixelIconName> = {
  morning: 'sunrise',
  noon: 'sun',
  dusk: 'sunset',
  night: 'moon',
};

/** 兼容旧版存盘中的 emoji 标识，统一映射为纯正 16-bit 像素头像 ID */
export function normalizePixelAvatarId(raw?: string | null): PixelAvatarId {
  switch (raw) {
    case 'rocket':
    case '🚀':
      return 'rocket';
    case 'moon':
    case '🌙':
      return 'moon';
    case 'lava':
    case '🌋':
      return 'lava';
    case 'ice':
    case '❄️':
    case '❄':
      return 'ice';
    case 'coast':
    case '🏝️':
    case '🏝':
      return 'coast';
    case 'swamp':
    case '🍄':
      return 'swamp';
    case 'starlight':
    case '✨':
      return 'starlight';
    case 'planet':
    case '🪐':
    default:
      return 'planet';
  }
}

export function PixelIcon({
  name,
  size = 14,
  className = '',
}: {
  name: PixelIconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
    >
      {name === 'planet' && (
        <>
          <rect x="6" y="3" width="4" height="1" />
          <rect x="4" y="4" width="8" height="2" />
          <rect x="3" y="6" width="10" height="4" />
          <rect x="4" y="10" width="8" height="2" />
          <rect x="6" y="12" width="4" height="1" />
          <rect x="1" y="9" width="3" height="1" />
          <rect x="12" y="6" width="3" height="1" />
          <rect x="2" y="8" width="2" height="1" />
          <rect x="12" y="7" width="2" height="1" />
        </>
      )}
      {name === 'galaxy' && (
        <>
          <rect x="6" y="6" width="4" height="4" />
          <rect x="5" y="4" width="4" height="1" />
          <rect x="9" y="3" width="3" height="1" />
          <rect x="12" y="4" width="2" height="2" />
          <rect x="7" y="11" width="4" height="1" />
          <rect x="4" y="12" width="3" height="1" />
          <rect x="2" y="10" width="2" height="2" />
          <rect x="2" y="3" width="2" height="2" />
          <rect x="12" y="11" width="2" height="2" />
          <rect x="13" y="7" width="1" height="1" />
          <rect x="2" y="7" width="1" height="1" />
        </>
      )}
      {name === 'telescope' && (
        <>
          <rect x="9" y="2" width="4" height="2" />
          <rect x="7" y="4" width="5" height="2" />
          <rect x="5" y="6" width="5" height="2" />
          <rect x="3" y="7" width="3" height="2" />
          <rect x="7" y="8" width="2" height="3" />
          <rect x="5" y="11" width="2" height="3" />
          <rect x="9" y="11" width="2" height="3" />
          <rect x="4" y="13" width="2" height="1" />
          <rect x="10" y="13" width="2" height="1" />
        </>
      )}
      {name === 'rocket' && (
        <>
          <rect x="7" y="1" width="2" height="2" />
          <rect x="6" y="3" width="4" height="2" />
          <rect x="5" y="5" width="6" height="5" />
          <rect x="7" y="6" width="2" height="2" opacity="0.28" />
          <rect x="3" y="8" width="2" height="3" />
          <rect x="11" y="8" width="2" height="3" />
          <rect x="6" y="10" width="4" height="2" />
          <rect x="7" y="12" width="2" height="3" />
        </>
      )}
      {name === 'tile' && (
        <>
          <rect x="7" y="2" width="2" height="1" />
          <rect x="5" y="3" width="6" height="1" />
          <rect x="3" y="4" width="10" height="1" />
          <rect x="2" y="5" width="12" height="2" />
          <rect x="2" y="7" width="5" height="2" />
          <rect x="9" y="7" width="5" height="2" />
          <rect x="3" y="9" width="10" height="2" />
          <rect x="5" y="11" width="6" height="2" />
          <rect x="7" y="13" width="2" height="1" />
        </>
      )}
      {name === 'link' && (
        <>
          <rect x="2" y="6" width="5" height="1" />
          <rect x="2" y="7" width="1" height="2" />
          <rect x="2" y="9" width="5" height="1" />
          <rect x="9" y="6" width="5" height="1" />
          <rect x="13" y="7" width="1" height="2" />
          <rect x="9" y="9" width="5" height="1" />
          <rect x="5" y="7" width="6" height="2" />
        </>
      )}
      {name === 'copy' && (
        <>
          <rect x="5" y="2" width="8" height="2" />
          <rect x="11" y="4" width="2" height="7" />
          <rect x="5" y="4" width="2" height="2" />
          <rect x="3" y="5" width="8" height="2" />
          <rect x="3" y="7" width="2" height="7" />
          <rect x="9" y="7" width="2" height="7" />
          <rect x="3" y="12" width="8" height="2" />
        </>
      )}
      {name === 'check' && (
        <>
          <rect x="2" y="8" width="2" height="2" />
          <rect x="4" y="10" width="2" height="2" />
          <rect x="6" y="8" width="2" height="2" />
          <rect x="8" y="6" width="2" height="2" />
          <rect x="10" y="4" width="2" height="2" />
          <rect x="12" y="2" width="2" height="2" />
        </>
      )}
      {name === 'download' && (
        <>
          <rect x="7" y="2" width="2" height="7" />
          <rect x="4" y="7" width="2" height="2" />
          <rect x="10" y="7" width="2" height="2" />
          <rect x="6" y="9" width="4" height="2" />
          <rect x="2" y="12" width="12" height="2" />
        </>
      )}
      {name === 'sprout' && (
        <>
          <rect x="4" y="3" width="3" height="2" />
          <rect x="9" y="4" width="3" height="2" />
          <rect x="6" y="5" width="4" height="2" />
          <rect x="7" y="7" width="2" height="5" />
          <rect x="3" y="12" width="10" height="2" />
        </>
      )}
      {name === 'card' && (
        <>
          <rect x="3" y="1" width="10" height="2" />
          <rect x="3" y="3" width="2" height="10" />
          <rect x="11" y="3" width="2" height="10" />
          <rect x="3" y="13" width="10" height="2" />
          <rect x="6" y="5" width="4" height="4" />
          <rect x="6" y="10" width="4" height="1" />
        </>
      )}
      {name === 'cassette' && (
        <>
          <rect x="1" y="3" width="14" height="2" />
          <rect x="1" y="5" width="2" height="8" />
          <rect x="13" y="5" width="2" height="8" />
          <rect x="1" y="11" width="14" height="2" />
          <rect x="4" y="7" width="2" height="2" />
          <rect x="10" y="7" width="2" height="2" />
          <rect x="6" y="7" width="4" height="1" />
        </>
      )}
      {name === 'badge' && (
        <>
          <rect x="2" y="4" width="12" height="2" />
          <rect x="2" y="6" width="2" height="4" />
          <rect x="12" y="6" width="2" height="4" />
          <rect x="2" y="10" width="12" height="2" />
          <rect x="5" y="7" width="6" height="2" />
        </>
      )}
      {name === 'close' && (
        <>
          <rect x="3" y="3" width="2" height="2" />
          <rect x="11" y="3" width="2" height="2" />
          <rect x="5" y="5" width="2" height="2" />
          <rect x="9" y="5" width="2" height="2" />
          <rect x="7" y="7" width="2" height="2" />
          <rect x="5" y="9" width="2" height="2" />
          <rect x="9" y="9" width="2" height="2" />
          <rect x="3" y="11" width="2" height="2" />
          <rect x="11" y="11" width="2" height="2" />
        </>
      )}
      {name === 'external' && (
        <>
          <rect x="8" y="2" width="6" height="2" />
          <rect x="12" y="4" width="2" height="4" />
          <rect x="10" y="4" width="2" height="2" />
          <rect x="8" y="6" width="2" height="2" />
          <rect x="6" y="8" width="2" height="2" />
          <rect x="2" y="4" width="4" height="2" />
          <rect x="2" y="6" width="2" height="8" />
          <rect x="4" y="12" width="8" height="2" />
          <rect x="10" y="10" width="2" height="2" />
        </>
      )}
      {name === 'sun' && (
        <>
          <rect x="7" y="1" width="2" height="2" />
          <rect x="7" y="13" width="2" height="2" />
          <rect x="1" y="7" width="2" height="2" />
          <rect x="13" y="7" width="2" height="2" />
          <rect x="5" y="5" width="6" height="6" />
          <rect x="3" y="3" width="2" height="2" />
          <rect x="11" y="3" width="2" height="2" />
          <rect x="3" y="11" width="2" height="2" />
          <rect x="11" y="11" width="2" height="2" />
        </>
      )}
      {name === 'sunrise' && (
        <>
          <rect x="7" y="2" width="2" height="2" />
          <rect x="3" y="4" width="2" height="2" />
          <rect x="11" y="4" width="2" height="2" />
          <rect x="5" y="6" width="6" height="4" />
          <rect x="2" y="10" width="12" height="2" />
          <rect x="4" y="13" width="8" height="1" />
        </>
      )}
      {name === 'sunset' && (
        <>
          <rect x="5" y="4" width="6" height="4" />
          <rect x="3" y="6" width="2" height="2" />
          <rect x="11" y="6" width="2" height="2" />
          <rect x="2" y="9" width="12" height="2" />
          <rect x="4" y="12" width="8" height="1" />
          <rect x="6" y="14" width="4" height="1" />
        </>
      )}
      {name === 'moon' && (
        <>
          <rect x="6" y="2" width="4" height="2" />
          <rect x="4" y="4" width="3" height="2" />
          <rect x="3" y="6" width="3" height="4" />
          <rect x="4" y="10" width="4" height="2" />
          <rect x="6" y="12" width="5" height="2" />
          <rect x="10" y="10" width="2" height="2" />
        </>
      )}
      {name === 'qr' && (
        <>
          <rect x="2" y="2" width="5" height="5" />
          <rect x="9" y="2" width="5" height="5" />
          <rect x="2" y="9" width="5" height="5" />
          <rect x="9" y="9" width="2" height="2" />
          <rect x="12" y="9" width="2" height="2" />
          <rect x="10" y="12" width="4" height="2" />
        </>
      )}
      {name === 'arrowLeft' && (
        <>
          <rect x="6" y="3" width="2" height="2" />
          <rect x="4" y="5" width="2" height="2" />
          <rect x="2" y="7" width="12" height="2" />
          <rect x="4" y="9" width="2" height="2" />
          <rect x="6" y="11" width="2" height="2" />
        </>
      )}
      {name === 'sync' && (
        <>
          <rect x="5" y="2" width="6" height="2" />
          <rect x="11" y="4" width="2" height="3" />
          <rect x="9" y="5" width="2" height="2" />
          <rect x="3" y="4" width="2" height="3" />
          <rect x="3" y="9" width="2" height="3" />
          <rect x="5" y="9" width="2" height="2" />
          <rect x="5" y="12" width="6" height="2" />
          <rect x="11" y="9" width="2" height="3" />
        </>
      )}
      {name === 'note' && (
        <>
          <rect x="2" y="2" width="10" height="2" />
          <rect x="2" y="4" width="2" height="10" />
          <rect x="4" y="12" width="10" height="2" />
          <rect x="12" y="8" width="2" height="4" />
          <rect x="10" y="3" width="2" height="2" />
          <rect x="8" y="5" width="2" height="2" />
          <rect x="6" y="7" width="2" height="2" />
          <rect x="5" y="9" width="2" height="1" />
        </>
      )}
      {name === 'pet' && (
        <>
          <rect x="7" y="1" width="2" height="2" />
          <rect x="4" y="3" width="8" height="2" />
          <rect x="3" y="5" width="10" height="6" />
          <rect x="5" y="7" width="2" height="2" fill="currentColor" opacity="0.25" />
          <rect x="9" y="7" width="2" height="2" fill="currentColor" opacity="0.25" />
          <rect x="5" y="11" width="2" height="3" />
          <rect x="9" y="11" width="2" height="3" />
        </>
      )}
      {name === 'menu' && (
        <>
          <rect x="2" y="7" width="2" height="2" />
          <rect x="7" y="7" width="2" height="2" />
          <rect x="12" y="7" width="2" height="2" />
        </>
      )}
      {name === 'sparkle' && (
        <>
          <rect x="7" y="1" width="2" height="4" />
          <rect x="7" y="11" width="2" height="4" />
          <rect x="1" y="7" width="4" height="2" />
          <rect x="11" y="7" width="4" height="2" />
          <rect x="5" y="5" width="6" height="6" />
        </>
      )}
      {name === 'dice' && (
        <>
          <rect x="2" y="2" width="12" height="2" />
          <rect x="2" y="4" width="2" height="8" />
          <rect x="12" y="4" width="2" height="8" />
          <rect x="2" y="12" width="12" height="2" />
          <rect x="5" y="5" width="2" height="2" />
          <rect x="9" y="5" width="2" height="2" />
          <rect x="7" y="7" width="2" height="2" />
          <rect x="5" y="9" width="2" height="2" />
          <rect x="9" y="9" width="2" height="2" />
        </>
      )}
      {name === 'chart' && (
        <>
          <rect x="2" y="9" width="3" height="5" />
          <rect x="6" y="5" width="3" height="9" />
          <rect x="10" y="2" width="3" height="12" />
          <rect x="1" y="13" width="14" height="2" />
        </>
      )}
      {name === 'shield' && (
        <>
          <rect x="3" y="2" width="10" height="2" />
          <rect x="2" y="4" width="2" height="5" />
          <rect x="12" y="4" width="2" height="5" />
          <rect x="4" y="9" width="2" height="2" />
          <rect x="10" y="9" width="2" height="2" />
          <rect x="6" y="11" width="4" height="2" />
          <rect x="7" y="13" width="2" height="1" />
          <rect x="6" y="5" width="4" height="4" opacity="0.35" />
        </>
      )}
      {name === 'soundOn' && (
        <>
          <rect x="2" y="6" width="3" height="4" />
          <rect x="5" y="5" width="2" height="6" />
          <rect x="7" y="3" width="2" height="10" />
          <rect x="11" y="6" width="1" height="4" />
          <rect x="13" y="4" width="1" height="8" />
        </>
      )}
      {name === 'soundOff' && (
        <>
          <rect x="2" y="6" width="3" height="4" />
          <rect x="5" y="5" width="2" height="6" />
          <rect x="7" y="3" width="2" height="10" />
          <rect x="11" y="6" width="1" height="1" />
          <rect x="14" y="6" width="1" height="1" />
          <rect x="12" y="7" width="2" height="2" />
          <rect x="11" y="9" width="1" height="1" />
          <rect x="14" y="9" width="1" height="1" />
        </>
      )}
      {name === 'gear' && (
        <>
          <rect x="7" y="1" width="2" height="2" />
          <rect x="7" y="13" width="2" height="2" />
          <rect x="1" y="7" width="2" height="2" />
          <rect x="13" y="7" width="2" height="2" />
          <rect x="3" y="3" width="2" height="2" />
          <rect x="11" y="3" width="2" height="2" />
          <rect x="3" y="11" width="2" height="2" />
          <rect x="11" y="11" width="2" height="2" />
          <rect x="5" y="3" width="6" height="2" />
          <rect x="5" y="11" width="6" height="2" />
          <rect x="3" y="5" width="2" height="6" />
          <rect x="11" y="5" width="2" height="6" />
          <rect x="5" y="5" width="6" height="1" />
          <rect x="5" y="10" width="6" height="1" />
          <rect x="5" y="6" width="1" height="4" />
          <rect x="10" y="6" width="1" height="4" />
        </>
      )}
      {name === 'coffee' && (
        <>
          <rect x="5" y="1" width="1" height="2" />
          <rect x="8" y="1" width="1" height="2" />
          <rect x="2" y="5" width="9" height="2" />
          <rect x="2" y="7" width="9" height="4" />
          <rect x="3" y="11" width="7" height="2" />
          <rect x="11" y="6" width="3" height="1" />
          <rect x="13" y="7" width="1" height="3" />
          <rect x="11" y="10" width="3" height="1" />
          <rect x="2" y="14" width="10" height="1" />
        </>
      )}
      {name === 'mail' && (
        <>
          <rect x="1" y="3" width="14" height="2" />
          <rect x="1" y="5" width="2" height="8" />
          <rect x="13" y="5" width="2" height="8" />
          <rect x="1" y="11" width="14" height="2" />
          <rect x="3" y="5" width="2" height="2" />
          <rect x="5" y="7" width="2" height="2" />
          <rect x="7" y="8" width="2" height="2" />
          <rect x="9" y="7" width="2" height="2" />
          <rect x="11" y="5" width="2" height="2" />
        </>
      )}
      {name === 'leaf' && (
        <>
          <rect x="8" y="2" width="5" height="2" />
          <rect x="5" y="4" width="8" height="3" />
          <rect x="4" y="7" width="7" height="3" />
          <rect x="5" y="10" width="4" height="2" />
          <rect x="3" y="12" width="3" height="2" />
        </>
      )}
      {name === 'wave' && (
        <>
          <rect x="2" y="5" width="4" height="2" />
          <rect x="6" y="7" width="4" height="2" />
          <rect x="10" y="5" width="4" height="2" />
          <rect x="2" y="10" width="4" height="2" />
          <rect x="6" y="12" width="4" height="2" />
          <rect x="10" y="10" width="4" height="2" />
        </>
      )}
      {name === 'island' && (
        <>
          <rect x="6" y="3" width="5" height="2" />
          <rect x="8" y="5" width="2" height="4" />
          <rect x="4" y="9" width="8" height="2" />
          <rect x="2" y="11" width="12" height="2" />
          <rect x="1" y="13" width="14" height="1" />
        </>
      )}
      {name === 'dune' && (
        <>
          <rect x="5" y="6" width="4" height="2" />
          <rect x="3" y="8" width="8" height="2" />
          <rect x="2" y="10" width="12" height="2" />
          <rect x="1" y="12" width="14" height="2" />
        </>
      )}
      {name === 'flame' && (
        <>
          <rect x="7" y="1" width="2" height="3" />
          <rect x="5" y="4" width="6" height="3" />
          <rect x="4" y="7" width="8" height="4" />
          <rect x="5" y="11" width="6" height="2" />
          <rect x="6" y="13" width="4" height="1" />
        </>
      )}
      {name === 'mushroom' && (
        <>
          <rect x="5" y="2" width="6" height="2" />
          <rect x="3" y="4" width="10" height="3" />
          <rect x="2" y="7" width="12" height="2" />
          <rect x="6" y="9" width="4" height="5" />
        </>
      )}
      {name === 'snowflake' && (
        <>
          <rect x="7" y="1" width="2" height="14" />
          <rect x="1" y="7" width="14" height="2" />
          <rect x="3" y="3" width="2" height="2" />
          <rect x="11" y="3" width="2" height="2" />
          <rect x="3" y="11" width="2" height="2" />
          <rect x="11" y="11" width="2" height="2" />
        </>
      )}
      {name === 'lock' && (
        <>
          <rect x="5" y="2" width="6" height="2" />
          <rect x="4" y="4" width="2" height="3" />
          <rect x="10" y="4" width="2" height="3" />
          <rect x="3" y="7" width="10" height="7" />
          <rect x="7" y="9" width="2" height="3" opacity="0.28" />
        </>
      )}
      {name === 'calendar' && (
        <>
          <rect x="4" y="1" width="2" height="2" />
          <rect x="10" y="1" width="2" height="2" />
          <rect x="2" y="3" width="12" height="3" />
          <rect x="2" y="6" width="2" height="8" />
          <rect x="12" y="6" width="2" height="8" />
          <rect x="2" y="12" width="12" height="2" />
          <rect x="5" y="8" width="2" height="2" />
          <rect x="9" y="8" width="2" height="2" />
        </>
      )}
      {name === 'bolt' && (
        <>
          <rect x="8" y="1" width="4" height="2" />
          <rect x="6" y="3" width="4" height="2" />
          <rect x="4" y="5" width="7" height="3" />
          <rect x="7" y="8" width="4" height="2" />
          <rect x="5" y="10" width="4" height="2" />
          <rect x="4" y="12" width="3" height="3" />
        </>
      )}
    </svg>
  );
}

/**
 * 纯正 16-bit 硬核多色像素头像/星球徽记（16×16 严格整数像素方块、零抗锯齿糊边、零 AI 感）。
 * 用于账号头像、个人星系星球卡与存档选择。
 */
export function PixelAvatarIcon({
  avatar,
  size = 24,
  className = '',
}: {
  avatar?: string | null;
  size?: number;
  className?: string;
}) {
  const id = normalizePixelAvatarId(avatar);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
    >
      {id === 'planet' && (
        <>
          {/* 后半星环 */}
          <rect x="11" y="4" width="2" height="1" fill="#d99a32" />
          <rect x="13" y="3" width="2" height="1" fill="#f5c85c" />
          {/* 星球外描边 */}
          <rect x="6" y="2" width="4" height="1" fill="#090d16" />
          <rect x="4" y="3" width="8" height="1" fill="#090d16" />
          <rect x="3" y="4" width="10" height="8" fill="#090d16" />
          <rect x="4" y="12" width="8" height="1" fill="#090d16" />
          <rect x="6" y="13" width="4" height="1" fill="#090d16" />
          {/* 海洋球体 */}
          <rect x="6" y="3" width="4" height="10" fill="#2c7ec9" />
          <rect x="4" y="4" width="8" height="8" fill="#2c7ec9" />
          <rect x="4" y="4" width="4" height="3" fill="#58b8f5" />
          <rect x="5" y="4" width="2" height="1" fill="#bfe8ff" />
          {/* 翠绿大陆块 */}
          <rect x="5" y="5" width="3" height="2" fill="#5be37d" />
          <rect x="8" y="6" width="2" height="3" fill="#3da85b" />
          <rect x="5" y="9" width="2" height="2" fill="#5be37d" />
          <rect x="9" y="10" width="2" height="1" fill="#2b7a45" />
          {/* 暗面阴影 */}
          <rect x="10" y="7" width="2" height="4" fill="#1d4d85" />
          <rect x="6" y="11" width="5" height="1" fill="#1d4d85" />
          {/* 前景倾斜金星环 */}
          <rect x="1" y="11" width="2" height="1" fill="#f5c85c" />
          <rect x="2" y="10" width="3" height="1" fill="#ffe699" />
          <rect x="5" y="9" width="3" height="1" fill="#f5c85c" />
          <rect x="8" y="8" width="3" height="1" fill="#ffe699" />
          <rect x="11" y="7" width="3" height="1" fill="#f5c85c" />
          <rect x="13" y="6" width="2" height="1" fill="#d99a32" />
        </>
      )}
      {id === 'rocket' && (
        <>
          <rect x="7" y="1" width="2" height="2" fill="#e05d5d" />
          <rect x="6" y="3" width="4" height="2" fill="#f3ecda" />
          <rect x="5" y="5" width="6" height="5" fill="#e5decb" />
          <rect x="7" y="6" width="2" height="2" fill="#5ee7ff" />
          <rect x="3" y="8" width="2" height="3" fill="#e05d5d" />
          <rect x="11" y="8" width="2" height="3" fill="#e05d5d" />
          <rect x="6" y="10" width="4" height="1" fill="#4b566e" />
          <rect x="6" y="11" width="4" height="2" fill="#f5a642" />
          <rect x="7" y="13" width="2" height="2" fill="#ffe47a" />
        </>
      )}
      {id === 'moon' && (
        <>
          <rect x="6" y="2" width="5" height="2" fill="#f5c85c" />
          <rect x="4" y="4" width="4" height="2" fill="#ffe699" />
          <rect x="3" y="6" width="4" height="4" fill="#f5c85c" />
          <rect x="4" y="10" width="5" height="2" fill="#e0a838" />
          <rect x="6" y="12" width="6" height="2" fill="#d4952a" />
          <rect x="11" y="10" width="2" height="2" fill="#f5c85c" />
          <rect x="11" y="4" width="2" height="2" fill="#7ef3ff" />
        </>
      )}
      {id === 'lava' && (
        <>
          <rect x="6" y="3" width="4" height="2" fill="#ff7338" />
          <rect x="7" y="2" width="2" height="2" fill="#ffe47a" />
          <rect x="5" y="5" width="6" height="2" fill="#4f434a" />
          <rect x="7" y="5" width="2" height="3" fill="#ff8a47" />
          <rect x="3" y="7" width="10" height="3" fill="#3a3036" />
          <rect x="2" y="10" width="12" height="4" fill="#292126" />
          <rect x="7" y="8" width="2" height="4" fill="#ff5733" />
          <rect x="5" y="11" width="2" height="2" fill="#ff9e4a" />
        </>
      )}
      {id === 'ice' && (
        <>
          <rect x="7" y="1" width="2" height="14" fill="#8ce4ff" />
          <rect x="1" y="7" width="14" height="2" fill="#8ce4ff" />
          <rect x="3" y="3" width="2" height="2" fill="#d9f7ff" />
          <rect x="11" y="3" width="2" height="2" fill="#d9f7ff" />
          <rect x="3" y="11" width="2" height="2" fill="#52b8e8" />
          <rect x="11" y="11" width="2" height="2" fill="#52b8e8" />
          <rect x="6" y="6" width="4" height="4" fill="#e8fbff" />
        </>
      )}
      {id === 'coast' && (
        <>
          <rect x="5" y="2" width="6" height="2" fill="#5be37d" />
          <rect x="4" y="4" width="3" height="2" fill="#3da85b" />
          <rect x="9" y="4" width="3" height="2" fill="#5be37d" />
          <rect x="7" y="4" width="2" height="5" fill="#8c5a38" />
          <rect x="4" y="9" width="8" height="2" fill="#f0cf7d" />
          <rect x="2" y="11" width="12" height="3" fill="#3898e0" />
          <rect x="3" y="12" width="4" height="1" fill="#8ee0ff" />
        </>
      )}
      {id === 'swamp' && (
        <>
          <rect x="5" y="2" width="6" height="2" fill="#a864e8" />
          <rect x="3" y="4" width="10" height="4" fill="#8d4cd1" />
          <rect x="5" y="4" width="2" height="2" fill="#e8c8ff" />
          <rect x="10" y="5" width="2" height="2" fill="#e8c8ff" />
          <rect x="6" y="8" width="4" height="5" fill="#e6dcc8" />
          <rect x="4" y="13" width="8" height="1" fill="#5be37d" />
        </>
      )}
      {id === 'starlight' && (
        <>
          <rect x="7" y="1" width="2" height="14" fill="#ffe47a" />
          <rect x="1" y="7" width="14" height="2" fill="#ffe47a" />
          <rect x="5" y="5" width="6" height="6" fill="#fff7cc" />
          <rect x="3" y="3" width="2" height="2" fill="#7ef3ff" />
          <rect x="11" y="11" width="2" height="2" fill="#7ef3ff" />
        </>
      )}
    </svg>
  );
}
