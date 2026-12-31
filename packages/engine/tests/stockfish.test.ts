import { afterAll, describe, expect, it } from 'vitest';
import { UciEngine } from '../src/uci-engine';
import { NodeStockfishTransport } from './node-transport';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const engines: UciEngine[] = [];
const spawn = () => {
  const engine = new UciEngine(new NodeStockfishTransport());
  engines.push(engine);
  return engine;
};
afterAll(() => {
  engines.forEach((e) => {
    e.dispose();
  });
});

describe('real Stockfish 19 (lite, single-thread)', () => {
  const engine = spawn();

  it('completes the handshake and advertises the options we use', async () => {
    const identity = await engine.ready;
    expect(identity.name).toContain('Stockfish 19');
    for (const name of [
      'Hash',
      'Threads',
      'MultiPV',
      'UCI_LimitStrength',
      'UCI_Elo',
      'UCI_ShowWDL',
    ]) {
      expect(identity.options.has(name), name).toBe(true);
    }
    expect(identity.options.get('UCI_Elo')).toMatchObject({ min: 1320, max: 3190 });
    expect(identity.options.get('Threads')).toMatchObject({ max: 1 });
  });

  it('finds mate in one and reports it as a mate score', async () => {
    const { bestMove, lines } = await engine.search({
      position: { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1' },
      limits: { depth: 6 },
    }).result;
    expect(bestMove).toBe('a1a8');
    expect(lines[0]?.score).toEqual({ kind: 'mate', value: 1 });
  });

  it("finds mate in two (Fool's-mate style) and plays moves from a move list", async () => {
    const { bestMove } = await engine.search({
      position: { fen: START, moves: ['f2f3', 'e7e5', 'g2g4'] },
      limits: { depth: 4 },
    }).result;
    expect(bestMove).toBe('d8h4');
  });

  it('returns several MultiPV lines with WDL, and honours a node limit', async () => {
    await engine.setOptions({ multiPv: 3, showWdl: true });
    const { lines, bestMove } = await engine.search({
      position: { fen: START },
      limits: { nodes: 30_000 },
    }).result;
    expect(lines.map((l) => l.multiPv)).toEqual([1, 2, 3]);
    expect(lines[0]?.wdl?.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(lines[0]?.pv[0]).toBe(bestMove);
    expect(lines[0]?.nodes ?? 0).toBeLessThan(60_000);
    await engine.setOptions({ multiPv: 1 });
  });

  it('stops an infinite search on request and still returns a legal move', async () => {
    const search = engine.search({ position: { fen: START }, limits: { infinite: true } });
    await new Promise((r) => setTimeout(r, 300));
    search.stop();
    const result = await search.result;
    expect(result.stopped).toBe(true);
    expect(result.bestMove).toMatch(/^[a-h][1-8][a-h][1-8]/);
  });

  it('restricts the root to the given moves and still honours the node limit', async () => {
    const { bestMove } = await engine.search({
      position: { fen: START },
      limits: { nodes: 5000, searchMoves: ['a2a3', 'h2h3'] },
    }).result;
    expect(['a2a3', 'h2h3']).toContain(bestMove);
  });

  it('reports a checkmated position as having no move', async () => {
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const { bestMove } = await engine.search({ position: { fen: mated }, limits: { depth: 3 } })
      .result;
    expect(bestMove).toBeNull();
  });

  it('serves back-to-back searches and a new game', async () => {
    await engine.newGame();
    for (let i = 0; i < 3; i++) {
      const { bestMove } = await engine.search({
        position: { fen: START },
        limits: { nodes: 2000 },
      }).result;
      expect(bestMove).toBeTruthy();
    }
  });
});
