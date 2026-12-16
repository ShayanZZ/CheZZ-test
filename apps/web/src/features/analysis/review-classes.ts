import type { MoveClass } from '@chezz/analysis';
import type { MessageKey } from '../../i18n';

/** Symbols used in the move list and on the board (the standard annotation signs where one exists). */
export const CLASS_GLYPH: Readonly<Record<MoveClass, string>> = {
  great: '!',
  best: '★',
  excellent: '✓',
  good: '',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
  book: '',
  forced: '',
};

/** Classes that get a symbol in the move list and on the board: the ones worth a second look. */
const MARKED: ReadonlySet<MoveClass> = new Set(['great', 'inaccuracy', 'mistake', 'blunder']);

export const isMarked = (move: MoveClass): boolean => MARKED.has(move);

/** The moves "previous / next mistake" stops at. Inaccuracies are left out on purpose: they are too frequent. */
export const isMistake = (move: MoveClass): boolean => move === 'mistake' || move === 'blunder';

export const CLASS_LABEL: Readonly<Record<MoveClass, MessageKey>> = {
  great: 'review.class.great',
  best: 'review.class.best',
  excellent: 'review.class.excellent',
  good: 'review.class.good',
  inaccuracy: 'review.class.inaccuracy',
  mistake: 'review.class.mistake',
  blunder: 'review.class.blunder',
  book: 'review.class.book',
  forced: 'review.class.forced',
};

export const CLASS_TIP: Readonly<Record<MoveClass, MessageKey>> = {
  great: 'review.class.great.tip',
  best: 'review.class.best.tip',
  excellent: 'review.class.excellent.tip',
  good: 'review.class.good.tip',
  inaccuracy: 'review.class.inaccuracy.tip',
  mistake: 'review.class.mistake.tip',
  blunder: 'review.class.blunder.tip',
  book: 'review.class.book.tip',
  forced: 'review.class.forced.tip',
};

/**
 * The index of the closest move before (`direction` -1) or after (+1) `from` whose class counts as a mistake.
 * Indices are positions in the reviewed line: 0 is the start position, `i` the position after move `i`, so the move
 * with index `i - 1` in `classes` led to it. `from` may be -1 for "not in the reviewed line": the search then
 * starts at the end it is heading away from.
 */
export function findMistake(
  classes: readonly MoveClass[],
  from: number,
  direction: -1 | 1,
): number | undefined {
  const start = from < 0 ? (direction > 0 ? 0 : classes.length + 1) : from;
  for (let at = start + direction; at >= 1 && at <= classes.length; at += direction) {
    const move = classes[at - 1];
    if (move && isMistake(move)) return at;
  }
  return undefined;
}
