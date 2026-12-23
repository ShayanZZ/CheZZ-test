import type { DetectedCell, PieceKind } from '@chezz/vision';
import { describe, expect, it } from 'vitest';
import { resultOf } from './picture';

/** A detection with pieces by cell index (0 = a8, seen from White). */
const detection = (pieces: Record<number, [PieceKind, 'w' | 'b']>) => ({
  cells: Array.from({ length: 64 }, (_, i): DetectedCell => {
    const piece = pieces[i];
    return {
      cluster: -1,
      confidence: 1,
      ...(piece && { piece: { kind: piece[0], color: piece[1] } }),
    } as DetectedCell;
  }),
});
const read = (pieces: Parameters<typeof detection>[0]) =>
  resultOf(detection(pieces) as unknown as Parameters<typeof resultOf>[0], false).fen;

describe('resultOf', () => {
  it('offers castling where king and rook are at home', () => {
    expect(read({ 4: ['k', 'b'], 60: ['k', 'w'], 63: ['r', 'w'] })).toBe(
      '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
    );
  });

  it('gives Black the move when Black is in check', () => {
    expect(read({ 4: ['k', 'b'], 12: ['q', 'w'], 60: ['k', 'w'] })).toContain(' b ');
  });
});
