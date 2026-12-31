import { sideToMove } from './turn';
import { KINDS, kindDistances } from './classify';
import { matchSet } from './templates';
import { CELL, readCell, sampleCell, type CellReading } from './cells';
import { findGrid } from './grid';
import { shapeDescriptor, shapeDistance } from './shape';
import type {
  DetectedCell,
  DetectedPiece,
  Detection,
  PieceColor,
  PieceKind,
  RasterImage,
} from './types';

/** Two silhouettes closer than this (squared distance of their descriptors) are taken to be the same piece. */
const SAME_PIECE = 5;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** How checkerboard-like the squares' own colors are: two colors alternating, each steady across the board (0 to 1). */
function boardQuality(readings: readonly CellReading[]): number {
  const groups: number[][][] = [
    [[], [], []],
    [[], [], []],
  ];
  readings.forEach((reading, i) => {
    const parity = (Math.floor(i / 8) + (i % 8)) % 2;
    reading.background.forEach((v, c) => groups[parity]?.[c]?.push(v));
  });
  const centre = groups.map((g) => g.map(median));
  const l1 = (a: readonly number[], b: readonly number[]): number =>
    a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0);
  const contrast = l1(centre[0] ?? [], centre[1] ?? []);
  const spreads = readings.map((reading, i) =>
    l1(reading.background, centre[(Math.floor(i / 8) + (i % 8)) % 2] ?? []),
  );
  const spread = median(spreads);
  return Math.max(0, Math.min(1, (contrast - 2.5 * spread) / 90));
}

/** Splits the pieces into light and dark by their inner brightness (two groups found by 2-means). */
function splitColors(fills: number[]): number {
  if (fills.length === 0) return 128;
  let low = Math.min(...fills);
  let high = Math.max(...fills);
  if (high - low < 70) return 128;
  for (let k = 0; k < 12; k++) {
    const mid = (low + high) / 2;
    const a = fills.filter((v) => v < mid);
    const b = fills.filter((v) => v >= mid);
    low = a.length > 0 ? a.reduce((s, v) => s + v, 0) / a.length : low;
    high = b.length > 0 ? b.reduce((s, v) => s + v, 0) / b.length : high;
  }
  return (low + high) / 2;
}

interface Piece {
  index: number;
  color: PieceColor;
  descriptor: Float32Array;
  distances: Record<PieceKind, number>;
  certainty: number;
  cluster: number;
}

/**
 * Reads a position from a picture of a board. Finds the board, tells empty squares from occupied ones, splits the pieces into
 * two colors, and names each piece by its silhouette. Pieces that look alike are grouped and named together, so one doubtful
 * silhouette cannot disagree with its twins. Returns `undefined` when no board is found.
 */
