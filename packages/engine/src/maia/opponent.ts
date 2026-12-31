import {
  fenOf,
  legalMoves,
  moveFromUci,
  positionFromFen,
  repetitionKey,
  uciOf,
  type Position,
} from '@chezz/core';
import type { Engine, Score, SearchPosition } from '../types';
import { boardTokens, moveIndex } from './encoding';
import type { MaiaPlan } from './levels';

/** The human-move model, wherever it runs. */
export interface MoveModel {
  evaluate(
    tokens: Float32Array,
    elo: number,
    signal?: AbortSignal,
  ): Promise<{ policy: Float32Array; win: number }>;
}

/** How many of the model's likeliest moves the engine checks at the strong levels. */
const CANDIDATES = 8;
const JUDGE_DEPTH = 10;
/** Above this winning chance the opponent stops drifting into repetitions. */
const WINNING = 0.7;
const REPEAT_WEIGHT = 0.1;

const normalise = (weights: number[]): number[] => {
  const total = weights.reduce((sum, w) => sum + w, 0);
  return weights.map((w) => (total > 0 ? w / total : 1 / weights.length));
};

/** Win percentage for the side to move (the same curve Lichess uses). */
const winPercent = (score: Score): number => {
  if (score.kind === 'mate') return score.value > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, score.value));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
};

/** The start position and every position after each move, then the current one. */
function replay(game: SearchPosition): { position: Position; seen: Set<string> } | undefined {
  const start = positionFromFen(game.fen);
  if (!start.ok) return undefined;
  const position = start.value;
  const seen = new Set([repetitionKey(position)]);
  for (const uci of game.moves ?? []) {
    const move = moveFromUci(position, uci);
    if (!move) return undefined;
    position.play(move);
    seen.add(repetitionKey(position));
  }
  return { position, seen };
}

/** Reweights the likeliest moves by how much win percentage the engine says each gives away. */
async function judge(
  engine: Engine,
  game: SearchPosition,
  moves: string[],
  weights: number[],
  strictness: number,
  signal?: AbortSignal,
): Promise<number[]> {
  const search = async (searchMoves?: string[]) => {
    await engine.setOptions({ limitStrength: false, multiPv: searchMoves?.length ?? 1 });
    return engine.search({
      position: game,
      limits: { depth: JUDGE_DEPTH, ...(searchMoves ? { searchMoves } : {}) },
      ...(signal ? { signal } : {}),
    }).result;
  };
  const best = (await search()).bestMove;
  const candidates = moves
    .map((move, i) => ({ move, weight: weights[i] ?? 0 }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, CANDIDATES)
    .map((entry) => entry.move);
  if (best && !candidates.includes(best)) candidates.push(best);
  const { lines } = await search(candidates);
  const wins = new Map<string, number>();
  for (const line of lines) {
    const move = line.pv[0];
    if (move) wins.set(move, winPercent(line.score));
  }
  if (wins.size === 0) return weights;
  const top = Math.max(...wins.values());
  return normalise(
    moves.map((move, i) => {
      const win = wins.get(move);
      return win === undefined ? 0 : (weights[i] ?? 0) * Math.exp((win - top) * strictness);
    }),
  );
}

export interface HumanMoveOptions {
  /** Needed when the plan consults the engine. */
  engine?: Engine;
  signal?: AbortSignal;
  random?: () => number;
}

/** The probability of every legal move under a plan. Empty when the game is over. */
export async function humanPolicy(
  model: MoveModel,
  game: SearchPosition,
  plan: MaiaPlan,
  { engine, signal }: Omit<HumanMoveOptions, 'random'> = {},
): Promise<{ move: string; probability: number }[]> {
  const current = replay(game);
  if (!current) return [];
  const { position, seen } = current;
  const legal = legalMoves(position);
  const moves = legal.map((move) => uciOf(position, move));
  if (moves.length === 0) return [];
  const black = position.turn === 'black';
  const { policy, win } = await model.evaluate(boardTokens(fenOf(position)), plan.elo, signal);
  const logits = moves.map((move) => (policy[moveIndex(move, black)] ?? -1e9) / plan.temperature);
  const highest = Math.max(...logits);
  let weights = normalise(logits.map((logit) => Math.exp(logit - highest)));
  if (plan.strictness > 0 && engine && moves.length > 1)
    weights = await judge(engine, game, moves, weights, plan.strictness, signal);
  if (win > WINNING) {
    weights = normalise(
      weights.map((weight, i) => {
        const move = legal[i];
        if (!move) return weight;
        const next = position.clone();
        next.play(move);
        return seen.has(repetitionKey(next)) ? weight * REPEAT_WEIGHT : weight;
      }),
    );
  }
  return moves.map((move, i) => ({ move, probability: weights[i] ?? 0 }));
}

/** Picks a move the way a player of the plan's strength would. `null` when there is none or the request was aborted. */
export async function chooseHumanMove(
  model: MoveModel,
  game: SearchPosition,
  plan: MaiaPlan,
  { random = Math.random, ...options }: HumanMoveOptions = {},
): Promise<string | null> {
  const policy = await humanPolicy(model, game, plan, options);
  if (options.signal?.aborted) return null;
  let remaining = random();
  for (const entry of policy) {
    remaining -= entry.probability;
    if (remaining < 0) return entry.move;
  }
  return policy.findLast((entry) => entry.probability > 0)?.move ?? null;
}
