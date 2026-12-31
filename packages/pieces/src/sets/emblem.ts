import { circle, mapPath, rrect } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Emblem: each piece is only its own emblem standing on one thin base, drawn so that the six silhouettes cannot be mixed
 * up at a glance and share no part: a round pin (pawn), a rook with a curved waist and a flared foot, a leaf-shaped mitre
 * with a cut out of its head (bishop), a five-point crown with a ball on every tip (queen), a two-lobed crown with a leaf in the
 * middle under a cross (king) and a horse's head and neck (knight). Soft and rounded; no collar, no neck, no second step.
 * Heights follow the other sets: king and queen are the tallest, then bishop, knight and rook, and the pawn is the smallest.
 */

/** Where every body ends and the thin base begins. */
const GROUND = 82.5;
/** The one base: a low rounded bar on the ground. */
const base = (width: number): string => rrect(50 - width / 2, GROUND, width, 8, 3.5);

const pawn: PieceArt = {
  body: [circle(50, 42, 15), `M41.5 54C42 67 38 77 29 ${GROUND}H71C62 77 58 67 58.5 54Z`, base(52)],
  lines: ['M40.5 39C40.5 34 43.5 31 48 30'],
};

/** A tower with a curved waist: wider at the bottom than at the top, so it does not read as seen in perspective. */
const rook: PieceArt = {
  body: [
    `M27 17H38V25H44V17H56V25H62V17H73V37C68.5 39 66.5 41.5 66.5 46C66.5 59 68.5 72 75 ${GROUND}H25C31.5 72 33.5 59 33.5 46C33.5 41.5 31.5 39 27 37Z`,
    base(64),
  ],
  lines: ['M28 36H72', `M44 ${GROUND - 1}V71Q44 63 50 63Q56 63 56 71V${GROUND - 1}`],
};

/** A leaf-shaped mitre with a ball on its tip and a crescent cut out of the head, as in the chess.com bishop. */
const bishop: PieceArt = {
  body: [
    circle(49.5, 17, 6.8),
    'M46 21C36 32 26.5 43 26.5 57C26.5 68 31 76 38 82.5H62C69 76 72.5 68 72.5 59C72.5 48 66 37 59.5 29C55 37 52.5 47 53 58.5H45.5C45.5 46 47.5 31 52.5 21Z',
    base(56),
  ],
};

/** A five-point crown, a ball on every tip, over a round bowl that narrows to a small base. */
const queen: PieceArt = {
  body: [
    `M39 ${GROUND}C28 77 22 64 17 28L30 45L34 18L43 43L50 10L57 43L66 18L70 45L83 28C78 64 72 77 61 ${GROUND}Z`,
    circle(17, 27, 4.2),
    circle(34, 17.5, 4.2),
    circle(50, 10, 4.6),
    circle(66, 17.5, 4.2),
    circle(83, 27, 4.2),
    base(56),
  ],
  lines: ['M26.5 66Q50 71.5 73.5 66'],
};

/** Two big rounded lobes with a leaf between them, a band and a small cross. */
const king: PieceArt = {
  body: [
    rrect(46.8, 5.4, 6.4, 24, 1.6),
    rrect(39.5, 15.5, 21, 6.4, 1.6),
    'M46.8 24H53.2L55 36H45Z',
    mapPath(
      `M34 ${GROUND}C24 72 13 62 13 49C13 36 24 30 36 32C43 33 48 36 50 40C52 36 57 33 64 32C76 30 87 36 87 49C87 62 76 72 66 ${GROUND}ZM27 47C34 44 44 48 45 56V69H41C36 62 27 56 27 47ZM73 47C66 44 56 48 55 56V69H59C64 62 73 56 73 47Z`,
      (x, y) => [x, GROUND - (GROUND - y) * 1.09],
    ),
    base(66),
  ],
};

const knight: PieceArt = {
  body: [
    `M27.6 ${GROUND}C28.5 73 34 69 40.5 63.5C46 59 50 56 49.8 48.7C46 53 40.5 55.8 35.8 57.2C31.5 59 29 63.8 22.5 63.8C18.5 63.8 16.3 59 16.3 55C16.3 51.5 20 49 22.5 45.5C26 40.5 28 37 30.6 31.5C32.5 27.5 35.5 25.5 37.9 22V10.4C41.5 12 44.5 15 46.8 18L50.7 9.6C54.5 13 56.5 17 57.2 21C70 24 79 40 79 56C79 66 76.5 75 73.2 ${GROUND}V84H27.6Z`,
    base(60),
  ],
  lines: ['M46.8 43C48.6 48.8 45.6 53.6 39.5 56.6', 'M19 58.5L26 56.5', 'M57 28C66 35 70 46 69 60'],
  marks: ['M34 34C36 30 41 30 43 32C41 36 36 36 34 34Z', circle(22.5, 52, 1.5)],
};

export const emblem: PieceSet = {
  id: 'emblem',
  name: 'Emblem',
  description:
    'Each piece has a silhouette of its own on a thin base: a round pin, a tower with a curved waist, a leaf-shaped mitre with a cut in its head, a five-point crown, a lobed crown under a cross and a horse head.',
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2,
  lineWidth: 1.4,
  pieces: { king, queen, rook, bishop, knight, pawn },
};
