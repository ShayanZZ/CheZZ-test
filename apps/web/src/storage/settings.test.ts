import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RATINGS,
  DEFAULT_SETTINGS,
  DEFAULT_SOUND_EVENTS,
  SETTINGS_VERSION,
  loadSettings,
  migrate,
  saveSettings,
  setRating,
} from './settings';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('settings', () => {
  it('falls back to defaults for missing or damaged data', () => {
    expect(loadSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(migrate(null)).toEqual(DEFAULT_SETTINGS);
    const broken = memory();
    broken.setItem('chezz.settings', '{not json');
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips valid settings', () => {
    const store = memory();
    const custom = {
      ...DEFAULT_SETTINGS,
      pieceSet: 'symmetric',
      boardTheme: 'slate' as const,
      volume: 0.2,
      sound: false,
    };
    saveSettings(store, custom);
    expect(loadSettings(store)).toEqual(custom);
    expect(
      (JSON.parse(store.getItem('chezz.settings') ?? '{}') as { version: number }).version,
    ).toBe(SETTINGS_VERSION);
  });

  it('repairs invalid fields one by one', () => {
    const fixed = migrate({
      pieceSet: 'does-not-exist',
      boardTheme: 'neon',
      volume: 7,
      coordinates: 'yes',
      setup: { level: 99999, mode: 'local', time: { initialMs: 180000, incrementMs: 2000 } },
    });
    expect(fixed.pieceSet).toBe(DEFAULT_SETTINGS.pieceSet);
    expect(fixed.boardTheme).toBe('sage');
    expect(fixed.volume).toBe(1);
    expect(fixed.coordinates).toBe(true);
    expect(fixed.setup.level).toBe(3200);
    expect(fixed.setup.mode).toBe('local');
    expect(fixed.setup.time).toEqual({ initialMs: 180000, incrementMs: 2000 });
  });

  it('gives settings saved before analysis existed the analysis defaults', () => {
    const old = migrate({ pieceSet: 'symmetric', boardTheme: 'ink' });
    expect(old.pieceSet).toBe('symmetric');
    expect(old.analysis).toEqual(DEFAULT_SETTINGS.analysis);
  });

  it('keeps valid analysis settings and repairs invalid ones', () => {
    expect(
      migrate({ analysis: { lines: 5, depth: 0, arrows: false, reviewEffort: 'deep' } }).analysis,
    ).toEqual({
      lines: 5,
      depth: 0,
      arrows: false,
      reviewEffort: 'deep',
      power: DEFAULT_SETTINGS.analysis.power,
      ratings: DEFAULT_RATINGS,
      heatNoticeSeen: false,
    });
    const fixed = migrate({
      analysis: { lines: 40, depth: 17, arrows: 'yes', reviewEffort: 'extreme' },
    }).analysis;
    expect(fixed).toEqual({
      lines: 5,
      depth: DEFAULT_SETTINGS.analysis.depth,
      arrows: true,
      reviewEffort: 'standard',
      power: DEFAULT_SETTINGS.analysis.power,
      ratings: DEFAULT_RATINGS,
      heatNoticeSeen: false,
    });
  });

  it('keeps the custom board colours and falls back to the defaults for damaged ones', () => {
    const kept = migrate({
      boardTheme: 'custom',
      customBoard: { light: '#FFEEDD', dark: '#112233' },
    });
    expect(kept.boardTheme).toBe('custom');
    expect(kept.customBoard).toEqual({ light: '#ffeedd', dark: '#112233' });
    const damaged = migrate({ customBoard: { light: 'red', dark: 42 } }).customBoard;
    expect(damaged).toEqual(DEFAULT_SETTINGS.customBoard);
    expect(migrate({ boardTheme: 'midnight' }).boardTheme).toBe('teal');
    expect(migrate({ boardTheme: 'neon' }).boardTheme).toBe(DEFAULT_SETTINGS.boardTheme);
    // Walnut was removed: a saved Walnut board becomes Brown; Green stays what it was.
    expect(migrate({ boardTheme: 'walnut' }).boardTheme).toBe('brown');
    expect(migrate({ boardTheme: 'green' }).boardTheme).toBe('green');
    expect(DEFAULT_SETTINGS.boardTheme).toBe('sage');
  });

  it('keeps a chosen analysis power and a dismissed heat notice', () => {
    const kept = migrate({ analysis: { power: 'full', heatNoticeSeen: true } }).analysis;
    expect(kept.power).toBe('full');
    expect(kept.heatNoticeSeen).toBe(true);
    expect(migrate({ analysis: { power: 'turbo' } }).analysis.power).toBe(
      DEFAULT_SETTINGS.analysis.power,
    );
  });

  it('gives version 2 analysis settings the default review effort', () => {
    const old = migrate({ analysis: { lines: 2, depth: 18, arrows: true } }).analysis;
    expect(old).toEqual({
      lines: 2,
      depth: 18,
      arrows: true,
      reviewEffort: 'standard',
      power: DEFAULT_SETTINGS.analysis.power,
      ratings: DEFAULT_RATINGS,
      heatNoticeSeen: false,
    });
  });
});

describe('sound events and vibration', () => {
  it('starts with every group of effects on and vibration off', () => {
    expect(DEFAULT_SETTINGS.soundEvents).toEqual(DEFAULT_SOUND_EVENTS);
    expect(Object.values(DEFAULT_SETTINGS.soundEvents).every(Boolean)).toBe(true);
    expect(DEFAULT_SETTINGS.haptics).toBe(false);
  });

  it('keeps stored choices and fills in what is missing or damaged', () => {
    const kept = migrate({
      soundEvents: { captures: false, check: 'no', moves: true },
      haptics: true,
    });
    expect(kept.soundEvents.captures).toBe(false);
    expect(kept.soundEvents.check).toBe(true);
    expect(kept.soundEvents.moves).toBe(true);
    expect(kept.soundEvents.illegal).toBe(true);
    expect(kept.haptics).toBe(true);
    expect(migrate({ soundEvents: 'loud', haptics: 'yes' }).soundEvents).toEqual(
      DEFAULT_SOUND_EVENTS,
    );
    expect(migrate({ haptics: 'yes' }).haptics).toBe(false);
  });

  it('survives a round trip through storage', () => {
    const store = memory();
    const chosen = {
      ...DEFAULT_SETTINGS,
      soundEvents: { ...DEFAULT_SOUND_EVENTS, illegal: false },
      haptics: true,
    };
    saveSettings(store, chosen);
    expect(loadSettings(store)).toEqual(chosen);
  });
});

describe('move rating limits', () => {
  it('keeps the four limits rising and one step apart whichever one moves', () => {
    const up = setRating(DEFAULT_RATINGS, 'excellentBelow', 12);
    expect(up.goodBelow).toBeGreaterThan(up.excellentBelow);
    expect(up.inaccuracyBelow).toBeGreaterThan(up.goodBelow);
    expect(up.mistakeBelow).toBeGreaterThan(up.inaccuracyBelow);
    const down = setRating(DEFAULT_RATINGS, 'mistakeBelow', 1);
    expect(down.excellentBelow).toBeLessThan(down.goodBelow);
    expect(down.goodBelow).toBeLessThan(down.inaccuracyBelow);
    expect(down.inaccuracyBelow).toBeLessThan(down.mistakeBelow);
  });

  it('stores them and ignores damaged values', () => {
    const store = memory();
    const custom = {
      ...DEFAULT_SETTINGS,
      analysis: {
        ...DEFAULT_SETTINGS.analysis,
        ratings: setRating(DEFAULT_RATINGS, 'goodBelow', 7),
      },
    };
    saveSettings(store, custom);
    expect(loadSettings(store).analysis.ratings).toEqual(custom.analysis.ratings);
    const broken = migrate({
      ...custom,
      analysis: {
        ...custom.analysis,
        ratings: { ...DEFAULT_RATINGS, goodBelow: 1, excellentBelow: 3 },
      },
    });
    expect(broken.analysis.ratings).toEqual(DEFAULT_RATINGS);
  });
});
