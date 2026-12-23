# CheZZ

Play, analyse and review chess in the browser, online or offline. CheZZ is an installable web app (PWA) and also
builds to a single HTML file. Everything runs on your device: there are no accounts and no server to depend on.

## Features

- Play the computer at an adjustable strength (levels that play like players rated 100 to 3200 on chess.com and Lichess) or a friend on the same device, with optional clocks.
- Analyse any position with Stockfish 19: several lines at once, an evaluation bar, variations and a move tree.
- Review a whole game: every move is rated, with the accuracy and average centipawn loss of each side.
- Keep a searchable library of your games. Unfinished games are saved and can be resumed.
- Set up positions in the board editor. Import from FEN, PGN or a screenshot of a board; export PGN, a board image
  or a short video clip.
- Several piece sets, board colour presets and sound sets, all adjustable.
- Works offline once installed. An optional download (about 95 MB) adds the full-strength engine.

## Quick start

Requires Node.js 22.12 or newer (Node 26 recommended, see `.nvmrc`) and pnpm 12.

```sh
pnpm install
pnpm dev          # development server
pnpm verify       # lint, format check, typecheck, unit tests, build, size guard
pnpm e2e          # browser tests (after pnpm build; see CONTRIBUTING.md)
pnpm build        # production build in apps/web/dist
pnpm build:single # one self-contained HTML file in apps/web/dist-single/CheZZ.html
pnpm preview      # serve the production build locally
pnpm icons        # regenerate app icons from assets/brand/knight.svg
```

Deployment (Vercel, Cloudflare Pages, Docker, single file) is described in [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Repository layout

| Path                | Purpose                                                                  |
| ------------------- | ------------------------------------------------------------------------ |
| `apps/web`          | Vite + Preact PWA                                                        |
| `apps/server`       | Scaffold for online multiplayer (later)                                  |
| `packages/core`     | Game model on top of chessops, no DOM                                    |
| `packages/engine`   | Stockfish worker, strength policy, worker pool, strong-engine download   |
| `packages/analysis` | Position analysis and full-game review                                   |
| `packages/pieces`   | Piece-set data, manifests and validator                                  |
| `packages/vision`   | Reads a position from a screenshot (pixels in, placements out)           |
| `packages/protocol` | Typed client/server messages                                             |
| `packages/config`   | Shared TypeScript and ESLint presets                                     |
| `deploy`, `tools`   | Docker, nginx and Caddy files; icon, size-guard and single-file tooling  |
| `e2e`               | Browser tests (Playwright)                                               |
| `docs`              | Architecture, engine, analysis, deployment, UI copy and decision records |

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Engine](docs/ENGINE.md) · [Analysis](docs/ANALYSIS.md) ·
[Piece sets](docs/PIECE_SETS.md) · [Importing from a picture](docs/IMPORT.md) · [Design](docs/DESIGN.md) ·
[UI copy rules](docs/UI_COPY.md) · [Deployment](docs/DEPLOY.md) · [Changelog](docs/CHANGELOG.md)

## Accessibility

The board is played from the keyboard (Tab to reach it, arrow keys to move the cursor, Enter to pick up and put down a
piece, Escape to cancel) and a screen reader hears every move. The browser tests run the automated axe-core rules over
every screen and dialog (`pnpm e2e a11y`) and check the Tab order and text zoom (`pnpm e2e focus-zoom`).

## Licence

GPL-3.0-or-later (see [`LICENSE`](LICENSE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
Original artwork and sounds are released under CC0.
