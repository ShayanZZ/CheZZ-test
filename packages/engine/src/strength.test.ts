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
    expect(low.blend).toBeUndefined();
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

  it('plays the three lowest anchors as careless samplers, flatter the lower the target', () => {
    const floor = planStrength(MIN_ELO);
    const beginner = planStrength(250);
    const novice = planStrength(500);
    for (const plan of [floor, beginner, novice]) {
      expect(plan.blend).toBeUndefined();
      expect(plan.options.limitStrength).toBe(false);
      expect(plan.sampling?.candidates).toBe(plan.options.multiPv);
    }
    expect(floor.limits).toEqual({ depth: 1 });
    expect(beginner.limits).toEqual({ depth: 1 });
    expect(novice.limits).toEqual({ nodes: 150 });
    expect(floor.options.multiPv).toBeGreaterThanOrEqual(40);
    expect(floor.sampling?.temperatureCp ?? 0).toBeGreaterThan(
      beginner.sampling?.temperatureCp ?? Infinity,
    );
    expect(beginner.sampling?.temperatureCp ?? 0).toBeGreaterThan(
      novice.sampling?.temperatureCp ?? Infinity,
    );
    expect(floor.sampling?.maxLossCp ?? 0).toBeGreaterThan(novice.sampling?.maxLossCp ?? Infinity);
  });

  it('blends the two neighbouring anchors in between, with a chance that rises with the target', () => {
    const casual = planStrength(800);
    expect(casual.sampling).toEqual(planStrength(500).sampling);
    expect(casual.blend?.plan).toEqual(planStrength(ENGINE_ELO.min));
    expect(casual.blend?.chance).toBeCloseTo((800 - 500) / (1320 - 500), 5);
    expect(planStrength(375).blend?.plan).toEqual(planStrength(500));
    expect(planStrength(175).blend?.plan).toEqual(planStrength(250));
    // Never a jump at 1320: just below it the engine's own way of playing is almost always chosen.
    expect(planStrength(1319).blend?.chance ?? 0).toBeGreaterThan(0.99);
    let previous = -1;
    for (let elo = MIN_ELO; elo < ENGINE_ELO.min; elo++) {
      const plan = planStrength(elo);
      // The overall chance of the engine's own way: 0 at the floor, 1 at 1320 (anchors count as whole steps).
      const rank = ANCHOR_RANK(elo) + (plan.blend?.chance ?? 0);
      expect(rank).toBeGreaterThanOrEqual(previous);
      previous = rank;
    }
  });

  it('clamps the target', () => {
    expect(planStrength(-100).elo).toBe(MIN_ELO);
    expect(planStrength(100).blend).toBeUndefined();
    expect(planStrength(99_999).elo).toBe(MAX_ELO);
  });
});

/** Which anchor interval a target below the engine's floor lies in (0: 100 to 250, 1: 250 to 500, 2: 500 to 1320). */
const ANCHOR_RANK = (elo: number): number => (elo >= 500 ? 2 : elo >= 250 ? 1 : 0);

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
  const sampling = { candidates: 3, temperatureCp: 100, maxLossCp: 300 };
  const lines = [line(1, 100, 'e2e4'), line(2, 80, 'd2d4'), line(3, -400, 'h2h4')];

  it('returns the engine move when there is no sampling plan or no legal move', () => {
    expect(pickMove(result(lines), undefined)).toBe('e2e4');
    expect(pickMove(result([], null), sampling)).toBeNull();
    expect(pickMove(result([], 'a2a3'), sampling)).toBe('a2a3');
  });

  it('draws in proportion to exp(-loss / T) and never picks a line beyond maxLoss', () => {
    const weights = [1, Math.exp(-20 / 100)];
    const total = weights[0]! + weights[1]!;
    expect(pickMove(result(lines), sampling, () => 0)).toBe('e2e4');
    expect(pickMove(result(lines), sampling, () => (weights[0]! / total) * 0.99)).toBe('e2e4');
    expect(pickMove(result(lines), sampling, () => (weights[0]! / total) * 1.01)).toBe('d2d4');
    expect(pickMove(result(lines), sampling, () => 0.999999)).toBe('d2d4'); // h2h4 is 500 cp worse: excluded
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

  it('is more adventurous at a higher temperature (statistically, with a seeded generator)', () => {
    const near = [line(1, 100, 'a'), line(2, -100, 'b')];
    const share = (temperatureCp: number) => {
      let seed = 7;
      const rng = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
      let picks = 0;
      for (let i = 0; i < 2000; i++) {
        if (pickMove(result(near), { candidates: 2, temperatureCp, maxLossCp: 500 }, rng) === 'b')
          picks++;
      }
      return picks / 2000;
    };
    expect(share(300)).toBeGreaterThan(share(60) + 0.1);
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
    expect(t.commands('go')[0]).toBe(`go nodes ${plan.limits.nodes}`);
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

  it('between two anchors hands the move to the stronger anchor with the planned chance', async () => {
    const plan = planStrength(800); // chance about 0.37 of the engine's own weakest way of playing
    const run = async (draw: number) => {
      const t = new FakeTransport();
      const engine = new UciEngine(t);
      const pending = chooseMove(engine, { fen: 'x' }, plan, { random: () => draw });
      await new Promise((r) => setTimeout(r, 80));
      t.emit('info depth 1 multipv 1 score cp 50 pv e2e4');
      t.emit('bestmove e2e4');
      await pending;
      return t;
    };
    const stronger = await run(0.1);
    expect(stronger.commands('setoption')).toContain('setoption name UCI_Elo value 1320');
    expect(stronger.commands('go')[0]).toBe(`go nodes 20000`);
    const weaker = await run(0.9);
    expect(weaker.commands('setoption')).toContain(
      `setoption name MultiPV value ${plan.options.multiPv}`,
    );
    expect(weaker.commands('go')[0]).toBe('go nodes 150');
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
