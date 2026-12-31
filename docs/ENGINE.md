# Engine

Package: `@chezz/engine`. Stockfish 19 through the `stockfish` npm package (GPL-3.0). No custom engine.

## Layers

| File            | Role                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `types.ts`      | `Engine` interface, search request/result, `InfoLine`, options. Plain data only.                          |
| `uci.ts`        | Pure UCI parsing (`info`, `bestmove`, `option`) and command building (`position`, `go`).                  |
| `transport.ts`  | `UciTransport` (send a line, receive lines) and `WorkerTransport` for a browser Web Worker.               |
| `uci-engine.ts` | `UciEngine`: handshake, option clamping, one search at a time, stop/abort, failure and shutdown handling. |
| `strength.ts`   | `bestMove`: the unlimited engine's move (`TOP_NODES`).                                                    |
| `maia/`         | The computer opponent below the top level: levels, board encoding, move choice.                           |
| `pool.ts`       | `EnginePool`: fixed-size set of single-thread engines for batch work such as full-game review.            |
| `builds.ts`     | Build manifest, `selectBuild`, `detectCapabilities`, `createEngine`.                                      |
| `packs.ts`      | `PackLoader`: chunked, verified, resumable download of the strong engine into Cache Storage.              |

Everything above the transport is DOM-free logic and is tested with a scripted fake engine. `tests/` runs the same
code against the real Stockfish 19 lite engine in Node (one child process per engine).

## Using it

```ts
const caps = detectCapabilities();
const build = selectBuild(manifest, caps, installedPackIds);
const engine = await createEngine(build, { loader });
await engine.setOptions({ hashMb: 16, threads: recommendedThreads(caps, build) });
const move = await chooseMove(engine, { fen, moves }, planStrength(1800), { signal });
```

- A new `search()` supersedes the one still running on the same engine. Aborting (signal or `stop()`) ends a running
  search quickly and still resolves with the best move found; a search stopped before it started resolves with
  `bestMove: null, stopped: true`. `bestMove: null` with `stopped: false` means no legal move.
- A crashed or disposed engine rejects every pending and later call (`EngineFailureError` / `EngineDisposedError`).
  The pool discards a failed engine and creates a replacement.
- Options are clamped to what the engine advertises (a single-thread build reports `Threads max 1`) and are only sent
  when they change.
- Castling is the king moving two squares everywhere, as in `@chezz/core`.

## Builds

