import { circle, rrect, matchTop, scaleArt } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Outline: slim line-art pieces. The contour is thin and every piece carries a few engraved lines (rims, folds,
 * a highlight on each ball), so it reads like an ink drawing next to the solid sets. Heads: a ball (pawn), a
 * three-tooth tower with stone courses (rook), a slim mitre with a slanted slit (bishop), five ball-tipped points (queen),
 * a cross over a three-lobed crown (king) and a long-necked horse in profile (knight).
 */

/** The two-step plinth every piece stands on: a foot `w` wide and a narrower step above it, with a seam line. */
function plinth(foot: number, step: number): { body: string[]; lines: string[] } {
  return {
    body: [rrect(50 - foot / 2, 81, foot, 8.5, 2), rrect(50 - step / 2, 75.5, step, 7, 1.8)],
    lines: [`M${50 - step / 2 + 1.2} 81.5H${50 + step / 2 - 1.2}`],
  };
}

/** A small arc of light on the upper left of a ball. */
const glint = (cx: number, cy: number, r: number): string =>
  `M${cx - r * 0.62} ${cy - r * 0.1}C${cx - r * 0.55} ${cy - r * 0.5} ${cx - r * 0.25} ${cy - r * 0.78} ${cx + r * 0.12} ${cy - r * 0.7}`;

const pawnBase = plinth(46, 36);
const pawn: PieceArt = {
  body: [
    circle(50, 30, 9.5),
    rrect(38.5, 39.5, 23, 4.8, 2.4),
    'M43.5 43.5H56.5C56.5 55 59.5 66 64 76H36C40.5 66 43.5 55 43.5 43.5Z',
    ...pawnBase.body,
  ],
  lines: [glint(50, 30, 9.5), 'M47 52C47.5 61 45.5 68 42 74', ...pawnBase.lines],
};

const rookBase = plinth(58, 47);
const rook: PieceArt = {
  body: [
    'M30 16H40V24H45V16H55V24H60V16H70V35H30Z',
    rrect(27.5, 34, 45, 6, 1.6),
    'M33.5 39.5H66.5L69 72H31Z',
    'M31 70H69L72 76H28Z',
    ...rookBase.body,
  ],
  lines: ['M30 28H70', 'M33.5 51H66.5', 'M32.5 62H67.5', ...rookBase.lines],
};

const bishopBase = plinth(52, 41);
const bishop: PieceArt = {
  body: [
    circle(50, 10.5, 4.2),
    'M50 15C58 24 64.5 32 64.5 41C64.5 48.5 58.5 52.5 50 52.5C41.5 52.5 35.5 48.5 35.5 41C35.5 32 42 24 50 15Z',
    rrect(34.5, 51.5, 31, 5.2, 2.6),
    'M42.5 56H57.5C57.5 65 60 71 65 76H35C40 71 42.5 65 42.5 56Z',
    ...bishopBase.body,
  ],
  lines: [glint(50, 10.5, 4.2), 'M45.5 43.5L54 32.5', 'M44 61.5H56', ...bishopBase.lines],
};

/** The gown shared by queen and king: a band, a flared robe and the plinth. */
const gownBase = plinth(62, 50);
const gown = [
  rrect(30, 45.5, 40, 6, 2.2),
  'M36 51H64C64 65 66 72 72 76H28C34 72 36 65 36 51Z',
  ...gownBase.body,
];
const gownLines = ['M41 57C41.5 64 40 70 36 75', 'M59 57C58.5 64 60 70 64 75', ...gownBase.lines];

const queen: PieceArt = {
  body: [
    'M31 47L27 27L37.5 38L40 20L45.5 36L50 12L54.5 36L60 20L62.5 38L73 27L69 47Z',
    circle(27, 25, 2.8),
    circle(40, 17.5, 2.8),
    circle(50, 9.5, 2.8),
    circle(60, 17.5, 2.8),
    circle(73, 25, 2.8),
    ...gown,
  ],
  lines: ['M32 41.5H68', ...gownLines],
};

const king: PieceArt = {
  body: [
    rrect(46.5, 3.5, 7, 29, 1.6),
    rrect(38.5, 8.5, 23, 7, 1.6),
    'M31.5 47L30.5 32C35 34 38.5 37.5 40.5 42C42 34 45 30.5 50 28.5C55 30.5 58 34 59.5 42C61.5 37.5 65 34 69.5 32L68.5 47Z',
    ...gown,
  ],
  lines: ['M50 31V45.5', ...gownLines],
};

const knightBase = plinth(56, 45);
const knight: PieceArt = {
  body: [
    'M29.5 76C29.5 66 34 57.5 43 50C40 50 37 51 34 53C30 55 24 53 22 48C21 44 24 41 27 38C32 34 34 30 37 23L40 12.5L45.5 21C58 21 70 31 72 52C73 62 71 70 70 76Z',
    ...knightBase.body,
  ],
  lines: [
    'M55 25C63 30 66.5 39 66.5 50',
    'M50.5 29C56 34 59 40 59 47',
    'M24.5 51C28.5 52.5 32.5 52.5 35.5 51',
    ...knightBase.lines,
  ],
  marks: [circle(36, 36, 1.8), circle(24.8, 46.5, 1.2)],
};

export const outline: PieceSet = {
  id: 'outline',
  name: 'Outline',
  description:
    'Slim line-art pieces with a fine contour and engraved details: a ball pawn, a stone tower, a slim mitre with a slanted slit, a ball-tipped crown, a crown with a cross and a long-necked horse.',
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 1.7,
  lineWidth: 1.3,
  // The bishop is slimmer and the pawn clearly smaller than the other pieces, so that the two are not taken for each other at a glance.
  pieces: {
    // The king is lowered a little so that its top is as high as the queen's and clear of the edge of the square.
    king: matchTop(king, queen),
    queen,
    rook,
    bishop: scaleArt(bishop, 1.06, 1),
    knight,
    pawn: scaleArt(pawn, 0.93, 0.92),
  },
};
