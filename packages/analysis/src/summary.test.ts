import { describe, expect, it } from 'vitest';
import type { SummaryMove } from './summary';
import { combineAccuracy, summarize, volatilityWeights } from './summary';

const move = (
  mover: 'white' | 'black',
  classification: SummaryMove['classification'],
  accuracy: number,
  cpLoss = 0,
) => ({ mover, classification, accuracy, cpLoss }) satisfies SummaryMove;

describe('volatilityWeights', () => {
  it('weighs sharp phases more than calm ones, within bounds', () => {
    const calm = Array.from({ length: 12 }, () => 50);
    const sharp = [50, 50, 50, 50, 50, 50, 50, 90, 10, 90, 10, 90];
    expect(volatilityWeights(calm, 11).every((w) => w === 0.5)).toBe(true);
    const weights = volatilityWeights(sharp, 11);
    expect(Math.max(...weights)).toBeGreaterThan(5);
    expect(Math.max(...weights)).toBeLessThanOrEqual(12);
  });

  it('returns one weight per move', () => {
    expect(volatilityWeights([50, 60, 40], 2)).toHaveLength(2);
  });
});

describe('combineAccuracy', () => {
  it('is the common value when every move is equally good', () => {
    expect(combineAccuracy([80, 80, 80], [1, 2, 3])).toBeCloseTo(80, 9);
  });

  it('punishes a bad move more than a plain average would', () => {
    const accuracies = [100, 100, 100, 100, 10];
    const plain = accuracies.reduce((a, b) => a + b, 0) / accuracies.length;
    expect(combineAccuracy(accuracies, [1, 1, 1, 1, 1])).toBeLessThan(plain);
  });

  it('counts a move more where the weight is higher', () => {
    const calm = combineAccuracy([100, 20], [12, 0.5]);
    const sharp = combineAccuracy([100, 20], [0.5, 12]);
    expect(calm).toBeGreaterThan(sharp ?? 0);
  });

  it('is null without moves', () => {
    expect(combineAccuracy([], [])).toBeNull();
  });
});

describe('summarize', () => {
  const winPercents = [50, 52, 50, 49, 20, 18, 17];
  const moves = [
    move('white', 'best', 100),
    move('black', 'excellent', 98, 10),
    move('white', 'good', 90, 40),
    move('black', 'forced', 100),
    move('white', 'blunder', 20, 300),
    move('black', 'best', 100),
  ];

  it('splits the game by side and counts the classes', () => {
    const summary = summarize(moves, winPercents);
    expect(summary.white.moves).toBe(3);
    expect(summary.black.moves).toBe(3);
    expect(summary.white.counts.blunder).toBe(1);
    expect(summary.black.counts.forced).toBe(1);
  });

  it('leaves forced moves out of ACPL and accuracy', () => {
    const summary = summarize(moves, winPercents);
    expect(summary.black.acpl).toBe(5);
    expect(summary.white.acpl).toBeCloseTo((0 + 40 + 300) / 3, 9);
    expect(summary.white.accuracy).toBeLessThan(summary.black.accuracy ?? 0);
  });

  it('reports no accuracy for a side without countable moves', () => {
    const summary = summarize([move('white', 'forced', 100)], [50, 50]);
    expect(summary.white.accuracy).toBeNull();
    expect(summary.white.acpl).toBeNull();
    expect(summary.black.moves).toBe(0);
  });
});
