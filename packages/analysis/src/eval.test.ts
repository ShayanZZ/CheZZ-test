import { describe, expect, it } from 'vitest';
import {
  CP_CLAMP,
  centipawnsFor,
  checkmateEval,
  evalPoint,
  moveAccuracy,
  scoreToCentipawns,
  toWhite,
  winPercent,
  winPercentFor,
} from './eval';

describe('toWhite', () => {
  it('keeps scores when White is to move and flips them when Black is', () => {
    expect(toWhite({ kind: 'cp', value: 35 }, 'white')).toEqual({ kind: 'cp', value: 35 });
    expect(toWhite({ kind: 'cp', value: 35 }, 'black')).toEqual({ kind: 'cp', value: -35 });
    expect(toWhite({ kind: 'mate', value: 3 }, 'black')).toEqual({ kind: 'mate', value: -3 });
  });

  it('never produces a negative zero', () => {
    const flipped = toWhite({ kind: 'cp', value: 0 }, 'black');
    expect(Object.is(flipped.value, 0)).toBe(true);
  });
});

describe('winPercent', () => {
  it('is 50 for an equal position and symmetric around it', () => {
    expect(winPercent({ kind: 'cp', value: 0 })).toBe(50);
    for (const cp of [25, 100, 300, 800]) {
      const sum = winPercent({ kind: 'cp', value: cp }) + winPercent({ kind: 'cp', value: -cp });
      expect(sum).toBeCloseTo(100, 9);
    }
  });

  it('matches known points of the curve', () => {
    expect(winPercent({ kind: 'cp', value: 100 })).toBeCloseTo(59.1, 1);
    expect(winPercent({ kind: 'cp', value: 300 })).toBeCloseTo(75.1, 1);
  });

  it('grows with the score and stops changing beyond the clamp', () => {
    const values = [-600, -200, 0, 150, 500].map((value) => winPercent({ kind: 'cp', value }));
    expect([...values].sort((a, b) => a - b)).toEqual(values);
    expect(winPercent({ kind: 'cp', value: 5000 })).toBe(
      winPercent({ kind: 'cp', value: CP_CLAMP }),
    );
  });

  it('treats mates as decided', () => {
    expect(winPercent({ kind: 'mate', value: 4 })).toBe(100);
    expect(winPercent({ kind: 'mate', value: -1 })).toBe(0);
  });
});

describe('scoreToCentipawns', () => {
  it('clamps centipawns and ranks nearer mates higher', () => {
    expect(scoreToCentipawns({ kind: 'cp', value: 4000 })).toBe(CP_CLAMP);
    expect(scoreToCentipawns({ kind: 'cp', value: -37 })).toBe(-37);
    expect(scoreToCentipawns({ kind: 'mate', value: 1 })).toBeGreaterThan(
      scoreToCentipawns({ kind: 'mate', value: 9 }),
    );
    expect(scoreToCentipawns({ kind: 'mate', value: -2 })).toBeLessThan(0);
  });
});

describe('evaluation points', () => {
  it('describes a score in all three forms', () => {
    const point = evalPoint({ kind: 'cp', value: 120 });
    expect(point.cp).toBe(120);
    expect(point.winPercent).toBeGreaterThan(50);
  });

  it('reads the same evaluation for either side', () => {
    const point = evalPoint({ kind: 'cp', value: 200 });
    expect(winPercentFor(point, 'white') + winPercentFor(point, 'black')).toBeCloseTo(100, 9);
    expect(centipawnsFor(point, 'black')).toBe(-200);
  });

  it('gives a checkmated side no chance', () => {
    expect(checkmateEval('white').winPercent).toBe(0);
    expect(checkmateEval('black').winPercent).toBe(100);
    expect(checkmateEval('black').cp).toBe(CP_CLAMP);
  });
});

describe('moveAccuracy', () => {
  it('is perfect without a loss and falls steadily as the loss grows', () => {
    expect(moveAccuracy(0)).toBeGreaterThan(99.9);
    expect(moveAccuracy(5)).toBeGreaterThan(moveAccuracy(10));
    expect(moveAccuracy(10)).toBeGreaterThan(moveAccuracy(30));
  });

  it('stays within 0 to 100 and treats a negative loss as none', () => {
    expect(moveAccuracy(-10)).toBeLessThanOrEqual(100);
    expect(moveAccuracy(100)).toBe(0);
  });
});
