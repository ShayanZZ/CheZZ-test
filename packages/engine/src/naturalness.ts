import { legalMoves, moveFromUci, positionFromFen, uciOf } from '@chezz/core';
import type { Position, Square } from '@chezz/core';

/**
 * A rough picture of which moves people actually choose, used by the weak levels (`pickMove`). Left alone, a player that picks
 * at random among the moves a search finds about equal plays moves no person plays: kings walking out, rooks to the edge,
 * edge pawns pushed in the opening, a bishop shuffled back and forth. People choose among natural moves (they develop, castle,
 * take, give check, open the centre) and their mistakes are natural-looking moves that happen to be bad. Each legal move gets
 * a log weight from simple features of the move; the sum is added to the choice, so a slip hangs a piece the way a
 * person does, with a developing move, a capture or a check, and not with a king walk.
 */
const W = {
  capture: 0.9,
  /** Takes something worth more than the capturing piece. */
  winsMaterial: 0.5,
  /** Takes on the square the opponent has just moved to. */
  recapture: 0.5,
  check: 0.5,
  castle: 1.6,
  develop: { knight: 1.3, bishop: 1.0 },
  /** A knight that develops to the edge file. */
  knightToEdge: -0.7,
  centrePawnStart: 1.3,
  /** Pushing an edge pawn in the opening, and later. */
  edgePawnOpening: -1.3,
  edgePawnLater: -0.3,
  sidePawnOpening: -0.2,
  queenOpening: -1.0,
  kingWalk: -2.2,
  rookOpening: -1.1,
  /** The piece that has just moved moves again while other minor pieces are still at home. */
  shuffleOpening: -1.6,
  shuffleLater: -0.6,
  /** A piece going straight back to the square it came from. */
  undo: -2.0,
  retreatToHome: -0.8,
  centre: 0.22,
} as const;

const file = (sq: Square): number => sq & 7;
const rank = (sq: Square): number => sq >> 3;
const centrality = (sq: Square): number =>
  3.5 - Math.max(Math.abs(file(sq) - 3.5), Math.abs(rank(sq) - 3.5));
const VALUE: Record<string, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

interface Played {
  from: Square;
  to: Square;
  capture: boolean;
}

/**
 * Log weights for the legal moves of the position reached by `moves` from `startFen`, keyed by UCI. `undefined` when the
 * position or the moves cannot be read (the caller then chooses without a prior).
 */
export function humanPrior(
  startFen: string,
  moves: readonly string[] = [],
): Map<string, number> | undefined {
  const parsed = positionFromFen(startFen);
  if (!parsed.ok) return undefined;
  const pos: Position = parsed.value;
  const history: Played[] = [];
  const colours: string[] = [];
  for (const uci of moves) {
    const move = moveFromUci(pos, uci);
    if (!move || !('from' in move)) return undefined;
    const target = pos.board.get(move.to);
    const mover = pos.board.get(move.from);
    const castle =
      mover?.role === 'king' && target?.color === mover.color && target.role === 'rook';
    history.push({
      from: move.from,
      to: castle ? (move.to > move.from ? move.from + 2 : move.from - 2) : move.to,
      capture:
        !castle &&
        (target !== undefined || (mover?.role === 'pawn' && file(move.from) !== file(move.to))),
    });
    colours.push(pos.turn);
    pos.play(move);
  }
  const us = pos.turn;
  const own = history.filter((_, i) => colours[i] === us);
  const lastOpponent = history.at(-1);
  const fullmoves = pos.fullmoves;
  const open = Math.min(1, Math.max(0, (16 - fullmoves) / 8));
  const homeRank = us === 'white' ? 0 : 7;
  const homeSquares: Square[] = us === 'white' ? [1, 2, 5, 6] : [57, 58, 61, 62];
  const undeveloped = homeSquares.filter((sq) => {
    const piece = pos.board.get(sq);
    return piece?.color === us && (piece.role === 'knight' || piece.role === 'bishop');
  }).length;
  const endgame = pos.board.queen.isEmpty() || pos.board.occupied.size() <= 10;
  const inCheck = pos.isCheck();
  const prior = new Map<string, number>();
  for (const move of legalMoves(pos)) {
    if (!('from' in move)) continue;
    const piece = pos.board.get(move.from);
    if (!piece) continue;
    const target = pos.board.get(move.to);
    const castle = piece.role === 'king' && target?.color === us && target.role === 'rook';
    const capture =
      !castle &&
      (target !== undefined || (piece.role === 'pawn' && file(move.from) !== file(move.to)));
    const to = castle ? (move.to > move.from ? move.from + 2 : move.from - 2) : move.to;
    let w = 0;
    if (castle) w += W.castle;
    if (capture) {
      w += W.capture;
      const victim = target ? (VALUE[target.role] ?? 0) : 1;
      if (victim > (VALUE[piece.role] ?? 0)) w += W.winsMaterial;
      if (lastOpponent?.to === move.to) w += W.recapture;
    }
    const next = pos.clone();
    next.play(move);
    if (next.isCheck()) w += W.check;
    const f = file(move.from);
    const fromHome = rank(move.from) === homeRank;
    const recent = own.slice(-3);
    const shuffled = recent.find((h) => h.to === move.from && !h.capture);
    switch (piece.role) {
      case 'knight':
      case 'bishop':
        if (fromHome && !capture) {
          w += W.develop[piece.role];
          if (piece.role === 'knight' && (file(to) === 0 || file(to) === 7)) w += W.knightToEdge;
        }
        if (!castle && rank(to) === homeRank && !fromHome) w += W.retreatToHome;
        w += W.centre * (centrality(to) - centrality(move.from));
        break;
      case 'pawn':
        if (!capture) {
          const startRank = us === 'white' ? 1 : 6;
          if ((f === 3 || f === 4) && rank(move.from) === startRank) w += W.centrePawnStart;
          else if (f === 0 || f === 7) w += W.edgePawnOpening * open + W.edgePawnLater * (1 - open);
          else if (f === 1 || f === 6) w += W.sidePawnOpening * open;
        }
        break;
      case 'queen':
        w += W.queenOpening * open;
        break;
      case 'rook':
        w += W.rookOpening * open;
        break;
      case 'king':
        if (!castle && !inCheck && !endgame) w += W.kingWalk;
        break;
    }
    if (shuffled && piece.role !== 'pawn' && !capture) {
      w +=
        undeveloped > 0
          ? W.shuffleOpening * Math.max(open, 0.5)
          : W.shuffleLater * Math.max(open, 0.5);
      if (to === shuffled.from) w += W.undo;
    }
    prior.set(uciOf(pos, move), w);
  }
  return prior;
}
