import { destinations, positionFromFen } from '@chezz/core';
import type { Color, Game, Position, TreeNode } from '@chezz/core';
import type { EnginePool, SearchLimits } from '@chezz/engine';
import { analyzePosition, turnOfFen } from './analyzer';
import { evalCacheKey, fenKey } from './cache';
import type { EvalCache } from './cache';
import { DEFAULT_THRESHOLDS, classifyMove } from './classify';
import type { ClassifyThresholds, MoveClass } from './classify';
import {
  DRAW_EVAL,
  centipawnsFor,
  checkmateEval,
  evalPoint,
  moveAccuracy,
  winPercentFor,
} from './eval';
import { isPieceSacrifice, isSimpleRecapture } from './material';
import { isBookPosition } from './openings';
import { summarize } from './summary';
import type { SideSummary } from './summary';
import type { EvalPoint, PositionAnalysis, PositionEval, TerminalKind } from './types';

/** Search effort per position. Node counts do not depend on the device, so a review is reproducible. */
export const REVIEW_PRESETS = {
  quick: { nodes: 100_000 },
  standard: { nodes: 400_000 },
  deep: { nodes: 1_500_000 },
} as const satisfies Record<string, SearchLimits>;

export type ReviewPreset = keyof typeof REVIEW_PRESETS;

/** One position of the line being reviewed. The first has no move; every later one carries the move that led to it. */
export interface ReviewPosition {
  fen: string;
  uci?: string;
  san?: string;
}

/** The positions of a game's main line (or of the line ending at `end`), starting with the initial position. */
export function lineFromGame(game: Game, end?: TreeNode): ReviewPosition[] {
  const nodes = end ? game.tree.line(end) : game.tree.mainline();
  return [
    { fen: game.tree.root.fen },
    ...nodes.map((node) => ({ fen: node.fen, uci: node.uci, san: node.san })),
  ];
}

/** A review that may only use the cache found a position the cache does not hold (see `ReviewOptions.cacheOnly`). */
export class CacheMiss extends Error {
  constructor() {
    super('The cache does not hold every position of the line.');
    this.name = 'CacheMiss';
  }
}

export interface ReviewOptions {
  /** Search limits for every position. Default `REVIEW_PRESETS.standard`. */
  limits?: SearchLimits;
  /** Lines per position. At least 2 lets the review recognise great (only-move) plays. Default 2. */
  multiPv?: number;
  /** Move quality thresholds. */
  thresholds?: ClassifyThresholds;
  /** Where to keep finished positions. Without `engineId` nothing is cached. */
  cache?: { store: EvalCache; engineId: string };
  /**
   * Rate the line only from what the cache already holds: when one position is missing the review rejects with
   * `CacheMiss` before anything is searched. This is how a game that was reviewed before shows its marks at once.
   */
  cacheOnly?: boolean;
  signal?: AbortSignal;
  /** Called as positions get their evaluation (not in order): finished, total. */
  onProgress?: (done: number, total: number) => void;
  /** Called for every position index as soon as its evaluation is known, for drawing the graph while it runs. */
  onPosition?: (index: number, evaluation: PositionEval) => void;
}

export interface ReviewedMove {
  /** 1 for the first move of the line. */
  ply: number;
  mover: Color;
  uci: string;
  san?: string;
  /** The engine's first choice before the move (`null` only if it found none). */
  bestMove: string | null;
  before: EvalPoint;
  after: EvalPoint;
  /** Win-percentage points the mover gave away compared with the engine's choice (0 or more). */
  winLoss: number;
  /** Centipawns given away, bounded like `EvalPoint.cp` (0 or more). */
  cpLoss: number;
  /** 0 to 100. */
  accuracy: number;
  classification: MoveClass;
}

export interface GameReview {
  /** One evaluation per position, `positions[0]` being the start: the data of an evaluation graph. */
  positions: PositionEval[];
  /** One entry per move; `moves[i]` is the move between `positions[i]` and `positions[i + 1]`. */
  moves: ReviewedMove[];
  summary: Record<Color, SideSummary>;
  settings: { multiPv: number; limits: SearchLimits };
}

interface Job {
  key: string;
  fen: string;
  indices: number[];
}

