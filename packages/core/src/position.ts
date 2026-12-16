import { Chess, normalizeMove } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { isNormal } from 'chessops/types';
import { makeUci, opposite, parseUci } from 'chessops/util';
import type { Color, Move, Parsed, Position, PositionIssue, Role, Square } from './types';
import { fail, ok } from './types';

export { INITIAL_FEN };

export const startingPosition = (): Position => Chess.default();

const ISSUE_BY_CODE: Record<string, PositionIssue> = {
  ERR_EMPTY: 'empty',
  ERR_KINGS: 'kings',
  ERR_PAWNS_ON_BACKRANK: 'pawns-on-backrank',
  ERR_OPPOSITE_CHECK: 'opposite-check',
};

/** Parses a FEN and checks that the position is playable. */
export function positionFromFen(fen: string): Parsed<Position, PositionIssue> {
  const setup = parseFen(fen.trim());
  if (setup.isErr) return fail('fen-syntax');
  const position = Chess.fromSetup(setup.value);
  if (position.isErr) return fail(ISSUE_BY_CODE[position.error.message] ?? 'invalid');
  return ok(position.value);
}

/** Full FEN, including the halfmove and fullmove counters. */
export const fenOf = (position: Position): string => makeFen(position.toSetup());

/**
 * Identity of a position for repetition rules: placement, side to move, castling rights and an
 * en-passant square only when a capture is actually possible (FIDE article 9.2). No move counters.
 */
export const repetitionKey = (position: Position): string =>
  makeFen(position.toSetup(), { epd: true });

/** Legal destinations per origin square. Castling is expressed as the king moving two squares. */
export function destinations(position: Position): Map<Square, Square[]> {
  const result = new Map<Square, Square[]>();
  const ctx = position.ctx();
  const own = position.board[position.turn];
  for (const [from, targets] of position.allDests(ctx)) {
    const list: Square[] = [];
    for (const to of targets) {
      const castles = from === ctx.king && own.has(to) && position.board.rook.has(to);
      list.push(castles ? (to > from ? from + 2 : from - 2) : to);
    }
    if (list.length > 0) result.set(from, list);
  }
  return result;
}

/** All legal moves, castling in standard king-takes-rook form (as chessops plays them). */
export function legalMoves(position: Position): Move[] {
  const moves: Move[] = [];
  for (const [from, targets] of position.allDests()) {
    for (const to of targets) {
      const promotes =
        position.board.pawn.has(from) && (position.turn === 'white' ? to >= 56 : to < 8);
      if (promotes) {
        for (const promotion of ['queen', 'rook', 'bishop', 'knight'] as const)
          moves.push({ from, to, promotion });
      } else moves.push({ from, to });
    }
  }
  return moves;
}

/** True when moving `from` to `to` is a promotion (the UI must ask which piece). */
export function needsPromotion(position: Position, from: Square, to: Square): boolean {
  return (
    position.board.pawn.has(from) &&
    position.board[position.turn].has(from) &&
    (position.turn === 'white' ? to >= 56 : to < 8) &&
    position.isLegal(normalizeMove(position, { from, to, promotion: 'queen' }))
  );
}

/** Resolves a UI gesture (from, to, optional promotion) into a legal move, or undefined. */
export function resolveMove(
  position: Position,
  from: Square,
  to: Square,
  promotion?: Role,
): Move | undefined {
  const raw = normalizeMove(position, promotion ? { from, to, promotion } : { from, to });
  if (!position.isLegal(raw)) return undefined;
  if (isNormal(raw) && raw.promotion === undefined && needsPromotion(position, from, to))
    return undefined;
  return raw;
}

/** Parses long-algebraic UCI (`e2e4`, `e7e8q`, `e1g1`) against a position. */
export function moveFromUci(position: Position, uci: string): Move | undefined {
  const parsed = parseUci(uci);
  if (!parsed || !isNormal(parsed)) return undefined;
  const move = normalizeMove(position, parsed);
  return position.isLegal(move) ? move : undefined;
}

/** UCI string with castling written as the king moving two squares, as engines expect. */
export function uciOf(position: Position, move: Move): string {
  if (!isNormal(move)) return makeUci(move);
  const castles =
    position.board.king.has(move.from) &&
    position.board[position.turn].has(move.to) &&
    position.board.rook.has(move.to);
  if (!castles) return makeUci(move);
  return makeUci({ from: move.from, to: move.to > move.from ? move.from + 2 : move.from - 2 });
}

export const sanOf = (position: Position, move: Move): string => makeSan(position, move);

export const otherColor = (color: Color): Color => opposite(color);

/** Number of the full move a ply belongs to, from the starting FEN's counters. */
export function moveNumber(startFullmoves: number, startTurn: Color, ply: number): number {
  const offset = startTurn === 'black' ? 1 : 0;
  return startFullmoves + Math.floor((ply - 1 + offset) / 2);
}
