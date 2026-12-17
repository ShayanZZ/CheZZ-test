/** How a played move compares with the engine's choice. */
export type MoveClass =
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'book'
  | 'forced';

/** All classes, from best to worst (`book` and `forced` last: they say nothing about the engine's view of quality). */
export const MOVE_CLASSES: readonly MoveClass[] = [
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
  'book',
  'forced',
];

/**
 * Thresholds in win-percentage points given away by the move (the mover's expected score before minus after).
 * An initial calibration, written so the owner can tune it after looking at real reviews.
 */
export interface ClassifyThresholds {
  /** Below this a move that is not the engine's first choice is still excellent. */
  excellentBelow: number;
  goodBelow: number;
  inaccuracyBelow: number;
  mistakeBelow: number;
  /** A move in the book is rated `book` while it loses less than this; a theory move that loses more is rated on its loss. */
  bookBelow: number;
  /**
   * Pawns given away also count, in hundredths: in a decided position the win percentage hardly moves when a whole
   * piece is lost.
   */
  mistakeCpLoss: number;
  blunderCpLoss: number;
  /** The engine's first choice is a great move when the second-best line is at least this much worse. */
  onlyMoveGap: number;
  /** No great move when the mover already had at least this win percentage: finding a win there is expected. */
  alreadyWonAbove: number;
}

export const DEFAULT_THRESHOLDS: ClassifyThresholds = {
  excellentBelow: 2,
  goodBelow: 5,
  inaccuracyBelow: 10,
  mistakeBelow: 20,
  bookBelow: 5,
  mistakeCpLoss: 250,
  blunderCpLoss: 400,
  onlyMoveGap: 15,
  alreadyWonAbove: 95,
};

export interface ClassifyInput {
  /** The move played, in UCI. */
  played: string;
  /** The engine's first choice in the position before the move. */
  best: string | null;
  /** Win-percentage points the move gave away (0 or more). */
  winLoss: number;
  /** The side to move had exactly one legal move. */
  forced: boolean;
  /** Win-percentage points between the engine's first and second line, when it produced two. */
  gapToSecond?: number | undefined;
  /** The mover's win percentage before the move, when known. */
  winBefore?: number | undefined;
  /** The position after the move is a named opening position. */
  book?: boolean | undefined;
  /** Unclamped centipawns the move gave away; absent when a mate score is involved. */
  materialLoss?: number | undefined;
}

export function classifyMove(
  { played, best, winLoss, forced, gapToSecond, winBefore, book, materialLoss = 0 }: ClassifyInput,
  t: ClassifyThresholds = DEFAULT_THRESHOLDS,
): MoveClass {
  if (forced) return 'forced';
  if (book && winLoss < t.bookBelow) return 'book';
  if (best !== null && played === best) {
    const decided = winBefore !== undefined && winBefore >= t.alreadyWonAbove;
    return !decided && gapToSecond !== undefined && gapToSecond >= t.onlyMoveGap ? 'great' : 'best';
  }
  if (materialLoss >= t.blunderCpLoss) return 'blunder';
  if (materialLoss >= t.mistakeCpLoss && winLoss < t.mistakeBelow) return 'mistake';
  if (winLoss < t.excellentBelow) return 'excellent';
  if (winLoss < t.goodBelow) return 'good';
  if (winLoss < t.inaccuracyBelow) return 'inaccuracy';
  if (winLoss < t.mistakeBelow) return 'mistake';
  return 'blunder';
}
