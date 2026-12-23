import { circle, rrect, matchTop, scaleArt } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Modern: flat, smooth silhouettes with a plain bar for a foot. Each head has its own outline: a ball (pawn), a notched
 * tower (rook), an egg with a slanted slit (bishop), five sharp points (queen), three low points under a cross (king)
 * and a horse's head in profile (knight). The queen and the king share one gown, so the cross is what tells them apart.
 */

/** The foot every piece stands on: one rounded bar, `w` wide, with its top at `y`. */
const foot = (w: number, y = 80): string => rrect(50 - w / 2, y, w, 9, 3.6);

const pawn: PieceArt = {
  body: [
    circle(50, 33, 11.5),
    rrect(38.5, 43.5, 23, 5.5, 2.7),
    'M42.5 48.5H57.5C57.5 59 61 69 66 80H34C39 69 42.5 59 42.5 48.5Z',
    foot(42),
  ],
};

const rook: PieceArt = {
  body: [
    'M29 16H43V25H57V16H71V37H29Z',
    rrect(26.5, 35.5, 47, 6.5, 2.4),
    'M34.5 41H65.5L68 70H32Z',
    'M31.5 69H68.5L73 80H27Z',
    foot(52),
  ],
};

const bishop: PieceArt = {
  body: [
    circle(50, 13.5, 4.6),
    'M50 17.5C63 28 68.5 38 68.5 46C68.5 54 61.5 58 50 58C38.5 58 31.5 54 31.5 46C31.5 38 37 28 50 17.5Z',
    rrect(32.5, 56.5, 35, 6.5, 3.2),
    'M43 62.5H57C57 70 61 75 67 80H33C39 75 43 70 43 62.5Z',
    foot(50),
  ],
  lines: ['M43 47L55 34.5'],
};

/** The gown shared by queen and king. */
const gown = [
  rrect(28, 47.5, 44, 6.5, 3.2),
  'M35.5 54H64.5C64.5 66 66 74 73 80H27C34 74 35.5 66 35.5 54Z',
  foot(56),
];

const queen: PieceArt = {
  body: ['M30 49L25.5 28L35 39L38.5 20L43.5 37L50 8L56.5 37L61.5 20L65 39L74.5 28L70 49Z', ...gown],
};

const king: PieceArt = {
  body: [
    rrect(46.5, 3, 7, 26, 2),
    rrect(39.5, 8.5, 21, 6.5, 2),
    'M31 49L30 32L40 41L50 29.5L60 41L70 32L69 49Z',
    ...gown,
  ],
};

const knight: PieceArt = {
  body: [
    'M31 80C31 66 37 57 47 48C43 48 39.5 50 36 53.5C31.5 56 25 55.5 23 50.5C22 46 25 43 29 39C34 34 37 27 40 20L45 14L48 20C59 22 69 33 70 54C71 65 69 74 67 80Z',
    foot(46),
  ],
  lines: ['M55 25C62 32 65.5 44 65.5 60'],
  marks: [circle(37.5, 38, 1.9), circle(25, 50.5, 1.3)],
};

export const modern: PieceSet = {
  id: 'modern',
  name: 'Modern',
  description:
    'Flat, smooth silhouettes on a plain bar: a ball pawn, a notched tower, an egg-shaped mitre with a slanted slit, a five-point crown, a crown with a cross and a horse in profile.',
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2.2,
  lineWidth: 1.6,
  // The bishop is slimmer and the pawn clearly smaller than the other pieces, so that the two are not taken for each other at a glance.
  pieces: {
    // The king is lowered a little so that its top is as high as the queen's and clear of the edge of the square.
    king: matchTop(king, queen),
    queen,
    rook,
    bishop: scaleArt(bishop, 0.94, 1),
    knight,
    pawn: scaleArt(pawn, 0.93, 0.92),
  },
};
