import type { Color, Square } from '@chezz/core';

export interface Cell {
  /** 0 is the left column as drawn. */
  col: number;
  /** 0 is the top row as drawn. */
  row: number;
}

/** Squares are numbered a1 = 0 … h8 = 63. */
export const fileOf = (square: Square): number => square & 7;
export const rankOf = (square: Square): number => square >> 3;

/** Where a square is drawn. White at the bottom puts a1 at the bottom left; Black at the bottom puts h8 there. */
export function cellOf(square: Square, orientation: Color): Cell {
  return orientation === 'white'
    ? { col: fileOf(square), row: 7 - rankOf(square) }
    : { col: 7 - fileOf(square), row: rankOf(square) };
}

export function squareAt(col: number, row: number, orientation: Color): Square {
  const c = Math.max(0, Math.min(7, Math.floor(col)));
  const r = Math.max(0, Math.min(7, Math.floor(row)));
  return orientation === 'white' ? (7 - r) * 8 + c : r * 8 + (7 - c);
}

export const isDark = (square: Square): boolean => (fileOf(square) + rankOf(square)) % 2 === 0;

export const fileLetter = (file: number): string => String.fromCharCode(97 + file);

export const nameOf = (square: Square): string =>
  `${fileLetter(fileOf(square))}${rankOf(square) + 1}`;

/** Chebyshev distance between two squares, used to pair a piece that left a square with the square it reached. */
export const distance = (a: Square, b: Square): number =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** The squares a UCI move goes from and to (castling is the king's two-square move). */
export const squaresOfUci = (uci: string): [Square, Square] => [
  uci.charCodeAt(0) - 97 + 8 * (uci.charCodeAt(1) - 49),
  uci.charCodeAt(2) - 97 + 8 * (uci.charCodeAt(3) - 49),
];
