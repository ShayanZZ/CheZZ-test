import { Game } from '@chezz/core';
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ANALYSIS, type AnalysisSettings } from '../../storage/settings';
import { AnalysisSession } from './session';
import { FakeEngine } from './test-support';

const sq = (name: string) => name.charCodeAt(0) - 97 + 8 * (name.charCodeAt(1) - 49);
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const now = (callback: () => void) => {
  callback();
};

function make(settings: Partial<AnalysisSettings> = {}, start: 'start' | 'end' = 'start') {
  const engine = new FakeEngine();
  const config = signal<AnalysisSettings>({ ...DEFAULT_ANALYSIS, depth: 10, ...settings });
  const game = Game.standard();
  for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
  const session = new AnalysisSession(game, {
    engine: () => Promise.resolve(engine),
    settings: config,
    schedule: now,
    startAt: start,
  });
  return { engine, config, game, session };
}

describe('AnalysisSession navigation', () => {
  it('starts at the first position or at the end', () => {
    expect(make({}, 'start').session.cursor.ply).toBe(0);
    expect(make({}, 'end').session.cursor.ply).toBe(3);
  });

  it('steps along the line and jumps to its ends', () => {
    const { session } = make();
    session.step(1);
    expect(session.cursor.san).toBe('e4');
    session.step(Number.POSITIVE_INFINITY);
    expect(session.cursor.san).toBe('Nf3');
    session.step(-1);
    expect(session.cursor.san).toBe('e5');
    session.step(Number.NEGATIVE_INFINITY);
    expect(session.cursor.ply).toBe(0);
    session.step(-1);
    expect(session.cursor.ply).toBe(0);
  });

  it('shows the position at the cursor', () => {
    const { session } = make();
    session.step(1);
    expect(session.snapshot.value.turn).toBe('black');
    expect(session.snapshot.value.lastMove).toEqual([sq('e2'), sq('e4')]);
  });
});

describe('AnalysisSession editing', () => {
  it('plays a different move as a variation and keeps the main line', () => {
    const { session, game } = make();
    session.step(1); // after 1. e4
    expect(session.move(sq('c7'), sq('c5'))).toBe('played');
    expect(session.cursor.san).toBe('c5');
    expect(game.tree.get(session.cursor.parent?.id ?? -1)?.children.map((n) => n.san)).toEqual([
      'e5',
      'c5',
    ]);
    expect(game.tree.isMainline(session.cursor)).toBe(false);
  });

  it('rejects illegal moves and asks for a promotion piece', () => {
    const { session } = make();
    expect(session.move(sq('e2'), sq('e5'))).toBe('rejected');
    const fen = Game.fromFen('8/P7/8/8/8/8/8/k6K w - - 0 1');
    if (!fen.ok) throw new Error('bad fen');
    const promo = new AnalysisSession(fen.value, {
      engine: () => Promise.resolve(new FakeEngine()),
      settings: signal(DEFAULT_ANALYSIS),
      schedule: now,
    });
    expect(promo.move(sq('a7'), sq('a8'))).toBe('needs-promotion');
    expect(promo.move(sq('a7'), sq('a8'), 'queen')).toBe('played');
  });

  it('plays the first moves of an engine line', () => {
    const { session } = make({}, 'end');
    session.playLine(['b8c6', 'f1b5', 'a7a6'], 2);
    expect(session.cursor.ply).toBe(5);
    expect(session.cursor.san).toBe('Bb5');
  });

  it('deletes from the cursor, promotes variations and makes them the main line', () => {
    const { session, game } = make();
    session.step(1);
    session.move(sq('c7'), sq('c5'));
    expect(session.promote()).toBe(true);
    expect(game.tree.get(session.cursor.parent?.id ?? -1)?.children[0]?.san).toBe('c5');
    expect(game.tree.isMainline(session.cursor)).toBe(true);
    session.makeMainLine();
    expect(session.deleteFromHere()).toBe(true);
    expect(session.cursor.san).toBe('e4');
    session.step(Number.NEGATIVE_INFINITY);
    expect(session.deleteFromHere()).toBe(false);
  });

  it('exports PGN and the current FEN', () => {
    const { session } = make({}, 'end');
    expect(session.pgn()).toContain('1. e4 e5 2. Nf3');
    expect(session.fen().split(' ')[1]).toBe('b');
  });
});

