import type { PieceArt, PieceColors, PieceSet } from './types';
import { PIECE_VIEWBOX } from './types';

/** Colors as CSS variables, for use inside the app where the user can recolor pieces. */
export const CSS_COLORS: PieceColors = { fill: 'var(--piece-fill)', stroke: 'var(--piece-stroke)' };

/**
 * SVG markup (no wrapper element) for one piece. The silhouette is stroked once underneath and filled on top,
 * so the outline follows the union of all parts without inner lines. A second subpath inside a body path is a hole (even-odd
 * fill): the board shows through it and it gets an outline of its own, like the cut in the chess.com bishop's head.
 */
function drawPiece(set: PieceSet, art: PieceArt, colors: PieceColors = CSS_COLORS): string {
  // Plant sets keep their greens; the side is told by the fill (CSS variables inside the app).
  const live = colors.fill.startsWith('var(');
  const dark = !live && parseInt(colors.fill.slice(1, 3), 16) < 128;
  const leafFill = live ? 'var(--leaf-fill)' : dark ? '#3d6537' : '#b5c68a';
  const bloomFill = live ? 'var(--bloom-fill)' : dark ? '#f0a646' : '#d5586b';
  // Painted and rendered art keeps a dark edge on both sides.
  if (art.leaf || art.image || art.pictures || art.golds || art.cloth)
    colors = { fill: colors.fill, stroke: art.leaf ? '#1f2b1b' : '#14140f' };
  if (art.drawing) return art.drawing.replaceAll('$F', colors.fill).replaceAll('$S', colors.stroke);
  const outline = art.body
    .map(
      (d) =>
        `<path d="${d}" style="fill:${colors.stroke};fill-rule:evenodd;stroke:${colors.stroke};stroke-width:${set.outline * 2};stroke-linejoin:round"/>`,
    )
    .join('');
  const fill = art.body
    .map(
      (d) =>
        `<path d="${d}" style="fill:${colors.fill};fill-rule:evenodd${
          set.thin
            ? `;stroke:${colors.stroke};stroke-width:${String(2 * set.thin)};stroke-linejoin:round`
            : ''
        }"/>`,
    )
    .join('');
  const tone = (paths: readonly string[] | undefined, color: string, opacity: number): string =>
    (paths ?? []).map((d) => `<path d="${d}" style="fill:${color};opacity:${opacity}"/>`).join('');
  const volume = tone(art.shades, '#000', 0.36) + tone(art.lights, '#fff', 0.34);
  const lines = (art.lines ?? [])
    .map(
      (d) =>
        `<path d="${d}" style="fill:none;stroke:${colors.stroke};stroke-width:${set.lineWidth};stroke-linecap:round;stroke-linejoin:round"/>`,
    )
    .join('');
  // The heavy dark edge of the traced Swim drawings, for the pieces redrawn here.
  const edge = (art.edge ?? [])
    .map(
      (d) =>
        `<path d="${d}" style="fill:none;stroke:#151712;stroke-width:3.2;stroke-linejoin:round"/>`,
    )
    .join('');
  const marks =
    edge + (art.marks ?? []).map((d) => `<path d="${d}" style="fill:${colors.stroke}"/>`).join('');
  const tints = (art.tints ?? [])
    .map(
      (d) =>
        `<path d="${d}" style="fill:${set.tint ?? colors.fill};stroke:${colors.stroke};stroke-width:${String(1.4 * (set.thin ?? 1))};stroke-linejoin:round"/>`,
    )
    .join('');
  const paint = (paths: readonly string[] | undefined, color: string, width: number): string =>
    (paths ?? [])
      .map(
        (d) =>
          `<path d="${d}" style="fill:${color};stroke:${colors.stroke};stroke-width:${width};stroke-linejoin:round"/>`,
      )
      .join('');
  // The owner's drawings are vector paths in a 384-unit box; each side's one is shown or hidden.
  const side = (drawing: string, name: string, on: boolean) =>
    `<g transform="scale(${String(100 / 384)})" style="opacity:${live ? `var(${name})` : on ? 1 : 0}">${drawing}</g>`;
  const image = art.pictures
    ? side(art.pictures[0], '--light-art', !dark) + side(art.pictures[1], '--dark-art', dark)
    : art.image
      ? `<image href="${art.image}" width="100" height="100"/>`
      : '';
  const plant = paint(art.leaf, leafFill, 2 * (set.thin ?? 1));
  const flowers = paint(art.blooms, bloomFill, set.thin ?? 1);
  // Raised gold: a cast shadow below, then the metal with a lit upper edge.
  const gold = (art.golds ?? [])
    .map(
      (d) =>
        `<path d="${d}" transform="translate(1.2 1.4)" style="fill:#000;opacity:0.6"/>` +
        `<path d="${d}" style="fill:#e8b547;stroke:#6e4a0e;stroke-width:0.9;stroke-linejoin:round"/>` +
        `<path d="${d}" transform="translate(0.4 0.5)" style="fill:none;stroke:#fff0b8;stroke-width:0.45;opacity:0.85"/>`,
    )
    .join('');
  const cloth = paint(art.cloth, '#1c6b40', 0) + paint(art.piping, '#c3c5cb', 0);
  const facets = (art.facets ?? [])
    .map(
      ([d, t]) =>
        `<path d="${d}" style="fill:${t > 0 ? '#fff' : '#000'};fill-opacity:${Math.min(Math.abs(t), 1).toFixed(2)};stroke:${colors.stroke};stroke-opacity:0.4;stroke-width:0.6;stroke-linejoin:round"/>`,
    )
    .join('');
  const trim = (art.trim ?? [])
    .map(
      (d) =>
        `<path d="${d}" style="fill:none;stroke:#cdd3da;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round"/>`,
    )
    .join('');
  const over = (art.over ?? [])
    .map(
      (group) =>
        paint(group, colors.stroke, set.outline * 2) +
        group.map((d) => `<path d="${d}" style="fill:${colors.fill}"/>`).join(''),
    )
    .join('');
  // A traced drawing can carry a ground line wider than its base: cut it off there.
  const drawn =
    art.clip === undefined
      ? image
      : `<svg width="100" height="${String(art.clip)}" viewBox="0 0 100 ${String(art.clip)}">${image}</svg>`;
  return (
    outline +
    fill +
    facets +
    over +
    plant +
    cloth +
    trim +
    tints +
    volume +
    gold +
    drawn +
    lines +
    marks +
    flowers
  );
}

