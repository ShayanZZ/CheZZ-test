import { matchingPalette, ownPieces, readPieces, type OwnPieces } from './colors';
import { convertLevel, minLevel } from '@chezz/engine';
import { signal } from '@preact/signals';
import { DEFAULT_THRESHOLDS, type ClassifyThresholds, type ReviewPreset } from '@chezz/analysis';
import { DEFAULT_PIECE_SET_ID, PIECE_SETS } from '@chezz/pieces';
import { timeControl } from '@chezz/core';
import {
  DEFAULT_SOUND_SET,
  SOUND_GROUPS,
  SOUND_SETS,
  type SoundGroup,
  type SoundSetId,
} from '../audio/sounds';
import { PACKS_SUPPORTED } from '../engine/engine-files';
import { DEFAULT_COLORS, readColors, type Colors } from './colors';
import { DEFAULT_SETUP, MAX_LEVEL, type GameSetup } from '../features/play/setup';

/** Bump when the stored shape changes and add a step to `migrate`. */
export const SETTINGS_VERSION = 8;
const STORAGE_KEY = 'chezz.settings';

/** Board color presets, then `custom`: the two square colors the person picked (`Settings.customBoard`). */
export const BOARD_THEMES = [
  'sage',
  'green',
  'eucalyptus',
  'olive',
  'teal',
  'ocean',
  'slate',
  'navy',
  'crescent',
  'graphite',
  'ink',
  'stone',
  'mocha',
  'brown',
  'clay',
  'burgundy',
  'plum',
  'mauve',
  'dusk',
  'custom',
] as const;
export type BoardTheme = (typeof BOARD_THEMES)[number];

