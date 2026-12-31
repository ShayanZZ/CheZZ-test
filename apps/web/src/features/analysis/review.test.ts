import { MemoryEvalCache, type EvalCache } from '@chezz/analysis';
import { Game } from '@chezz/core';
import { EnginePool } from '@chezz/engine';
import { signal, type Signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANALYSIS,
  DEFAULT_RATINGS,
  setRating,
  type AnalysisSettings,
} from '../../storage/settings';
import { endOfLine, type FinishedReview } from './review';
import { AnalysisSession } from './session';
import { FakeEngine } from './test-support';

const now = (callback: () => void) => {
  callback();
};

/**
 * After 1. e4 Black is much better (so 1. e4 is a blunder), and after 1… e5 still clearly better (so 1… e5 only
 * gives away a little). Everywhere else the first move leads by 30 centipawns.
 */
const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b';
const afterE4E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w';
const scorer = (fen: string, index: number): number => {
  if (fen.startsWith(afterE4)) return 300 - index * 20;
  if (fen.startsWith(afterE4E5)) return -250 - index * 20;
  return 30 - index * 20;
};

function make(
  options: {
    engines?: FakeEngine[];
    pool?: boolean;
    settings?: Signal<AnalysisSettings>;
    onReviewed?: (finished: FinishedReview) => void;
    cache?: EvalCache;
  } = {},
) {
  const engines = options.engines ?? [];
  const game = Game.standard();
  for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
  const busy: boolean[] = [];
  const session = new AnalysisSession(game, {
    engine: () => Promise.resolve(new FakeEngine(scorer)),
    settings: options.settings ?? signal({ ...DEFAULT_ANALYSIS, depth: 10 }),
    schedule: now,
    startAt: 'start',
    ...(options.onReviewed ? { onReviewed: options.onReviewed } : {}),
    ...(options.cache ? { reviewCache: options.cache } : {}),
    ...(options.pool === false
      ? {}
      : {
          reviewPool: () =>
            new EnginePool({
              size: 2,
              create: () => {
                const engine = new FakeEngine(scorer);
                engines.push(engine);
                return engine;
              },
            }),
        }),
  });
  session.review.status.subscribe(() => undefined);
  return { game, session, engines, busy };
}