describe('AnalysisSession live analysis', () => {
  it('analyses the start position with the chosen number of lines', async () => {
    const { session, engine } = make({ lines: 3 });
    await flush();
    expect(engine.options.multiPv).toBe(3);
    expect(session.analysis.value?.lines.map((l) => l.rank)).toEqual([1, 2, 3]);
    expect(session.searching.value).toBe(false);
    expect(session.engineStatus.value).toBe('ready');
  });

  it('draws arrows for the engine lines, the first as the best move', async () => {
    const { session } = make({ lines: 2 });
    await flush();
    expect(session.arrows.value.map((a) => a.kind)).toEqual(['best', 'alt']);
    session.setEnabled(false);
    expect(session.arrows.value).toEqual([]);
  });

  it('draws no arrows when they are switched off', async () => {
    const { session } = make({ arrows: false });
    await flush();
    expect(session.analysis.value).toBeDefined();
    expect(session.arrows.value).toEqual([]);
  });

  it('analyses the new position after a step and clears the old lines at once', async () => {
    const { session } = make();
    await flush();
    const first = session.analysis.value?.fen;
    session.step(1);
    expect(session.analysis.value).toBeUndefined();
    await flush();
    expect(session.analysis.value?.fen).toBe(session.cursor.fen);
    expect(session.analysis.value?.fen).not.toBe(first);
  });

  it('restarts when the number of lines changes', async () => {
    const { session, config } = make({ lines: 1 });
    await flush();
    expect(session.analysis.value?.lines).toHaveLength(1);
    config.value = { ...config.value, lines: 4 };
    await flush();
    expect(session.analysis.value?.lines).toHaveLength(4);
  });

  it('does not search a finished position again', async () => {
    const { session, engine } = make();
    await flush();
    const searches = engine.searches.length;
    session.step(1);
    await flush();
    session.step(-1);
    await flush();
    expect(engine.searches.length).toBe(searches + 1);
    expect(session.analysis.value?.fen).toBe(session.cursor.fen);
  });

  it('stops searching when analysis is switched off and resumes when it is switched on', async () => {
    const { session, engine } = make({ depth: 0 });
    await flush();
    expect(session.searching.value).toBe(true);
    session.setEnabled(false);
    await flush();
    expect(session.searching.value).toBe(false);
    expect(session.analysis.value).toBeUndefined();
    const searches = engine.searches.length;
    session.setEnabled(true);
    await flush();
    expect(engine.searches.length).toBe(searches + 1);
  });

  it('does not search a position without legal moves', async () => {
    const mated = Game.fromFen('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1');
    if (!mated.ok) throw new Error('bad fen');
    const engine = new FakeEngine();
    const session = new AnalysisSession(mated.value, {
      engine: () => Promise.resolve(engine),
      settings: signal(DEFAULT_ANALYSIS),
      schedule: now,
    });
    await flush();
    expect(engine.searches).toHaveLength(0);
    expect(session.outcome.value?.termination).toBe('checkmate');
    expect(session.analysis.value).toBeUndefined();
  });

  it('reports a failing engine and recovers on retry', async () => {
    let attempts = 0;
    const engine = new FakeEngine();
    const session = new AnalysisSession(Game.standard(), {
      engine: () => (++attempts === 1 ? Promise.reject(new Error('no')) : Promise.resolve(engine)),
      settings: signal(DEFAULT_ANALYSIS),
      schedule: now,
    });
    await flush();
    expect(session.engineStatus.value).toBe('error');
    session.retryEngine();
    await flush();
    expect(session.engineStatus.value).toBe('ready');
    expect(session.analysis.value).toBeDefined();
  });

  it('shuts the engine down when the session is disposed', async () => {
    const { session, engine } = make();
    await flush();
    session.dispose();
    await flush();
    expect(engine.disposed).toBe(true);
  });
});

describe('AnalysisSession engine info', () => {
  it('reports which neural network the running engine uses', async () => {
    const engine = new FakeEngine();
    const session = new AnalysisSession(Game.standard(), {
      engine: () => Promise.resolve(engine),
      settings: signal(DEFAULT_ANALYSIS),
      schedule: now,
      describeEngine: () => ({ network: 'full', threads: 4 }),
    });
    expect(session.engineInfo.value).toBeUndefined();
    await flush();
    expect(session.engineInfo.value).toEqual({ network: 'full', threads: 4 });
  });

  it('starts a new engine for Full analysis when the strong engine is installed', async () => {
    const started: FakeEngine[] = [];
    const changed = signal(0);
    const config = signal<AnalysisSettings>({ ...DEFAULT_ANALYSIS, power: 'full' });
    const session = new AnalysisSession(Game.standard(), {
      engine: () => {
        const engine = new FakeEngine();
        started.push(engine);
        return Promise.resolve(engine);
      },
      settings: config,
      schedule: now,
      describeEngine: (engine) => ({
        network: engine === started[1] ? 'full' : 'compact',
        threads: 1,
      }),
      engineChanged: changed,
    });
    await flush();
    expect(started).toHaveLength(1);
    expect(session.engineInfo.value?.network).toBe('compact');
    changed.value++;
    await flush();
    expect(started).toHaveLength(2);
    expect(session.engineInfo.value?.network).toBe('full');
  });

  it('keeps the light engine when the strong engine is installed', async () => {
    let starts = 0;
    const changed = signal(0);
    const session = new AnalysisSession(Game.standard(), {
      engine: () => {
        starts++;
        return Promise.resolve(new FakeEngine());
      },
      settings: signal<AnalysisSettings>({ ...DEFAULT_ANALYSIS, power: 'light' }),
      schedule: now,
      engineChanged: changed,
    });
    await flush();
    changed.value++;
    await flush();
    expect(starts).toBe(1);
    session.dispose();
  });
});
