/**
 * What an opponent level means. A level is a rating on Chess.com (rapid) or Lichess (rapid). Internally everything is
 * on the Lichess scale, because the human-move model and the games it was fitted against use it.
 * Method, data and the fitted numbers: `tools/calibration/README.md`.
 */
/** `elo` is the only scale offered; the other two are read from games and settings saved before it. */
export type RatingScale = 'elo' | 'chesscom' | 'lichess';

/** The top of both scales: the engine without limits. */
export const TOP_LEVEL = 3200;

/** [Chess.com rapid, Lichess rapid]: ChessGoals comparison, July 2026. Below 815 the pairs are an extrapolation. */
const CONVERSION: readonly (readonly [number, number])[] = [
  [100, 650],
  [250, 830],
  [500, 1060],
  [815, 1290],
  [1085, 1490],
  [1255, 1615],
  [1500, 1795],
  [1800, 2015],
  [1995, 2165],
  [2110, 2260],
  [2260, 2400],
  [2430, 2615],
  [2800, 2900],
  [3000, 3100],
  [TOP_LEVEL, TOP_LEVEL],
];

/**
 * [tournament (over-the-board) Elo, Lichess rapid]: ChessGoals comparison, July 2026. US Chess pairs up to 1350, FIDE
 * pairs from 1700; below 925 the pairs are an extrapolation.
 */
const TOURNAMENT: readonly (readonly [number, number])[] = [
  [200, 650],
  [925, 1290],
  [1150, 1490],
  [1350, 1680],
  [1700, 1825],
  [1800, 1990],
  [1965, 2165],
  [2190, 2355],
  [2400, 2530],
  [2485, 2615],
  [2800, 2900],
  [3000, 3100],
  [TOP_LEVEL, TOP_LEVEL],
];

const tableOf = (scale: RatingScale) => (scale === 'elo' ? TOURNAMENT : CONVERSION);

/** Piecewise-linear interpolation, flat beyond the ends. */
function interpolate(x: number, points: readonly (readonly [number, number])[]): number {
  const first = points[0] ?? [0, 0];
  if (x <= first[0]) return first[1];
  let previous = first;
  for (const point of points) {
    if (x <= point[0]) {
      const span = point[0] - previous[0];
      return span === 0
        ? point[1]
        : previous[1] + ((x - previous[0]) / span) * (point[1] - previous[1]);
    }
    previous = point;
  }
  return previous[1];
}

export function toLichess(level: number, scale: RatingScale): number {
  return scale === 'lichess' ? level : interpolate(level, tableOf(scale));
}

export function fromLichess(lichess: number, scale: RatingScale): number {
  if (scale === 'lichess') return lichess;
  return interpolate(
    lichess,
    tableOf(scale).map(([own, other]) => [other, own] as const),
  );
}

/** The lowest level offered on a scale. */
export const minLevel = (scale: RatingScale): number =>
  scale === 'lichess' ? 650 : scale === 'elo' ? 200 : 100;

/** The same strength expressed on another scale, rounded to the slider's step. */
export function convertLevel(level: number, from: RatingScale, to: RatingScale): number {
  if (from === to || level >= TOP_LEVEL) return Math.min(level, TOP_LEVEL);
  const converted = Math.round(fromLichess(toLichess(level, from), to) / 10) * 10;
  return Math.min(TOP_LEVEL, Math.max(minLevel(to), converted));
}

/** How a level below the top is played. */
export interface MaiaPlan {
  /** Rating given to the model, for both sides. */
  elo: number;
  /** Sampling temperature over the model's move probabilities. */
  temperature: number;
  /** Weight of a move's engine-measured win-percentage loss; 0 means the engine is not consulted. */
  strictness: number;
}

/** [Lichess rating, model rating, temperature, strictness], fitted to real players' error rates. */
const CALIBRATION: readonly (readonly [number, number, number, number])[] = [
  // The model is never fed below 600, its lowest trained rating: below 775 the choices widen instead.
  [650, 600, 1.2, 0],
  [775, 600, 1, 0],
  [900, 700, 1, 0],
  [1100, 850, 0.95, 0],
  [1300, 1200, 1, 0],
  [1500, 1600, 1, 0],
  [1700, 2000, 1, 0],
  [1900, 2300, 0.9, 0],
  [2100, 2500, 0.85, 1 / 60],
  [2300, 2600, 0.9, 1 / 14],
  [2600, 2600, 0.9, 1 / 9],
  [2900, 2600, 0.8, 1 / 4],
  [3100, 2600, 0.7, 1 / 2],
];

export function maiaPlan(level: number, scale: RatingScale): MaiaPlan {
  const lichess = toLichess(level, scale);
  const column = (index: 1 | 2 | 3): number =>
    interpolate(
      lichess,
      CALIBRATION.map((row) => [row[0], row[index]] as const),
    );
  return { elo: column(1), temperature: column(2), strictness: column(3) };
}

/** Whether this level needs Stockfish as well as the model (the strong levels and the top one). */
export const needsEngine = (level: number, scale: RatingScale): boolean =>
  level >= TOP_LEVEL || maiaPlan(level, scale).strictness > 0;
