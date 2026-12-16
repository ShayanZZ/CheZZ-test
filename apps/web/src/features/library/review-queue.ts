import type { GameReview, ReviewPreset } from '@chezz/analysis';
import { fromPgn, type Game } from '@chezz/core';
import { signal } from '@preact/signals';
import type { FinishedReview } from '../analysis/review';
import { keyOfGame, storedReview, type LibraryGame } from './entry';
import type { GameLibrary } from './library';

/** What one run of the engine over a game hands back. */
export interface ReviewRun {
  review: GameReview;
  /** Identifies the engine build behind the evaluations. */
  engine: string;
}

export interface ReviewRunOptions {
  effort: ReviewPreset;
  signal: AbortSignal;
  /** Positions searched so far and positions in all. */
  onProgress: (done: number, total: number) => void;
}

/** Reviews the main line of a game. Creates and disposes its own engines. */
export type ReviewRunner = (game: Game, options: ReviewRunOptions) => Promise<ReviewRun>;

/** Where the queue stands: which game is being reviewed and how far along it is. */
export interface QueueProgress {
  /** The game being reviewed. */
  id: string;
  /** Its place in the queue (1 for the first) and the number of games the queue started with. */
  position: number;
  of: number;
  /** Positions searched so far in this game and positions in all (0 until the first report). */
  done: number;
  total: number;
}

/** How a queue ended: what was reviewed, what was left out and why it stopped early. */
export interface QueueResult {
  reviewed: number;
  /** Games without a move or that could not be read. */
  skipped: number;
  /** The person stopped the queue. */
  cancelled: boolean;
  /** The engines could not run: the rest of the queue was not tried. */
  failed: boolean;
}

/**
 * Reviews saved games one after the other in the background and keeps each finished review with its game. One game at a
 * time, because every review already searches several positions in parallel. DOM-free; the screens read the signals.
 */
export class ReviewQueue {
  /** `undefined` while nothing is being reviewed. */
  readonly progress = signal<QueueProgress | undefined>(undefined);
  /** How the last queue ended; cleared when the next one starts. */
  readonly result = signal<QueueResult | undefined>(undefined);
  /** Ids of the games waiting or being reviewed, so a list can mark them. */
  readonly pending = signal<ReadonlySet<string>>(new Set());

  /** True while the analysis board is reviewing: the queue waits instead of competing for the processor. */
  readonly paused = signal(false);

  private controller: AbortController | undefined;
  /** The run in progress, aborted by a hold or a cancel. */
  private attempt: AbortController | undefined;
  private wake: (() => void) | undefined;

  constructor(
    private readonly library: GameLibrary,
    private readonly run: ReviewRunner,
  ) {}

  get running(): boolean {
    return this.controller !== undefined;
  }

  /**
   * Reviews `games` in order. Ignored while a queue is running (the person waits for it or cancels it). Games without a
   * move are skipped.
   */
  async start(games: readonly LibraryGame[], effort: ReviewPreset): Promise<QueueResult> {
    if (this.controller) return this.result.peek() ?? emptyResult();
    const controller = new AbortController();
    this.controller = controller;
    // A function, so the flag is read again after every wait (a check on the property would be narrowed to false).
    const stopped = (): boolean => controller.signal.aborted;
    const result = emptyResult();
    this.result.value = undefined;
    const todo = games.filter((game) => game.plies > 0);
    result.skipped = games.length - todo.length;
    this.pending.value = new Set(todo.map((game) => game.id));
    try {
      for (const [index, entry] of todo.entries()) {
        if (stopped()) break;
        const parsed = fromPgn(entry.pgn);
        const game = parsed.ok ? parsed.value.games[0] : undefined;
        if (!game || game.tree.mainline().length === 0) {
          result.skipped += 1;
          this.leave(entry.id);
          continue;
        }
        this.progress.value = {
          id: entry.id,
          position: index + 1,
          of: todo.length,
          done: 0,
          total: 0,
        };
        try {
          // A held queue waits; a run cut short by the hold starts this game again (searched positions are cached).
          let finished: ReviewRun | undefined;
          while (!finished && !stopped()) {
            if (this.paused.peek()) {
              await new Promise<void>((resolve) => {
                this.wake = resolve;
              });
              continue;
            }
            const attempt = new AbortController();
            this.attempt = attempt;
            try {
              const done = await this.run(game, {
                effort,
                signal: attempt.signal,
                onProgress: (done, total) => {
                  const now = this.progress.peek();
                  if (now?.id === entry.id) this.progress.value = { ...now, done, total };
                },
              });
              if (!attempt.signal.aborted) finished = done;
            } catch (error) {
              if (!attempt.signal.aborted) throw error;
            }
          }
          if (!finished || stopped()) break;
          this.library.attachReview(
            entry.id,
            storedReview(finished.review, effort, finished.engine),
          );
          result.reviewed += 1;
          this.leave(entry.id);
        } catch {
          if (stopped()) break;
          result.failed = true;
          break;
        }
      }
      result.cancelled = stopped();
    } finally {
      this.controller = undefined;
      this.progress.value = undefined;
      this.pending.value = new Set();
      this.result.value = result;
    }
    return result;
  }

  /** Stops the queue after the search in progress is abandoned. Reviews already finished stay with their games. */
  cancel(): void {
    this.controller?.abort();
    this.attempt?.abort();
    this.wake?.();
  }

  /** Holds the queue, or lets it go on. */
  hold(on: boolean): void {
    if (this.paused.peek() === on) return;
    this.paused.value = on;
    if (on) this.attempt?.abort();
    else this.wake?.();
  }

  /** Clears the note about how the last queue ended. */
  dismiss(): void {
    this.result.value = undefined;
  }

  private leave(id: string): void {
    const next = new Set(this.pending.peek());
    next.delete(id);
    this.pending.value = next;
  }
}

const emptyResult = (): QueueResult => ({
  reviewed: 0,
  skipped: 0,
  cancelled: false,
  failed: false,
});

/**
 * Keeps a review made on the analysis board with the saved game it belongs to. Only a review of the whole main line is
 * kept, and only for a game that is already in the library: looking at a game never adds it.
 */
export function attachFinishedReview(
  library: GameLibrary,
  game: Game,
  finished: FinishedReview,
): boolean {
  const main = game.tree.mainline();
  if (main.length === 0 || finished.nodes.length !== main.length) return false;
  if (!finished.nodes.every((node, index) => node.id === main[index]?.id)) return false;
  const entry = library.byKey(keyOfGame(game));
  if (!entry) return false;
  return library.attachReview(
    entry.id,
    storedReview(finished.review, finished.effort, finished.engine),
  );
}
