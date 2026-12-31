import type { PieceArt, PieceRole, PieceSet } from '../types';

/* Three geometric sets. Symmetric pieces are written as their right half, top to bottom: "width,y" from the centre. */
type Pt = readonly [number, number];
const pts = (s: string): Pt[] => s.split(' ').map((p) => p.split(',').map(Number) as unknown as Pt);
const path = (p: readonly Pt[]) => `M${p.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
const mirror = (s: string) => {
  const r = pts(s);
  return path([
    ...r.map(([w, y]): Pt => [50 + w, y]),
    ...r.reverse().map(([w, y]): Pt => [50 - w, y]),
  ]);
};

/** Folded paper: the two halves catch the light differently, with a crease per edge. */
const fold = (s: string): PieceArt => ({
  body: [mirror(s)],
  facets: pts(s)
    .slice(1)
    .flatMap(([w, y], i): (readonly [string, number])[] => {
      const [pw, py] = pts(s)[i] ?? [w, y];
      const tri = (side: number) =>
        path([
          [50, Math.max(y, py)],
          [50 + side * pw, py],
          [50 + side * w, y],
        ]);
      return [
        [tri(-1), i % 2 ? 0.08 : 0.3],
        [tri(1), i % 2 ? -0.34 : -0.18],
      ];
    }),
});

/** Art Deco: a stepped silhouette, gold bands as "width,y" and two flutes. */
const deco = (s: string, bands: string, top: number): PieceArt => ({
  body: [mirror(s)],
  tints: pts(bands).map(([w, y]) => mirror(`${w},${y} ${w},${y + 3.4}`)),
  lines: [-5, 0, 5].map((x) => `M${50 + x} ${top}V70`),
});

/** Stencil: separate slabs with clean gaps between them. */
const cut = (...parts: string[]): PieceArt => ({ body: parts.map(mirror) });

const FOOT = '25,78 29,91';
const PLINTH = '21,80 21,84 27,84 27,91';
const SLAB = '24,82 27,91';

const set = (
  id: string,
  name: string,
  description: string,
  pieces: Record<PieceRole, PieceArt>,
): PieceSet => ({
  id,
  name,
  description,
  symmetric: false,
  author: 'CheZZ',
  license: 'CC0-1.0',
  outline: 2,
  lineWidth: 1.6,
  pieces,
  ...(id === 'deco' ? { tint: '#e0ae45' } : {}),
});

export const origami = set(
  'origami',
  'Origami',
  'Folded paper forms with light and shaded faces.',
  {
    king: fold(`4,4 4,11 11,11 11,19 4,19 6,28 26,34 15,58 19,72 ${FOOT}`),
    queen: fold(`0,6 8,30 27,15 17,52 12,62 20,73 ${FOOT}`),
    rook: fold(`8,16 8,24 22,16 22,37 13,45 16,70 ${FOOT}`),
    bishop: fold(`0,8 17,35 6,55 14,58 9,62 19,76 ${FOOT}`),
    knight: {
      body: ['M40 7L49 18L68 27L79 49L73 78L79 91H23L29 78L38 62L49 48L41 46L23 59L13 49L33 24Z'],
      facets: [
        ['M40 7L49 18L33 24Z', 0.3],
        ['M33 24L49 18L46 37L13 49Z', 0.18],
        ['M13 49L46 37L41 46L23 59Z', -0.2],
        ['M49 18L68 27L46 37Z', -0.1],
        ['M68 27L79 49L57 52Z', 0.12],
        ['M68 27L57 52L49 48L46 37Z', -0.3],
        ['M79 49L73 78L57 52Z', -0.22],
        ['M57 52L73 78L29 78L38 62Z', 0.14],
        ['M29 78H73L79 91H23Z', -0.3],
      ],
      marks: ['M37 30L43 31L38 35Z'],
    },
    pawn: { ...fold('0,19 13,30 7,44 14,48 7,52 17,76 22,79 26,91'), scale: 0.875 },
  },
);

export const artDeco = set('deco', 'Deco', 'Art Deco steps, fluting and gold banding.', {
  king: deco(
    `4,4 4,11 11,11 11,18 4,18 4,25 14,25 14,31 24,31 24,42 18,42 18,48 12,48 17,74 ${PLINTH}`,
    '24,35 17,76',
    50,
  ),
  queen: deco(
    `4,8 4,16 11,16 11,23 19,23 19,31 27,31 27,39 16,46 12,52 18,74 ${PLINTH}`,
    '26,34 17,76',
    52,
  ),
  rook: deco(
    `7,15 7,23 12,23 12,15 24,15 24,36 18,36 18,44 15,44 18,74 ${PLINTH}`,
    '24,30 18,76',
    47,
  ),
  bishop: deco(
    `4,9 4,15 11,21 11,27 18,33 18,48 11,55 11,59 17,59 14,66 19,74 ${PLINTH}`,
    '17,56 18,76',
    34,
  ),
  knight: {
    body: [
      'M36 10H52V16H64V24H73V35H80V74H71V84H77V91H23V84H29V66H37V58H45V48H39V54H27V60H15V46H23V36H31V23H36Z',
    ],
    tints: ['M33 76H67V79.4H33Z', 'M42 30L47 34L42 38L37 34Z'],
    lines: ['M55 26V70', 'M63 33V70', 'M71 43V70'],
  },
  pawn: {
    ...deco(`6,20 13,27 13,38 6,45 14,45 14,51 8,51 16,74 ${PLINTH}`, '14,46 16,76', 56),
    scale: 0.89,
  },
});

export const stencil = set(
  'stencil',
  'Stencil',
  'Cut slabs and clean gaps, in the manner of a stencil.',
  {
    king: cut('4,3 4,11 11,11 11,18 4,18 4,25', '25,31 18,52', '12,58 19,75', SLAB),
    queen: cut('0,5 6,12 0,19', '7,26 27,19 18,52', '12,58 19,75', SLAB),
    rook: cut('7,15 7,24 13,24 13,15 24,15 24,32', '16,38 16,68', '23,73 23,77', SLAB),
    bishop: cut('0,7 6,13 0,19', '6,24 18,40 12,55 6,57', '15,62 19,75', SLAB),
    knight: {
      body: [
        'M37 7L47 17C58 18 68 23 73 32L49 39L44 44L24 58L14 48L33 24Z',
        'M75 37C79 43 81 49 81 55L48 57L53 49L52 43Z',
        'M80 61C79 66 76 71 72 75H31C33 69 37 65 42 61Z',
        'M26 82H74L77 91H23Z',
      ],
      marks: ['M38 27L45 28L39 33Z'],
    },
    pawn: { ...cut('7,21 13,28 13,36 7,43', '14,49 14,53', '8,59 18,75', SLAB), scale: 0.9 },
  },
);
