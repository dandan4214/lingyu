'use client';

import React from 'react';

export type PixelIconName =
  | 'planet'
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
  | 'mail';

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
    </svg>
  );
}
