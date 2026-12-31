import { alien, heraldic, regal } from './sets/themed';
export { classic } from './sets/classic';
export { crescent } from './sets/crescent';
export { artDeco, origami, stencil } from './sets/modern';
export { emblem } from './sets/emblem';
export { eyes } from './sets/eyes';
export { ornate } from './sets/ornate';
export { pixel } from './sets/pixel';
export { sculpted } from './sets/sculpted';
export { beach, cactus, duck, formal, ghost, swim } from './sets/themed';
export { symmetric } from './sets/symmetric';
export { loadPictures, needsPictures } from './sets/pictures';
export { CSS_COLORS, pieceMarkup, pieceSvg } from './render';
export { validatePieceSet } from './validate';
export { PIECE_ROLES, PIECE_VIEWBOX } from './types';
export type { PieceArt, PieceColor, PieceColors, PieceRole, PieceSet } from './types';

import { classic } from './sets/classic';
import { crescent } from './sets/crescent';
import { artDeco, origami, stencil } from './sets/modern';
import { emblem } from './sets/emblem';
import { eyes } from './sets/eyes';
import { ornate } from './sets/ornate';
import { pixel } from './sets/pixel';
import { sculpted } from './sets/sculpted';
import { beach, cactus, duck, formal, ghost, swim } from './sets/themed';
import { symmetric } from './sets/symmetric';
import type { PieceSet } from './types';

/** Every piece set that ships with the app, in the order shown in settings. */
export const PIECE_SETS: readonly PieceSet[] = [
  classic,
  symmetric,
  emblem,
  sculpted,
  regal,
  heraldic,
  origami,
  stencil,
  crescent,
  ornate,
  artDeco,
  pixel,
  duck,
  eyes,
  cactus,
  beach,
  swim,
  formal,
  ghost,
  alien,
];

export const DEFAULT_PIECE_SET_ID = classic.id;

export function pieceSetById(id: string): PieceSet {
  // Saved settings may still hold a set's earlier id.
  const current = id === 'casual' ? 'swim' : id;
  return PIECE_SETS.find((set) => set.id === current) ?? classic;
}
