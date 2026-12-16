import type { Chess } from 'chessops/chess';

export type { Color, Move, NormalMove, Role, Square } from 'chessops/types';

/** A standard-chess position (mutable; clone before changing). */
export type Position = Chess;

/** Result of parsing user input: never throws for bad input. */
export type Parsed<T, E = string> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Parsed<T, never> => ({ ok: true, value });
export const fail = <E>(error: E): Parsed<never, E> => ({ ok: false, error });

/** Why a position cannot be played. Codes are mapped to localized text by the UI. */
export type PositionIssue =
  'fen-syntax' | 'empty' | 'kings' | 'pawns-on-backrank' | 'opposite-check' | 'invalid';
