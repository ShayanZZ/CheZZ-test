import { loadPictures } from '../src/index';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { PIECE_ROLES, PIECE_SETS, pieceSvg, validatePieceSet } from '../src/index';
import type { PieceSet } from '../src/index';

await loadPictures();

const WHITE = { fill: '#f4efe3', stroke: '#1a1d1b' };
const BLACK = { fill: '#3a3f3c', stroke: '#e9e3d2' };

function alphaOf(svg: string, size: number): Uint8Array {
  const { pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render();
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = pixels[i * 4 + 3] ?? 0;
  return out;
}

/** Share of pixels that differ (by more than a threshold) between a piece and itself turned upside down. */
function rotationMismatch(set: PieceSet, role: (typeof PIECE_ROLES)[number]): number {
  const size = 160;
  const alpha = alphaOf(pieceSvg(set, set.pieces[role], WHITE, size), size);
  let differing = 0;
  let inked = 0;
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i] ?? 0;
    const b = alpha[alpha.length - 1 - i] ?? 0;
    if (a > 8 || b > 8) inked++;
    if (Math.abs(a - b) > 40) differing++;
  }
  return differing / Math.max(1, inked);
}

// Rasterising every piece is slow when 38 test workers run at once (the first test once took over 5 s).
describe('piece sets', { timeout: 30_000 }, () => {
  it.each(PIECE_SETS.map((set) => [set.id, set] as const))('%s passes validation', (_id, set) => {
    expect(validatePieceSet(set)).toEqual([]);
  });

  it('has unique ids', () => {
    const ids = PIECE_SETS.map((set) => set.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(
    PIECE_SETS.filter((set) => set.symmetric).flatMap((set) =>
      PIECE_ROLES.map((role) => [set.id, role, set] as const),
    ),
  )('%s %s looks the same turned upside down', (_id, role, set) => {
    expect(rotationMismatch(set, role)).toBeLessThan(0.01);
  });

  it.each(PIECE_SETS.flatMap((set) => PIECE_ROLES.map((role) => [set.id, role, set] as const)))(
    '%s %s stays inside the drawing area',
    (_id, role, set) => {
      const size = 200;
      const alpha = alphaOf(pieceSvg(set, set.pieces[role], WHITE, size), size);
      const edge = 2;
      for (let i = 0; i < size; i++) {
        for (const [x, y] of [
          [i, 0],
          [i, size - 1],
          [0, i],
          [size - 1, i],
        ] as const) {
          expect(alpha[y * size + x]).toBe(0);
        }
      }
      expect(edge).toBeGreaterThan(0);
    },
  );

  it('writes a review sheet when PIECES_PREVIEW is set', () => {
    const target = process.env.PIECES_PREVIEW;
    if (!target) return;
    const cell = Number(process.env.PIECES_CELL ?? 150);
    // PIECES_ONLY=<id>[,<id>] draws just those sets (a smaller picture to look at).
    const only = process.env.PIECES_ONLY?.split(',');
    const shown = only ? PIECE_SETS.filter((set) => only.includes(set.id)) : PIECE_SETS;
    const rows: string[] = [];
    const defs: string[] = [];
    shown.forEach((set, row) => {
      (
        [
          ['white', WHITE],
          ['black', BLACK],
        ] as const
      ).forEach(([, colors], half) => {
        PIECE_ROLES.forEach((role, col) => {
          const x = col * cell;
          const y = (row * 2 + half) * cell;
          const bg = (col + row * 2 + half) % 2 === 0 ? '#b7c4a8' : '#6f8f68';
          const inner = pieceSvg(set, set.pieces[role], colors, cell).replace(
            /^<svg[^>]*>|<\/svg>$/g,
            '',
          );
          rows.push(
            `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${bg}"/><g transform="translate(${x} ${y}) scale(${cell / 100})">${inner}</g>`,
          );
        });
      });
    });
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${cell * 6}" height="${cell * shown.length * 2}"><defs>${defs.join('')}</defs>${rows.join('')}</svg>`;
    writeFileSync(target, new Resvg(doc).render().asPng());
  });
});

describe('piece set dump', () => {
  it('writes every piece of every set as an SVG file when PIECES_DUMP is set', () => {
    const target = process.env.PIECES_DUMP;
    if (!target) return;
    mkdirSync(target, { recursive: true });
    for (const set of PIECE_SETS) {
      mkdirSync(`${target}/${set.id}`, { recursive: true });
      for (const role of PIECE_ROLES) {
        for (const [name, colors] of [
          ['w', WHITE],
          ['b', BLACK],
        ] as const) {
          const letter = role === 'knight' ? 'N' : role[0]?.toUpperCase();
          writeFileSync(
            `${target}/${set.id}/${name}${letter}.svg`,
            pieceSvg(set, set.pieces[role], colors, 100),
          );
        }
      }
    }
  });
});
