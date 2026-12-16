import type { Score } from '@chezz/engine';

/**
 * An evaluation as players read it, from White's point of view: `+0.34`, `-1.20`, `M3` (White mates in 3) or
 * `-M3` (Black mates in 3). `#` marks a position that is already checkmate.
 */
export function formatScore(score: Score): string {
  if (score.kind === 'mate') {
    if (score.value === 0) return '#';
    return score.value > 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const pawns = score.value / 100;
  const text = Math.abs(pawns).toFixed(2);
  if (score.value === 0) return text;
  return `${pawns > 0 ? '+' : '-'}${text}`;
}

/** The same as `formatScore` but without the sign, for the label drawn on the side that is ahead. */
export function formatMagnitude(score: Score): string {
  if (score.kind === 'mate') return score.value === 0 ? '#' : `M${Math.abs(score.value)}`;
  return Math.abs(score.value / 100).toFixed(1);
}

/** Who is ahead, as a coarse band for screen readers and the evaluation bar's description. */
export type EvalBand = 'equal' | 'slight' | 'clear' | 'decisive' | 'mate';

export function evalBand(score: Score): EvalBand {
  if (score.kind === 'mate') return 'mate';
  const pawns = Math.abs(score.value) / 100;
  if (pawns < 0.3) return 'equal';
  if (pawns < 1) return 'slight';
  if (pawns < 3) return 'clear';
  return 'decisive';
}

/** A game accuracy for display: `87.3`, or an en dash when a side made no countable move. */
export const formatAccuracy = (accuracy: number | null): string =>
  accuracy === null ? '–' : accuracy.toFixed(1);

/** Average centipawn loss for display: `23`, or an en dash when there is none. */
export const formatAcpl = (acpl: number | null): string =>
  acpl === null ? '–' : String(Math.round(acpl));
