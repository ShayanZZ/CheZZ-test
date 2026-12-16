import type { Color, Position } from './types';
import { otherColor } from './position';

export type Termination =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient-material'
  | 'fivefold-repetition'
  | 'seventy-five-move'
  | 'threefold-repetition'
  | 'fifty-move'
  | 'resignation'
  | 'agreement'
  | 'timeout'
  | 'timeout-insufficient-material'
  | 'abandonment'
  /** A finished game read from a record that does not say how it ended (a PGN with only a Result tag). */
  | 'unspecified';

export type ResultTag = '1-0' | '0-1' | '1/2-1/2';

export interface GameOutcome {
  readonly result: ResultTag;
  readonly winner: Color | undefined;
  readonly termination: Termination;
}

export const resultTag = (winner: Color | undefined): ResultTag =>
  winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2';

/** The outcome a record states: its result, and how it ended when that is known. */
export function outcomeOfResult(
  result: ResultTag,
  termination: Termination = 'unspecified',
): GameOutcome {
  const winner = result === '1-0' ? 'white' : result === '0-1' ? 'black' : undefined;
  return { result, winner, termination };
}

const win = (winner: Color, termination: Termination): GameOutcome => ({
  result: resultTag(winner),
  winner,
  termination,
});
const draw = (termination: Termination): GameOutcome => ({
  result: '1/2-1/2',
  winner: undefined,
  termination,
});

/**
 * Outcomes that end the game by themselves (FIDE): checkmate, stalemate, dead position by material,
 * fivefold repetition and the seventy-five-move rule. `repetitions` counts how often the current
 * position has occurred, including now.
 */
export function automaticOutcome(position: Position, repetitions: number): GameOutcome | undefined {
  if (position.isCheckmate()) return win(otherColor(position.turn), 'checkmate');
  if (position.isStalemate()) return draw('stalemate');
  if (position.isInsufficientMaterial()) return draw('insufficient-material');
  if (repetitions >= 5) return draw('fivefold-repetition');
  if (position.halfmoves >= 150) return draw('seventy-five-move');
  return undefined;
}

/** Draws a player may claim (threefold repetition, fifty-move rule), if any. */
export function claimableDraw(position: Position, repetitions: number): GameOutcome | undefined {
  if (repetitions >= 3) return draw('threefold-repetition');
  if (position.halfmoves >= 100) return draw('fifty-move');
  return undefined;
}

export const resignation = (loser: Color): GameOutcome => win(otherColor(loser), 'resignation');
export const drawByAgreement = (): GameOutcome => draw('agreement');
export const abandonment = (leaver: Color): GameOutcome => win(otherColor(leaver), 'abandonment');

/** The flagged player loses, unless the opponent cannot possibly win on material (then it is a draw). */
export function timeoutOutcome(position: Position, flagged: Color): GameOutcome {
  const opponent = otherColor(flagged);
  return position.hasInsufficientMaterial(opponent)
    ? draw('timeout-insufficient-material')
    : win(opponent, 'timeout');
}
