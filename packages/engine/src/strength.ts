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
/** The weakest level the sampling layer offers. Below `ENGINE_ELO.min` the play is a deliberately careless mix of sensible and poor moves. */
export const MIN_ELO = 100;
/** Anchors of the scale below the engine's own floor; the levels between two anchors blend their two ways of playing. */
const BEGINNER_ELO = 250;
const NOVICE_ELO = 500;
const ANCHORS = [MIN_ELO, BEGINNER_ELO, NOVICE_ELO, ENGINE_ELO.min] as const;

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

interface Anchor {
  candidates: number;
  temperatureCp: number;
  maxLossCp: number;
}
const NOVICE: Anchor = { candidates: 12, temperatureCp: 450, maxLossCp: 900 };
const BEGINNER: Anchor = { candidates: 30, temperatureCp: 1_100, maxLossCp: 2_000 };
const FLOOR: Anchor = { candidates: 40, temperatureCp: 6_000, maxLossCp: 4_000 };

export interface StrengthOptions {
  /** Node budget at "maximum" strength (no engine-side limit). Default `TOP_LIMITER_NODES`. */
  maxNodes?: number;
}

/** How to choose among the engine's top lines when the target is below the engine's own floor. */
export interface SamplingPlan {
  /** Number of lines to ask for and to choose from. */
  candidates: number;
  /** Softmax temperature in centipawns: higher means more willing to pick a worse move. */
  temperatureCp: number;
  /** Lines worse than the best by more than this are never chosen. */
  maxLossCp: number;
}

export interface StrengthPlan {
  /** The target this plan was made for (after clamping). */
  elo: number;
  options: Pick<EngineOptions, 'limitStrength' | 'elo' | 'multiPv'>;
  /** Limits make the strength independent of how fast the device is. */
  limits: SearchLimits;
  sampling?: SamplingPlan;
  /**
   * Between two anchor levels: with this chance the move is played the way of the stronger anchor (`plan`), otherwise
   * the way of this plan. The chance rises from 0 at this plan's level to 1 at the next anchor, so the scale never
   * jumps and never runs backwards.
   */
  blend?: { chance: number; plan: StrengthPlan };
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

/** The careless players of the three lowest anchors: a shallow search over many lines and a draw among them. */
function samplerPlan(elo: number): StrengthPlan {
  const [anchor, limits]: [Anchor, SearchLimits] =
    elo >= NOVICE_ELO
      ? [NOVICE, { nodes: 150 }]
      : elo >= BEGINNER_ELO
        ? [BEGINNER, { depth: 1 }]
        : [FLOOR, { depth: 1 }];
  return {
    elo,
    options: { limitStrength: false, elo: ENGINE_ELO.max, multiPv: anchor.candidates },
    // A node budget would stop the search before most of the lines had been looked at, leaving only the first few
    // (the best by move ordering) to choose from; a depth limit gives every move its turn. (The Novice anchor keeps its
    // small node budget: it is the one measured and kept as it was.)
    limits,
    sampling: {
      candidates: anchor.candidates,
      temperatureCp: anchor.temperatureCp,
      maxLossCp: anchor.maxLossCp,
    },
  };
}

const anchorPlan = (anchor: number): StrengthPlan =>
  anchor >= ENGINE_ELO.min ? limiterPlan(anchor) : samplerPlan(anchor);

/**
 * Turns a target strength ("approximate engine Elo") into engine settings:
 *
 * - 3190 and above (the top level is listed as 3200): no strength limit, a fixed node budget.
 * - 1320 to 3189: Stockfish's `UCI_LimitStrength` / `UCI_Elo` with a node budget that grows with the target
 *   (`limiterNodes`). Its scale is the engine's own, calibrated by its authors against CCRL engine ratings.
 * - below 1320: four anchors (100, 250, 500 and the engine's floor of 1320). 100, 250 and 500 are careless players
 *   that search a few dozen nodes over many lines and draw the move from them with a softmax; 1320 is the engine's
 *   own weakest setting. A level between two anchors plays the stronger anchor's way with a chance that rises
 *   linearly from the lower anchor to the upper one and the lower anchor's way otherwise, so a higher target is
 *   never weaker and there is no jump at 1320 (an earlier version interpolated the sampler's own settings, which ran
 *   backwards between 500 and 1100 and fell off a cliff just below 1320).
 *
 * The scale below 1320 is an ordering with plausible spacing, not a calibration against a rating list.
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
  const above = ANCHORS.findIndex((anchor) => anchor > elo);
  const lower = ANCHORS[above - 1] ?? MIN_ELO;
  const upper = ANCHORS[above] ?? ENGINE_ELO.min;
  const base = { ...samplerPlan(lower), elo };
  const chance = (elo - lower) / (upper - lower);
  return chance === 0 ? base : { ...base, blend: { chance, plan: anchorPlan(upper) } };
}

/** Mate scores become large but bounded centipawn values so one forced mate does not dwarf everything else. */
export function scoreToCp(line: InfoLine, clampCp = 1000): number {
  const { kind, value } = line.score;
  const cp =
    kind === 'mate' ? Math.sign(value) * (clampCp - Math.min(Math.abs(value), 50) * 5) : value;
  return Math.max(-clampCp, Math.min(clampCp, cp));
}

/**
 * Chooses the move to play. Without a sampling plan this is the engine's best move. With one, a line is drawn
 * with probability proportional to exp(-loss / temperature), where loss is how far its score is below the best line.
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
  const pool = lines
    .map((line, i) => ({ move: line.pv[0] ?? result.bestMove, loss: best - (scores[i] ?? best) }))
    .filter(({ loss }) => loss <= sampling.maxLossCp);
  const weights = pool.map(({ loss }) => Math.exp(-loss / sampling.temperatureCp));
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
 * Between two anchor levels the plan may hand the move to the stronger anchor's way of playing (`plan.blend`).
 */
export async function chooseMove(
  engine: Engine,
  position: SearchPosition,
  plan: StrengthPlan,
  { signal, random = Math.random, maxTimeMs, onInfo }: ChooseMoveOptions = {},
): Promise<string | null> {
  const active = plan.blend && random() < plan.blend.chance ? plan.blend.plan : plan;
  await engine.setOptions(active.options);
  const limits: SearchLimits =
    maxTimeMs === undefined ? active.limits : { ...active.limits, moveTimeMs: maxTimeMs };
  const result = await engine.search({
    position,
    limits,
    ...(signal ? { signal } : {}),
    ...(onInfo ? { onInfo } : {}),
  }).result;
  return pickMove(result, active.sampling, random);
}
