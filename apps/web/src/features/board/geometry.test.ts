import { describe, expect, it } from 'vitest';
import { cellOf, distance, isDark, nameOf, squareAt } from './geometry';

describe('board geometry', () => {
  it('draws a1 at the bottom left for White and at the top right for Black', () => {
    expect(cellOf(0, 'white')).toEqual({ col: 0, row: 7 });
    expect(cellOf(0, 'black')).toEqual({ col: 7, row: 0 });
    expect(cellOf(63, 'white')).toEqual({ col: 7, row: 0 });
  });

  it('maps cells back to squares in both orientations', () => {
    for (let square = 0; square < 64; square++) {
      for (const side of ['white', 'black'] as const) {
        const { col, row } = cellOf(square, side);
        expect(squareAt(col + 0.5, row + 0.5, side)).toBe(square);
      }
    }
  });

  it('clamps positions outside the board', () => {
    expect(squareAt(-3, 12, 'white')).toBe(0);
    expect(squareAt(99, -1, 'white')).toBe(63);
  });

  it('knows square colours and names', () => {
    expect(isDark(0)).toBe(true); // a1
    expect(isDark(7)).toBe(false); // h1
    expect(nameOf(28)).toBe('e4');
    expect(distance(4, 6)).toBe(2);
  });
});
