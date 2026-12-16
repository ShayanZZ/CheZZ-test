import type { SearchLimits } from '@chezz/engine';
import type { PositionEval } from './types';

/**
 * Where finished evaluations are kept so a review can be resumed or repeated for free. The app plugs in an
 * IndexedDB implementation with the game library (milestone M4); `MemoryEvalCache` serves tests and one session.
 * Values are plain data, so any store that can hold JSON works.
 */
export interface EvalCache {
  get(key: string): Promise<PositionEval | undefined>;
  set(key: string, value: PositionEval): Promise<void>;
}

/** The first four FEN fields (placement, side, castling, en passant): what decides the best move. */
export const fenKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

export interface CacheKeyParts {
  /** Identifies the engine and build, for example `Stockfish 19 (lite)`. Another engine means another key. */
  engineId: string;
  multiPv: number;
  limits: SearchLimits;
  fen: string;
}

/** Key of one evaluation: engine, line count, search limits and position (move counters are ignored). */
export function evalCacheKey({ engineId, multiPv, limits, fen }: CacheKeyParts): string {
  const limit = [limits.nodes, limits.depth, limits.moveTimeMs, limits.infinite ? 'inf' : '']
    .map((value) => value ?? '')
    .join('/');
  return `${engineId}|pv${multiPv}|${limit}|${fenKey(fen)}`;
}

/** A least-recently-used cache in memory. */
export class MemoryEvalCache implements EvalCache {
  private readonly entries = new Map<string, PositionEval>();

  constructor(private readonly maxEntries = 5000) {}

  get size(): number {
    return this.entries.size;
  }

  get(key: string): Promise<PositionEval | undefined> {
    const value = this.entries.get(key);
    if (value) {
      this.entries.delete(key);
      this.entries.set(key, value);
    }
    return Promise.resolve(value);
  }

  set(key: string, value: PositionEval): Promise<void> {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
    return Promise.resolve();
  }
}
