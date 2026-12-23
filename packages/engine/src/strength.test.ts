import { describe, expect, it } from 'vitest';
import { FakeTransport } from './testing/fake-transport';
import {
  MAX_ELO,
  MIN_ELO,
  TOP_NODES,
  chooseMove,
  pickMove,
  planStrength,
  scoreToCp,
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
  it('plays every level below the top as one fallible player, with no engine limiter', () => {
    for (let elo = MIN_ELO; elo < MAX_ELO; elo += 7) {
      const plan = planStrength(elo);
      expect(plan.options.limitStrength, String(elo)).toBe(false);
      expect(plan.sampling?.candidates, String(elo)).toBe(plan.options.multiPv);
      expect(plan.limits.depth, String(elo)).toBeGreaterThanOrEqual(1);
      expect(plan.limits.nodes, String(elo)).toBeUndefined();
    }
    expect(planStrength(MIN_ELO).limits).toEqual({ depth: 1 });
    expect(planStrength(250).limits).toEqual({ depth: 1 });
    expect(planStrength(MIN_ELO).options.multiPv).toBeGreaterThanOrEqual(40);
  });

  it('runs the top level without any limit, on a fixed node budget', () => {
    const top = planStrength(5000);
    expect(top.elo).toBe(MAX_ELO);
    expect(top.elo).toBe(3200);
    expect(top.options.limitStrength).toBe(false);
    expect(top.options.multiPv).toBe(1);
    expect(top.sampling).toBeUndefined();
    expect(top.limits).toEqual({ nodes: TOP_NODES });
    expect(planStrength(4000, { maxNodes: 100_000 }).limits).toEqual({ nodes: 100_000 });
  });

  it('is never weaker at a higher target: deeper on average, smaller lapses, fewer slips, no step anywhere', () => {
    const effectiveDepth = (elo: number) => {
      const plan = planStrength(elo);
      return (plan.limits.depth ?? 0) + (plan.deeper ?? 0);
    };
    let depth = 0;
    let lapse = Infinity;
    let slip = Infinity;
    let candidates = Infinity;
    for (let elo = MIN_ELO; elo < MAX_ELO; elo++) {
      const plan = planStrength(elo);
      expect(effectiveDepth(elo), String(elo)).toBeGreaterThanOrEqual(depth);
      expect(plan.sampling?.lapseCp ?? 0, String(elo)).toBeLessThanOrEqual(lapse);
      expect(plan.sampling?.slip ?? 0, String(elo)).toBeLessThanOrEqual(slip);
      expect(plan.sampling?.candidates ?? 0, String(elo)).toBeLessThanOrEqual(candidates);
      // Neighbouring targets differ by a small step in every knob.
      if (elo > MIN_ELO) {
        expect(effectiveDepth(elo) - depth, String(elo)).toBeLessThan(0.1);
        if ((plan.sampling?.lapseCp ?? 0) >= 2)
          expect(lapse / (plan.sampling?.lapseCp ?? 1), String(elo)).toBeLessThan(1.1);
      }
      depth = effectiveDepth(elo);
      lapse = plan.sampling?.lapseCp ?? 0;
      slip = plan.sampling?.slip ?? 0;
      candidates = plan.sampling?.candidates ?? 0;
    }
  });

  it('keeps the human scale: the search deepens from 1 ply at the bottom to 20 or more just below the top', () => {
    expect(planStrength(MIN_ELO).limits.depth).toBe(1);
    expect(planStrength(1400).limits.depth).toBeGreaterThanOrEqual(3);
    expect(planStrength(2300).limits.depth).toBeGreaterThanOrEqual(7);
    expect(planStrength(2800).limits.depth).toBeGreaterThanOrEqual(11);
    expect(planStrength(3199).limits.depth).toBeGreaterThanOrEqual(21);
    // Every level makes mistakes a person could make, down to a trace at the top of the range.
    expect(planStrength(500).sampling?.lapseCp).toBeGreaterThan(150);
    expect(planStrength(2800).sampling?.lapseCp).toBeLessThan(50);
    expect(planStrength(3000).sampling?.slip).toBe(0);
  });

  it('interpolates between the fixed points of a scale it is given', () => {
    const scale = [
      { elo: 100, depth: 2, lapseCp: 100, slip: 0.1, candidates: 10 },
      { elo: 300, depth: 3, lapseCp: 400, slip: 0.4, candidates: 20 },
      { elo: 3200, depth: 22, lapseCp: 0, slip: 0, candidates: 1 },
    ];
    const plan = planStrength(200, { scale });
    expect(plan.limits).toEqual({ depth: 2 });
    expect(plan.deeper).toBeCloseTo(0.5, 5);
    expect(plan.sampling?.lapseCp).toBeCloseTo(200, 5); // log scale: sqrt(100 * 400)
    expect(plan.sampling?.slip).toBeCloseTo(0.2, 5);
    expect(plan.sampling?.candidates).toBe(15);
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
  const sampling = { candidates: 3, lapseCp: 100, slip: 0, natural: 1 };
  const lines = [line(1, 100, 'e2e4'), line(2, 80, 'd2d4'), line(3, -400, 'h2h4')];
  /** A generator that returns the given values in turn (slip decision, lapse size, then the move draw). */
  const sequence = (...values: number[]) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)] ?? 0;
  };
  /** The size draw that makes the ordinary lapse exactly `lapse` centipawns when the mean is 100 (Weibull, shape 3). */
  const sizeDraw = (lapse: number) => 1 - Math.exp(-Math.pow((lapse * 0.892_979_511) / 100, 3));

  it('returns the engine move when there is no sampling plan or no legal move', () => {
    expect(pickMove(result(lines), undefined)).toBe('e2e4');
    expect(pickMove(result([], null), sampling)).toBeNull();
    expect(pickMove(result([], 'a2a3'), sampling)).toBe('a2a3');
  });

  it('plays the best move when the lapse is nil', () => {
    for (const draw of [0, 0.5, 0.99]) {
      expect(pickMove(result(lines), sampling, sequence(0.5, 0, draw))).toBe('e2e4');
    }
  });

  it('chooses among the lines within the lapse, weighted by exp(-loss / (0.3 lapse + 10))', () => {
    const size = sizeDraw(30);
    const weights = [1, Math.exp(-20 / (0.3 * 30 + 10))];
    const total = weights[0]! + weights[1]!;
    expect(
      pickMove(result(lines), sampling, sequence(0.5, size, (weights[0]! / total) * 0.99)),
    ).toBe('e2e4');
    expect(
      pickMove(result(lines), sampling, sequence(0.5, size, (weights[0]! / total) * 1.01)),
    ).toBe('d2d4');
    // h2h4 is 500 cp worse than the best: out of reach of a 30 cp lapse.
    expect(pickMove(result(lines), sampling, sequence(0.5, size, 0.999999))).toBe('d2d4');
  });

  it('ordinary imprecision is light-tailed: even the worst draw stays far short of a lost piece', () => {
    // The largest draw for a mean of 100 cp is about 270 cp, so a line 500 cp down cannot be played.
    expect(pickMove(result(lines), sampling, sequence(0.5, 0.999999, 0.999999))).toBe('d2d4');
  });

  it('a slip can reach a poor line', () => {
    const slipping = { ...sampling, slip: 0.1 };
    // The first draw (0.05) is below the slip chance, so the second sets a lapse of about 9 600 cp.
    expect(pickMove(result(lines), slipping, sequence(0.05, 0.999999, 0.999999))).toBe('h2h4');
    // A first draw above the chance is an ordinary move: h2h4 stays out of reach.
    expect(pickMove(result(lines), slipping, sequence(0.5, 0.999999, 0.999999))).toBe('d2d4');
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
        if (pickMove(result(near), { candidates: 2, lapseCp, slip: 0, natural: 1 }, rng) === 'b')
          picks++;
      }
      return picks / 4000;
    };
    expect(share(1000)).toBeGreaterThan(share(100) + 0.1);
    expect(share(100)).toBeLessThan(0.08);
  });

  it('plays a far worse move about as often as the slip chance allows, and never without one', () => {
    const far = [line(1, 100, 'a'), line(2, -500, 'b')];
    const share = (slip: number) => {
      let seed = 11;
      const rng = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
      let picks = 0;
      for (let i = 0; i < 6000; i++) {
        if (pickMove(result(far), { candidates: 2, lapseCp: 30, slip, natural: 1 }, rng) === 'b')
          picks++;
      }
      return picks / 6000;
    };
    expect(share(0)).toBe(0);
    expect(share(0.2)).toBeGreaterThan(share(0.05));
    expect(share(0.05)).toBeGreaterThan(0);
    expect(share(0.05)).toBeLessThan(0.05);
  });
});

