import type { Color } from '@chezz/core';
import type { MoveClass } from './classify';
import { MOVE_CLASSES } from './classify';

/** What a side's moves add up to. */
export interface SideSummary {
  /** Moves played by this side (forced moves included). */
  moves: number;
  /** How many moves fell into each class. */
  counts: Record<MoveClass, number>;
  /** Game accuracy in percent; `null` when the side made no countable move. */
  accuracy: number | null;
  /** Average centipawn loss per countable move; `null` when there is none. */
  acpl: number | null;
}

/** The part of a reviewed move that the summary needs. */
export interface SummaryMove {
  mover: Color;
  classification: MoveClass;
  accuracy: number;
  cpLoss: number;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function standardDeviation(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
}

/**
 * Weight of each move for the game accuracy: moves played while the evaluation swings (a sharp phase) count
 * more than moves in a calm one, where almost any sensible move keeps the balance. The weight is the spread of
 * the win percentage over a short window starting at the move, bounded to 0.5 to 12.
 */
export function volatilityWeights(winPercents: readonly number[], moveCount: number): number[] {
  const window = clamp(Math.floor(winPercents.length / 10), 2, 8);
  return Array.from({ length: moveCount }, (_, i) =>
    clamp(standardDeviation(winPercents.slice(i, i + window)), 0.5, 12),
  );
}

/**
 * Game accuracy of one side: the average of the volatility-weighted mean and the harmonic mean of its move
 * accuracies. The harmonic mean lets a few bad moves pull the score down further than a plain average would.
 */
export function combineAccuracy(
  accuracies: readonly number[],
  weights: readonly number[],
): number | null {
  if (accuracies.length === 0) return null;
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const weighted = accuracies.reduce((sum, a, i) => sum + a * (weights[i] ?? 1), 0) / totalWeight;
  const harmonic = accuracies.length / accuracies.reduce((sum, a) => sum + 1 / Math.max(a, 0.1), 0);
  return (weighted + harmonic) / 2;
}

const emptyCounts = (): Record<MoveClass, number> =>
  Object.fromEntries(MOVE_CLASSES.map((c) => [c, 0])) as Record<MoveClass, number>;

/**
 * Summarises a reviewed game. `winPercents` has one entry per position (White's view, one more than moves).
 * Forced moves are counted but left out of accuracy and ACPL: they say nothing about the player's choices.
 */
export function summarize(
  moves: readonly SummaryMove[],
  winPercents: readonly number[],
): Record<Color, SideSummary> {
  const weights = volatilityWeights(winPercents, moves.length);
  const build = (side: Color): SideSummary => {
    const counts = emptyCounts();
    const accuracies: number[] = [];
    const sideWeights: number[] = [];
    let cpLoss = 0;
    let played = 0;
    for (const [i, move] of moves.entries()) {
      if (move.mover !== side) continue;
      played++;
      counts[move.classification]++;
      if (move.classification === 'forced') continue;
      accuracies.push(move.accuracy);
      sideWeights.push(weights[i] ?? 1);
      cpLoss += move.cpLoss;
    }
    return {
      moves: played,
      counts,
      accuracy: combineAccuracy(accuracies, sideWeights),
      acpl: accuracies.length === 0 ? null : cpLoss / accuracies.length,
    };
  };
  return { white: build('white'), black: build('black') };
}
