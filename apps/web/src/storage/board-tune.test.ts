import { describe, expect, it } from 'vitest';
import { NO_TUNE, tuneBoard } from './board-tune';

const board = { light: '#eeeed2', dark: '#769656' };

describe('board sliders', () => {
  it('leaves the colors alone at rest', () => {
    expect(tuneBoard(board, NO_TUNE)).toEqual(board);
  });
  it('turns the hue and clamps brightness', () => {
    expect(tuneBoard({ light: '#ff0000', dark: '#000000' }, { ...NO_TUNE, hue: 120 }).light).toBe(
      '#00ff00',
    );
    expect(tuneBoard(board, { ...NO_TUNE, brightness: 100 })).toEqual({
      light: '#ffffff',
      dark: '#ffffff',
    });
  });
});
