import type { RatingScale } from '@chezz/engine';
import {
  openingOfLine,
  positionHash,
  type GameReview,
  type ReviewPreset,
  type SideSummary,
} from '@chezz/analysis';
import {
  Game,
  fromPgn,
  pgnDate,
  toPgn,
  type Color,
  type ResultTag,
  type Termination,
  type TimeControl,
} from '@chezz/core';
import type { SavedGame } from '../../storage/saved-game';
import { controlLabel } from '../play/setup';

/** Where a game came from: played against the engine, played by two people, or read from PGN text. */
export type GameSource = 'engine' | 'local' | 'imported';

export type ResultMark = ResultTag | '*';

/**
 * What a finished review leaves with its game: the numbers of the summary (accuracy, average loss, how many moves fell
 * into each class), not the evaluations themselves. Opening the game on the analysis board reviews it again from the
 * engine cache or the engine.
 */
export interface StoredReview {
  readonly effort: ReviewPreset;
  /** Identifies the engine build behind the evaluations (see `reviewEngineId`). */
  readonly engine: string;
  /** Milliseconds since 1970: when the review finished. */
  readonly at: number;
  readonly summary: Record<Color, SideSummary>;
}

/** The part of a finished review that is kept with its game. */
export function storedReview(
  review: GameReview,
  effort: ReviewPreset,
  engine: string,
  at: number = Date.now(),
): StoredReview {
  return { effort, engine, at, summary: review.summary };
}

/**
 * One game in the library. The PGN is the record itself (moves, variations, comments, tags); everything else is
 * copied out of it so the list can be searched and sorted without parsing every game.
 */
export interface LibraryGame {
  readonly id: string;
  readonly pgn: string;
  readonly white: string;
  readonly black: string;
  /** `*` while the game was left unfinished or the PGN does not say. */
  readonly result: ResultMark;
  readonly termination?: Termination;
  readonly source: GameSource;
  /** Games against the engine: the side the person played. */
  readonly playerColor?: Color;
  /** Games against the engine: its approximate Elo. */
  readonly level?: number;
  /** Which site's rating `level` is (games saved before the choice existed have none: Chess.com). */
  readonly scale?: RatingScale;
  /** Clock as shown in the new-game dialog, for example `5 + 3`. */
  readonly control?: string;
  /** Half-moves in the main line. */
  readonly plies: number;
  /** Name of the opening the main line reaches, when it has one. */
  readonly opening?: string;
  /** Milliseconds since 1970: when it was played (imports: the PGN's Date tag, else the time of import). */
  readonly playedAt: number;
  /** Identifies the moves and players, so the same game is not imported twice. */
  readonly key: string;
  /** Length of the PGN text, for the storage note. */
  readonly size: number;
  /** The latest review of the main line, when there is one. */
  readonly review?: StoredReview;
}

/** What is known about a game that was played here. */
export interface PlayedDetails {
  source: 'engine' | 'local';
  playerColor: Color;
  level: number;
  scale: RatingScale;
  time: TimeControl | undefined;
  playedAt: number;
}

/** A game with fewer half-moves than this was never really started and is not kept when it is left unfinished. */
export const MIN_KEPT_PLIES = 2;

const RESULTS: readonly string[] = ['1-0', '0-1', '1/2-1/2'];

const resultOf = (tag: string | undefined): ResultMark =>
  tag !== undefined && RESULTS.includes(tag) ? (tag as ResultTag) : '*';