const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] ?? 0;
};

describe('pickMove with a prior', () => {
  const sampling = { candidates: 2, lapseCp: 100, slip: 0, natural: 1 };
  const equal = [line(1, 50, 'a2a3'), line(2, 50, 'g1f3')];
  const share = (prior: ReadonlyMap<string, number> | undefined, plan = sampling) => {
    let seed = 5;
    const rng = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
    let picks = 0;
    for (let i = 0; i < 4000; i++) {
      // A lapse draw of 0.5 keeps both lines inside the lapse; the move draw follows.
      if (pickMove(result(equal), plan, rng, prior) === 'g1f3') picks++;
    }
    return picks / 4000;
  };

  it('prefers the moves with the higher prior among lines of equal value', () => {
    const prior = new Map([
      ['a2a3', -1.5],
      ['g1f3', 1.3],
    ]);
    expect(share(undefined)).toBeGreaterThan(0.4);
    expect(share(undefined)).toBeLessThan(0.6);
    expect(share(prior)).toBeGreaterThan(0.9);
  });

  it('follows the prior only as far as the plan says, and not at all for a plan without it', () => {
    const prior = new Map([
      ['a2a3', -1.5],
      ['g1f3', 1.3],
    ]);
    expect(share(prior, { ...sampling, natural: 0 })).toBeLessThan(0.6);
    expect(share(prior, { ...sampling, natural: 0.3 })).toBeGreaterThan(0.6);
  });

  it('cannot play a line that is worse than the lapse, whatever the prior says', () => {
    const lines = [line(1, 100, 'a2a3'), line(2, -400, 'g1f3')];
    const prior = new Map([
      ['a2a3', -3],
      ['g1f3', 3],
    ]);
    for (const draw of [0, 0.3, 0.9]) {
      expect(pickMove(result(lines), sampling, sequence(0.5, 0.5, draw), prior)).toBe('a2a3');
    }
  });
});

