import { legalMoves, positionFromFen, uciOf } from '@chezz/core';
import type { Engine, EngineOptions, InfoLine, SearchRequest, SearchResult } from '@chezz/engine';

/** Legal moves of a position in a fixed order, as UCI. */
export function movesOf(fen: string): string[] {
  const parsed = positionFromFen(fen);
  if (!parsed.ok) return [];
  return legalMoves(parsed.value)
    .map((move) => uciOf(parsed.value, move))
    .sort();
}

/**
 * An engine that reports the first `multiPv` legal moves (alphabetically) as its lines and then either finishes
 * (depth limit) or waits until it is aborted (infinite).
 */
export class FakeEngine implements Engine {
  readonly ready = Promise.resolve({ name: 'fake', options: new Map() });
  readonly searches: SearchRequest[] = [];
  options: Partial<EngineOptions> = {};
  disposed = false;

  /**
   * `scoreOf(fen, index)` is the score of the line with that index (0 = first), from the side to move's point of
   * view in centipawns. The default favours the first move by 20 centipawns per line.
   */
  constructor(
    private readonly scoreOf: (fen: string, index: number) => number = (_fen, i) => 30 - i * 20,
  ) {}

  setOptions(options: Partial<EngineOptions>): Promise<void> {
    Object.assign(this.options, options);
    return Promise.resolve();
  }
  newGame(): Promise<void> {
    return Promise.resolve();
  }
  stop(): void {
    // Nothing runs between searches.
  }
  dispose(): void {
    this.disposed = true;
  }
  search(request: SearchRequest) {
    this.searches.push(request);
    const moves = movesOf(request.position.fen);
    const count = Math.min(this.options.multiPv ?? 1, moves.length);
    const depth = request.limits.depth ?? 5;
    const lines: InfoLine[] = moves.slice(0, count).map((uci, i) => ({
      depth,
      multiPv: i + 1,
      score: { kind: 'cp', value: this.scoreOf(request.position.fen, i) },
      pv: [uci],
    }));
    const finish = (stopped: boolean): SearchResult => ({
      bestMove: moves[0] ?? null,
      lines,
      stopped,
    });
    const result = new Promise<SearchResult>((resolve) => {
      for (const line of lines) request.onInfo?.(line);
      if (request.limits.infinite) {
        request.signal?.addEventListener('abort', () => {
          resolve(finish(true));
        });
      } else resolve(finish(false));
    });
    return { result, stop: () => undefined };
  }
}
