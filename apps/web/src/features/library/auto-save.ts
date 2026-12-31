import type { Game } from '@chezz/core';
import type { SavedGame } from '../../storage/saved-game';
import type { PlaySession } from '../play/session';
import { entryFromPlayed, entryFromSaved, MIN_KEPT_PLIES } from './entry';
import { library } from './library';

/** Sessions already kept, so a finished game that is then left is not saved a second time. */
const kept = new WeakSet<PlaySession>();

/** Sessions opened from the library, with the moves they were opened with. */
const opened = new WeakMap<PlaySession, string>();

const lineOf = (game: Game): string =>
  game.tree
    .mainline()
    .map((node) => node.uci)
    .join(' ');

/** Notes that a session shows a game that is already in the library, so leaving it unchanged does not add it again. */
export function adopt(session: PlaySession): void {
  opened.set(session, lineOf(session.game));
}

/**
 * Keeps a game in the library: when it finishes, or when it is left unfinished (a new game starts, or the person goes
 * back to the start screen). A game of fewer than two half-moves was never started and is dropped.
 */
export function keepSession(session: PlaySession): void {
  if (kept.has(session)) return;
  // A game from the library that was only looked at is in the library already; one that was played on is a new game.
  if (opened.get(session) === lineOf(session.game)) return;
  if (session.game.tree.mainline().length < MIN_KEPT_PLIES && !session.over) return;
  kept.add(session);
  library.keep(
    entryFromPlayed(session.game, {
      source: session.setup.mode,
      playerColor: session.playerColor,
      level: session.setup.level,
      scale: session.setup.scale,
      time: session.setup.time,
      playedAt: Date.now(),
    }),
  );
}

/** An unfinished game found on the start screen that the person lets go by starting another. */
export function keepSaved(saved: SavedGame): void {
  if (saved.moves.length < MIN_KEPT_PLIES) return;
  library.keep(entryFromSaved(saved));
}