describe('ReviewController', () => {
  it('reviews the main line and maps every rated move to its node', async () => {
    const { game, session } = make();
    await session.review.start('quick');
    expect(session.review.status.value).toBe('done');
    const nodes = game.tree.mainline();
    expect(session.review.nodes.value).toEqual(nodes);
    for (const node of nodes) expect(session.review.moveFor(node)).toBeDefined();
    expect(session.review.moveFor(nodes[0]!)?.classification).toBe('blunder');
    // 1... e5 and 2. Nf3 reach named opening positions and lose little: book moves, not good or excellent ones.
    expect(session.review.moveFor(nodes[1]!)?.classification).toBe('book');
    expect(session.review.moveFor(nodes[2]!)?.classification).toBe('book');
    expect(session.review.review.value?.summary.white.moves).toBe(2);
    expect(session.review.moveFor(game.tree.root)).toBeUndefined();
    expect(session.review.progress.value.done).toBe(session.review.progress.value.total);
  });

  it('tells when a review runs to its end, with the line it covered', async () => {
    const finished: FinishedReview[] = [];
    const { game, session } = make({
      onReviewed: (info) => {
        finished.push(info);
      },
    });
    await session.review.start('quick');
    expect(finished).toHaveLength(1);
    expect(finished[0]?.effort).toBe('quick');
    expect(finished[0]?.nodes).toEqual(game.tree.mainline());
    expect(finished[0]?.review.summary.white.moves).toBe(2);
  });

  it('does not tell about a review that was stopped', async () => {
    const finished: FinishedReview[] = [];
    const { session } = make({
      onReviewed: (info) => {
        finished.push(info);
      },
    });
    const run = session.review.start('quick');
    session.review.cancel();
    await run;
    expect(finished).toHaveLength(0);
  });

  it('reviews the line that contains the cursor, including a variation', async () => {
    const { game, session } = make();
    game.goTo(game.tree.mainline()[0]!);
    game.playUci('c7c5');
    game.playUci('g1f3');
    const variationEnd = game.cursor;
    expect(endOfLine(game.tree.mainline()[0]!)).toBe(game.tree.mainline().at(-1));
    await session.review.start('quick', variationEnd);
    expect(session.review.nodes.value.map((n) => n.san)).toEqual(['e4', 'c5', 'Nf3']);
    expect(session.review.moveFor(variationEnd)).toBeDefined();
    expect(session.review.moveFor(game.tree.mainline()[1]!)).toBeUndefined();
  });

  it('fills in the evaluations as they arrive and keeps the summary afterwards', async () => {
    const { session } = make();
    const running = session.review.start('quick');
    expect(session.review.status.value).toBe('running');
    expect(session.suspended.value).toBe(true);
    await running;
    expect(session.suspended.value).toBe(false);
    const finished = session.review.review.value;
    expect(finished?.positions).toHaveLength(4);
    expect(session.review.evalAt(session.game.tree.root)).toBe(finished?.positions[0]);
  });

  it('stops when cancelled and leaves no results behind', async () => {
    const { session } = make();
    const running = session.review.start('quick');
    session.review.cancel();
    await running;
    expect(session.review.status.value).toBe('idle');
    expect(session.review.review.value).toBeUndefined();
    expect(session.suspended.value).toBe(false);
  });

  it('reuses finished positions on a second run', async () => {
    const { session, engines } = make();
    await session.review.start('quick');
    const searched = engines.reduce((sum, engine) => sum + engine.searches.length, 0);
    expect(searched).toBeGreaterThan(0);
    await session.review.start('quick');
    expect(engines.reduce((sum, engine) => sum + engine.searches.length, 0)).toBe(searched);
    expect(session.review.status.value).toBe('done');
  });

  it('shows a game reviewed before from the shared cache at once, searches nothing and keeps nothing again', async () => {
    const cache = new MemoryEvalCache();
    const first = make({ cache });
    await first.session.review.start('quick');
    const kept: FinishedReview[] = [];
    const second = make({ cache, onReviewed: (finished) => kept.push(finished) });
    await second.session.review.start('quick', second.game.tree.root, { cachedOnly: true });
    expect(second.session.review.status.value).toBe('done');
    expect(second.session.review.review.value?.moves).toHaveLength(3);
    expect(second.session.review.effort.value).toBe('quick');
    expect(second.engines).toHaveLength(0);
    expect(kept).toHaveLength(0);
  });

  it('leaves the board as it was when the cache does not hold the whole game', async () => {
    const { game, session, engines } = make({ cache: new MemoryEvalCache() });
    await session.review.start('quick', game.tree.root, { cachedOnly: true });
    expect(session.review.status.value).toBe('idle');
    expect(session.review.review.value).toBeUndefined();
    expect(session.review.error.value).toBeUndefined();
    expect(engines).toHaveLength(0);
  });

  it('reports when no engines can be created', async () => {
    const { session } = make({ pool: false });
    await session.review.start('quick');
    expect(session.review.status.value).toBe('failed');
    expect(session.review.error.value).toBe('unavailable');
    expect(session.suspended.value).toBe(false);
  });

  it('reports an engine that fails while working', async () => {
    class Broken extends FakeEngine {
      override search(): never {
        throw new Error('engine crashed');
      }
    }
    const game = Game.standard();
    game.playUci('e2e4');
    const session = new AnalysisSession(game, {
      engine: () => Promise.resolve(new FakeEngine()),
      settings: signal({ ...DEFAULT_ANALYSIS, depth: 10 }),
      schedule: now,
      reviewPool: () => new EnginePool({ size: 1, create: () => new Broken() }),
    });
    await session.review.start('quick');
    expect(session.review.status.value).toBe('failed');
    expect(session.review.error.value).toBe('engine');
  });

  it('does nothing for a game without moves', async () => {
    const session = new AnalysisSession(Game.standard(), {
      engine: () => Promise.resolve(new FakeEngine()),
      settings: signal({ ...DEFAULT_ANALYSIS, depth: 10 }),
      schedule: now,
    });
    await session.review.start('quick');
    expect(session.review.status.value).toBe('idle');
  });

  it('clears the review', async () => {
    const { session } = make();
    await session.review.start('quick');
    session.review.clear();
    expect(session.review.status.value).toBe('idle');
    expect(session.review.review.value).toBeUndefined();
    expect(session.badge.value).toBeUndefined();
  });

  it('finds mistakes in both directions', async () => {
    const { game, session } = make();
    await session.review.start('quick');
    const [e4, , nf3] = game.tree.mainline();
    expect(session.review.mistakeFrom(game.tree.root, 1)).toBe(e4);
    expect(session.review.mistakeFrom(nf3!, -1)).toBe(e4);
    expect(session.review.mistakeFrom(e4!, -1)).toBeUndefined();
    expect(session.review.mistakeFrom(nf3!, 1)).toBeUndefined();
  });
});

