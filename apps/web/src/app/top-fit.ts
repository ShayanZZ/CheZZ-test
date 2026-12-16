import { uiScale } from './scale';

/**
 * The brand sits in the top left corner and the buttons in the top right. Where the board column leaves those corners
 * free, it starts at the very top of the window and the bar shares the centre line of the top player strip
 * (`data-top="compact"`); where the column would meet a corner (narrow windows), everything starts below the bar. The
 * side panel always starts level with the top edge of the board, which is below the buttons, so only the top player
 * strip needs measuring (and the panel, as a safeguard). This measures the real boxes instead of guessing from the window size.
 */
const SMALL_MARGIN = '8px';
const CLEARANCE = 10;

const visible = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement && el.getClientRects().length > 0;

const overlaps = (a: DOMRect, b: DOMRect): boolean => {
  // Boxes are in window pixels; the clearance is meant in layout pixels.
  const gap = CLEARANCE * uiScale();
  return (
    a.left < b.right + gap &&
    a.right + gap > b.left &&
    a.top < b.bottom + gap &&
    a.bottom + gap > b.top
  );
};

export function fitTop(root: HTMLElement = document.documentElement): void {
  // Try the compact layout first, then look at what it produced.
  root.style.setProperty('--top-reserve', SMALL_MARGIN);
  root.dataset.top = 'compact';
  const bar = [...document.querySelectorAll('.topbar')].find(visible);
  const app = bar?.closest('.app');
  const corners = bar ? [bar.querySelector('.brand'), bar.querySelector('.top-actions')] : [];
  const meets = (box: Element | null | undefined): boolean =>
    box !== null &&
    box !== undefined &&
    visible(box) &&
    corners.some(
      (corner) =>
        visible(corner) && overlaps(corner.getBoundingClientRect(), box.getBoundingClientRect()),
    );
  // The top player strip is the only part of the board column beside the bar (the board starts below it).
  if (meets(app?.querySelector('.arena .plate')) || meets(app?.querySelector('.panel'))) {
    root.style.removeProperty('--top-reserve');
    root.dataset.top = 'full';
  }
}

/** Re-measures on the next frame whenever the window or the screen changes; returns a function that stops it. */
export function watchTopFit(): { schedule: () => void; stop: () => void } {
  let frame = 0;
  const schedule = (): void => {
    if (frame !== 0) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      fitTop();
    });
  };
  window.addEventListener('resize', schedule);
  void document.fonts.ready.then(schedule);
  return {
    schedule,
    stop: () => {
      window.removeEventListener('resize', schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
    },
  };
}