/** The colors of the `custom` board, as `#rrggbb`. */
export interface CustomBoard {
  light: string;
  dark: string;
}
/** The custom board starts black and white. (Before m5u it started with the old Green colors: `readCustomBoard` moves those too.) */
export const DEFAULT_CUSTOM_BOARD: CustomBoard = { light: '#ffffff', dark: '#000000' };
const OLD_CUSTOM_BOARD: CustomBoard = { light: '#eeeed2', dark: '#769656' };
/** Presets that were replaced by modern muted ones, and what a saved board becomes. */
const RENAMED_THEMES: Record<string, BoardTheme> = {
  walnut: 'brown',
  purple: 'mauve',
  rose: 'clay',
  midnight: 'teal',
  sand: 'stone',
  ice: 'slate',
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const readCustomBoard = (raw: unknown): CustomBoard => {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_CUSTOM_BOARD;
  const { light, dark } = raw as Record<string, unknown>;
  if (
    typeof light === 'string' &&
    typeof dark === 'string' &&
    light.toLowerCase() === OLD_CUSTOM_BOARD.light &&
    dark.toLowerCase() === OLD_CUSTOM_BOARD.dark
  )
    return DEFAULT_CUSTOM_BOARD;
  return {
    light:
      typeof light === 'string' && HEX_COLOR.test(light)
        ? light.toLowerCase()
        : DEFAULT_CUSTOM_BOARD.light,
    dark:
      typeof dark === 'string' && HEX_COLOR.test(dark)
        ? dark.toLowerCase()
        : DEFAULT_CUSTOM_BOARD.dark,
  };
};

/** Depth limits offered for live analysis; 0 means "until stopped". */
export const ANALYSIS_DEPTHS = [14, 18, 22, 26, 0] as const;
export const MAX_ANALYSIS_LINES = 5;

/** How thoroughly a full-game review searches each position, from fastest to deepest. */
export const REVIEW_EFFORTS = [
  'quick',
  'standard',
  'deep',
] as const satisfies readonly ReviewPreset[];

/**
 * The analysis engine, from gentlest to strongest. `light`: compact neural network, one thread, a shallow search, gentle on
 * the battery. `standard`: compact neural network on every thread the device allows, at the chosen depth. `full`: the same
 * with Stockfish's full neural network, which is a one-time download (until then it behaves like `standard`).
 */
export const ENGINE_POWERS = ['light', 'standard', 'full'] as const;
export type EnginePower = (typeof ENGINE_POWERS)[number];

/** Phones (a touch screen as the main pointer) start with the gentler search; the person can switch to `standard` or `full` any time. */
export function defaultPower(): EnginePower {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
    ? 'light'
    : 'standard';
}

/** The thresholds a person can tune: the win-percentage points a move may give away and still earn each rating. */
export const RATING_KEYS = [
  'excellentBelow',
  'goodBelow',
  'inaccuracyBelow',
  'mistakeBelow',
] as const;
export type RatingKey = (typeof RATING_KEYS)[number];
export type RatingThresholds = Record<RatingKey, number>;
export const RATING_STEP = 0.5;
export const RATING_MAX = 60;

export const DEFAULT_RATINGS: RatingThresholds = {
  excellentBelow: DEFAULT_THRESHOLDS.excellentBelow,
  goodBelow: DEFAULT_THRESHOLDS.goodBelow,
  inaccuracyBelow: DEFAULT_THRESHOLDS.inaccuracyBelow,
  mistakeBelow: DEFAULT_THRESHOLDS.mistakeBelow,
};

/** The full set of thresholds a review uses: the tunable four plus the engine's fixed ones. */
export const ratingThresholds = (ratings: RatingThresholds): ClassifyThresholds => ({
  ...DEFAULT_THRESHOLDS,
  ...ratings,
});

/** Sets one threshold and keeps the four in strictly rising order, one step apart at least, within 0 to the maximum. */
export function setRating(
  ratings: RatingThresholds,
  key: RatingKey,
  value: number,
): RatingThresholds {
  const count = RATING_KEYS.length;
  const index = RATING_KEYS.indexOf(key);
  const values = RATING_KEYS.map((name) => ratings[name]);
  const low = (index + 1) * RATING_STEP;
  const high = RATING_MAX - (count - 1 - index) * RATING_STEP;
  values[index] = Math.min(high, Math.max(low, Math.round(value / RATING_STEP) * RATING_STEP));
  for (let i = index + 1; i < count; i++) {
    values[i] = Math.max(values[i] ?? 0, (values[i - 1] ?? 0) + RATING_STEP);
  }
  for (let i = index - 1; i >= 0; i--) {
    values[i] = Math.min(values[i] ?? 0, (values[i + 1] ?? 0) - RATING_STEP);
  }
  return Object.fromEntries(RATING_KEYS.map((name, i) => [name, values[i]])) as RatingThresholds;
}

function readRatings(raw: unknown): RatingThresholds {
  if (!isRecord(raw)) return DEFAULT_RATINGS;
  const ratings = { ...DEFAULT_RATINGS };
  let previous = 0;
  for (const key of RATING_KEYS) {
    const value = raw[key];
    const valid =
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value > previous &&
      value <= RATING_MAX;
    if (!valid) return DEFAULT_RATINGS;
    ratings[key] = value;
    previous = value;
  }
  // The former default blunder cut-off (15) was never chosen by the person: move it to Chess.com's 20.
  return ratings.mistakeBelow === 15
    ? { ...ratings, mistakeBelow: DEFAULT_RATINGS.mistakeBelow }
    : ratings;
}

export interface AnalysisSettings {
  /** Number of engine lines shown (1 to 5). */
  lines: number;
  /** Search depth after which live analysis stops by itself; 0 searches until stopped. */
  depth: number;
  /** Draw the engine's preferred moves as arrows on the board. */
  arrows: boolean;
  /** Search effort per position when reviewing a whole game. */
  reviewEffort: ReviewPreset;
  /** How hard the engine works: see `EnginePower`. */
  power: EnginePower;
  /** Where each move rating of a game review starts, in win-percentage points given away. */
  ratings: RatingThresholds;
  /** The warning about heat and battery (shown on phones before analysis opens) was dismissed for good. */
  heatNoticeSeen: boolean;
}

export const DEFAULT_ANALYSIS: AnalysisSettings = {
  lines: 1,
  depth: 22,
  arrows: true,
  reviewEffort: 'standard',
  power: defaultPower(),
  ratings: DEFAULT_RATINGS,
  heatNoticeSeen: false,
};

/** Which groups of sound effects are on (the master switch `Settings.sound` is separate). */
export type SoundEvents = Record<SoundGroup, boolean>;
export const DEFAULT_SOUND_EVENTS: SoundEvents = Object.fromEntries(
  SOUND_GROUPS.map((group) => [group, true]),
) as SoundEvents;

export interface Settings {
  pieceSet: string;
  boardTheme: BoardTheme;
  /** The colors used when `boardTheme` is `custom`. */
  customBoard: CustomBoard;
  /** Every custom board the person keeps; `customBoard` is the one in use. */
  customBoards: readonly CustomBoard[];
  /** Whether the person's own piece colors are selected, the ones in use, and every saved one. */
  customPieceOn: boolean;
  customPiece: OwnPieces;
  customPieces: readonly OwnPieces[];
  /** Piece, square-mark and arrow colors (the board squares have their own setting above). */
  colors: Colors;
  coordinates: boolean;
  /** Dots on the squares a selected piece can move to. */
  legalMoves: boolean;
  animations: boolean;
  sound: boolean;
  /** Which recorded set the effects come from (`clack`, `wood` or `felt`). */
  soundSet: SoundSetId;
  volume: number;
  /** Which kinds of event make a sound, when `sound` is on. */
  soundEvents: SoundEvents;
  /** Short vibrations for moves and other events (on devices that can vibrate; works with sound off). */
  haptics: boolean;
  /** The choices in the new-game dialog, kept for the next game. */
  setup: GameSetup;
  analysis: AnalysisSettings;
}

export const DEFAULT_SETTINGS: Settings = {
  pieceSet: DEFAULT_PIECE_SET_ID,
  boardTheme: 'sage',
  customBoard: DEFAULT_CUSTOM_BOARD,
  customBoards: [DEFAULT_CUSTOM_BOARD],
  customPieceOn: false,
  customPiece: ownPieces(DEFAULT_COLORS),
  customPieces: [ownPieces(DEFAULT_COLORS)],
  colors: DEFAULT_COLORS,
  coordinates: true,
  legalMoves: true,
  animations: true,
  sound: true,
  soundSet: DEFAULT_SOUND_SET,
  volume: 0.7,
  soundEvents: DEFAULT_SOUND_EVENTS,
  haptics: false,
  setup: DEFAULT_SETUP,
  analysis: DEFAULT_ANALYSIS,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

export function readSetup(raw: unknown): GameSetup {
  if (!isRecord(raw)) return DEFAULT_SETUP;
  const mode = raw.mode === 'local' ? 'local' : 'engine';
  const color = raw.color === 'black' || raw.color === 'random' ? raw.color : 'white';
  const time = isRecord(raw.time)
    ? timeControl(
        clamp(raw.time.initialMs, 6_000, 36_000_000, 300_000) / 60_000,
        clamp(raw.time.incrementMs, 0, 300_000, 0) / 1000,
      )
    : undefined;
  // Levels stored before tournament Elo were online-site ratings: the same strength is kept.
  const stored = raw.scale === 'elo' || raw.scale === 'lichess' ? raw.scale : 'chesscom';
  const kept = Math.round(clamp(raw.level, minLevel(stored), MAX_LEVEL, DEFAULT_SETUP.level));
  return {
    mode,
    color,
    scale: 'elo',
    level:
      stored === 'elo' || raw.level === undefined
        ? raw.level === undefined
          ? DEFAULT_SETUP.level
          : kept
        : convertLevel(legacyTop(kept), stored, 'elo'),
    time,
    faceToFace: bool(raw.faceToFace, false),
  };
}

/** The top level used to be listed as 3190 (Stockfish's own Elo ceiling); it is now 3200, the unlimited engine. */
const legacyTop = (level: number): number => (level === 3190 ? MAX_LEVEL : level);

function readSoundEvents(raw: unknown): SoundEvents {
  if (!isRecord(raw)) return DEFAULT_SOUND_EVENTS;
  return Object.fromEntries(
    SOUND_GROUPS.map((group) => [group, bool(raw[group], true)]),
  ) as SoundEvents;
}

/** A stored Full means Standard where the full neural network cannot be stored (the single-file version). */
function readPower(raw: unknown): EnginePower {
  const power = ENGINE_POWERS.find((candidate) => candidate === raw) ?? DEFAULT_ANALYSIS.power;
  const packs = PACKS_SUPPORTED as boolean; // a build-time constant, widened so the check below is not flagged
  return power === 'full' && !packs ? 'standard' : power;
}

function readAnalysis(raw: unknown): AnalysisSettings {
  if (!isRecord(raw)) return DEFAULT_ANALYSIS;
  const depth = ANALYSIS_DEPTHS.find((d) => d === raw.depth);
  return {
    lines: Math.round(clamp(raw.lines, 1, MAX_ANALYSIS_LINES, DEFAULT_ANALYSIS.lines)),
    depth: depth ?? DEFAULT_ANALYSIS.depth,
    arrows: bool(raw.arrows, DEFAULT_ANALYSIS.arrows),
    reviewEffort:
      REVIEW_EFFORTS.find((effort) => effort === raw.reviewEffort) ?? DEFAULT_ANALYSIS.reviewEffort,
    power: readPower(raw.power),
    ratings: readRatings(raw.ratings),
    heatNoticeSeen: bool(raw.heatNoticeSeen, DEFAULT_ANALYSIS.heatNoticeSeen),
  };
}

/** Turns whatever is stored (any version, possibly damaged) into valid current settings. */
export function migrate(raw: unknown): Settings {
  if (!isRecord(raw)) return DEFAULT_SETTINGS;
  // Version 1 had no analysis settings and version 2 no review effort (both take their defaults). Future versions convert older shapes here.
  const pieceSet =
    typeof raw.pieceSet === 'string' && PIECE_SETS.some((set) => set.id === raw.pieceSet)
      ? raw.pieceSet
      : DEFAULT_SETTINGS.pieceSet;
  // Replaced presets: a saved one becomes its successor (Walnut was removed and the Green preset took its place in the list).
  const saved =
    typeof raw.boardTheme === 'string'
      ? (RENAMED_THEMES[raw.boardTheme] ?? raw.boardTheme)
      : raw.boardTheme;
  const theme = BOARD_THEMES.find((name) => name === saved) ?? DEFAULT_SETTINGS.boardTheme;
  const colors = readColors(raw.colors);
  const customPieceOn = bool(raw.customPieceOn, !matchingPalette(colors));
  const customPiece = readPieces(
    raw.customPiece,
    ownPieces(customPieceOn ? colors : DEFAULT_COLORS),
  );
  return {
    pieceSet,
    customPieceOn,
    customPiece,
    customPieces:
      Array.isArray(raw.customPieces) && raw.customPieces.length > 0
        ? raw.customPieces.map((saved: unknown) => readPieces(saved, customPiece))
        : [customPiece],
    boardTheme: theme,
    customBoard: readCustomBoard(raw.customBoard),
    customBoards:
      Array.isArray(raw.customBoards) && raw.customBoards.length > 0
        ? raw.customBoards.map(readCustomBoard)
        : [readCustomBoard(raw.customBoard)],
    colors: readColors(raw.colors),
    coordinates: bool(raw.coordinates, DEFAULT_SETTINGS.coordinates),
    legalMoves: bool(raw.legalMoves, DEFAULT_SETTINGS.legalMoves),
    animations: bool(raw.animations, DEFAULT_SETTINGS.animations),
    sound: bool(raw.sound, DEFAULT_SETTINGS.sound),
    soundSet: SOUND_SETS.find((id) => id === raw.soundSet) ?? DEFAULT_SETTINGS.soundSet,
    volume: clamp(raw.volume, 0, 1, DEFAULT_SETTINGS.volume),
    soundEvents: readSoundEvents(raw.soundEvents),
    haptics: bool(raw.haptics, DEFAULT_SETTINGS.haptics),
    setup: readSetup(raw.setup),
    analysis: readAnalysis(raw.analysis),
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadSettings(store: Store | undefined): Settings {
  try {
    const text = store?.getItem(STORAGE_KEY);
    if (!text) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(text);
    const settings = migrate(isRecord(parsed) ? parsed.settings : undefined);
    // Version 4: one engine line by default (more lines cost more search time).
    const version = isRecord(parsed) && typeof parsed.version === 'number' ? parsed.version : 0;
    return version < 4 ? { ...settings, analysis: { ...settings.analysis, lines: 1 } } : settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(store: Store | undefined, settings: Settings): void {
  try {
    store?.setItem(STORAGE_KEY, JSON.stringify({ version: SETTINGS_VERSION, settings }));
  } catch {
    // Storage can be full or blocked (private mode); settings then last for this visit only.
  }
}

const browserStore = (): Store | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

/** The live settings. Components read `.value`; `updateSettings` changes and stores them. */
export const settings = signal<Settings>(loadSettings(browserStore()));

export function updateSettings(patch: Partial<Settings>): void {
  settings.value = { ...settings.value, ...patch };
  saveSettings(browserStore(), settings.value);
}

/** Changes some of the analysis settings and keeps the rest. */
export function updateAnalysis(patch: Partial<AnalysisSettings>): void {
  updateSettings({ analysis: { ...settings.value.analysis, ...patch } });
}
