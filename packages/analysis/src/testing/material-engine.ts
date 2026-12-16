import { legalMoves, positionFromFen, uciOf } from '@chezz/core';
import type { Color, Position } from '@chezz/core';
import type {
  Engine,
  EngineIdentity,
  EngineOptions,
  InfoLine,
  Score,
  Search,
  SearchRequest,
  SearchResult,
} from '@chezz/engine';

const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 } as const;
const MATE_RANK = 100_000;

function material(position: Position, side: Color): number {
  let total = 0;
  for (const role of Object.keys(VALUES) as (keyof typeof VALUES)[]) {
    total += VALUES[role] * position.board[role].intersect(position.board[side]).size();
  }
  return total;
}

interface Rated {
  uci: string;
  rank: number;
  score: Score;
}

/** Looks two plies ahead (a move and the best reply) and counts material; mates in one are recognised. */
function rateMoves(position: Position): Rated[] {
  const me = position.turn;
  const them: Color = me === 'white' ? 'black' : 'white';
  return legalMoves(position).map((move) => {
    const uci = uciOf(position, move);
    const after = position.clone();
    after.play(move);
    if (after.isCheckmate()) return { uci, rank: MATE_RANK, score: { kind: 'mate', value: 1 } };
    if (after.isEnd()) return { uci, rank: 0, score: { kind: 'cp', value: 0 } };
    let worst = Number.POSITIVE_INFINITY;
    let matedIn1 = false;
    for (const reply of legalMoves(after)) {
      const next = after.clone();
      next.play(reply);
      if (next.isCheckmate()) {
        matedIn1 = true;
        break;
      }
      const value = next.isEnd() ? 0 : (material(next, me) - material(next, them)) * 100;
      worst = Math.min(worst, value);
    }
    if (matedIn1) return { uci, rank: -MATE_RANK, score: { kind: 'mate', value: -1 } };
    return { uci, rank: worst, score: { kind: 'cp', value: worst } };
  });
}

/**
 * A deterministic stand-in for a chess engine: instant, with predictable evaluations (material after two
 * plies), so review logic can be tested without Stockfish. Scores are from the side to move's view, like UCI.
 */
export class MaterialEngine implements Engine {
  /** FENs searched, in order. */
  readonly searched: string[] = [];
  private multiPv = 1;
  readonly ready: Promise<EngineIdentity> = Promise.resolve({
    name: 'MaterialFish',
    options: new Map(),
  });

  setOptions(options: Partial<EngineOptions>): Promise<void> {
    if (options.multiPv !== undefined) this.multiPv = options.multiPv;
    return Promise.resolve();
  }

  newGame(): Promise<void> {
    return Promise.resolve();
  }

  search(request: SearchRequest): Search {
    this.searched.push(request.position.fen);
    const parsed = positionFromFen(request.position.fen);
    const rated = parsed.ok ? rateMoves(parsed.value).sort((a, b) => b.rank - a.rank) : [];
    const top = rated.slice(0, this.multiPv);
    const lines: InfoLine[] = top.map((r, i) => ({
      depth: 1,
      multiPv: i + 1,
      score: r.score,
      pv: [r.uci],
    }));
    const stopped = request.signal?.aborted ?? false;
    const result = new Promise<SearchResult>((resolve) => {
      queueMicrotask(() => {
        for (const line of lines) request.onInfo?.(line);
        resolve({ bestMove: top[0]?.uci ?? null, lines, stopped });
      });
    });
    return { result, stop: () => undefined };
  }

  stop(): void {
    // Searches finish instantly; there is nothing to stop.
  }

  dispose(): void {
    // Nothing to release.
  }
}
