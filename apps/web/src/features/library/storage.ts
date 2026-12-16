import { openDB, type DBSchema } from 'idb';
import type { LibraryGame } from './entry';

/** Where the library's games are kept. */
export interface GameStore {
  /** `memory` means the browser would not give the app a database: games last until the page is closed. */
  readonly kind: 'indexeddb' | 'memory';
  all(): Promise<LibraryGame[]>;
  put(games: readonly LibraryGame[]): Promise<void>;
  remove(ids: readonly string[]): Promise<void>;
}

/** Keeps games in memory; used by the tests and when IndexedDB is not available. */
export class MemoryGameStore implements GameStore {
  readonly kind = 'memory';
  private readonly games = new Map<string, LibraryGame>();

  all(): Promise<LibraryGame[]> {
    return Promise.resolve([...this.games.values()]);
  }

  put(games: readonly LibraryGame[]): Promise<void> {
    for (const game of games) this.games.set(game.id, game);
    return Promise.resolve();
  }

  remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) this.games.delete(id);
    return Promise.resolve();
  }
}

interface LibrarySchema extends DBSchema {
  games: { key: string; value: LibraryGame; indexes: { playedAt: number } };
}

const DB_NAME = 'chezz-library';
const DB_VERSION = 1;

/** The browser's IndexedDB. Rejects when it cannot be opened (private windows of some browsers, blocked storage). */
export async function openIndexedDbStore(): Promise<GameStore> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available.');
  const db = await openDB<LibrarySchema>(DB_NAME, DB_VERSION, {
    upgrade(upgrade) {
      upgrade.createObjectStore('games', { keyPath: 'id' }).createIndex('playedAt', 'playedAt');
    },
  });
  return {
    kind: 'indexeddb',
    all: () => db.getAll('games'),
    async put(games) {
      const tx = db.transaction('games', 'readwrite');
      await Promise.all([...games.map((game) => tx.store.put(game)), tx.done]);
    },
    async remove(ids) {
      const tx = db.transaction('games', 'readwrite');
      await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    },
  };
}

/** The best store the browser allows. A failure is reported through `onFallback`, never swallowed. */
export async function openGameStore(onFallback?: (reason: string) => void): Promise<GameStore> {
  try {
    return await openIndexedDbStore();
  } catch (error) {
    onFallback?.(error instanceof Error ? error.message : String(error));
    return new MemoryGameStore();
  }
}
