import type { CustomBoard } from './settings';

/** How far a custom board is moved from its starting colors: hue in degrees, brightness and contrast in percent. */
export interface BoardTune {
  hue: number;
  brightness: number;
  contrast: number;
}

export const NO_TUNE: BoardTune = { hue: 0, brightness: 0, contrast: 0 };

type Hsl = [number, number, number];

function toHsl(hex: string): Hsl {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
}

function toHex([h, s, l]: Hsl): string {
  const channel = (n: number): string => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Both squares moved together; contrast spreads or narrows their lightness around the middle of the two. */
export function tuneBoard(base: CustomBoard, tune: BoardTune): CustomBoard {
  if (!tune.hue && !tune.brightness && !tune.contrast) return base;
  const light = toHsl(base.light);
  const dark = toHsl(base.dark);
  const middle = (light[2] + dark[2]) / 2;
  const move = ([h, s, l]: Hsl): string => {
    const next = middle + (l - middle) * (1 + tune.contrast / 100) + tune.brightness / 100;
    return toHex([(h + tune.hue + 360) % 360, s, Math.max(0, Math.min(1, next))]);
  };
  return { light: move(light), dark: move(dark) };
}
