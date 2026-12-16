import { describe, expect, it } from 'vitest';
import { analyzePosition, turnOfFen } from './analyzer';
import { MaterialEngine } from './testing/material-engine';
import type { PositionAnalysis } from './types';
import type { Engine, InfoLine, Search, SearchRequest } from '@chezz/engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

/** An engine that plays back a fixed list of info lines, then finishes. */
class ScriptedEngine extends MaterialEngine {
  constructor(
    private readonly script: InfoLine[],
    private readonly best: string | null = 'e7e5',
  ) {
    super();
  }

  override search(request: SearchRequest): Search {
    const result = new Promise<{ bestMove: string | null; lines: InfoLine[]; stopped: boolean }>(
      (resolve) => {
        queueMicrotask(() => {
          for (const info of this.script) request.onInfo?.(info);
          const last = new Map<number, InfoLine>();
          for (const info of this.script) if (!info.bound) last.set(info.multiPv, info);
          resolve({
            bestMove: this.best,
            lines: [...last.values()],
            stopped: request.signal?.aborted ?? false,
          });
        });
      },
    );
    return { result, stop: () => undefined };
  }
}

describe('turnOfFen', () => {
  it('reads the side to move', () => {
    expect(turnOfFen(START)).toBe('white');
    expect(turnOfFen(BLACK_TO_MOVE)).toBe('black');
  });
});

describe('analyzePosition', () => {
  it('reports every score from White’s point of view', async () => {
    const engine = new ScriptedEngine([
      {
        depth: 8,
        multiPv: 1,
        score: { kind: 'cp', value: 40 },
        pv: ['e7e5'],
        wdl: [300, 500, 200],
      },
      { depth: 8, multiPv: 2, score: { kind: 'mate', value: 3 }, pv: ['c7c5'] },
    ]);
    const analysis = await analyzePosition(engine, {
      fen: BLACK_TO_MOVE,
      multiPv: 2,
      limits: { depth: 8 },
    });
    expect(analysis.turn).toBe('black');
    expect(analysis.lines[0]?.score).toEqual({ kind: 'cp', value: -40 });
    expect(analysis.lines[1]?.score).toEqual({ kind: 'mate', value: -3 });
    expect(analysis.lines[0]?.wdl).toEqual([200, 500, 300]);
    expect(analysis.bestMove).toBe('e7e5');
    expect(analysis.stopped).toBe(false);
  });

  it('keeps the deepest line per rank, sorted, and ignores bounds', async () => {
    const engine = new ScriptedEngine([
      { depth: 5, multiPv: 1, score: { kind: 'cp', value: 10 }, pv: ['e2e4'] },
      { depth: 6, multiPv: 1, score: { kind: 'cp', value: 900 }, bound: 'lower', pv: ['d2d4'] },
      { depth: 6, multiPv: 1, score: { kind: 'cp', value: 20 }, pv: ['e2e4'] },
      { depth: 5, multiPv: 2, score: { kind: 'cp', value: 5 }, pv: ['d2d4'] },
    ]);
    const updates: PositionAnalysis[] = [];
    const analysis = await analyzePosition(engine, {
      fen: START,
      multiPv: 2,
      limits: { depth: 6 },
      onUpdate: (u) => updates.push(u),
    });
    expect(analysis.lines.map((l) => [l.rank, l.depth, l.score])).toEqual([
      [1, 6, { kind: 'cp', value: 20 }],
      [2, 5, { kind: 'cp', value: 5 }],
    ]);
    expect(analysis.depth).toBe(6);
    expect(updates.length).toBe(4);
    expect(updates[0]?.lines).toHaveLength(1);
  });

  it('falls back to a bound line when no exact line was produced', async () => {
    const bounded = new (class extends MaterialEngine {
      override search(request: SearchRequest): Search {
        const bound: InfoLine = {
          depth: 3,
          multiPv: 1,
          score: { kind: 'cp', value: 70 },
          bound: 'lower',
          pv: ['e2e4'],
        };
        request.onInfo?.(bound);
        return {
          result: Promise.resolve({ bestMove: 'e2e4', lines: [bound], stopped: false }),
          stop: () => undefined,
        };
      }
    })();
    const analysis = await analyzePosition(bounded, { fen: START, limits: { depth: 3 } });
    expect(analysis.lines[0]?.score).toEqual({ kind: 'cp', value: 70 });
  });

  it('sets the number of lines on the engine and stops whatever it was doing', async () => {
    const calls: string[] = [];
    const base = new MaterialEngine();
    const engine: Engine = {
      ready: base.ready,
      setOptions: (options) => {
        calls.push(`options ${JSON.stringify(options)}`);
        return base.setOptions(options);
      },
      newGame: () => base.newGame(),
      search: (request) => {
        calls.push('search');
        return base.search(request);
      },
      stop: () => {
        calls.push('stop');
      },
      dispose: () => undefined,
    };
    const analysis = await analyzePosition(engine, {
      fen: START,
      multiPv: 3,
      limits: { depth: 1 },
    });
    expect(calls).toEqual(['stop', 'options {"multiPv":3,"showWdl":false}', 'search']);
    expect(analysis.lines).toHaveLength(3);
  });

  it('reports a finished game as having no lines', async () => {
    const mated = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    const stalemated = '7k/5Q2/8/6K1/8/8/8/8 b - - 0 1';
    const engine = new MaterialEngine();
    for (const fen of [mated, stalemated]) {
      const analysis = await analyzePosition(engine, { fen, limits: { depth: 1 } });
      expect(analysis.lines).toEqual([]);
      expect(analysis.bestMove).toBeNull();
    }
  });
});
