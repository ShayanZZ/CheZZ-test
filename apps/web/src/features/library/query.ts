import type { LibraryGame, ResultMark } from './entry';

export type SourceFilter = 'all' | 'engine' | 'local' | 'imported';
export type ResultFilter = 'all' | ResultMark;
/** Games that have a review kept with them, or those that do not. */
export type ReviewFilter = 'all' | 'reviewed' | 'unreviewed';
export type SortKey =
  'newest' | 'oldest' | 'longest' | 'shortest' | 'accuracy-high' | 'accuracy-low';

export interface LibraryQuery {
  text: string;
  source: SourceFilter;
  result: ResultFilter;
  review: ReviewFilter;
  sort: SortKey;
}

export const SOURCES: readonly SourceFilter[] = ['all', 'engine', 'local', 'imported'];
export const RESULTS: readonly ResultFilter[] = ['all', '1-0', '0-1', '1/2-1/2', '*'];
export const REVIEWS: readonly ReviewFilter[] = ['all', 'reviewed', 'unreviewed'];
export const SORTS: readonly SortKey[] = [
  'newest',
  'oldest',
  'longest',
  'shortest',
  'accuracy-high',
  'accuracy-low',
];

export const DEFAULT_QUERY: LibraryQuery = {
  text: '',
  source: 'all',
  result: 'all',
  review: 'all',
  sort: 'newest',
};

const two = (n: number): string => String(n).padStart(2, '0');

/**
 * `2026-12-07`, the form a person types when they look for a day. A game played here counts in the person's own
 * time zone; an imported one only has a date (stored as UTC midnight), which must not move to another day.
 */
export function dayOf(entry: LibraryGame): string {
  const date = new Date(entry.playedAt);
  return entry.source === 'imported'
    ? date.toISOString().slice(0, 10)
    : `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function haystack(entry: LibraryGame): string {
  return [
    entry.white,
    entry.black,
    entry.opening ?? '',
    entry.result,
    dayOf(entry),
    entry.level === undefined ? '' : String(entry.level),
    entry.control ?? '',
    entry.source === 'engine'
      ? 'engine computer'
      : entry.source === 'local'
        ? 'two players'
        : 'imported',
  ]
    .join(' ')
    .toLowerCase();
}

/**
 * The accuracy a game is sorted by: the person's own side in a game against the engine, the average of both sides in any
 * other game. `undefined` when the game has no review or the review has no countable move.
 */
export function accuracyOf(entry: LibraryGame): number | undefined {
  const summary = entry.review?.summary;
  if (!summary) return undefined;
  const own = entry.playerColor ? summary[entry.playerColor].accuracy : undefined;
  if (own !== undefined && own !== null) return own;
  const both = [summary.white.accuracy, summary.black.accuracy].filter(
    (value): value is number => value !== null,
  );
  return both.length === 0 ? undefined : both.reduce((sum, value) => sum + value, 0) / both.length;
}

/** Orders by accuracy; games that have none go last whichever way the list runs. */
const byAccuracy =
  (direction: 1 | -1) =>
  (a: LibraryGame, b: LibraryGame): number => {
    const x = accuracyOf(a);
    const y = accuracyOf(b);
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return (y - x) * direction;
  };

const compare: Record<SortKey, (a: LibraryGame, b: LibraryGame) => number> = {
  newest: (a, b) => b.playedAt - a.playedAt,
  oldest: (a, b) => a.playedAt - b.playedAt,
  longest: (a, b) => b.plies - a.plies,
  shortest: (a, b) => a.plies - b.plies,
  'accuracy-high': byAccuracy(1),
  'accuracy-low': byAccuracy(-1),
};

/** The games that match, in the chosen order. Every word typed must appear somewhere in the game's details. */
export function queryGames(games: readonly LibraryGame[], query: LibraryQuery): LibraryGame[] {
  const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
  const order = compare[query.sort];
  return games
    .filter((entry) => query.source === 'all' || entry.source === query.source)
    .filter((entry) => query.result === 'all' || entry.result === query.result)
    .filter(
      (entry) =>
        query.review === 'all' || (query.review === 'reviewed') === (entry.review !== undefined),
    )
    .filter((entry) => {
      if (words.length === 0) return true;
      const text = haystack(entry);
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => order(a, b) || a.id.localeCompare(b.id));
}
