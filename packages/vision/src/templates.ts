// Exact recognition of CheZZ's own picture and multi-colored pieces. Their outlines say little, so each square is
// compared with small color thumbnails of those pieces, laid over the square's own color.
import type { PieceColor, PieceKind } from './types';
import { thumbnail, THUMB } from './cells';
import { decode } from './classify';
import { TEMPLATE_DATA, TEMPLATE_LABELS } from './template-data';

const SIDE = THUMB;
/** Largest average difference per channel (0 to 255) at which a board still counts as drawn with one of these sets. */
const CLOSE = 22;
/** Templates of one set: two colors of six pieces. */
const PER_SET = 12;
const BYTES = SIDE * SIDE * 4;

let decoded: Uint8Array | undefined;

function background(seen: Float32Array): number[] {
  const ring = Array.from({ length: SIDE * SIDE }, (_, i) => i).filter((i) => {
    const x = i % SIDE;
    const y = Math.floor(i / SIDE);
    return x === 0 || y === 0 || x === SIDE - 1 || y === SIDE - 1;
  });
  return [0, 1, 2].map((c) => {
    const values = ring.map((i) => seen[i * 3 + c] ?? 0).sort((a, b) => a - b);
    return values[values.length >> 1] ?? 0;
  });
}

/** Compared only where the piece or the template shows something: a mostly empty square must not count as agreement. */
function difference(data: Uint8Array, label: number, seen: Float32Array, bg: number[]): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < SIDE * SIDE; i++) {
    const at = label * BYTES + i * 4;
    const alpha = (data[at + 3] ?? 0) / 255;
    let off = 0;
    let drawn = 0;
    for (let c = 0; c < 3; c++) {
      const value = seen[i * 3 + c] ?? 0;
      off += Math.abs(value - (data[at + c] ?? 0) - (bg[c] ?? 0) * (1 - alpha));
      drawn += Math.abs(value - (bg[c] ?? 0));
    }
    if (alpha < 0.1 && drawn < 36) continue;
    sum += off / 3;
    count++;
  }
  return sum / Math.max(1, count);
}

export interface TemplateMatch {
  color: PieceColor;
  kind: PieceKind;
  label: number;
}

/**
 * Reads the occupied squares of a board drawn with one of CheZZ's own sets. A board uses a single set, so the set that
 * fits all squares best is chosen first and each piece is then named among its twelve. `undefined` when none fits.
 */
export function matchSet(squares: readonly Float32Array[]): TemplateMatch[] | undefined {
  decoded ??= decode(TEMPLATE_DATA);
  const data = decoded;
  const seen = squares.map(thumbnail).map((small) => ({ small, bg: background(small) }));
  let best = CLOSE;
  let found: number[] | undefined;
  for (let first = 0; first < TEMPLATE_LABELS.length; first += PER_SET) {
    let total = 0;
    const labels = seen.map(({ small, bg }) => {
      let low = Infinity;
      let at = first;
      for (let label = first; label < first + PER_SET; label++) {
        const off = difference(data, label, small, bg);
        if (off < low) {
          low = off;
          at = label;
        }
      }
      total += low;
      return at;
    });
    const mean = total / Math.max(1, seen.length);
    if (mean < best) {
      best = mean;
      found = labels;
    }
  }
  return found?.map((label) => {
    const letter = TEMPLATE_LABELS[label] ?? 'P';
    return {
      color: letter === letter.toUpperCase() ? 'w' : 'b',
      kind: letter.toLowerCase() as PieceKind,
      label,
    };
  });
}
