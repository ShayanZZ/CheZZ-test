import { describe, expect, it, vi } from 'vitest';
import { EnginePool, recommendedPoolSize } from './pool';
import { EngineFailureError } from './types';
import type { Engine } from './types';

let nextId = 0;
const fakeEngine = (): Engine & { id: number; disposed: boolean } => {
  const engine = {
    id: nextId++,
    disposed: false,
    ready: Promise.resolve({ name: 'fake', options: new Map() }),
    setOptions: () => Promise.resolve(),
    newGame: () => Promise.resolve(),
    search: () => {
      throw new Error('unused');
    },
    stop: () => undefined,
    dispose() {
      engine.disposed = true;
    },
  };
  return engine;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('EnginePool', () => {
  it('rejects an invalid size', () => {
    expect(() => new EnginePool({ size: 0, create: fakeEngine })).toThrow(RangeError);
  });

  it('never runs more tasks than its size, reuses engines and keeps result order', async () => {
    const create = vi.fn(fakeEngine);
    const pool = new EnginePool({ size: 2, create });
    let running = 0;
    let peak = 0;
    const out = await pool.map([30, 5, 20, 1, 10], async (_engine, ms) => {
      running++;
      peak = Math.max(peak, running);
      await sleep(ms);
      running--;
      return ms * 2;
    });
    expect(out).toEqual([60, 10, 40, 2, 20]);
    expect(peak).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('runs configure on each new engine and reports progress', async () => {
    const configure = vi.fn(() => Promise.resolve());
    const pool = new EnginePool({ size: 3, create: fakeEngine, configure });
    const progress: number[] = [];
    await pool.map([1, 2, 3, 4], (_e, n) => Promise.resolve(n), {
      onProgress: (done) => progress.push(done),
    });
    expect(configure.mock.calls.length).toBeLessThanOrEqual(3);
    expect(progress).toEqual([1, 2, 3, 4]);
  });

  it('replaces an engine that fails and keeps serving', async () => {
    const created: ReturnType<typeof fakeEngine>[] = [];
    const pool = new EnginePool({
      size: 1,
      create: () => (created.push(fakeEngine()), created.at(-1)!),
    });
    await expect(
      pool.run(() => Promise.reject(new EngineFailureError('boom'))),
    ).rejects.toBeInstanceOf(EngineFailureError);
    expect(created[0]?.disposed).toBe(true);
    await expect(pool.run((engine) => Promise.resolve(engine))).resolves.toBe(created[1]);
    expect(created).toHaveLength(2);
  });

  it('a failure in map aborts the rest and rejects with the first error', async () => {
    const pool = new EnginePool({ size: 2, create: fakeEngine });
    const started: number[] = [];
    await expect(
      pool.map([1, 2, 3, 4, 5, 6], async (_e, n) => {
        started.push(n);
        await sleep(5);
        if (n === 2) throw new Error('bad item');
        return n;
      }),
    ).rejects.toThrow('bad item');
    expect(started.length).toBeLessThan(6);
  });

  it('honours an abort signal while waiting and while mapping', async () => {
    const pool = new EnginePool({ size: 1, create: fakeEngine });
    const controller = new AbortController();
    const busy = pool.run(() => sleep(30));
    const waiting = pool.run(() => Promise.resolve('never'), controller.signal);
    controller.abort(new Error('cancelled'));
    await expect(waiting).rejects.toThrow('cancelled');
    await busy;
    await expect(
      pool.map([1, 2], () => Promise.resolve(1), { signal: AbortSignal.abort(new Error('stop')) }),
    ).rejects.toThrow('stop');
  });

  it('dispose shuts down idle engines and rejects new work', async () => {
    const created: ReturnType<typeof fakeEngine>[] = [];
    const pool = new EnginePool({
      size: 2,
      create: () => (created.push(fakeEngine()), created.at(-1)!),
    });
    await pool.run(() => Promise.resolve());
    pool.dispose();
    expect(created.every((e) => e.disposed)).toBe(true);
    await expect(pool.run(() => Promise.resolve())).rejects.toThrow('shut down');
  });
});

describe('recommendedPoolSize', () => {
  it('leaves one core free and stays between 1 and the cap', () => {
    expect(recommendedPoolSize(1)).toBe(1);
    expect(recommendedPoolSize(2)).toBe(1);
    expect(recommendedPoolSize(3)).toBe(2);
    expect(recommendedPoolSize(6)).toBe(4);
    expect(recommendedPoolSize(64)).toBe(4);
    expect(recommendedPoolSize(Number.NaN)).toBe(1);
  });
});
