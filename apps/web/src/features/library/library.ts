import { signal } from '@preact/signals';
import type { LibraryGame, StoredReview } from './entry';
import { localOutbox, type Outbox } from './outbox';
import { MemoryGameStore, openGameStore, type GameStore } from './storage';

export interface AddResult {
  added: LibraryGame[];
  /** Games that were already in the library (same moves and players) and were not added again. */
  duplicates: number;
}

/** The saved games: kept in a signal for the screens and written through to a `GameStore`. */
export class GameLibrary {
  readonly games = signal<readonly LibraryGame[]>([]);
  readonly status = signal<'idle' | 'loading' | 'ready'>('idle');
  /** `memory` when the browser gave no database; the library then says its games are lost on closing. */
  readonly storeKind = signal<GameStore['kind'] | undefined>(undefined);
  /** The last problem writing to the store, in words; cleared by the next successful write. */
  readonly problem = signal<string | undefined>(undefined);

  private store: GameStore | undefined;
  private loading: Promise<void> | undefined;
  /** Writes happen one after the other, in the order the person made the changes. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly open: (onFallback: (reason: string) => void) => Promise<GameStore>,
    private readonly outbox?: Outbox,
  ) {}

  /** Opens the store and reads the games, once. Safe to call from several places. */
  load(): Promise<void> {
    this.loading ??= (async () => {
      this.status.value = 'loading';
      const store = await this.open((reason) => {
        this.problem.value = reason;
      });
      this.store = store;
      this.storeKind.value = store.kind;
      try {
        const stored = await store.all();
        // Games added while the store was opening are already in the signal: keep them.
        const known = new Set(this.games.value.map((game) => game.id));
        this.games.value = [...this.games.value, ...stored.filter((game) => !known.has(game.id))];
        this.deliver(new Set(stored.map((game) => game.id)));
      } catch (error) {
        this.problem.value = describe(error);
      }
      this.status.value = 'ready';
    })();
    return this.loading;
  }

  /** Adds games. With `skipDuplicates`, a game whose `key` is already present is left out. */
  add(games: readonly LibraryGame[], skipDuplicates = false): AddResult {
    const keys = new Set(this.games.value.map((game) => game.key));
    const added: LibraryGame[] = [];
    let duplicates = 0;
    for (const game of games) {
      if (skipDuplicates && keys.has(game.key)) {
        duplicates += 1;
        continue;
      }
      keys.add(game.key);
      added.push(game);
    }
    if (added.length > 0) {
      this.games.value = [...this.games.value, ...added];
      this.put(added);
    }
    return { added, duplicates };
  }

  /** `add` for a game just played, which exists nowhere else: it survives a reload that comes before the write. */
  keep(game: LibraryGame): void {
    this.outbox?.add([game]);
    this.add([game]);
  }

  /** Removes games and returns them, so the caller can offer to put them back. */
  remove(ids: readonly string[]): LibraryGame[] {
    const wanted = new Set(ids);
    const removed = this.games.value.filter((game) => wanted.has(game.id));
    if (removed.length === 0) return [];
    this.games.value = this.games.value.filter((game) => !wanted.has(game.id));
    this.outbox?.remove(ids);
    this.write((store) => store.remove(removed.map((game) => game.id)));
    return removed;
  }

  restore(games: readonly LibraryGame[]): void {
    const present = new Set(this.games.value.map((game) => game.id));
    const back = games.filter((game) => !present.has(game.id));
    if (back.length === 0) return;
    this.games.value = [...this.games.value, ...back];
    this.outbox?.add(back);
    this.put(back);
  }

  /** The game with this `key`, if the library has it. */
  byKey(key: string): LibraryGame | undefined {
    return this.games.value.find((game) => game.key === key);
  }

  /** Keeps a finished review with its game. `false` when the game is not (or no longer) in the library. */
  attachReview(id: string, review: StoredReview): boolean {
    const game = this.games.value.find((candidate) => candidate.id === id);
    if (!game) return false;
    const updated: LibraryGame = { ...game, review };
    this.games.value = this.games.value.map((candidate) =>
      candidate.id === id ? updated : candidate,
    );
    this.write((store) => store.put([updated]));
    return true;
  }

  /** Resolves when everything written so far has reached the store (used by the tests). */
  flush(): Promise<void> {
    return this.queue;
  }

  private put(games: readonly LibraryGame[]): void {
    this.write(async (store) => {
      await store.put(games);
      this.outbox?.remove(games.map((game) => game.id));
    });
  }

  /** Writes what an earlier page noted but did not get into the database. */
  private deliver(stored: ReadonlySet<string>): void {
    const waiting = this.outbox?.read() ?? [];
    this.outbox?.remove(waiting.filter((game) => stored.has(game.id)).map((game) => game.id));
    const shown = new Set(this.games.value.map((game) => game.id));
    const missing = waiting.filter((game) => !stored.has(game.id) && !shown.has(game.id));
    if (missing.length === 0) return;
    this.games.value = [...this.games.value, ...missing];
    this.put(missing);
  }

  private write(job: (store: GameStore) => Promise<void>): void {
    this.queue = this.queue.then(async () => {
      try {
        // A game finished before the store opened is written as soon as it is there.
        await this.load();
        if (!this.store) return;
        await job(this.store);
        this.problem.value = undefined;
      } catch (error) {
        this.problem.value = describe(error);
      }
    });
  }
}

const describe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The library of this page. */
export const library = new GameLibrary(openGameStore, localOutbox());

export const memoryLibrary = (): GameLibrary =>
  new GameLibrary(() => Promise.resolve(new MemoryGameStore()));
