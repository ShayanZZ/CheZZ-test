import {
  DEFAULT_THRESHOLDS,
  MemoryEvalCache,
  REVIEW_PRESETS,
  lineFromGame,
  rerate,
  reviewLine,
  type ClassifyThresholds,
  type EvalCache,
  type GameReview,
  type PositionEval,
  type ReviewPreset,
  type ReviewedMove,
} from '@chezz/analysis';
import type { Game, NodeId, TreeNode } from '@chezz/core';
import type { EnginePool } from '@chezz/engine';
import { signal } from '@preact/signals';
import { findMistake } from './review-classes';

/** A review that ran to its end: what the engine found and which line it covered. */
export interface FinishedReview {
  review: GameReview;
  effort: ReviewPreset;
  /** Identifies the engine build behind the evaluations. */
  engine: string;
  /** The nodes of the reviewed line, without the root. */
  nodes: readonly TreeNode[];
}

export type ReviewStatus = 'idle' | 'running' | 'done' | 'failed';
/** Why a review stopped: the engines could not be created, or one of them failed while working. */
export type ReviewError = 'unavailable' | 'engine';

export interface ReviewControllerOptions {
  game: Game;
  /** Creates the engines for one run. The controller disposes them when the run ends. */
  pool?: (() => EnginePool) | undefined;
  /** Identifies the engine behind the evaluations; a function is read when each review starts. */
  engineId: string | (() => string);
  /** Called when a run finishes with a review (not when it is stopped or fails). */
  onFinished?: ((finished: FinishedReview) => void) | undefined;
  /** Called with `true` when a run starts and `false` when it ends, so live analysis can step aside. */
  onBusy?: (busy: boolean) => void;
  /** The thresholds that rate the moves of a new review. Default `DEFAULT_THRESHOLDS`. */
  thresholds?: (() => ClassifyThresholds) | undefined;
  /** Coalesces graph updates. Default: once per animation frame. */
  schedule?: (flush: () => void) => void;
  /** Where finished positions are kept. Default: memory for this analysis only; the app shares one across games. */
  cache?: EvalCache | undefined;
}

const animationFrame = (flush: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
  else setTimeout(flush, 16);
};

/** The last node of the line that contains `node`: follow the main continuation to its end. */
export function endOfLine(node: TreeNode): TreeNode {
  let end = node;
  for (let next = end.children[0]; next; next = end.children[0]) end = next;
  return end;
}

/**
 * Reviews one line of a game: runs the engines, keeps the progress and the finished review, and maps the rated
 * moves back to the nodes of the move tree. DOM-free; everything the screen shows is a signal.
 */
export class ReviewController {
  readonly status = signal<ReviewStatus>('idle');
  readonly progress = signal<{ done: number; total: number }>({ done: 0, total: 0 });
  readonly error = signal<ReviewError | undefined>(undefined);
  /** The finished review, or `undefined` before one has completed (and while a new one runs). */
  readonly review = signal<GameReview | undefined>(undefined);
  /** The effort of the review that is running or finished, for the summary. */
  readonly effort = signal<ReviewPreset | undefined>(undefined);
  /** Evaluations found so far by the running review, by position index (holes are not known yet). */
  readonly partial = signal<readonly (PositionEval | undefined)[]>([]);
  /** The nodes of the reviewed line, without the root: `nodes[i]` is the move rated as `review.moves[i]`. */
  readonly nodes = signal<readonly TreeNode[]>([]);

  private readonly game: Game;
  private readonly poolFactory: (() => EnginePool) | undefined;
  private readonly engineId: string | (() => string);
  private readonly onBusy: (busy: boolean) => void;
  private readonly onFinished: (finished: FinishedReview) => void;
  private readonly thresholds: () => ClassifyThresholds;
  private readonly schedule: (flush: () => void) => void;
  private readonly cache: EvalCache;
  private controller: AbortController | undefined;
  private run = 0;
  private byNode = new Map<NodeId, ReviewedMove>();
  private indexOfNode = new Map<NodeId, number>();
  private evaluations: (PositionEval | undefined)[] = [];
  private flushQueued = false;
  private disposed = false;

  constructor(options: ReviewControllerOptions) {
    this.game = options.game;
    this.poolFactory = options.pool;
    this.engineId = options.engineId;
    this.onBusy = options.onBusy ?? (() => undefined);
    this.onFinished = options.onFinished ?? (() => undefined);
    this.thresholds = options.thresholds ?? (() => DEFAULT_THRESHOLDS);
    this.schedule = options.schedule ?? animationFrame;
    this.cache = options.cache ?? new MemoryEvalCache();
  }

