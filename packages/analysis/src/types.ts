import type { Color } from '@chezz/core';
import type { Score, Wdl } from '@chezz/engine';

/**
 * One evaluation, always from White's point of view (unlike UCI, which reports the side to move's view).
 * Plain data: safe to store, send across a worker boundary and cache.
 */
export interface EvalPoint {
  /** Engine-style score. Positive: White is better. Mate values: positive means White mates. */
  score: Score;
  /** White's expected score in percent (0 to 100), from the logistic win-probability curve. */
  winPercent: number;
  /** Centipawns from White's view, clamped to plus or minus 1000 (a mate maps to a large bounded value). */
  cp: number;
}

/** One principal variation of a position, from White's point of view. */
export interface AnalysisLine {
  /** 1 is the engine's preferred line. */
  rank: number;
  depth: number;
  selDepth?: number;
  score: Score;
  /** Win / draw / loss in permille for White (only when the engine was asked to report it). */
  wdl?: Wdl;
  nodes?: number;
  /** UCI moves, castling as the king moving two squares. */
  pv: string[];
}

/** A snapshot of an analysis, handed to `onUpdate` while the engine thinks and returned at the end. */
export interface PositionAnalysis {
  fen: string;
  turn: Color;
  /** Depth of the first line (lines of other ranks can be one depth behind while a search is running). */
  depth: number;
  /** Lines by rank, best first. */
  lines: AnalysisLine[];
  bestMove: string | null;
  /** True when the search was stopped (aborted) rather than finished within its limits. */
  stopped: boolean;
}

export type TerminalKind = 'checkmate' | 'stalemate' | 'insufficient-material';

/** The evaluation of one position as stored by a review and by the cache. */
export interface PositionEval {
  fen: string;
  turn: Color;
  /** Depth reached by the first line; 0 for a position that is already over. */
  depth: number;
  eval: EvalPoint;
  /** The engine's preferred move, `null` when the game is over in this position. */
  bestMove: string | null;
  /** The engine's lines (best first, principal variations shortened). Empty when the game is over. */
  lines: AnalysisLine[];
  /** Set when the game is over in this position; no engine was needed. */
  terminal?: TerminalKind;
}
