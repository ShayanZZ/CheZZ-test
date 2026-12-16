import { moveFromUci, positionFromFen, sanOf } from '@chezz/core';

/** One move of a principal variation, ready to display and to play. */
export interface PvMove {
  uci: string;
  san: string;
  /** Move number to print before the move (`12.` for White, `12…` for Black at the start of a line), or empty. */
  label: string;
}

/**
 * Walks a principal variation from UCI to standard algebraic notation with move numbers. Stops at the first move
 * that is not legal (a stale line for a different position); `limit` caps the number of moves.
 */
export function pvMoves(
  fen: string,
  pv: readonly string[],
  limit = Number.POSITIVE_INFINITY,
): PvMove[] {
  const parsed = positionFromFen(fen);
  if (!parsed.ok) return [];
  const position = parsed.value;
  let number = position.fullmoves;
  const out: PvMove[] = [];
  for (const uci of pv.slice(0, limit)) {
    const move = moveFromUci(position, uci);
    if (!move) break;
    const white = position.turn === 'white';
    out.push({
      uci,
      san: sanOf(position, move),
      label: white ? `${number}.` : out.length === 0 ? `${number}…` : '',
    });
    position.play(move);
    if (!white) number++;
  }
  return out;
}

/**
 * Converts a principal variation from UCI to standard algebraic notation. Stops at the first move that is not
 * legal (a stale line for a different position); `limit` caps the number of moves.
 */
export function pvToSan(
  fen: string,
  pv: readonly string[],
  limit = Number.POSITIVE_INFINITY,
): string[] {
  return pvMoves(fen, pv, limit).map((move) => move.san);
}

/** A line as text with move numbers: `12. Nf3 Nc6 13. d4`, or `12… Nc6 13. d4` when Black moves first. */
export function formatPv(
  fen: string,
  pv: readonly string[],
  limit = Number.POSITIVE_INFINITY,
): string {
  return pvMoves(fen, pv, limit)
    .map((move) => (move.label ? `${move.label} ${move.san}` : move.san))
    .join(' ');
}
