import { describe, expect, it } from 'vitest';
import { parsePreset, presetToJson, type Look } from './colour-preset';
import {
  COLOR_KEYS,
  DEFAULT_COLORS,
  PIECE_PALETTES,
  matchingPalette,
  pieceColors,
  readColors,
  withPalette,
} from './colors';
import { DEFAULT_CUSTOM_BOARD } from './settings';

const look: Look = {
  boardTheme: 'ocean',
  customBoard: { light: '#f4e3b2', dark: '#a0522d' },
  colors: { ...DEFAULT_COLORS, lastMove: '#00ff88' },
};

describe('colours', () => {
  it('takes defaults for missing or damaged values and lowercases the rest', () => {
    expect(readColors(undefined)).toEqual(DEFAULT_COLORS);
    expect(readColors({ check: '#AABBCC', arrowBest: 'blue', whiteFill: 5 })).toEqual({
      ...DEFAULT_COLORS,
      check: '#aabbcc',
    });
  });

  it('knows its palettes and recognises them', () => {
    expect(matchingPalette(DEFAULT_COLORS)?.id).toBe('classic');
    const gold = PIECE_PALETTES.find((palette) => palette.id === 'gold');
    expect(gold).toBeDefined();
    const changed = withPalette({ ...DEFAULT_COLORS, check: '#112233' }, gold!);
    expect(matchingPalette(changed)?.id).toBe('gold');
    expect(changed.check).toBe('#112233');
    expect(matchingPalette({ ...changed, blackFill: '#010203' })).toBeUndefined();
    expect(pieceColors(changed, 'black')).toEqual({
      fill: gold!.colors.blackFill,
      stroke: gold!.colors.blackStroke,
    });
  });

  it('gives every palette four valid, different piece colours', () => {
    for (const palette of PIECE_PALETTES) {
      const values = Object.values(palette.colors);
      expect(values).toHaveLength(4);
      for (const value of values) expect(value).toMatch(/^#[0-9a-f]{6}$/);
      expect(palette.colors.whiteFill).not.toBe(palette.colors.blackFill);
    }
  });
});

describe('colour presets', () => {
  it('round-trips a look', () => {
    const result = parsePreset(presetToJson(look), {
      boardTheme: 'green',
      customBoard: DEFAULT_CUSTOM_BOARD,
      colors: DEFAULT_COLORS,
    });
    expect(result).toEqual({ ok: true, look });
  });

  it('keeps what a short preset leaves out', () => {
    const text = JSON.stringify({ kind: 'chezz-colours', colors: { check: '#ABCDEF' } });
    const result = parsePreset(text, look);
    expect(result).toEqual({
      ok: true,
      look: { ...look, colors: { ...look.colors, check: '#abcdef' } },
    });
  });

  it('refuses text that is not a preset, with the reason', () => {
    expect(parsePreset('{oops', look)).toEqual({ ok: false, reason: 'json' });
    expect(parsePreset('[1, 2]', look)).toEqual({ ok: false, reason: 'kind' });
    expect(parsePreset('{"kind":"other"}', look)).toEqual({ ok: false, reason: 'kind' });
    expect(parsePreset('{"kind":"chezz-colours","version":2}', look)).toEqual({
      ok: false,
      reason: 'version',
    });
  });

  it('names the colour or board field that is wrong and applies nothing', () => {
    for (const key of COLOR_KEYS) {
      const text = JSON.stringify({ kind: 'chezz-colours', colors: { [key]: 'red' } });
      expect(parsePreset(text, look)).toEqual({ ok: false, reason: 'color', detail: key });
    }
    expect(parsePreset('{"kind":"chezz-colours","board":{"theme":"neon"}}', look)).toEqual({
      ok: false,
      reason: 'board',
      detail: 'theme',
    });
    expect(
      parsePreset('{"kind":"chezz-colours","board":{"theme":"custom","dark":"nope"}}', look),
    ).toEqual({ ok: false, reason: 'board', detail: 'dark' });
  });
});
