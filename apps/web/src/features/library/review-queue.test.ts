import type { GameReview } from '@chezz/analysis';
import { Game } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import type { FinishedReview } from '../analysis/review';
import { entriesFromPgn, entryFromPlayed, type LibraryGame } from './entry';
import { memoryLibrary } from './library';
import { ReviewQueue, attachFinishedReview, type ReviewRunner } from './review-queue';

const T0 = Date.UTC(2026, 11, 8, 10, 0, 0);

function entry(moves: string[], playedAt = T0): LibraryGame {
  const game = Game.standard();
  for (const uci of moves) game.playUci(uci);
  return entryFromPlayed(game, {
    source: 'local',
    playerColor: 'white',
    level: 1400,
    scale: 'chesscom',
    time: undefined,
    playedAt,
  });
}

const side = (accuracy: number) => ({
  moves: 2,
  accuracy,
  acpl: 12,
  counts: {
    best: 1,
    excellent: 0,
    good: 0,
    book: 0,
    brilliant: 0,
    great: 0,
    inaccuracy: 0,
    mistake: 1,
    miss: 0,
    blunder: 0,
    forced: 0,
  },
});

const fakeReview = (white: number, black: number): GameReview => ({
  positions: [],
  moves: [],
  summary: { white: side(white), black: side(black) },
  settings: { multiPv: 2, limits: {} },
});

const instant: ReviewRunner = (_game, { onProgress }) => {
  onProgress(2, 2);
  return Promise.resolve({ review: fakeReview(91, 62), engine: 'fake' });
};

describe('ReviewQueue', () => {
  it('reviews every game in order and keeps each review with its game', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    const b = entry(['d2d4', 'd7d5'], T0 + 1000);
    library.add([a, b]);
    const seen: number[] = [];
    const queue = new ReviewQueue(library, async (game, options) => {
      seen.push(game.tree.mainline().length);
      return instant(game, options);
    });
    const result = await queue.start([a, b], 'quick');
    expect(result).toEqual({ reviewed: 2, skipped: 0, cancelled: false, failed: false });
    expect(seen).toEqual([2, 2]);
    for (const game of library.games.value) {
      expect(game.review?.effort).toBe('quick');
      expect(game.review?.engine).toBe('fake');
      expect(game.review?.summary.white.accuracy).toBe(91);
    }
    expect(queue.progress.value).toBeUndefined();
    expect(queue.pending.value.size).toBe(0);
  });

  it('reports which game is being reviewed and how far along it is', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    const b = entry(['d2d4', 'd7d5'], T0 + 1000);
    library.add([a, b]);
    const steps: string[] = [];
    const queue: ReviewQueue = new ReviewQueue(library, (game, options) => {
      const now = queue.progress.value;
      steps.push(`${now?.position}/${now?.of} waiting=${queue.pending.value.size}`);
      options.onProgress(1, 4);
      steps.push(`done=${queue.progress.value?.done}/${queue.progress.value?.total}`);
      return instant(game, options);
    });
    await queue.start([a, b], 'standard');
    expect(steps).toEqual(['1/2 waiting=2', 'done=1/4', '2/2 waiting=1', 'done=1/4']);
  });

  it('waits while held, then starts the game again', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    library.add([a]);
    let runs = 0;
    const queue = new ReviewQueue(library, (game, options) => {
      runs += 1;
      if (runs > 1) return instant(game, options);
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          reject(new Error('aborted'));
        });
      });
    });
    const done = queue.start([a], 'quick');
    queue.hold(true);
    await Promise.resolve();
    expect(runs).toBe(1);
    queue.hold(false);
    expect((await done).reviewed).toBe(1);
    expect(runs).toBe(2);
  });

  it('stops when cancelled and keeps the reviews that were finished', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    const b = entry(['d2d4', 'd7d5'], T0 + 1000);
    library.add([a, b]);
    let calls = 0;
    const queue: ReviewQueue = new ReviewQueue(library, (game, options) => {
      calls += 1;
      if (calls === 2) {
        queue.cancel();
        return Promise.reject(new Error('aborted'));
      }
      return instant(game, options);
    });
    const result = await queue.start([a, b], 'quick');
    expect(result.cancelled).toBe(true);
    expect(result.failed).toBe(false);
    expect(result.reviewed).toBe(1);
    expect(library.games.value.filter((game) => game.review)).toHaveLength(1);
    expect(queue.running).toBe(false);
  });

  it('stops at an engine failure and says so', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    const b = entry(['d2d4', 'd7d5'], T0 + 1000);
    library.add([a, b]);
    let calls = 0;
    const queue = new ReviewQueue(library, () => {
      calls += 1;
      return Promise.reject(new Error('no engine'));
    });
    const result = await queue.start([a, b], 'quick');
    expect(result).toMatchObject({ reviewed: 0, failed: true, cancelled: false });
    expect(calls).toBe(1);
    expect(library.games.value.some((game) => game.review)).toBe(false);
  });

  it('leaves out games without a move', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    const empty = { ...entry(['e2e4']), plies: 0 };
    library.add([a]);
    const queue = new ReviewQueue(library, instant);
    const result = await queue.start([empty, a], 'quick');
    expect(result.reviewed).toBe(1);
    expect(result.skipped).toBe(1);
  });

  it('ignores a second start while a queue runs', async () => {
    const library = memoryLibrary();
    const a = entry(['e2e4', 'e7e5']);
    library.add([a]);
    let release!: () => void;
    let calls = 0;
    const queue = new ReviewQueue(library, async (game, options) => {
      calls += 1;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return instant(game, options);
    });
    const first = queue.start([a], 'quick');
    expect(queue.running).toBe(true);
    void queue.start([a], 'deep');
    release();
    await first;
    expect(calls).toBe(1);
    expect(library.games.value[0]?.review?.effort).toBe('quick');
  });
});

