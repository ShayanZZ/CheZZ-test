import { describe, expect, it } from 'vitest';
import { FakeTransport } from './testing/fake-transport';
import {
  ENGINE_ELO,
  MAX_ELO,
  MIN_ELO,
  chooseMove,
  pickMove,
  planStrength,
  scoreToCp,
  TOP_LIMITER_NODES,
  limiterNodes,
} from './strength';
import type { InfoLine, SearchResult } from './types';
import { UciEngine } from './uci-engine';

const line = (
  multiPv: number,
  cp: number,
  move: string,
  extra: Partial<InfoLine> = {},
): InfoLine => ({
  depth: 8,
  multiPv,
  score: { kind: 'cp', value: cp },
  pv: [move],
  ...extra,
});
const result = (lines: InfoLine[], bestMove = lines[0]?.pv[0] ?? null): SearchResult => ({
  bestMove,
  lines,
  stopped: false,
});

describe('planStrength', () => {
  it('uses the engine limiter between 1320 and 3189, with a node budget that grows with the target', () => {
    const low = planStrength(1320);
    const mid = planStrength(2200);
    expect(low.options).toEqual({ limitStrength: true, elo: 1320, multiPv: 1 });
    expect(mid.options).toMatchObject({ limitStrength: true, elo: 2200 });
    expect(low.sampling).toBeUndefined();
    expect(low.deeper).toBeUndefined();
    expect(low.limits).toEqual({ nodes: 20_000 });
    expect(mid.limits.nodes).toBeGreaterThan(low.limits.nodes ?? Infinity);
    expect(planStrength(2800).limits.nodes).toBe(352_000);
    expect(limiterNodes(ENGINE_ELO.max)).toBe(TOP_LIMITER_NODES);
    expect(planStrength(3189).limits.nodes).toBeGreaterThan(0.99 * TOP_LIMITER_NODES);
    let previous = 0;
    for (let elo: number = ENGINE_ELO.min; elo <= ENGINE_ELO.max; elo++) {
      const nodes = limiterNodes(elo);
      expect(nodes).toBeGreaterThanOrEqual(previous);
      previous = nodes;
    }
  });

  it('turns the limiter off at maximum strength and uses the fixed node budget', () => {
    const top = planStrength(5000);
    expect(top.elo).toBe(MAX_ELO);
    expect(top.elo).toBe(3200);
    expect(planStrength(ENGINE_ELO.max).options.limitStrength).toBe(false);
    expect(top.options.limitStrength).toBe(false);
    expect(top.limits).toEqual({ nodes: TOP_LIMITER_NODES });
    // The unlimited top never searches less than the strongest limited level below it.
    expect(top.limits.nodes).toBeGreaterThanOrEqual(planStrength(3189).limits.nodes ?? 0);
    expect(planStrength(4000, { maxNodes: 100_000 }).limits).toEqual({ nodes: 100_000 });
  });

  it('below 1320 plays as a fallible player: depth-limited candidates and no engine limiter', () => {
    for (let elo = MIN_ELO; elo < ENGINE_ELO.min; elo += 7) {
      const plan = planStrength(elo);
      expect(plan.options.limitStrength, String(elo)).toBe(false);
      expect(plan.sampling?.candidates, String(elo)).toBe(plan.options.multiPv);
      expect(plan.limits.depth, String(elo)).toBeGreaterThanOrEqual(1);
      expect(plan.limits.nodes, String(elo)).toBeUndefined();
    }
    expect(planStrength(MIN_ELO).limits).toEqual({ depth: 1 });
    expect(planStrength(250).limits).toEqual({ depth: 1 });
    expect(planStrength(500).limits).toEqual({ depth: 2 });
    expect(planStrength(800).limits).toEqual({ depth: 3 });
    expect(planStrength(MIN_ELO).options.multiPv).toBeGreaterThanOrEqual(40);
  });

  it('is never weaker at a higher target: deeper on average, smaller lapses, no step anywhere', () => {
    const effectiveDepth = (elo: number) => {
      const plan = planStrength(elo);
      return (plan.limits.depth ?? 0) + (plan.deeper ?? 0);
    };
    let depth = 0;
    let lapse = Infinity;
    for (let elo = MIN_ELO; elo < ENGINE_ELO.min; elo++) {
      const plan = planStrength(elo);
      expect(effectiveDepth(elo)).toBeGreaterThanOrEqual(depth);
      expect(plan.sampling?.lapseCp ?? 0).toBeLessThanOrEqual(lapse);
      // Neighbouring targets differ by a small step in both knobs.
      if (elo > MIN_ELO) {
        expect(effectiveDepth(elo) - depth).toBeLessThan(0.05);
        expect(lapse / (plan.sampling?.lapseCp ?? 1)).toBeLessThan(1.1);
      }
      depth = effectiveDepth(elo);
      lapse = plan.sampling?.lapseCp ?? 0;
    }
  });

  it('meets the engine limiter at 1320 without a jump', () => {
    const below = planStrength(1319);
    expect(below.sampling?.lapseCp ?? Infinity).toBeLessThan(460);
    expect((below.limits.depth ?? 0) + (below.deeper ?? 0)).toBeGreaterThan(3.99);
    expect(planStrength(1320).sampling).toBeUndefined();
    expect(planStrength(1320).options.limitStrength).toBe(true);
  });

  it('clamps the target', () => {
    expect(planStrength(-100).elo).toBe(MIN_ELO);
    expect(planStrength(100).deeper).toBeUndefined();
    expect(planStrength(99_999).elo).toBe(MAX_ELO);
  });
});

