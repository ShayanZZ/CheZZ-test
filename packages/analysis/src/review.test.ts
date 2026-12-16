import { Game } from '@chezz/core';
import { EnginePool } from '@chezz/engine';
import { describe, expect, it } from 'vitest';
import { MemoryEvalCache } from './cache';
import { DEFAULT_THRESHOLDS } from './classify';
import type { ReviewPosition } from './review';
import { CacheMiss, REVIEW_PRESETS, lineFromGame, rerate, reviewLine } from './review';
import { MaterialEngine } from './testing/material-engine';

function material(size = 2) {
  const engines: MaterialEngine[] = [];
  const pool = new EnginePool({
    size,
    create: () => {
      const engine = new MaterialEngine();
      engines.push(engine);
      return engine;
    },
  });
  const searched = () => engines.flatMap((engine) => engine.searched);
  return { pool, engines, searched };
}

function gameOf(...uci: string[]): Game {
  const game = Game.standard();
  for (const move of uci) {
    if (!game.playUci(move)) throw new Error(`illegal test move ${move}`);
  }
  return game;
}

const SCHOLAR = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];

describe('lineFromGame', () => {
  it('lists the start and every main-line move with its position', () => {
    const game = gameOf('e2e4', 'e7e5');
    const line = lineFromGame(game);
    expect(line.map((p) => p.uci)).toEqual([undefined, 'e2e4', 'e7e5']);
    expect(line.map((p) => p.san)).toEqual([undefined, 'e4', 'e5']);
    expect(line[0]?.fen).toBe(game.tree.root.fen);
    expect(line[2]?.fen).toBe(game.cursor.fen);
  });

  it('can follow a variation up to a chosen node', () => {
    const game = gameOf('e2e4', 'e7e5');
    game.back();
    game.playUci('c7c5');
    const variation = game.cursor;
    game.toStart();
    expect(lineFromGame(game, variation).map((p) => p.uci)).toEqual([undefined, 'e2e4', 'c7c5']);
    expect(lineFromGame(game).map((p) => p.uci)).toEqual([undefined, 'e2e4', 'e7e5']);
  });
});

