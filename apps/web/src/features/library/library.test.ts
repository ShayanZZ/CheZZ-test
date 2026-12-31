import { Game } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import {
  entriesFromPgn,
  entryFromPlayed,
  entryFromSaved,
  joinPgn,
  outcomeForPerson,
  type LibraryGame,
} from './entry';
import { GameLibrary, memoryLibrary } from './library';
import { MemoryGameStore } from './storage';
import { DEFAULT_QUERY, accuracyOf, queryGames } from './query';

const T0 = Date.UTC(2026, 11, 7, 10, 0, 0);

function played(
  moves: string[],
  extra: Partial<Parameters<typeof entryFromPlayed>[1]> = {},
): LibraryGame {
  const game = Game.standard();
  for (const uci of moves) game.playUci(uci);
  return entryFromPlayed(game, {
    source: 'engine',
    playerColor: 'white',
    level: 1400,
    scale: 'chesscom',
    time: undefined,
    playedAt: T0,
    ...extra,
  });
}

const FOOLS = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const SCHOLARS = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];

describe('entryFromPlayed', () => {
  it('records a finished game with the tags that say who played', () => {
    const entry = played(FOOLS);
    expect(entry.result).toBe('0-1');
    expect(entry.termination).toBe('checkmate');
    expect(entry.plies).toBe(4);
    expect(entry.white).toBe('Player');
    expect(entry.black).toBe('CheZZ engine');
    expect(entry.level).toBe(1400);
    expect(entry.pgn).toContain('[Date "2026.12.07"]');
    expect(entry.pgn).toContain('[BlackElo "1400"]');
    expect(entry.pgn).toContain('[Result "0-1"]');
    expect(outcomeForPerson(entry)).toBe('loss');
  });

  it('records an unfinished game with the result *', () => {
    const entry = played(['e2e4', 'e7e5', 'g1f3']);
    expect(entry.result).toBe('*');
    expect(entry.termination).toBeUndefined();
    expect(outcomeForPerson(entry)).toBe('unfinished');
  });

  it('names the opening and the clock', () => {
    const entry = played(['e2e4', 'c7c5', 'g1f3'], {
      time: { initialMs: 300_000, incrementMs: 3000 },
    });
    expect(entry.opening).toMatch(/Sicilian/);
    expect(entry.control).toBe('5 + 3');
    expect(entry.pgn).toContain('[TimeControl "300+3"]');
  });

  it('puts the engine’s Elo on its own side', () => {
    const entry = played(['e2e4'], { playerColor: 'black' });
    expect(entry.white).toBe('CheZZ engine');
    expect(entry.black).toBe('Player');
    expect(entry.pgn).toContain('[WhiteElo "1400"]');
  });

  it('has no side of its own for two players', () => {
    const entry = played(FOOLS, { source: 'local' });
    expect(entry.white).toBe('White');
    expect(entry.playerColor).toBeUndefined();
    expect(outcomeForPerson(entry)).toBeUndefined();
  });
});

