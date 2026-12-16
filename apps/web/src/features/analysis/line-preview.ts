import { moveFromUci, positionFromFen, type Position, type Square } from '@chezz/core';
import type { PvMove } from '@chezz/analysis';
import { squaresOfUci } from '../board/geometry';

/** The board after the first `count` moves of an engine line, with the last move for highlighting. */
export interface LinePreview {
  position: Position;
  lastMove: readonly [Square, Square];
}

/**
 * Plays `count` moves of a principal variation from `fen` and returns the resulting position. Returns `undefined`
 * when the line does not fit the position (a stale line) or `count` is zero.
 */
export function linePreview(
  fen: string,
  pv: readonly string[],
  count: number,
): LinePreview | undefined {
  const parsed = positionFromFen(fen);
  if (!parsed.ok || count < 1) return undefined;
  const position = parsed.value;
  let last: string | undefined;
  for (const uci of pv.slice(0, count)) {
    const move = moveFromUci(position, uci);
    if (!move) return undefined;
    position.play(move);
    last = uci;
  }
  return last ? { position, lastMove: squaresOfUci(last) } : undefined;
}

/** The move as it is written in the list: `12. Nf3` for White, `12... Nc6` for Black. */
export function lineMoveTitle(moves: readonly PvMove[], index: number): string {
  const move = moves[index];
  if (!move) return '';
  const black = move.label === '' || move.label.endsWith('…');
  let number = '';
  for (let i = index; i >= 0; i--) {
    const label = moves[i]?.label ?? '';
    if (label) {
      number = label.replace(/[.…]/g, '');
      break;
    }
  }
  return `${number}${black ? '...' : '.'} ${move.san}`;
}
