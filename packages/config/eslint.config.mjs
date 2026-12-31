// Shared ESLint configuration. Run from the repository root: `pnpm lint`.
//
// typescript-eslint needs the classic TypeScript compiler API, which TypeScript 7 does not ship.
// This package therefore depends on TypeScript 6.0.x, used for linting only; `tsc` (typecheck and
// builds) stays on TypeScript 7. See docs/adr/0002-typescript-7-and-eslint.md.
import path from 'node:path';
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const repoRoot = path.resolve(import.meta.dirname, '../..');

/** Forbid importing the given workspace packages (and their sub-paths). */
const forbidImports = (names, message) => ({
  'no-restricted-imports': [
    'error',
    { patterns: [{ group: names.flatMap((n) => [n, `${n}/*`]), message }] },
  ],
});

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    '**/dist-single/**',
    '**/dev-dist/**',
    '**/coverage/**',
    // Third-party Stockfish files copied by tools/copy-engine.mjs.
    '**/public/engine/**',
    '**/public/maia/**',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: repoRoot },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended, tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  { files: ['apps/web/**/*.{ts,tsx}'], languageOptions: { globals: globals.browser } },
  // Tests index into fixtures they have just built; a failed lookup fails the test anyway.
  {
    files: ['**/*.test.ts', 'packages/*/tests/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },

  // Package boundaries (see docs/ARCHITECTURE.md): apps -> analysis -> engine and core; vision -> pieces;
  // core, engine, pieces and protocol depend on no other CheZZ package.
  {
    files: ['packages/**/*.{ts,tsx}'],
    rules: forbidImports(['@chezz/web', '@chezz/server'], 'Packages must not import from apps.'),
  },
  {
    files: ['packages/core/**/*.{ts,tsx}'],
    rules: forbidImports(
      ['@chezz/engine', '@chezz/analysis', '@chezz/pieces', '@chezz/vision', '@chezz/protocol'],
      'core is the lowest layer and must not depend on other packages.',
    ),
  },
  {
    files: ['packages/engine/**/*.{ts,tsx}'],
    rules: forbidImports(
      ['@chezz/analysis', '@chezz/pieces', '@chezz/vision', '@chezz/protocol'],
      'engine may only depend on core, and must not depend on analysis.',
    ),
  },
  {
    files: ['packages/pieces/**/*.{ts,tsx}', 'packages/protocol/**/*.{ts,tsx}'],
    rules: forbidImports(
      ['@chezz/core', '@chezz/engine', '@chezz/analysis', '@chezz/vision'],
      'pieces and protocol stand alone.',
    ),
  },
  {
    files: ['packages/vision/**/*.{ts,tsx}'],
    rules: forbidImports(
      ['@chezz/core', '@chezz/engine', '@chezz/analysis', '@chezz/protocol'],
      'vision may only depend on pieces.',
    ),
  },
]);
