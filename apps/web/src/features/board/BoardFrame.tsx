import type { ComponentChildren } from 'preact';

/** The framed board: a raised wooden-green frame around the squares, with a faint sheen across the glass. */
export function BoardFrame({
  children,
  overlay,
}: {
  children: ComponentChildren;
  overlay?: ComponentChildren;
}) {
  return (
    <div class="board-wrap">
      <div class="board-inner">{children}</div>
      {overlay}
    </div>
  );
}
