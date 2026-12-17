import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS, MOVE_CLASSES, classifyMove } from './classify';

const base = { played: 'e2e4', best: 'd2d4', forced: false } as const;

describe('classifyMove', () => {
  it('rates moves by the win percentage they give away', () => {
    expect(classifyMove({ ...base, winLoss: 0.5 })).toBe('excellent');
    expect(classifyMove({ ...base, winLoss: 3 })).toBe('good');
    expect(classifyMove({ ...base, winLoss: 7 })).toBe('inaccuracy');
    expect(classifyMove({ ...base, winLoss: 15 })).toBe('mistake');
    expect(classifyMove({ ...base, winLoss: 45 })).toBe('blunder');
  });

  it('uses the thresholds as lower bounds of the next class', () => {
    const t = DEFAULT_THRESHOLDS;
    expect(classifyMove({ ...base, winLoss: t.excellentBelow })).toBe('good');
    expect(classifyMove({ ...base, winLoss: t.goodBelow })).toBe('inaccuracy');
    expect(classifyMove({ ...base, winLoss: t.inaccuracyBelow })).toBe('mistake');
    expect(classifyMove({ ...base, winLoss: t.mistakeBelow })).toBe('blunder');
  });

  it('calls the engine choice best, or great when every other move was much worse', () => {
    expect(classifyMove({ ...base, played: 'd2d4', winLoss: 0, gapToSecond: 4 })).toBe('best');
    expect(classifyMove({ ...base, played: 'd2d4', winLoss: 0 })).toBe('best');
    expect(classifyMove({ ...base, played: 'd2d4', winLoss: 0, gapToSecond: 15 })).toBe('great');
  });

  it('gives no great move to a side that was already winning', () => {
    const input = { ...base, played: 'd2d4', winLoss: 0, gapToSecond: 60 };
    expect(classifyMove({ ...input, winBefore: 60 })).toBe('great');
    expect(classifyMove({ ...input, winBefore: 95 })).toBe('best');
    expect(classifyMove({ ...input, winBefore: 100 })).toBe('best');
  });

  it('calls a theory move that gives away little a book move', () => {
    expect(classifyMove({ ...base, winLoss: 0.5, book: true })).toBe('book');
    expect(classifyMove({ ...base, played: 'd2d4', winLoss: 0, gapToSecond: 30, book: true })).toBe(
      'book',
    );
    expect(classifyMove({ ...base, winLoss: DEFAULT_THRESHOLDS.bookBelow, book: true })).toBe(
      'inaccuracy',
    );
    expect(classifyMove({ ...base, winLoss: 25, book: true })).toBe('blunder');
  });

  it('does not rate a forced move', () => {
    expect(classifyMove({ ...base, forced: true, winLoss: 60 })).toBe('forced');
  });

  it('accepts custom thresholds', () => {
    const strict = { ...DEFAULT_THRESHOLDS, mistakeBelow: 12 };
    expect(classifyMove({ ...base, winLoss: 15 }, strict)).toBe('blunder');
  });

  it('lists every class once', () => {
    expect(new Set(MOVE_CLASSES).size).toBe(MOVE_CLASSES.length);
  });
});

describe('material given away in a decided position', () => {
  const move = { played: 'd7b8', best: 'e8e7', winLoss: 3, forced: false };

  it('is rated by what was lost, although the win percentage hardly moved', () => {
    expect(classifyMove({ ...move, materialLoss: 447 })).toBe('blunder');
    expect(classifyMove({ ...move, materialLoss: 300 })).toBe('mistake');
    expect(classifyMove({ ...move, materialLoss: 100 })).toBe('good');
  });
});
