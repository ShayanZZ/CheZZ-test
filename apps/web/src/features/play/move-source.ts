import {
  TOP_LEVEL,
  bestMove,
  chooseHumanMove,
  maiaPlan,
  type ClockLimits,
  type Engine,
  type MoveModel,
  type RatingScale,
} from '@chezz/engine';

/** What a computer opponent needs to decide a move. */
export interface ThinkContext {
  /** Start position and the moves played since, in UCI. */
  fen: string;
  moves: readonly string[];
  /** Rating on the chosen site's scale. */
  level: number;
  scale: RatingScale;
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

/**
 * The computer opponent. Below the top level it plays like a person of the chosen rating (the human-move model, with
 * Stockfish checking the candidates at the strong levels); the top level is Stockfish without limits.
 */
export class LevelMoveSource implements MoveSource {
  private started = false;

  constructor(
    private readonly engine: (level: number) => Promise<Engine>,
    private readonly model: () => Promise<MoveModel>,
  ) {}

  async requestMove({
    fen,
    moves,
    level,
    scale,
    budgetMs,
    signal,
  }: ThinkContext): Promise<string | null> {
    const game = { fen, moves };
    if (level >= TOP_LEVEL)
      return bestMove(await this.startedEngine(level), game, { signal, maxTimeMs: budgetMs });
    const plan = maiaPlan(level, scale);
    const [model, engine] = await Promise.all([
      this.model(),
      plan.strictness > 0 ? this.startedEngine(level) : undefined,
    ]);
    return chooseHumanMove(model, game, plan, { signal, ...(engine ? { engine } : {}) });
  }

  private async startedEngine(level: number): Promise<Engine> {
    const engine = await this.engine(level);
    if (!this.started) {
      this.started = true;
      await engine.newGame();
    }
    return engine;
  }

  /** Forget the previous game (called when a new game starts). */
  reset(): void {
    this.started = false;
  }
}
