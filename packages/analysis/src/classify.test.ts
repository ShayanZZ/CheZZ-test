import { describe, expect, it } from 'vitest';
import { classifyMove, type ClassifyInput } from './classify';

const base: ClassifyInput = {
  book: false,
  forced: false,
  isBest: false,
  winBefore: 60,
  winAfter: 60,
};
const rate = (over: Partial<ClassifyInput>) => classifyMove({ ...base, ...over });

describe('classifyMove', () => {
  it('rates a move by the win percentage it gives away', () => {
    expect([58, 55, 50, 40, 39].map((winAfter) => rate({ winAfter }))).toEqual([
      'excellent',
      'good',
      'inaccuracy',
      'mistake',
      'blunder',
    ]);
  });

  it('puts book, forced and the engine’s choice first', () => {
    expect(rate({ book: true, winAfter: 57 })).toBe('book');
    expect(rate({ book: true, winAfter: 0 })).toBe('blunder');
    expect(rate({ forced: true, winAfter: 0 })).toBe('forced');
    expect(rate({ isBest: true })).toBe('best');
  });

  it('calls a sound sacrifice brilliant and the only good move great', () => {
    expect(rate({ isBest: true, alternative: 55, sacrifice: true })).toBe('brilliant');
    expect(rate({ isBest: true, alternative: 30 })).toBe('great');
    expect(rate({ isBest: true, alternative: 30, recapture: true })).toBe('best');
    // Neither when the game is won anyway, or when the move leaves the mover worse.
    expect(rate({ isBest: true, alternative: 98, sacrifice: true })).toBe('best');
    expect(rate({ isBest: true, winBefore: 40, winAfter: 40, alternative: 10 })).toBe('best');
  });
});

describe('miss', () => {
  const base = { book: false, forced: false, isBest: false };

  it('is a chance from the opponent’s error that slips', () => {
    expect(classifyMove({ ...base, winBefore: 80, winAfter: 55, offered: 28 })).toBe('miss');
    expect(classifyMove({ ...base, winBefore: 80, winAfter: 20, offered: 28 })).toBe('blunder');
  });

  it('is a short forced mate let go while still ahead', () => {
    expect(classifyMove({ ...base, winBefore: 100, winAfter: 96, missedMate: true })).toBe('miss');
  });
});
