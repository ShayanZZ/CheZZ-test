/** Piece kinds, named as in `@chezz/core` (and chessops). This package stands alone and does not import core. */
export type PieceRole = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type PieceColor = 'white' | 'black';

export const PIECE_ROLES: readonly PieceRole[] = [
  'king',
  'queen',
  'rook',
  'bishop',
  'knight',
  'pawn',
];

/** Side length of the square drawing area every piece is designed on. */
export const PIECE_VIEWBOX = 100;

/**
 * The drawing of one piece, in a 100 x 100 box, as SVG path data. One drawing serves both colours:
 * the renderer fills it with the piece colour and outlines it in the contrast colour.
 */
export interface PieceArt {
  /** Silhouette parts, filled with the piece colour. Their union gets one clean outline (no inner strokes). */
  readonly body: readonly string[];
  /** Thin open lines drawn over the body in the outline colour (folds, slits, mane). */
  readonly lines?: readonly string[];
  /** Small solid marks in the outline colour (eye, nostril). */
  readonly marks?: readonly string[];
}

/** A piece set: data only. Sets live in `src/sets/` and are checked by `validatePieceSet`. */
export interface PieceSet {
  /** Stable identifier used in saved settings. */
  readonly id: string;
  readonly name: string;
  /** One sentence for the settings screen. */
  readonly description: string;
  /** Every piece looks the same after a 180 degree rotation, so two players facing each other see the same piece. */
  readonly symmetric: boolean;
  readonly author: string;
  /** `GPL-2.0-or-later` marks a set that includes artwork derived from an existing open piece (see THIRD_PARTY_NOTICES.md); no shipped set uses it at the moment. */
  readonly license: 'CC0-1.0' | 'GPL-2.0-or-later';
  /** Visible outline thickness in drawing units. */
  readonly outline: number;
  /** Line width for `lines`, in drawing units. */
  readonly lineWidth: number;
  readonly pieces: Readonly<Record<PieceRole, PieceArt>>;
}

export interface PieceColors {
  readonly fill: string;
  readonly stroke: string;
}