describe('reviewLine', () => {
  it('finds the blunder that allows mate and rates the mating move best', async () => {
    const { pool, searched } = material();
    const line = lineFromGame(gameOf(...SCHOLAR));
    const review = await reviewLine(pool, line);
    expect(review.positions).toHaveLength(8);
    expect(review.moves).toHaveLength(7);
    // 3…Nf6 (ply 6) walks into Qxf7#.
    expect(review.moves[5]).toMatchObject({
      mover: 'black',
      san: 'Nf6',
      classification: 'blunder',
    });
    expect(review.moves[5]?.winLoss).toBeGreaterThan(40);
    expect(review.moves[6]).toMatchObject({
      mover: 'white',
      san: 'Qxf7#',
      classification: 'best',
      winLoss: 0,
    });
    // The final position is over: it is rated without asking the engine.
    expect(review.positions[7]?.terminal).toBe('checkmate');
    expect(review.positions[7]?.eval.winPercent).toBe(100);
    expect(searched()).toHaveLength(7);
    expect(review.summary.black.counts.blunder).toBe(1);
    expect(review.summary.white.accuracy ?? 0).toBeGreaterThan(
      review.summary.black.accuracy ?? 100,
    );
  });

  it('gives every position White’s view and keeps the best move for the side to move', async () => {
    const { pool } = material();
    const review = await reviewLine(pool, lineFromGame(gameOf('e2e4', 'e7e5')));
    expect(review.positions.map((p) => p.turn)).toEqual(['white', 'black', 'white']);
    for (const position of review.positions) {
      expect(position.eval.winPercent).toBeGreaterThan(0);
      expect(position.bestMove).not.toBeNull();
    }
  });

  it('searches a repeated position only once', async () => {
    const { pool, searched } = material(1);
    const line = lineFromGame(gameOf('g1f3', 'g8f6', 'f3g1', 'f6g8'));
    const review = await reviewLine(pool, line);
    expect(review.positions).toHaveLength(5);
    expect(searched()).toHaveLength(4);
    expect(review.positions[4]?.fen).toBe(line[4]?.fen);
    expect(review.positions[4]?.eval).toEqual(review.positions[0]?.eval);
  });

  it('does not call a mate in one great: the position was already won', async () => {
    const { pool } = material();
    const review = await reviewLine(pool, lineFromGame(gameOf(...SCHOLAR)));
    expect(review.moves[6]?.classification).toBe('best');
  });

  it('recognises a great move: the only one that does not lose material', async () => {
    const { pool } = material();
    const line: ReviewPosition[] = [
      { fen: 'k7/8/8/3q4/8/8/3R4/K7 w - - 0 1' },
      { fen: 'k7/8/8/3R4/8/8/8/K7 b - - 0 1', uci: 'd2d5', san: 'Rxd5' },
    ];
    const review = await reviewLine(pool, line);
    expect(review.moves[0]?.classification).toBe('great');
  });

  it('does not rate a forced move or count it in the accuracy', async () => {
    const { pool } = material();
    const line: ReviewPosition[] = [
      { fen: '7k/8/8/8/8/3n4/8/K6r w - - 0 1' },
      { fen: '7k/8/8/8/8/3n4/K7/7r b - - 1 1', uci: 'a1a2', san: 'Ka2' },
    ];
    const review = await reviewLine(pool, line);
    expect(review.moves[0]?.classification).toBe('forced');
    expect(review.summary.white.moves).toBe(1);
    expect(review.summary.white.accuracy).toBeNull();
  });

  it('reports progress up to the total and each position once', async () => {
    const { pool } = material();
    const progress: [number, number][] = [];
    const seen: number[] = [];
    await reviewLine(pool, lineFromGame(gameOf(...SCHOLAR)), {
      onProgress: (done, total) => progress.push([done, total]),
      onPosition: (index) => seen.push(index),
    });
    expect(progress.at(-1)).toEqual([8, 8]);
    expect(progress.every(([done, total]) => done <= total)).toBe(true);
    expect(progress.map(([done]) => done)).toEqual(
      [...progress.map(([done]) => done)].sort((a, b) => a - b),
    );
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('uses the stored evaluations of an earlier review and needs no engine for them', async () => {
    const store = new MemoryEvalCache();
    const cache = { store, engineId: 'MaterialFish' };
    const line = lineFromGame(gameOf(...SCHOLAR));
    const first = material();
    const one = await reviewLine(first.pool, line, { cache });
    expect(first.searched()).toHaveLength(7);
    const second = material();
    const two = await reviewLine(second.pool, line, { cache });
    expect(second.engines).toHaveLength(0);
    expect(two.moves).toEqual(one.moves);
    expect(two.positions).toEqual(one.positions);
  });

  it('rates from the cache alone when asked to, and rejects before searching when a position is missing', async () => {
    const store = new MemoryEvalCache();
    const cache = { store, engineId: 'MaterialFish' };
    const line = lineFromGame(gameOf(...SCHOLAR));
    const empty = material();
    await expect(reviewLine(empty.pool, line, { cache, cacheOnly: true })).rejects.toBeInstanceOf(
      CacheMiss,
    );
    expect(empty.engines).toHaveLength(0);
    const first = material();
    const one = await reviewLine(first.pool, line, { cache });
    const again = material();
    const two = await reviewLine(again.pool, line, { cache, cacheOnly: true });
    expect(again.engines).toHaveLength(0);
    expect(two.moves).toEqual(one.moves);
  });

  it('keeps separate results per engine and per effort', async () => {
    const store = new MemoryEvalCache();
    const line = lineFromGame(gameOf('e2e4'));
    await reviewLine(material().pool, line, { cache: { store, engineId: 'A' } });
    const other = material();
    await reviewLine(other.pool, line, { cache: { store, engineId: 'B' } });
    expect(other.searched()).toHaveLength(2);
    const deeper = material();
    await reviewLine(deeper.pool, line, {
      cache: { store, engineId: 'A' },
      limits: REVIEW_PRESETS.deep,
    });
    expect(deeper.searched()).toHaveLength(2);
  });

  it('resumes from the cache after an engine failure', async () => {
    const store = new MemoryEvalCache();
    const cache = { store, engineId: 'MaterialFish' };
    const line = lineFromGame(gameOf(...SCHOLAR));
    const flaky = new EnginePool({
      size: 1,
      create: () => {
        const engine = new MaterialEngine();
        const search = engine.search.bind(engine);
        engine.search = (request) => {
          if (engine.searched.length >= 3) throw new Error('engine crashed');
          return search(request);
        };
        return engine;
      },
    });
    await expect(reviewLine(flaky, line, { cache })).rejects.toThrow('engine crashed');
    expect(store.size).toBe(3);
    const retry = material(1);
    const review = await reviewLine(retry.pool, line, { cache });
    expect(retry.searched()).toHaveLength(4);
    expect(review.moves).toHaveLength(7);
  });

  it('rejects when aborted', async () => {
    const { pool } = material(1);
    const line = lineFromGame(gameOf(...SCHOLAR));
    const before = new AbortController();
    before.abort();
    await expect(reviewLine(pool, line, { signal: before.signal })).rejects.toThrow();
    const during = new AbortController();
    await expect(
      reviewLine(pool, line, {
        signal: during.signal,
        onPosition: () => {
          during.abort();
        },
      }),
    ).rejects.toThrow();
  });

  it('refuses input it cannot review', async () => {
    const { pool } = material();
    await expect(reviewLine(pool, [])).rejects.toThrow(RangeError);
    const start = lineFromGame(Game.standard())[0];
    if (!start) throw new Error('no start');
    await expect(reviewLine(pool, [start, start])).rejects.toThrow(TypeError);
    await expect(reviewLine(pool, [{ fen: 'garbage' }])).rejects.toThrow('not valid');
  });
});

describe('rerate', () => {
  it('gives the same ratings with the same thresholds and needs no engine', async () => {
    const { pool } = material();
    const review = await reviewLine(pool, lineFromGame(gameOf(...SCHOLAR)));
    const again = rerate(review, DEFAULT_THRESHOLDS);
    expect(again.moves.map((move) => move.classification)).toEqual(
      review.moves.map((move) => move.classification),
    );
    expect(again.summary).toEqual(review.summary);
    expect(again.positions).toBe(review.positions);
  });

  it('rates the same losses more strictly with lower thresholds and more leniently with higher ones', async () => {
    const { pool } = material();
    const review = await reviewLine(pool, lineFromGame(gameOf(...SCHOLAR)));
    const rank = (r: typeof review) =>
      r.moves.filter((move) => ['inaccuracy', 'mistake', 'blunder'].includes(move.classification))
        .length;
    const strict = rerate(review, {
      ...DEFAULT_THRESHOLDS,
      excellentBelow: 0.1,
      goodBelow: 0.2,
      inaccuracyBelow: 0.3,
      mistakeBelow: 0.4,
    });
    const lenient = rerate(review, {
      ...DEFAULT_THRESHOLDS,
      excellentBelow: 40,
      goodBelow: 50,
      inaccuracyBelow: 60,
      mistakeBelow: 70,
    });
    expect(rank(strict)).toBeGreaterThanOrEqual(rank(review));
    expect(rank(lenient)).toBeLessThanOrEqual(rank(review));
    // The losses themselves do not depend on the thresholds.
    expect(strict.moves.map((move) => move.winLoss)).toEqual(
      review.moves.map((move) => move.winLoss),
    );
  });
});