describe('attachFinishedReview', () => {
  const finished = (game: Game, nodes = game.tree.mainline()): FinishedReview => ({
    review: fakeReview(80, 70),
    effort: 'standard',
    engine: 'fake',
    nodes,
  });

  it('keeps a review of the main line with the saved game', () => {
    const library = memoryLibrary();
    const game = Game.standard();
    for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
    library.add([
      entryFromPlayed(game, {
        source: 'local',
        playerColor: 'white',
        level: 1400,
        scale: 'chesscom',
        time: undefined,
        playedAt: T0,
      }),
    ]);
    expect(attachFinishedReview(library, game, finished(game))).toBe(true);
    expect(library.games.value[0]?.review?.summary.black.accuracy).toBe(70);
  });

  it('does not add a game that is not in the library', () => {
    const library = memoryLibrary();
    const game = Game.standard();
    game.playUci('e2e4');
    expect(attachFinishedReview(library, game, finished(game))).toBe(false);
    expect(library.games.value).toHaveLength(0);
  });

  it('ignores a review of a variation', () => {
    const library = memoryLibrary();
    const game = Game.standard();
    for (const uci of ['e2e4', 'e7e5']) game.playUci(uci);
    library.add([
      entryFromPlayed(game, {
        source: 'local',
        playerColor: 'white',
        level: 1400,
        scale: 'chesscom',
        time: undefined,
        playedAt: T0,
      }),
    ]);
    const shorter = game.tree.mainline().slice(0, 1);
    expect(attachFinishedReview(library, game, finished(game, shorter))).toBe(false);
    expect(library.games.value[0]?.review).toBeUndefined();
  });
});

describe('ReviewQueue with a custom start position', () => {
  it('reviews an imported game from its own position and keeps the review', async () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    const library = memoryLibrary();
    const entries = entriesFromPgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n1. e4 Kd7 *`, T0)?.entries ?? [];
    library.add(entries);
    let start = '';
    const queue = new ReviewQueue(library, (game, options) => {
      start = game.tree.root.fen;
      return instant(game, options);
    });
    const result = await queue.start(entries, 'quick');
    expect(start).toBe(fen);
    expect(result.reviewed).toBe(1);
    expect(library.byKey(entries[0]?.key ?? '')?.review?.summary.white.accuracy).toBe(91);
  });
});
