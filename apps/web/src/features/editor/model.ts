import { INITIAL_FEN, positionFromFen, type Color, type Role, type Square } from '@chezz/core';
import type { Detection, PieceKind } from '@chezz/vision';

export interface EditorPiece {
  color: Color;
  role: Role;
}

/** 64 squares, a1 = 0 … h8 = 63. */
export type Placement = readonly (EditorPiece | undefined)[];

export interface Castling {
  /** White king side, white queen side, black king side, black queen side. */
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}

export interface EditorState {
  pieces: Placement;
  turn: Color;
  /** What the person asked for; only rights that the placement allows are written to the FEN. */
  castling: Castling;
  /** File (0 to 7) of a pawn that has just moved two squares, if the position is to offer an en passant capture. */
  enPassant: number | undefined;
  halfmove: number;
  fullmove: number;
}

export interface EditorStart {
  state?: EditorState | undefined;
  /** Pieces that look alike share a number (from an image): changing one can change them all. */
  clusters?: readonly number[];
  /** Show the board from Black's side. */
  flipped?: boolean;
  /** One line about where the position came from ("Read from the picture…"). */
  note?: string;
}

export const ROLES: readonly Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
const LETTER: Record<Role, string> = {
  king: 'k',
  queen: 'q',
  rook: 'r',
  bishop: 'b',
  knight: 'n',
  pawn: 'p',
};
const ROLE_OF: Record<string, Role> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};
const KIND_ROLE: Record<PieceKind, Role> = ROLE_OF;

export const NO_CASTLING: Castling = { K: false, Q: false, k: false, q: false };

export const emptyState = (): EditorState => ({
  pieces: Array<EditorPiece | undefined>(64).fill(undefined),
  turn: 'white',
  castling: NO_CASTLING,
  enPassant: undefined,
  halfmove: 0,
  fullmove: 1,
});

/** The rights the placement allows: a king and a rook on their home squares. */
export function possibleCastling(pieces: Placement): Castling {
  const is = (square: Square, color: Color, role: Role): boolean =>
    pieces[square]?.color === color && pieces[square].role === role;
  return {
    K: is(4, 'white', 'king') && is(7, 'white', 'rook'),
    Q: is(4, 'white', 'king') && is(0, 'white', 'rook'),
    k: is(60, 'black', 'king') && is(63, 'black', 'rook'),
    q: is(60, 'black', 'king') && is(56, 'black', 'rook'),
  };
}

/** Files on which an en passant capture could be offered: an enemy pawn two squares from home with its square behind it empty. */
export function enPassantFiles(pieces: Placement, turn: Color): number[] {
  const files: number[] = [];
  const pawnRank = turn === 'white' ? 4 : 3; // the rank of the pawn that has just moved (0-based)
  const from = turn === 'white' ? 6 : 1;
  const behind = turn === 'white' ? 5 : 2;
  const mover: Color = turn === 'white' ? 'black' : 'white';
  for (let file = 0; file < 8; file++) {
    const pawn = pieces[pawnRank * 8 + file];
    if (
      pawn?.color === mover &&
      pawn.role === 'pawn' &&
      !pieces[behind * 8 + file] &&
      !pieces[from * 8 + file]
    )
      files.push(file);
  }
  return files;
}

export function placementFen(pieces: Placement): string {
  const ranks: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let text = '';
    let gap = 0;
    for (let file = 0; file < 8; file++) {
      const piece = pieces[rank * 8 + file];
      if (!piece) {
        gap++;
        continue;
      }
      if (gap > 0) text += String(gap);
      gap = 0;
      const letter = LETTER[piece.role];
      text += piece.color === 'white' ? letter.toUpperCase() : letter;
    }
    if (gap > 0) text += String(gap);
    ranks.push(text);
  }
  return ranks.join('/');
}

export function fenOf(state: EditorState): string {
  const possible = possibleCastling(state.pieces);
  const rights = (['K', 'Q', 'k', 'q'] as const)
    .filter((r) => state.castling[r] && possible[r])
    .join('');
  const ep =
    state.enPassant !== undefined &&
    enPassantFiles(state.pieces, state.turn).includes(state.enPassant)
      ? `${String.fromCharCode(97 + state.enPassant)}${state.turn === 'white' ? 6 : 3}`
      : '-';
  return `${placementFen(state.pieces)} ${state.turn === 'white' ? 'w' : 'b'} ${rights || '-'} ${ep} ${state.halfmove} ${state.fullmove}`;
}

/** Reads a FEN into editor state; `undefined` when it cannot be read. */
export function stateFromFen(fen: string): EditorState | undefined {
  const parsed = positionFromFen(fen);
  if (!parsed.ok) return undefined;
  const pieces = Array<EditorPiece | undefined>(64).fill(undefined);
  for (const [square, piece] of parsed.value.board)
    pieces[square] = { color: piece.color, role: piece.role };
  const field = fen.trim().split(/\s+/);
  const rights = field[2] ?? '-';
  const ep = field[3] ?? '-';
  return {
    pieces,
    turn: field[1] === 'b' ? 'black' : 'white',
    castling: {
      K: rights.includes('K'),
      Q: rights.includes('Q'),
      k: rights.includes('k'),
      q: rights.includes('q'),
    },
    enPassant: ep === '-' ? undefined : ep.charCodeAt(0) - 97,
    halfmove: Number(field[4] ?? 0) || 0,
    fullmove: Number(field[5] ?? 1) || 1,
  };
}

export const startState = (): EditorState => stateFromFen(INITIAL_FEN) ?? emptyState();

/** The editor's board from a detection, turned to White's side when `flipped` says the picture shows Black's. */
export function fromDetection(
  detection: Pick<Detection, 'cells'>,
  flipped: boolean,
): { pieces: Placement; clusters: number[] } {
  const pieces = Array<EditorPiece | undefined>(64).fill(undefined);
  const clusters = Array<number>(64).fill(-1);
  detection.cells.forEach((cell, index) => {
    const row = Math.floor(index / 8);
    const col = index % 8;
    const file = flipped ? 7 - col : col;
    const rank = flipped ? row : 7 - row;
    const square = rank * 8 + file;
    clusters[square] = cell.cluster;
    if (cell.piece)
      pieces[square] = {
        color: cell.piece.color === 'w' ? 'white' : 'black',
        role: KIND_ROLE[cell.piece.kind],
      };
  });
  return { pieces, clusters };
}

/** Sets every castling right the placement allows (used for the starting position and "reset"). */
export const allCastling = (pieces: Placement): Castling => possibleCastling(pieces);
