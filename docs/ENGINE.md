# Engine

Package: `@chezz/engine`. Stockfish 19 through the `stockfish` npm package (GPL-3.0). No custom engine.

## Layers

| File            | Role                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `types.ts`      | `Engine` interface, search request/result, `InfoLine`, options. Plain data only.                          |
| `uci.ts`        | Pure UCI parsing (`info`, `bestmove`, `option`) and command building (`position`, `go`).                  |
| `transport.ts`  | `UciTransport` (send a line, receive lines) and `WorkerTransport` for a browser Web Worker.               |
| `uci-engine.ts` | `UciEngine`: handshake, option clamping, one search at a time, stop/abort, failure and shutdown handling. |
| `strength.ts`   | `planStrength` (target rating to engine settings), `pickMove` (the human errors), `chooseMove`.           |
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

`planStrength(target)` turns a target rating into engine settings, and `chooseMove` plays it. The target is an approximate
rating that is meant to be comparable with chess.com and Lichess ratings (`docs/UI_COPY.md`): a level plays about like a person of
that rating. Since chat 49 (`m5u`) there is **one model for the whole scale** from 100 to just below 3200, and no use of
Stockfish's own `UCI_LimitStrength` / `UCI_Elo` limiter (its Elo is calibrated against engine rating lists, not against people, and
measured weaker than its label next to a depth-limited player). Level 3200 is the unlimited engine.

**The model.** Every move is searched with MultiPV (the candidate lines, `candidates`) to a fixed depth (`depth`, plies; a
fraction means "one ply deeper with that chance", so the average has no steps; Stockfish adds its capture search on top, so even
depth 1 does not leave a piece to a plain capture). Then the player makes two kinds of human error (`pickMove`):

- **Ordinary imprecision** (`lapseCp`, mean size in centipawns): a light-tailed (Weibull, shape 3) lapse. Only lines that lose no more
  than the lapse can be played, weighted by exp(-loss / (0.3 lapse + 10)). It makes the many small and middling inaccuracies of club
  play and almost never gives a piece away.
- **A slip** (`slip`, chance per move): a real oversight, with a lapse from an exponential distribution of mean 700 cp, so a hung piece
  or a missed capture can be played. Rarer the higher the level.

**Natural moves (chat 49, second half; `naturalness.ts`).** The first version of the scale chose at random among the lines inside
the lapse, and the owner's first test of the 500 level showed what that does: a king that walks out (Kd2, Ke3), rooks on a7 and h7,
edge pawns pushed in the first moves, a bishop shuffled Bh6, Bf8, Bg7, Bh6. People choose among natural moves and their mistakes are
natural-looking moves that happen to be bad. So each candidate also gets a prior from simple features of the move
(`humanPrior`, a log weight added to the choice, scaled by `natural` = min(1, lapse / 100), so it fades out by 2800): development of
a knight or bishop (+1.3 / +1.0, a knight to the edge file -0.7), castling (+1.6), a centre pawn from its start square (+1.3), a capture
(+0.9, +0.5 when it takes something worth more, +0.5 for a recapture), a check (+0.5), a little centralisation; against it an edge pawn in
the opening (-1.3, -0.3 later), a king walk (-2.2, not in the endgame or in check), an early rook move (-1.1) or queen move (-1.0), a
piece that moves again right after it moved while minor pieces are still at home (-1.6, with a straight undo -2.0 more), a minor piece
back to its first rank (-0.8). It needs the game so far (`position.moves`), which the app passes. Aimless moves of the 500 level in
the first 12 moves, bot against itself (`playthrough.manual.ts`, 8 games): shuffles 18.8 % of moves before, 4.2 % after; edge pawn
pushes in the first 8 moves 12 % before, 2.6 % after; king walks 4.2 % before, none after. The games now read like a club beginner's:
development, castling, trades and the odd silly move, instead of a king out on e3.

Node limits are not used below the top: a depth limit gives every candidate its turn and keeps the strength independent of the
device. A thinking-time cap (`maxTimeMs`) can only make a slow device weaker. The top level searches a fixed node budget
(`TOP_NODES` = 2 500 000, about depth 24 to 28, 3 to 6 s with the lite network; the Full network is used when it is downloaded).

| Rating | Depth                   | Lapse (cp) | Slip   | Lines |
| ------ | ----------------------- | ---------- | ------ | ----- |
| 100    | 1                       | 700        | 24 %   | 40    |
| 250    | 1                       | 520        | 14 %   | 36    |
| 500    | 1.05                    | 320        | 5.6 %  | 26    |
| 800    | 1.3                     | 270        | 5 %    | 22    |
| 1100   | 1.9                     | 230        | 3 %    | 15    |
| 1400   | 3.1                     | 170        | 1.6 %  | 12    |
| 1800   | 4.9                     | 114        | 1 %    | 10    |
| 2300   | 8.3                     | 70         | 0.45 % | 6     |
| 2800   | 11.5                    | 32         | 0.18 % | 4     |
| 3000   | 17                      | 8          | 0      | 2     |
| 3200   | unlimited (2.5 M nodes) | 0          | 0      | 1     |

Between two rows depth and lines are interpolated linearly, lapse and slip on a log scale (`ANCHORS` in `strength.ts`).

### The human scale (chat 49): how the levels were fitted and checked

The labels cannot be exact: there is no official mapping between engines and ratings, chess.com and Lichess differ from each other
(Lichess runs a few hundred points higher at club level), and a person plays far more unevenly than a program. The scale is
fitted with four independent checks. The tools are in `packages/engine/tests/manual/` (not part of `pnpm test`).

