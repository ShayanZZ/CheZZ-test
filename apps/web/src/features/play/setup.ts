import type { Color, TimeControl } from '@chezz/core';
import { timeControl } from '@chezz/core';
import { TOP_LEVEL, convertLevel, minLevel, type RatingScale } from '@chezz/engine';

export type PlayMode = 'engine' | 'local';
export type ColorChoice = Color | 'random';

/** What the person chose in the new-game dialog. Stored as the default for the next game. */
export interface GameSetup {
  mode: PlayMode;
  /** Side played against the engine. */
  color: ColorChoice;
  /** Rating on the chosen site's scale; `TOP_LEVEL` is the engine without limits. */
  level: number;
  /** Which site's rating `level` is. */
  scale: RatingScale;
  /** `undefined`: no clock. */
  time: TimeControl | undefined;
  /** Two players sitting opposite each other: the game uses the Symmetric piece set, whose pieces read the same from both sides. */
  faceToFace: boolean;
}

export interface Level {
  id: string;
  elo: number;
}

/** Eight preset strengths as Chess.com ratings. Names live in the i18n catalog (`level.<id>`). */
export const LEVELS: readonly Level[] = [
  { id: 'beginner', elo: 400 },
  { id: 'novice', elo: 700 },
  { id: 'casual', elo: 1000 },
  { id: 'intermediate', elo: 1400 },
  { id: 'advanced', elo: 1800 },
  { id: 'expert', elo: 2200 },
  { id: 'master', elo: 2600 },
  { id: 'maximum', elo: TOP_LEVEL },
];

export const MIN_LEVEL = minLevel('elo');
export const MAX_LEVEL = TOP_LEVEL;

/** A preset's rating on the given scale (the same strength on both). */
export const presetElo = (level: Level, scale: RatingScale): number =>
  convertLevel(level.elo, 'elo', scale);

export const levelOf = (elo: number, scale: RatingScale): Level | undefined =>
  LEVELS.find((level) => presetElo(level, scale) === elo);

export interface TimePreset {
  id: string;
  /** `undefined`: untimed. */
  control: TimeControl | undefined;
  /** Short label such as "5 + 3". */
  label: string;
}

/** "10 min" without an increment, "5 + 3" with one. */
const presetLabel = (minutes: number, increment: number): string =>
  increment === 0 ? `${minutes} min` : `${minutes} + ${increment}`;

const preset = (minutes: number, increment: number): TimePreset => ({
  id: `${minutes}+${increment}`,
  control: timeControl(minutes, increment),
  label: presetLabel(minutes, increment),
});

/** The time controls offered, by speed (see `groupOf` in the new-game dialog): bullet, blitz, then rapid. */
export const TIME_PRESETS: readonly TimePreset[] = [
  { id: 'none', control: undefined, label: '' },
  preset(1, 0),
  preset(1, 1),
  preset(2, 1),
  preset(3, 2),
  preset(5, 0),
  preset(5, 5),
  preset(10, 0),
  preset(15, 10),
  preset(30, 0),
  preset(10, 5),
  preset(20, 0),
  preset(60, 0),
];

export const DEFAULT_SETUP: GameSetup = {
  mode: 'engine',
  color: 'white',
  level: 1500,
  scale: 'elo',
  time: undefined,
  faceToFace: false,
};

export const sameControl = (a: TimeControl | undefined, b: TimeControl | undefined): boolean =>
  a?.initialMs === b?.initialMs && a?.incrementMs === b?.incrementMs;

/** "5 + 3" (or "10 min") for a control, or an empty string for none. */
export const controlLabel = (control: TimeControl | undefined): string =>
  control ? presetLabel(control.initialMs / 60_000, control.incrementMs / 1000) : '';

/** Resolves "random" to a color (injectable randomness for tests). */
export const resolveColor = (choice: ColorChoice, random: () => number = Math.random): Color =>
  choice === 'random' ? (random() < 0.5 ? 'white' : 'black') : choice;
