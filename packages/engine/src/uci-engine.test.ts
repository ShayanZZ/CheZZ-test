import { describe, expect, it, vi } from 'vitest';
import { FakeTransport } from './testing/fake-transport';
import { EngineDisposedError, EngineFailureError } from './types';
import { UciEngine } from './uci-engine';

const START = { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' };
const started = (t: FakeTransport) =>
  vi.waitFor(() => {
    expect(t.commands('go')).not.toHaveLength(0);
  });
const goCount = (t: FakeTransport) => t.commands('go').length;

describe('UciEngine handshake and options', () => {
  it('reads the identity and the advertised options', async () => {
    const engine = new UciEngine(new FakeTransport());
    const identity = await engine.ready;
    expect(identity.name).toBe('FakeFish 1');
    expect(identity.author).toBe('Tests');
    expect(identity.options.get('Threads')).toEqual({ type: 'spin', default: 1, min: 1, max: 4 });
  });

  it('fails when the engine never answers', async () => {
    vi.useFakeTimers();
    try {
      const engine = new UciEngine(new FakeTransport(false), { handshakeTimeoutMs: 1000 });
      const outcome = expect(engine.ready).rejects.toBeInstanceOf(EngineFailureError);
      await vi.advanceTimersByTimeAsync(1001);
      await outcome;
    } finally {
      vi.useRealTimers();
    }
  });

  it('clamps values to the advertised range, skips repeats and unknown options', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    await engine.setOptions({
      threads: 16,
      hashMb: 64,
      limitStrength: true,
      elo: 1000,
      moveOverheadMs: 30,
    });
    expect(t.commands('setoption')).toEqual([
      'setoption name Hash value 64',
      'setoption name Threads value 4',
      'setoption name UCI_Elo value 1320',
      'setoption name UCI_LimitStrength value true',
    ]); // Move Overhead is not advertised by this engine, so it is never sent
    t.sent.length = 0;
    await engine.setOptions({ threads: 16, hashMb: 64 });
    expect(t.commands('setoption')).toEqual([]);
    expect(t.commands('isready')).toEqual([]);
    await engine.setOptions({ showWdl: true, multiPv: 3 });
    expect(t.commands('setoption')).toEqual([
      'setoption name MultiPV value 3',
      'setoption name UCI_ShowWDL value true',
    ]);
  });

  it('sends ucinewgame and waits for the engine to be ready', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    await engine.newGame();
    expect(t.sent.slice(-2)).toEqual(['ucinewgame', 'isready']);
  });
});

describe('UciEngine search', () => {
  it('sends the position and go, streams info and resolves with the best move and the last line per rank', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const seen: number[] = [];
    const search = engine.search({
      position: { ...START, moves: ['e2e4'] },
      limits: { nodes: 1000 },
      onInfo: (i) => seen.push(i.depth),
    });
    await started(t);
    expect(t.sent.slice(-2)).toEqual([`position fen ${START.fen} moves e2e4`, 'go nodes 1000']);
    t.emit('info string hello');
    t.emit('info depth 1 multipv 1 score cp 10 pv e7e5');
    t.emit('info depth 1 multipv 2 score cp 5 pv c7c5');
    t.emit('info depth 2 multipv 1 score cp 20 pv e7e5 g1f3');
    t.emit('info depth 3 multipv 1 score cp 40 upperbound pv e7e5'); // bound after an exact line: ignored in the result
    t.emit('bestmove e7e5 ponder g1f3');
    const result = await search.result;
    expect(seen).toEqual([1, 1, 2, 3]);
    expect(result.bestMove).toBe('e7e5');
    expect(result.ponder).toBe('g1f3');
    expect(result.stopped).toBe(false);
    expect(result.lines.map((l) => [l.multiPv, l.depth])).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it('reports a position without legal moves as a null best move', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const search = engine.search({ position: START, limits: { depth: 1 } });
    await started(t);
    t.emit('bestmove (none)');
    expect(await search.result).toMatchObject({ bestMove: null, stopped: false });
  });

  it('stop() sends stop once and still resolves with the engine move', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const search = engine.search({ position: START, limits: { infinite: true } });
    await started(t);
    search.stop();
    search.stop();
    expect(t.commands('stop')).toHaveLength(1);
    t.emit('bestmove d2d4');
    expect(await search.result).toMatchObject({ bestMove: 'd2d4', stopped: true });
  });

  it('an abort signal stops the search; an already aborted one never starts it', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const controller = new AbortController();
    const search = engine.search({
      position: START,
      limits: { infinite: true },
      signal: controller.signal,
    });
    await started(t);
    controller.abort();
    expect(t.commands('stop')).toHaveLength(1);
    t.emit('bestmove e2e4');
    expect((await search.result).stopped).toBe(true);

    const before = goCount(t);
    const never = await engine.search({
      position: START,
      limits: { depth: 3 },
      signal: AbortSignal.abort(),
    }).result;
    expect(never).toEqual({ bestMove: null, lines: [], stopped: true });
    expect(goCount(t)).toBe(before);
  });

  it('a new search supersedes the running one and the one waiting behind it', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const first = engine.search({ position: START, limits: { infinite: true } });
    await started(t);
    const second = engine.search({ position: START, limits: { depth: 5 } });
    const third = engine.search({ position: START, limits: { depth: 7 } });
    expect(t.commands('stop')).toHaveLength(1);
    t.emit('bestmove e2e4');
    expect((await first.result).stopped).toBe(true);
    expect(await second.result).toEqual({ bestMove: null, lines: [], stopped: true });
    await vi.waitFor(() => {
      expect(goCount(t)).toBe(2);
    });
    expect(t.commands('go').at(-1)).toBe('go depth 7');
    t.emit('bestmove g1f3');
    expect(await third.result).toMatchObject({ bestMove: 'g1f3', stopped: false });
  });

  it('ignores a stray bestmove when nothing is searching', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    await engine.ready;
    t.emit('bestmove e2e4');
    const search = engine.search({ position: START, limits: { depth: 2 } });
    await started(t);
    t.emit('bestmove d2d4');
    expect((await search.result).bestMove).toBe('d2d4');
  });
});

describe('UciEngine failure and shutdown', () => {
  it('a crash rejects the running search and later calls', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const search = engine.search({ position: START, limits: { infinite: true } });
    await started(t);
    t.crash('worker died');
    await expect(search.result).rejects.toBeInstanceOf(EngineFailureError);
    await expect(engine.newGame()).rejects.toBeInstanceOf(EngineFailureError);
    await expect(
      engine.search({ position: START, limits: { depth: 1 } }).result,
    ).rejects.toBeInstanceOf(EngineFailureError);
  });

  it('dispose terminates the transport, rejects the running search and calls onDispose once', async () => {
    const t = new FakeTransport();
    const onDispose = vi.fn();
    const engine = new UciEngine(t, { onDispose });
    const search = engine.search({ position: START, limits: { infinite: true } });
    await started(t);
    engine.dispose();
    engine.dispose();
    expect(t.terminated).toBe(true);
    expect(onDispose).toHaveBeenCalledTimes(1);
    await expect(search.result).rejects.toBeInstanceOf(EngineDisposedError);
  });
});
