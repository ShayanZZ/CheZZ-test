/** What the board says to a screen reader: the contents of a square, and the move that led to a position. */
import type { Square } from '@chezz/core';
import { t, tKey } from '../../i18n';
import { fileOf, nameOf } from './geometry';
import type { BoardPiece } from './board-view';

type Pieces = ReadonlyMap<Square, BoardPiece>;

const roleName = (piece: BoardPiece): string => tKey(`piece.${piece.role}`).toLowerCase();

/** "White knight" */
const pieceName = (piece: BoardPiece): string =>
  t('board.piece', { color: tKey(`play.${piece.color}`), piece: roleName(piece) });

export function squareText(
  pieces: Pieces,
  square: Square,
  { selected = false, target = false }: { selected?: boolean; target?: boolean } = {},
): string {
  const piece = pieces.get(square);
  const text = piece
    ? t('board.square.piece', { square: nameOf(square), piece: pieceName(piece) })
    : t('board.square.empty', { square: nameOf(square) });
  if (selected) return t('board.square.selected', { text });
  return target ? t('board.square.target', { text }) : text;
}

/**
 * Whether `next` is `previous` with exactly this one move made on it. Only then can the position before tell what was
 * taken or promoted; stepping back or jumping through a game also changes the last move, but is not a move made.
 */
function justPlayed(previous: Pieces, next: Pieces, from: Square, to: Square): boolean {
  const mover = next.get(to);
  const before = previous.get(from);
  if (!mover || before?.color !== mover.color || next.has(from)) return false;
  if (before.role !== mover.role && before.role !== 'pawn') return false;
  const changed: Square[] = [];
  for (let square = 0; square < 64; square++) {
    const a = previous.get(square);
    const b = next.get(square);
    if (a?.color !== b?.color || a?.role !== b?.role) changed.push(square);
  }
  const rest = changed.filter((square) => square !== from && square !== to);
  if (rest.length === 0) return true;
  // Castling also moves a rook; en passant removes a pawn from a third square.
  if (mover.role === 'king') return rest.length === 2;
  const [third] = rest;
  const taken = third === undefined ? undefined : previous.get(third);
  return rest.length === 1 && taken?.role === 'pawn' && taken.color !== mover.color;
}

/** The sentence for the move that reached `next`, or `undefined` when there is nothing to say. */
export function moveText(
  previous: Pieces,
  next: Pieces,
  [from, to]: readonly [Square, Square],
  check: boolean,
): string | undefined {
  const mover = next.get(to);
  if (!mover) return undefined;
  const played = justPlayed(previous, next, from, to);
  const piece = pieceName(mover);
  const params = { piece, from: nameOf(from), to: nameOf(to) };
  let text: string;
  if (mover.role === 'king' && Math.abs(fileOf(to) - fileOf(from)) === 2) {
    const key = fileOf(to) > fileOf(from) ? 'board.move.short' : 'board.move.long';
    text = t(key, { color: tKey(`play.${mover.color}`) });
  } else {
    const before = played ? previous.get(from) : undefined;
    let taken = played ? previous.get(to) : undefined;
    // En passant: a pawn changes file onto an empty square.
    if (played && !taken && mover.role === 'pawn' && fileOf(from) !== fileOf(to)) taken = mover;
    const promoted = before !== undefined && before.role !== mover.role;
    const moving = promoted ? pieceName(before) : piece;
    text = taken
      ? t('board.move.takes', { ...params, piece: moving, taken: roleName(taken) })
      : t('board.move.plain', { ...params, piece: moving });
    if (promoted) text = t('board.move.promotes', { text, piece: roleName(mover) });
  }
  return check ? t('board.move.check', { text }) : text;
}
