import type {
  Engine,
  EngineOptions,
  InfoLine,
  SearchLimits,
  SearchPosition,
  SearchResult,
} from './types';

/** The range Stockfish's own `UCI_Elo` accepts (calibrated by its authors against CCRL engine ratings). */
export const ENGINE_ELO = { min: 1320, max: 3190 } as const;

/**
 * Top of the strength scale shown to people: Stockfish playing without any limit. Stockfish's own `UCI_Elo` stops at
 * 3190 (`ENGINE_ELO.max`); the unlimited engine is simply listed at the round figure 3200.
 */
export const MAX_ELO = 3200;
/** The weakest level the sampling layer offers. Below `ENGINE_ELO.min` the play is a deliberately fallible player (see `planStrength`). */
export const MIN_ELO = 100;

/**
 * Node budget of Stockfish's limiter levels, grown with the target. Nodes (not time) make the strength independent of
 * the device. Measured with the real engine (depth 1 + skill level is where its limiter chooses, and it keeps getting
 * better when searched on): a search stopped at that depth plays clearly worse than the budgets below at 1320 to 2300
 * (average loss 56 against 25 centipawns at 1320), and levels beyond about 3050 need more nodes than the earlier
 * 750 000 to reach that depth at all. Up to 2800 the budget is the earlier log scale from 20 000 to 750 000; from
 * 2800 it rises to `TOP_LIMITER_NODES` at 3189, where most positions reach the depth (19) at which that level chooses.
 */
const LOW_LIMITER_NODES = 20_000;
const MID_LIMITER_NODES = 352_000;
const MID_LIMITER_ELO = 2_800;
export const TOP_LIMITER_NODES = 2_500_000;

/**
 * Fixed points of the scale below the engine's own floor. Between two of them every number is interpolated: the search
 * depth stepwise by chance (so the average is smooth), the lapse size and the number of lines on a log or linear scale.
 *
 * - `depth`: how far ahead the player looks when it ranks its candidate moves (plies, with Stockfish's capture search
 *   on top). From 2 up it never leaves a piece to a one-move capture because it saw it; below that it only sees
 *   captures of the move it has just made.
 * - `lapseCp`: the mean size, in centipawns, of the player's attention lapse on a move (see `pickMove`).
 * - `candidates`: how many lines it ranks.
 *
 * Values come from measuring the average loss and the share of piece-sized mistakes against a deeper reference
 * search, and from games between neighbouring levels (`docs/ENGINE.md`, "Measured behaviour below 1320").
 */
interface Anchor {
  elo: number;
  depth: number;
  lapseCp: number;
  candidates: number;
}
const ANCHORS: readonly Anchor[] = [
  { elo: MIN_ELO, depth: 1, lapseCp: 60_000, candidates: 40 },
  { elo: 250, depth: 1, lapseCp: 5_000, candidates: 40 },
  { elo: 500, depth: 2, lapseCp: 1_800, candidates: 30 },
  { elo: 800, depth: 3, lapseCp: 850, candidates: 24 },
  { elo: 1_100, depth: 3.5, lapseCp: 650, candidates: 20 },
  { elo: ENGINE_ELO.min, depth: 4, lapseCp: 450, candidates: 16 },
];

export interface StrengthOptions {
  /** Node budget at "maximum" strength (no engine-side limit). Default `TOP_LIMITER_NODES`. */
  maxNodes?: number;
}

/** How to choose among the engine's top lines when the target is below the engine's own floor. */
export interface SamplingPlan {
  /** Number of lines to ask for and to choose from. */
  candidates: number;
  /** Mean size of the attention lapse in centipawns: higher means more willing to play a worse move. */
  lapseCp: number;
}