describe('scoreToCp', () => {
  it('bounds scores and ranks faster mates higher', () => {
    expect(scoreToCp(line(1, 5000, 'a'))).toBe(1000);
    expect(scoreToCp(line(1, -5000, 'a'))).toBe(-1000);
    const mate = (value: number): InfoLine => ({
      ...line(1, 0, 'a'),
      score: { kind: 'mate', value },
    });
    expect(scoreToCp(mate(1))).toBeGreaterThan(scoreToCp(mate(4)));
    expect(scoreToCp(mate(-1))).toBeLessThan(scoreToCp(mate(-4)));
  });
});

describe('pickMove', () => {
  const sampling = { candidates: 3, lapseCp: 100 };
  const lines = [line(1, 100, 'e2e4'), line(2, 80, 'd2d4'), line(3, -400, 'h2h4')];
  /** A generator that returns the given values in turn (the first is the lapse draw, the second the move draw). */
  const sequence = (...values: number[]) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)] ?? 0;
  };

  it('returns the engine move when there is no sampling plan or no legal move', () => {
    expect(pickMove(result(lines), undefined)).toBe('e2e4');
    expect(pickMove(result([], null), sampling)).toBeNull();
    expect(pickMove(result([], 'a2a3'), sampling)).toBe('a2a3');
  });

  it('plays the best move when the lapse is nil', () => {
    for (const draw of [0, 0.5, 0.99]) {
      expect(pickMove(result(lines), sampling, sequence(0, draw))).toBe('e2e4');
    }
  });

  it('chooses among the lines within the lapse, weighted by exp(-loss / (0.3 lapse + 10))', () => {
    const lapseDraw = 1 - Math.exp(-0.3); // lapse = 30 cp for a mean of 100
    const weights = [1, Math.exp(-20 / (0.3 * 30 + 10))];
    const total = weights[0]! + weights[1]!;
    expect(
      pickMove(result(lines), sampling, sequence(lapseDraw, (weights[0]! / total) * 0.99)),
    ).toBe('e2e4');
    expect(
      pickMove(result(lines), sampling, sequence(lapseDraw, (weights[0]! / total) * 1.01)),
    ).toBe('d2d4');
    // h2h4 is 500 cp worse than the best: out of reach of a 30 cp lapse.
    expect(pickMove(result(lines), sampling, sequence(lapseDraw, 0.999999))).toBe('d2d4');
  });

  it('can only play a poor line when the lapse is big enough to reach it', () => {
    expect(pickMove(result(lines), sampling, sequence(0.999999, 0.999999))).toBe('h2h4');
    expect(pickMove(result(lines), sampling, sequence(0.9, 0.999999))).toBe('d2d4'); // lapse 230 cp
  });

  it('ignores bound lines and lines without moves', () => {
    const noisy = [
      line(1, 100, 'e2e4'),
      line(2, 90, 'd2d4', { bound: 'upper' }),
      { ...line(3, 90, 'x'), pv: [] },
    ];
    for (const draw of [0, 0.5, 0.99])
      expect(pickMove(result(noisy), sampling, () => draw)).toBe('e2e4');
  });

  it('is more adventurous with a larger mean lapse (statistically, with a seeded generator)', () => {
    const near = [line(1, 100, 'a'), line(2, -100, 'b')];
    const share = (lapseCp: number) => {
      let seed = 7;
      const rng = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
      let picks = 0;
      for (let i = 0; i < 4000; i++) {
        if (pickMove(result(near), { candidates: 2, lapseCp }, rng) === 'b') picks++;
      }
      return picks / 4000;
    };
    expect(share(1000)).toBeGreaterThan(share(100) + 0.1);
    expect(share(100)).toBeLessThan(0.08);
  });
});