function newId(): string {
  const random = globalThis.crypto as Crypto | undefined;
  return typeof random?.randomUUID === 'function'
    ? random.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const DATE = /^(\d{4})\.(\d{2})\.(\d{2})$/;

/** The PGN Date tag as a time (UTC midnight), or `fallback` when it is missing or has unknown parts (`2024.??.??`). */
function playedAtOf(game: Game, fallback: number): number {
  const match = DATE.exec(game.headers.get('Date') ?? '');
  if (!match) return fallback;
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(time) ? fallback : time;
}

/** `300+3` (seconds plus increment) as `5 + 3`; anything else in the TimeControl tag is not shown. */
function controlOfTag(tag: string | undefined): string | undefined {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(tag ?? '');
  if (!match) return undefined;
  const minutes = Number(match[1]) / 60;
  const increment = Number(match[2] ?? 0);
  if (minutes <= 0) return undefined;
  const shown = Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
  return increment === 0 ? `${shown} min` : `${shown} + ${increment}`;
}

interface Details {
  source: GameSource;
  playedAt: number;
  playerColor?: Color;
  level?: number;
  scale?: RatingScale;
  control?: string;
}

/** Identifies the moves and players of a game: two records with the same key are the same game. */
export function keyOfGame(game: Game): string {
  return positionHash(
    [
      game.tree.root.fen,
      game.headers.get('White') ?? '?',
      game.headers.get('Black') ?? '?',
      game.headers.get('Date') ?? '',
      ...game.tree.mainline().map((node) => node.uci),
    ].join('|'),
  );
}

function build(game: Game, details: Details): LibraryGame {
  const outcome = game.outcome();
  const main = game.tree.mainline();
  const pgn = toPgn(game);
  const white = game.headers.get('White') ?? '?';
  const black = game.headers.get('Black') ?? '?';
  const opening = openingOfLine([game.tree.root.fen, ...main.map((node) => node.fen)]);
  const key = keyOfGame(game);
  return {
    id: newId(),
    pgn,
    white,
    black,
    result: outcome?.result ?? resultOf(game.headers.get('Result')),
    ...(outcome ? { termination: outcome.termination } : {}),
    source: details.source,
    ...(details.playerColor ? { playerColor: details.playerColor } : {}),
    ...(details.level === undefined ? {} : { level: details.level }),
    ...(details.scale ? { scale: details.scale } : {}),
    ...(details.control ? { control: details.control } : {}),
    plies: main.length,
    ...(opening ? { opening: opening.name } : {}),
    playedAt: details.playedAt,
    key,
    size: pgn.length,
  };
}

/** The record of a game played here, finished or not. Writes the PGN tags that say who played and when. */
export function entryFromPlayed(game: Game, played: PlayedDetails): LibraryGame {
  const engine = played.source === 'engine';
  const { headers } = game;
  headers.set('Event', engine ? 'Game against the engine' : 'Two-player game');
  headers.set('Site', 'CheZZ');
  headers.set('Date', pgnDate(new Date(played.playedAt)));
  headers.set(
    'White',
    engine ? (played.playerColor === 'white' ? 'Player' : 'CheZZ engine') : 'White',
  );
  headers.set(
    'Black',
    engine ? (played.playerColor === 'black' ? 'Player' : 'CheZZ engine') : 'Black',
  );
  if (engine)
    headers.set(played.playerColor === 'white' ? 'BlackElo' : 'WhiteElo', String(played.level));
  if (played.time) {
    const seconds = Math.round(played.time.initialMs / 1000);
    headers.set('TimeControl', `${seconds}+${Math.round(played.time.incrementMs / 1000)}`);
  }
  const control = played.time ? controlLabel(played.time) : undefined;
  return build(game, {
    source: played.source,
    playedAt: played.playedAt,
    ...(engine
      ? { playerColor: played.playerColor, level: played.level, scale: played.scale }
      : {}),
    ...(control ? { control } : {}),
  });
}

/** Replays a stored unfinished game (see `storage/saved-game.ts`). */
export function gameFromSaved(saved: SavedGame): Game {
  const parsed = saved.fen ? Game.fromFen(saved.fen) : undefined;
  const game = parsed?.ok ? parsed.value : Game.standard();
  for (const uci of saved.moves) if (!game.playUci(uci)) break;
  return game;
}

export function entryFromSaved(saved: SavedGame): LibraryGame {
  return entryFromPlayed(gameFromSaved(saved), {
    source: saved.setup.mode,
    playerColor: saved.playerColor,
    level: saved.setup.level,
    scale: saved.setup.scale,
    time: saved.setup.time,
    playedAt: saved.savedAt > 0 ? saved.savedAt : Date.now(),
  });
}

export interface PgnEntries {
  entries: LibraryGame[];
  /** Games in the text beyond `limit`; they were left out. */
  beyondLimit: number;
  /** Games without a single move; they were left out. */
  empty: number;
  /** Problems the reader met (an illegal move cut a line short, for example). */
  warnings: number;
}

/** The most games taken from one import, so a whole database file cannot fill the device by accident. */
export const IMPORT_LIMIT = 1000;

/** Reads PGN text with one or many games. `undefined` when there is no game in the text. */
export function entriesFromPgn(
  text: string,
  now: number,
  limit: number = IMPORT_LIMIT,
): PgnEntries | undefined {
  const parsed = fromPgn(text);
  if (!parsed.ok) return undefined;
  const entries: LibraryGame[] = [];
  let empty = 0;
  for (const game of parsed.value.games.slice(0, limit)) {
    if (game.tree.mainline().length === 0) {
      empty += 1;
      continue;
    }
    const control = controlOfTag(game.headers.get('TimeControl'));
    entries.push(
      build(game, {
        source: 'imported',
        playedAt: playedAtOf(game, now),
        ...(control ? { control } : {}),
      }),
    );
  }
  return {
    entries,
    beyondLimit: Math.max(0, parsed.value.games.length - limit),
    empty,
    warnings: parsed.value.warnings.length,
  };
}

/** What the game meant for the person: only games against the engine have a side that is theirs. */
export function outcomeForPerson(
  entry: LibraryGame,
): 'win' | 'loss' | 'draw' | 'unfinished' | undefined {
  if (entry.result === '*') return 'unfinished';
  if (entry.source !== 'engine' || !entry.playerColor) return undefined;
  if (entry.result === '1/2-1/2') return 'draw';
  const whiteWon = entry.result === '1-0';
  return whiteWon === (entry.playerColor === 'white') ? 'win' : 'loss';
}

/** The games joined into one PGN file, a blank line between them. */
export const joinPgn = (games: readonly LibraryGame[]): string =>
  `${games.map((entry) => entry.pgn.trim()).join('\n\n')}\n`;
