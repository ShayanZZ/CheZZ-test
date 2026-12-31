import type { PieceArt } from './types';

/** Small SVG path helpers used to author piece sets. Only absolute commands M, L, H, V, C, Q, Z are supported. */

const n = (value: number): string => String(Math.round(value * 100) / 100);

export const rrect = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${n(x + r)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)}V${n(y + h - r)}` +
  `Q${n(x + w)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)}H${n(x + r)}Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - r)}` +
  `V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}Z`;

export const circle = (cx: number, cy: number, r: number): string =>
  `M${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)}Z`;

export const polygon = (points: readonly (readonly [number, number])[]): string =>
  `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

/** Rotates a point list by 180 degrees about (50, 50). */
export const rotated = (d: string): string => mapPath(d, (x, y) => [100 - x, 100 - y]);

/** Applies a point mapping to absolute path data (arcs are not supported; draw circles with `circle` after mapping). */
export function mapPath(
  d: string,
  map: (x: number, y: number) => readonly [number, number],
): string {
  const tokens = d.match(/[MLHVCQZ]|-?\d*\.?\d+/g) ?? [];
  let out = '';
  let i = 0;
  let command = '';
  let cx = 0;
  let cy = 0;
  const num = (): number => Number(tokens[i++]);
  while (i < tokens.length) {
    const token = tokens[i] ?? '';
    if (/[A-Z]/.test(token)) {
      command = token;
      i++;
      if (command === 'Z') out += 'Z';
      continue;
    }
    const pairs = command === 'C' ? 3 : command === 'Q' ? 2 : 1;
    if (command === 'H') {
      cx = num();
      const [x, y] = map(cx, cy);
      out += `L${n(x)} ${n(y)}`;
    } else if (command === 'V') {
      cy = num();
      const [x, y] = map(cx, cy);
      out += `L${n(x)} ${n(y)}`;
    } else {
      out += command === 'M' ? 'M' : command === 'L' ? 'L' : command;
      const parts: string[] = [];
      for (let k = 0; k < pairs; k++) {
        const px = num();
        const py = num();
        const [x, y] = map(px, py);
        parts.push(`${n(x)} ${n(y)}`);
        cx = px;
        cy = py;
      }
      out += parts.join(' ');
      if (command === 'M') command = 'L';
    }
  }
  return out;
}

/** Uniform scale about the origin followed by a shift. */
export const placed = (d: string, scale: number, dx: number, dy: number): string =>
  mapPath(d, (x, y) => [x * scale + dx, y * scale + dy]);

/**
 * Scales a whole piece about the middle of its base (x = 50, y = `groundY`): `sx` across, `sy` up. Circles drawn with
 * `circle` stay circles. Used to tell two pieces of one set apart by size, for example a smaller pawn.
 */
export function scaleArt(art: PieceArt, sx: number, sy: number, groundY = 90): PieceArt {
  const map = (x: number, y: number): readonly [number, number] => [
    50 + (x - 50) * sx,
    groundY - (groundY - y) * sy,
  ];
  const one = (d: string): string => {
    const arc = /^M(-?[\d.]+) (-?[\d.]+)A([\d.]+) [\d.]+ 0 1 0 (-?[\d.]+) (-?[\d.]+)A/.exec(d);
    if (arc) {
      const [x, y] = map((Number(arc[1]) + Number(arc[4])) / 2, Number(arc[2]));
      return circle(x, y, Number(arc[3]) * ((sx + sy) / 2));
    }
    return mapPath(d, map);
  };
  const shape = (d: string): string => d.split(/(?=M)/).map(one).join('');
  const out: Record<string, unknown> = { ...art };
  for (const [key, value] of Object.entries(art))
    if (Array.isArray(value) && key !== 'facets')
      out[key] = (value as (string | string[])[]).map((v) =>
        typeof v === 'string' ? shape(v) : v.map(shape),
      );
  return out as unknown as PieceArt;
}

/** The highest point (smallest y) of a piece's body. Circles drawn with `circle` count by their top. */
export function artTop(art: PieceArt): number {
  let top = Infinity;
  for (const d of art.body) {
    const arc = /^M(-?[\d.]+) (-?[\d.]+)A([\d.]+) /.exec(d);
    if (arc) {
      top = Math.min(top, Number(arc[2]) - Number(arc[3]));
      continue;
    }
    mapPath(d, (x, y) => {
      top = Math.min(top, y);
      return [x, y];
    });
  }
  return top;
}

/**
 * Scales a piece uniformly about the middle of its base so that its top is at the same height as the top of `reference`
 * (the king lowered to the queen's height, for example). A piece that is already lower is left as it is.
 */
export function matchTop(art: PieceArt, reference: PieceArt, groundY = 90): PieceArt {
  const own = artTop(art);
  const target = artTop(reference);
  if (own >= target) return art;
  const k = (groundY - target) / (groundY - own);
  return scaleArt(art, k, k, groundY);
}

/**
 * A crescent-shaped cut for a body path (a second subpath makes a hole, see `pieceMarkup`): it runs from the top tip (tx, ty) to
 * the bottom tip (bx, by), bulges to the right of that line (as seen walking from the top tip to the bottom tip) and is about `width`
 * wide at its thickest. The outline eats 2 units on each side, so use 8 or more for a gap that can be seen.
 */
export function crescent(tx: number, ty: number, bx: number, by: number, width: number): string {
  const cx = bx - tx;
  const cy = by - ty;
  const len = Math.hypot(cx, cy);
  const nx = cy / len;
  const ny = -cx / len;
  const outer = width * 1.2;
  const inner = width * 0.2;
  const pt = (t: number, off: number): string =>
    `${(tx + cx * t + nx * off).toFixed(2)} ${(ty + cy * t + ny * off).toFixed(2)}`;
  return `M${tx} ${ty}C${pt(0.25, outer)} ${pt(0.75, outer)} ${bx} ${by}C${pt(0.75, inner)} ${pt(0.25, inner)} ${tx} ${ty}Z`;
}
