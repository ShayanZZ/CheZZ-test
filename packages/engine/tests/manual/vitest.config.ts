import { defineConfig } from 'vitest/config';

/** Runs the manual calibration scripts in this folder; `pnpm test` never does (see `docs/ENGINE.md`). */
export default defineConfig({
  test: { include: ['tests/manual/*.manual.ts'], testTimeout: 6_000_000, hookTimeout: 120_000 },
});
