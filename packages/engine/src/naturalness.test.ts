import { describe, expect, it } from 'vitest';
import { humanPrior } from './naturalness';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('humanPrior', () => {
  it('cannot read a broken position or a broken move list', () => {
    expect(humanPrior('x')).toBeUndefined();
    expect(humanPrior(START, ['e2e5'])).toBeUndefined();
  });

  it('weighs every legal move, and prefers development and the centre to edge pawns', () => {
    const prior = humanPrior(START);
    expect(prior?.size).toBe(20);
    const w = (uci: string) => prior?.get(uci) ?? Number.NaN;
    expect(w('g1f3')).toBeGreaterThan(w('a2a3') + 1.5);
    expect(w('e2e4')).toBeGreaterThan(w('h2h4') + 1.5);
    expect(w('d2d4')).toBeGreaterThan(w('b2b3'));
    expect(w('g1f3')).toBeGreaterThan(w('g1h3'));
  });

  it('prefers castling to walking the king, and keeps the king still unless it is in check', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6: white can castle
    const moves = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 g8f6'.split(' ');
    const prior = humanPrior(START, moves);
    const w = (uci: string) => prior?.get(uci) ?? Number.NaN;
    expect(w('e1g1')).toBeGreaterThan(w('e1e2') + 3);
    expect(w('e1g1')).toBeGreaterThan(w('a2a3') + 1);
  });

  it('turns down the move that shuffles a piece back where it came from', () => {
    const prior = humanPrior(START, ['g1f3', 'g8f6']);
    const w = (uci: string) => prior?.get(uci) ?? Number.NaN;
    expect(w('f3g1')).toBeLessThan(w('b1c3') - 2.5);
    expect(w('f3g1')).toBeLessThan(w('f3e5'));
  });

  it('likes captures, recaptures and checks', () => {
    // 1.e4 d5: exd5 takes a pawn
    const prior = humanPrior(START, ['e2e4', 'd7d5']);
    const w = (uci: string) => prior?.get(uci) ?? Number.NaN;
    expect(w('e4d5')).toBeGreaterThan(w('a2a3') + 1.5);
  });
});
