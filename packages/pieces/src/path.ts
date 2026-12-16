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
