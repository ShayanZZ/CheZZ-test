/**
 * The motion of a taken piece and of the ring that spreads from its square, as numbers, so the replay clip can draw
 * what the board animates with CSS. Keep in step with `.piece.taken` and `.piece-burst` in `board.css`.
 */

/** The share of the capturing piece's glide after which the piece it takes is hit. */
export const HIT_SHARE = 0.55;
export const TAKEN_MS = 460;
const RING_MS = 480;
const GLOW_MS = 380;
/** The most a knocked piece turns, in degrees. */
export const SPIN_DEG = 34;
/** More pieces than this vanishing at once is a jump to another position, not a capture: they just fade. */
export const MAX_TAKEN = 2;

/** When everything is over, counted from the start of a glide lasting `slideMs`. */
export const captureEndsAt = (slideMs: number): number => slideMs * HIT_SHARE + RING_MS;

/** A CSS `cubic-bezier()` timing function. */
function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, s: number): number =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (at(x1, x2, mid) < t) low = mid;
      else high = mid;
    }
    return at(y1, y2, (low + high) / 2);
  };
}

const knockEase = bezier(0.25, 0.1, 0.3, 1);
const easeOut = bezier(0, 0, 0.58, 1);

export interface TakenPose {
  /** Distance travelled along the direction of the capture, in squares. */
  shift: number;
  scale: number;
  /** Share of the full spin. */
  turn: number;
  opacity: number;
}

/** The taken piece `ms` after it was hit (before that it stands still). */
export function takenPose(ms: number): TakenPose {
  const u = Math.max(0, Math.min(1, ms / TAKEN_MS));
  if (u <= 0.16) {
    const e = knockEase(u / 0.16);
    return { shift: 0.05 * e, scale: 1 + 0.1 * e, turn: 0, opacity: 1 };
  }
  const e = knockEase((u - 0.16) / 0.84);
  return { shift: 0.05 + 0.73 * e, scale: 1.1 - 0.7 * e, turn: e, opacity: 1 - e };
}

export interface BurstPose {
  /** Diameter as a share of a square. */
  scale: number;
  opacity: number;
}

function burst(
  ms: number,
  duration: number,
  peakAt: number,
  peak: number,
  from: number,
  to: number,
): BurstPose | undefined {
  if (ms <= 0 || ms >= duration) return undefined;
  const u = ms / duration;
  const opacity =
    u <= peakAt ? peak * easeOut(u / peakAt) : peak * (1 - easeOut((u - peakAt) / (1 - peakAt)));
  return { scale: from + (to - from) * easeOut(u), opacity };
}

export const ringPose = (ms: number): BurstPose | undefined =>
  burst(ms, RING_MS, 0.14, 0.95, 0.3, 1.55);

export const glowPose = (ms: number): BurstPose | undefined =>
  burst(ms, GLOW_MS, 0.18, 1, 0.45, 1.3);
