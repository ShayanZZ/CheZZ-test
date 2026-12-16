import { INITIAL_FEN } from '@chezz/core';
import { pvMoves } from '@chezz/analysis';
import { describe, expect, it } from 'vitest';
import { lineMoveTitle, linePreview } from './line-preview';

describe('linePreview', () => {
  it('plays the line up to the hovered move', () => {
    const preview = linePreview(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'], 2);
    expect(preview?.lastMove).toEqual([52, 36]);
    expect(preview?.position.turn).toBe('white');
    expect(preview?.position.board.get(36)).toMatchObject({ role: 'pawn', color: 'black' });
    expect(preview?.position.board.get(12)).toBeUndefined();
  });

  it('gives nothing for a stale line or no moves', () => {
    expect(linePreview(INITIAL_FEN, ['e2e5'], 1)).toBeUndefined();
    expect(linePreview(INITIAL_FEN, ['e2e4'], 0)).toBeUndefined();
    expect(linePreview('not a fen', ['e2e4'], 1)).toBeUndefined();
  });
});

describe('lineMoveTitle', () => {
  it('numbers White and Black moves like the move list', () => {
    const moves = pvMoves(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3']);
    expect(lineMoveTitle(moves, 0)).toBe('1. e4');
    expect(lineMoveTitle(moves, 1)).toBe('1... e5');
    expect(lineMoveTitle(moves, 2)).toBe('2. Nf3');
  });

  it('keeps the number when the line starts with Black', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const moves = pvMoves(fen, ['e7e5', 'g1f3']);
    expect(lineMoveTitle(moves, 0)).toBe('1... e5');
    expect(lineMoveTitle(moves, 1)).toBe('2. Nf3');
  });
});
