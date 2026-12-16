import { Game } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import { capturesUpTo } from './captures';

const play = (...moves: string[]): Game => {
  const game = Game.standard();
  for (const uci of moves) if (!game.playUci(uci)) throw new Error(`illegal ${uci}`);
  return game;
};

describe('capturesUpTo', () => {
  it('lists what each side has taken and the material lead', () => {
    const game = play('e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5');
    const { taken, advantage } = capturesUpTo(game, game.cursor);
    expect(taken.white).toEqual(['pawn']);
    expect(taken.black).toEqual(['pawn']);
    expect(advantage).toEqual({ white: 0, black: 0 });
  });

  it('orders pieces by value and counts en passant as a pawn', () => {
    const game = play('e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6', 'c7d6', 'd2d4', 'd6d5');
    const { taken } = capturesUpTo(game, game.cursor);
    expect(taken.white).toEqual(['pawn']);
    expect(taken.black).toEqual(['pawn']);
  });

  it('follows the position being looked at, not only the end of the game', () => {
    const game = play('e2e4', 'd7d5', 'e4d5', 'g8f6', 'd5d6', 'e7d6');
    const early = game.tree.mainline()[2];
    expect(early).toBeDefined();
    if (!early) return;
    expect(capturesUpTo(game, early).taken.white).toEqual(['pawn']);
    expect(capturesUpTo(game, early).advantage.white).toBe(1);
    expect(capturesUpTo(game, game.cursor).advantage.white).toBe(0);
  });

  it('puts the queen before the pawn and reports the lead', () => {
    const game = play('e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5g2', 'f1g2');
    const { taken, advantage } = capturesUpTo(game, game.cursor);
    expect(taken.white).toEqual(['queen', 'pawn']);
    expect(taken.black).toEqual(['pawn', 'pawn']);
    expect(advantage).toEqual({ white: 8, black: 0 });
  });
});
