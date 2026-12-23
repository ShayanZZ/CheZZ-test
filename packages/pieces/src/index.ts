export { classic } from './sets/classic';
export { emblem } from './sets/emblem';
export { geometric } from './sets/geometric';
export { modern } from './sets/modern';
export { outline } from './sets/outline';
export { symmetric } from './sets/symmetric';
export { CSS_COLORS, pieceMarkup, pieceSvg } from './render';
export { validatePieceSet } from './validate';
export { PIECE_ROLES, PIECE_VIEWBOX } from './types';
export type { PieceArt, PieceColor, PieceColors, PieceRole, PieceSet } from './types';

import { classic } from './sets/classic';
import { emblem } from './sets/emblem';
import { geometric } from './sets/geometric';
import { modern } from './sets/modern';
import { outline } from './sets/outline';
import { symmetric } from './sets/symmetric';
import type { PieceSet } from './types';

/** Every piece set that ships with the app, in the order shown in settings. */
export const PIECE_SETS: readonly PieceSet[] = [
  classic,
  symmetric,
  modern,
  geometric,
  outline,
  emblem,
];

export const DEFAULT_PIECE_SET_ID = classic.id;

export function pieceSetById(id: string): PieceSet {
  return PIECE_SETS.find((set) => set.id === id) ?? classic;
}
