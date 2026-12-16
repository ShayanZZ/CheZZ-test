import { settings, type Settings } from '../storage/settings';
import { SOUND_GROUP_OF, sounds, type SoundEvent } from './sounds';

/** Vibration for each event, in milliseconds (a list alternates vibrating and pausing). Short, so a quick game does not buzz. */
export const HAPTIC_PATTERNS: Readonly<Record<SoundEvent, number | readonly number[]>> = {
  move: 8,
  'move-opponent': 8,
  capture: 16,
  castle: [10, 40, 10],
  check: [24, 40, 24],
  promote: [12, 30, 12, 30, 24],
  start: 12,
  end: [40, 60, 40],
  illegal: [30, 40, 30],
};

/** Whether this browser can vibrate the device (Android browsers can; most computers have the call but no motor). */
export const hapticsSupported = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Whether an effect is played: the master switch is on and so is the effect's group. */
export const wantsSound = (current: Pick<Settings, 'sound' | 'soundEvents'>, event: SoundEvent) =>
  current.sound && current.soundEvents[SOUND_GROUP_OF[event]];

export function vibrate(event: SoundEvent): void {
  if (!hapticsSupported()) return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[event] as number | number[]);
  } catch {
    // A browser may refuse (no recent tap, power saving): the effect is skipped.
  }
}

/** The one place a game event reaches the person: its sound (if switched on) and its vibration (if switched on). */
export function feedback(event: SoundEvent): void {
  const current = settings.peek();
  if (wantsSound(current, event)) sounds.play(event, current.volume);
  if (current.haptics) vibrate(event);
}