describe('chooseMove', () => {
  it('applies the plan options, searches with its limits and returns the sampled move', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const plan = planStrength(250);
    const pending = chooseMove(engine, { fen: 'x' }, plan, { random: () => 0 });
    await new Promise((r) => setTimeout(r, 80));
    t.emit('info depth 1 multipv 1 score cp 50 pv e2e4');
    t.emit('info depth 1 multipv 2 score cp 40 pv d2d4');
    t.emit('bestmove e2e4');
    expect(await pending).toBe('e2e4');
    expect(t.commands('setoption')).toContain(
      `setoption name MultiPV value ${plan.options.multiPv}`,
    );
    expect(t.commands('go')[0]).toBe('go depth 1');
  });

  it('searches the top level with its node budget and no strength limit', async () => {
    const t = new FakeTransport();
    const engine = new UciEngine(t);
    const pending = chooseMove(engine, { fen: 'x' }, planStrength(MAX_ELO));
    await new Promise((r) => setTimeout(r, 80));
    t.emit('bestmove e2e4');
    expect(await pending).toBe('e2e4');
    expect(t.commands('go')[0]).toBe(`go nodes ${TOP_NODES}`);
    expect(t.commands('setoption')).toContain('setoption name UCI_LimitStrength value false');
  });

  it('between two depths searches one ply deeper with the planned chance', async () => {
    const scale = [
      { elo: 100, depth: 2, lapseCp: 100, slip: 0, candidates: 4 },
      { elo: 300, depth: 3, lapseCp: 100, slip: 0, candidates: 4 },
      { elo: 3200, depth: 22, lapseCp: 0, slip: 0, candidates: 1 },
    ];
    const plan = planStrength(200, { scale }); // depth 2.5: one ply deeper half of the time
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
    expect(t.commands('go')[0]).toMatch(/^go depth \d+ movetime 1500$/);
  });
});
