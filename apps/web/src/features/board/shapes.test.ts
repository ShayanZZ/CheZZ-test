import { describe, expect, it } from 'vitest';
import { isMark, samePieces, shapeColorFor, toggleShape, type Shape } from './shapes';

const keys = (over: Partial<Parameters<typeof shapeColorFor>[0]> = {}) => ({
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...over,
});

describe('shapeColorFor', () => {
  it('is red with no key held', () => {
    expect(shapeColorFor(keys())).toBe('red');
  });
  it('is green with Shift, blue with Ctrl or Cmd and yellow with Alt', () => {
    expect(shapeColorFor(keys({ shiftKey: true }))).toBe('green');
    expect(shapeColorFor(keys({ ctrlKey: true }))).toBe('blue');
    expect(shapeColorFor(keys({ metaKey: true }))).toBe('blue');
    expect(shapeColorFor(keys({ altKey: true }))).toBe('yellow');
  });
});

describe('toggleShape', () => {
  const arrow: Shape = { from: 12, to: 28, color: 'red' };

  it('adds a new shape', () => {
    expect(toggleShape([], arrow)).toEqual([arrow]);
  });
  it('removes the same shape drawn again in the same colour', () => {
    expect(toggleShape([arrow], { ...arrow })).toEqual([]);
  });
  it('changes the colour when the same line is drawn in another colour', () => {
    expect(toggleShape([arrow], { ...arrow, color: 'green' })).toEqual([
      { ...arrow, color: 'green' },
    ]);
  });
  it('keeps other shapes when one is removed', () => {
    const mark: Shape = { from: 4, to: 4, color: 'blue' };
    expect(toggleShape([mark, arrow], { ...arrow })).toEqual([mark]);
  });
  it('treats an arrow and its reverse as different shapes', () => {
    expect(toggleShape([arrow], { from: 28, to: 12, color: 'red' })).toHaveLength(2);
  });
  it('does not change the list it was given', () => {
    const list = [arrow];
    toggleShape(list, { ...arrow });
    expect(list).toEqual([arrow]);
  });
});

describe('isMark', () => {
  it('is true only when the shape starts and ends on one square', () => {
    expect(isMark({ from: 9, to: 9, color: 'red' })).toBe(true);
    expect(isMark({ from: 9, to: 10, color: 'red' })).toBe(false);
  });
});

describe('samePieces', () => {
  const white = { color: 'white', role: 'pawn' };
  it('is true for equal positions and false after a move or a promotion', () => {
    expect(samePieces(new Map([[8, white]]), new Map([[8, { ...white }]]))).toBe(true);
    expect(samePieces(new Map([[8, white]]), new Map([[16, white]]))).toBe(false);
    expect(samePieces(new Map([[8, white]]), new Map([[8, { ...white, role: 'queen' }]]))).toBe(
      false,
    );
    expect(samePieces(new Map([[8, white]]), new Map())).toBe(false);
  });
});