export interface StrengthPlan {
  /** The target this plan was made for (after clamping). */
  elo: number;
  options: Pick<EngineOptions, 'limitStrength' | 'elo' | 'multiPv'>;
  /** Limits make the strength independent of how fast the device is. */
  limits: SearchLimits;
  sampling?: SamplingPlan;
  /**
   * Between two depths of the scale below 1320: with this chance the search goes one ply deeper (`limits.depth + 1`).
   * The chance rises from 0 to 1 with the target, so the average depth, and with it the strength, has no steps.
   */
  deeper?: number;
}

/** The two anchors of the scale below the engine's floor that a target lies between. */
function anchorsAround(elo: number): [Anchor, Anchor] {
  for (let i = 1; i < ANCHORS.length; i++) {
    const lower = ANCHORS[i - 1];
    const upper = ANCHORS[i];
    if (lower && upper && elo < upper.elo) return [lower, upper];
  }
  throw new RangeError(`No anchors around ${elo}`);
}

const logLerp = (a: number, b: number, t: number) => a * Math.pow(b / a, t);

/** Node budget of the limiter level for a target between 1320 and 3189 (see `LOW_LIMITER_NODES`). */
export function limiterNodes(elo: number): number {
  if (elo >= MID_LIMITER_ELO) {
    const t = (elo - MID_LIMITER_ELO) / (ENGINE_ELO.max - MID_LIMITER_ELO);
    return Math.round(logLerp(MID_LIMITER_NODES, TOP_LIMITER_NODES, t));
  }
  const t = (elo - ENGINE_ELO.min) / (MID_LIMITER_ELO - ENGINE_ELO.min);
  return Math.round(logLerp(LOW_LIMITER_NODES, MID_LIMITER_NODES, t));
}

/** Stockfish's own limiter: `UCI_Elo` between 1320 and 3189 with a node budget that grows with the target. */
function limiterPlan(elo: number): StrengthPlan {
  return {
    elo,
    options: { limitStrength: true, elo, multiPv: 1 },
    limits: { nodes: limiterNodes(elo) },
  };
}

/**
 * Turns a target strength ("approximate engine Elo") into engine settings:
 *
 * - 3190 and above (the top level is listed as 3200): no strength limit, a fixed node budget.
 * - 1320 to 3189: Stockfish's `UCI_LimitStrength` / `UCI_Elo` with a node budget that grows with the target
 *   (`limiterNodes`). Its scale is the engine's own, calibrated by its authors against CCRL engine ratings.
 * - below 1320: a fallible player on one continuous scale. It ranks the moves with a shallow search whose depth grows
 *   with the target (1 ply at the bottom, 5 just below 1320), then has an attention lapse of random size on every move
 *   (`pickMove`): usually small, occasionally large enough to play a poor move, and rarer and smaller the higher the
 *   target. Both the depth and the lapse are interpolated between fixed points (`ANCHORS`), so a higher target is
 *   never weaker and there is no jump at 1320.
 *
 * The scale below 1320 is an ordering with measured spacing, not a calibration against a rating list.
 */
export function planStrength(
  target: number,
  { maxNodes = TOP_LIMITER_NODES }: StrengthOptions = {},
): StrengthPlan {
  const elo = Math.round(Math.min(MAX_ELO, Math.max(MIN_ELO, target)));
  if (elo >= ENGINE_ELO.max) {
    return {
      elo,
      options: { limitStrength: false, elo: ENGINE_ELO.max, multiPv: 1 },
      limits: { nodes: maxNodes },
    };
  }
  if (elo >= ENGINE_ELO.min) return limiterPlan(elo);
  const [lower, upper] = anchorsAround(elo);
  const t = (elo - lower.elo) / (upper.elo - lower.elo);
  const depth = lower.depth + t * (upper.depth - lower.depth);
  const wholeDepth = Math.floor(depth);
  const deeper = depth - wholeDepth;
  const candidates = Math.round(lower.candidates + t * (upper.candidates - lower.candidates));
  return {
    elo,
    options: { limitStrength: false, elo: ENGINE_ELO.max, multiPv: candidates },
    // A node budget would stop the search before most of the lines had been looked at; a depth limit gives every move
    // its turn.
    limits: { depth: wholeDepth },
    sampling: { candidates, lapseCp: logLerp(lower.lapseCp, upper.lapseCp, t) },
    ...(deeper > 0 ? { deeper } : {}),
  };
}

