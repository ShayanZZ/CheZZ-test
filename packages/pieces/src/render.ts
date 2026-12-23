import type { PieceArt, PieceColors, PieceSet } from './types';
import { PIECE_VIEWBOX } from './types';

/** Colours as CSS variables, for use inside the app where the user can recolour pieces. */
export const CSS_COLORS: PieceColors = { fill: 'var(--piece-fill)', stroke: 'var(--piece-stroke)' };

/**
 * SVG markup (no wrapper element) for one piece. The silhouette is stroked once underneath and filled on top,
 * so the outline follows the union of all parts without inner lines. A second subpath inside a body path is a hole (even-odd
 * fill): the board shows through it and it gets an outline of its own, like the cut in the chess.com bishop's head.
 */
export function pieceMarkup(
  set: PieceSet,
  art: PieceArt,
  colors: PieceColors = CSS_COLORS,
): string {
  const outline = art.body
    .map(
      (d) =>
        `<path d="${d}" style="fill:${colors.stroke};fill-rule:evenodd;stroke:${colors.stroke};stroke-width:${set.outline * 2};stroke-linejoin:round"/>`,
    )
    .join('');
  const fill = art.body
    .map((d) => `<path d="${d}" style="fill:${colors.fill};fill-rule:evenodd"/>`)
    .join('');
  const lines = (art.lines ?? [])
    .map(
      (d) =>
        `<path d="${d}" style="fill:none;stroke:${colors.stroke};stroke-width:${set.lineWidth};stroke-linecap:round;stroke-linejoin:round"/>`,
    )
    .join('');
  const marks = (art.marks ?? [])
    .map((d) => `<path d="${d}" style="fill:${colors.stroke}"/>`)
    .join('');
  return outline + fill + lines + marks;
}

/** A complete standalone SVG document for one piece (tests, previews, exports). */
export function pieceSvg(set: PieceSet, art: PieceArt, colors: PieceColors, size = 100): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PIECE_VIEWBOX} ${PIECE_VIEWBOX}" width="${size}" height="${size}">${pieceMarkup(set, art, colors)}</svg>`;
}
