import { effect, signal } from '@preact/signals';
import { otherColor, type Color, type Game } from '@chezz/core';
import { getEngine, preloadEngine } from '../../engine/engine-service';
import { track } from '../../ui/track';
import { clearSavedGame, resumable, saveGame, type SavedGame } from '../../storage/saved-game';
import { settings, updateSettings } from '../../storage/settings';
import { withTransition } from '../../ui/transition';
import { adopt, keepSaved, keepSession } from '../library/auto-save';
import { EngineMoveSource } from './move-source';
import { PlaySession } from './session';
import { resolveColor, type GameSetup } from './setup';

/** The game being played, or `undefined` while the home screen (board + new-game dialog) is showing. */
export const session = signal<PlaySession | undefined>(undefined);

const engineSource = new EngineMoveSource((level) => getEngine(level));

/** An imported game or position waiting for the person to choose how to play it (opponent, side, clock). */
export const pendingGame = signal<Game | undefined>(undefined);

export function startGame(setup: GameSetup, color?: Color, game?: Game): void {
  // A game that is being replaced stays in the library, and so does an unfinished one offered on the start screen.
  const previous = session.peek();
  if (previous) keepSession(previous);
  const unfinished = resumable.peek();
  if (unfinished) keepSaved(unfinished);
  previous?.dispose();
  engineSource.reset();
  clearSavedGame();
  resumable.value = undefined;
  pendingGame.value = undefined;
  updateSettings({ setup });
  // Face to face is nothing more than the Symmetric pieces: they look the same from both sides of the board.
  if (setup.mode === 'local' && setup.faceToFace && settings.peek().pieceSet !== 'symmetric')
    updateSettings({ pieceSet: 'symmetric' });
  // The engine for this game is ready (or loading) before the first move; after the strong engine was installed or
  // removed this is where the playing engine is replaced, while no search is running.
  if (setup.mode === 'engine') preloadEngine(setup.level, { retryFull: true });
  const next = new PlaySession(setup, {
    playerColor: color ?? resolveColor(setup.color),
    moveSource: engineSource,
    ...(game ? { game } : {}),
  });
  // The board glides from the home board to the game's board instead of the screen blinking.
  withTransition(() => {
    session.value = next;
  });
}

/**
 * Opens a game from the library at its last position, the way a game stands after it was played: over when it ended
 * (the history can be stepped through, and the analysis opened from there), playable when it was left unfinished.
 */
export function reopenGame(game: Game, setup: GameSetup, color: Color): void {
  const previous = session.peek();
  if (previous) keepSession(previous);
  const unfinished = resumable.peek();
  if (unfinished) keepSaved(unfinished);
  previous?.dispose();
  engineSource.reset();
  clearSavedGame();
  resumable.value = undefined;
  pendingGame.value = undefined;
  if (setup.mode === 'engine') preloadEngine(setup.level, { retryFull: true });
  const next = new PlaySession(setup, {
    playerColor: color,
    moveSource: engineSource,
    game,
    reopened: true,
  });
  adopt(next);
  withTransition(() => {
    session.value = next;
  });
}

/** Same settings again; against the engine the sides are swapped. */
export function rematch(): void {
  const current = session.peek();
  if (!current) return;
  startGame(
    current.setup,
    current.setup.mode === 'engine' ? otherColor(current.playerColor) : current.playerColor,
  );
}

/** Carries on a game that was left unfinished (see `resumable`). */
export function resumeGame(saved: SavedGame): void {
  session.peek()?.dispose();
  engineSource.reset();
  resumable.value = undefined;
  if (saved.setup.mode === 'engine') preloadEngine(saved.setup.level, { retryFull: true });
  const next = new PlaySession(saved.setup, {
    playerColor: saved.playerColor,
    moveSource: engineSource,
    resume: saved,
  });
  withTransition(() => {
    session.value = next;
  });
}

export function leaveGame(): void {
  const previous = session.peek();
  if (previous) keepSession(previous);
  previous?.dispose();
  clearSavedGame();
  withTransition(() => {
    session.value = undefined;
  });
}

// A game in progress is kept after every move, so closing the page loses nothing; a finished game is dropped.
effect(() => {
  const current = session.value;
  if (!current) return;
  track(current.revision.value);
  if (current.over) {
    keepSession(current);
    clearSavedGame();
  } else if (current.game.cursor.ply > 0) saveGame(current.toSaved());
});
