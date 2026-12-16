import { DRAW_EVAL, type PositionEval } from '@chezz/analysis';
import { describe, expect, it } from 'vitest';
import { PersistentEvalCache, type EvalBackend } from './eval-cache';

const evaluation = (fen: string): PositionEval => ({
  fen,
  turn: 'white',
  depth: 12,
  eval: DRAW_EVAL,
  bestMove: 'e2e4',
  lines: [],
});

function backend() {
  const rows = new Map<string, PositionEval>();
  const log = { gets: 0, trims: [] as number[] };
  const store: EvalBackend = {
    get: (key) => {
      log.gets += 1;
      return Promise.resolve(rows.get(key));
    },
    put: (key, value) => {
      rows.set(key, value);
      return Promise.resolve();
    },
    trim: (max) => {
      log.trims.push(max);
      return Promise.resolve();
    },
  };
  return { rows, log, store };
}

describe('PersistentEvalCache', () => {
  it('reads what an earlier visit stored and then answers from memory', async () => {
    const { rows, log, store } = backend();
    rows.set('a', evaluation('a'));
    const cache = new PersistentEvalCache(() => Promise.resolve(store));
    expect(await cache.get('a')).toEqual(evaluation('a'));
    expect(await cache.get('a')).toEqual(evaluation('a'));
    expect(log.gets).toBe(1);
    expect(await cache.get('missing')).toBeUndefined();
  });

  it('writes through, so a new page finds the evaluation', async () => {
    const { store } = backend();
    await new PersistentEvalCache(() => Promise.resolve(store)).set('b', evaluation('b'));
    expect(await new PersistentEvalCache(() => Promise.resolve(store)).get('b')).toEqual(
      evaluation('b'),
    );
  });

  it('keeps the database to its size now and then, not after every write', async () => {
    const { log, store } = backend();
    const cache = new PersistentEvalCache(() => Promise.resolve(store), 50);
    for (let i = 0; i < 400; i++) await cache.set(`k${i}`, evaluation(`k${i}`));
    expect(log.trims).toEqual([50, 50]);
  });

  it('carries on in memory when the database cannot be opened or fails', async () => {
    const closed = new PersistentEvalCache(() => Promise.reject(new Error('blocked')));
    await closed.set('c', evaluation('c'));
    expect(await closed.get('c')).toEqual(evaluation('c'));
    expect(await closed.get('other')).toBeUndefined();

    const broken: EvalBackend = {
      get: () => Promise.reject(new Error('read')),
      put: () => Promise.reject(new Error('write')),
      trim: () => Promise.reject(new Error('trim')),
    };
    const cache = new PersistentEvalCache(() => Promise.resolve(broken));
    await cache.set('d', evaluation('d'));
    expect(await cache.get('d')).toEqual(evaluation('d'));
    expect(await cache.get('x')).toBeUndefined();
  });
});
