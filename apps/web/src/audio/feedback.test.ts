import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SOUND_EVENTS, DEFAULT_SETTINGS, settings } from '../storage/settings';
import { HAPTIC_PATTERNS, feedback, hapticsSupported, vibrate, wantsSound } from './feedback';
import { SOUND_GROUPS, SOUND_GROUP_OF, type SoundEvent } from './sounds';

const EVENTS = Object.keys(SOUND_GROUP_OF) as SoundEvent[];

afterEach(() => {
  vi.unstubAllGlobals();
  settings.value = DEFAULT_SETTINGS;
});

describe('sound groups', () => {
  it('puts every effect in a group and every group has an effect', () => {
    for (const event of EVENTS) expect(SOUND_GROUPS).toContain(SOUND_GROUP_OF[event]);
    for (const group of SOUND_GROUPS)
      expect(EVENTS.some((e) => SOUND_GROUP_OF[e] === group)).toBe(true);
  });

  it('plays an effect only when the master switch and its group are on', () => {
    expect(wantsSound({ sound: true, soundEvents: DEFAULT_SOUND_EVENTS }, 'capture')).toBe(true);
    expect(wantsSound({ sound: false, soundEvents: DEFAULT_SOUND_EVENTS }, 'capture')).toBe(false);
    const quiet = { ...DEFAULT_SOUND_EVENTS, captures: false };
    expect(wantsSound({ sound: true, soundEvents: quiet }, 'capture')).toBe(false);
    expect(wantsSound({ sound: true, soundEvents: quiet }, 'move')).toBe(true);
    expect(
      wantsSound({ sound: true, soundEvents: { ...quiet, moves: false } }, 'move-opponent'),
    ).toBe(false);
  });
});

describe('vibration', () => {
  it('has a pattern for every effect', () => {
    for (const event of EVENTS) expect(HAPTIC_PATTERNS[event]).toBeDefined();
  });

  it('reports whether the browser can vibrate and never throws without it', () => {
    vi.stubGlobal('navigator', {});
    expect(hapticsSupported()).toBe(false);
    expect(() => {
      vibrate('move');
    }).not.toThrow();
    vi.stubGlobal('navigator', { vibrate: () => true });
    expect(hapticsSupported()).toBe(true);
  });

  it('vibrates for an event only when vibration is switched on, with or without sound', () => {
    const spy = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate: spy });
    feedback('capture');
    expect(spy).not.toHaveBeenCalled();
    settings.value = { ...DEFAULT_SETTINGS, haptics: true, sound: false };
    feedback('capture');
    expect(spy).toHaveBeenCalledWith(HAPTIC_PATTERNS.capture);
    feedback('castle');
    expect(spy).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.castle);
  });

  it('survives a browser that refuses to vibrate', () => {
    vi.stubGlobal('navigator', {
      vibrate: () => {
        throw new Error('blocked');
      },
    });
    settings.value = { ...DEFAULT_SETTINGS, haptics: true };
    expect(() => {
      feedback('move');
    }).not.toThrow();
  });
});
