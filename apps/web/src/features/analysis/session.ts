import {
  analyzePosition,
  fenKey,
  openingOfLine,
  type EvalCache,
  type Opening,
  type PositionAnalysis,
} from '@chezz/analysis';
import {
  needsPromotion,
  toPgn,
  type Game,
  type GameOutcome,
  type Position,
  type Role,
  type Square,
  type TreeNode,
  type Color,
} from '@chezz/core';
import type { Engine, EnginePool } from '@chezz/engine';
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { ratingThresholds, type EnginePower, type AnalysisSettings } from '../../storage/settings';
import type { BoardArrow, BoardBadge } from '../board/board-view';
import { squaresOfUci } from '../board/geometry';
import type { EngineInfo } from './engine-info';
import { LearnController } from './learn';
import { effectiveDepth } from './power';
import { ReviewController, type FinishedReview } from './review';
import { CLASS_GLYPH, withRatingNag } from './review-classes';

export type EngineStatus = 'loading' | 'ready' | 'error';
export type MoveAttempt = 'played' | 'needs-promotion' | 'rejected';

export interface AnalysisSessionOptions {
  /** Provides the engine used for live analysis. Called once, and again after `retryEngine`. */
  engine: () => Promise<Engine>;
  settings: ReadonlySignal<AnalysisSettings>;
  /** Coalesces engine updates into fewer screen updates. Default: once per animation frame. */
  schedule?: (flush: () => void) => void;
  /** Where the cursor starts. Default: the first position. */
  startAt?: 'start' | 'end';
  /** Start with the board turned for Black (the board of the game it was opened from). */
  flipped?: boolean;
  /** Creates the engines for a full-game review. Without it the review reports that it is unavailable. */
  reviewPool?: () => EnginePool;
  /** Identifies the review engine in the evaluation cache. */
  reviewEngineId?: string | (() => string);
  /** Where the review keeps its evaluations (the app shares one across games and visits). */
  reviewCache?: EvalCache;
  /** Called when a review of a line runs to its end (for example to keep it with a saved game). */
  onReviewed?: (finished: FinishedReview) => void;
  /** Says which neural network and how many threads an engine from `engine` uses (shown beside the analysis). */
  describeEngine?: (engine: Engine) => EngineInfo | undefined;
  /** Changes whenever the engines that `engine` would start change (the strong engine was installed or removed). */
  engineChanged?: ReadonlySignal<number>;
}

/** What the board shows: the position at the cursor. */
export interface AnalysisSnapshot {
  node: TreeNode;
  position: Position;
  turn: Color;
  lastMove: [Square, Square] | undefined;
  check: Square | undefined;
}

/** Finished searches kept so that stepping back and forth does not search again. */
const REMEMBERED = 200;

const animationFrame = (flush: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
  else setTimeout(flush, 16);
};

let nextId = 1;

/**
 * One analysis board: a game with variations, a cursor, and live engine analysis of the position at the cursor.
 * The board plays any legal move at the cursor (a new move becomes a variation); stepping through the tree
 * restarts the analysis on the new position.
 */
export class AnalysisSession {
  readonly id = nextId++;
  readonly game: Game;
  /** Bumps whenever the tree or the cursor changes; read it inside `computed` to depend on the game. */
  readonly revision = signal(0);
  readonly flipped = signal(false);
  /** Live analysis switched on or off. */
  readonly enabled = signal(true);
  /** The latest engine result for the position at the cursor. */
  readonly analysis = signal<PositionAnalysis | undefined>(undefined);
  /** True while the engine is searching the current position. */
  readonly searching = signal(false);
  readonly engineStatus = signal<EngineStatus>('loading');
  /** The neural network and threads of the engine that is running, once it has started. */
  readonly engineInfo = signal<EngineInfo | undefined>(undefined);
  /** A message about how the game was opened (for example lines that could not be read); the person can dismiss it. */
  readonly notice = signal<string | undefined>(undefined);
  /** Live analysis steps aside while a review uses the processor (it keeps the person's own on/off choice). */
  readonly suspended = signal(false);
  /** The page is out of sight: nothing may run in the background (see `pause`). */
  private readonly paused = signal(false);
  /** The full-game review of the line on the board. */
  readonly review: ReviewController;
  /** Practice on the mistakes of a finished review. */
  readonly learn: LearnController;

  readonly snapshot = computed<AnalysisSnapshot>(() => {
    this.track();
    const node = this.game.cursor;
    const position = this.game.position(node);
    return {
      node,
      position,
      turn: position.turn,
      lastMove: node.parent ? squaresOfUci(node.uci) : undefined,
      check: position.isCheck() ? position.board.kingOf(position.turn) : undefined,
    };
  });

