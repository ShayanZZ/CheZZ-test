import { Game, fromPgn, toPgn, type PositionIssue } from '@chezz/core';

export type GameInput =
  | { ok: true; game: Game; warnings: string[]; gameCount: number }
  | { ok: false; error: 'empty' | 'invalid' }
  | { ok: false; error: 'fen'; issue: PositionIssue };

/** A FEN has four to six fields: placement, side to move, castling, en passant and optionally the two counters. */
const FEN_PATTERN = /^[pnbrqkPNBRQK1-8/]+ [wb] (?:-|[KQkqA-Ha-h]+) (?:-|[a-h][36])(?: \d+ \d+)?$/;

/**
 * Reads what a person pasted or loaded: a FEN (one position) or PGN text (the first game is used; the number of
 * games found is reported). Never throws.
 */
export function parseGameInput(text: string): GameInput {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: 'empty' };
  if (FEN_PATTERN.test(trimmed.replace(/\s+/g, ' '))) {
    const parsed = Game.fromFen(trimmed.replace(/\s+/g, ' '));
    return parsed.ok
      ? { ok: true, game: parsed.value, warnings: [], gameCount: 1 }
      : { ok: false, error: 'fen', issue: parsed.error };
  }
  const parsed = fromPgn(trimmed);
  const game = parsed.ok ? parsed.value.games[0] : undefined;
  if (!parsed.ok || !game) return { ok: false, error: 'invalid' };
  // Text that is not a PGN yields an empty game, with a warning when it read as an unreadable move. A game
  // without moves is only valid when it has tags (for example a bare header with a starting position).
  if (game.tree.size <= 1 && (parsed.value.warnings.length > 0 || !trimmed.includes('[')))
    return { ok: false, error: 'invalid' };
  return { ok: true, game, warnings: parsed.value.warnings, gameCount: parsed.value.games.length };
}

/** An independent copy of a game (moves, variations, comments and headers), for analysing it without touching the original. */
export function copyGame(source: Game): Game {
  const parsed = fromPgn(toPgn(source));
  const copy = parsed.ok ? parsed.value.games[0] : undefined;
  if (!copy) throw new Error('The game could not be copied.');
  return copy;
}