function terminalOf(position: Position): TerminalKind | undefined {
  if (position.isCheckmate()) return 'checkmate';
  if (position.isStalemate()) return 'stalemate';
  if (position.isInsufficientMaterial()) return 'insufficient-material';
  return undefined;
}

function terminalEval(fen: string, kind: TerminalKind): PositionEval {
  const turn = turnOfFen(fen);
  return {
    fen,
    turn,
    depth: 0,
    eval: kind === 'checkmate' ? checkmateEval(turn) : DRAW_EVAL,
    bestMove: null,
    lines: [],
    terminal: kind,
  };
}

/** Principal variations kept per line in a review: enough to show the idea, small enough to store. */
const STORED_PV_PLIES = 10;

function toPositionEval(analysis: PositionAnalysis): PositionEval {
  const top = analysis.lines[0];
  if (!top) throw new Error(`The engine produced no evaluation for ${analysis.fen}`);
  return {
    fen: analysis.fen,
    turn: analysis.turn,
    depth: top.depth,
    eval: evalPoint(top.score),
    bestMove: top.pv[0] ?? analysis.bestMove,
    lines: analysis.lines.map((line) => ({ ...line, pv: line.pv.slice(0, STORED_PV_PLIES) })),
  };
}

const legalMoveCount = (position: Position): number =>
  [...destinations(position).values()].reduce((sum, targets) => sum + targets.length, 0);

/** Whether `side` has a forced mate of at most `within` moves (a delivered mate included). */
const mateFor = (point: EvalPoint, side: Color, within: number): boolean =>
  point.score.kind === 'mate' &&
  Math.abs(point.score.value) <= within &&
  winPercentFor(point, side) > 50;

interface PlayedMove {
  uci: string;
  san?: string;
}

/**
 * Rates every move from the evaluations of its two positions: how much expected score the mover gave away against
 * the engine's choice, then the class for that loss. `evaluations[i]` is the position before `played[i]`.
 */
function rateMoves(
  evaluations: readonly PositionEval[],
  played: readonly PlayedMove[],
  thresholds: ClassifyThresholds,
): ReviewedMove[] {
  const moves: ReviewedMove[] = [];
  for (let i = 1; i <= played.length; i++) {
    const before = evaluations[i - 1];
    const after = evaluations[i];
    const play = played[i - 1];
    const parsed = positionFromFen(before?.fen ?? '');
    if (!before || !after || !play?.uci || !parsed.ok) throw new Error('The review is incomplete.');
    const mover = before.turn;
    const best = before.bestMove;
    const isBest = best !== null && play.uci === best;
    const winBefore = winPercentFor(before.eval, mover);
    const winAfter = winPercentFor(after.eval, mover);
    const winLoss = isBest ? 0 : Math.max(0, winBefore - winAfter);
    const cpLoss = isBest
      ? 0
      : Math.max(0, centipawnsFor(before.eval, mover) - centipawnsFor(after.eval, mover));
    const alternative = before.lines.find((line) => line.pv[0] !== play.uci);
    const earlier = i > 1 ? positionFromFen(evaluations[i - 2]?.fen ?? '') : undefined;
    const previous = played[i - 2]?.uci;
    const classification = classifyMove(
      {
        book: isBookPosition(after.fen),
        offered: moves[i - 2]?.winLoss,
        missedMate: mateFor(before.eval, mover, 5) && !mateFor(after.eval, mover, Infinity),
        forced: legalMoveCount(parsed.value) === 1,
        isBest,
        winBefore,
        winAfter,
        // Delivering mate is simply the best move, never a great or brilliant one.
        alternative:
          alternative && after.terminal !== 'checkmate'
            ? winPercentFor(evalPoint(alternative.score), mover)
            : undefined,
        sacrifice: isPieceSacrifice(parsed.value, [play.uci, ...(after.lines[0]?.pv ?? [])]),
        recapture:
          earlier?.ok === true &&
          previous !== undefined &&
          isSimpleRecapture(earlier.value, previous, play.uci),
      },
      thresholds,
    );
    moves.push({
      ply: i,
      mover,
      uci: play.uci,
      ...(play.san ? { san: play.san } : {}),
      bestMove: best,
      before: before.eval,
      after: after.eval,
      winLoss,
      cpLoss,
      accuracy: moveAccuracy(winLoss),
      classification,
    });
  }
  return moves;
}