/** A complete standalone SVG document for one piece (tests, previews, exports). */
export function pieceSvg(set: PieceSet, art: PieceArt, colors: PieceColors, size = 100): string {
  let markup = pieceMarkup(set, art, colors);
  const bold = set.small;
  if (bold && size <= 40)
    markup = markup.replace(
      /stroke-width:([\d.]+)/g,
      (_, width: string) =>
        // The dark edge (the wider stroke) grows more than the line, so the line stays open and legible.
        `stroke-width:${(Number(width) * bold * (Number(width) > 5 ? 1.15 : 0.8)).toFixed(2)}`,
    );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PIECE_VIEWBOX} ${PIECE_VIEWBOX}" width="${size}" height="${size}">${markup}</svg>`;
}

/** A piece's markup. A scaled piece shrinks towards its base and keeps the set's line weights. */
export function pieceMarkup(
  set: PieceSet,
  art: PieceArt,
  colors: PieceColors = CSS_COLORS,
): string {
  const markup = drawPiece(set, art, colors);
  const k = art.scale;
  if (!k) return markup;
  const kept = markup.replace(
    /stroke-width:([\d.]+)/g,
    (_, width: string) => `stroke-width:${(Number(width) / k).toFixed(2)}`,
  );
  return `<g transform="translate(50 91) scale(${String(k)}) translate(-50 -91)">${kept}</g>`;
}
