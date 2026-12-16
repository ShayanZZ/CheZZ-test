import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { detectPosition, fenPlacement } from '../src/index';

const load = (name: string) => {
  const png = PNG.sync.read(readFileSync(new URL(`./fixtures/${name}.png`, import.meta.url)));
  return { width: png.width, height: png.height, data: png.data };
};

/** Screenshots of real boards (supplied by the owner) and the positions they show, read from the side they are shown from. */
const CASES: { name: string; placement: string }[] = [
  { name: 'green', placement: '2b1k1r1/8/3P1Q2/7K/8/8/8/6r1' },
  { name: 'blue-wood', placement: 'k7/5p2/8/p2b1q2/8/4P3/1P4B1/K5Q1' },
  { name: 'card', placement: 'r3k1nr/1bq1bpp1/p1npp2p/1pp1P3/2NP1B2/2PQ1N2/PPB2PPP/R3K2R' },
  { name: 'light-blue', placement: 'r4rk1/pp3pB1/5b2/2p1nN1P/6Q1/2Pq4/PP3PP1/K6R' },
];

describe('detectPosition', () => {
  for (const { name, placement } of CASES) {
    it(`reads ${name}`, () => {
      const detection = detectPosition(load(name));
      expect(detection).toBeDefined();
      if (!detection) return;
      const got = fenPlacement(detection, false);
      if (process.env.VISION_DEBUG) {
        const { grid, quality } = detection;
        console.warn(
          name,
          'grid',
          grid,
          'quality',
          quality.toFixed(2),
          '\n  got ',
          got,
          '\n  want',
          placement,
        );
      }
      expect(got).toBe(placement);
    });
  }
});

describe('pieces no set was trained on', () => {
  // A fantasy set (a dolphin for the knight, a plant for the queen) cannot be named from shapes it has never seen. What must
  // hold is everything else: where the pieces stand, which side they belong to, and that alike pieces are grouped.
  it('finds every piece, its colour and its twins', () => {
    const detection = detectPosition(load('fantasy'));
    expect(detection).toBeDefined();
    if (!detection) return;
    const colors = detection.cells.map((c) => c.piece?.color ?? '.').join('');
    const expected =
      'b.bbbbbb' +
      'bb...bbb' +
      '..bbb...' +
      '........' +
      '...ww...' +
      '..w.....' +
      'www..www' +
      'w.wwww.w';
    expect(colors).toBe(expected);
    // Pieces standing three or more times are pawns, whatever they look like.
    for (const i of [48, 49, 50, 53, 54, 55]) expect(detection.cells[i]?.piece?.kind).toBe('p');
    // The two rooks and the two black pawns on the e and d files are twins of each other.
    expect(detection.cells[0]?.cluster).toBe(detection.cells[7]?.cluster);
  });
});
