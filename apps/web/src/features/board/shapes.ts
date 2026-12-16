import type { Square } from '@chezz/core';

/** The four colours of the marks and arrows a person draws on the board. */
export type ShapeColor = 'red' | 'green' | 'blue' | 'yellow';

/**
 * One annotation drawn by the person: a mark on a square (`from` and `to` are the same square) or an arrow from one
 * square to another.
 */
export interface Shape {
  from: Square;
  to: Square;
  color: ShapeColor;
}

export interface ShapeModifiers {
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * The colour a right-click or right-drag gets from the keys held down, as on Lichess and chess.com: no key is red,
 * Shift green, Ctrl (or Cmd on a Mac) blue and Alt yellow.
 */
export function shapeColorFor(keys: ShapeModifiers): ShapeColor {
  if (keys.altKey) return 'yellow';
  if (keys.ctrlKey || keys.metaKey) return 'blue';
  if (keys.shiftKey) return 'green';
  return 'red';
}

export const isMark = (shape: Shape): boolean => shape.from === shape.to;

const sameLine = (a: Shape, b: Shape): boolean => a.from === b.from && a.to === b.to;

/**
 * Adds a shape to the list, or takes it away again: drawing the same mark or arrow in the same colour twice removes
 * it, and drawing it in another colour changes its colour. Returns a new list.
 */
export function toggleShape(shapes: readonly Shape[], shape: Shape): Shape[] {
  const existing = shapes.find((other) => sameLine(other, shape));
  if (!existing) return [...shapes, shape];
  if (existing.color === shape.color) return shapes.filter((other) => other !== existing);
  return shapes.map((other) => (other === existing ? shape : other));
}

/** Tells whether two positions have the same pieces on the same squares, so annotations survive a redraw but not a move. */
export function samePieces(
  a: ReadonlyMap<Square, { color: string; role: string }>,
  b: ReadonlyMap<Square, { color: string; role: string }>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [square, piece] of a) {
    const other = b.get(square);
    if (other?.color !== piece.color || other.role !== piece.role) return false;
  }
  return true;
}
