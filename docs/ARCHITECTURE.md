# Architecture

```
apps/web      Vite + Preact PWA. The board is rendered imperatively for smooth drag and animation.
apps/server   Scaffold only (online multiplayer, later).
packages/     core, engine, pieces, protocol (stand alone), analysis, vision.
deploy/       Dockerfile, compose, nginx, Caddy.  vercel.json is at the repo root (Vercel reads it there)
              and Cloudflare's _headers is in apps/web/public (it must end up in the build output).
tools/        Icon, sound and opening-book generation, vision model builder, engine copy and split,
              size guard, single-file finalizer.
e2e/          Playwright browser tests.
```

## Rules

- Dependencies point one way. `apps/web` uses analysis, core, engine, pieces and vision; `analysis` uses core and engine;
  `vision` uses pieces; `core`, `engine`, `pieces` and `protocol` use no other CheZZ package. Packages never import from
  apps. ESLint enforces all of it (`packages/config/eslint.config.mjs`).
- `core` is DOM-free (its tsconfig has no DOM lib). Rules, FEN and PGN come from chessops only.
- Seams for later features: a `MoveSource` interface (Human, Engine, Remote, Replay), an `Engine`
  interface behind Stockfish, and the `protocol` package for multiplayer messages.
- Themes, piece sets and sound sets are data (a folder plus a manifest), not code.
- One store plus controllers; the board is a pure view. Settings are versioned with migrations (`SETTINGS_VERSION`).
- All strings go through the i18n catalog.
- Everything the app loads is same-origin (cross-origin isolation, see `docs/DEPLOY.md`).

## `@chezz/core` (public surface)

- `Game`: one game with variations and a cursor. `playSquares` / `playUci` / `play`, `goTo`, `back`, `forward`, `takeBack`,
  `outcome()`, `claimableDraw()`, `end(outcome)`, `destinations()`. Identical moves reuse the existing node, so branches appear
  automatically.
- `MoveTree`: nodes carry `uci`, `san`, `fen`, repetition `key`, comments and NAGs; `promote`, `promoteToMainline`, `remove`, `walk`.
- `ChessClock`: DOM-free; pass `performance.now`. Polling (`remaining`) or one timeout (`msUntilFlag`).
- Outcomes follow FIDE: automatic (checkmate, stalemate, dead position by material, fivefold repetition, 75-move) vs claimable
  (threefold repetition, 50-move). Play ends a game on these by itself (as chess.com does); analysis does not.
- Castling is always the king moving two squares at the API boundary (UI, UCI, engine); chessops' king-takes-rook form stays internal.

## `@chezz/engine` (public surface)

- `Engine` / `UciEngine`: `ready`, `setOptions`, `newGame`, `search({ position, limits, onInfo, signal })` returning `{ result, stop }`, `dispose`.
  One search at a time per engine; a newer request supersedes the older one. Details and error semantics in `docs/ENGINE.md`.
- `UciTransport` / `WorkerTransport`: the only place that knows how the engine runs (Web Worker; tests use a Node child process or a fake).
- `planStrength`, `pickMove`, `chooseMove`: a target rating (comparable with chess.com and Lichess) to a search depth, candidate lines and human errors; the top level is the unlimited engine.
- `EnginePool`: `run`, `map` (ordered, abortable, with progress), `recommendedPoolSize`.
- `selectBuild`, `detectCapabilities`, `createEngine`, `PackLoader` (+ `CachePackStore`, `MemoryPackStore`): build choice and the chunked strong-engine download.

## `@chezz/analysis` (public surface)

- `analyzePosition(engine, { fen, multiPv, limits, onUpdate, signal })`: MultiPV analysis with every line from White's point of view; `pvMoves` (UCI line to SAN with move numbers, for clickable lines), `pvToSan`, `formatPv`.
- `reviewLine(pool, positions, options)` with `lineFromGame`: evaluates each position once, rates every move (`best`, `excellent`, `good`, `inaccuracy`, `mistake`, `blunder`, plus `great` and `forced`),
  and summarises accuracy and ACPL per side. `REVIEW_PRESETS`, `DEFAULT_THRESHOLDS`.
