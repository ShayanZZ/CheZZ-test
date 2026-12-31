import { convertLevel } from '@chezz/engine';
import { fromPgn, outcomeOfResult } from '@chezz/core';
import { analysis } from '../analysis/store';
import { reopenGame } from '../play/store';
import type { GameSetup } from '../play/setup';
import { settings } from '../../storage/settings';
import type { LibraryGame } from './entry';

/**
 * Opens a saved game on the play screen at its last position, as it was left: a finished game shows its result and
 * can be stepped through, analysed, exported or taken back from there. `false` when the stored text can no longer be read.
 */
export function openFromLibrary(entry: LibraryGame): boolean {
  const parsed = fromPgn(entry.pgn);
  const game = parsed.ok ? parsed.value.games[0] : undefined;
  if (!game) return false;
  game.toEnd();
  // Checkmate, stalemate and the like show on the board; a resignation, an agreed draw or a flag only in the record.
  if (entry.result !== '*' && game.outcome() === undefined)
    game.end(outcomeOfResult(entry.result, entry.termination));
  const color = entry.playerColor ?? 'white';
  const setup: GameSetup = {
    mode: entry.source === 'engine' ? 'engine' : 'local',
    color,
    level:
      entry.level === undefined
        ? settings.peek().setup.level
        : convertLevel(entry.level, entry.scale ?? 'chesscom', 'elo'),
    scale: 'elo',
    time: undefined,
    faceToFace: false,
  };
  // The analysis board covers the play screen, so a game opened while it is showing replaces it.
  const open = analysis.peek();
  if (open) {
    open.dispose();
    analysis.value = undefined;
  }
  reopenGame(game, setup, color);
  return true;
}
