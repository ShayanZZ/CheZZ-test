import { describe, expect, it } from 'vitest';
import { DEFAULT_SETUP } from '../features/play/setup';
import { clearSavedGameIn, readSavedGame, saveGameTo, type SavedGame } from './saved-game';

class MemoryStore {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const game: SavedGame = {
  setup: { ...DEFAULT_SETUP, mode: 'local' },
  playerColor: 'white',
  moves: ['e2e4', 'e7e5'],
  clocks: [{ white: 300000, black: 300000, active: undefined }],
  flipped: true,
  savedAt: 1,
};

describe('saved game', () => {
  it('round-trips through storage and can be cleared', () => {
    const store = new MemoryStore();
    saveGameTo(store, game);
    const text = store.getItem('chezz.game');
    expect(readSavedGame(text)).toEqual(game);
    clearSavedGameIn(store);
    expect(readSavedGame(store.getItem('chezz.game'))).toBeUndefined();
  });

  it('keeps the starting position of an imported game', () => {
    const store = new MemoryStore();
    const fen = '8/5pk1/6p1/7p/5P1P/6P1/5K2/3R4 w - - 0 1';
    saveGameTo(store, { ...game, fen, moves: ['d1d7'] });
    expect(readSavedGame(store.getItem('chezz.game'))?.fen).toBe(fen);
  });

  it('ignores damaged, empty or foreign data instead of failing', () => {
    expect(readSavedGame(undefined)).toBeUndefined();
    expect(readSavedGame('not json')).toBeUndefined();
    expect(readSavedGame('{"version":99,"game":{}}')).toBeUndefined();
    expect(
      readSavedGame(JSON.stringify({ version: 1, game: { ...game, moves: [] } })),
    ).toBeUndefined();
    expect(
      readSavedGame(JSON.stringify({ version: 1, game: { ...game, moves: [1, 2] } })),
    ).toBeUndefined();
    expect(
      readSavedGame(JSON.stringify({ version: 1, game: { ...game, playerColor: 'green' } })),
    ).toBeUndefined();
  });

  it('drops a damaged clock list but keeps the game', () => {
    const text = JSON.stringify({ version: 1, game: { ...game, clocks: [{ white: 'x' }] } });
    expect(readSavedGame(text)?.clocks).toEqual([]);
    expect(readSavedGame(text)?.moves).toEqual(game.moves);
  });
});
