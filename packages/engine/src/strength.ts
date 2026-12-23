import { humanPrior } from './naturalness';
import type {
  Engine,
  EngineOptions,
  InfoLine,
  SearchLimits,
  SearchPosition,
  SearchResult,
} from './types';

/**
 * Top of the strength scale shown to people: Stockfish playing without any limit, listed at the round figure 3200
 * (the figure chess.com uses for its strongest engine bot).
 */
export const MAX_ELO = 3200;
/** The weakest level on the scale: a first-time player who still loses pieces to a one-move capture. */
export const MIN_ELO = 100;

/** Node budget of the top level (no limit of any kind): about depth 24 to 28 with the lite network, 3 to 6 s. */
export const TOP_NODES = 2_500_000;

/**
 * Fixed points of the scale. Between two of them every number is interpolated: the search depth stepwise by chance
 * (so the average is smooth), the lapse and slip on a log scale, the number of lines linearly. One model runs the
 * whole scale, from 100 to just below `MAX_ELO` (there is no separate "engine limiter" level), so a higher target is
 * never weaker and no seam shows anywhere.
 *
 * - `depth`: how far ahead the player looks when it ranks its candidate moves (plies, with Stockfish's capture search
 *   on top). Below 2 it only sees captures of the move it has just made; from about 5 it finds most two-move tactics.
 * - `lapseCp`: the mean size, in centipawns, of the player's ordinary imprecision on a move (see `pickMove`).
 * - `slip`: the chance, per move, of a real oversight (a hung piece, a missed capture) on top of that.
 * - `candidates`: how many lines it ranks.
 *
 * The values are fitted so that a level plays like a person of that rating: the share of moves that lose a piece or
 * more and the average loss follow published figures for players of that rating, and every level beats the one below
 * it with the score that the rating difference predicts (`docs/ENGINE.md`, "The human scale"). The rating is an
 * approximation: chess.com and Lichess ratings differ from each other (Lichess runs a few hundred points higher at
 * club level) and from any engine scale, and a person of a given rating plays more unevenly than any program.
 */
interface Anchor {
  elo: number;
  depth: number;
  lapseCp: number;
  slip: number;
  candidates: number;
}
const ANCHORS: readonly Anchor[] = [
  { elo: MIN_ELO, depth: 1, lapseCp: 700, slip: 0.24, candidates: 40 },
  { elo: 250, depth: 1, lapseCp: 520, slip: 0.14, candidates: 36 },
  { elo: 500, depth: 1.05, lapseCp: 320, slip: 0.056, candidates: 26 },
  { elo: 800, depth: 1.3, lapseCp: 270, slip: 0.05, candidates: 22 },
  { elo: 1_100, depth: 1.9, lapseCp: 230, slip: 0.03, candidates: 15 },
  { elo: 1_400, depth: 3.1, lapseCp: 170, slip: 0.016, candidates: 12 },
  { elo: 1_800, depth: 4.9, lapseCp: 114, slip: 0.01, candidates: 10 },
  { elo: 2_300, depth: 8.3, lapseCp: 70, slip: 0.0045, candidates: 6 },
  { elo: 2_800, depth: 11.5, lapseCp: 32, slip: 0.0018, candidates: 4 },
  { elo: 3_000, depth: 17, lapseCp: 8, slip: 0, candidates: 2 },
  { elo: MAX_ELO, depth: 22, lapseCp: 0, slip: 0, candidates: 1 },
];

export interface StrengthOptions {
  /** Node budget at "maximum" strength (no engine-side limit). Default `TOP_NODES`. */
  maxNodes?: number;
  /** Replaces the built-in scale (manual calibration tools only). */
  scale?: readonly ScalePoint[];
}

/** One fixed point of the scale (see `ANCHORS`). */
export type ScalePoint = Anchor;

/** The built-in scale, for the calibration tools and the tests. */
export const SCALE: readonly ScalePoint[] = ANCHORS;

/** How to choose among the engine's top lines. */
export interface SamplingPlan {
  /** Number of lines to ask for and to choose from. */
  candidates: number;
  /** Mean size of the ordinary imprecision in centipawns: higher means more willing to play a slightly worse move. */
  lapseCp: number;
  /** Chance per move of a real oversight, where far worse moves can be played too. */
  slip: number;
  /**
   * How much the choice follows what people tend to play (`humanPrior`): 1 at the weak levels, falling to 0 where the
   * lapse is only a few centipawns. Unused (0) when `pickMove` is given no prior.
   */
  natural: number;
}

export interface StrengthPlan {
  /** The target this plan was made for (after clamping). */
  elo: number;
  options: Pick<EngineOptions, 'limitStrength' | 'elo' | 'multiPv'>;
  /** Limits make the strength independent of how fast the device is. */
  limits: SearchLimits;
  sampling?: SamplingPlan;
  /**
   * Between two depths of the scale: with this chance the search goes one ply deeper (`limits.depth + 1`).
   * The chance rises from 0 to 1 with the target, so the average depth, and with it the strength, has no steps.
   */
  deeper?: number;
}

/** The two anchors of the scale that a target lies between. */
function anchorsAround(scale: readonly Anchor[], elo: number): [Anchor, Anchor] {
  for (let i = 1; i < scale.length; i++) {
    const lower = scale[i - 1];
    const upper = scale[i];
    if (lower && upper && elo < upper.elo) return [lower, upper];
  }
  throw new RangeError(`No anchors around ${elo}`);
}

