import type { Color } from '@chezz/core';
import type { Engine, InfoLine, SearchLimits, SearchResult } from '@chezz/engine';
import { toWhite } from './eval';
import type { AnalysisLine, PositionAnalysis } from './types';

export interface AnalyzeOptions {
  /** The game up to `fen`, so that repetitions count. */
  history?: { startFen: string; moves: string[] };
  fen: string;
  /** Number of lines to compute (1 to 5 in the app). Default 1. */
  multiPv?: number;
  /** Depth, nodes or time limit; `{ infinite: true }` runs until the signal aborts. */
  limits: SearchLimits;
  /** Ask the engine for win / draw / loss estimates. Default false. */
  showWdl?: boolean;
  /** Called with a fresh snapshot whenever the engine reports a line. Throttle in the UI if needed. */
  onUpdate?: (analysis: PositionAnalysis) => void;
  /** Aborting stops the search; the promise still resolves with what was found (`stopped: true`). */
  signal?: AbortSignal;
}

/** The side to move, read from a FEN without parsing the whole position. */
export const turnOfFen = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white');

function toLine(info: InfoLine, turn: Color): AnalysisLine {
  const line: AnalysisLine = {
    rank: info.multiPv,
    depth: info.depth,
    score: toWhite(info.score, turn),
    pv: info.pv,
  };
  if (info.selDepth !== undefined) line.selDepth = info.selDepth;
  if (info.nodes !== undefined) line.nodes = info.nodes;
  if (info.wdl) {
    const [win, draw, loss] = info.wdl;
    line.wdl = turn === 'white' ? [win, draw, loss] : [loss, draw, win];
  }
  return line;
}

function snapshot(
  fen: string,
  turn: Color,
  byRank: ReadonlyMap<number, AnalysisLine>,
  bestMove: string | null,
  stopped: boolean,
): PositionAnalysis {
  const lines = [...byRank.values()].sort((a, b) => a.rank - b.rank);
  return { fen, turn, depth: lines[0]?.depth ?? 0, lines, bestMove, stopped };
}

/**
 * Searches one position and reports every line from White's point of view (UCI reports the side to move's).
 * The engine is used exclusively for the duration: a search still running on it is stopped first.
 *
 * Lines that are only bounds (an aspiration window failing high or low) are not shown while an exact line for
 * that rank exists; they appear only when a search ended before any exact line was produced.
 */
export async function analyzePosition(
  engine: Engine,
  { fen, history, multiPv = 1, limits, showWdl = false, onUpdate, signal }: AnalyzeOptions,
): Promise<PositionAnalysis> {
  const turn = turnOfFen(fen);
  engine.stop();
  await engine.setOptions({ multiPv, showWdl });
  const byRank = new Map<number, AnalysisLine>();
  let best: string | null = null;
  const search = engine.search({
    position: history?.moves.length ? { fen: history.startFen, moves: history.moves } : { fen },
    limits,
    ...(signal ? { signal } : {}),
    onInfo: (info) => {
      if (info.bound || info.pv.length === 0) return;
      const line = toLine(info, turn);
      const current = byRank.get(line.rank);
      if (current && current.depth > line.depth) return;
      byRank.set(line.rank, line);
      if (line.rank === 1) best = line.pv[0] ?? best;
      onUpdate?.(snapshot(fen, turn, byRank, best, false));
    },
  });
  const result: SearchResult = await search.result;
  for (const info of result.lines) {
    const line = toLine(info, turn);
    if (!byRank.has(line.rank) && line.pv.length > 0) byRank.set(line.rank, line);
  }
  const final = snapshot(fen, turn, byRank, result.bestMove, result.stopped);
  onUpdate?.(final);
  return final;
}
