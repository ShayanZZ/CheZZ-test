import { describe, expect, it } from 'vitest';
import { MemoryEvalCache, evalCacheKey, fenKey } from './cache';
import type { PositionEval } from './types';
import { evalPoint } from './eval';

const entry = (fen: string): PositionEval => ({
  fen,
  turn: 'white',
  depth: 10,
  eval: evalPoint({ kind: 'cp', value: 0 }),
  bestMove: 'e2e4',
  lines: [],
});

describe('evalCacheKey', () => {
  const parts = {
    engineId: 'Stockfish 19',
    multiPv: 2,
    limits: { nodes: 1000 },
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  };

  it('ignores the move counters of the FEN', () => {
    const later = { ...parts, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 4 3' };
    expect(evalCacheKey(later)).toBe(evalCacheKey(parts));
    expect(fenKey(parts.fen)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  });

  it('separates engines, line counts and limits', () => {
    const key = evalCacheKey(parts);
    expect(evalCacheKey({ ...parts, engineId: 'Other' })).not.toBe(key);
    expect(evalCacheKey({ ...parts, multiPv: 1 })).not.toBe(key);
    expect(evalCacheKey({ ...parts, limits: { nodes: 2000 } })).not.toBe(key);
    expect(evalCacheKey({ ...parts, limits: { depth: 1000 } })).not.toBe(key);
  });
});

describe('MemoryEvalCache', () => {
  it('stores and returns values', async () => {
    const cache = new MemoryEvalCache();
    await cache.set('a', entry('x'));
    expect((await cache.get('a'))?.fen).toBe('x');
    expect(await cache.get('missing')).toBeUndefined();
  });

  it('drops the least recently used entry beyond its capacity', async () => {
    const cache = new MemoryEvalCache(2);
    await cache.set('a', entry('a'));
    await cache.set('b', entry('b'));
    await cache.get('a');
    await cache.set('c', entry('c'));
    expect(cache.size).toBe(2);
    expect(await cache.get('b')).toBeUndefined();
    expect(await cache.get('a')).toBeDefined();
    expect(await cache.get('c')).toBeDefined();
  });
});
