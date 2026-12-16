# Contributing

1. Install with `pnpm install`, then run `pnpm verify` before opening a pull request.
2. Every user-facing string lives in the i18n catalog (`apps/web/src/i18n`). Follow `docs/UI_COPY.md`.
3. Respect the package boundaries enforced by lint (`docs/ARCHITECTURE.md`): apps -> analysis -> engine and core;
   `core` has no DOM.
4. Use the latest stable version of every dependency and pin it exactly (`pnpm add <pkg>` saves exact versions).
   Do not adopt a release younger than 14 days; pnpm's minimum release age check applies, and the few packages
   exempted from it are listed in `pnpm-workspace.yaml`.
5. Only add third-party code or assets whose licence is compatible with GPL-3.0-or-later, and list them in
   `THIRD_PARTY_NOTICES.md`. Never copy proprietary assets (for example chess.com sounds or piece art).
6. Record user-visible changes in `docs/CHANGELOG.md` and update the docs that describe what you changed.

## Unit tests

`pnpm test` runs the Vitest suites of every package and of the web app.

## Browser tests

`pnpm build`, then `pnpm e2e` (one file: `pnpm e2e a11y`). Windows uses the installed Edge; elsewhere run
`pnpm exec playwright install chromium` once.

Two groups need their own build and are skipped, with the reason shown, when it is missing:

- `full-engine.spec.ts` needs the engine files: `pnpm build` without `CHEZZ_ENGINE_PACKS=0`. It is the slowest file.
- `single-file.spec.ts` needs `pnpm build:single`. It opens the `CheZZ.html` that is there, so rebuild it after a change.

## Releasing

1. Set the new version in the root `package.json` and `apps/web/package.json` (Settings shows the web version).
2. Add the entry to `docs/CHANGELOG.md`.
3. Run `pnpm verify`, `pnpm build:single` and `pnpm e2e` with the full engine files.
4. Tag `vX.Y.Z` and publish a GitHub release. The release workflow attaches `CheZZ.html`.
