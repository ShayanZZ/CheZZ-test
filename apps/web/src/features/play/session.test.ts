import { Game, outcomeOfResult, timeControl } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import type { MoveSource, ThinkContext } from './move-source';
import { PlaySession } from './session';
import { DEFAULT_SETUP, type GameSetup } from './setup';

const sq = (name: string) => name.charCodeAt(0) - 97 + 8 * (name.charCodeAt(1) - 49);

/** Deterministic time and timers. */
function fakeTime() {
  let time = 0;
  const timers: { at: number; run: () => void; id: number }[] = [];
  let next = 1;
  return {
    now: () => time,
    setTimer: (run: () => void, ms: number) => {
      const id = next++;
      timers.push({ at: time + ms, run, id });
      return id;
    },
    clearTimer: (handle: unknown) => {
      const i = timers.findIndex((t) => t.id === handle);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms: number) {
      time += ms;
      for (const t of timers.filter((t) => t.at <= time).sort((a, b) => a.at - b.at)) {
        timers.splice(timers.indexOf(t), 1);
        t.run();
      }
    },
  };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Plays the moves it is given, in order, and records what it was asked. */
function script(...moves: (string | null)[]): MoveSource & { asked: ThinkContext[] } {
  const asked: ThinkContext[] = [];
  return {
    asked,
    requestMove(context) {
      asked.push(context);
      return Promise.resolve(moves.shift() ?? null);
    },
  };
}

const setup = (patch: Partial<GameSetup> = {}): GameSetup => ({ ...DEFAULT_SETUP, ...patch });

describe('PlaySession (two players)', () => {
  it('plays legal moves and rejects illegal ones', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    expect(s.move(sq('e2'), sq('e5'))).toBe('rejected');
    expect(s.move(sq('e2'), sq('e4'))).toBe('played');
    expect(s.game.turn).toBe('black');
    expect(s.moves.value.map((m) => m.san)).toEqual(['e4']);
    expect(s.snapshot.value.lastMove).toEqual([sq('e2'), sq('e4')]);
  });

  it('asks for a promotion piece instead of guessing', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    for (const [a, b] of [
      ['a2', 'a4'],
      ['b7', 'b5'],
      ['a4', 'b5'],
      ['a7', 'a6'],
      ['b5', 'a6'],
      ['c8', 'b7'],
      ['a6', 'b7'],
      ['b8', 'c6'],
    ] as const)
      expect(s.move(sq(a), sq(b))).toBe('played');
    expect(s.move(sq('b7'), sq('a8'))).toBe('needs-promotion');
    expect(s.move(sq('b7'), sq('a8'), 'queen')).toBe('played');
    expect(s.moves.value.at(-1)?.san).toBe('bxa8=Q');
  });

  it('ends the game on checkmate and then accepts no more moves', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    for (const [a, b] of [
      ['f2', 'f3'],
      ['e7', 'e5'],
      ['g2', 'g4'],
      ['d8', 'h4'],
    ] as const)
      s.move(sq(a), sq(b));
    expect(s.outcome.value).toMatchObject({ result: '0-1', termination: 'checkmate' });
    expect(s.canMove).toBe(false);
    expect(s.move(sq('a2'), sq('a3'))).toBe('rejected');
  });

  it('resigns for the side to move and agrees draws', () => {
    const time = fakeTime();
    const a = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    a.resign();
    expect(a.outcome.value).toMatchObject({ result: '0-1', termination: 'resignation' });
    const b = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    b.agreeDraw();
    expect(b.outcome.value).toMatchObject({ result: '1/2-1/2', termination: 'agreement' });
  });

  it('saves a game and carries on from it with the clock as it was', () => {
    const time = fakeTime();
    const timed = setup({ mode: 'local', time: timeControl(5, 2) });
    const first = new PlaySession(timed, { playerColor: 'white', ...time });
    first.move(sq('e2'), sq('e4'));
    time.advance(4000);
    first.move(sq('e7'), sq('e5'));
    const saved = first.toSaved();
    expect(saved.moves).toEqual(['e2e4', 'e7e5']);
    expect(saved.clocks).toHaveLength(3);
    expect(saved.fen).toBeUndefined();

    const later = fakeTime();
    const second = new PlaySession(timed, { playerColor: 'white', resume: saved, ...later });
    expect(second.moves.value.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(second.game.turn).toBe('white');
    expect(second.remaining('black')).toBeCloseTo(first.remaining('black') ?? 0, -2);
    later.advance(1000);
    expect(second.remaining('white')).toBeLessThan(second.clock?.control.initialMs ?? 0);
    // Taking back after resuming restores the clock that was saved for that move.
    expect(second.takeBack()).toBe(true);
    expect(second.moves.value).toHaveLength(1);
  });

  it('plays on from an imported position', () => {
    const time = fakeTime();
    const parsed = Game.fromFen('8/5pk1/6p1/7p/5P1P/6P1/5K2/3R4 w - - 0 1');
    if (!parsed.ok) throw new Error('fen');
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game: parsed.value,
      ...time,
    });
    expect(s.move(sq('d1'), sq('d7'))).toBe('played');
    expect(s.toSaved().fen).toBe('8/5pk1/6p1/7p/5P1P/6P1/5K2/3R4 w - - 0 1');
  });

  it('lets the person look back without changing the game', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    s.move(sq('e2'), sq('e4'));
    s.move(sq('e7'), sq('e5'));
    s.step(-1);
    expect(s.snapshot.value.live).toBe(false);
    expect(s.canMove).toBe(false);
    s.step(-Infinity);
    expect(s.snapshot.value.node.ply).toBe(0);
    s.step(Infinity);
    expect(s.snapshot.value.live).toBe(true);
    expect(s.canMove).toBe(true);
  });
});

