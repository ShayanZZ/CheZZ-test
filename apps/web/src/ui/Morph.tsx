import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Room kept around the content so focus rings and shadows are not clipped while the height animates. */
const PAD = 6;

/** Properties whose transition changes the size of the content (a `Collapse` opening, a row growing). */
const LAYOUT_PROPERTIES = new Set([
  'grid-template-rows',
  'height',
  'max-height',
  'width',
  'padding',
  'padding-top',
  'padding-bottom',
  'margin',
  'margin-top',
  'margin-bottom',
]);

/**
 * True while something inside is already animating its own size. The box then follows the content frame by frame
 * instead of starting a second, lagging animation of its own: two animations of the same change were what made a
 * menu's frame and its content move out of step.
 */
const contentIsResizing = (content: HTMLElement): boolean =>
  typeof CSSTransition !== 'undefined' &&
  typeof content.getAnimations === 'function' &&
  content
    .getAnimations({ subtree: true })
    .some(
      (animation) =>
        animation instanceof CSSTransition && LAYOUT_PROPERTIES.has(animation.transitionProperty),
    );

/**
 * A box whose height follows its content smoothly. Whatever changes inside it (a tab swap, an option that appears, a
 * line of text that wraps) makes the box grow or shrink with an animation instead of jumping. Every part of the app
 * where the size of a section can change goes through this, or through `Collapse` for something that opens and closes.
 */
export function Morph({ children, class: extra }: { children: ComponentChildren; class?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content) return;
    // True once the content has been laid out at a real size. A dialog is built before the browser opens it, and a
    // screen can be hidden: in both cases the content has no size yet, and measuring it would make the box start at
    // nothing and grow into place. The box therefore waits (natural height, no transition) for the first real size.
    let sized = false;
    let frame = 0;
    const measure = (): void => {
      if (content.getClientRects().length === 0) return;
      box.style.transition = contentIsResizing(content) ? 'none' : '';
      box.style.height = `${content.offsetHeight + PAD * 2}px`;
      if (sized) return;
      sized = true;
      // Animate only from the next frame on, so that the first size is applied at once.
      frame = requestAnimationFrame(() => {
        setReady(true);
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={outer} class={`morph${ready ? ' ready' : ''}${extra ? ` ${extra}` : ''}`}>
      <div ref={inner} class="morph-inner">
        {children}
      </div>
    </div>
  );
}

/** How long the old content takes to fade out before the new one replaces it; keep equal to `--dur-exit`. */
const OUT_MS = 140;

/**
 * Swaps its content when `id` changes: the old content fades out, the new one fades in, and a `Morph` around it
 * animates the change of height. Content with the same `id` is updated in place.
 */
export function Swap({ id, children }: { id: string; children: ComponentChildren }) {
  const [shown, setShown] = useState<{ id: string; node: ComponentChildren }>({
    id,
    node: children,
  });
  const [out, setOut] = useState(false);
  const latest = useRef(children);
  latest.current = children;

  useEffect(() => {
    if (id === shown.id) return;
    if (reducedMotion()) {
      setShown({ id, node: latest.current });
      return;
    }
    setOut(true);
    const timer = setTimeout(() => {
      setShown({ id, node: latest.current });
      setOut(false);
    }, OUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [id]);

  return <div class={`swap${out ? ' out' : ''}`}>{id === shown.id ? children : shown.node}</div>;
}

/** Something that opens and closes in place: it stays mounted and its height and opacity animate. */
export function Collapse({
  open,
  children,
  class: className,
}: {
  open: boolean;
  children: ComponentChildren;
  class?: string;
}) {
  return (
    <div
      class={`collapse${className ? ` ${className}` : ''}${open ? ' open' : ''}`}
      aria-hidden={!open}
      {...{ inert: !open }}
    >
      <div class="collapse-inner">{children}</div>
    </div>
  );
}
