/** A picture as the browser's `ImageData` or a decoded PNG gives it: RGBA, one byte per channel, row by row. */
export interface RasterImage {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

/** The board's outer square in the picture, in pixels: eight squares side by side start at (x, y) and are `size` wide in total. */
export interface Grid {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export type PieceColor = 'w' | 'b';
export type PieceKind = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

export interface DetectedPiece {
  readonly color: PieceColor;
  readonly kind: PieceKind;
}

/** One square of the picture. */
export interface DetectedCell {
  /** `undefined` for an empty square. */
  readonly piece: DetectedPiece | undefined;
  /** How sure the reading is, 0 to 1 (empty squares: how sure it is that nothing stands there). */
  readonly confidence: number;
  /** Pieces that look alike (same colour and shape) share a number; `-1` for empty squares. */
  readonly cluster: number;
}

export interface Detection {
  readonly grid: Grid;
  /** 64 squares as they appear in the picture, row by row from the top left. */
  readonly cells: readonly DetectedCell[];
  /** True when the picture shows the board from Black's side (judged from where the pieces stand; easy to override). */
  readonly flipped: boolean;
  /** How board-like the found grid is, 0 to 1. */
  readonly quality: number;
  /** Who moves next, when the picture marks the last move. */
  readonly turn?: PieceColor | undefined;
}
