import type { PieceColors } from '@chezz/pieces';

/**
 * The colours a person can change apart from the board squares: the four piece colours, the two square marks and the two
 * analysis arrows. Every value is `#rrggbb`. The defaults are the colours the app shipped with.
 */
export const COLOR_KEYS = [
  'whiteFill',
  'whiteStroke',
  'blackFill',
  'blackStroke',
  'lastMove',
  'check',
  'arrowBest',
  'arrowAlt',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export type Colors = Readonly<Record<ColorKey, string>>;

export const DEFAULT_COLORS: Colors = {
  whiteFill: '#f5f0e4',
  whiteStroke: '#1b1f1d',
  blackFill: '#3b403d',
  blackStroke: '#ece6d6',
  lastMove: '#e9b24a',
  check: '#e03c32',
  arrowBest: '#4696ff',
  arrowAlt: '#ffaa1e',
};

/** The colours in the order Settings lists them, in three groups. */
export const COLOR_GROUPS = [
  { id: 'pieces', keys: ['whiteFill', 'whiteStroke', 'blackFill', 'blackStroke'] },
  { id: 'marks', keys: ['lastMove', 'check'] },
  { id: 'arrows', keys: ['arrowBest', 'arrowAlt'] },
] as const satisfies readonly { id: string; keys: readonly ColorKey[] }[];

/** The CSS custom property each colour is written to on `<html>` (see `theme/tokens.css` and `board.css`). */
export const COLOR_VARS: Readonly<Record<ColorKey, string>> = {
  whiteFill: '--piece-white-fill',
  whiteStroke: '--piece-white-stroke',
  blackFill: '--piece-black-fill',
  blackStroke: '--piece-black-stroke',
  lastMove: '--c-last',
  check: '--c-check',
  arrowBest: '--arrow-best',
  arrowAlt: '--arrow-alt',
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);

/** Turns whatever is stored into valid colours: a missing or damaged value takes its default. */
export function readColors(raw: unknown): Colors {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_COLORS;
  const record = raw as Record<string, unknown>;
  return Object.fromEntries(
    COLOR_KEYS.map((key) => {
      const value = record[key];
      return [key, isHexColor(value) ? value.toLowerCase() : DEFAULT_COLORS[key]];
    }),
  ) as Colors;
}

/** Writes the colours to the page, where the board, the pieces and the arrows read them. */
export function applyColors(root: HTMLElement, colors: Colors): void {
  for (const key of COLOR_KEYS) root.style.setProperty(COLOR_VARS[key], colors[key]);
}

/** The fill and outline of one side's pieces, for drawings that cannot read CSS variables (exported images and clips). */
export function pieceColors(colors: Colors, side: 'white' | 'black'): PieceColors {
  return side === 'white'
    ? { fill: colors.whiteFill, stroke: colors.whiteStroke }
    : { fill: colors.blackFill, stroke: colors.blackStroke };
}

/** The same colours as CSS variables, for drawings that live in the page (previews, the editor's tray). */
export const CSS_PIECE_COLORS: Readonly<Record<'white' | 'black', PieceColors>> = {
  white: { fill: 'var(--piece-white-fill)', stroke: 'var(--piece-white-stroke)' },
  black: { fill: 'var(--piece-black-fill)', stroke: 'var(--piece-black-stroke)' },
};

/** A ready-made pair of piece colours. */
export interface PiecePalette {
  readonly id: string;
  readonly colors: Pick<Colors, 'whiteFill' | 'whiteStroke' | 'blackFill' | 'blackStroke'>;
}

export const PIECE_PALETTES: readonly PiecePalette[] = [
  {
    id: 'classic',
    colors: {
      whiteFill: DEFAULT_COLORS.whiteFill,
      whiteStroke: DEFAULT_COLORS.whiteStroke,
      blackFill: DEFAULT_COLORS.blackFill,
      blackStroke: DEFAULT_COLORS.blackStroke,
    },
  },
  {
    id: 'ivory',
    colors: {
      whiteFill: '#f8f2e2',
      whiteStroke: '#2b1d10',
      blackFill: '#2a211b',
      blackStroke: '#e6d8b8',
    },
  },
  {
    id: 'gold',
    colors: {
      whiteFill: '#f0d27a',
      whiteStroke: '#3a2a06',
      blackFill: '#223a63',
      blackStroke: '#d4e3ff',
    },
  },
  {
    id: 'contrast',
    colors: {
      whiteFill: '#ffffff',
      whiteStroke: '#000000',
      blackFill: '#000000',
      blackStroke: '#ffffff',
    },
  },
  {
    id: 'coral',
    colors: {
      whiteFill: '#ffb9a0',
      whiteStroke: '#4d1f12',
      blackFill: '#1f6f78',
      blackStroke: '#d9f4f0',
    },
  },
  {
    id: 'sage',
    colors: {
      whiteFill: '#dfe8d3',
      whiteStroke: '#26361f',
      blackFill: '#5a2335',
      blackStroke: '#f1d9e0',
    },
  },
];

/** The palette whose four piece colours the given colours match, if any. */
export function matchingPalette(colors: Colors): PiecePalette | undefined {
  return PIECE_PALETTES.find((palette) =>
    (Object.keys(palette.colors) as (keyof PiecePalette['colors'])[]).every(
      (key) => palette.colors[key] === colors[key],
    ),
  );
}

/** The colours with one palette's piece colours; the marks and arrows are kept. */
export const withPalette = (colors: Colors, palette: PiecePalette): Colors => ({
  ...colors,
  ...palette.colors,
});
