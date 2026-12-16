import { afterAll, describe, expect, it } from 'vitest';
import { EnginePool } from '../src/pool';
import { chooseMove, planStrength } from '../src/strength';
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

describe('strength levels with the real engine', () => {
  const POSITIONS = [
    '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
    'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 0 5',
    'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8',
    '2r3k1/pp3ppp/3b4/8/3P4/1P3N2/P4PPP/2R3K1 w - - 0 1',
    'r3k2r/ppp2ppp/2n1bn2/3qp3/3P4/2N1PN2/PPPB1PPP/R2QK2R w KQkq - 0 9',
    '8/5pk1/6p1/7p/5P1P/6P1/5K2/3R4 w - - 0 1',
  ];

  it('plans for every level are playable: each returns a legal move from the start position', async () => {
    const engine = spawn();
    for (const elo of [500, 900, 1320, 2000, 2800]) {
      const move = await chooseMove(engine, { fen: START }, planStrength(elo));
      expect(move, `elo ${elo}`).toMatch(/^[a-h][1-8][a-h][1-8]$/);
    }
  }, 60_000);

  it('the maximum level agrees with a deep search far more often than the weakest level', async () => {
    const reference = spawn();
    const best: (string | null)[] = [];
    for (const fen of POSITIONS) {
      best.push(
        (await reference.search({ position: { fen }, limits: { nodes: 400_000 } }).result).bestMove,
      );
    }
    const agreement = async (elo: number, rounds: number) => {
      const engine = spawn();
      let hits = 0;
      for (let r = 0; r < rounds; r++) {
        for (const [i, fen] of POSITIONS.entries()) {
          if ((await chooseMove(engine, { fen }, planStrength(elo))) === best[i]) hits++;
        }
      }
      return hits / (rounds * POSITIONS.length);
    };
    // Measured: about 0.3 to 0.4 at 500 and about 0.8 to 0.9 at maximum; the gap is several standard errors wide.
    expect(await agreement(3190, 2)).toBeGreaterThan((await agreement(500, 4)) + 0.2);
  }, 120_000);
});

describe('EnginePool with real engines', () => {
  it('analyses several positions in parallel and keeps the order', async () => {
    const pool = new EnginePool({
      size: 2,
      create: () => new UciEngine(new NodeStockfishTransport()),
    });
    const fens = [
      '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      START,
      '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    ];
    const moves = await pool.map(fens, async (engine, fen) => {
      return (await engine.search({ position: { fen }, limits: { depth: 6 } }).result).bestMove;
    });
    expect(moves[0]).toBe('a1a8');
    expect(moves[2]).toBe('a1a8');
    expect(moves[1]).toBeTruthy();
    pool.dispose();
  }, 60_000);
});
