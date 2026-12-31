/** Sacrifice and recapture detection, ported from Chesskit's `chess.ts` (AGPL-3.0). */
import { moveFromUci, type Color, type Position } from '@chezz/core';

const VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 } as const;
const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen'] as const;

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

const balance = (position: Position, color: Color): number =>
  ROLES.reduce(
    (sum, role) =>
      sum +
      VALUES[role] *
        (position.board.pieces(color, role).size() -
          position.board.pieces(other(color), role).size()),
    0,
  );

/** Whether playing `line` (the move, then the engine's reply line) leaves the mover behind in material. */
export function isPieceSacrifice(position: Position, line: readonly string[]): boolean {
  const mover = position.turn;
  const at = position.clone();
  const taken: Record<Color, string[]> = { white: [], black: [] };
  let quietLeft = 1;
  for (const uci of line.slice(0, line.length - (line.length % 2))) {
    const move = moveFromUci(at, uci);
    if (!move) break;
    const side = at.turn;
    const count = () => ROLES.map((role) => at.board.pieces(other(side), role).size());
    const before = count();
    at.play(move);
    const after = count();
    const role = ROLES.find((_, i) => (after[i] ?? 0) < (before[i] ?? 0));
    if (role) {
      taken[side].push(role);
      quietLeft = 1;
    } else if (--quietLeft < 0) break;
  }
  // Even trades cancel out; a stray pawn is not a sacrifice.
  for (const role of [...taken.white]) {
    const match = taken.black.indexOf(role);
    if (match < 0) continue;
    taken.black.splice(match, 1);
    taken.white.splice(taken.white.indexOf(role), 1);
  }
  const left = [...taken.white, ...taken.black];
  if (Math.abs(taken.white.length - taken.black.length) <= 1 && left.every((r) => r === 'pawn'))
    return false;
  return balance(at, mover) < balance(position, mover);
}

/** `first` took a piece and `second` takes back on the same square. */
export function isSimpleRecapture(before: Position, first: string, second: string): boolean {
  if (first.slice(2, 4) !== second.slice(2, 4)) return false;
  const move = moveFromUci(before, first);
  return !!move && 'from' in move && before.board.get(move.to) !== undefined;
}
