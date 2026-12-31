import { watchPictures } from '../features/board/pictures';
import type { Color, Position, Square } from '@chezz/core';
import { useMemo } from 'preact/hooks';
import type { Placement } from '../features/editor/model';
import { boardSvg } from '../features/play/board-image';
import { settings } from '../storage/settings';

/** The square colors of the current board theme, as CSS values. */
export const squareColors = (): { light: string; dark: string } => {
  const style = getComputedStyle(document.documentElement);
  return {
    light: style.getPropertyValue('--sq-light').trim() || '#b7c4a8',
    dark: style.getPropertyValue('--sq-dark').trim() || '#6f8f68',
  };
};

interface PositionViewProps {
  /** A position, or just the pieces (a picture can hold a position that is not legal yet, and still deserves a preview). */
  position: Position | Placement;
  lastMove?: readonly [Square, Square] | undefined;
  orientation?: Color;
  /** Draws the file letters and rank numbers inside the squares. Off by default: small boards read better without. */
  coordinates?: boolean;
  /** Accessible description, for example "Position after 12. Nf3". */
  label: string;
}

/**
 * A small read-only board with the player's piece set and board colors. It scales to the width of its container
 * and is used for previews (import, move hover) where a full interactive board would be too heavy.
 */
/** The board drawing only reads the pieces, so a plain placement is enough to draw it. */
const asPosition = (value: Position | Placement): Position => {
  if (!Array.isArray(value)) return value as Position;
  const board = new Map<Square, { color: Color; role: string }>();
  (value as Placement).forEach((piece, square) => {
    if (piece) board.set(square, { color: piece.color, role: piece.role });
  });
  return { board } as unknown as Position;
};

export function PositionView({
  position,
  lastMove,
  orientation = 'white',
  coordinates = false,
  label,
}: PositionViewProps) {
  watchPictures();
  const pieceSet = settings.value.pieceSet;
  const html = useMemo(() => {
    const { light, dark } = squareColors();
    return boardSvg({
      position: asPosition(position),
      lastMove,
      orientation,
      pieceSetId: pieceSet,
      light,
      dark,
      coordinates,
    }).replace('width="800" height="800"', 'width="100%" height="100%"');
  }, [position, lastMove, orientation, pieceSet, coordinates]);
  return (
    <div
      class="position-view"
      role="img"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
