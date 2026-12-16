import { toLayout } from '../app/scale';
import { useEffect, useRef, useState } from 'preact/hooks';

interface Tip {
  text: string;
  x: number;
  y: number;
}

const SELECTOR = '[title], [data-tip]';

/**
 * One tooltip for the whole app. Elements keep the standard `title` attribute (so every control has a text
 * description for assistive technology and for browsers that never hover); while the pointer or keyboard
 * focus is on one, the browser's plain tooltip is replaced by this styled one.
 */
export function TooltipHost() {
  const [tip, setTip] = useState<Tip | undefined>();
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef('');
  if (tip) shown.current = tip.text;
  const [place, setPlace] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A `title` left on an ancestor would make the browser show its plain tooltip beside the styled one.
    const textOf = (el: Element): string => {
      for (let up = el.parentElement; up; up = up.parentElement) {
        const outer = up.getAttribute('title');
        if (!outer) continue;
        up.setAttribute('data-tip', outer);
        up.removeAttribute('title');
      }
      const title = el.getAttribute('title');
      if (title) {
        // Keep the accessible name, then hand the text to the styled tooltip.
        if (!el.hasAttribute('aria-label') && !el.textContent.trim())
          el.setAttribute('aria-label', title);
        el.setAttribute('data-tip', title);
        el.removeAttribute('title');
      }
      return el.getAttribute('data-tip') ?? '';
    };
    const show = (event: Event): void => {
      const target = event.target instanceof Element ? event.target.closest(SELECTOR) : null;
      clearTimeout(timer);
      if (!target) {
        setTip(undefined);
        return;
      }
      // A click leaves focus on the button; only keyboard focus should raise a tooltip.
      if (event.type === 'focusin' && !target.matches(':focus-visible')) return;
      const text = textOf(target);
      if (!text) return;
      timer = setTimeout(
        () => {
          const rect = target.getBoundingClientRect();
          setTip({ text, x: rect.left + rect.width / 2, y: rect.bottom });
        },
        event.type === 'focusin' ? 0 : 350,
      );
    };
    const hide = (): void => {
      clearTimeout(timer);
      setTip(undefined);
    };
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', hide);
    document.addEventListener('scroll', hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', show);
      document.removeEventListener('focusin', show);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', hide);
      document.removeEventListener('scroll', hide, true);
    };
  }, []);

  // Keep the tooltip inside the window: below its element, or above when there is no room.
  useEffect(() => {
    const el = box.current;
    if (!tip || !el) return;
    // Modal dialogs live in the browser's top layer, where no z-index can rise above them. A popover joins the same
    // layer, and showing it again moves it above whatever opened last, so the tip is never hidden behind a dialog.
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(Math.max(8, tip.x - width / 2), window.innerWidth - width - 8);
    const below = tip.y + 10 + height < window.innerHeight;
    const top = below ? tip.y + 10 : Math.max(8, tip.y - height - 44);
    setPlace({ left: toLayout(left), top: toLayout(top) });
  }, [tip]);

  return (
    <div
      ref={box}
      class={`tip-pop${tip ? ' on' : ''}`}
      role="tooltip"
      aria-live="polite"
      popover="manual"
      style={{ left: `${place.left}px`, top: `${place.top}px` }}
    >
      {tip?.text ?? shown.current}
    </div>
  );
}
