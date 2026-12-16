import { describe, expect, it } from 'vitest';
import { formatPv, pvMoves, pvToSan } from './pv';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('pvToSan', () => {
  it('converts a line from UCI to SAN', () => {
    expect(pvToSan(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
  });

  it('understands castling written as a king move', () => {
    const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    expect(pvToSan(fen, ['e1g1', 'e8c8'])).toEqual(['O-O', 'O-O-O']);
  });

  it('stops at the first illegal move and honours the limit', () => {
    expect(pvToSan(START, ['e2e4', 'e2e4', 'g1f3'])).toEqual(['e4']);
    expect(pvToSan(START, ['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5']);
  });

  it('returns nothing for an invalid position', () => {
    expect(pvToSan('nonsense', ['e2e4'])).toEqual([]);
  });
});

describe('formatPv', () => {
  it('numbers the moves', () => {
    expect(formatPv(START, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3');
  });

  it('marks a line that starts with Black', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(formatPv(fen, ['e7e5', 'g1f3', 'b8c6'])).toBe('1… e5 2. Nf3 Nc6');
  });

  it('is empty for an empty line', () => {
    expect(formatPv(START, [])).toBe('');
  });
});

describe('pvMoves', () => {
  it('gives each move its UCI, SAN and number label', () => {
    expect(pvMoves(START, ['e2e4', 'e7e5', 'g1f3'])).toEqual([
      { uci: 'e2e4', san: 'e4', label: '1.' },
      { uci: 'e7e5', san: 'e5', label: '' },
      { uci: 'g1f3', san: 'Nf3', label: '2.' },
    ]);
  });

  it('labels a first Black move with an ellipsis', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(pvMoves(fen, ['e7e5', 'g1f3']).map((m) => m.label)).toEqual(['1…', '2.']);
  });
});
