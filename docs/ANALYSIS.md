# Analysis (`@chezz/analysis`)

DOM-free. Depends on `@chezz/core` (positions, SAN) and `@chezz/engine` (the `Engine` interface and `EnginePool`).
The package never starts an engine itself: the caller passes an `Engine` (live analysis) or an `EnginePool` (review).

## Conventions

- **Every score is from White's point of view.** UCI reports the side to move's view; `analyzePosition` converts once, at the
  boundary (`toWhite`). Mate values follow: positive means White mates. Anything stored or cached is already in this form.
- **`EvalPoint`** carries one evaluation in three forms: the raw `score`, `winPercent` (White's expected score, 0 to 100) and `cp`
  (centipawns, clamped to ±1000, mates mapped to large bounded values). Use `winPercentFor(point, side)` / `centipawnsFor` for a side's view.
- Everything returned is plain data (no classes, no functions): safe to cache, to store in IndexedDB and to send across a worker boundary.

## Live analysis

`analyzePosition(engine, { fen, multiPv, limits, showWdl, onUpdate, signal })`

- Sets the number of lines, searches, and calls `onUpdate` with a snapshot (`lines` sorted by rank, `depth` of line 1) whenever the engine reports.
  It does not throttle: the UI should (for example once per animation frame).
- Aborting stops the search and still resolves, with `stopped: true` and the best lines found. `{ infinite: true }` runs until aborted.
- The engine is used exclusively: a search still running on it is stopped first, so a new analysis can always follow the old one.
- Bound lines (a search window failing high or low) are not shown while an exact line for that rank exists.
- A position without legal moves gives no lines and `bestMove: null`.
- `pvMoves(fen, pv, limit)` gives each move of a line as `{ uci, san, label }` (label `12.` for White, `12…` for the first Black move, otherwise empty), which the UI uses for clickable lines. `pvToSan` and `formatPv` (`12. Nf3 Nc6`, or `12… Nc6`) build on it.

## Game review

`reviewLine(pool, positions, options)` where `positions` come from `lineFromGame(game, endNode?)` (start position first, then one entry per
move with `uci` and `san`; a variation is reviewed by passing its last node).

1. **Positions.** Repeated positions (same placement, side, castling and en passant square) are evaluated once. Positions where the game is over
   (checkmate, stalemate, dead position) are rated directly. Positions found in the cache need no engine. If nothing is left to search, no engine is started.
2. **Search.** The rest run through `pool.map` at `limits` (default `REVIEW_PRESETS.standard`, a node count) with `multiPv` lines (default 2).
   Node limits make a review independent of the device; Stockfish's hash makes it reproducible only up to small search noise.
3. **Moves.** For the move between positions `i - 1` and `i`:
   - `winLoss` = mover's win percentage in the position before (engine's first line) minus after (engine's first line there), never below 0.
     If the move is the engine's first choice, the loss is 0 (this keeps independent searches from rating a best move as a slip).
   - `cpLoss` is the same in centipawns (bounded), for ACPL.
   - `accuracy` = `moveAccuracy(winLoss)`, an exponential curve from 100 (no loss) towards 0.
4. **Classes** (`classifyMove`, thresholds in `DEFAULT_THRESHOLDS`). Limits are win-percentage points given away. The rules are
   checked from top to bottom and the first match wins. They follow the open-source Chesskit classifier; `miss` is CheZZ's own.

   | Class        | Rule                                                                                                                                                                                                                           |
   | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `forced`     | The mover had exactly one legal move. Left out of accuracy and ACPL.                                                                                                                                                           |
   | `book`       | The position after the move is a named opening position (`openings.ts`) and the loss is at most 5.                                                                                                                             |
   | `brilliant`  | A piece sacrifice that loses at most 2, leaves the mover at 50 % or more, and was not needed to win (the best other move gave at most 97 %).                                                                                   |
   | `great`      | The same conditions without a sacrifice, not a simple recapture, and the move either turns a worse position into a better one (a gain above 10) or beats the best other move by more than 10.                                  |
   | `best`       | The engine's first choice.                                                                                                                                                                                                     |
   | `miss`       | A forced mate in 5 or fewer is let go while the mover stays at 50 % or more; or the loss is above 10 right after the opponent gave away more than 10, and the mover is no more than 5 points worse off than before that error. |
   | `blunder`    | Loss above 20.                                                                                                                                                                                                                 |
   | `mistake`    | Loss above 10.                                                                                                                                                                                                                 |
   | `inaccuracy` | Loss above 5.                                                                                                                                                                                                                  |
   | `good`       | Loss above 2.                                                                                                                                                                                                                  |
   | `excellent`  | Loss of 2 or less.                                                                                                                                                                                                             |

   Delivering checkmate is never `brilliant` or `great`. The four limits (2, 5, 10, 20) are sliders in Settings, Engine
   (`AnalysisSettings.ratings`); changing them also moves the `book` and `miss` limits built on them. `rerate(review, thresholds)`
   rates a finished review again from its stored evaluations, with no search.

5. **Summary** per side: `moves`, `counts` per class, `accuracy` and `acpl`. The review table lists ten ratings and counts
   forced moves under Best.
   - Game accuracy is the mean of the volatility-weighted mean and the harmonic mean of the move accuracies. Each move is weighted by the spread of the
     win percentage over a short window starting at the move (bounded 0.5 to 12), so sharp phases count more than calm ones; the harmonic mean makes a few bad moves
     count for more than a plain average would. This is the same family of method as Lichess's published accuracy description, written independently; numbers will
     not match another site exactly.
   - ACPL is the mean `cpLoss`. Both are `null` for a side with no countable move.

`options.onProgress(done, total)` and `options.onPosition(index, eval)` let the UI fill an evaluation graph while the review runs. Aborting rejects.
`options.cache = { store, engineId }` keeps every finished position as it completes.

### Presets and cost

Measured with Stockfish 19 lite single-thread in Node on one sandbox core (about 600 k nodes per second, 2 lines):

| Preset     | Nodes per position | Time per position | 80-position game on 3 engines |
| ---------- | ------------------ | ----------------- | ----------------------------- |
| `quick`    | 100 000            | 0.2 s             | about 5 s                     |
| `standard` | 400 000            | 0.65 s            | about 17 s                    |
| `deep`     | 1 500 000          | 2.5 s             | about 66 s                    |

Browser WebAssembly is usually somewhat slower than native Node and phones are much slower, so the UI should show progress and let a review run in the background.
Re-check these numbers on real devices in M5.

### Failure and resume

If an engine fails, the review rejects with that error. Positions that finished are already in the cache, so running the review again continues where it stopped.

## Cache

`EvalCache` is `get(key)` / `set(key, value)` over `PositionEval` (plain data). `evalCacheKey` combines engine id, line count, limits and the first four FEN fields;
a different engine, line count or effort never reuses an entry. `MemoryEvalCache` is a least-recently-used cache for one session and for tests. The IndexedDB cache arrives with the game library (M4)
and implements the same interface.

## Testing

- Unit tests use `MaterialEngine` (`src/testing/material-engine.ts`): a deterministic stand-in that rates moves by material after two plies and recognises mate in one,
  so review logic (best move, blunder, great, forced, repeated positions, cache, resume, abort, progress) is tested without Stockfish.
- `tests/stockfish.test.ts` runs the same code against the real Stockfish 19 (child process through `@chezz/engine/testing/node-transport`): White-point-of-view mate scores,
  streaming and abort, a full review of a short game, and a review served entirely from the cache.

## In the app

`apps/web/src/features/analysis/review.ts` (`ReviewController`, owned by the `AnalysisSession` as `session.review`) wraps `reviewLine`:

- `start(effort, from?)` reviews the line that holds `from` (default: the cursor), from the start position to the end of that line. It creates the pool for the run
  (`createReviewPool`), disposes it afterwards, and reports `idle | running | done | failed`. Starting again while a review runs cancels the first.
- Everything shown is a signal: `status`, `progress`, `error` (`unavailable` or `engine`), `review`, `partial` (evaluations so far, flushed once per animation frame), `nodes`.
- `moveFor(node)` returns the rating of the move that led to a node; `evalAt(node)` the evaluation of a position (also while running); `mistakeFrom(node, ±1)` the nearest mistake or blunder.
- The session pauses live analysis through `suspended` while a review runs, draws the rating mark on the last move's square (`badge`), and `showBestMove()` adds the engine's choice as a variation.
- Each session has one `MemoryEvalCache`, so a failed, cancelled or repeated review only searches what is missing.

## Not here yet

The brilliant class, and evaluation comments in exported PGN (move signs are written).
