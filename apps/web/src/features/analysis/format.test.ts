import { describe, expect, it } from 'vitest';
import { evalBand, formatAccuracy, formatAcpl, formatMagnitude, formatScore } from './format';

describe('formatScore', () => {
  it('writes centipawns as signed pawns', () => {
    expect(formatScore({ kind: 'cp', value: 34 })).toBe('+0.34');
    expect(formatScore({ kind: 'cp', value: -120 })).toBe('-1.20');
    expect(formatScore({ kind: 'cp', value: 0 })).toBe('0.00');
    expect(formatScore({ kind: 'cp', value: 1 })).toBe('+0.01');
  });

  it('writes mates for either side, and a finished mate as #', () => {
    expect(formatScore({ kind: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ kind: 'mate', value: -4 })).toBe('-M4');
    expect(formatScore({ kind: 'mate', value: 0 })).toBe('#');
  });
});

describe('formatMagnitude', () => {
  it('drops the sign and keeps one decimal', () => {
    expect(formatMagnitude({ kind: 'cp', value: -153 })).toBe('1.5');
    expect(formatMagnitude({ kind: 'mate', value: -2 })).toBe('M2');
  });
});

describe('evalBand', () => {
  it('groups scores by size', () => {
    expect(evalBand({ kind: 'cp', value: 10 })).toBe('equal');
    expect(evalBand({ kind: 'cp', value: -60 })).toBe('slight');
    expect(evalBand({ kind: 'cp', value: 150 })).toBe('clear');
    expect(evalBand({ kind: 'cp', value: -450 })).toBe('decisive');
    expect(evalBand({ kind: 'mate', value: 5 })).toBe('mate');
  });
});

describe('review numbers', () => {
  it('writes accuracy with one decimal and ACPL as a whole number', () => {
    expect(formatAccuracy(87.34)).toBe('87.3');
    expect(formatAccuracy(100)).toBe('100.0');
    expect(formatAcpl(23.6)).toBe('24');
    expect(formatAcpl(0)).toBe('0');
  });

  it('shows a dash when a side has no countable move', () => {
    expect(formatAccuracy(null)).toBe('–');
    expect(formatAcpl(null)).toBe('–');
  });
});
