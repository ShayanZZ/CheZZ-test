import type { DetectedCell, Grid, PieceColor, RasterImage } from './types';

/** Where a square's colour is sampled: just inside its corners, clear of the piece. */
const INSET = [0.08, 0.92];
/** How far (RGB distance) a square must be from the others of its shade to count as tinted. */
const TINTED = 30;

/** The middle value, so one odd sample (a coordinate label, the tip of a piece) does not count. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return ((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2;
}

const medianColour = (colours: number[][]) =>
  [0, 1, 2].map((c) => median(colours.map((x) => x[c] ?? 0)));

/**
 * Who moves next, read from the two squares a board tints to show the last move: the side that did not just arrive.
 * `undefined` when the picture does not show exactly that.
 */
export function sideToMove(
  image: RasterImage,
  grid: Grid,
  cells: readonly DetectedCell[],
): PieceColor | undefined {
  const square = grid.size / 8;
  const pixel = (x: number, y: number) => {
    const px = Math.min(image.width - 1, Math.max(0, Math.round(x)));
    const py = Math.min(image.height - 1, Math.max(0, Math.round(y)));
    const at = (py * image.width + px) * 4;
    return [0, 1, 2].map((c) => image.data[at + c] ?? 0);
  };
  const shade = (i: number) => ((i % 8) + Math.floor(i / 8)) % 2;
  const colours = cells.map((_, i) =>
    medianColour(
      INSET.flatMap((dy) =>
        INSET.map((dx) =>
          pixel(grid.x + ((i % 8) + dx) * square, grid.y + (Math.floor(i / 8) + dy) * square),
        ),
      ),
    ),
  );
  const usual = [0, 1].map((s) => medianColour(colours.filter((_, i) => shade(i) === s)));
  const tinted = cells.filter((_, i) => {
    const base = usual[shade(i)] ?? [];
    return Math.hypot(...(colours[i] ?? []).map((value, c) => value - (base[c] ?? 0))) > TINTED;
  });
  if (tinted.length !== 2) return undefined;
  const [arrived, other] = tinted.flatMap((cell) => (cell.piece ? [cell.piece.color] : []));
  if (!arrived || other) return undefined;
  return arrived === 'w' ? 'b' : 'w';
}
