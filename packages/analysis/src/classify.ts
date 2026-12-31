/**
 * Move classification, ported from Chesskit's `moveClassification.ts`
 * (https://github.com/GuillaumeSD/Chesskit, AGPL-3.0).
 */
export type MoveClass =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'book'
  | 'forced';

export const MOVE_CLASSES: readonly MoveClass[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
  'forced',
];

/** Win-percentage points a move may give away before it drops to the next rating. */
export interface ClassifyThresholds {
  excellentBelow: number;
  goodBelow: number;
  inaccuracyBelow: number;
  mistakeBelow: number;
}

export const DEFAULT_THRESHOLDS: ClassifyThresholds = {
  excellentBelow: 2,
  goodBelow: 5,
  inaccuracyBelow: 10,
  mistakeBelow: 20,
};

export interface ClassifyInput {
  /** The position after the move is a named opening position. */
  book: boolean;
  /** The side to move had exactly one legal move. */
  forced: boolean;
  /** The move is the engine's first choice. */
  isBest: boolean;
  /** The mover's win percentage before and after the move. */
  winBefore: number;
  winAfter: number;
  /** The mover's win percentage with the best other move. */
  alternative?: number | undefined;
  /** The engine's continuation leaves the mover behind in material. */
  sacrifice?: boolean | undefined;
  /** The move only takes back what was just taken. */
  recapture?: boolean | undefined;
  /** Win points the opponent's previous move gave away. */
  offered?: number | undefined;
  /** A short forced mate was available and this move lets it go. */
  missedMate?: boolean | undefined;
}

export function classifyMove(
  input: ClassifyInput,
  t: ClassifyThresholds = DEFAULT_THRESHOLDS,
): MoveClass {
  if (input.forced) return 'forced';
  const { winBefore, winAfter, alternative } = input;
  const loss = winBefore - winAfter;
  // Named lines include traps and jokes: theory that loses ground is rated on its loss.
  if (input.book && loss <= t.goodBelow) return 'book';
  // Brilliant and great: a sound move in a position that is neither lost nor won anyway.
  if (
    alternative !== undefined &&
    loss <= t.excellentBelow &&
    winAfter >= 50 &&
    alternative <= 97
  ) {
    if (input.sacrifice) return 'brilliant';
    const turned = winBefore < 50 && winAfter > 50 && -loss > 10;
    if (!input.recapture && (turned || winAfter - alternative > 10)) return 'great';
  }
  if (input.isBest) return 'best';
  // Miss: the chance goes, but the mover is no worse off than before the opponent's error.
  const offered = input.offered ?? 0;
  if (input.missedMate && winAfter >= 50) return 'miss';
  if (
    loss > t.inaccuracyBelow &&
    offered > t.inaccuracyBelow &&
    winAfter >= winBefore - offered - t.goodBelow
  )
    return 'miss';
  if (loss > t.mistakeBelow) return 'blunder';
  if (loss > t.inaccuracyBelow) return 'mistake';
  if (loss > t.goodBelow) return 'inaccuracy';
  return loss > t.excellentBelow ? 'good' : 'excellent';
}
