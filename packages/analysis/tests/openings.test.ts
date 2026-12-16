import { INITIAL_FEN, fenOf, fromPgn, startingPosition } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import { isBookPosition, openingAt, openingOfLine, positionHash } from '../src/openings';
import { OPENINGS_DATA } from '../src/openings-data';

/** The FENs of a game given as PGN movetext, starting with the initial position. */
function fensOf(movetext: string): string[] {
  const parsed = fromPgn(movetext);
  const game = parsed.ok ? parsed.value.games[0] : undefined;
  if (!game) throw new Error('Cannot read the moves.');
  return [game.tree.root.fen, ...game.tree.mainline().map((node) => node.fen)];
}

describe('openings', () => {
  it('names the positions of well-known lines', () => {
    const najdorf = fensOf('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6');
    expect(openingAt(najdorf.at(-1) ?? '')?.name).toBe('Sicilian Defense: Najdorf Variation');
    expect(openingAt(najdorf.at(-1) ?? '')?.eco).toBe('B90');
    expect(openingAt(fensOf('1. e4').at(-1) ?? '')?.name).toBe("King's Pawn Game");
  });

  it('knows nothing of the initial position or of unusual positions', () => {
    expect(openingAt(INITIAL_FEN)).toBeUndefined();
    expect(isBookPosition('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBe(false);
  });

  it('ignores the move counters', () => {
    const fen = fensOf('1. e4 e5 2. Nf3').at(-1) ?? '';
    const other = fen.split(' ').slice(0, 4).join(' ') + ' 7 44';
    expect(openingAt(other)).toEqual(openingAt(fen));
  });

  it('keeps the last name once the game leaves the book', () => {
    const fens = fensOf('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. h3 h6 6. a3');
    expect(openingOfLine(fens)?.name).toContain('Ruy Lopez');
    expect(openingOfLine([INITIAL_FEN])).toBeUndefined();
  });

  it('uses the same hash as the build tool', () => {
    // The data file was written by tools/openings/build.mjs: its first entry is A00 Amar Opening, 1. Nh3.
    const first = OPENINGS_DATA.split('\n')[0]?.split('|') ?? [];
    const fen = fensOf('1. Nh3').at(-1) ?? '';
    expect(positionHash(fen.split(' ').slice(0, 4).join(' '))).toBe(first[0]);
    expect(openingAt(fen)?.name).toBe(first[2]);
    expect(fenOf(startingPosition())).toBe(INITIAL_FEN);
  });
});
