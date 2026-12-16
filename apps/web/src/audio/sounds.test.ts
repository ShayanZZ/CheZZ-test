import { describe, expect, it } from 'vitest';
import { soundForMove } from './sounds';

describe('soundForMove', () => {
  it('gives a plain move one sound for the player and one for the opponent', () => {
    expect(soundForMove('e4', true)).toBe('move');
    expect(soundForMove('e4', false)).toBe('move-opponent');
    expect(soundForMove('Nf3')).toBe('move');
  });

  it('shares every other effect between the two sides', () => {
    for (const own of [true, false]) {
      expect(soundForMove('Nxe5', own)).toBe('capture');
      expect(soundForMove('O-O', own)).toBe('castle');
      expect(soundForMove('O-O-O+', own)).toBe('check');
      expect(soundForMove('e8=Q', own)).toBe('promote');
      expect(soundForMove('Qh7#', own)).toBe('check');
    }
  });
});
