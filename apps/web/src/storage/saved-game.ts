import type { ClockSnapshot, Color } from '@chezz/core';
import { signal } from '@preact/signals';
import type { GameSetup } from '../features/play/setup';
import { readSetup } from './settings';

/** Bump when the stored shape changes. */
const SAVED_VERSION = 1;
const STORAGE_KEY = 'chezz.game';

/** A game in progress, as much as is needed to carry on where the person stopped. */
export interface SavedGame {
  setup: GameSetup;
  playerColor: Color;
  /** The starting position, when the game did not begin from the standard one (an imported position). */
  fen?: string;
  /** Moves of the game in UCI, from the starting position. */
  moves: string[];
  /** Clock after each ply, starting with the position before the first move (empty without a clock). */
  clocks: ClockSnapshot[];
  /** The board was turned for the player at the other side. */
  flipped: boolean;
  savedAt: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isColor = (value: unknown): value is Color => value === 'white' || value === 'black';

function readClock(raw: unknown): ClockSnapshot | undefined {
  if (!isRecord(raw) || typeof raw.white !== 'number' || typeof raw.black !== 'number')
    return undefined;
  return {
    white: raw.white,
    black: raw.black,
    active: isColor(raw.active) ? raw.active : undefined,
  };
}

/** Reads a stored game; anything damaged or from another version is ignored. Never throws. */
export function readSavedGame(text: string | null | undefined): SavedGame | undefined {
  try {
    if (!text) return undefined;
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || parsed.version !== SAVED_VERSION || !isRecord(parsed.game))
      return undefined;
    const game = parsed.game;
    if (!Array.isArray(game.moves) || game.moves.length === 0) return undefined;
    if (!game.moves.every((move): move is string => typeof move === 'string')) return undefined;
    if (!isColor(game.playerColor)) return undefined;
    const read = Array.isArray(game.clocks) ? game.clocks.map(readClock) : [];
    const clocks = read.filter((clock): clock is ClockSnapshot => clock !== undefined);
    return {
      setup: readSetup(game.setup),
      playerColor: game.playerColor,
      ...(typeof game.fen === 'string' ? { fen: game.fen } : {}),
      moves: game.moves,
      clocks: clocks.length === read.length ? clocks : [],
      flipped: game.flipped === true,
      savedAt: typeof game.savedAt === 'number' ? game.savedAt : 0,
    };
  } catch {
    return undefined;
  }
}

const browserStore = (): Store | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

export function saveGameTo(store: Store | undefined, game: SavedGame): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify({ version: SAVED_VERSION, game }));
  } catch {
    // Storage can be full or blocked; the game then cannot be continued after closing.
  }
}

export function clearSavedGameIn(store: Store | undefined): void {
  try {
    store?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to remove.
  }
}

export const saveGame = (game: SavedGame): void => {
  saveGameTo(browserStore(), game);
};
export const clearSavedGame = (): void => {
  clearSavedGameIn(browserStore());
};

/** The unfinished game found when the app opened, until the person continues it or starts another. */
export const resumable = signal<SavedGame | undefined>(
  readSavedGame(browserStore()?.getItem(STORAGE_KEY)),
);