describe('PlaySession (clock)', () => {
  it('starts after the first move, adds the increment, and flags on time', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local', time: timeControl(1, 2) }), {
      playerColor: 'white',
      ...time,
    });
    time.advance(5_000);
    expect(s.remaining('white')).toBe(60_000); // not running before White's first move
    s.move(sq('e2'), sq('e4'));
    time.advance(10_000);
    expect(s.remaining('black')).toBe(50_000);
    s.move(sq('e7'), sq('e5'));
    expect(s.remaining('black')).toBe(52_000);
    time.advance(60_050);
    expect(s.outcome.value).toMatchObject({ result: '0-1', termination: 'timeout' });
  });

  it('restores the clock when a move is taken back', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local', time: timeControl(5, 0) }), {
      playerColor: 'white',
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    time.advance(7_000);
    s.move(sq('e7'), sq('e5'));
    time.advance(3_000);
    expect(s.takeBack()).toBe(true);
    expect(s.remaining('black')).toBe(300_000);
    time.advance(2_000);
    expect(s.remaining('black')).toBe(298_000); // running again for Black
  });
});

describe('PlaySession (engine)', () => {
  it('lets the engine answer after the person moves', async () => {
    const time = fakeTime();
    const source = script('e7e5');
    const s = new PlaySession(setup(), {
      playerColor: 'white',
      moveSource: source,
      minThinkMs: 0,
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    expect(s.thinking.value).toBe(true);
    expect(s.canMove).toBe(false);
    await flush();
    expect(s.thinking.value).toBe(false);
    expect(s.moves.value.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(source.asked[0]?.moves).toEqual(['e2e4']);
    expect(source.asked[0]?.level).toBe(1500);
    expect(s.canMove).toBe(true);
  });

  it('moves first when the engine has White', async () => {
    const time = fakeTime();
    const s = new PlaySession(setup(), {
      playerColor: 'black',
      moveSource: script('d2d4'),
      minThinkMs: 0,
      ...time,
    });
    expect(s.flipped.value).toBe(true);
    await flush();
    expect(s.moves.value.map((m) => m.san)).toEqual(['d4']);
  });

  it('waits the minimum thinking time before it answers', async () => {
    const time = fakeTime();
    const s = new PlaySession(setup(), {
      playerColor: 'white',
      moveSource: script('e7e5'),
      minThinkMs: 500,
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    await flush();
    expect(s.thinking.value).toBe(true);
    time.advance(500);
    await flush();
    expect(s.moves.value).toHaveLength(2);
  });

  it('takes back two plies and ignores an answer that arrives late', async () => {
    const time = fakeTime();
    const s = new PlaySession(setup(), {
      playerColor: 'white',
      moveSource: script('e7e5', 'g8f6'),
      minThinkMs: 0,
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    await flush();
    expect(s.takeBack()).toBe(true);
    expect(s.moves.value).toHaveLength(0);
    expect(s.game.turn).toBe('white');
    s.move(sq('d2'), sq('d4'));
    s.takeBack(); // while the engine is thinking: only the person's own move goes
    await flush();
    expect(s.moves.value).toHaveLength(0);
  });

  it('reports an engine failure and can retry', async () => {
    const time = fakeTime();
    let fail = true;
    const source: MoveSource = {
      requestMove: () =>
        fail ? Promise.reject(new Error('Engine crashed')) : Promise.resolve('e7e5'),
    };
    const s = new PlaySession(setup(), {
      playerColor: 'white',
      moveSource: source,
      minThinkMs: 0,
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    await flush();
    expect(s.problem.value).toBe('Engine crashed');
    expect(s.thinking.value).toBe(false);
    fail = false;
    s.retry();
    await flush();
    expect(s.moves.value).toHaveLength(2);
    expect(s.problem.value).toBeUndefined();
  });

  it('gives the engine a thinking budget derived from the clock', async () => {
    const time = fakeTime();
    const source = script('e7e5');
    const s = new PlaySession(setup({ time: timeControl(1, 0) }), {
      playerColor: 'white',
      moveSource: source,
      minThinkMs: 0,
      ...time,
    });
    s.move(sq('e2'), sq('e4'));
    await flush();
    expect(source.asked[0]?.budgetMs).toBeLessThanOrEqual(2_400);
    expect(source.asked[0]?.clock?.wtime).toBeGreaterThan(0);
  });
});

describe('PlaySession (a game opened from the library)', () => {
  const finished = (result: '1-0' | '0-1' | '1/2-1/2', termination?: 'resignation') => {
    const game = Game.standard();
    for (const uci of ['e2e4', 'e7e5', 'g1f3']) game.playUci(uci);
    game.toEnd();
    game.end(outcomeOfResult(result, termination));
    return game;
  };

  it('opens at the last move, over, with the result it was recorded with', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game: finished('1-0', 'resignation'),
      reopened: true,
      ...time,
    });
    expect(s.reopened).toBe(true);
    expect(s.snapshot.value.live).toBe(true);
    expect(s.snapshot.value.node.ply).toBe(3);
    expect(s.outcome.value).toMatchObject({ result: '1-0', termination: 'resignation' });
    expect(s.over).toBe(true);
    expect(s.canMove).toBe(false);
  });

  it('can be stepped through like a game that has just ended', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game: finished('1/2-1/2'),
      reopened: true,
      ...time,
    });
    s.step(-Infinity);
    expect(s.snapshot.value.node.ply).toBe(0);
    expect(s.snapshot.value.live).toBe(false);
    s.step(1);
    expect(s.snapshot.value.node.ply).toBe(1);
    s.step(Infinity);
    expect(s.snapshot.value.node.ply).toBe(3);
    expect(s.snapshot.value.live).toBe(true);
  });

  it('is an ordinary game that is not over when the record has no result', () => {
    const time = fakeTime();
    const game = Game.standard();
    game.playUci('e2e4');
    game.playUci('e7e5');
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game,
      reopened: true,
      ...time,
    });
    expect(s.over).toBe(false);
    expect(s.canMove).toBe(true);
    expect(s.move(sq('g1'), sq('f3'))).toBe('played');
  });

  it('offers no way back to the game while the history of a finished game is read', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game: finished('1-0', 'resignation'),
      reopened: true,
      ...time,
    });
    s.step(-1);
    expect(s.snapshot.value.live).toBe(false);
    expect(s.offersReturn.value).toBe(false);
  });

  it('offers the way back for a library game that is not over', () => {
    const time = fakeTime();
    const game = Game.standard();
    game.playUci('e2e4');
    game.playUci('e7e5');
    const s = new PlaySession(setup({ mode: 'local' }), {
      playerColor: 'white',
      game,
      reopened: true,
      ...time,
    });
    s.step(-1);
    expect(s.snapshot.value.live).toBe(false);
    expect(s.offersReturn.value).toBe(true);
  });

  it('offers the way back in a game that was played here, even after it ended', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    expect(s.offersReturn.value).toBe(true);
    s.resign('white');
    expect(s.over).toBe(true);
    expect(s.offersReturn.value).toBe(true);
  });

  it('a session that was not opened from the library says so', () => {
    const time = fakeTime();
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...time });
    expect(s.reopened).toBe(false);
  });
});

describe('PlaySession: repetition', () => {
  it('draws by itself when a position occurs for the third time', () => {
    const s = new PlaySession(setup({ mode: 'local' }), { playerColor: 'white', ...fakeTime() });
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    for (const uci of [...shuffle, ...shuffle]) {
      expect(s.outcome.value).toBeUndefined();
      expect(s.move(sq(uci.slice(0, 2)), sq(uci.slice(2)))).toBe('played');
    }
    expect(s.outcome.value?.termination).toBe('threefold-repetition');
    expect(s.takeBack()).toBe(true);
    expect(s.outcome.value).toBeUndefined();
  });
});
