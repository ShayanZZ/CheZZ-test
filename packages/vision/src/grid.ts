import type { Grid, RasterImage } from './types';

/** Edge strength maps of a picture, kept as running sums so any straight line's total is two lookups. */
interface Edges {
  readonly w: number;
  readonly h: number;
  /** Vertical edges (between column x - 1 and x), summed down each column: index `x * (h + 1) + y`. */
  readonly down: Float32Array;
  /** Horizontal edges (between row y - 1 and y), summed along each row: index `y * (w + 1) + x`. */
  readonly along: Float32Array;
}

/** Averages the picture down by a whole factor (RGB only). */
function shrink(image: RasterImage, factor: number): { w: number; h: number; rgb: Float32Array } {
  const w = Math.floor(image.width / factor);
  const h = Math.floor(image.height / factor);
  const rgb = new Float32Array(w * h * 3);
  const area = factor * factor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < factor; j++) {
        for (let i = 0; i < factor; i++) {
          const at = ((y * factor + j) * image.width + x * factor + i) * 4;
          r += image.data[at] ?? 0;
          g += image.data[at + 1] ?? 0;
          b += image.data[at + 2] ?? 0;
        }
      }
      const o = (y * w + x) * 3;
      rgb[o] = r / area;
      rgb[o + 1] = g / area;
      rgb[o + 2] = b / area;
    }
  }
  return { w, h, rgb };
}

function edgesOf(w: number, h: number, rgb: Float32Array): Edges {
  const down = new Float32Array((w + 1) * (h + 1));
  const along = new Float32Array((h + 1) * (w + 1));
  const px = (x: number, y: number, c: number): number => rgb[(y * w + x) * 3 + c] ?? 0;
  for (let x = 1; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < h; y++) {
      sum +=
        Math.abs(px(x, y, 0) - px(x - 1, y, 0)) +
        Math.abs(px(x, y, 1) - px(x - 1, y, 1)) +
        Math.abs(px(x, y, 2) - px(x - 1, y, 2));
      down[x * (h + 1) + y + 1] = sum;
    }
  }
  for (let y = 1; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++) {
      sum +=
        Math.abs(px(x, y, 0) - px(x, y - 1, 0)) +
        Math.abs(px(x, y, 1) - px(x, y - 1, 1)) +
        Math.abs(px(x, y, 2) - px(x, y - 1, 2));
      along[y * (w + 1) + x + 1] = sum;
    }
  }
  return { w, h, down, along };
}

/** Mean edge strength along a vertical line at column `x` from row `a` to `b`, tolerating a pixel of misplacement. */
function vertical(e: Edges, x: number, a: number, b: number): number {
  let best = 0;
  for (let dx = -1; dx <= 1; dx++) {
    const xx = x + dx;
    if (xx < 1 || xx >= e.w) continue;
    const sum = (e.down[xx * (e.h + 1) + b] ?? 0) - (e.down[xx * (e.h + 1) + a] ?? 0);
    if (sum > best) best = sum;
  }
  return best / Math.max(1, b - a);
}

function horizontal(e: Edges, y: number, a: number, b: number): number {
  let best = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const yy = y + dy;
    if (yy < 1 || yy >= e.h) continue;
    const sum = (e.along[yy * (e.w + 1) + b] ?? 0) - (e.along[yy * (e.w + 1) + a] ?? 0);
    if (sum > best) best = sum;
  }
  return best / Math.max(1, b - a);
}

/**
 * How well an 8 x 8 grid with squares of `s` pixels at (x0, y0) fits the picture: the average edge strength along its nine
 * vertical and nine horizontal lines. A line that falls on the picture's own border carries no edge by nature and is left out.
 */
function score(e: Edges, x0: number, y0: number, s: number): number {
  const x1 = x0 + 8 * s;
  const y1 = y0 + 8 * s;
  if (x0 < 0 || y0 < 0 || x1 > e.w + 1 || y1 > e.h + 1) return -1;
  const ya = Math.max(0, Math.round(y0));
  const yb = Math.min(e.h, Math.round(y1));
  const xa = Math.max(0, Math.round(x0));
  const xb = Math.min(e.w, Math.round(x1));
  const values: number[] = [];
  for (let k = 0; k <= 8; k++) {
    const x = Math.round(x0 + k * s);
    if (x > 1 && x < e.w - 1) values.push(vertical(e, x, ya, yb));
    const y = Math.round(y0 + k * s);
    if (y > 1 && y < e.h - 1) values.push(horizontal(e, y, xa, xb));
  }
  if (values.length < 12) return -1;
  // The middle half of the lines decides, so a few very strong lines (a picture frame) cannot stand in for a whole grid; the
  // overall mean breaks ties, favouring the grid whose outer lines are strong too.
  values.sort((a, b) => a - b);
  const mid = values.slice(Math.floor(values.length * 0.25), Math.ceil(values.length * 0.75));
  const mean = (list: number[]): number => list.reduce((sum, v) => sum + v, 0) / list.length;
  return mean(mid) + 0.15 * mean(values);
}

/**
 * Finds the 8 x 8 board in a picture: the grid whose lines carry the strongest edges. A coarse search on a shrunken copy
 * finds the neighbourhood, a fine search on the full picture settles the exact position and size.
 */
export function findGrid(image: RasterImage): Grid | undefined {
  const shortSide = Math.min(image.width, image.height);
  if (shortSide < 160) return undefined;
  const factor = Math.max(1, Math.floor(shortSide / 200));
  const coarse = shrink(image, factor);
  const ce = edgesOf(coarse.w, coarse.h, coarse.rgb);
  let best = { x: 0, y: 0, s: 0, v: -1 };
  const sMin = Math.max(6, Math.floor(28 / factor));
  const sMax = Math.floor(Math.min(coarse.w, coarse.h) / 8);
  for (let s = sMin; s <= sMax; s += 0.5) {
    for (let y = 0; y + 8 * s <= coarse.h + 1; y++) {
      for (let x = 0; x + 8 * s <= coarse.w + 1; x++) {
        const v = score(ce, x, y, s);
        if (v > best.v) best = { x, y, s, v };
      }
    }
  }
  if (best.v < 0) return undefined;
  const full = factor === 1 ? coarse : shrink(image, 1);
  const fe = factor === 1 ? ce : edgesOf(full.w, full.h, full.rgb);
  const cx = best.x * factor;
  const cy = best.y * factor;
  const cs = best.s * factor;
  let fine = { x: cx, y: cy, s: cs, v: -1 };
  for (let dc = -factor; dc <= factor; dc += 0.25) {
    for (let dy = -2 * factor; dy <= 2 * factor; dy++) {
      for (let dx = -2 * factor; dx <= 2 * factor; dx++) {
        const v = score(fe, cx + dx, cy + dy, cs + dc);
        if (v > fine.v) fine = { x: cx + dx, y: cy + dy, s: cs + dc, v };
      }
    }
  }
  if (fine.v < 0) return undefined;
  return { x: fine.x, y: fine.y, size: fine.s * 8 };
}
