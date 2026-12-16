import { Game } from '@chezz/core';
import { EnginePool } from '@chezz/engine';
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ANALYSIS } from '../../storage/settings';
import { mistakeIndexes } from './learn';
import { AnalysisSession } from './session';
import { FakeEngine } from './test-support';

const sq = (name: string) => name.charCodeAt(0) - 97 + 8 * (name.charCodeAt(1) - 49);

const now = (callback: () => void) => {
  callback();
};

/** After 1. e4 Black is much better (so 1. e4 is a blunder) and 1... e5 keeps that; elsewhere the first move leads by 30. */
const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b';
const afterE4E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w';
const scorer = (fen: string, index: number): number => {
  if (fen.startsWith(afterE4)) return 300 - index * 20;
  if (fen.startsWith(afterE4E5)) return -250 - index * 20;
  return 30 - index * 20;
};

async function reviewed() {
  const game = Game.standard();
  for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
  const session = new AnalysisSession(game, {
    engine: () => Promise.resolve(new FakeEngine(scorer)),
    settings: signal({ ...DEFAULT_ANALYSIS, depth: 10 }),
    schedule: now,
    startAt: 'start',
    reviewPool: () => new EnginePool({ size: 1, create: () => new FakeEngine(scorer) }),
  });
  await session.review.start('quick');
  return { game, session };
}

describe('LearnController', () => {
  it('lists the mistakes of each side from a finished review', async () => {
    const { session } = await reviewed();
    expect(session.learn.counts.value).toEqual({ white: 1, black: 0 });
    expect(mistakeIndexes(session.review.review.value?.moves ?? [], 'white')).toEqual([0]);
  });

  it('has nothing to practise before a review or for a side without mistakes', async () => {
    const { session } = await reviewed();
    expect(session.learn.start('black')).toBe(false);
    expect(session.learn.phase.value).toBe('idle');
    const fresh = new AnalysisSession(Game.standard(), {
      engine: () => Promise.resolve(new FakeEngine()),
      settings: signal({ ...DEFAULT_ANALYSIS, depth: 10 }),
      schedule: now,
    });
    expect(fresh.learn.start()).toBe(false);
  });

  it('puts the board before the mistake and hides the engine while it waits for a move', async () => {
    const { game, session } = await reviewed();
    game.toEnd();
    expect(session.learn.start()).toBe(true);
    expect(session.learn.phase.value).toBe('asking');
    expect(session.learn.side.value).toBe('white');
    expect(session.cursor.id).toBe(game.tree.root.id);
    expect(session.learn.hiding.value).toBe(true);
    expect(session.arrows.value).toEqual([]);
  });

  it("calls the engine's choice best, and removes a tried move when asked to try again", async () => {
    const { game, session } = await reviewed();
    session.learn.start();
    expect(session.move(sq('a2'), sq('a3'))).toBe('played');
    await Promise.resolve();
    expect(session.learn.phase.value).toBe('result');
    expect(session.learn.attempt.value).toMatchObject({
      verdict: 'best',
      loss: 0,
      repeated: false,
    });
    expect(session.learn.hiding.value).toBe(false);
    session.learn.retry();
    expect(session.learn.phase.value).toBe('asking');
    expect(session.cursor.id).toBe(game.tree.root.id);
    expect(game.tree.root.children.map((child) => child.uci)).toEqual(['e2e4']);
  });

  it("rates a move from the review's own lines without asking an engine", async () => {
    const { session } = await reviewed();
    session.learn.start();
    session.move(sq('a2'), sq('a4'));
    await vi_waitFor(() => session.learn.phase.value === 'result');
    const attempt = session.learn.attempt.value;
    expect(attempt?.verdict).toBe('good');
    expect(attempt?.loss).toBeGreaterThan(0);
    expect(attempt?.loss).toBeLessThan(2);
  });

  it('rates a move the review did not search with an engine', async () => {
    const { session } = await reviewed();
    session.learn.start();
    session.move(sq('h2'), sq('h4'));
    expect(session.learn.phase.value).toBe('checking');
    await vi_waitFor(() => session.learn.phase.value === 'result');
    expect(session.learn.attempt.value?.verdict).toBe('poor');
    expect(session.learn.attempt.value?.loss).toBeGreaterThan(5);
  });

  it('knows when the person repeats the move that lost, and rates it as poor', async () => {
    const { session } = await reviewed();
    session.learn.start();
    session.move(sq('e2'), sq('e4'));
    await vi_waitFor(() => session.learn.phase.value === 'result');
    expect(session.learn.attempt.value).toMatchObject({ repeated: true, verdict: 'poor' });
    // Trying again must never delete the move of the game itself.
    session.learn.retry();
    expect(session.game.tree.root.children.map((child) => child.uci)).toEqual(['e2e4']);
  });

  it('shows the solution, then finishes after the last position', async () => {
    const { session } = await reviewed();
    session.learn.start();
    session.learn.showSolution();
    expect(session.learn.phase.value).toBe('result');
    expect(session.learn.attempt.value).toMatchObject({ uci: 'a2a3', revealed: true });
    expect(session.cursor.uci).toBe('a2a3');
    session.learn.next();
    expect(session.learn.phase.value).toBe('done');
    session.learn.stop();
    expect(session.learn.phase.value).toBe('idle');
    expect(session.learn.active.value).toBe(false);
  });
});

/** Waits (in small steps) until `condition` holds, for work that finishes on later microtasks. */
async function vi_waitFor(condition: () => boolean, tries = 200): Promise<void> {
  for (let i = 0; i < tries && !condition(); i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  expect(condition()).toBe(true);
}
