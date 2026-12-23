import { describe, expect, it } from 'vitest';
import { sideToMove } from '../src/turn';
import type { DetectedCell } from '../src/types';

const SIDE = 160;
/** A plain board with the given squares tinted yellow. */
function board(tinted: number[]) {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const i = Math.floor(y / 20) * 8 + Math.floor(x / 20);
      const light = ((i % 8) + Math.floor(i / 8)) % 2 === 0;
      const plain = light ? [235, 236, 208] : [115, 149, 82];
      // A half-transparent yellow, as board apps mark the last move.
      const colour = tinted.includes(i) ? plain.map((v, c) => (v + [255, 255, 51][c]!) / 2) : plain;
      data.set([...colour, 255], (y * SIDE + x) * 4);
    }
  return { width: SIDE, height: SIDE, data };
}
const cells = (at: number, color: 'w' | 'b') =>
  Array.from({ length: 64 }, (_, i): DetectedCell => ({
    piece: i === at ? { color, kind: 'p' } : undefined,
    confidence: 1,
    cluster: -1,
  }));
const grid = { x: 0, y: 0, size: SIDE };

describe('sideToMove', () => {
  it('is the side that did not make the highlighted move', () => {
    expect(sideToMove(board([52, 36]), grid, cells(36, 'w'))).toBe('b');
    expect(sideToMove(board([12, 28]), grid, cells(28, 'b'))).toBe('w');
  });

  it('says nothing without exactly a highlighted move', () => {
    expect(sideToMove(board([]), grid, cells(36, 'w'))).toBeUndefined();
    expect(sideToMove(board([36]), grid, cells(36, 'w'))).toBeUndefined();
  });
});
