import { Game } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import { copyGame, parseGameInput } from './import';

describe('parseGameInput', () => {
  it('reads a FEN, with or without the move counters', () => {
    const full = parseGameInput('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(full.ok && full.game.turn).toBe('black');
    const short = parseGameInput('  8/8/8/8/8/8/8/k6K   w - -  ');
    expect(short.ok).toBe(true);
  });

  it('explains why a FEN cannot be used', () => {
    const result = parseGameInput('8/8/8/8/8/8/8/8 w - - 0 1');
    expect(result).toMatchObject({ ok: false, error: 'fen' });
  });

  it('reads a PGN with headers, moves and a variation', () => {
    const result = parseGameInput(
      '[White "Ada"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 1-0',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.game.headers.get('White')).toBe('Ada');
    expect(result.game.tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(result.gameCount).toBe(1);
  });

  it('reads bare movetext and counts several games', () => {
    expect(parseGameInput('1. d4 d5 2. c4').ok).toBe(true);
    const two = parseGameInput('1. e4 e5 *\n\n[Event "x"]\n\n1. d4 d5 *');
    expect(two.ok && two.gameCount).toBe(2);
  });

  it('rejects empty and unreadable input', () => {
    expect(parseGameInput('   ')).toEqual({ ok: false, error: 'empty' });
    expect(parseGameInput('hello there')).toEqual({ ok: false, error: 'invalid' });
  });

  it('reports a line cut short by an illegal move as a warning', () => {
    const result = parseGameInput('1. e4 e5 2. Ke3 Nf6');
    expect(result.ok && result.warnings.length).toBeGreaterThan(0);
  });
});

describe('copyGame', () => {
  it('copies the moves and the start position without sharing state', () => {
    const game = Game.standard();
    for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
    game.headers.set('White', 'Ada');
    const copy = copyGame(game);
    expect(copy.tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(copy.headers.get('White')).toBe('Ada');
    copy.playUci('b8c6');
    expect(game.tree.mainline()).toHaveLength(3);
  });

  it('keeps a custom starting position', () => {
    const parsed = Game.fromFen('8/8/8/8/8/8/k7/4K2R w K - 0 1');
    if (!parsed.ok) throw new Error('bad fen');
    expect(copyGame(parsed.value).tree.root.fen).toBe(parsed.value.tree.root.fen);
  });
});
