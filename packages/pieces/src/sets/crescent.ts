import type { PieceArt, PieceSet } from '../types';

/** Open line work: each path is drawn in the side's color over a thin contrasting edge, the board showing through. */
const line = (...d: string[]): PieceArt => {
  const paint = (color: string, width: number) =>
    d
      .map(
        (p) =>
          `<path d="${p}" style="fill:none;stroke:${color};stroke-width:${width};stroke-linecap:round;stroke-linejoin:miter"/>`,
      )
      .join('');
  return { body: [], drawing: paint('$S', 6.2) + paint('$F', 3.8) };
};
const BASE = 'M25 83H75V92H25Z';

export const crescent: PieceSet = {
  id: 'crescent',
  name: 'Crescent',
  description: 'Open single-weight line art built from crescent bands.',
  symmetric: false,
  author: 'CheZZ',
  license: 'CC0-1.0',
  outline: 1.2,
  lineWidth: 3.8,
  small: 1.7,
  pieces: {
    king: line(
      'M50 5V27M40 13H60',
      'M21 36C21 62 33 76 50 76S79 62 79 36H69C69 55 61 66 50 66S31 55 31 36Z',
      BASE,
    ),
    queen: line(
      'M32 75L19 24L37 43L50 13L63 43L81 24L68 75Z',
      'M39 66C39 49 61 49 61 66H54C54 59 46 59 46 66Z',
      BASE,
    ),
    rook: line(
      'M27 15H39V24H45V15H55V24H61V15H73V35L65 43V66L73 75H27L35 66V43L27 35Z',
      'M50 44V65',
      BASE,
    ),
    bishop: line(
      'M50 9C28 27 28 46 41 58H59C72 46 72 27 50 9Z',
      'M58 27L45 43',
      'M42 65L33 76H67L58 65Z',
      BASE,
    ),
    knight: line(
      'M44 8C70 9 85 31 81 54C79 65 74 71 68 76H57C66 67 71 59 71 49C71 33 62 22 47 20Z',
      'M47 20L17 45L22 57L49 48C40 57 34 65 34 76',
      BASE,
    ),
    pawn: {
      ...line(
        'M62 20C57 15 51 14 45 16C35 20 31 31 36 40C41 50 53 52 62 44V36C57 41 50 41 46 37C42 32 43 27 47 24C51 21 57 22 62 27Z',
        'M42 55L32 76H68L58 55Z',
        BASE,
      ),
      scale: 0.83,
    },
  },
};
