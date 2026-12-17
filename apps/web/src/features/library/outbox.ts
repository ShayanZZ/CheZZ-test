import type { LibraryGame } from './entry';

/**
 * Games on their way to the database. The database write takes a moment and a reload or a closed tab cancels it, so a
 * game that exists nowhere else is noted here at once and struck off when the database has it.
 */
export interface Outbox {
  read(): LibraryGame[];
  add(games: readonly LibraryGame[]): void;
  remove(ids: readonly string[]): void;
}

const KEY = 'chezz.library.outbox';

const isGame = (value: unknown): value is LibraryGame => {
  const game = value as Partial<LibraryGame> | null;
  return (
    typeof game?.id === 'string' && typeof game.pgn === 'string' && typeof game.key === 'string'
  );
};

export const localOutbox = (
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = () => localStorage,
): Outbox => {
  const read = (): LibraryGame[] => {
    try {
      const parsed: unknown = JSON.parse(storage().getItem(KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter(isGame) : [];
    } catch {
      return [];
    }
  };
  const write = (games: LibraryGame[]): void => {
    try {
      if (games.length > 0) storage().setItem(KEY, JSON.stringify(games));
      else storage().removeItem(KEY);
    } catch {
      // Storage is full or blocked: the database write is still on its way.
    }
  };
  return {
    read,
    add(games) {
      const ids = new Set(games.map((game) => game.id));
      write([...read().filter((game) => !ids.has(game.id)), ...games]);
    },
    remove(ids) {
      const gone = new Set(ids);
      const waiting = read();
      const left = waiting.filter((game) => !gone.has(game.id));
      if (left.length !== waiting.length) write(left);
    },
  };
};
