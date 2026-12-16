/**
 * Reads signal values for no purpose but to make the surrounding effect depend on them: it re-runs when any of
 * them changes. (A bare `signal.value;` statement is rejected by the linter, and says nothing about its intent.)
 */
export function track(...values: readonly unknown[]): number {
  return values.length;
}
