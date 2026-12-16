import type { Color } from './types';
import { otherColor } from './position';

export interface TimeControl {
  readonly initialMs: number;
  readonly incrementMs: number;
}

/** `timeControl(5, 3)` is 5 minutes plus 3 seconds per move. */
export const timeControl = (minutes: number, incrementSeconds = 0): TimeControl => ({
  initialMs: Math.round(minutes * 60_000),
  incrementMs: Math.round(incrementSeconds * 1_000),
});

export type ClockStatus = 'idle' | 'running' | 'paused' | 'expired';

export interface ClockSnapshot {
  readonly white: number;
  readonly black: number;
  readonly active: Color | undefined;
}

/**
 * Chess clock with an injected time source (pass `performance.now`) so it is DOM-free and testable.
 * It never schedules anything itself; the UI polls `remaining()` or sets a timeout from `msUntilFlag()`.
 * Increment is added after the mover's time has been charged, and not at all if that time ran out.
 */
export class ChessClock {
  readonly control: TimeControl;
  private readonly now: () => number;
  private left: Record<Color, number>;
  private runningFor: Color | undefined;
  private since = 0;
  private state: ClockStatus = 'idle';
  private expiredColor: Color | undefined;

  constructor(control: TimeControl, now: () => number) {
    this.control = control;
    this.now = now;
    this.left = { white: control.initialMs, black: control.initialMs };
  }

  get status(): ClockStatus {
    return this.state;
  }

  /** The side whose clock is (or was last) counting down. */
  get active(): Color | undefined {
    return this.runningFor;
  }

  /** Remaining milliseconds, never negative. Updates live while running. */
  remaining(color: Color): number {
    const base = this.left[color];
    const live =
      this.state === 'running' && this.runningFor === color ? this.now() - this.since : 0;
    return Math.max(0, base - live);
  }

  /** The player who has run out of time, if any. */
  flagged(): Color | undefined {
    if (this.expiredColor) return this.expiredColor;
    if (this.state === 'running' && this.runningFor && this.remaining(this.runningFor) <= 0) {
      this.charge();
      this.state = 'expired';
      this.expiredColor = this.runningFor;
    }
    return this.expiredColor;
  }

  /** Milliseconds until the running clock flags, for scheduling a single timeout. */
  msUntilFlag(): number | undefined {
    return this.state === 'running' && this.runningFor
      ? this.remaining(this.runningFor)
      : undefined;
  }

  /** Starts counting down for `color` (normally Black, right after White's first move). */
  start(color: Color): void {
    if (this.state === 'expired') return;
    this.runningFor = color;
    this.since = this.now();
    this.state = 'running';
  }

  /** `mover` has completed a move: charge their time, add the increment and switch sides. */
  press(mover: Color): void {
    if (this.state === 'expired') return;
    if (this.state !== 'running' || this.runningFor !== mover) {
      this.runningFor = otherColor(mover);
      this.since = this.now();
      this.state = 'running';
      return;
    }
    this.charge();
    if (this.left[mover] <= 0) {
      this.state = 'expired';
      this.expiredColor = mover;
      return;
    }
    this.left[mover] += this.control.incrementMs;
    this.runningFor = otherColor(mover);
    this.since = this.now();
  }

  pause(): void {
    if (this.state !== 'running') return;
    this.charge();
    this.state = 'paused';
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.since = this.now();
    this.state = 'running';
  }

  /** Freezes both clocks for good (game over by another reason). */
  stop(): void {
    if (this.state === 'running') this.charge();
    if (this.state !== 'expired') this.state = 'paused';
  }

  snapshot(): ClockSnapshot {
    return {
      white: this.remaining('white'),
      black: this.remaining('black'),
      active: this.runningFor,
    };
  }

  /** Restores times (for example after a takeback) and keeps the clock paused until `resume()`. */
  restore(snapshot: ClockSnapshot): void {
    this.left = { white: snapshot.white, black: snapshot.black };
    this.runningFor = snapshot.active;
    this.expiredColor = undefined;
    this.state = this.runningFor ? 'paused' : 'idle';
  }

  private charge(): void {
    if (this.runningFor === undefined) return;
    const elapsed = this.now() - this.since;
    this.left[this.runningFor] = Math.max(0, this.left[this.runningFor] - elapsed);
    this.since = this.now();
  }
}
