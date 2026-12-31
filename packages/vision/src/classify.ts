import { MODEL_DATA, MODEL_LABELS } from './model-data';
import { SHAPE_DIMS, SHAPE_SIZE, shapeDistance } from './shape';
import type { PieceKind } from './types';

export const KINDS: readonly PieceKind[] = ['k', 'q', 'r', 'b', 'n', 'p'];

interface Model {
  readonly descriptors: Float32Array[];
  readonly kinds: PieceKind[];
}

let loaded: Model | undefined;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes, without relying on `atob` (the package has no DOM). */
export function decode(text: string): Uint8Array {
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const char of text) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = (value << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 255;
    }
  }
  return out.subarray(0, at);
}

/** Unpacks the built-in model (see `tools/vision/build-model.mjs`) the first time it is needed. */
function model(): Model {
  if (loaded) return loaded;
  const bytes = decode(MODEL_DATA);
  const descriptors: Float32Array[] = [];
  const kinds: PieceKind[] = [];
  for (let n = 0; n < MODEL_LABELS.length; n++) {
    const d = new Float32Array(SHAPE_DIMS);
    for (let j = 0; j < SHAPE_DIMS; j++) {
      const byte = bytes[n * SHAPE_DIMS + j] ?? 0;
      d[j] = j === SHAPE_SIZE * SHAPE_SIZE ? byte / 100 : byte / 255;
    }
    descriptors.push(d);
    kinds.push(MODEL_LABELS.charAt(n) as PieceKind);
  }
  loaded = { descriptors, kinds };
  return loaded;
}

/** For every kind of piece, how far the closest known shape of that kind is from `descriptor` (smaller is closer). */
export function kindDistances(descriptor: Float32Array): Record<PieceKind, number> {
  const { descriptors, kinds } = model();
  const best: Record<PieceKind, number> = {
    k: Infinity,
    q: Infinity,
    r: Infinity,
    b: Infinity,
    n: Infinity,
    p: Infinity,
  };
  descriptors.forEach((known, i) => {
    const kind = kinds[i];
    if (!kind) return;
    const d = shapeDistance(descriptor, known);
    if (d < best[kind]) best[kind] = d;
  });
  return best;
}
