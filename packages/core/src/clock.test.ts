import { describe, expect, it } from 'vitest';
import { ChessClock, timeControl } from './clock';
import { resignation, timeoutOutcome } from './outcome';
import { positionFromFen } from './position';

const make = (minutes: number, inc: number) => {
  let t = 0;
  const clock = new ChessClock(timeControl(minutes, inc), () => t);
  return { clock, advance: (ms: number) => (t += ms) };
};

describe('ChessClock', () => {
  it('stays idle until started and gives no increment for the first move', () => {
    const { clock, advance } = make(5, 3);
    advance(10_000);
    expect(clock.remaining('white')).toBe(300_000);
    clock.press('white');
    expect(clock.status).toBe('running');
    expect(clock.active).toBe('black');
    expect(clock.remaining('white')).toBe(300_000);
    advance(4_000);
    expect(clock.remaining('black')).toBe(296_000);
  });

  it('charges the mover and then adds the increment', () => {
    const { clock, advance } = make(1, 2);
    clock.start('white');
    advance(5_000);
    clock.press('white');
    expect(clock.remaining('white')).toBe(57_000);
    expect(clock.active).toBe('black');
  });

  it('flags a player whose time runs out, with no increment on the last move', () => {
    const { clock, advance } = make(1, 5);
    clock.start('white');
    advance(61_000);
    expect(clock.msUntilFlag()).toBe(0);
    expect(clock.flagged()).toBe('white');
    expect(clock.status).toBe('expired');
    clock.press('white');
    expect(clock.remaining('white')).toBe(0);
  });

  it('pauses, resumes and restores a snapshot', () => {
    const { clock, advance } = make(10, 0);
    clock.start('white');
    advance(3_000);
    clock.pause();
    const snapshot = clock.snapshot();
    advance(60_000);
    expect(clock.remaining('white')).toBe(597_000);
    clock.resume();
    advance(1_000);
    expect(clock.remaining('white')).toBe(596_000);
    clock.restore(snapshot);
    expect(clock.status).toBe('paused');
    expect(clock.remaining('white')).toBe(597_000);
  });
});

describe('outcomes', () => {
  it('turns a flag into a win, or a draw when the opponent cannot win on material', () => {
    const rook = positionFromFen('8/8/4k3/8/8/3K4/8/6R1 w - - 0 1');
    const knight = positionFromFen('8/8/4k3/8/8/3K4/8/6N1 w - - 0 1');
    if (!rook.ok || !knight.ok) throw new Error('fen');
    expect(timeoutOutcome(rook.value, 'black')).toMatchObject({
      result: '1-0',
      termination: 'timeout',
    });
    expect(timeoutOutcome(knight.value, 'white')).toMatchObject({
      result: '1/2-1/2',
      winner: undefined,
    });
    expect(resignation('white')).toMatchObject({ result: '0-1', termination: 'resignation' });
  });
});
