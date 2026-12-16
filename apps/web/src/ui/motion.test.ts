import { describe, expect, it } from 'vitest';
import { between } from './motion';

describe('travelling values', () => {
  it('starts and ends exactly on the two values, and arrives gently', () => {
    expect(between(400, 2000, 0)).toBe(400);
    expect(between(400, 2000, 1)).toBe(2000);
    expect(between(400, 2000, 2)).toBe(2000);
    expect(between(400, 2000, 0.5)).toBeGreaterThan(1200);
    expect(between(2000, 400, 0.5)).toBeLessThan(1200);
    expect(between(400, 2000, -1)).toBe(400);
  });
});
