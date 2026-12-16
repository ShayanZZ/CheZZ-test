import { describe, expect, it } from 'vitest';
import { DEFAULT_ANALYSIS, loadSettings } from '../../storage/settings';
import { LIGHT_DEPTH, effectiveDepth } from './power';

describe('analysis power', () => {
  it('leaves the chosen depth alone in standard and full mode', () => {
    for (const power of ['standard', 'full'] as const)
      for (const depth of [14, 18, 22, 26, 0]) expect(effectiveDepth(depth, power)).toBe(depth);
  });

  it('caps the depth in light mode, an unlimited search included', () => {
    expect(effectiveDepth(22, 'light')).toBe(LIGHT_DEPTH);
    expect(effectiveDepth(0, 'light')).toBe(LIGHT_DEPTH);
    expect(effectiveDepth(14, 'light')).toBe(14);
  });

  it('reads the power and the dismissed warning from saved settings, with safe defaults', () => {
    const saved = JSON.stringify({
      version: 5,
      settings: { analysis: { ...DEFAULT_ANALYSIS, power: 'full', heatNoticeSeen: true } },
    });
    const read = loadSettings({ getItem: () => saved, setItem: () => undefined }).analysis;
    expect(read.power).toBe('full');
    expect(read.heatNoticeSeen).toBe(true);
    const standard = JSON.stringify({
      version: 5,
      settings: { analysis: { ...DEFAULT_ANALYSIS, power: 'standard' } },
    });
    expect(loadSettings({ getItem: () => standard, setItem: () => undefined }).analysis.power).toBe(
      'standard',
    );
    const damaged = JSON.stringify({
      version: 5,
      settings: { analysis: { power: 'turbo', heatNoticeSeen: 3 } },
    });
    const bad = loadSettings({ getItem: () => damaged, setItem: () => undefined }).analysis;
    expect(['light', 'standard', 'full']).toContain(bad.power);
    expect(bad.heatNoticeSeen).toBe(false);
  });
});