/** Interpolates on a log scale; a zero end (no lapse) falls back to a straight line. */
const logLerp = (a: number, b: number, t: number) =>
  a > 0 && b > 0 ? a * Math.pow(b / a, t) : a + (b - a) * t;

/**
 * Turns a target strength (an approximate rating, comparable with chess.com and Lichess) into engine settings: a
 * fallible player on one continuous scale. It ranks the moves with a search whose depth grows with the target (1 ply
 * at the bottom, 22 just below the top), then plays with two kinds of human error (`pickMove`): ordinary
 * imprecision on every move, and an occasional real oversight. Both get rarer and smaller the higher the target.
 * `MAX_ELO` is the unlimited engine with a fixed node budget.
 */
export function planStrength(
  target: number,
  { maxNodes = TOP_NODES, scale = ANCHORS }: StrengthOptions = {},
): StrengthPlan {
  const elo = Math.round(Math.min(MAX_ELO, Math.max(MIN_ELO, target)));
  if (elo >= MAX_ELO) {
    return {
      elo,
      options: { limitStrength: false, elo: MAX_ELO, multiPv: 1 },
      limits: { nodes: maxNodes },
    };
  }
  const [lower, upper] = anchorsAround(scale, elo);
  const t = (elo - lower.elo) / (upper.elo - lower.elo);
  const depth = lower.depth + t * (upper.depth - lower.depth);
  const wholeDepth = Math.floor(depth);
  const deeper = depth - wholeDepth;
  const candidates = Math.max(
    1,
    Math.round(lower.candidates + t * (upper.candidates - lower.candidates)),
  );
  const lapseCp = logLerp(lower.lapseCp, upper.lapseCp, t);
  const slip = logLerp(lower.slip, upper.slip, t);
  return {
    elo,
    options: { limitStrength: false, elo: MAX_ELO, multiPv: candidates },
    // A node budget would stop the search before most of the lines had been looked at; a depth limit gives every move
    // its turn.
    limits: { depth: wholeDepth },
    sampling: { candidates, lapseCp, slip, natural: Math.min(1, lapseCp / 100) },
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
/** Mean size of the lapse in the rare moment of a real oversight (`SamplingPlan.slip`). */
const SLIP_MEAN_CP = 700;
/** Shape of the Weibull draw for ordinary imprecision: 3 is light-tailed, so a big lapse needs a slip, not bad luck. */
const LAPSE_SHAPE = 3;
/** Gamma(1 + 1 / LAPSE_SHAPE): turns the scale of that draw into its mean. */
const LAPSE_GAMMA = 0.892_979_511;

/**
 * The size of the attention lapse on this move, in centipawns. Ordinary imprecision is light-tailed (a Weibull draw
 * with shape 2, mean `sampling.lapseCp`): often a few tenths of a pawn, hardly ever a piece. With the chance
 * `sampling.slip` the player has a real oversight instead, drawn from an exponential distribution with a mean of
 * `SLIP_MEAN_CP`, big enough to reach a piece-losing move. People at every level play mostly sound moves, a few
 * slightly inaccurate ones and now and then a blunder: the two parts set how many of each.
 * Uses two draws of `random`: the first decides whether this is a slip, the second the size.
 */
function drawLapse(sampling: SamplingPlan, random: () => number): number {
  const isSlip = random() < sampling.slip;
  const draw = Math.min(random(), 0.999_999);
  if (isSlip) return -SLIP_MEAN_CP * Math.log(1 - draw);
  return (sampling.lapseCp / LAPSE_GAMMA) * Math.pow(-Math.log(1 - draw), 1 / LAPSE_SHAPE);
}

/**
 * Chooses the move to play. Without a sampling plan this is the engine's best move. With one, the player has an
 * attention lapse of random size on this move (`drawLapse`): only lines that are worse than the best by no more than
 * the lapse can be chosen, and among them a line is drawn with probability proportional to
 * exp(-loss / (0.3 * lapse + 10)), so a small lapse plays the best move or one just as good and a large one may pick
 * any move that is not worse than the lapse. The share of poor moves is the knob that sets the level.
 * `random` is injectable (default `Math.random`) so tests are deterministic.
 */
export function pickMove(
  result: SearchResult,
  sampling: SamplingPlan | undefined,
  random: () => number = Math.random,
  prior?: ReadonlyMap<string, number>,
): string | null {
  if (!sampling || result.bestMove === null) return result.bestMove;
  const lines = result.lines
    .filter((line) => !line.bound && line.pv.length > 0)
    .slice(0, sampling.candidates);
  if (lines.length === 0) return result.bestMove;
  const scores = lines.map((line) => scoreToCp(line));
  const best = Math.max(...scores);
  const lapse = drawLapse(sampling, random);
  const pool = lines
    .map((line, i) => ({ move: line.pv[0] ?? result.bestMove, loss: best - (scores[i] ?? best) }))
    .filter(({ loss }) => loss <= lapse);
  const natural = prior ? sampling.natural : 0;
  const weights = pool.map(({ move, loss }) =>
    Math.exp(
      -loss / (LAPSE_SPREAD * lapse + LAPSE_FLOOR_CP) +
        natural * ((move === null ? undefined : prior?.get(move)) ?? 0),
    ),
  );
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
 * Between two depths of the scale the plan may search one ply deeper (`plan.deeper`).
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
  return pickMove(
    result,
    plan.sampling,
    random,
    plan.sampling ? humanPrior(position.fen, position.moves) : undefined,
  );
}
