import type { Color } from '@chezz/core';
import type { Score } from '@chezz/engine';
import type { EvalPoint } from './types';

/** Centipawn values beyond this are treated alike (the curve is flat there anyway). */
export const CP_CLAMP = 1000;

/** Steepness of the win-probability curve: about 59 % at +1 pawn, 75 % at +3, 91 % at +7. */
const WIN_SLOPE = 0.00368208;

/** Converts a score reported for the side to move into one from White's point of view. */
export function toWhite(score: Score, turn: Color): Score {
  if (turn === 'white') return score;
  return { kind: score.kind, value: 0 - score.value };
}

/** Centipawns from the score's own point of view, bounded. Mates become large values, nearer mates larger. */
export function scoreToCentipawns(score: Score, clamp = CP_CLAMP): number {
  if (score.kind === 'cp') return Math.max(-clamp, Math.min(clamp, score.value));
  if (score.value === 0) return 0;
  return Math.sign(score.value) * (clamp - Math.min(Math.abs(score.value), 50) * 5);
}

/** Expected score in percent (0 to 100) for the side the score is given for. Mates are 0 or 100. */
export function winPercent(score: Score): number {
  if (score.kind === 'mate') {
    if (score.value === 0) return 50;
    return score.value > 0 ? 100 : 0;
  }
  const cp = scoreToCentipawns(score);
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_SLOPE * cp)) - 1);
}

/** Builds the stored form of an evaluation from a White-point-of-view score. */
export function evalPoint(score: Score): EvalPoint {
  return { score, winPercent: winPercent(score), cp: scoreToCentipawns(score) };
}

/** An evaluation of a checkmated position: the side to move has lost. */
export function checkmateEval(turn: Color): EvalPoint {
  return {
    score: { kind: 'mate', value: 0 },
    winPercent: turn === 'white' ? 0 : 100,
    cp: turn === 'white' ? -CP_CLAMP : CP_CLAMP,
  };
}

/** The evaluation of a drawn position (stalemate, dead position). */
export const DRAW_EVAL: EvalPoint = { score: { kind: 'cp', value: 0 }, winPercent: 50, cp: 0 };

/** Win percentage for `side` given a White-point-of-view evaluation. */
export const winPercentFor = (point: EvalPoint, side: Color): number =>
  side === 'white' ? point.winPercent : 100 - point.winPercent;

/** Centipawns for `side` given a White-point-of-view evaluation. */
export const centipawnsFor = (point: EvalPoint, side: Color): number =>
  side === 'white' ? point.cp : 0 - point.cp;

/**
 * Quality of one move from the win-percentage it gave away (0 = nothing, higher = more), as 0 to 100.
 * An exponential curve fitted so that small slips cost little and large ones cost nearly everything.
 */
export function moveAccuracy(winLoss: number): number {
  const raw =
    103.1668100711649 * Math.exp(-0.04354415386753951 * Math.max(0, winLoss)) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw));
}
