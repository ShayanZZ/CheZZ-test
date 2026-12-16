import type { Color } from '@chezz/core';
import { useEffect, useState } from 'preact/hooks';
import type { PlaySession } from './session';

/** "4:32", "0:09.8" (tenths below twenty seconds) or "1:05:00". */
export function formatClock(ms: number): string {
  const total = Math.max(0, ms);
  if (total < 20_000) {
    const tenths = Math.floor(total / 100);
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}`;
  }
  const seconds = Math.ceil(total / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

/** Re-renders about ten times a second while a clock runs, and tells the session to look for a flag. */
export function useClockTick(session: PlaySession): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!session.clock) return;
    const id = window.setInterval(() => {
      session.checkFlag();
      setTick((n) => n + 1);
    }, 100);
    return () => {
      window.clearInterval(id);
    };
  }, [session]);
}

export function ClockView({ session, color }: { session: PlaySession; color: Color }) {
  useClockTick(session);
  const ms = session.remaining(color);
  if (ms === undefined) return null;
  const running = session.clock?.status === 'running' && session.clock.active === color;
  return (
    <span
      class={`clock${running ? ' running' : ''}${ms < 20_000 ? ' low' : ''}`}
      role="timer"
      aria-label={formatClock(ms)}
    >
      {formatClock(ms)}
    </span>
  );
}