/** Mate scores become large but bounded centipawn values so one forced mate does not dwarf everything else. */
export function scoreToCp(line: InfoLine, clampCp = 1000): number {
  const { kind, value } = line.score;
  const cp =
    kind === 'mate' ? Math.sign(value) * (clampCp - Math.min(Math.abs(value), 50) * 5) : value;
  return Math.max(-clampCp, Math.min(clampCp, cp));
}

/** How far the weights fall with the loss of a line, as a share of the lapse (and a floor, in centipawns). */
const LAPSE_SPREAD = 0.3;
const LAPSE_FLOOR_CP = 10;

/**
 * Chooses the move to play. Without a sampling plan this is the engine's best move. With one, the player has an
 * attention lapse of random size on this move: `lapse` is drawn from an exponential distribution with mean
 * `sampling.lapseCp`, only lines that are worse than the best by no more than the lapse can be chosen, and among them a
 * line is drawn with probability proportional to exp(-loss / (0.3 * lapse + 10)), so a small lapse plays the best
 * move or one just as good and a large one may pick any move that is not worse than the lapse. Most moves are
 * therefore sound and a few are not, as with a person, and the share of poor moves is the knob that sets the level.
 * `random` is injectable (default `Math.random`) so tests are deterministic.
 */
export function pickMove(
  result: SearchResult,
  sampling: SamplingPlan | undefined,
  random: () => number = Math.random,
): string | null {
  if (!sampling || result.bestMove === null) return result.bestMove;
  const lines = result.lines
    .filter((line) => !line.bound && line.pv.length > 0)
    .slice(0, sampling.candidates);
  if (lines.length === 0) return result.bestMove;
  const scores = lines.map((line) => scoreToCp(line));
  const best = Math.max(...scores);
  const lapse = -sampling.lapseCp * Math.log(1 - Math.min(random(), 0.999_999));
  const pool = lines
    .map((line, i) => ({ move: line.pv[0] ?? result.bestMove, loss: best - (scores[i] ?? best) }))
    .filter(({ loss }) => loss <= lapse);
  const weights = pool.map(({ loss }) => Math.exp(-loss / (LAPSE_SPREAD * lapse + LAPSE_FLOOR_CP)));
  let draw = random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries()) {
    draw -= weight;
    if (draw <= 0) return pool[i]?.move ?? result.bestMove;
  }
  return pool.at(-1)?.move ?? result.bestMove;
}

export interface ChooseMoveOptions {
  signal?: AbortSignal;
  random?: () => number;
  /** Upper bound on thinking time. It can only make the engine weaker on slow devices, never stronger. */
  maxTimeMs?: number;
  onInfo?: (info: InfoLine) => void;
}

/**
 * Applies a plan to an engine, searches, and returns the move to play (`null`: no legal move, or stopped early).
 * Between two depths of the scale below 1320 the plan may search one ply deeper (`plan.deeper`).
 */
export async function chooseMove(
  engine: Engine,
  position: SearchPosition,
  plan: StrengthPlan,
  { signal, random = Math.random, maxTimeMs, onInfo }: ChooseMoveOptions = {},
): Promise<string | null> {
  await engine.setOptions(plan.options);
  const deeper =
    plan.deeper !== undefined && plan.limits.depth !== undefined && random() < plan.deeper;
  const limits: SearchLimits = {
    ...plan.limits,
    ...(deeper ? { depth: (plan.limits.depth ?? 0) + 1 } : {}),
    ...(maxTimeMs === undefined ? {} : { moveTimeMs: maxTimeMs }),
  };
  const result = await engine.search({
    position,
    limits,
    ...(signal ? { signal } : {}),
    ...(onInfo ? { onInfo } : {}),
  }).result;
  return pickMove(result, plan.sampling, random);
}
