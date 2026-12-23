import { circle, rrect, matchTop, scaleArt } from '../path';
import type { PieceArt, PieceSet } from '../types';

/**
 * Classic: turned-wood silhouettes in one family. Every piece stands on the same two-step plinth (a foot and a narrower
 * step) so a row of them looks like one set, and the plinths grow with the rank of the piece. The pieces also grow in
 * height with their value: king, queen and bishop are the tall ones, the rook and knight sit in the middle and the
 * pawn is the smallest. The head decides which piece it is, and each head has its own outline: a ball on a collar
 * (pawn), a battlement (rook), a broad slit mitre (bishop), a spiked coronet with a ball on every tip (queen), a
 * crown of three rounded lobes under a cross (king) and a horse's head in profile (knight). The knight is one half of
 * the Symmetric set's double-headed horse. All of them were drawn for this project and are centred in the square.
 */

/** Plinth: a wide foot and a narrower step above it. `w` is the width of the foot. */
const plinth = (w: number, top = 77): string[] => [
  rrect(50 - w / 2, top + 6, w, 8, 3.2),
  rrect(50 - (w - 12) / 2, top, w - 12, 7.5, 3),
];

/** Pawn: a ball, a collar and a bell on a low plinth. The one piece that is smaller than the rest, but filling its square evenly. */
const pawn: PieceArt = {
  body: [
    circle(50, 31, 12.5),
    rrect(36.5, 42, 27, 6.5, 3.2),
    'M43.5 47.5C43.5 58 41 67 32 76.5H68C59 67 56.5 58 56.5 47.5Z',
    ...plinth(54, 76),
  ],
};

/** Rook: a battlement with three teeth, a collar, a slightly tapered tower. The only piece with a flat, square top. */
const rook: PieceArt = {
  body: [
    'M26 14H37.5V23H44.5V14H55.5V23H62.5V14H74V35H26Z',
    rrect(28.5, 34, 43, 7, 2.5),
    'M34.5 40H65.5L69 77H31Z',
    ...plinth(62),
  ],
  lines: ['M29 35.5H71'],
};

/** Bishop: a ball on a broad pointed mitre cut by a slit, a wide collar and a waisted stem that flares to the plinth. Wider than the pawn everywhere. */
const bishop: PieceArt = {
  body: [
    circle(50, 12.8, 5.2),
    'M47 16C37 26 28 38 31 51C33 58 40 61 42 65C43 68 41 71 37 74C35 75.5 33 76 31 77H69C67 76 65 75.5 63 74C59 71 57 68 58 65C60 61 67 58 69 51C71 42 66 33 60 25.5C56 32 53.5 39 54 50H46.5C46.5 39 48.5 27 52.5 16.5Z',
    ...plinth(60),
  ],
};

/**
 * Queen: a coronet of five tipped points, each with a ball, a collar and a full gown that flares to the widest
 * plinth. The centre ball reaches almost as high as the king's cross, so she is one of the tall pieces. No ball
 * above the crown, so the outline cannot be mistaken for a bishop's.
 */
const queen: PieceArt = {
  body: [
    'M25 22.3L32.5 42.1L37.5 19.7L44.5 39.5L50 13.9L55.5 39.5L62.5 19.7L67.5 42.1L75 22.3L70.5 49.5H29.5Z',
    circle(25, 19.8, 3.7),
    circle(37.5, 16.4, 3.7),
    circle(50, 10.5, 4.2),
    circle(62.5, 16.4, 3.7),
    circle(75, 19.8, 3.7),
    rrect(28, 48.5, 44, 6.5, 3.2),
    'M34.5 55C34.5 64 39.5 70.5 34 74C31 76 27 77 21 77.5H79C73 77 69 76 66 74C60.5 70.5 65.5 64 65.5 55Z',
    ...plinth(70),
  ],
  lines: ['M32.5 42.6H67.5'],
};

/**
 * King: a cross rising from the cleft of a heart-shaped crown (two full round lobes), a narrow band, and the same
 * body as the queen's (stem, flared foot and plinth), so the two royals stand on equal footing. The two soft lobes set it apart from the rook's flat battlement, the queen's five points and
 * the bishop's single pointed mitre, and there is no dome, so it cannot be read as a helmet. The cross is the
 * highest point of the set.
 */
const king: PieceArt = {
  body: [
    rrect(46.5, 3, 7, 26, 2.2),
    rrect(39.5, 8.5, 21, 6.5, 2.2),
    circle(37.5, 38, 14),
    circle(62.5, 38, 14),
    rrect(37.5, 38, 25, 14, 2),
    rrect(28, 48.5, 44, 6.5, 3.2),
    'M34.5 55C34.5 64 39.5 70.5 34 74C31 76 27 77 21 77.5H79C73 77 69 76 66 74C60.5 70.5 65.5 64 65.5 55Z',
    ...plinth(70),
  ],
  lines: ['M50 31V45'],
};

/**
 * Knight: one half of the Symmetric set's double-headed horse, drawn full size on the plinth: a horse's head in profile
 * facing left, with ears, a long muzzle, a throat that curves into the chest and a mane along the back of the neck.
 */
const knight: PieceArt = {
  body: [
    'M31 78C31 67 35 58 45 50Q38 50 31.5 56C26.5 58 22 56 22 52C21 48 23 46 26 44C31.5 40 35.5 33 39.5 26L43 22L45 9L54 18C65 24 72.5 40 72.5 60C72.5 68 71 73 70 78Z',
    ...plinth(58),
  ],
  lines: ['M56 23C64 30 67.5 43 67.5 62'],
  marks: [circle(37.5, 37, 1.9), circle(24.5, 50.2, 1.3)],
};

export const classic: PieceSet = {
  id: 'classic',
  name: 'Classic',
  description:
    'Turned-wood silhouettes on a common plinth: a ball-and-bell pawn, a battlement rook, a broad slit mitre, a spiked coronet, a lobed crown with a cross and a horse in profile.',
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
    bishop,
    knight,
    pawn: scaleArt(pawn, 0.92, 0.91),
  },
};