- `EvalCache`, `MemoryEvalCache`, `evalCacheKey`: finished positions are kept so a review can resume or repeat for free.
- Win-probability and accuracy maths: `winPercent`, `evalPoint`, `moveAccuracy`, `summarize`. Details and thresholds in `docs/ANALYSIS.md`.

## `@chezz/pieces` (public surface)

- `PieceSet` (data only): `id`, `name`, `symmetric`, `outline`, `lineWidth`, and per role a `PieceArt` of `body` paths (filled, one union outline), `lines` and `marks`, all in a 100 x 100 box.
- `PIECE_SETS`, `pieceSetById`, `pieceMarkup` (SVG inner markup, colors through `--piece-fill` / `--piece-stroke`), `pieceSvg` (standalone), `validatePieceSet`.

## `@chezz/vision` (public surface)

- Reads a position from the pixels of a screenshot (`{ width, height, data }`, RGBA): finds the board grid, tells empty from occupied squares, splits the pieces into two colors and names them by shape. No DOM, no network. How it works and what it cannot do: `docs/IMPORT.md`.

## `@chezz/protocol`

- Typed messages between a client and the future multiplayer server. Nothing in the app uses them yet.

## `apps/web`

```
src/main.tsx            entry point
src/app/                App shell: App.tsx (home or play screen, analysis overlay, dialogs, toast and tooltip hosts,
                        engine preload), Topbar.tsx (brand and the buttons shared by every screen), nav.ts (one history
                        entry per open layer, so Back closes it), scale.ts (scales the whole layout down in windows
                        smaller than 320 x 320 CSS px), top-fit.ts (top bar layout)
src/features/play/      home, new game, play and result screens; PlaySession (Game + ChessClock + MoveSource, signals for
                        the UI); store.ts (current session, start, rematch, leave); setup.ts (levels, time presets);
                        move-source.ts (EngineMoveSource); export (PGN, board image, replay clip) and import actions
src/features/board/     board-view.ts (imperative view), Board.tsx (wrapper, promotion picker), geometry, shapes (arrows
                        and marks), sprite (piece symbols from the active set), announce.ts (screen-reader text)
src/features/analysis/  analysis board: AnalysisSession (Game with variations, cursor, live analysis), review controller
                        and panel, engine panel, eval bar and graph, move tree, import dialog (FEN, PGN, picture)
src/features/library/   game library: storage (IndexedDB via idb, memory fallback), query, auto-save, background review queue
src/features/editor/    board editor dialog
src/features/settings/  settings dialog: pieces, board, sound and engine tabs (including the strong engine card)
src/engine/             engine-service.ts (the playing engine, `createAnalysisEngine`), engine-files.ts (bundled builds;
                        the single-file build swaps in engine-files.single.ts), strong-engine.ts (optional download),
                        eval-cache.ts
src/storage/            versioned settings, saved game, color presets
src/audio/              Web Audio effects, vibration
src/pwa/                service worker registration and update flow (a stub in the single-file build)
src/theme/, src/ui/     design tokens and styles; shared components (Dialog, Menu, Tabs, Tooltip, toast, ...)
src/i18n/               string catalog
```

The board is driven by a `BoardController` (`snapshot`, `flipped`, optional `arrows`, `destinations()`, `move()`), which both
`PlaySession` and `AnalysisSession` implement. Arrows have their own path (`BoardView.setArrows`): the engine reports many times
a second and a full `update` cancels a piece that is being dragged.

The analysis board covers the game or home screen without unmounting them (`hidden`), so a game in progress keeps its state,
its sounds and its clock. Analysis uses its own engine so it never interrupts the engine that is playing; against the engine,
the Analyse button unlocks when the game is over (two-player games: any time).

The board never decides legality: it is given `destinations` and reports `onMove(from, to)`. The session owns the game; the
cursor always stays on the latest move and looking back only changes `viewed`.