describe('chooseMove', () => {
  it('applies the plan options, searches with its limits and returns the sampled move', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const plan = planStrength(500);
    const pending = chooseMove(engine, { fen: 'x' }, plan, { random: () => 0 });
    await new Promise((r) => setTimeout(r, 80));
    t.emit('info depth 3 multipv 1 score cp 50 pv e2e4');
    t.emit('info depth 3 multipv 2 score cp 40 pv d2d4');
    t.emit('bestmove e2e4');
    expect(await pending).toBe('e2e4');
    expect(t.commands('setoption')).toContain(
      `setoption name MultiPV value ${plan.options.multiPv}`,
    );
    expect(t.commands('go')[0]).toBe('go depth 2');
  });

  it('searches a limiter level with its node budget', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const pending = chooseMove(engine, { fen: 'x' }, planStrength(2800));
    await new Promise((r) => setTimeout(r, 80));
    t.emit('bestmove e2e4');
    await pending;
    expect(t.commands('go')[0]).toBe(`go nodes ${planStrength(2800).limits.nodes}`);
    expect(t.commands('setoption')).toContain('setoption name UCI_Elo value 2800');
  });

  it('between two depths searches one ply deeper with the planned chance', async () => {
    const plan = planStrength(650); // depth 2.5 on the scale: one ply deeper half of the time
    expect(plan.limits.depth).toBe(2);
    expect(plan.deeper).toBeCloseTo(0.5, 5);
    const run = async (draw: number) => {
      const t = new FakeTransport();
      const engine = new UciEngine(t);
      const pending = chooseMove(engine, { fen: 'x' }, plan, { random: () => draw });
      await new Promise((r) => setTimeout(r, 80));
      t.emit('info depth 2 multipv 1 score cp 50 pv e2e4');
      t.emit('bestmove e2e4');
      await pending;
      return t;
    };
    expect((await run(0.2)).commands('go')[0]).toBe('go depth 3');
    expect((await run(0.8)).commands('go')[0]).toBe('go depth 2');
  });

  it('caps thinking time when asked', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const pending = chooseMove(engine, { fen: 'x' }, planStrength(2000), { maxTimeMs: 1500 });
    await new Promise((r) => setTimeout(r, 80));
    t.emit('bestmove e2e4');
    await pending;
    expect(t.commands('go')[0]).toMatch(/^go nodes \d+ movetime 1500$/);
  });
});
