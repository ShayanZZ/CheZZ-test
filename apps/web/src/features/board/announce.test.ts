import { describe, expect, it } from 'vitest';
import { Game, type Square } from '@chezz/core';
import { moveText, squareText } from './announce';
import type { BoardPiece } from './board-view';
import { squaresOfUci } from './geometry';

const piecesOf = (game: Game): Map<Square, BoardPiece> => {
  const pieces = new Map<Square, BoardPiece>();
  for (const [square, piece] of game.position().board)
    pieces.set(square, { color: piece.color, role: piece.role });
  return pieces;
};

/** Plays the moves and returns what is said about the last one. */
function say(ucis: string, fen?: string): string | undefined {
  const parsed = fen === undefined ? undefined : Game.fromFen(fen);
  if (parsed && !parsed.ok) throw new Error('bad FEN');
  const game = parsed ? parsed.value : Game.standard();
  const moves = ucis.split(' ');
  let before = piecesOf(game);
  for (const uci of moves) {
    before = piecesOf(game);
    if (!game.playUci(uci)) throw new Error(`illegal: ${uci}`);
  }
  const last = moves.at(-1) ?? '';
  return moveText(before, piecesOf(game), squaresOfUci(last), game.position().isCheck());
}

describe('board announcements', () => {
  it('names the piece and the squares of a quiet move', () => {
    expect(say('g1f3')).toBe('White knight, g1 to f3');
  });

  it('says what was taken, en passant included', () => {
    expect(say('e2e4 d7d5 e4d5')).toBe('White pawn, e4 takes pawn on d5');
    expect(say('e2e4 a7a6 e4e5 d7d5 e5d6')).toBe('White pawn, e5 takes pawn on d6');
  });

  it('says which side castled', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    expect(say('e1g1', fen)).toBe('White castles kingside');
    expect(say('e1g1 e8c8', fen)).toBe('Black castles queenside');
  });

  it('says what a pawn became, and adds check', () => {
    expect(say('b7b8q', '7k/1P6/8/8/8/8/8/K7 w - - 0 1')).toBe(
      'White pawn, b7 to b8, promotes to queen, check',
    );
  });

  it('does not invent a capture when a game is only being stepped through', () => {
    const start = piecesOf(Game.standard());
    const later = Game.standard();
    for (const uci of ['e2e4', 'd7d5', 'e4d5', 'd8d5']) later.playUci(uci);
    // From the start position straight to a position four plies on: only the last move itself can be named.
    expect(moveText(start, piecesOf(later), squaresOfUci('d8d5'), false)).toBe(
      'Black queen, d8 to d5',
    );
  });

  it('describes a square and what can be done with it', () => {
    const pieces = piecesOf(Game.standard());
    expect(squareText(pieces, 12)).toBe('e2, White pawn');
    expect(squareText(pieces, 12, { selected: true })).toBe('e2, White pawn, selected');
    expect(squareText(pieces, 28, { target: true })).toBe('e4, empty, legal move');
  });
});
