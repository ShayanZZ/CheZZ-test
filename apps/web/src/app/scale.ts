/**
 * The layout is drawn for windows of at least MIN_WIDTH x MIN_HEIGHT CSS pixels. In a smaller window the whole page is
 * scaled down by the same factor in both directions (CSS `zoom` on the root element), so every part keeps its size
 * relative to the others however small the window becomes. `--app-w` and `--app-h` are then the window's size in layout
 * pixels: the layout reads those where it would otherwise read `100vw` and `100dvh`, which `zoom` leaves unscaled.
 */
export const MIN_WIDTH = 320;
export const MIN_HEIGHT = 320;

let current = 1;

/** The current scale: 1 in a window of the designed size or larger, less in a smaller one. */
export const uiScale = (): number => current;

/** Window pixels (what the pointer and `getBoundingClientRect` report) as layout pixels (what styles are written in). */
export const toLayout = (pixels: number): number => pixels / current;

export function fitScale(root: HTMLElement = document.documentElement): number {
  const width = window.innerWidth;
  const height = window.innerHeight;
  // Both sizes are known before the first paint; a zero (a hidden frame) leaves the page as it is.
  const k = width > 0 && height > 0 ? Math.min(1, width / MIN_WIDTH, height / MIN_HEIGHT) : 1;
  current = k;
  if (k < 1) {
    root.style.zoom = String(k);
    root.style.setProperty('--app-w', `${width / k}px`);
    root.style.setProperty('--app-h', `${height / k}px`);
  } else {
    root.style.removeProperty('zoom');
    root.style.removeProperty('--app-w');
    root.style.removeProperty('--app-h');
  }
  return k;
}

/** Scales the page now and again whenever the window changes size. */
export function watchScale(): void {
  fitScale();
  window.addEventListener('resize', () => {
    fitScale();
  });
}
