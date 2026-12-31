import type { Grid, RasterImage } from './types';

/** Side, in pixels, of the working copy made of every square. */
export const CELL = 64;

/** Shrinks (or stretches) one square of the board to CELL x CELL pixels by averaging. Returns RGB floats. */
export function sampleCell(image: RasterImage, grid: Grid, row: number, col: number): Float32Array {
  const cell = grid.size / 8;
  // A small inset keeps the grid lines and their anti-aliasing out of the square.
  const inset = cell * 0.02;
  const x0 = grid.x + col * cell + inset;
  const y0 = grid.y + row * cell + inset;
  const span = cell - inset * 2;
  const out = new Float32Array(CELL * CELL * 3);
  const step = span / CELL;
  for (let ty = 0; ty < CELL; ty++) {
    const ya = Math.floor(y0 + ty * step);
    const yb = Math.max(ya + 1, Math.ceil(y0 + (ty + 1) * step));
    for (let tx = 0; tx < CELL; tx++) {
      const xa = Math.floor(x0 + tx * step);
      const xb = Math.max(xa + 1, Math.ceil(x0 + (tx + 1) * step));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = ya; y < yb; y++) {
        if (y < 0 || y >= image.height) continue;
        for (let x = xa; x < xb; x++) {
          if (x < 0 || x >= image.width) continue;
          const at = (y * image.width + x) * 4;
          r += image.data[at] ?? 0;
          g += image.data[at + 1] ?? 0;
          b += image.data[at + 2] ?? 0;
          n++;
        }
      }
      const o = (ty * CELL + tx) * 3;
      if (n > 0) {
        out[o] = r / n;
        out[o + 1] = g / n;
        out[o + 2] = b / n;
      }
    }
  }
  return out;
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** What stands on one square, as far as its pixels say. */
export interface CellReading {
  /** The piece's silhouette (1 inside), CELL x CELL, holes filled; all zero for an empty square. */
  readonly mask: Uint8Array;
  readonly occupied: boolean;
  /** How clearly the square is occupied or empty, 0 to 1. */
  readonly certainty: number;
  /** Brightness (0 to 255) of the piece's inner color; meaningful when occupied. */
  readonly fill: number;
  /** The square's own color, taken from its edge. */
  readonly background: readonly [number, number, number];
}

const AT = (i: number, n: number): number => (i < 0 ? 0 : i >= n ? n - 1 : i);

/** Grows (or shrinks) a mask by one pixel. */
function morph(mask: Uint8Array, grow: boolean): Uint8Array {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      let any = 0;
      let all = 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = mask[AT(y + dy, CELL) * CELL + AT(x + dx, CELL)] ?? 0;
          any |= v;
          all &= v;
        }
      }
      out[y * CELL + x] = grow ? any : all;
    }
  }
  return out;
}

/** Marks everything not enclosed by the mask (reachable from the border without crossing it). */
function outside(mask: Uint8Array): Uint8Array {
  const seen = new Uint8Array(CELL * CELL);
  const stack: number[] = [];
  const push = (x: number, y: number): void => {
    const i = y * CELL + x;
    if (!mask[i] && !seen[i]) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  for (let k = 0; k < CELL; k++) {
    push(k, 0);
    push(k, CELL - 1);
    push(0, k);
    push(CELL - 1, k);
  }
  while (stack.length > 0) {
    const i = stack.pop() ?? 0;
    const x = i % CELL;
    const y = (i - x) / CELL;
    if (x > 0) push(x - 1, y);
    if (x < CELL - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < CELL - 1) push(x, y + 1);
  }
  return seen;
}

interface Parts {
  readonly label: Int32Array;
  readonly sizes: number[];
  /** Bounding boxes as [x0, y0, x1, y1]. */
  readonly boxes: [number, number, number, number][];
}

/** Splits a mask into its connected parts (4-connected). */
function parts(mask: Uint8Array): Parts {
  const label = new Int32Array(CELL * CELL).fill(-1);
  const sizes: number[] = [];
  const boxes: Parts['boxes'] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || (label[start] ?? -1) >= 0) continue;
    const id = sizes.length;
    let size = 0;
    const box: [number, number, number, number] = [CELL, CELL, -1, -1];
    const stack = [start];
    label[start] = id;
    while (stack.length > 0) {
      const i = stack.pop() ?? 0;
      size++;
      const x = i % CELL;
      const y = (i - x) / CELL;
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        if (nx < 0 || ny < 0 || nx >= CELL || ny >= CELL) continue;
        const j = ny * CELL + nx;
        if (mask[j] && (label[j] ?? -1) < 0) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    sizes.push(size);
    boxes.push(box);
  }
  return { label, sizes, boxes };
}

/** Keeps the largest connected part of a mask, plus parts at least a quarter as large. */
function largestParts(mask: Uint8Array): Uint8Array {
  const { label, sizes } = parts(mask);
  const biggest = Math.max(0, ...sizes);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    const id = label[i] ?? -1;
    if (id >= 0 && (sizes[id] ?? 0) >= biggest * 0.25) out[i] = 1;
  }
  return out;
}

