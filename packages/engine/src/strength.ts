import type { Engine, SearchPosition } from './types';

/** Node budget of the top level: the engine without limits. */
export const TOP_NODES = 2_500_000;

export interface TopMoveOptions {
  signal?: AbortSignal;
  /** Upper bound on thinking time, derived from the clocks. */
  maxTimeMs?: number;
  maxNodes?: number;
}

/** The engine's own best move, at full strength. Lower levels are played by the human-move model (`maia/`). */
export async function bestMove(
  engine: Engine,
  position: SearchPosition,
  { signal, maxTimeMs, maxNodes = TOP_NODES }: TopMoveOptions = {},
): Promise<string | null> {
  await engine.setOptions({ limitStrength: false, multiPv: 1 });
  const result = await engine.search({
    position,
    limits: { nodes: maxNodes, ...(maxTimeMs === undefined ? {} : { moveTimeMs: maxTimeMs }) },
    ...(signal ? { signal } : {}),
  }).result;
  return result.bestMove;
}
