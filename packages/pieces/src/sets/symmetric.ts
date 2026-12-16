import { circle, placed, polygon, rotated } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Every drawing here maps onto itself under a 180 degree rotation about the centre (50, 50), so a player
 * on the far side of a shared phone sees exactly what the player on the near side sees.
 * `tests/pieces.test.ts` rasterises each piece and checks this.
 */

const pawn: PieceArt = {
  body: [circle(50, 50, 21)],
  lines: [`M${50 - 10} 50A10 10 0 1 0 ${50 + 10} 50A10 10 0 1 0 ${50 - 10} 50Z`],
};

/** The rook is drawn at 1.2 times its first size, so it stands level with the other pieces instead of looking small. */
const ROOK_SCALE = 1.2;
const scaleRook = (d: string): string =>
  placed(d, ROOK_SCALE, 50 - 50 * ROOK_SCALE, 50 - 50 * ROOK_SCALE);
const rook: PieceArt = {
  body: [scaleRook('M24 24H36V32H44V24H56V32H64V24H76V76H64V68H56V76H44V68H36V76H24Z')],
  lines: [scaleRook('M24 41H76'), scaleRook('M24 59H76')],
};

const bishop: PieceArt = {
  body: [
    'M50 15C64 28 70 40 70 50C70 60 64 72 50 85C36 72 30 60 30 50C30 40 36 28 50 15Z',
    circle(50, 11.5, 4.4),
    circle(50, 88.5, 4.4),
  ],
  lines: ['M59 35L41 65'],
};

/** One horse's head facing left, drawn small so two of them (the second turned upside down) make one knight. */
const HEAD =
  'M26 78C26 67 31 58 44 50Q37 50 30 56C25 58 20 56 20 52C19 48 21 46 24 44C30 40 34 33 38 26L42 22L44 9L54 18C66 24 76 40 77 60C77 68 75 73 74 78Z';
const SCALE = 0.7;
/** Both heads stand on the same vertical axis, so the knight is centred like the rook and the bishop. */
const SHIFT = 1.2;
const transform = (d: string): string => placed(d, SCALE, 50 - 50 * SCALE + SHIFT, 6.5 - 9 * SCALE);
const headTop = transform(HEAD);
const eye = [50 + (36.5 - 50) * SCALE + SHIFT, 6.5 + (37 - 9) * SCALE] as const;
const knight: PieceArt = {
  body: [headTop, rotated(headTop)],
  lines: [transform('M56 22C65 29 70 43 70 62'), rotated(transform('M56 22C65 29 70 43 70 62'))],
  marks: [circle(eye[0], eye[1], 1.6), circle(100 - eye[0], 100 - eye[1], 1.6)],
};

/**
 * The queen and the king are kept to one plain shape each, so they read at a glance and stay quiet next to the bishop
 * and the knight: the queen is a crown with three points at each end and a small pearl on every point, drawn as one
 * outline with a single line across the middle. Each side bends in a little towards the middle, like a gentle waist, instead of
 * running straight. The king is a cross whose arms widen towards their ends. No bands or inner lines.
 */
const WAIST = 26;
const QUEEN_BODY =
  `M${WAIST} 50Q${WAIST} 32 22 20L36 40L50 17L64 40L78 20Q${100 - WAIST} 32 ${100 - WAIST} 50` +
  `Q${100 - WAIST} 68 78 80L64 60L50 83L36 60L22 80Q${WAIST} 68 ${WAIST} 50Z`;
const queen: PieceArt = {
  body: [
    QUEEN_BODY,
    ...[22, 50, 78].flatMap((x) => [
      circle(x, x === 50 ? 14 : 17, 4),
      circle(100 - x, x === 50 ? 86 : 83, 4),
    ]),
  ],
  lines: [`M${WAIST} 50H${100 - WAIST}`],
};

const king: PieceArt = {
  body: [
    polygon([
      [36, 9],
      [64, 9],
      [58, 42],
      [91, 36],
      [91, 64],
      [58, 58],
      [64, 91],
      [36, 91],
      [42, 58],
      [9, 64],
      [9, 36],
      [42, 42],
    ]),
  ],
};

export const symmetric: PieceSet = {
  id: 'symmetric',
  name: 'Symmetric',
  description:
    'Point-symmetric shapes: identical from both sides of the board, made for face-to-face play on one device.',
  symmetric: true,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2.2,
  lineWidth: 1.8,
  pieces: { king, queen, rook, bishop, knight, pawn },
};
