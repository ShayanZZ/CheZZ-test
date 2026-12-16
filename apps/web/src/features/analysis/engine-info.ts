import type { EnginePower } from '../../storage/settings';

/** Which Stockfish neural network searches, and how many threads it uses. Shown beside the analysis and on the opponent's strip. */
export interface EngineInfo {
  network: 'full' | 'compact';
  threads: number;
  /**
   * Why the full neural network could not start, when the person wanted it and the compact one is running instead.
   * Never hidden: the screen says it and offers to try again.
   */
  fallback?: string;
}

export interface RunningLevel {
  /** The level that is really searching: Full without its neural network (not downloaded, or it failed to start) is Standard. */
  level: EnginePower;
  network: 'full' | 'compact';
}

/**
 * What is running for a chosen level. Before the engine has started (`info` unknown) it is what is about to run, so
 * the label does not change when the engine becomes ready.
 */
export function runningLevel(
  power: EnginePower,
  fullInstalled: boolean,
  info?: EngineInfo,
): RunningLevel {
  const network = info?.network ?? (power === 'full' && fullInstalled ? 'full' : 'compact');
  return { level: power === 'full' && network === 'compact' ? 'standard' : power, network };
}

/** A start-up error as a short phrase for a sentence: "the engine did not respond in time". */
export function describeFailure(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const text = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^uncaught\s+/i, '')
    .replace(/\.$/, '');
  if (text === '') return 'unknown error';
  const short = text.length > 140 ? `${text.slice(0, 137)}…` : text;
  return short.charAt(0).toLowerCase() + short.slice(1);
}