1. **Neighbouring levels, by games** (`matches.manual.ts`, 24 to 36 games per pair from six openings and both colours, adjudicated by
   a reference search; our side is given the game so far, as in the app). A level N points above another should score as the rating
   formula predicts (300 points: 85 %). Measured on the final scale: 250 beat 100 about 72 % (label gap 150), 500 beat 250 about 89 %,
   800 beat 500 81 %, 1100 beat 800 76 %, 1400 beat 1100 75 %, 1800 beat 1400 89 %, 2300 beat 1800 24 of 24. The spacing is within the
   noise of the label gaps (at 36 games one standard error is about 0.07, or 55 rating points).
2. **Lichess's own computer levels** (`lichess.manual.ts`). Lichess plays "Stockfish level 1 to 8" with a skill level, a depth cap and
   a move time per level (skill 3, 7, 11, 16, 20 at depth 5, 5, 8, 13, 22 for levels 4 to 8 in fishnet; levels 1 to 3 use negative skill
   levels and the same depth 5). These are the only computer opponents whose strength was set by games against people; community
   and tested estimates put level 3 near a chess.com 1100, level 4 near 1500, level 5 near 1700, level 6 near 2100 and level 7 near 2800
   (a blog test against the chess.com bots, 2023; Lichess's own forum gives Lichess ratings about 300 higher). The levels were rebuilt
   with the real engine (levels 1 to 3 with Stockfish's own weak-play rule over four lines at depth 5; Stockfish picks at depth 1 plus
   the skill level, so a plain skill 0 would play one-ply moves). Scores of our level against the rebuilt one: 1100 against level 3
   16 of 24 (0.67), 1400 against level 4 11 of 24 (0.46), 1800 against level 5 11.5 of 24 (0.48), 2300 against level 6 16.5 of 24
   (0.69); 800 scored 0.5 against level 3 and 500 about 0.33 (earlier anchors, close to the final ones). That puts 1100 a little above
   level 3, 1400 and 1800 within 20 points of levels 4 and 5, and 2300 about 150 above level 6, all within the spread of those estimates.
   Two earlier versions of the scale beat the Lichess levels 11 of 12 at 1400 and 1800: they were about 400 points too strong, which is
   how the depths of the middle levels were lowered. The natural-move prior made every level a little stronger at the same noise (it
   develops and takes what a random pick would not), so the depths were lowered once more after it was added.

3. **The size and frequency of mistakes** (`profile.manual.ts`): every legal move of 276 positions from games between engines is
   scored once by a depth 11 search (`/tmp/reftable.json`), the level's own search lines are kept, and the level's choice is drawn 400
   times per position, so the shares have no sampling noise (the position sample still gives about 1 point at 5 %).

   | Rating | Mean loss (cp) | Moves losing 50 cp or more | 100 cp or more | 250 cp or more | 600 cp or more |
   | ------ | -------------- | -------------------------- | -------------- | -------------- | -------------- |
   | 100    | 184            | 65 %                       | 50 %           | 26 %           | 6.7 %          |
   | 250    | 159            | 62 %                       | 46 %           | 22 %           | 4.6 %          |
   | 500    | 121            | 55 %                       | 38 %           | 15 %           | 2.2 %          |
   | 800    | 106            | 51 %                       | 34 %           | 12.5 %         | 1.8 %          |
   | 1100   | 84             | 45 %                       | 27 %           | 8.8 %          | 1.0 %          |
   | 1400   | 64             | 38 %                       | 22 %           | 5.3 %          | 0.3 %          |
   | 1800   | 50             | 29 %                       | 14.5 %         | 4.7 %          | 0.2 %          |
   | 2300   | 36             | 21 %                       | 9.6 %          | 2.9 %          | 0.1 %          |

   Before this chat the 500 level lost 250 cp or more on 27 % of its moves and 600 cp or more on 8 % (mean 208 cp), and 800 and 1100
   on 18 % and 15 %: now 15 %, 12.5 % and 9 %, and a queen-sized loss at 500 is rare (2.2 %). The mean loss follows the usual
   average-centipawn-loss figures of players of the rating (about 120 at 500 down to about 50 at 1800). The share of 250 cp losses
   is higher at the bottom than the figures some studies publish (3 to 8 % under 800), because those studies count a blunder
   differently; with a one-move capture missed as often as club players at these ratings miss it, the level could not be made weaker
   in games without it.

4. **The floor of plain search** (`DEPTHS=1,2,3,...` in `profile.manual.ts`): a depth-limited search without any lapse already loses 250 cp
   or more on 9 % of moves at depth 1, 7 % at 2, 5 % at 3 to 4, 3.6 % at 5 and 1.4 % at 6 or more. This is why the lowest levels
   search 1 ply and why the share of big losses is flat from 1100 to 1800 (as in the published figures for players of 1000 to 2000).

Not measured: games against people; the top levels against Lichess level 7 and 2800 against 3000 and 3200 are too slow on one core
(2800 beat 2300 12 of 12 with the earlier anchors, as a 500-point gap predicts about 95 %; the search at 2800 is depth 12, at 3000 depth 17 and at 3200 about
depth 24 to 28, so the order holds by construction). Level 100 and 250 are below any
Lichess computer level that can be rebuilt; they are placed by the ladder (point 1).

**Game review.** The review (`packages/analysis`) rates moves by win-probability loss and was checked in m5q on 24 bot games; the
levels changed since, the review did not.
