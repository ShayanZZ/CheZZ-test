import { defineConfig } from 'vitest/config';

/** Runs the manual checks in this folder; `pnpm test` never does. */
export default defineConfig({
  test: { include: ['tests/manual/*.manual.ts'], testTimeout: 6_000_000, hookTimeout: 120_000 },
});
