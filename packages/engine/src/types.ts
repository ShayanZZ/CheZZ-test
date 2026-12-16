/** Engine-facing types. Everything here is plain data so it can cross a worker or network boundary. */

/** A score from the point of view of the side to move, exactly as UCI reports it. */
export type Score = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

/** Win / draw / loss in permille for the side to move (sums to 1000). */
export type Wdl = readonly [win: number, draw: number, loss: number];

/** One `info` line from the engine, parsed. */
export interface InfoLine {
  depth: number;
  selDepth?: number;
  /** 1-based rank of this line when MultiPV is above 1. */
  multiPv: number;
  score: Score;
  /** Set when the score is only a bound, not an exact value. */
  bound?: 'lower' | 'upper';
  wdl?: Wdl;
  nodes?: number;
  nps?: number;
  timeMs?: number;
  hashfull?: number;
  /** Principal variation in UCI notation (castling as the king moving two squares). */
  pv: string[];
}

/** Where a search starts: a FEN plus the moves played since, in UCI notation. */
export interface SearchPosition {
  fen: string;
  moves?: readonly string[];
}

export interface ClockLimits {
  wtime: number;
  btime: number;
  winc?: number;
  binc?: number;
  movesToGo?: number;
}

/** Search limits. Prefer `nodes` for strength-limited play: it does not depend on the device. */
export interface SearchLimits {
  nodes?: number;
  depth?: number;
  moveTimeMs?: number;
  clock?: ClockLimits;
  /** Search until stopped. Used by analysis. */
  infinite?: boolean;
  /** Restrict the root to these moves (UCI). */
  searchMoves?: readonly string[];
}

export interface SearchRequest {
  position: SearchPosition;
  limits: SearchLimits;
  /** Called for every parsed `info` line while the search runs. */
  onInfo?: (info: InfoLine) => void;
  /** Aborting stops the search; the result still carries the best move found so far. */
  signal?: AbortSignal;
}

export interface SearchResult {
  /** `null` when the position has no legal move (UCI reports `(none)`). */
  bestMove: string | null;
  ponder?: string;
  /** The last line received for each MultiPV rank, best first. */
  lines: InfoLine[];
  /** True when the search ended because it was stopped, not because a limit was reached. */
  stopped: boolean;
}

/** Engine settings. Only the options the app uses; unknown options are never sent. */
export interface EngineOptions {
  hashMb: number;
  threads: number;
  multiPv: number;
  limitStrength: boolean;
  /** Only used while `limitStrength` is true. The engine accepts 1320 to 3190. */
  elo: number;
  showWdl: boolean;
  moveOverheadMs: number;
}

export interface EngineIdentity {
  name: string;
  author?: string;
  /** Options the engine advertised, with their limits (used to clamp values, e.g. Threads). */
  options: ReadonlyMap<string, UciOptionSpec>;
}

export type UciOptionSpec =
  | { type: 'spin'; default: number; min: number; max: number }
  | { type: 'check'; default: boolean }
  | { type: 'string' | 'combo'; default: string }
  | { type: 'button' };

export interface Search {
  /** Resolves when the engine reports its best move. Rejects only if the engine fails or is disposed. */
  readonly result: Promise<SearchResult>;
  /** Ask the engine to finish as soon as possible; `result` still resolves with the best move so far. */
  stop(): void;
}

export interface Engine {
  /** Resolves after the UCI handshake; rejects if the engine cannot start. */
  readonly ready: Promise<EngineIdentity>;
  setOptions(options: Partial<EngineOptions>): Promise<void>;
  /** Forget everything about the previous game (hash, history). */
  newGame(): Promise<void>;
  /** Searches run one at a time; a new request waits for (and stops) the one before it. */
  search(request: SearchRequest): Search;
  /** Stop the running search, if any. */
  stop(): void;
  /** Terminate the engine. Pending searches reject with `EngineDisposedError`. */
  dispose(): void;
}

export class EngineDisposedError extends Error {
  constructor() {
    super('The engine was shut down.');
    this.name = 'EngineDisposedError';
  }
}

export class EngineFailureError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'EngineFailureError';
  }
}
