# Engine

Package: `@chezz/engine`. Stockfish 19 through the `stockfish` npm package (GPL-3.0). No custom engine.

## Layers

| File            | Role                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `types.ts`      | `Engine` interface, search request/result, `InfoLine`, options. Plain data only.                          |
| `uci.ts`        | Pure UCI parsing (`info`, `bestmove`, `option`) and command building (`position`, `go`).                  |
| `transport.ts`  | `UciTransport` (send a line, receive lines) and `WorkerTransport` for a browser Web Worker.               |
| `uci-engine.ts` | `UciEngine`: handshake, option clamping, one search at a time, stop/abort, failure and shutdown handling. |
| `strength.ts`   | `planStrength` (target Elo to engine settings), `pickMove` (sampling below 1320), `chooseMove`.           |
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

`planStrength(targetElo)` returns engine options, search limits and, below the engine's own floor, a sampling plan (how
many lines to rank and how large the player's attention lapses are) and the chance of searching one ply deeper (`deeper`).
Labelled in the UI as approximate engine Elo (`docs/UI_COPY.md`).

| Target       | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3190 and up  | No limiter, fixed node budget (`maxNodes`, default `TOP_LIMITER_NODES` = 2 500 000, so the top level never searches less than the one below it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1320 to 3189 | `UCI_LimitStrength` + `UCI_Elo` with a node budget (`limiterNodes`): log scale 20 000 (1320) to 352 000 (2800), then up to 2 500 000 (3190).                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| below 1320   | A fallible player on one continuous scale (`ANCHORS` in `strength.ts`): the candidate moves (MultiPV 40 down to 16) are ranked with a depth-limited search whose depth rises from 1 (100 to 250) through 2 (500) and 3 (800) to 4 (1320), then every move has an attention lapse of random, exponentially distributed size (mean 60 000 cp at 100, 5 000 at 250, 1 800 at 500, 850 at 800, 650 at 1100, 450 at 1319); only lines no worse than the lapse can be played, weighted by exp(-loss / (0.3 lapse + 10)). Depth and lapse are interpolated (depth by chance, lapse on a log scale), so there are no steps. |

Node limits (not time) keep the strength the same on fast and slow devices. A thinking-time cap is available
(`maxTimeMs`) and can only make a slow device weaker.

**Maximum (chat 45).** It was left at 750 000 nodes when the limiter budgets rose, below the 2 500 000 of 3189. Measured on
six positions with the lite build: about depth 20 at 750 000 nodes (1.0 to 1.7 s), 24 to 28 at 2 500 000 (3.3 to 5.6 s,
still inside the 8 s thinking cap; a clock shortens it).

**Measured with the real Stockfish 19 lite (chat 43, Node harness over `chooseMove`; to repeat, drive `chooseMove` through any UCI process).**

- Stockfish's limiter chooses at depth 1 + skill level (level from the polynomial in `Skill`, `search.h`), but its move
  keeps getting better when the search runs on: at 1320 a search stopped at depth 1 had an average loss of 56 cp and 9% blunders
  (over 200 cp) against 25 cp and 1% with 20 000 nodes (depth about 9); at 2300 25 cp and 2.8% at depth 6 against 12 cp and 0% with
  134 000 nodes; at 1800 and 2800 the node budgets are saturated. So the limiter is searched with node budgets, not stopped at its
  pick depth (a first version of chat 43 did that and was reverted).
- The old budgets (20 000 to 750 000) were too small above about 3050: at 3100, 13 of 18 positions did not reach the pick depth (17),
  at 3189 17 of 18 (depth 19). Reaching depth 19 takes a median 2.0 million and at most 6.5 million nodes, 17 takes 1.2 million (up
  to 2.9 million), 14 (Elo 3000) 0.4 million (up to 1 million). The budget now rises to 2.5 million at 3190.
- (History, replaced in m5q: see "Measured behaviour below 1320" below.) The first sampler below 1320 ran backwards and had a cliff. Games against each other (24 to 70 each): 800 lost to 500 (2 of 20),
  1100 lost to 800 (6 of 20), 1320 beat 1319 20 to 0; average loss 112 cp (14% blunders) at 1319 against 21 cp (1%) at 1320.
- (History, replaced in m5q.) With the four anchors and the blend: 250 beat 100 (23 of 24), 500 beat 250 (24 of 24), 1000 beat 500 (28 of 40), 1100 beat 800
  (15 of 23), 1319 beat 1100 (8.5 of 13), 1320 against 1319 5 of 13 (no jump), 1400 against 1320 7 of 14. **800 against 500
  is even (35.5 of 70):** the two lowest bands of the blend are close together; the spacing below 1320 is compressed
  (about 110 to 150 points per 300 to 500 nominal).
- 1400 beat 1320 63% of 24 earlier and 1800 beat 1400 19 of 20 with the depth-limited first version; 2300 beat 1800 13 of 15 with the
  old budgets, and 1800 beat 1400 6 of 6 (the Elo labels above 1320 are the engine authors' calibration, whose spacing held
  within the noise of these small samples).

**What is verified and what is not.** Tests check that every level returns a legal move, that the maximum level
agrees with a deep reference search far more often than the weakest level, that the sampling maths is correct, and the plan
shapes (monotone budgets, blend chances rising to 1 at 1320).
The absolute Elo values are the engine authors' own calibration for 1320 to 3190 and an uncalibrated ordering below 1320. The ordering and spacing below 1320 were checked by games in m5q (below); a rating calibration against other sites was not done.

### Measured behaviour below 1320 (m5q)

Done after the owner reported that the levels below about 1300 did not feel like their labels. The first measurement of the
four-anchor model (m5p and earlier) confirmed it: **100 and 250 played alike (mean loss 298 and 309 cp, 43% of moves losing a
piece or more, the same as a uniformly random mover: 344 cp, 44%), and 500, 800 and 1100 played alike (121, 118 and 116 cp)**.
The blend of anchors only moved the average a little; most of the error was one fixed temperature that let a move that the
search had ranked as a lost piece through about half as often as the best one.

Method (`packages/engine/tests/manual/`, not part of `pnpm test`): 278 positions from games the engine played against itself
(limiter 1500, 5 000 nodes, a random sound opening), one move per level and position, loss measured against a 60 000 node
search (Stockfish 19 lite, Node). The reference search itself adds noise: a run of the same level twice differs by about
25 cp, so read the averages of two runs.

| Level            | Mean loss (cp) | Moves losing 250 cp or more | Moves losing 600 cp or more |
| ---------------- | -------------- | --------------------------- | --------------------------- |
| random mover     | 344            | 44 %                        | 21 %                        |
| 100              | about 297      | 42 %                        | 17 %                        |
| 250              | about 279      | 35 %                        | 15 %                        |
| 500              | about 208      | 28 %                        | 9 %                         |
| 800              | about 160      | 20 %                        | 5 %                         |
| 1100             | about 108      | 11 %                        | 2 %                         |
| 1319             | about 90       | 8 %                         | 2 %                         |
| 1320 (Stockfish) | about 90       | 8 %                         | 2 %                         |
| 1500             | 78             | 8 %                         | 1 %                         |
| 1800             | 58             | 4 %                         | 1 %                         |

Games (36 each, six openings, both colours, adjudicated by a reference search; `matches.manual.ts`): 250 beat 100 29.5 to
6.5, 500 beat 250 31 to 5, 800 beat 500 30 to 6, 1100 beat 800 26 to 10, 1319 beat 1100 25 to 11, 1319 beat 500 36 to 0, and
**1320 against 1319 scored 19 of 36 (no jump at the seam)**; 1500 beat 1320 26.5 to 9.5. A first version with the
strongest anchor at depth 5 lost to the engine's own 1320 by 10 to 2 in the other direction, even though its average loss
was equal: the anchors were therefore weakened until the seam was even in games, not only in loss.

Thinking time is not an issue: a mean of 1 to 6 ms and at most 32 ms per move at every level below 1320 (the limiter at 1320
takes about 24 ms). The scale is still an ordering with measured spacing, not a calibration against chess.com or Lichess
ratings; a person of a given rating makes different mistakes than a depth-limited engine with lapses does.

**Game review check** (`packages/analysis/tests/manual/review-check.manual.ts`, 24 bot games of levels 250 to 1319, quick
preset, 1 383 moves): of the 199 moves that lose 250 cp or more, 195 were rated mistake or blunder (140 of 140 in open
positions, with the mover between 10% and 90%; 55 of 59 in decided positions, where the win percentage hardly moves, so a
piece given away is rated by what it changes). A static "this move hangs a piece" test is wrong more often than the engine:
of 417 moves it flagged, the engine finds 107 that lose a piece or more. No fix was needed in the review.

### Measured behaviour below 500 (chat 13, superseded by the section above)

Eight middlegame and endgame positions, sixteen draws per level, loss measured against a 40-line search of 40 000 nodes (Stockfish 19 lite, Node). Small sample: use it for the ordering, not the numbers.

| Level | Mean loss | Moves losing 300 cp or more |
| ----- | --------- | --------------------------- |
| 100   | 299 cp    | 30 %                        |
| 250   | 220 cp    | 21 %                        |
| 375   | 187 cp    | 19 %                        |
| 500   | 62 cp     | 6 %                         |
| 800   | 91 cp     | 5 %                         |
| 1100  | 46 cp     | 1 %                         |

The step between 375 and 500 is the switch from the depth-limited draw to the node-limited one. The levels are engine-Elo labels, not chess.com ratings; chess.com's own bots start at 250.