  /** The opening of the line up to the cursor: the last named position on the way, so the name stays after the book ends. */
  readonly opening = computed<Opening | undefined>(() => {
    this.track();
    const line = this.game.tree.line(this.game.cursor);
    return openingOfLine([this.game.tree.root.fen, ...line.map((node) => node.fen)]);
  });

  /** Why the game is over at the cursor, if it is. */
  readonly outcome = computed<GameOutcome | undefined>(() => {
    this.track();
    return this.game.outcome();
  });

  readonly arrows = computed<readonly BoardArrow[]>(() => {
    const result = this.analysis.value;
    if (!this.enabled.value || !this.settings.value.arrows || !result) return [];
    // A question from "Learn from mistakes" is open: the engine's choice would give the answer away.
    if (this.learn.hiding.value) return [];
    if (result.fen !== this.snapshot.value.node.fen) return [];
    const arrows: BoardArrow[] = [];
    // One arrow per engine line the person asked for (1 to 5), the first choice drawn strongest.
    for (const line of result.lines.slice(0, this.settings.value.lines)) {
      const first = line.pv[0];
      if (!first) continue;
      const [from, to] = squaresOfUci(first);
      if (arrows.some((a) => a.from === from && a.to === to)) continue;
      arrows.push({ from, to, kind: line.rank === 1 ? 'best' : 'alt', rank: line.rank });
    }
    return arrows;
  });

  /** The mark on the square the last move went to, once a review has rated that move. */
  readonly badge = computed<BoardBadge | undefined>(() => {
    const { node } = this.snapshot.value;
    const move = this.review.moveFor(node);
    if (!move || move.classification === 'forced') return undefined;
    return {
      square: squaresOfUci(node.uci)[1],
      glyph: CLASS_GLYPH[move.classification],
      kind: move.classification,
    };
  });

  private readonly settings: ReadonlySignal<AnalysisSettings>;
  private readonly engineFactory: () => Promise<Engine>;
  private readonly describeEngine: ((engine: Engine) => EngineInfo | undefined) | undefined;
  private readonly unsubscribeEngineChanged: (() => void) | undefined;
  private readonly schedule: (flush: () => void) => void;
  private enginePromise: Promise<Engine>;
  private appliedPower: EnginePower;
  private controller: AbortController | undefined;
  private inFlight: Promise<void> = Promise.resolve();
  private generation = 0;
  private pending: PositionAnalysis | undefined;
  private flushQueued = false;
  private readonly finished = new Map<string, PositionAnalysis>();
  private appliedSettings = '';
  private readonly unsubscribe: () => void;
  private readonly unsubscribeRatings: () => void;
  private appliedRatings = '';
  private disposed = false;

  constructor(game: Game, options: AnalysisSessionOptions) {
    this.game = game;
    this.settings = options.settings;
    this.engineFactory = options.engine;
    this.describeEngine = options.describeEngine;
    this.schedule = options.schedule ?? animationFrame;
    this.review = new ReviewController({
      game,
      pool: options.reviewPool,
      engineId: options.reviewEngineId ?? 'engine',
      cache: options.reviewCache,
      thresholds: () => ratingThresholds(this.settings.value.ratings),
      onBusy: (busy) => {
        this.setSuspended(busy);
      },
      onFinished: options.onReviewed,
      schedule: this.schedule,
    });
    this.appliedRatings = JSON.stringify(this.settings.value.ratings);
    // Changing a rating threshold rates a finished review again without searching (the first call does nothing).
    this.unsubscribeRatings = this.settings.subscribe(() => {
      const key = JSON.stringify(this.settings.value.ratings);
      if (key === this.appliedRatings) return;
      this.appliedRatings = key;
      this.review.rerate(ratingThresholds(this.settings.value.ratings));
    });
    this.learn = new LearnController({ session: this, pool: options.reviewPool });
    this.flipped.value = options.flipped === true;
    if (options.startAt === 'end') this.game.toEnd();
    else this.game.toStart();
    this.enginePromise = this.startEngine();
    this.appliedPower = this.settings.value.power;
    this.appliedSettings = this.settingsKey();
    // Changing the number of lines or the depth restarts the search (the first call, on subscribe, does nothing).
    this.unsubscribe = this.settings.subscribe(() => {
      const key = this.settingsKey();
      if (key === this.appliedSettings) return;
      this.appliedSettings = key;
      const power = this.settings.value.power;
      if (power !== this.appliedPower) {
        // Each level runs on its own build and thread count: start the new one, drop this one.
        this.appliedPower = power;
        this.replaceEngine();
      }
      void this.restart();
    });
    // The full engine was downloaded or removed: Full analysis moves to the other neural network at once.
    let firstChange = true;
    this.unsubscribeEngineChanged = options.engineChanged?.subscribe(() => {
      if (firstChange) {
        firstChange = false;
        return;
      }
      if (this.disposed || this.settings.value.power !== 'full') return;
      this.replaceEngine();
      void this.restart();
    });
    void this.restart();
  }