export function detectPosition(image: RasterImage): Detection | undefined {
  const grid = findGrid(image);
  if (!grid) return undefined;
  const readings: CellReading[] = [];
  const squares: Float32Array[] = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const square = sampleCell(image, grid, row, col);
      squares.push(square);
      readings.push(readCell(square));
    }
  const quality = boardQuality(readings);
  if (quality < 0.2) return undefined;

  const occupied = readings
    .map((reading, index) => ({ reading, index }))
    .filter(({ reading }) => reading.occupied);
  const cut = splitColors(occupied.map(({ reading }) => reading.fill));
  const pieces: Piece[] = [];
  for (const { reading, index } of occupied) {
    const descriptor = shapeDescriptor(reading.mask, CELL, CELL);
    if (!descriptor) continue;
    pieces.push({
      index,
      color: reading.fill >= cut ? 'w' : 'b',
      descriptor,
      distances: kindDistances(descriptor),
      certainty: reading.certainty,
      cluster: -1,
    });
  }

  // Group alike pieces (same color, nearly the same silhouette).
  const representatives: Piece[] = [];
  for (const piece of pieces) {
    const found = representatives.findIndex(
      (r) => r.color === piece.color && shapeDistance(r.descriptor, piece.descriptor) < SAME_PIECE,
    );
    if (found >= 0) piece.cluster = found;
    else {
      piece.cluster = representatives.length;
      representatives.push(piece);
    }
  }
  const clusters = representatives.map((rep, id) => {
    const members = pieces.filter((p) => p.cluster === id);
    const mean = Object.fromEntries(
      KINDS.map((k) => [k, members.reduce((s, m) => s + m.distances[k], 0) / members.length]),
    ) as Record<PieceKind, number>;
    // How many pieces look alike limits what they can be: a side has one king and rarely more than one queen, so three or more
    // look-alikes are pawns, and two are not kings.
    const allowed = KINDS.filter((k) =>
      members.length >= 3 ? k === 'p' : members.length === 2 ? k !== 'k' : true,
    );
    return {
      id,
      color: rep.color,
      members,
      mean,
      kind: allowed.reduce((a, b) => (mean[b] < mean[a] ? b : a)),
      allowed,
    };
  });

  // Chess knows one king per side: the closest king shape wins, the others take their next best name.
  for (const color of ['w', 'b'] as const) {
    const mine = clusters.filter((c) => c.color === color);
    if (mine.length === 0) continue;
    const king = mine.filter((c) => c.allowed.includes('k')).sort((a, b) => a.mean.k - b.mean.k)[0];
    for (const cluster of mine) {
      if (cluster === king) cluster.kind = 'k';
      else if (cluster.kind === 'k')
        cluster.kind = cluster.allowed
          .filter((k) => k !== 'k')
          .reduce((a, b) => (cluster.mean[b] < cluster.mean[a] ? b : a));
    }
  }

  const cells: DetectedCell[] = readings.map((reading) => ({
    piece: undefined,
    confidence: reading.occupied ? 0 : reading.certainty,
    cluster: -1,
  }));
  for (const cluster of clusters) {
    const ordered = KINDS.map((k) => cluster.mean[k]).sort((a, b) => a - b);
    const margin = (ordered[1] ?? 0) - (ordered[0] ?? 0);
    const confidence =
      Math.max(0.05, Math.min(1, margin / 10)) * (cluster.members.length > 1 ? 1 : 0.9);
    for (const member of cluster.members)
      cells[member.index] = {
        piece: { color: cluster.color, kind: cluster.kind } satisfies DetectedPiece,
        confidence: confidence * Math.min(1, member.certainty + 0.2),
        cluster: cluster.id,
      };
  }

  // A board drawn with one of CheZZ's own sets is read by comparing the pieces themselves.
  const own = matchSet(occupied.map(({ index }) => squares[index] ?? new Float32Array()));
  own?.forEach(({ color, kind, label }, i) => {
    const index = occupied[i]?.index;
    if (index !== undefined)
      cells[index] = { piece: { color, kind }, confidence: 1, cluster: 100 + label };
  });

  // Orientation: the side whose pieces stand nearer the top of the picture is Black's, unless the evidence is thin.
  const rows = (color: PieceColor): number[] =>
    cells.flatMap((c, i) => (c.piece?.color === color ? [Math.floor(i / 8)] : []));
  const white = rows('w');
  const black = rows('b');
  const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const flipped = white.length >= 3 && black.length >= 3 && mean(white) < mean(black) - 1.5;
  return { grid, cells, flipped, quality, turn: sideToMove(image, grid, cells) };
}

/** The piece-placement field of a FEN for the detected position, read from White's side unless `flipped` says otherwise. */
export function fenPlacement(detection: Pick<Detection, 'cells'>, flipped: boolean): string {
  const ranks: string[] = [];
  for (let rank = 0; rank < 8; rank++) {
    let text = '';
    let gap = 0;
    for (let file = 0; file < 8; file++) {
      const row = flipped ? 7 - rank : rank;
      const col = flipped ? 7 - file : file;
      const piece = detection.cells[row * 8 + col]?.piece;
      if (!piece) {
        gap++;
        continue;
      }
      if (gap > 0) text += String(gap);
      gap = 0;
      text += piece.color === 'w' ? piece.kind.toUpperCase() : piece.kind;
    }
    if (gap > 0) text += String(gap);
    ranks.push(text);
  }
  return ranks.join('/');
}
