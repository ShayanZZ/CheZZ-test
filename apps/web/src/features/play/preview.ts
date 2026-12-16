import { signal } from '@preact/signals';
import { Game, type Square } from '@chezz/core';
import type { SavedGame } from '../../storage/saved-game';
import type { BoardController } from '../board/Board';
import { squaresOfUci } from '../board/geometry';

/** A read-only board behind the dialogs: the unfinished game when there is one, otherwise the starting position. */
export function createPreviewBoard(saved?: SavedGame): BoardController {
  let game = Game.standard();
  if (saved?.fen) {
    const parsed = Game.fromFen(saved.fen);
    if (parsed.ok) game = parsed.value;
  }
  let last: string | undefined;
  for (const uci of saved?.moves ?? []) {
    if (!game.playUci(uci)) break;
    last = uci;
  }
  const position = game.position();
  return {
    snapshot: signal({
      position,
      turn: position.turn,
      lastMove: last ? squaresOfUci(last) : undefined,
      check: position.isCheck() ? position.board.kingOf(position.turn) : undefined,
    }),
    flipped: signal(saved?.flipped ?? false),
    destinations: () => new Map<Square, Square[]>(),
    move: () => 'rejected',
  };
}
