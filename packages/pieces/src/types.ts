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
 * The drawing of one piece, in a 100 x 100 box, as SVG path data. One drawing serves both colors:
 * the renderer fills it with the piece color and outlines it in the contrast color.
 */
export interface PieceArt {
  /** Draws the piece smaller, standing on the same base. */
  scale?: number;
  /** Hides a traced drawing below this height. */
  clip?: number;
  /** Silhouette parts, filled with the piece color. Their union gets one clean outline (no inner strokes). */
  readonly body: readonly string[];
  /** Thin open lines drawn over the body in the outline color (folds, slits, mane). */
  readonly lines?: readonly string[];
  /** Small solid marks in the outline color (eye, nostril). */
  readonly marks?: readonly string[];
  readonly edge?: readonly string[];
  /** A complete drawing (imported artwork) used instead of the layers; `$F` is the piece color, `$S` the outline color. */
  readonly drawing?: string;
  /** Areas filled with the set's own accent color (`PieceSet.tint`). */
  readonly tints?: readonly string[];
  /** Plant parts (body paths) in the fixed green of the piece's side, and the flowers on them. */
  readonly leaf?: readonly string[];
  /** Parts drawn over the body with the same edge as the silhouette, group by group. */
  readonly over?: readonly (readonly string[])[];
  /** Garments and their light piping, the same on both sides. */
  readonly cloth?: readonly string[];
  readonly trim?: readonly string[];
  readonly piping?: readonly string[];
  /** Cut faces as [path, tone]: a positive tone lightens, a negative one darkens. */
  readonly facets?: readonly (readonly [string, number])[];
  /** Gold trim, the same on both sides. */
  readonly golds?: readonly string[];
  readonly blooms?: readonly string[];
  /** Pre-rendered transparent lighting and ground shadow (data URI) laid over the whole box. */
  readonly image?: string;
  /** Finished vector drawings in a 384-unit box, [light side, dark side]. */
  readonly pictures?: readonly [string, string];
  /** Translucent dark areas that give volume, over any piece color. */
  readonly shades?: readonly string[];
  /** Translucent bright areas (highlights and lit top faces). */
  readonly lights?: readonly string[];
}

/** A piece set: data only. Sets live in `src/sets/` and are checked by `validatePieceSet`. */
export interface PieceSet {
  /** Multiplies the edge widths of plant and tinted parts. */
  thin?: number;
  /** Multiplies line weights in small previews, for sets drawn with fine lines. */
  small?: number;
  /** Stable identifier used in saved settings. */
  readonly id: string;
  readonly name: string;
  /** One sentence for the settings screen. */
  readonly description: string;
  /** Every piece looks the same after a 180 degree rotation, so two players facing each other see the same piece. */
  readonly symmetric: boolean;
  readonly author: string;
  /** `GPL-2.0-or-later` marks a set that includes artwork derived from an existing open piece (see THIRD_PARTY_NOTICES.md); no shipped set uses it at the moment. */
  readonly license: 'CC0-1.0' | 'MIT' | 'GPL-2.0-or-later';
  /** Visible outline thickness in drawing units. */
  readonly outline: number;
  /** Line width for `lines`, in drawing units. */
  readonly lineWidth: number;
  readonly tint?: string;
  readonly pieces: Readonly<Record<PieceRole, PieceArt>>;
}

export interface PieceColors {
  readonly fill: string;
  readonly stroke: string;
}
