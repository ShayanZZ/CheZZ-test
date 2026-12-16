import type { Color, Game, Role, TreeNode } from '@chezz/core';
import { otherColor } from '@chezz/core';
import { squaresOfUci } from '../board/geometry';

/** Pawn = 1 … queen = 9, as players count material. */
export const MATERIAL: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

export interface Captures {
  /** Pieces each side has taken from the other, most valuable first. */
  taken: Record<Color, Role[]>;
  /** Material the side is ahead by (0 when level or behind). */
  advantage: Record<Color, number>;
}

/**
 * Reads the captures from the moves leading to `upto` (so stepping back through a game shows the captures of that
 * moment). A capture is a move whose SAN has an "x"; the piece taken stands on the target square in the position
 * before the move, or is a pawn for en passant.
 */
export function capturesUpTo(game: Game, upto: TreeNode): Captures {
  const taken: Record<Color, Role[]> = { white: [], black: [] };
  for (const node of game.tree.line(upto)) {
    if (!node.san.includes('x') || !node.parent) continue;
    const [, to] = squaresOfUci(node.uci);
    const role = game.position(node.parent).board.get(to)?.role ?? 'pawn';
    taken[game.moverOf(node)].push(role);
  }
  for (const color of ['white', 'black'] as const)
    taken[color].sort((a, b) => MATERIAL[b] - MATERIAL[a]);
  const total = (color: Color): number =>
    taken[color].reduce((sum, role) => sum + MATERIAL[role], 0);
  const lead = total('white') - total('black');
  return {
    taken,
    advantage: { white: Math.max(0, lead), black: Math.max(0, -lead) },
  };
}

/** The colour of the pieces a side has taken. */
export const takenColor = otherColor;
