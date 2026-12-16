import type { Color, Position, Square } from '@chezz/core';
import { render } from 'preact';
import { signal } from '@preact/signals';
import { toLayout, uiScale } from '../../app/scale';
import { PositionView } from '../../ui/PositionView';

/** What the popup shows and where the hovered move sits on screen. */
interface Preview {
  position: Position;
  lastMove: readonly [Square, Square] | undefined;
  orientation: Color;
  /** The move as it is written in the list, for example "12. Nf3". */
  title: string;
  /** The rating of the move (for example "Blunder"), when the game was reviewed. */
  note: string | undefined;
  anchor: DOMRect;
}

const current = signal<Preview | null>(null);
const BOARD = 184;
const GAP = 8;
const SHOW_DELAY_MS = 140;
let timer = 0;
let mounted = false;

function Popup() {
  const preview = current.value;
  if (!preview) return null;
  const { anchor } = preview;
  // The anchor is in window pixels, the preview is drawn in layout pixels (they differ while the page is scaled down).
  const width = BOARD + 16;
  const height = BOARD + 16 + (preview.note ? 46 : 28);
  const shownWidth = width * uiScale();
  const shownHeight = height * uiScale();
  const left = toLayout(
    Math.min(
      window.innerWidth - shownWidth - 8,
      Math.max(8, anchor.left + anchor.width / 2 - shownWidth / 2),
    ),
  );
  const above = anchor.top - shownHeight - GAP;
  const top = toLayout(
    above >= 8 ? above : Math.min(window.innerHeight - shownHeight - 8, anchor.bottom + GAP),
  );
  return (
    <div
      class="move-preview"
      style={{ left: `${left}px`, top: `${top}px`, width: `${width}px` }}
      aria-hidden="true"
    >
      <PositionView
        position={preview.position}
        lastMove={preview.lastMove}
        orientation={preview.orientation}
        label={preview.title}
      />
      <div class="move-preview-title">{preview.title}</div>
      {preview.note ? <div class="move-preview-note">{preview.note}</div> : null}
    </div>
  );
}

/** Shows the board as it stands after a move, next to the move, after a short pause (mouse only). */
export function showMovePreview(preview: Omit<Preview, 'anchor'>, element: Element): void {
  if (!mounted) {
    const host = document.createElement('div');
    host.id = 'move-preview-host';
    document.body.appendChild(host);
    render(<Popup />, host);
    mounted = true;
  }
  window.clearTimeout(timer);
  const open = (): void => {
    current.value = { ...preview, anchor: element.getBoundingClientRect() };
  };
  if (current.value) open();
  else timer = window.setTimeout(open, SHOW_DELAY_MS);
}

export function hideMovePreview(): void {
  window.clearTimeout(timer);
  current.value = null;
}
