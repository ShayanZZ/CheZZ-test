import { MemoryEvalCache, type EvalCache, type PositionEval } from '@chezz/analysis';
import { openDB, type DBSchema } from 'idb';

/** Where evaluations are kept between visits. Every method may reject; the cache then carries on in memory. */
export interface EvalBackend {
  get(key: string): Promise<PositionEval | undefined>;
  put(key: string, value: PositionEval): Promise<void>;
  /** Removes the oldest evaluations until at most `max` are left. */
  trim(max: number): Promise<void>;
}

/** Evaluations kept on the device (each is about a kilobyte): enough for a few hundred reviewed games. */
const MAX_STORED = 12_000;
/** The size is checked after this many writes, not after every one. */
const TRIM_EVERY = 200;

/**
 * The evaluation cache of the whole app. Reviews, the library's review queue and the analysis board share it, so a
 * game reviewed once is rated again at once and a stopped review continues where it ended, also after the page was
 * closed. A small cache in memory sits in front of the database. A database that cannot be opened (a private window,
 * blocked storage) only means the evaluations last until the page is closed.
 */
export class PersistentEvalCache implements EvalCache {
  private readonly memory = new MemoryEvalCache(2000);
  private backend: Promise<EvalBackend | undefined> | undefined;
  private writes = 0;

  constructor(
    private readonly open: () => Promise<EvalBackend>,
    private readonly max = MAX_STORED,
  ) {}

  private store(): Promise<EvalBackend | undefined> {
    this.backend ??= this.open().catch(() => undefined);
    return this.backend;
  }

  async get(key: string): Promise<PositionEval | undefined> {
    const known = await this.memory.get(key);
    if (known) return known;
    try {
      const stored = await (await this.store())?.get(key);
      if (stored) await this.memory.set(key, stored);
      return stored;
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: PositionEval): Promise<void> {
    await this.memory.set(key, value);
    try {
      const store = await this.store();
      if (!store) return;
      await store.put(key, value);
      this.writes += 1;
      if (this.writes % TRIM_EVERY === 0) await store.trim(this.max);
    } catch {
      // The evaluation stays in memory; a review never fails because it could not be saved.
    }
  }
}

interface EvalSchema extends DBSchema {
  evals: { key: string; value: { value: PositionEval; at: number }; indexes: { at: number } };
}

/** The browser's IndexedDB; rejects when it cannot be opened. */
export async function openIndexedDbEvals(): Promise<EvalBackend> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available.');
  const db = await openDB<EvalSchema>('chezz-evals', 1, {
    upgrade(upgrade) {
      upgrade.createObjectStore('evals').createIndex('at', 'at');
    },
  });
  return {
    async get(key) {
      return (await db.get('evals', key))?.value;
    },
    async put(key, value) {
      await db.put('evals', { value, at: Date.now() }, key);
    },
    async trim(max) {
      let surplus = (await db.count('evals')) - max;
      if (surplus <= 0) return;
      const tx = db.transaction('evals', 'readwrite');
      let cursor = await tx.store.index('at').openCursor();
      while (cursor && surplus > 0) {
        await cursor.delete();
        surplus -= 1;
        cursor = await cursor.continue();
      }
      await tx.done;
    },
  };
}

/** The cache the app uses. */
export const evalCache = new PersistentEvalCache(openIndexedDbEvals);