/**
 * Rates the moves of a finished review again with other thresholds. Nothing is searched: the stored evaluations are
 * reused, so the new ratings and the summary appear at once.
 */
export function rerate(review: GameReview, thresholds: ClassifyThresholds): GameReview {
  const moves = rateMoves(
    review.positions,
    review.moves.map((move) => ({ uci: move.uci, ...(move.san ? { san: move.san } : {}) })),
    thresholds,
  );
  return {
    ...review,
    moves,
    summary: summarize(
      moves,
      review.positions.map((evaluation) => evaluation.eval.winPercent),
    ),
  };
}

/**
 * Reviews a line of play: evaluates every position once (repeated positions are shared, finished and cached ones
 * need no engine), then rates each move by how much expected score the mover gave away against the engine's
 * choice. Positions are searched in parallel on the pool's single-thread engines.
 *
 * Aborting rejects. If an engine fails the review rejects with its error; positions finished so far stay in the
 * cache, so running the review again continues where it stopped.
 */
export async function reviewLine(
  pool: EnginePool,
  positions: readonly ReviewPosition[],
  options: ReviewOptions = {},
): Promise<GameReview> {
  const {
    limits = REVIEW_PRESETS.standard,
    multiPv = 2,
    thresholds = DEFAULT_THRESHOLDS,
    cache,
    cacheOnly = false,
    signal,
    onProgress,
    onPosition,
  } = options;
  if (positions.length === 0) throw new RangeError('There is nothing to review.');
  positions.forEach((position, i) => {
    if (i > 0 && !position.uci) throw new TypeError(`Position ${i} needs the move that led to it.`);
  });
  signal?.throwIfAborted();

  const jobs = new Map<string, Job>();
  positions.forEach((position, index) => {
    const key = fenKey(position.fen);
    const job = jobs.get(key);
    if (job) job.indices.push(index);
    else jobs.set(key, { key, fen: position.fen, indices: [index] });
  });

  const evaluations = new Array<PositionEval>(positions.length);
  const resolve = (job: Job, evaluation: PositionEval) => {
    for (const index of job.indices) {
      const own = { ...evaluation, fen: positions[index]?.fen ?? evaluation.fen };
      evaluations[index] = own;
      onPosition?.(index, own);
    }
  };
  const cacheKeyOf = (job: Job) =>
    cache ? evalCacheKey({ engineId: cache.engineId, multiPv, limits, fen: job.fen }) : undefined;

  // Positions that need no engine: the game is over there, or an earlier review already evaluated them.
  const pending: Job[] = [];
  for (const job of jobs.values()) {
    const parsed = positionFromFen(job.fen);
    if (!parsed.ok) throw new Error(`Position ${job.indices[0] ?? 0} is not valid: ${job.fen}`);
    const terminal = terminalOf(parsed.value);
    if (terminal) {
      resolve(job, terminalEval(job.fen, terminal));
      continue;
    }
    const key = cacheKeyOf(job);
    const cached = key ? await cache?.store.get(key) : undefined;
    if (cached) resolve(job, cached);
    else if (cacheOnly) throw new CacheMiss();
    else pending.push(job);
  }

  const total = jobs.size;
  const ready = total - pending.length;
  onProgress?.(ready, total);
  if (pending.length > 0) {
    await pool.map(
      pending,
      async (engine, job, _index, taskSignal) => {
        const analysis = await analyzePosition(engine, {
          fen: job.fen,
          multiPv,
          limits,
          signal: taskSignal,
        });
        taskSignal.throwIfAborted();
        const evaluation = toPositionEval(analysis);
        const key = cacheKeyOf(job);
        if (key) await cache?.store.set(key, evaluation);
        resolve(job, evaluation);
      },
      {
        ...(signal ? { signal } : {}),
        onProgress: (done) => {
          onProgress?.(ready + done, total);
        },
      },
    );
  }

  const moves = rateMoves(
    evaluations,
    positions.slice(1).map((position) => ({
      uci: position.uci ?? '',
      ...(position.san ? { san: position.san } : {}),
    })),
    thresholds,
  );

  return {
    positions: evaluations,
    moves,
    summary: summarize(
      moves,
      evaluations.map((evaluation) => evaluation.eval.winPercent),
    ),
    settings: { multiPv, limits },
  };
}
