import { Game } from '@chezz/core';
import { EnginePool, UciEngine } from '@chezz/engine';
import { NodeStockfishTransport } from '@chezz/engine/testing/node-transport';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzePosition } from '../src/analyzer';
import { MemoryEvalCache } from '../src/cache';
import { formatPv } from '../src/pv';
import { lineFromGame, reviewLine } from '../src/review';

const engines: UciEngine[] = [];
function stockfish(): UciEngine {
  const engine = new UciEngine(new NodeStockfishTransport());
  engines.push(engine);
  return engine;
}
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

const LIMITS = { nodes: 20_000 };

describe('analyzePosition with Stockfish', () => {
  it('reports a mate for Black as a negative score and ranks several lines', async () => {
    const engine = stockfish();
    // Black to move: …Rb1# is mate in one.
    const fen = '1r4k1/8/8/8/8/8/5PPP/6K1 b - - 0 1';
    const analysis = await analyzePosition(engine, { fen, multiPv: 3, limits: { depth: 12 } });
    expect(analysis.turn).toBe('black');
    expect(analysis.lines.length).toBeGreaterThanOrEqual(2);
    expect(analysis.lines[0]?.rank).toBe(1);
    expect(analysis.lines[0]?.score).toEqual({ kind: 'mate', value: -1 });
    expect(analysis.bestMove).toBe('b8b1');
    expect(analysis.lines.map((l) => l.rank)).toEqual(analysis.lines.map((_, i) => i + 1));
    expect(formatPv(fen, analysis.lines[0]?.pv ?? [])).toBe('1… Rb1#');
  }, 30_000);

  it('streams updates and can be stopped by aborting', async () => {
    const engine = stockfish();
    const controller = new AbortController();
    let updates = 0;
    const analysis = await analyzePosition(engine, {
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      limits: { infinite: true },
      signal: controller.signal,
      onUpdate: (snapshot) => {
        updates++;
        if (snapshot.depth >= 8) controller.abort();
      },
    });
    expect(updates).toBeGreaterThan(1);
    expect(analysis.stopped).toBe(true);
    expect(analysis.depth).toBeGreaterThanOrEqual(8);
    expect(analysis.bestMove).not.toBeNull();
  }, 30_000);

  it('supports a second search on the same engine with different line counts', async () => {
    const engine = stockfish();
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const three = await analyzePosition(engine, { fen, multiPv: 3, limits: { depth: 8 } });
    const one = await analyzePosition(engine, { fen, multiPv: 1, limits: { depth: 8 } });
    expect(three.lines).toHaveLength(3);
    expect(one.lines).toHaveLength(1);
  }, 30_000);
});

describe('reviewLine with Stockfish', () => {
  const scholar = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];

  it('finds the blunder in a short game and reuses stored evaluations', async () => {
    const pool = new EnginePool({ size: 2, create: stockfish });
    const game = Game.standard();
    for (const move of scholar) game.playUci(move);
    const line = lineFromGame(game);
    const cache = { store: new MemoryEvalCache(), engineId: 'Stockfish test' };
    const review = await reviewLine(pool, line, { limits: LIMITS, cache });

    expect(review.positions).toHaveLength(8);
    expect(review.positions[7]?.terminal).toBe('checkmate');
    const blunder = review.moves[5];
    expect(blunder).toMatchObject({ mover: 'black', san: 'Nf6', classification: 'blunder' });
    expect(blunder?.after.score.kind).toBe('mate');
    expect(blunder?.after.winPercent).toBe(100);
    expect(review.moves[6]?.san).toBe('Qxf7#');
    expect(review.summary.black.counts.blunder).toBeGreaterThanOrEqual(1);
    expect(review.summary.white.accuracy ?? 0).toBeGreaterThan(
      review.summary.black.accuracy ?? 100,
    );
    // Opening moves that are fine are not flagged as serious errors.
    expect(review.moves.slice(0, 4).every((m) => m.classification !== 'blunder')).toBe(true);

    const created = { count: 0 };
    const idle = new EnginePool({
      size: 1,
      create: () => {
        created.count++;
        return stockfish();
      },
    });
    const again = await reviewLine(idle, line, { limits: LIMITS, cache });
    expect(created.count).toBe(0);
    expect(again.moves).toEqual(review.moves);
  }, 60_000);
});
