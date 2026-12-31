import type { PieceArt, PieceSet } from '../types';

/** Pixel: 8-bit sprites on a 5-unit grid. `#` is piece color, `o` a dark pixel. Rows stand on y = 90. */
const sprite = (rows: string): PieceArt => {
  const lines = rows.split(' ');
  const body: string[] = [];
  const marks: string[] = [];
  const run = (x: number, y: number, n: number, h: number) =>
    `M${12.5 + x * 5} ${y}H${12.5 + (x + n) * 5}V${y + h}H${12.5 + x * 5}Z`;
  lines.forEach((row, i) => {
    const y = 90 - (lines.length - i) * 5;
    for (const m of row.matchAll(/[#o]+/g))
      body.push(run(m.index, y, m[0].length, i === lines.length - 1 ? 5 : 5.35));
    for (const m of row.matchAll(/o+/g)) marks.push(run(m.index, y, m[0].length, 5));
  });
  return { body, marks };
};

export const pixel: PieceSet = {
  id: 'pixel',
  name: 'Pixel',
  description: 'Retro 8-bit sprites with crisp, blocky silhouettes.',
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2.2,
  lineWidth: 1,
  pieces: {
    king: sprite(
      '......###...... ......###...... ....#######.... ......###...... ......###...... ..###########.. .#############. .#############. .##ooooooooo##. ..###########.. ...#########... ....#######.... ....#######.... ...#########... ..ooooooooooo.. .#############. .#############.',
    ),
    queen: sprite(
      '......###...... ......###...... .##....#....##. .##...###...##. ..#...###...#.. ..##.#####.##.. ..###########.. ...#########... ...ooooooooo... ....#######.... .....#####..... .....#####..... ....#######.... ...#########... ..ooooooooooo.. .#############. .#############.',
    ),
    rook: sprite(
      '..###.###.###.. ..###.###.###.. ..###########.. ..###########.. ..ooooooooooo.. ...#########... ...#########... ...####o####... ...###ooo###... ...###ooo###... ...#########... ...#########... ..ooooooooooo.. ..###########.. .#############. .#############.',
    ),
    bishop: sprite(
      '......###...... ......###...... .......#....... .....#####..... ....#####o#.... ...#####o###... ...####o####... ...###o#####... ...#########... ....#######.... ...ooooooooo... .....#####..... ....#######.... ...#########... ..###########.. ..###########..',
    ),
    knight: sprite(
      '......#........ ......##.#..... .....#####..... ....#######.... ...##o######... ..###########.. .############.. .####..######.. .##....######.. ......######... .....######.... ....#######.... ...#########... ..ooooooooooo.. .#############. .#############.',
    ),
    pawn: sprite(
      '.....#####..... ....#######.... ....#######.... .....#####..... ...ooooooooo... .....#####..... .....#####..... ....#######.... ...#########... ...#########... ..ooooooooooo.. ..###########.. ..###########..',
    ),
  },
};