describe('AnalysisSession with a review', () => {
  it('marks the square of a rated move with its symbol', async () => {
    const { game, session } = make();
    await session.review.start('quick');
    const [e4, e5, nf3] = game.tree.mainline();
    session.goTo(e4!);
    expect(session.badge.value).toEqual({ square: 28, glyph: '??', kind: 'blunder' });
    // Every rated move carries its mark.
    session.goTo(e5!);
    expect(session.badge.value?.kind).toBeDefined();
    session.goTo(nf3!);
    expect(session.badge.value?.kind).toBeDefined();
    session.goTo(game.tree.root);
    expect(session.badge.value).toBeUndefined();
  });

  it('adds the engine’s choice as a variation from the position before the move', async () => {
    const { game, session } = make();
    await session.review.start('quick');
    const e4 = game.tree.mainline()[0]!;
    session.goTo(e4);
    expect(session.showBestMove()).toBe(true);
    expect(session.cursor.uci).toBe('a2a3');
    expect(session.cursor.parent).toBe(game.tree.root);
    expect(game.tree.root.children.map((n) => n.uci)).toEqual(['e2e4', 'a2a3']);
    // A second request reuses the same variation.
    session.goTo(e4);
    session.showBestMove();
    expect(game.tree.root.children).toHaveLength(2);
  });

  it('has no best-move variation before a review or for the engine’s own choice', () => {
    const { game, session } = make();
    session.goTo(game.tree.mainline()[0]!);
    expect(session.showBestMove()).toBe(false);
  });
});

describe('rating thresholds', () => {
  it('rates a finished review again at once when the limits change, without searching', async () => {
    const settings = signal({ ...DEFAULT_ANALYSIS, depth: 10 });
    const engines: FakeEngine[] = [];
    const { session } = make({ settings, engines });
    await session.review.start('quick');
    const searched = engines.reduce((sum, engine) => sum + engine.searches.length, 0);
    expect(searched).toBeGreaterThan(0);
    const before = session.review.review.value?.moves.map((move) => move.classification) ?? [];
    expect(before.length).toBeGreaterThan(0);
    // Make every limit tiny: any loss at all becomes a blunder, and nothing is searched again.
    settings.value = {
      ...settings.value,
      ratings: setRating(
        setRating(
          setRating(setRating(DEFAULT_RATINGS, 'excellentBelow', 0.5), 'goodBelow', 1),
          'inaccuracyBelow',
          1.5,
        ),
        'mistakeBelow',
        2,
      ),
    };
    const after = session.review.review.value?.moves.map((move) => move.classification) ?? [];
    expect(after).toHaveLength(before.length);
    expect(after.filter((c) => c === 'blunder').length).toBeGreaterThanOrEqual(
      before.filter((c) => c === 'blunder').length,
    );
    expect(engines.reduce((sum, engine) => sum + engine.searches.length, 0)).toBe(searched);
    // The mark of a node follows the new rating.
    const first = session.review.nodes.value[0];
    expect(first && session.review.moveFor(first)?.classification).toBe(after[0]);
  });
});