describe('entryFromSaved', () => {
  it('replays a stored game', () => {
    const entry = entryFromSaved({
      setup: {
        mode: 'engine',
        color: 'white',
        level: 800,
        scale: 'chesscom',
        time: undefined,
        faceToFace: false,
      },
      playerColor: 'white',
      moves: ['d2d4', 'd7d5', 'c2c4'],
      clocks: [],
      flipped: false,
      savedAt: T0,
    });
    expect(entry.plies).toBe(3);
    expect(entry.result).toBe('*');
    expect(entry.opening).toMatch(/Queen's Gambit/);
    expect(entry.playedAt).toBe(T0);
  });
});

describe('entriesFromPgn', () => {
  const two = `[Event "A"]\n[White "Anna"]\n[Black "Ben"]\n[Date "2024.03.05"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0\n\n[Event "B"]\n[White "Cleo"]\n[Black "Dan"]\n[Date "2024.??.??"]\n[Result "1/2-1/2"]\n\n1. d4 d5 1/2-1/2\n`;

  it('reads every game and uses the Date tag when it is complete', () => {
    const read = entriesFromPgn(two, T0);
    expect(read?.entries).toHaveLength(2);
    const [first, second] = read?.entries ?? [];
    expect(first?.source).toBe('imported');
    expect(first?.white).toBe('Anna');
    expect(first?.result).toBe('1-0');
    expect(first?.playedAt).toBe(Date.UTC(2024, 2, 5));
    expect(second?.playedAt).toBe(T0);
    expect(second?.result).toBe('1/2-1/2');
  });

  it('reports games beyond the limit and games without moves', () => {
    const read = entriesFromPgn(`${two}\n[Event "C"]\n\n*\n`, T0, 2);
    expect(read?.entries).toHaveLength(2);
    expect(read?.beyondLimit).toBe(1);
    const all = entriesFromPgn(`${two}\n[Event "C"]\n\n*\n`, T0);
    expect(all?.empty).toBe(1);
  });

  it('gives the same key to the same game read twice', () => {
    const a = entriesFromPgn(two, T0)?.entries[0];
    const b = entriesFromPgn(two, T0 + 5)?.entries[0];
    expect(a?.key).toBe(b?.key);
    expect(a?.id).not.toBe(b?.id);
  });

  it('returns nothing for text that is no PGN', () => {
    expect(entriesFromPgn('', T0)?.entries ?? []).toHaveLength(0);
  });
});

describe('joinPgn', () => {
  it('separates games with a blank line and ends with a newline', () => {
    const text = joinPgn([played(FOOLS), played(SCHOLARS)]);
    expect(text.endsWith('\n')).toBe(true);
    expect(entriesFromPgn(text, T0)?.entries).toHaveLength(2);
  });
});

describe('queryGames', () => {
  const a = played(FOOLS, { playedAt: T0 });
  const b = played(SCHOLARS, { playedAt: T0 + 1000, source: 'local' });
  const c = played(['e2e4', 'e7e5', 'g1f3'], { playedAt: T0 + 2000 });
  const all = [a, b, c];

  it('sorts', () => {
    expect(queryGames(all, DEFAULT_QUERY).map((g) => g.id)).toEqual([c.id, b.id, a.id]);
    expect(queryGames(all, { ...DEFAULT_QUERY, sort: 'oldest' })[0]?.id).toBe(a.id);
    expect(queryGames(all, { ...DEFAULT_QUERY, sort: 'longest' })[0]?.id).toBe(b.id);
    expect(queryGames(all, { ...DEFAULT_QUERY, sort: 'shortest' })[0]?.id).toBe(c.id);
  });

  it('filters by source and result', () => {
    expect(queryGames(all, { ...DEFAULT_QUERY, source: 'local' })).toEqual([b]);
    expect(queryGames(all, { ...DEFAULT_QUERY, result: '*' })).toEqual([c]);
    expect(queryGames(all, { ...DEFAULT_QUERY, result: '0-1' })).toEqual([a]);
  });

  it('needs every word typed to match', () => {
    expect(queryGames(all, { ...DEFAULT_QUERY, text: 'engine 1400' })).toHaveLength(2);
    expect(queryGames(all, { ...DEFAULT_QUERY, text: '2026-12-07 two players' })).toEqual([b]);
    expect(queryGames(all, { ...DEFAULT_QUERY, text: 'nobody' })).toEqual([]);
  });
});

describe('sorting by accuracy', () => {
  const review = (white: number | null, black: number | null) => ({
    effort: 'standard' as const,
    engine: 'fake',
    at: T0,
    summary: {
      white: { moves: 2, accuracy: white, acpl: 10, counts: {} as never },
      black: { moves: 2, accuracy: black, acpl: 30, counts: {} as never },
    },
  });
  const withReview = (
    game: ReturnType<typeof played>,
    white: number | null,
    black: number | null,
  ) => ({
    ...game,
    review: review(white, black),
  });
  const plain = played(['e2e4', 'e7e5'], { playedAt: T0 });
  const high = withReview(played(['e2e4', 'e7e5', 'g1f3'], { playedAt: T0 + 1 }), 90, 80);
  const low = withReview(played(['d2d4', 'd7d5'], { playedAt: T0 + 2 }), 50, 40);
  const all = [plain, high, low];

  it("uses the person's own side against the engine and the average of both sides otherwise", () => {
    const local = played(['e2e4', 'e7e5'], { source: 'local' });
    expect(accuracyOf(withReview({ ...plain, playerColor: 'black' }, 90, 40))).toBe(40);
    expect(accuracyOf(withReview(local, 90, 40))).toBe(65);
    expect(accuracyOf(withReview(local, null, 40))).toBe(40);
    expect(accuracyOf(withReview(local, null, null))).toBeUndefined();
    expect(accuracyOf(plain)).toBeUndefined();
  });
  it('shows only the reviewed or only the games without a review', () => {
    const ids = (review: 'all' | 'reviewed' | 'unreviewed') =>
      queryGames(all, { ...DEFAULT_QUERY, review })
        .map((g) => g.id)
        .sort();
    expect(ids('reviewed')).toEqual([high.id, low.id].sort());
    expect(ids('unreviewed')).toEqual([plain.id]);
    expect(ids('all')).toEqual([plain.id, high.id, low.id].sort());
  });
  it('puts the best or the worst first and games without a review last either way', () => {
    const order = (sort: 'accuracy-high' | 'accuracy-low') =>
      queryGames(all, { ...DEFAULT_QUERY, sort }).map((g) => g.id);
    expect(order('accuracy-high')).toEqual([high.id, low.id, plain.id]);
    expect(order('accuracy-low')).toEqual([low.id, high.id, plain.id]);
  });
});

describe('GameLibrary', () => {
  it('adds, skips duplicates on request, removes and restores', async () => {
    const lib = memoryLibrary();
    await lib.load();
    const a = played(FOOLS);
    expect(lib.add([a]).added).toHaveLength(1);
    const again = { ...a, id: 'other' };
    expect(lib.add([again], true)).toEqual({ added: [], duplicates: 1 });
    expect(lib.add([again]).added).toHaveLength(1);
    const removed = lib.remove([a.id]);
    expect(removed).toEqual([a]);
    expect(lib.games.value.map((g) => g.id)).toEqual(['other']);
    lib.restore(removed);
    lib.restore(removed);
    expect(lib.games.value).toHaveLength(2);
    await lib.flush();
    expect(lib.problem.value).toBeUndefined();
  });

  it('keeps games added before the store was open', async () => {
    const lib = memoryLibrary();
    lib.add([played(FOOLS)]);
    await lib.load();
    await lib.flush();
    expect(lib.status.value).toBe('ready');
    expect(lib.games.value).toHaveLength(1);
    expect(lib.storeKind.value).toBe('memory');
  });

  it('says so when the store refuses a write', async () => {
    const lib = new (
      memoryLibrary().constructor as new (
        open: () => Promise<{
          kind: 'memory';
          all: () => Promise<never[]>;
          put: () => Promise<void>;
          remove: () => Promise<void>;
        }>,
      ) => ReturnType<typeof memoryLibrary>
    )(() =>
      Promise.resolve({
        kind: 'memory',
        all: () => Promise.resolve([]),
        put: () => Promise.reject(new Error('Quota exceeded')),
        remove: () => Promise.resolve(),
      }),
    );
    await lib.load();
    lib.add([played(FOOLS)]);
    await lib.flush();
    expect(lib.problem.value).toBe('Quota exceeded');
  });
});

describe('a review kept with its game', () => {
  const review = (accuracy: number) => ({
    effort: 'standard' as const,
    engine: 'fake',
    at: T0,
    summary: {
      white: { moves: 2, accuracy, acpl: 10, counts: {} as never },
      black: { moves: 2, accuracy: 50, acpl: 30, counts: {} as never },
    },
  });

  it('is written to the store and replaces an older review', async () => {
    const store = new MemoryGameStore();
    const library = new GameLibrary(() => Promise.resolve(store));
    const game = played(['e2e4', 'e7e5']);
    library.add([game]);
    expect(library.attachReview(game.id, review(70))).toBe(true);
    expect(library.attachReview(game.id, review(88))).toBe(true);
    await library.flush();
    const [stored] = await store.all();
    expect(stored?.review?.summary.white.accuracy).toBe(88);
    expect(library.games.value).toHaveLength(1);
  });

  it('is not attached to a game the library does not have', () => {
    const library = memoryLibrary();
    expect(library.attachReview('nothing', review(70))).toBe(false);
  });

  it('survives Undo of a delete', () => {
    const library = memoryLibrary();
    const game = played(['e2e4', 'e7e5']);
    library.add([game]);
    library.attachReview(game.id, review(70));
    const removed = library.remove([game.id]);
    library.restore(removed);
    expect(library.games.value[0]?.review?.summary.white.accuracy).toBe(70);
  });

  it('finds a game by its key', () => {
    const library = memoryLibrary();
    const game = played(['e2e4', 'e7e5']);
    library.add([game]);
    expect(library.byKey(game.key)?.id).toBe(game.id);
    expect(library.byKey('other')).toBeUndefined();
  });
});
