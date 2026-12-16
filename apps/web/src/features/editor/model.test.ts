import { INITIAL_FEN } from '@chezz/core';
import type { DetectedCell } from '@chezz/vision';
import { describe, expect, it } from 'vitest';
import {
  emptyState,
  enPassantFiles,
  fenOf,
  fromDetection,
  possibleCastling,
  startState,
  stateFromFen,
} from './model';

describe('editor model', () => {
  it('writes the starting position back as the standard FEN', () => {
    expect(fenOf(startState())).toBe(INITIAL_FEN);
  });

  it('only writes castling rights the placement allows', () => {
    const state = { ...startState(), pieces: [...startState().pieces] };
    state.pieces[7] = undefined; // the white king-side rook leaves
    expect(possibleCastling(state.pieces).K).toBe(false);
    expect(fenOf(state).split(' ')[2]).toBe('Qkq');
  });

  it('offers en passant only where a capture could exist', () => {
    const state = stateFromFen('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
    expect(state?.enPassant).toBe(4);
    if (!state) return;
    expect(enPassantFiles(state.pieces, 'black')).toEqual([4]);
    expect(fenOf(state)).toContain(' e3 ');
    expect(fenOf({ ...state, enPassant: 0 })).toContain(' - ');
  });

  it('starts from an empty board with White to move', () => {
    expect(fenOf(emptyState())).toBe('8/8/8/8/8/8/8/8 w - - 0 1');
  });

  it("turns a detection of Black's side of the board round", () => {
    const cells: DetectedCell[] = Array.from({ length: 64 }, () => ({
      piece: undefined,
      confidence: 1,
      cluster: -1,
    }));
    cells[0] = { piece: { color: 'w', kind: 'k' }, confidence: 1, cluster: 0 }; // top left of a board seen from Black's side
    const { pieces } = fromDetection({ cells }, true);
    expect(pieces[7]).toEqual({ color: 'white', role: 'king' }); // h1
    expect(fromDetection({ cells }, false).pieces[56]?.role).toBe('king'); // a8
  });
});
