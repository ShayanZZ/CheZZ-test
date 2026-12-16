import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pushLayer } from '../app/nav';

interface MenuProps {
  /** Content of the button that opens the menu. */
  label: ComponentChildren;
  /** Accessible name of the button (the visible label is often only a swatch or a short word). */
  title: string;
  /** The button shows only `label` (an icon), without the caret. */
  iconOnly?: boolean;
  /** The list opens against the edge of the button group the menu sits in, not against its own button. */
  anchorGroup?: boolean;
  /** Extra class for the pop-over. */
  popClass?: string;
  /** Menu items; call `close` after a choice. */
  children: (close: () => void) => ComponentChildren;
}

/** A button with a pop-over list. Closes on outside click, Escape and after a choice. */
export function Menu({
  label,
  title,
  iconOnly = false,
  anchorGroup = false,
  popClass,
  children,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // The Back button closes an open list. A layout effect, so Back works as soon as the list can be seen.
  useLayoutEffect(() => {
    if (!open) return undefined;
    return pushLayer(() => {
      setOpen(false);
    });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (root.current && event.target instanceof Node && !root.current.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div class={`menu${anchorGroup ? ' group' : ''}`} ref={root}>
      <button
        type="button"
        class={`menu-btn${iconOnly ? ' icon-only' : ''}`}
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        {label}
        {iconOnly ? null : <span class="caret" aria-hidden="true" />}
      </button>
      {open ? (
        <div class={`menu-pop${popClass ? ` ${popClass}` : ''}`} role="group" aria-label={title}>
          {children(() => {
            setOpen(false);
          })}
        </div>
      ) : null}
    </div>
  );
}
