/**
 * Drag and drop for the board editor, feeling like the game board: the piece follows the hand with a little lag and leans
 * into the direction and speed of the movement, and relaxes when the hand stops.
 */
import { toLayout } from '../../app/scale';

const DRAG_THRESHOLD = 5;
const TILT_MAX_X = 14;
const TILT_MAX_Y = 6;
const SCALE = 1.14;

interface DragHooks {
  /** The piece has been picked up (it moved further than a click would). */
  onStart: () => void;
  /** The square under the hand, while dragging. */
  onHover: (square: number | undefined) => void;
  /** The piece was let go: over a square, or `undefined` outside the board. Always called once after `onStart`. */
  onEnd: (target: number | undefined) => void;
}

let justDragged = false;

/** True right after a drag ended, so the click that follows the pointer release can be ignored. */
export const wasDragged = (): boolean => justDragged;

const squareUnder = (x: number, y: number): number | undefined => {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-square]');
  return element?.dataset.square === undefined ? undefined : Number(element.dataset.square);
};

/**
 * Starts following the pointer of `event`. Nothing happens until the pointer has moved a few pixels, so a plain click
 * still reaches the button. `svg` is the piece's drawing; the ghost is as large as the element that was pressed.
 */
export function startDrag(event: PointerEvent, svg: string, hooks: DragHooks): void {
  const origin = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined;
  const host = origin?.closest('dialog');
  if (!origin || !host) return;
  const size = origin.getBoundingClientRect();
  const id = event.pointerId;
  const touch = event.pointerType !== 'mouse';
  let active = false;
  let ghost: HTMLDivElement | undefined;
  let frame = 0;
  let lastX = event.clientX;
  let lastY = event.clientY;
  let tx = lastX;
  let ty = lastY;
  let gx = lastX;
  let gy = lastY;
  let rot = 0;
  let rotTarget = 0;

  const paint = (): void => {
    if (!ghost) return;
    ghost.style.transform = `translate3d(${toLayout(gx - size.width / 2)}px, ${toLayout(gy - size.height / 2)}px, 0) scale(${SCALE}) rotate(${rot}deg)`;
  };
  const loop = (): void => {
    frame = 0;
    if (!active) return;
    rotTarget *= 0.8;
    if (Math.abs(rotTarget) < 0.02) rotTarget = 0;
    rot += (rotTarget - rot) * 0.3;
    if (Math.abs(rot) < 0.02 && rotTarget === 0) rot = 0;
    gx += (tx - gx) * 0.55;
    gy += (ty - gy) * 0.55;
    paint();
    frame = requestAnimationFrame(loop);
  };

  const move = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    if (!active) {
      if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < DRAG_THRESHOLD) return;
      active = true;
      ghost = document.createElement('div');
      ghost.className = 'ed-ghost';
      ghost.style.width = `${toLayout(size.width)}px`;
      ghost.style.height = `${toLayout(size.height)}px`;
      ghost.innerHTML = svg;
      host.appendChild(ghost);
      gx = tx = e.clientX;
      gy = ty = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      paint();
      hooks.onStart();
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    const gain = touch ? 2.6 : 1;
    if (Math.hypot(dx, dy) > (touch ? 0.5 : 1.2))
      rotTarget =
        Math.max(-TILT_MAX_X, Math.min(TILT_MAX_X, dx * 1.1 * gain)) +
        Math.max(-TILT_MAX_Y, Math.min(TILT_MAX_Y, dy * 0.35 * gain));
    tx = e.clientX;
    ty = e.clientY;
    if (!frame) frame = requestAnimationFrame(loop);
    hooks.onHover(squareUnder(e.clientX, e.clientY));
  };

  const finish = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    if (frame) cancelAnimationFrame(frame);
    ghost?.remove();
    if (!active) return;
    active = false;
    // Letting go outside the dialog would otherwise count as a click on its backdrop and close the editor.
    const swallow = (click: Event): void => {
      click.stopPropagation();
      click.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => {
      window.removeEventListener('click', swallow, true);
    }, 60);
    justDragged = true;
    setTimeout(() => {
      justDragged = false;
    }, 0);
    hooks.onEnd(e.type === 'pointercancel' ? undefined : squareUnder(e.clientX, e.clientY));
  };

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
}
