import { chooseMove, planStrength, type ClockLimits, type Engine } from '@chezz/engine';

/** What a computer opponent needs to decide a move. */
export interface ThinkContext {
  /** Start position and the moves played since, in UCI. */
  fen: string;
  moves: readonly string[];
  /** Approximate rating, comparable with chess.com and Lichess. */
  level: number;
  /** Upper bound on thinking time, derived from the clocks. */
  budgetMs: number;
  clock?: ClockLimits;
  signal: AbortSignal;
}

/**
 * Somewhere moves come from other than the person at the board: the engine today, a remote player or a replay later.
 * Resolves `null` when there is no move to make (game over or the search was stopped).
 */
export interface MoveSource {
  requestMove(context: ThinkContext): Promise<string | null>;
}

/** Plays with Stockfish at the requested strength. */
export class EngineMoveSource implements MoveSource {
  private started = false;

  constructor(private readonly engine: (level: number) => Promise<Engine>) {}

  async requestMove({ fen, moves, level, budgetMs, signal }: ThinkContext): Promise<string | null> {
    const engine = await this.engine(level);
    if (!this.started) {
      this.started = true;
      await engine.newGame();
    }
    return chooseMove(engine, { fen, moves }, planStrength(level), { signal, maxTimeMs: budgetMs });
  }

  /** Forget the previous game (called when a new game starts). */
  reset(): void {
    this.started = false;
  }
}