  get cursor(): TreeNode {
    return this.game.cursor;
  }

  /** Starts a fresh engine and drops the running one. */
  private replaceEngine(): void {
    const old = this.enginePromise;
    this.enginePromise = this.startEngine();
    void old.then(
      (engine) => {
        engine.dispose();
      },
      () => undefined,
    );
  }

  /** The engine could not start; try again. */
  retryEngine(): void {
    if (this.disposed) return;
    this.enginePromise = this.startEngine();
    void this.restart();
  }

  // --- live analysis ----------------------------------------------------------------------------------------------

  setEnabled(on: boolean): void {
    if (this.enabled.value === on) return;
    this.enabled.value = on;
    void this.restart();
  }

  /** Pauses or resumes live analysis without touching the person's own on/off choice. */
  private setSuspended(on: boolean): void {
    if (this.suspended.value === on) return;
    this.suspended.value = on;
    void this.restart();
  }

  /**
   * Stops everything that is running (the live search and a review) while the page is out of sight, so a phone does not
   * keep working, and getting hot, in a background tab. `resume` starts the live search again; a review has to be run again.
   */
  pause(): void {
    if (this.paused.value) return;
    // A review the person started runs to its end; only the open-ended analysis stops.
    this.paused.value = true;
    void this.restart();
  }

  resume(): void {
    if (!this.paused.value) return;
    this.paused.value = false;
    void this.restart();
  }

  // --- navigation and editing -------------------------------------------------------------------------------------

  goTo(node: TreeNode): void {
    if (node.id !== this.game.cursor.id && this.game.goTo(node)) this.changed();
  }

  /** Steps along the line: -1 and +1 move one ply, -Infinity and +Infinity jump to the start and the end of the line. */
  step(delta: number): void {
    const before = this.game.cursor.id;
    if (delta === Number.NEGATIVE_INFINITY) this.game.toStart();
    else if (delta === Number.POSITIVE_INFINITY) this.game.toEnd();
    else if (delta < 0) for (let i = 0; i < -delta && this.game.back(); i++);
    else for (let i = 0; i < delta && this.game.forward(); i++);
    if (this.game.cursor.id !== before) this.changed();
  }

  destinations(): Map<Square, Square[]> {
    return this.game.destinations();
  }

  /** Plays a move chosen on the board after the cursor; a different move from an existing one makes a variation. */
  move(from: Square, to: Square, promotion?: Role): MoveAttempt {
    if (!promotion && needsPromotion(this.game.position(), from, to)) return 'needs-promotion';
    if (!this.game.playSquares(from, to, promotion)) return 'rejected';
    this.changed();
    return 'played';
  }

  /** Plays the first `count` moves of an engine line after the cursor (clicking a move in a line). */
  playLine(ucis: readonly string[], count = ucis.length): void {
    let played = 0;
    for (const uci of ucis.slice(0, count)) {
      if (!this.game.playUci(uci)) break;
      played++;
    }
    if (played > 0) this.changed();
  }

  /**
   * Adds the engine's choice for the position before the move at the cursor as a variation and goes to it. Needs a
   * finished review; does nothing when the move was already the engine's choice.
   */
  showBestMove(): boolean {
    const node = this.game.cursor;
    const best = this.review.moveFor(node)?.bestMove;
    if (!best || best === node.uci || !node.parent) return false;
    this.game.goTo(node.parent);
    const played = this.game.playUci(best) !== undefined;
    this.changed();
    return played;
  }

  /** Removes the move at the cursor and everything after it, and steps back. */
  deleteFromHere(): boolean {
    if (!this.game.takeBack()) return false;
    this.changed();
    return true;
  }

  /** Moves the cursor's variation one place up among its alternatives. */
  promote(): boolean {
    const done = this.game.tree.promote(this.game.cursor);
    if (done) this.touch();
    return done;
  }

