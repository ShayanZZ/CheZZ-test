/**
 * Small helpers for movement in the interface. CSS covers most of it; these are for the two things it cannot do:
 * a number or a slider thumb travelling to a new value, and one highlight gliding between buttons.
 * Both stand still for people who ask the system for less motion.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';

export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Quick to leave, gentle to arrive. */
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The value `progress` (0 to 1) of the way from one number to another. */
export const between = (from: number, to: number, progress: number): number =>
  progress >= 1 ? to : from + (to - from) * easeOut(Math.max(0, progress));

/**
 * A number that travels to `target`. Call `snap` before a change that must show at once, which is the case while the
 * person is dragging the thing being shown. `start` makes it travel there when it first appears (a score counting up).
 */
export function useTween(target: number, ms = 360, start = target): [number, () => void] {
  const [shown, setShown] = useState(start);
  const current = useRef(start);
  const snapNext = useRef(false);

  useLayoutEffect(() => {
    const from = current.current;
    const show = (value: number): void => {
      current.current = value;
      setShown(value);
    };
    if (snapNext.current || from === target || reducedMotion()) {
      snapNext.current = false;
      show(target);
      return;
    }
    const began = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const progress = (now - began) / ms;
      show(between(from, target, progress));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target]);

  return [
    shown,
    () => {
      snapNext.current = true;
    },
  ];
}

/** Where `element` sits inside `box`, in layout pixels (unaffected by the app's shrinking transform). */
function offsetIn(element: HTMLElement, box: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== box) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

function placeMark(box: HTMLElement): void {
  const mark = box.querySelector<HTMLElement>(':scope > .slide-mark');
  const chosen = box.querySelector<HTMLElement>('.on');
  if (!mark) return;
  // A dialog that is not open yet, or a hidden screen, has no size: wait for the observer.
  if (box.offsetWidth === 0) return;
  if (!chosen) {
    mark.classList.remove('shown');
    return;
  }
  const { x, y } = offsetIn(chosen, box);
  mark.style.transform = `translate(${x}px, ${y}px)`;
  mark.style.width = `${chosen.offsetWidth}px`;
  mark.style.height = `${chosen.offsetHeight}px`;
  mark.style.borderRadius = getComputedStyle(chosen).borderRadius;
  mark.classList.add('shown');
  box.classList.add('marked');
}

/**
 * One highlight that glides to whichever button inside the box carries the class `on`. The box gets the returned ref
 * and the class `markable`, and a `<span class="slide-mark" aria-hidden="true" />` as a child. Until the highlight
 * has been placed, the chosen button keeps its own. A callback ref, so that a box which mounts later than its
 * component (inside a menu) is picked up too.
 */
export function useSlidingMark(): (box: HTMLElement | null) => void {
  const current = useRef<HTMLElement | null>(null);
  const stop = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    if (current.current) placeMark(current.current);
  });

  return useCallback((box: HTMLElement | null) => {
    stop.current?.();
    stop.current = null;
    current.current = box;
    if (!box) return;
    // From the second frame on, so that the first placement does not slide in from the corner.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        box.classList.add('gliding');
      });
    });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            placeMark(box);
          });
    observer?.observe(box);
    stop.current = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, []);
}