  /**
   * Reviews the line that contains `from` (default: the cursor), from the start position to the end of the line.
   * With `cachedOnly` nothing is searched and nothing shows while it works: when every position of the line is in
   * the cache the finished review appears at once (a game reviewed before), otherwise nothing changes.
   */
  async start(
    effort: ReviewPreset,
    from: TreeNode = this.game.cursor,
    { cachedOnly = false }: { cachedOnly?: boolean } = {},
  ): Promise<void> {
    if (this.disposed) return;
    if (cachedOnly && this.status.peek() !== 'idle') return;
    const end = endOfLine(from);
    const line = this.game.tree.line(end);
    if (line.length === 0) return;

    this.cancel();
    const run = ++this.run;
    const controller = new AbortController();
    this.controller = controller;

    this.clearResults();
    this.nodes.value = line;
    this.indexOfNode = new Map([
      [this.game.tree.root.id, 0],
      ...line.map((n, i) => [n.id, i + 1] as const),
    ]);
    this.evaluations = new Array<PositionEval | undefined>(line.length + 1);
    if (!cachedOnly) {
      this.effort.value = effort;
      this.progress.value = { done: 0, total: 0 };
      this.status.value = 'running';
      this.onBusy(true);
    }

    let pool: EnginePool | undefined;
    try {
      if (!this.poolFactory) throw new ReviewUnavailable();
      try {
        pool = this.poolFactory();
      } catch {
        throw new ReviewUnavailable();
      }
      const engineId = typeof this.engineId === 'function' ? this.engineId() : this.engineId;
      const result = await reviewLine(pool, lineFromGame(this.game, end), {
        limits: REVIEW_PRESETS[effort],
        thresholds: this.thresholds(),
        cache: { store: this.cache, engineId },
        cacheOnly: cachedOnly,
        signal: controller.signal,
        onProgress: (done, total) => {
          if (run === this.run && !cachedOnly) this.progress.value = { done, total };
        },
        onPosition: (index, evaluation) => {
          if (run !== this.run || cachedOnly) return;
          this.evaluations[index] = evaluation;
          this.queueFlush();
        },
      });
      if (run !== this.run) return;
      this.byNode = new Map(
        line
          .map((node, i) => [node.id, result.moves[i]] as const)
          .filter((entry): entry is [NodeId, ReviewedMove] => entry[1] !== undefined),
      );
      this.effort.value = effort;
      this.review.value = result;
      this.partial.value = [];
      this.status.value = 'done';
      // A review shown again from the cache is not a new one: it is not kept with the game a second time.
      if (!cachedOnly) this.onFinished({ review: result, effort, engine: engineId, nodes: line });
    } catch (error) {
      if (run !== this.run) return;
      if (cachedOnly) {
        // Not everything is known (or the cache could not be read): the board stays as it was.
        this.clearResults();
      } else if (controller.signal.aborted) {
        this.clearResults();
        this.status.value = 'idle';
      } else {
        this.error.value = error instanceof ReviewUnavailable ? 'unavailable' : 'engine';
        this.status.value = 'failed';
      }
    } finally {
      pool?.dispose();
      if (run === this.run) {
        this.controller = undefined;
        if (!cachedOnly) this.onBusy(false);
      }
    }
  }

  /**
   * Rates the finished review again with other thresholds. No search runs: the stored evaluations are reused, so
   * the marks, the verdict and the summary change at once. A running review picks the new thresholds up when it ends.
   */
  rerate(thresholds: ClassifyThresholds): void {
    const review = this.review.peek();
    if (!review || this.status.peek() !== 'done') return;
    const result = rerate(review, thresholds);
    const line = this.nodes.peek();
    this.byNode = new Map(
      line
        .map((node, i) => [node.id, result.moves[i]] as const)
        .filter((entry): entry is [NodeId, ReviewedMove] => entry[1] !== undefined),
    );
    this.review.value = result;
  }

  /** Stops a running review. Positions already evaluated stay in the cache for the next run. */
  cancel(): void {
    this.controller?.abort();
  }

  /** Forgets the review (for example when the person closes the summary). */
  clear(): void {
    this.cancel();
    this.run++;
    this.clearResults();
    this.status.value = 'idle';
    this.effort.value = undefined;
    this.nodes.value = [];
  }

  dispose(): void {
    this.disposed = true;
    this.run++;
    this.controller?.abort();
  }

  /** The rating of the move that led to `node`, once a review has finished. Reading it inside `computed` tracks the review. */
  moveFor(node: TreeNode): ReviewedMove | undefined {
    return this.review.value ? this.byNode.get(node.id) : undefined;
  }

  /** The evaluation of the position at `node` found by the review (also while it is still running). */
  evalAt(node: TreeNode): PositionEval | undefined {
    const index = this.indexOfNode.get(node.id);
    if (index === undefined) return undefined;
    return (this.review.value?.positions ?? this.partial.value)[index];
  }

  /** Whether the position index (0 = start) belongs to the reviewed line. */
  indexOf(node: TreeNode): number {
    return this.indexOfNode.get(node.id) ?? -1;
  }

  /** The node at a position index of the reviewed line (0 = the start position). */
  nodeAt(index: number): TreeNode | undefined {
    return index <= 0 ? this.game.tree.root : this.nodes.value[index - 1];
  }

  /** The nearest mistake or blunder before (-1) or after (+1) `node` on the reviewed line. */
  mistakeFrom(node: TreeNode, direction: -1 | 1): TreeNode | undefined {
    const review = this.review.value;
    if (!review) return undefined;
    const at = findMistake(
      review.moves.map((move) => move.classification),
      this.indexOf(node),
      direction,
    );
    return at === undefined ? undefined : this.nodeAt(at);
  }

  private clearResults(): void {
    this.review.value = undefined;
    this.partial.value = [];
    this.error.value = undefined;
    this.byNode = new Map();
    this.evaluations = [];
  }

  private queueFlush(): void {
    if (this.flushQueued) return;
    this.flushQueued = true;
    this.schedule(() => {
      this.flushQueued = false;
      if (this.status.peek() === 'running') this.partial.value = this.evaluations.slice();
    });
  }
}

class ReviewUnavailable extends Error {}