/**
 * Removes the small marks that boards print in a square's corner (file letters, rank numbers), so they cannot join a piece
 * standing next to them: a mark is a small part that lies wholly inside one of the square's corners.
 */
function dropLabels(mask: Uint8Array): Uint8Array {
  const { label, sizes, boxes } = parts(mask);
  const reach = CELL * 0.4;
  const drop = sizes.map((size, id) => {
    const box = boxes[id];
    if (!box || size > CELL * CELL * 0.035) return false;
    const left = box[2] < reach;
    const right = box[0] > CELL - reach;
    const top = box[3] < reach;
    const bottom = box[1] > CELL - reach;
    return (left || right) && (top || bottom);
  });
  const out = mask.slice();
  for (let i = 0; i < out.length; i++) if (drop[label[i] ?? -1]) out[i] = 0;
  return out;
}

/** Reads one square: the piece's silhouette, whether the square is occupied, and the piece's inner brightness. */
export function readCell(rgb: Float32Array): CellReading {
  const px = (i: number, c: number): number => rgb[i * 3 + c] ?? 0;
  // The square's own color: the median of a thin ring along its edge, where pieces rarely reach.
  const ring: number[] = [];
  for (let y = 0; y < CELL; y++)
    for (let x = 0; x < CELL; x++)
      if (Math.min(x, y, CELL - 1 - x, CELL - 1 - y) < 3) ring.push(y * CELL + x);
  const bg: [number, number, number] = [
    median(ring.map((i) => px(i, 0))),
    median(ring.map((i) => px(i, 1))),
    median(ring.map((i) => px(i, 2))),
  ];
  const distance = (i: number): number =>
    Math.abs(px(i, 0) - bg[0]) + Math.abs(px(i, 1) - bg[1]) + Math.abs(px(i, 2) - bg[2]);
  // The threshold rises with the square's own texture (waves, gradients) so that texture is not mistaken for a piece.
  const ringDistances = ring.map(distance).sort((a, b) => a - b);
  const p90 = ringDistances[Math.floor(ringDistances.length * 0.9)] ?? 0;
  // Capped: a wide piece that reaches the edge must not pass for texture and hide itself.
  const threshold = Math.max(36, Math.min(p90 * 1.6 + 25, 110));

  let mask: Uint8Array = new Uint8Array(CELL * CELL);
  for (let i = 0; i < mask.length; i++) mask[i] = distance(i) > threshold ? 1 : 0;
  mask = dropLabels(mask);
  // Close small gaps, then fill what the outline encloses (a white piece on a white square is an outline only).
  mask = morph(morph(mask, true), false);
  const empty = outside(mask);
  const filled = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) filled[i] = empty[i] ? 0 : 1;
  const shape = largestParts(filled);

  let area = 0;
  let x0 = CELL;
  let x1 = -1;
  let y0 = CELL;
  let y1 = -1;
  for (let i = 0; i < shape.length; i++) {
    if (!shape[i]) continue;
    area++;
    const x = i % CELL;
    const y = (i - x) / CELL;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const height = y1 - y0 + 1;
  const width = x1 - x0 + 1;
  const occupied = area >= CELL * CELL * 0.1 && height >= CELL * 0.38 && width >= CELL * 0.22;
  if (!occupied) {
    const certainty = area < CELL * CELL * 0.04 ? 1 : 0.55;
    return {
      mask: new Uint8Array(CELL * CELL),
      occupied: false,
      certainty,
      fill: 0,
      background: bg,
    };
  }

  // The piece's inner color: the median brightness of the silhouette with its rim worn away.
  let core: Uint8Array = shape;
  for (let k = 0; k < 4; k++) core = morph(core, false);
  const inner: number[] = [];
  const pool = core.some((v) => v) ? core : shape;
  for (let i = 0; i < pool.length; i++)
    if (pool[i]) inner.push(0.299 * px(i, 0) + 0.587 * px(i, 1) + 0.114 * px(i, 2));
  return {
    mask: shape,
    occupied: true,
    certainty: Math.min(1, area / (CELL * CELL * 0.18)),
    fill: median(inner),
    background: bg,
  };
}

/** Side of the color thumbnails that CheZZ's own pieces are compared by. */
export const THUMB = 16;

/** A square's RGB samples averaged down to THUMB x THUMB. */
export function thumbnail(rgb: Float32Array): Float32Array {
  const out = new Float32Array(THUMB * THUMB * 3);
  const step = CELL / THUMB;
  for (let y = 0; y < CELL; y++)
    for (let x = 0; x < CELL; x++) {
      const at = (Math.floor(y / step) * THUMB + Math.floor(x / step)) * 3;
      for (let c = 0; c < 3; c++)
        out[at + c] = (out[at + c] ?? 0) + (rgb[(y * CELL + x) * 3 + c] ?? 0) / (step * step);
    }
  return out;
}
