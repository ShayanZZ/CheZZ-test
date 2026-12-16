/**
 * The shape descriptor shared by the recogniser and by the tool that builds its model (`tools/vision/build-model.mjs`, which imports
 * this file directly: keep it free of imports and of syntax Node cannot strip).
 *
 * A descriptor describes a silhouette independent of its position, size and colour: the bounding box is scaled to fit a
 * `SHAPE_SIZE` square (aspect ratio kept, centred) and each cell holds how much of it the silhouette covers, followed by one value
 * for the aspect ratio of the box.
 */
export const SHAPE_SIZE = 16;
/** Length of a descriptor: the grid plus the aspect value. */
export const SHAPE_DIMS = SHAPE_SIZE * SHAPE_SIZE + 1;
/** Weight of the aspect value next to the grid cells. */
export const ASPECT_WEIGHT = 4;

/** `mask` holds one byte per pixel (non-zero = part of the silhouette), row by row. Returns undefined for an empty mask. */
export function shapeDescriptor(
  mask: Uint8Array,
  width: number,
  height: number,
): Float32Array | undefined {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return undefined;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const scale = SHAPE_SIZE / Math.max(bw, bh);
  const offsetX = (SHAPE_SIZE - bw * scale) / 2;
  const offsetY = (SHAPE_SIZE - bh * scale) / 2;
  const out = new Float32Array(SHAPE_DIMS);
  const step = 1 / scale;
  for (let ty = 0; ty < SHAPE_SIZE; ty++) {
    for (let tx = 0; tx < SHAPE_SIZE; tx++) {
      // The source rectangle behind this target cell.
      const sx0 = x0 + (tx - offsetX) * step;
      const sy0 = y0 + (ty - offsetY) * step;
      let covered = 0;
      let total = 0;
      const samples = 3;
      for (let j = 0; j < samples; j++) {
        for (let i = 0; i < samples; i++) {
          const sx = Math.floor(sx0 + ((i + 0.5) / samples) * step);
          const sy = Math.floor(sy0 + ((j + 0.5) / samples) * step);
          total++;
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && mask[sy * width + sx]) covered++;
        }
      }
      out[ty * SHAPE_SIZE + tx] = covered / total;
    }
  }
  out[SHAPE_SIZE * SHAPE_SIZE] = Math.min(2, Math.max(0.3, bw / bh));
  return out;
}

/** Squared distance between two descriptors, with the aspect value weighted. */
export function shapeDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  const cells = SHAPE_SIZE * SHAPE_SIZE;
  for (let i = 0; i < cells; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    sum += d * d;
  }
  const aspect = ((a[cells] ?? 0) - (b[cells] ?? 0)) * ASPECT_WEIGHT;
  return sum + aspect * aspect;
}

/** The descriptor of the mirror image (knights face either way in different sets). */
export function mirrored(descriptor: ArrayLike<number>): Float32Array {
  const out = new Float32Array(SHAPE_DIMS);
  for (let y = 0; y < SHAPE_SIZE; y++)
    for (let x = 0; x < SHAPE_SIZE; x++)
      out[y * SHAPE_SIZE + x] = descriptor[y * SHAPE_SIZE + (SHAPE_SIZE - 1 - x)] ?? 0;
  out[SHAPE_SIZE * SHAPE_SIZE] = descriptor[SHAPE_SIZE * SHAPE_SIZE] ?? 1;
  return out;
}
