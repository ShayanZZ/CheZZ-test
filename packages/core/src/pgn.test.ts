import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { fromPgn, pgnDate, toPgn } from './pgn';
import { resignation } from './outcome';

const firstGame = (text: string): Game => {
  const parsed = fromPgn(text);
  const game = parsed.ok ? parsed.value.games[0] : undefined;
  if (!game) throw new Error('no games');
  return game;
};

const SAMPLE = `[Event "Test"]
[Site "Here"]
[Date "2026.11.22"]
[White "A"]
[Black "B"]
[Result "1-0"]

1. e4 {best by test} e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 3. Bb5 $1 a6 1-0`;

describe('PGN', () => {
  it('imports variations, comments and glyphs', () => {
    const parsed = fromPgn(SAMPLE);
    if (!parsed.ok) throw new Error('no games');
    const [game] = parsed.value.games;
    if (!game) throw new Error('no game');
    expect(parsed.value.warnings).toEqual([]);
    expect(game.tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    const e4 = game.tree.root.children[0];
    expect(e4?.comments).toEqual(['best by test']);
    expect(e4?.children.map((n) => n.san)).toEqual(['e5', 'c5']);
    expect(game.tree.mainline().find((n) => n.san === 'Bb5')?.nags).toEqual([1]);
    expect(game.headers.get('White')).toBe('A');
    expect(game.cursor.san).toBe('a6');
  });

  it('round-trips through export', () => {
    const original = firstGame(SAMPLE);
    const text = toPgn(original);
    const again = firstGame(text);
    expect([...again.tree.walk()].map((n) => n.san)).toEqual(
      [...original.tree.walk()].map((n) => n.san),
    );
    const compact = text.replace(/\s+/g, ' ');
    expect(compact).toMatch(/\( ?1\.\.\. c5 2\. Nf3 d6 ?\)/);
    expect(compact).toMatch(/\{ ?best by test ?\}/);
  });

  it('writes the result of a resigned game and the start position for custom setups', () => {
    const custom = Game.fromFen('8/8/4k3/8/8/3K4/8/6R1 w - - 0 1');
    if (!custom.ok) throw new Error('fen');
    custom.value.playUci('g1g6');
    custom.value.end(resignation('black'));
    const text = toPgn(custom.value);
    expect(text).toContain('[Result "1-0"]');
    expect(text).toContain('[SetUp "1"]');
    expect(text).toContain('[FEN "8/8/4k3/8/8/3K4/8/6R1 w - - 0 1"]');
    const back = fromPgn(text);
    expect(back.ok && back.value.games[0]?.start.turn).toBe('white');
  });

  it('reports an illegal move and keeps the legal part', () => {
    const parsed = fromPgn('1. e4 e5 2. Ke3 Nc6 *');
    if (!parsed.ok) throw new Error('no games');
    expect(parsed.value.games[0]?.tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5']);
    expect(parsed.value.warnings).toHaveLength(1);
    expect(parsed.value.warnings[0]).toContain('Ke3');
  });

  it('imports several games and formats dates', () => {
    const parsed = fromPgn('1. d4 d5 *\n\n[Event "Second"]\n\n1. c4 e5 *');
    expect(parsed.ok && parsed.value.games.length).toBe(2);
    expect(pgnDate(new Date(Date.UTC(2026, 10, 2)))).toBe('2026.11.02');
    expect(fromPgn('')).toEqual({ ok: false, error: 'no-games' });
  });
});
