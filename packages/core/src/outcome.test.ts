import { describe, expect, it } from 'vitest';
import type { Game } from './game';
import { outcomeOfResult } from './outcome';
import { fromPgn, toPgn } from './pgn';

describe('outcomeOfResult', () => {
  it('reads the winner from the result tag', () => {
    expect(outcomeOfResult('1-0').winner).toBe('white');
    expect(outcomeOfResult('0-1').winner).toBe('black');
    expect(outcomeOfResult('1/2-1/2').winner).toBeUndefined();
  });

  it('says nothing about how the game ended unless that is known', () => {
    expect(outcomeOfResult('1-0').termination).toBe('unspecified');
    expect(outcomeOfResult('0-1', 'resignation')).toEqual({
      result: '0-1',
      winner: 'black',
      termination: 'resignation',
    });
  });

  it('ends a game read from PGN that no position ends, and the result survives a round trip', () => {
    const parsed = fromPgn('[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 1/2-1/2');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const game: Game | undefined = parsed.value.games[0];
    expect(game).toBeDefined();
    if (!game) return;
    game.toEnd();
    expect(game.outcome()).toBeUndefined();
    game.end(outcomeOfResult('1/2-1/2'));
    expect(game.outcome()?.result).toBe('1/2-1/2');
    expect(toPgn(game)).toContain('[Result "1/2-1/2"]');
  });
});