  makeMainLine(): void {
    this.game.tree.promoteToMainline(this.game.cursor);
    this.touch();
  }

  flip(): void {
    this.flipped.value = !this.flipped.value;
  }

  /** The game as PGN. A finished review adds its signs (?!, ?, ??) to the moves. */
  pgn(): string {
    return toPgn(this.game, this.game.outcome(), (node) =>
      withRatingNag(node.nags, this.review.moveFor(node)?.classification),
    );
  }

  fen(): string {
    return this.game.cursor.fen;
  }

  dispose(): void {
    this.disposed = true;
    this.generation++;
    this.controller?.abort();
    this.learn.dispose();
    this.review.dispose();
    this.unsubscribe();
    this.unsubscribeRatings();
    this.unsubscribeEngineChanged?.();
    void this.enginePromise.then(
      (engine) => {
        engine.dispose();
      },
      () => undefined,
    );
  }

  // --- internals --------------------------------------------------------------------------------------------------

  /** Reading this inside a component or `computed` makes it depend on every change to the tree and the cursor. */
  track(): number {
    return this.revision.value;
  }

  private touch(): void {
    this.revision.value++;
  }

  private changed(): void {
    this.touch();
    void this.restart();
  }

  private settingsKey(): string {
    const { lines, depth, power } = this.settings.value;
    return `${lines}:${depth}:${power}`;
  }

  private startEngine(): Promise<Engine> {
    this.engineStatus.value = 'loading';
    this.engineInfo.value = undefined;
    const promise = this.engineFactory();
    promise.then(
      (engine) => {
        if (this.enginePromise !== promise) return;
        this.engineStatus.value = 'ready';
        this.engineInfo.value = this.describeEngine?.(engine);
      },
      () => {
        if (this.enginePromise === promise) this.engineStatus.value = 'error';
      },
    );
    return promise;
  }

  private queue(update: PositionAnalysis): void {
    this.pending = update;
    if (this.flushQueued) return;
    this.flushQueued = true;
    this.schedule(() => {
      this.flushQueued = false;
      const next = this.pending;
      this.pending = undefined;
      if (next && !this.disposed) this.analysis.value = next;
    });
  }

  private remember(key: string, result: PositionAnalysis): void {
    this.finished.delete(key);
    this.finished.set(key, result);
    if (this.finished.size > REMEMBERED) {
      const oldest = this.finished.keys().next();
      if (!oldest.done) this.finished.delete(oldest.value);
    }
  }

  /** Stops what is running and analyses the position at the cursor (unless analysis is off or nothing can be played). */
  private async restart(): Promise<void> {
    const generation = ++this.generation;
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.pending = undefined;
    this.searching.value = false;
    if (this.disposed || !this.enabled.value || this.suspended.value || this.paused.value) {
      this.analysis.value = undefined;
      return;
    }
    const { lines, power } = this.settings.value;
    const depth = effectiveDepth(this.settings.value.depth, power);
    const fen = this.game.cursor.fen;
    // The engine needs the moves that led here, or it cannot see a draw by repetition.
    const moves: string[] = [];
    let node = this.game.cursor;
    while (node.parent) {
      moves.unshift(node.uci);
      node = node.parent;
    }
    const history = { startFen: node.fen, moves };
    const key = `${fenKey(fen)}|${lines}|${depth}|${moves.join(' ')}`;
    const remembered = depth > 0 ? this.finished.get(key) : undefined;
    if (remembered) {
      this.analysis.value = { ...remembered, fen };
      return;
    }
    this.analysis.value = undefined;
    if (this.game.destinations().size === 0) return;

    this.searching.value = true;
    let engine: Engine;
    try {
      engine = await this.enginePromise;
    } catch {
      if (generation === this.generation) this.searching.value = false;
      return;
    }
    await this.inFlight;
    if (generation !== this.generation) return;

    const run = analyzePosition(engine, {
      fen,
      history,
      multiPv: lines,
      limits: depth > 0 ? { depth } : { infinite: true },
      signal: controller.signal,
      onUpdate: (update) => {
        if (generation === this.generation && !update.stopped) this.queue(update);
      },
    }).then(
      (result) => {
        if (generation !== this.generation) return;
        this.pending = undefined;
        this.analysis.value = result;
        this.searching.value = false;
        if (!result.stopped && depth > 0 && result.lines.length > 0) this.remember(key, result);
      },
      () => {
        if (generation !== this.generation) return;
        this.searching.value = false;
        this.engineStatus.value = 'error';
      },
    );
    this.inFlight = run;
    await run;
  }
}
