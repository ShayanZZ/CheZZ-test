/** Ornate: tall turned pieces with gold trim on a patterned plinth. Original drawings. */
import { circle as c, rrect } from '../path';
import type { PieceArt, PieceSet } from '../types';
import { knight, plinth } from './ornate-art';

const piece = (body: string[], golds: string[], gloss: string): PieceArt => ({
  body: [...body, plinth.body],
  golds: [...golds, plinth.golds],
  lights: [gloss],
  marks: [plinth.marks],
});
const shaft = (top: number, half: number) =>
  `M${50 - half} ${top}H${50 + half}C${50 + half} ${top + 9} 66 66 70.5 70.5H29.5C34 66 ${50 - half} ${top + 9} ${50 - half} ${top}Z`;
const band = rrect(48.3, 54, 3.4, 12, 1.7);

export const ornate: PieceSet = {
  id: 'ornate',
  name: 'Ornate',
  description: 'Lacquered pieces with gold trim on patterned plinths.',
  tint: '#e8b547',
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2,
  lineWidth: 1.6,
  pieces: {
    king: piece(
      [
        'M31 30C38 22 45 25 50 30C55 25 62 22 69 30C74 38 68 44 65 48H35C32 44 26 38 31 30Z',
        shaft(50, 13),
      ],
      ['M46.5 6H53.5V12H60V18H53.5V28H46.5V18H40V12H46.5Z', rrect(32, 45, 36, 6, 2.5), band],
      'M35 32Q33 39 39 44L42 44Q37 38 39 31Z',
    ),
    queen: piece(
      ['M24 25L37 35L36 17L45 34L50 12L55 34L64 17L63 35L76 25L67 47H33Z', shaft(50, 12)],
      [
        c(23, 23, 4),
        c(36, 15, 4),
        c(50, 10, 4),
        c(64, 15, 4),
        c(77, 23, 4),
        rrect(31, 45, 38, 6, 2.5),
        band,
      ],
      'M32 34L36 45H40L38 39Z',
    ),
    rook: piece(
      [shaft(32, 15), 'M32 10H41V17H45.5V10H54.5V17H59V10H68V31H32Z'],
      [
        rrect(31, 29, 38, 5, 2),
        rrect(39.5, 39, 3.6, 25, 1.8),
        rrect(48.2, 39, 3.6, 25, 1.8),
        rrect(56.9, 39, 3.6, 25, 1.8),
      ],
      'M37 36Q37 56 32 66L34 67Q40 56 40 36Z',
    ),
    bishop: piece(
      ['M50 14C62 23 68 33 63 42C60 48 40 48 37 42C32 33 38 23 50 14Z', shaft(50, 8)],
      [c(50, 11, 4.5), rrect(34, 45, 32, 6, 2.5), 'M56 22L59.5 25L48.5 40L45 37Z', band],
      'M43 23Q36 32 40 41L43 41Q39 32 46 22Z',
    ),
    knight: {
      body: [knight.body],
      golds: [knight.golds],
      lights: [knight.lights],
      marks: [knight.marks],
    },
    pawn: piece(
      [c(50, 34, 13), shaft(50, 7)],
      [rrect(35, 45, 30, 6, 2.5)],
      'M43 26Q37 33 42 42L45 42Q41 33 46 25Z',
    ),
  },
};
