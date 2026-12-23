import { circle, polygon, rrect, matchTop, scaleArt } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Geometric: straight edges, circles and one flat bar for a foot. Every piece is built from a few plain shapes and has its own
 * head: a ball on a cone (pawn), a block with two square notches (rook), a diamond with a ball and a slit (bishop), an
 * angular horse (knight), a three-peak crown with balls (queen) and a flat crown under a cross (king).
 */

/** The foot every piece stands on: one flat bar, `w` wide, with its top at `y`. */
const foot = (w: number, y = 80): string => rrect(50 - w / 2, y, w, 9, 1.2);

const pawn: PieceArt = {
  body: [circle(50, 33, 11), 'M40.5 45H59.5L66 80H34Z', foot(46)],
};

const rook: PieceArt = {
  body: ['M29 17H40V28H46V17H54V28H60V17H71V40H29Z', 'M34 39H66V80H34Z', foot(52)],
  lines: ['M34 40H66'],
};

const bishop: PieceArt = {
  body: [
    circle(50, 13, 3.6),
    polygon([
      [50, 17],
      [69, 43],
      [50, 66],
      [31, 43],
    ]),
    'M42.5 62H57.5L63 80H37Z',
    foot(50),
  ],
  lines: ['M44.5 48.5L55.5 37.5'],
};

const queen: PieceArt = {
  body: [
    circle(25.5, 26, 3.6),
    circle(50, 11.5, 3.6),
    circle(74.5, 26, 3.6),
    'M29 55L25.5 28L39.5 44L50 14L60.5 44L74.5 28L71 55Z',
    'M36 54H64L68.5 80H31.5Z',
    foot(56),
  ],
};

const king: PieceArt = {
  body: [
    rrect(46.5, 5, 7, 25, 1),
    rrect(39.5, 10.5, 21, 7, 1),
    'M33.5 54V32H66.5V54Z',
    'M36 53H64L68.5 80H31.5Z',
    foot(56),
  ],
  lines: ['M33.5 54H66.5'],
};

const knight: PieceArt = {
  body: [
    polygon([
      [32, 80],
      [37, 62],
      [31, 59],
      [23, 57],
      [21.5, 47],
      [32, 38],
      [37, 26],
      [43, 13],
      [48, 23],
      [59, 28],
      [69, 45],
      [72, 64],
      [70, 80],
    ]),
    foot(46),
  ],
  lines: ['M54 31L64 47L66 68'],
  marks: [circle(36, 43, 2)],
};

export const geometric: PieceSet = {
  id: 'geometric',
  name: 'Geometric',
  description:
    'Plain shapes with straight edges: a ball on a cone, a notched block, a diamond mitre, an angular horse, a crown with balls and a crown under a cross.',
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
    bishop: scaleArt(bishop, 0.96, 1),
    knight,
    pawn: scaleArt(pawn, 0.95, 0.94),
  },
};
