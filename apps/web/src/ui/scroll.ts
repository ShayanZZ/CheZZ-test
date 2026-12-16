import { toLayout } from '../app/scale';

/**
 * Brings `child` into view by scrolling `container` only. `Element.scrollIntoView` also scrolls every ancestor, which on a
 * phone (where the move list sits below the board) pulled the whole page down to the list after each move.
 */
export function scrollWithin(
  container: HTMLElement | null,
  child: Element | null | undefined,
): void {
  if (!container || !child) return;
  const box = container.getBoundingClientRect();
  const item = child.getBoundingClientRect();
  if (item.top < box.top) container.scrollTop += toLayout(item.top - box.top);
  else if (item.bottom > box.bottom) container.scrollTop += toLayout(item.bottom - box.bottom);
  if (item.left < box.left) container.scrollLeft += toLayout(item.left - box.left);
  else if (item.right > box.right) container.scrollLeft += toLayout(item.right - box.right);
}
