'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export function StudioControls({ floating, pinned, children }: {
  floating: boolean;
  pinned: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [toggled, setToggled] = useState(false);
  const expanded = pinned || hovered || keyboardFocus || toggled;

  useEffect(() => {
    if (!floating) {
      clearTimeout(closeTimer.current);
      setHovered(false);
      setKeyboardFocus(false);
      setToggled(false);
    }
    return () => clearTimeout(closeTimer.current);
  }, [floating]);

  return (
    <footer data-testid="studio-controls" className={floating ? 'studio-floating-controls' : 'relative z-20'}
      onPointerEnter={(event) => {
        if (!floating || event.pointerType !== 'mouse') return;
        clearTimeout(closeTimer.current);
        setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (!floating || event.pointerType !== 'mouse') return;
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => setHovered(false), 240);
      }}
      onFocus={(event) => {
        if (floating && event.target.matches(':focus-visible')) setKeyboardFocus(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false);
      }}
    >
      {floating && (
        <>
          <span className="studio-controls-hotzone" aria-hidden="true" />
          <button type="button" className="px-console-btn studio-controls-handle"
            aria-controls={id} aria-expanded={expanded} aria-label="底部工具"
            onClick={(event) => {
              if (event.detail === 0 && keyboardFocus) return;
              clearTimeout(closeTimer.current);
              setToggled(!expanded);
              setHovered(false);
              setKeyboardFocus(false);
            }}>
            <span aria-hidden="true">{expanded ? '⌄' : '⌃'}</span>
          </button>
        </>
      )}
      <div id={id} hidden={floating && !expanded}
        className={floating ? 'studio-floating-buttons' : 'grid grid-cols-1 items-stretch gap-2 px-1 sm:grid-cols-[1.55fr_auto_auto] sm:gap-3'}>
        {children}
      </div>
    </footer>
  );
}
