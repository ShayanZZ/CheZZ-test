import { signal } from '@preact/signals';
import { settings } from '../storage/settings';

/**
 * True while a screen change is animating. A view transition draws the named board above everything else, so a
 * dialog that opens during one would first appear behind the board and then jump in front of it; screens that open
 * a dialog of their own wait for this to become false (see `HomeScreen`).
 */
export const transitioning = signal(false);

/**
 * Time the new screen needs to be built. Not animation frames: while a view transition waits for its update the
 * browser draws nothing, so frames never come. Preact starts its effects (where the board is created) within about
 * 100 ms in that case.
 */
const SETTLE_MS = 60;

const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, SETTLE_MS);
  });

/**
 * Runs a change that swaps one whole screen for another (the game and the analysis board) as one smooth transition:
 * the board glides from its place and size on the old screen to the new one while the rest cross-fades. Without
 * browser support, or with animations switched off, the change is applied at once.
 */
export function withTransition(update: () => void): void {
  const reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('startViewTransition' in document) || reduced || !settings.peek().animations) {
    update();
    return;
  }
  transitioning.value = true;
  const end = (): void => {
    transitioning.value = false;
  };
  const transition = document.startViewTransition(() => {
    update();
    return settle();
  });
  transition.finished.then(end, end);
  // A transition that a newer one replaces rejects `ready`: that is expected, and the change is still applied.
  transition.ready.catch(() => undefined);
}
