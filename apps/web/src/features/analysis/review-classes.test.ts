import { MOVE_CLASSES, type MoveClass } from '@chezz/analysis';
import { describe, expect, it } from 'vitest';
import { en } from '../../i18n/en';
import {
  CLASS_GLYPH,
  CLASS_LABEL,
  CLASS_TIP,
  findMistake,
  isMarked,
  isMistake,
} from './review-classes';

describe('move class presentation', () => {
  it('has a label and a tooltip for every class', () => {
    for (const rating of MOVE_CLASSES) {
      expect(en[CLASS_LABEL[rating]]).toBeTruthy();
      expect(en[CLASS_TIP[rating]]).toBeTruthy();
    }
  });

  it('marks only the moves worth a second look', () => {
    expect(MOVE_CLASSES.filter(isMarked)).toEqual([
      'brilliant',
      'great',
      'inaccuracy',
      'mistake',
      'miss',
      'blunder',
    ]);
    for (const rating of MOVE_CLASSES.filter(isMarked)) expect(CLASS_GLYPH[rating]).not.toBe('');
  });

  it('counts mistakes, misses and blunders, not inaccuracies, as mistakes', () => {
    expect(MOVE_CLASSES.filter(isMistake)).toEqual(['mistake', 'miss', 'blunder']);
  });
});

describe('findMistake', () => {
  // Position indices: 0 = start, i = after move i. classes[i - 1] rates the move that led to position i.
  const classes: MoveClass[] = ['best', 'blunder', 'good', 'inaccuracy', 'mistake', 'best'];

  it('finds the next mistake after a position', () => {
    expect(findMistake(classes, 0, 1)).toBe(2);
    expect(findMistake(classes, 2, 1)).toBe(5);
    expect(findMistake(classes, 5, 1)).toBeUndefined();
  });

  it('finds the previous mistake before a position', () => {
    expect(findMistake(classes, 6, -1)).toBe(5);
    expect(findMistake(classes, 5, -1)).toBe(2);
    expect(findMistake(classes, 2, -1)).toBeUndefined();
  });

  it('ignores inaccuracies', () => {
    expect(findMistake(['inaccuracy', 'good'], 0, 1)).toBeUndefined();
  });

  it('starts from the matching end for a position outside the reviewed line', () => {
    expect(findMistake(classes, -1, 1)).toBe(2);
    expect(findMistake(classes, -1, -1)).toBe(5);
  });

  it('handles an empty review', () => {
    expect(findMistake([], 0, 1)).toBeUndefined();
    expect(findMistake([], -1, -1)).toBeUndefined();
  });
});