- Lite single-thread (about 1.7 MB): bundled and precached; works on any static host.
- Lite multi-thread (about 1.6 MB): used automatically when the page is cross-origin isolated.
- Full network (about 94 MB per flavour): opt-in download, the **strong engine** (see below).
- ASM-JS: last resort when WebAssembly is missing.
- Multi-threading needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`
  (see `docs/DEPLOY.md`). Reviews use a pool of single-thread engines and need neither.

### Full engine pack (M2d; "strong engine" in the code)

Settings, Full engine downloads Stockfish 19 with its full neural network (`full-multi` when the page is
cross-origin isolated, else `full-single`; 94.5 and 94.6 MiB). Pieces:

- **Build**: `pnpm build` runs `tools/split-engine.mjs dist/engine-pack` after Vite. It writes both flavours as
  16 MiB chunks (`stockfish-19.<hash>.wasm.001` …, the hash is the first 10 hex digits of the WASM's SHA-256, so a new
  engine release never reuses a name that a browser may hold as immutable) and `engine-packs.json` (SHA-256 per chunk,
  addresses relative to the manifest). The small scripts (`stockfish-19.js`, `stockfish-19-single.js`) are copied into `public/engine/` by
  `tools/copy-engine.mjs`, so the service worker precaches them and an installed pack starts offline. The chunks are
  never precached (`globIgnores: engine-pack/**`). `CHEZZ_ENGINE_PACKS=0` skips the step.
- **Manager**: `apps/web/src/engine/strong-engine.ts` (`StrongEngine`, one instance `strongEngine` in
  `engine-service.ts`). State signal: `checking | unavailable | not-installed | downloading | installed | error`.
  It reads the stored manifest first (so installed is known without the network), then asks the site for the
  current one. A manifest that is not JSON of the right shape (a host that answers every address with the app's
  page) means "not hosted". A different `engineVersion` than the stored marker clears the pack cache. Chunks live
  in Cache Storage (`chezz-engine-packs`, one entry per chunk, key contains the chunk hash) with a persistent-storage
  request; Cancel keeps finished chunks and the next download continues. `generation` changes when the pack appears
  or disappears.
- **Levels** (setting `analysis.power`): `light` is pinned to `lite-single` (one thread, depth 14, 32 MB hash);
  `standard` uses the compact network on every thread (`compactOnly`, never the pack); `full` adds the installed pack
  and behaves like `standard` until the pack is downloaded. The analysis panel shows the level actually running and,
  while Full is chosen without the download, a notice with a Download button and progress.
- **Use**: `engine-service.ts` adds the installed pack to the candidates of the play engine (replaced before the
  next move when `generation` changes) and of the Full analysis engine. The play engine is not started when the app
  opens if the pack is installed (`warmUpEngine`): only a game against the engine loads it. The review
  pool (Full only) uses the installed flavour with one thread per engine (at most 2 engines, 1 on a phone) and its own evaluation
  cache id (`Stockfish 19 (full network, single thread)`), so lite and full evaluations never mix. A pack that fails
  to start falls back to the next build.
- **Start-up cost**: every start records `chezz.engine.<build>.files|boot|options` User Timing measures
  (`e2e/full-engine.spec.ts` notes them in its report). In the one-CPU sandbox: Light about 2.4 s to the first line, Standard
  about 3.8 s, Full 7 to 10 s (files 0.1 s, boot 5 to 8 s, options 1 to 1.5 s): loading the 94 MB network dominates.
- **Single-file build**: not offered (`PACKS_SUPPORTED = false` in `engine-files.single.ts`); the card says so.
- **Verified in Chromium** (`e2e/full-engine.spec.ts`): download, cancel and resume, install (manifest plus 6
  chunks), the game engine and the analysis engine start from the pack (`blob:` WASM, multi-thread), a review uses it,
  still installed after a reload with the manifest blocked, Remove. **Not verified:** the `full-single` flavour in a
  browser (unit tests only), Safari and Firefox, a phone, real hosts.

### Starting a downloaded pack behind a service worker (chat 33)

The engine script reads the address of its WASM from the URL fragment of the worker's own address (`worker.js#<encoded wasm url>`; without it, the script's name with `.wasm`). A page controlled by a service worker gets worker scripts back from the cache **without the fragment**, so a pack whose WASM is a `blob:` URL was never found. `WorkerTransport` therefore starts a pack from a one-line `blob:` bootstrap script (`importScripts("<engine script>")`) that carries the fragment; blob URLs are never handled by a service worker. Bundled builds keep the plain script address (their default WASM file exists). Test with the service worker running: the last group of `e2e/full-engine.spec.ts` (most other specs block it).

### Engine level (Light, Standard, Full)

Since chat 44 the level (`settings.analysis.power`) applies to analysis and review only. Games run `lite-single` on one thread below Maximum and the strongest installed engine at Maximum, so the Elo alone sets the strength. Older description: `getEngine(power)` starts the playing engine for it (Light: `lite-single`, 1 thread; Standard: compact, up to 4 threads; Full: full network when downloaded), keyed by level and download state so a change replaces it before the next move. A start that falls back from the full network records why in `EngineInfo.fallback`; the screens show it.

## Strength

A level is a rating (tournament Elo, from 200). Level 3200 is Stockfish without limits, searching `TOP_NODES` nodes.

Every level below it is played by **Maia-3** (`models/maia3-5m.fp16.onnx`, AGPL-3.0), a model trained on human games.
It runs with ONNX Runtime in a web worker (`apps/web/src/engine/maia.worker.ts`).

- `maiaPlan` (`maia/levels.ts`) turns a level into a model rating, a sampling temperature and a strictness.
  The model is never fed a rating below 600; lower levels widen its choices instead.
- At strong levels (strictness above 0) Stockfish checks the 8 likeliest moves and its own best move at depth 10, and
  moves that give away winning chances are made less likely (`maia/opponent.ts`).
- When the opponent is clearly winning, moves that repeat a position are made less likely.

How the numbers were fitted against real players: `tools/calibration/README.md`. Game review is separate and lives in
`packages/analysis`.
