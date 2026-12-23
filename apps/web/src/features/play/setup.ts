import type { Color, TimeControl } from '@chezz/core';
import { timeControl } from '@chezz/core';
import { MAX_ELO, MIN_ELO } from '@chezz/engine';

export type PlayMode = 'engine' | 'local';
export type ColorChoice = Color | 'random';

/** What the person chose in the new-game dialog. Stored as the default for the next game. */
export interface GameSetup {
  mode: PlayMode;
  /** Side played against the engine. */
  color: ColorChoice;
  /** Approximate rating, comparable with chess.com and Lichess. */
  level: number;
  /** `undefined`: no clock. */
  time: TimeControl | undefined;
  /** Two players sitting opposite each other: the game uses the Symmetric piece set, whose pieces read the same from both sides. */
  faceToFace: boolean;
}

export interface Level {
  id: string;
  elo: number;
}

/** Eight preset strengths, from a first-time player to the unlimited engine. Names live in the i18n catalog (`level.<id>`). */
export const LEVELS: readonly Level[] = [
  { id: 'beginner', elo: 250 },
  { id: 'novice', elo: 500 },
  { id: 'casual', elo: 800 },
  { id: 'intermediate', elo: 1400 },
  { id: 'advanced', elo: 1800 },
  { id: 'expert', elo: 2300 },
  { id: 'master', elo: 2800 },
  { id: 'maximum', elo: MAX_ELO },
];

export const MIN_LEVEL = MIN_ELO;
export const MAX_LEVEL = MAX_ELO;

export const levelOf = (elo: number): Level | undefined =>
  LEVELS.find((level) => level.elo === elo);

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
  time: undefined,
  faceToFace: false,
};

export const sameControl = (a: TimeControl | undefined, b: TimeControl | undefined): boolean =>
  a?.initialMs === b?.initialMs && a?.incrementMs === b?.incrementMs;

/** "5 + 3" (or "10 min") for a control, or an empty string for none. */
export const controlLabel = (control: TimeControl | undefined): string =>
  control ? presetLabel(control.initialMs / 60_000, control.incrementMs / 1000) : '';

/** Resolves "random" to a colour (injectable randomness for tests). */
export const resolveColor = (choice: ColorChoice, random: () => number = Math.random): Color =>
  choice === 'random' ? (random() < 0.5 ? 'white' : 'black') : choice;
