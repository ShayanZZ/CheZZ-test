import {
  DEFAULT_THRESHOLDS,
  REVIEW_PRESETS,
  analyzePosition,
  winPercent,
  winPercentFor,
  type ReviewedMove,
} from '@chezz/analysis';
import type { Color, TreeNode } from '@chezz/core';
import type { EnginePool } from '@chezz/engine';
import { computed, effect, signal } from '@preact/signals';
import { isMistake } from './review-classes';
import type { AnalysisSession } from './session';

/**
 * `asking`: the board shows the position before a mistake and waits for the person's move (the engine's choice is
 * hidden) · `checking`: the move is being rated · `result`: the verdict is shown · `done`: the last position is behind us.
 */
export type LearnPhase = 'idle' | 'asking' | 'checking' | 'result' | 'done';
/** `best`: the engine's choice · `good`: not the first choice but it gives away little · `poor`: it still loses ground. */
export type LearnVerdict = 'best' | 'good' | 'poor';

export interface LearnAttempt {
  uci: string;
  san: string;
  /** Win-percentage points given away against the engine's choice; `undefined` while it is being rated. */
  loss: number | undefined;
  verdict: LearnVerdict | undefined;
  /** The same move that was played in the game. */
  repeated: boolean;
  /** The person asked to see the solution instead of trying. */
  revealed: boolean;
}

export interface LearnOptions {
  session: AnalysisSession;
  /** Creates the engines used to rate a move the review did not search. Optional: without it such moves count as unrated. */
  pool?: (() => EnginePool) | undefined;
}

/** Indexes of the mistakes and blunders `side` made in a finished review, in game order. */
export function mistakeIndexes(moves: readonly ReviewedMove[], side: Color): number[] {
  const out: number[] = [];
  moves.forEach((move, i) => {
    if (move.mover === side && isMistake(move.classification)) out.push(i);
  });
  return out;
}

/**
 * Practice on the mistakes of a reviewed game: the board goes to the position before each mistake of one side, the
 * engine's choice stays hidden, the person tries a move and is told how it compares. DOM-free; the screen reads signals.
 * Only needs a finished review; rates a move from the review's own lines when it can and asks an engine otherwise.
 */
export class LearnController {
  readonly phase = signal<LearnPhase>('idle');
  readonly side = signal<Color>('white');
  /** Indexes into `review.moves` of the positions to practise, in game order. */
  readonly queue = signal<readonly number[]>([]);
  readonly at = signal(0);
  readonly attempt = signal<LearnAttempt | undefined>(undefined);

  /** While a question is open the engine's lines, arrows and bar must not give the answer away. */
  readonly hiding = computed(
    () => this.phase.value === 'asking' || this.phase.value === 'checking',
  );
  readonly active = computed(() => this.phase.value !== 'idle');
  /** Mistakes and blunders per side in the finished review. */
  readonly counts = computed<Record<Color, number>>(() => {
    const moves = this.session.review.review.value?.moves ?? [];
    return {
      white: mistakeIndexes(moves, 'white').length,
      black: mistakeIndexes(moves, 'black').length,
    };
  });
  /** The move being practised: the rated move, the node it was played from and the engine's choice in words. */
  readonly question = computed(() => {
    const index = this.queue.value[this.at.value];
    const review = this.session.review;
    const move = index === undefined ? undefined : review.review.value?.moves[index];
    const before = index === undefined ? undefined : review.nodeAt(index);
    if (index === undefined || !move || !before) return undefined;
    return { index, move, before, played: review.nodeAt(index + 1) };
  });

  private readonly session: AnalysisSession;
  private readonly poolFactory: (() => EnginePool) | undefined;
  private pool: EnginePool | undefined;
  private controller: AbortController | undefined;
  private token = 0;
  private readonly stopWatching: () => void;
  private readonly stopWatchingReview: () => void;

  constructor({ session, pool }: LearnOptions) {
    this.session = session;
    this.poolFactory = pool;
    // Practice ends when the review it came from is cleared or run again.
    this.stopWatchingReview = effect(() => {
      if (session.review.status.value !== 'done' && this.phase.peek() !== 'idle') this.stop();
    });
    // A move played on the board while a question is open is the answer.
    this.stopWatching = effect(() => {
      session.track();
      if (this.phase.peek() !== 'asking') return;
      const question = this.question.peek();
      const cursor = session.cursor;
      if (question && cursor.parent?.id === question.before.id) void this.judge(cursor);
    });
  }

  /** Starts with the side that made more mistakes unless one is given; returns false when there is nothing to practise. */
  start(side?: Color): boolean {
    const moves = this.session.review.review.value?.moves;
    if (!moves) return false;
    const { white, black } = this.counts.peek();
    const chosen = side ?? (black > white ? 'black' : 'white');
    const queue = mistakeIndexes(moves, chosen);
    if (queue.length === 0) return false;
    this.side.value = chosen;
    this.queue.value = queue;
    this.at.value = 0;
    this.begin();
    return true;
  }

