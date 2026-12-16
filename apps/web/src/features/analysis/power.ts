import type { EnginePower } from '../../storage/settings';

/** The depth the light search stops at, whatever depth is chosen (a search to infinity included). */
export const LIGHT_DEPTH = 14;

/** The depth live analysis really searches to: the chosen one, capped in light mode. */
export function effectiveDepth(chosen: number, power: EnginePower): number {
  if (power !== 'light') return chosen;
  return chosen === 0 ? LIGHT_DEPTH : Math.min(chosen, LIGHT_DEPTH);
}
