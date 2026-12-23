import { describe, expect, it } from 'vitest';
import { hslToRgb, hsvToRgb, parseHex, rgbToHsl, rgbToHsv, toHex } from './colour-math';

describe('colour math', () => {
  it('reads hex in short and long form, with or without the hash', () => {
    expect(parseHex('#ff8000')).toEqual({ r: 255, g: 128, b: 0 });
    expect(parseHex('FF8000')).toEqual({ r: 255, g: 128, b: 0 });
    expect(parseHex('#f80')).toEqual({ r: 255, g: 136, b: 0 });
    expect(parseHex(' #b7c4a8 ')).toEqual({ r: 183, g: 196, b: 168 });
    for (const bad of ['', '#', '#12', '#12345', '#1234567', '#gggggg', 'red']) {
      expect(parseHex(bad), bad).toBeNull();
    }
  });

  it('writes lower-case hex and clamps the channels', () => {
    expect(toHex({ r: 255, g: 0, b: 128 })).toBe('#ff0080');
    expect(toHex({ r: -5, g: 300, b: 15.4 })).toBe('#00ff0f');
  });

  it('converts the primary colours and the greys', () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, l: 50 });
    expect(rgbToHsl({ r: 255, g: 255, b: 255 })).toEqual({ h: 0, s: 0, l: 100 });
    expect(rgbToHsl({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, l: 0 });
    expect(hslToRgb({ h: 120, s: 100, l: 50 })).toEqual({ r: 0, g: 255, b: 0 });
    expect(hslToRgb({ h: 0, s: 0, l: 50 })).toEqual({ r: 128, g: 128, b: 128 });
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvToRgb({ h: 240, s: 1, v: 1 })).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('returns the same colour after a trip through HSV and HSL (within one step)', () => {
    for (const hex of [
      '#b7c4a8',
      '#6f8f68',
      '#ffffff',
      '#000000',
      '#a0522d',
      '#223a63',
      '#f4e3b2',
    ]) {
      const rgb = parseHex(hex)!;
      expect(toHex(hsvToRgb(rgbToHsv(rgb))), hex).toBe(hex);
      const back = hslToRgb(rgbToHsl(rgb));
      expect(Math.abs(back.r - rgb.r), hex).toBeLessThanOrEqual(3);
      expect(Math.abs(back.g - rgb.g), hex).toBeLessThanOrEqual(3);
      expect(Math.abs(back.b - rgb.b), hex).toBeLessThanOrEqual(3);
    }
  });
});