  /** Back to the position of the current question, without an answer. */
  retry(): void {
    const question = this.question.peek();
    const attempt = this.attempt.peek();
    if (question && attempt && !attempt.repeated && !attempt.revealed)
      this.discardAttempt(attempt.uci);
    this.begin();
  }

  /** Plays the engine's choice on the board so the person can see it. */
  showSolution(): void {
    const question = this.question.peek();
    if (!question) return;
    const best = question.move.bestMove;
    this.token++;
    this.controller?.abort();
    this.session.goTo(question.before);
    // The phase changes first, so the move played for the person is not taken as their answer.
    this.phase.value = 'result';
    if (best) {
      this.session.playLine([best]);
      const san =
        this.session.cursor.parent?.id === question.before.id ? this.session.cursor.san : best;
      this.attempt.value = {
        uci: best,
        san,
        loss: 0,
        verdict: 'best',
        repeated: false,
        revealed: true,
      };
    }
  }

  next(): void {
    if (this.at.peek() + 1 >= this.queue.peek().length) {
      this.phase.value = 'done';
      this.attempt.value = undefined;
      return;
    }
    this.at.value++;
    this.begin();
  }

  /** Leaves practice; the board stays where it is. */
  stop(): void {
    this.token++;
    this.controller?.abort();
    this.phase.value = 'idle';
    this.queue.value = [];
    this.attempt.value = undefined;
    this.pool?.dispose();
    this.pool = undefined;
  }

  dispose(): void {
    this.stop();
    this.stopWatching();
    this.stopWatchingReview();
  }

  private begin(): void {
    const question = this.question.peek();
    if (!question) return;
    this.token++;
    this.controller?.abort();
    this.attempt.value = undefined;
    this.phase.value = 'asking';
    this.session.goTo(question.before);
  }

  /** Removes a move tried at the current question from the tree (never the move of the game itself). */
  private discardAttempt(uci: string): void {
    const question = this.question.peek();
    const tried = question?.before.children.find((child) => child.uci === uci);
    if (!question || !tried || tried.id === question.played?.id) return;
    this.session.goTo(tried);
    this.session.deleteFromHere();
  }

  private async judge(node: TreeNode): Promise<void> {
    const question = this.question.peek();
    if (!question) return;
    const token = ++this.token;
    this.phase.value = 'checking';
    const repeated = node.id === question.played?.id;
    const base = { uci: node.uci, san: node.san, repeated, revealed: false };
    const best = question.move.bestMove;
    this.attempt.value = { ...base, loss: undefined, verdict: undefined };
    let loss: number | undefined;
    if (best !== null && node.uci === best) loss = 0;
    else loss = await this.lossOf(node, question.move, question.index).catch(() => undefined);
    if (token !== this.token) return;
    // A move that could not be rated (no engine) gets no verdict; the panel says so.
    const verdict: LearnVerdict | undefined =
      loss === undefined
        ? undefined
        : best !== null && node.uci === best
          ? 'best'
          : loss < DEFAULT_THRESHOLDS.goodBelow
            ? 'good'
            : 'poor';
    this.attempt.value = { ...base, loss, verdict };
    this.phase.value = 'result';
  }

  /** Win-percentage points the move gives away against the review's best line, rated from the review's own lines when possible. */
  private async lossOf(node: TreeNode, move: ReviewedMove, index: number): Promise<number> {
    const mover = move.mover;
    const best = winPercentFor(move.before, mover);
    const stored = this.session.review.review.value?.positions[index]?.lines.find(
      (line) => line.pv[0] === node.uci,
    );
    if (stored) return Math.max(0, best - this.moverShare(winPercent(stored.score), mover));
    if (!this.poolFactory) throw new Error('No engine');
    this.pool ??= this.poolFactory();
    const controller = new AbortController();
    this.controller = controller;
    const analysis = await this.pool.run(
      (engine, signal) =>
        analyzePosition(engine, {
          fen: node.fen,
          limits: REVIEW_PRESETS.quick,
          ...(signal ? { signal } : {}),
        }),
      controller.signal,
    );
    const first = analysis.lines[0];
    // No line: the game is over after this move, which is a win for the mover or a draw.
    const after = first ? this.moverShare(winPercent(first.score), mover) : 50;
    return Math.max(0, best - after);
  }

  /** `winPercent` of a White-point-of-view score, seen from `side`. */
  private moverShare(whiteShare: number, side: Color): number {
    return side === 'white' ? whiteShare : 100 - whiteShare;
  }
}
