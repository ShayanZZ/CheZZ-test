/**
 * Maia-3's input and output layout. The board is always seen from the side to move: with Black to move it is mirrored
 * top to bottom and the colors swap. 64 squares (a1 = 0) × 12 piece planes (own P N B R Q K, then the opponent's).
 */
export const TOKEN_COUNT = 64 * 12;
/** 64×64 from–to pairs, then promotions as from-file × to-file × piece. */
export const POLICY_SIZE = 4096 + 8 * 8 * 4;

const PIECES = 'pnbrqk';
const PROMOTIONS = 'qrbn';
const FILES = 'abcdefgh';

export function boardTokens(fen: string): Float32Array {
  const [board = '', turn = 'w'] = fen.split(' ');
  const black = turn === 'b';
  const tokens = new Float32Array(TOKEN_COUNT);
  let rank = 7;
  let file = 0;
  for (const char of board) {
    if (char === '/') {
      rank -= 1;
      file = 0;
    } else if (char >= '1' && char <= '8') {
      file += Number(char);
    } else {
      const piece = PIECES.indexOf(char.toLowerCase());
      if (piece < 0) continue; // e.g. the "~" promoted-piece marker
      const own = (char === char.toLowerCase()) === black;
      const square = (black ? 7 - rank : rank) * 8 + file;
      tokens[square * 12 + piece + (own ? 0 : 6)] = 1;
      file += 1;
    }
  }
  return tokens;
}

/** Where a UCI move sits in the model's policy output. */
export function moveIndex(uci: string, blackToMove: boolean): number {
  const file = (at: number): number => FILES.indexOf(uci[at] ?? '');
  const rank = (at: number): number => {
    const value = Number(uci[at]) - 1;
    return blackToMove ? 7 - value : value;
  };
  const promotion = uci[4];
  if (promotion !== undefined)
    return 4096 + file(0) * 32 + file(2) * 4 + PROMOTIONS.indexOf(promotion);
  return (rank(1) * 8 + file(0)) * 64 + rank(3) * 8 + file(2);
}
