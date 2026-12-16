import { EngineFailureError } from './types';
import type { Engine } from './types';

export interface EnginePoolOptions {
  /** Maximum number of engines running at once. */
  size: number;
  /** Creates one engine. Called lazily, never more than `size` times concurrently alive. */
  create: () => Engine | Promise<Engine>;
  /** Runs once on every new engine (set Hash, Threads, ...). */
  configure?: (engine: Engine) => Promise<void>;
}

export interface MapOptions {
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

interface Waiter {
  resolve: (engine: Engine) => void;
  reject: (error: unknown) => void;
}

/** The reason an `AbortSignal` was aborted, always as an `Error`. */
function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException('The operation was aborted.', 'AbortError');
}

/**
 * A fixed-size set of single-thread engines for batch work such as reviewing a whole game. Engines are created on
 * demand, reused, and replaced if one fails. Needs no cross-origin isolation because each engine is single-threaded.
 */
export class EnginePool {
  private readonly idle: Engine[] = [];
  private readonly waiting: Waiter[] = [];
  private alive = 0;
  private disposed = false;

  constructor(private readonly options: EnginePoolOptions) {
    if (!Number.isInteger(options.size) || options.size < 1)
      throw new RangeError('Pool size must be at least 1.');
  }

  get size(): number {
    return this.options.size;
  }

  /** Runs `task` on a free engine, waiting for one if all are busy. */
  async run<T>(
    task: (engine: Engine, signal: AbortSignal | undefined) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const engine = await this.acquire(signal);
    try {
      const value = await task(engine, signal);
      this.release(engine);
      return value;
    } catch (error) {
      if (error instanceof EngineFailureError) this.discard(engine);
      else this.release(engine);
      throw error;
    }
  }

  /**
   * Runs `task` for every item with up to `size` engines, keeping the order of results. The first failure
   * aborts the remaining work and rejects.
   */
  async map<I, O>(
    items: readonly I[],
    task: (engine: Engine, item: I, index: number, signal: AbortSignal) => Promise<O>,
    { signal, onProgress }: MapOptions = {},
  ): Promise<O[]> {
    const inner = new AbortController();
    const forward = () => {
      inner.abort(signal?.reason);
    };
    if (signal?.aborted) forward();
    else signal?.addEventListener('abort', forward, { once: true });
    const results = new Array<O>(items.length);
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (!inner.signal.aborted) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await this.run(
          (engine) => task(engine, items[index] as I, index, inner.signal),
          inner.signal,
        );
        onProgress?.(++done, items.length);
      }
    };
    try {
      await Promise.all(
        Array.from({ length: Math.min(this.options.size, items.length) }, async () => {
          try {
            await worker();
          } catch (error) {
            inner.abort(error);
            throw error;
          }
        }),
      );
    } finally {
      signal?.removeEventListener('abort', forward);
    }
    if (signal?.aborted) throw abortError(signal);
    return results;
  }

  dispose(): void {
    this.disposed = true;
    for (const engine of this.idle.splice(0)) engine.dispose();
    for (const waiter of this.waiting.splice(0))
      waiter.reject(new Error('The engine pool was shut down.'));
  }

  private async acquire(signal?: AbortSignal): Promise<Engine> {
    if (this.disposed) throw new Error('The engine pool was shut down.');
    signal?.throwIfAborted();
    const free = this.idle.pop();
    if (free) return free;
    if (this.alive < this.options.size) {
      this.alive++;
      try {
        const engine = await this.options.create();
        await this.options.configure?.(engine);
        return engine;
      } catch (error) {
        this.alive--;
        this.wake();
        throw error;
      }
    }
    return new Promise<Engine>((resolve, reject) => {
      const waiter: Waiter = { resolve, reject };
      this.waiting.push(waiter);
      signal?.addEventListener(
        'abort',
        () => {
          const at = this.waiting.indexOf(waiter);
          if (at >= 0) this.waiting.splice(at, 1);
          reject(abortError(signal));
        },
        { once: true },
      );
    });
  }

  private release(engine: Engine): void {
    if (this.disposed) {
      engine.dispose();
      return;
    }
    const waiter = this.waiting.shift();
    if (waiter) waiter.resolve(engine);
    else this.idle.push(engine);
  }

  private discard(engine: Engine): void {
    engine.dispose();
    this.alive--;
    this.wake();
  }

  /** A slot opened up (an engine failed): let the next waiter create a replacement. */
  private wake(): void {
    const waiter = this.waiting.shift();
    if (!waiter) return;
    this.acquire().then(waiter.resolve, waiter.reject);
  }
}

/** How many single-thread engines to run for a batch job on this device. */
export function recommendedPoolSize(hardwareConcurrency: number, maxSize = 4): number {
  const cores = Number.isFinite(hardwareConcurrency) ? Math.floor(hardwareConcurrency) : 2;
  return Math.max(1, Math.min(maxSize, cores - 1));
}
