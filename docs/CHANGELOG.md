# Changelog

## m7e (2027-01-01)

- Cactus lines match the bishop; its stray line is gone; the Crescent preview is bolder.
- TypeScript 7.1.2, Playwright 1.66.1, pnpm 12.30.1 (also in the Dockerfile); deployment and UI docs brought up to date.

## m7c (2026-12-30)

- Custom piece colors (save and delete), a Sand & forest preset, Pieces tab first, new set and board order.
- Smaller pawns in five sets, finer Cactus edges, darker Swim green, aligned Deco knight. American spelling.

## m7b (2026-12-30)

- Origami, Deco and Stencil piece sets; Crescent redrawn as line art. Plum, Olive, Mocha and Crescent boards.

## m7a (2026-12-30)

- Crescent piece set and a Cream & charcoal piece color preset.

## m6z (2026-12-30)

- Security: lint and build tooling moved to fixed releases; `pnpm audit` reports nothing. The app itself is unchanged.
- Docs: the rating rules in ANALYSIS.md match the code.

## m6y (2026-12-29)

- Settings: Board and Pieces tabs replace Board and Colors.
- Dusk board added. Review table and move-list marks resized and aligned.

## m6x (2026-12-29)

- Boards: Eucalyptus, Navy, Graphite and Burgundy added, Ice removed. Appearance lists four per row.
- Review: new summary table and rating icons; the Miss rating; a mark on the board for every rated move.
- Board editor: any named opening can be set up.
- Settings shows the version without the build date.

## CheZZ-m6w (2026-12-29)

- Regal, Heraldic, Alien and the Cactus bishop are now vector drawings (SVG paths), traced from the owner's pictures and
  approved by him. The Alien pawn now passes the drawing-area check.
- New Hue, Brightness and Contrast sliders for the custom board.
- `CheZZ.html` is smaller: its Stockfish engine is stored compressed.
- New tagline: "Play, analyse and review chess, even offline." Vite 8.4.4.

## CheZZ-m6v (2026-12-28)

- Screenshot import reads every built-in set, Regal, Heraldic and Swim included: a board is first compared with color
  thumbnails of each set (`packages/vision/src/templates.ts`); other boards are read by outline as before.
- Screenshot import no longer misses a wide piece that reaches the edge of its square.

## CheZZ-m6u (2026-12-28)

- Updated Stockfish 19.0.2, Vite 8.4.3, pnpm 12.29.0, ESLint 10.17.0, Prettier 3.10.3, typescript-eslint 8.76.0, Playwright 1.66.0, @preact/signals 2.12.0, @types/node 26.6.12.
- Screenshot import: the model also samples CheZZ's pieces as they appear on a board; Duck reads correctly again.
  Regal, Heraldic and Swim are still misread (marked as expected failures).
- Faster first load: the Regal, Heraldic, Alien and Cactus bishop pictures are fetched on demand. The main app file
  went from 2.2 MB (1.28 MB compressed) to 1.07 MB (0.44 MB compressed).
- Phone settings: piece set tiles are all the same height again.
- `docs/ENGINE.md` describes the Maia-3 opponent.
- No piece art changed. m6k–m6t are recorded in `progress.md`.

## CheZZ-m6t to m6k (chats 53-59)

- m6t: the owner's piece set order; the picker shows four per row.
- m6s: picture sets recolored to the game colors; Swim shorts, Duck king and rook, larger Cactus rook and bishop.
- m6r: Regal, Heraldic, Alien and the Cactus bishop use the owner's pictures.
- m6q: added Regal, Heraldic and Alien; fixes to Emblem, Duck, Cactus, Formal and Swim.
- m6p: redrawn pieces in Emblem, Duck, Cactus and Swim.
- m6o: removed Modern, Geometric and Crystal; Casual became Swim; more Duck, Beach, Cactus and Ornate work.
- m6n, m6m: Casual and Ornate pieces traced from the owner's images.
- m6l: added Casual, redrew Ornate, adjusted 3D.
- m6k: redrew Cactus and revised three other sets.

## CheZZ-m6j

- New piece sets: Duck, Beach, Cactus, Ghost and Formal. 3D redrawn with a top-down view.

## CheZZ-m6g

- New piece set: Eyes (Maurizio Monge, MIT). Pixel rook and pawn enlarged.

## CheZZ-m6f

- Three new piece sets: Ornate, Pixel and 3D.

## m6e (2026-12-26)

- The opponent model is no longer fed ratings below 600, the lowest it was trained on. Levels under about 340 use 600
  with a temperature up to 1.2: same measured strength, closer to what weak players play.

## m6d (2026-12-26)

- A review keeps running while the browser tab is hidden.
- Move ratings rebuilt on Chesskit’s classifier (AGPL-3.0). “Miss” and the lost-material override are gone; a named opening
  move that gives away more than 5 points is rated on its loss; a mating move is never “great”.
- One level scale, tournament Elo, replaces the two site scales; stored settings and saved games keep their strength.

## m6c (2026-12-25)

- Review: a new Move ratings choice (Settings, Engine): Chess.com or Lichess. Lichess follows lila’s `Advice.scala` (only
  inaccuracy, mistake, blunder). Chess.com uses the published cut-offs (blunder from 20 points, with or without lost material).
- Lost material no longer overrides the cut-offs in a decided position. Brilliant (a sound piece sacrifice) added.
- Mark colors follow each site; symbols are white. The artwork is our own.

## m5u-p (2026-12-23)

- A move that gives away 15 or more win-percentage points is now a blunder (was 20; 15 is Lichess’s cut-off), so
  hanging a piece in a better position is no longer only a mistake.
- Review marks: an open book for book moves, a thumbs-up for excellent, a tick for good, an arrow for forced moves.

## m5u-o (2026-12-23)

- The library remembers its source, result and review filters and its order between visits (not the search words).
- Opening a library that holds games asks the browser to keep them when the device runs short of space
  (`navigator.storage.persist()`; Firefox shows a permission prompt).

## m5u (2026-12-19, revised 2026-12-20)

- **Engine levels rebuilt to match people.** One model now runs the whole scale from 100 to just below 3200: a depth-limited search
  that ranks several candidate lines, plus two kinds of human error (light-tailed ordinary imprecision and a rare real oversight).
  Stockfish's own `UCI_Elo` limiter is no longer used (its Elo is an engine-list calibration and played weaker than its label).
  Fitted by games between neighbouring levels, against Lichess's own computer levels rebuilt with the real engine, and against the size
  and frequency of mistakes: the 500 level now loses 250 cp or more on 17 % of its moves (it was 27 %) and a queen-sized loss on
  2.5 % (it was 8 %); 1400, 1800 and 2300 score about 0.4, 0.56 and 0.8 against Lichess levels 4, 5 and 6. Numbers, method and the
  manual tools: `docs/ENGINE.md`, "The human scale".
- **Strength is now shown as an approximate rating comparable with chess.com and Lichess** ("≈ 1400 Elo") instead of "engine Elo"
  (new game dialog, tooltip, `docs/UI_COPY.md`). Saved games and settings keep their numbers.
- **Emblem piece set redrawn.** The first version (heads straight on a slim stand) looked rough: a sack under the queen's crown, a
  bell for the king, a cloud-like mane. Now a stepped foot and a short collar and trumpet neck under every piece, tapering tower with
  a flared battlement, slim ogive mitre with a rising slit, five-point coronet over a cup, a domed crown with two arches under
  the cross, and a horse head with two ears and a smooth mane. Heights rise in the usual order. Details: `docs/PIECE_SETS.md`.
- **Second half of m5u (owner's tests):** (1) the first version of the scale played aimless moves at the low levels (king walks,
  rooks on the edge, shuffled bishops): the weak levels now choose among natural moves (`naturalness.ts`: development, castling,
  centre pawns, captures, checks; no edge pawns, king walks or shuffles) and their mistakes look like a person's; the levels were
  re-fitted (`docs/ENGINE.md`). The engine is still Stockfish. (2) **Emblem redrawn** (four times in all, last from the owner's chess.com and Lichess screenshots: chess.com-style queen, bishop and knight, a Lichess-style king, a rook with a curved waist; king and queen as tall as in the other sets): each piece is only its own emblem on one thin base, with no stand, collar or neck; soft
  and rounded (crown of pearls, three-lobed crown, straight tower, pointed arch with a centred slit, thick-necked knight); five tall
  pieces at one height and the pawn smaller. (3) **Bishop and
  pawn told apart in the other sets:** the pawn is smaller and the bishop slimmer in Classic, Modern, Outline and Geometric (`scaleArt`),
  and their kings are lowered to the queen's height so they no longer touch the edge of the square (`matchTop`).
  (4) **Board colors:** new default **Sage** (light #b7c4a8 and dark #6f8f68, the colors of the sample sheets the owner liked; he asked for exactly those after a lighter version); the old Green takes Walnut's place in the list; Walnut
  removed (a saved Walnut board becomes Brown). The picture-import model was rebuilt for the new art.
- **Fourth round (`CheZZ-m5u-d`):** the bishop's head in Classic and Emblem has a real cut through it (a second subpath makes a
  hole; the renderer now fills with the even-odd rule), and the Classic bishop is fatter. Emblem: lower base so the pieces are bigger, a
  rounder queen on a smaller base, a knight without the hump, king lines inside the shape, a pawn as tall as in the other sets.
  A cut for the Symmetric bishop was only sent as a preview. Board themes Purple, Midnight, Rose and Sand are replaced by the muted
  Mauve, Teal, Clay and Stone; the custom board starts black and white (saved old values are moved). The color fields open an
  in-app picker that starts on HEX, with HEX, RGB and HSL tabs (`ui/ColorField.tsx`), instead of the browser's color dialog.
- Unit tests of the strength model rewritten (19); exports `ENGINE_ELO`, `TOP_LIMITER_NODES` and `limiterNodes` removed, `SCALE`,
  `TOP_NODES` and `ScalePoint` added.

## m5t (2026-12-19)

- **Emblem piece set replaces Figurine.** The owner found the extra sets too alike (same stem and foot, only the head differs). In
  Emblem each piece is only its emblem on a slim stand (ball pawn, tower with a door, horse head, mitre, coronet, crowned cross), so
  the silhouettes differ as much as the pieces do. The picture import reads it (model rebuilt). Details: `docs/PIECE_SETS.md`.
- The owner wants every engine level to play like a person of that rating in online games, still on Stockfish (decision pending on
  the scale rebuild, see `docs/ENGINE.md`, "Findings of chat 48").

## m5s (2026-12-19)

- **Settings, Board:** every piece-set tile now has the same size. The Symmetric tile carried an extra line ("Identical from both
  sides") that made its row taller; the line, its string and its CSS are gone (the New game dialog's face-to-face option still says
  what Symmetric is for). New browser test: `settings: every piece set tile has the same size` (desktop and phone).
- **Figurine piece set** added (turned, baluster-stem figures on one rounded foot; sheet shown to the owner, waits for his OK).
  The picture import reads it (model rebuilt, `own-sets.test.ts` lists it). Details: `docs/PIECE_SETS.md`.
- `PIECES_ONLY=<id>[,<id>]` draws only those sets on the review sheet.
- `preact` 11.3.0 adopted (it turned 14 days old on 2026-12-19).
- **Engine levels measured again after the owner's complaint (no change to the levels yet):** the 500 level loses 250 cp or more
  on about 27% of its moves, published figures for real players under 600 are 1 to 4 blunders per 100 moves. Method, numbers and the
  plan are in `docs/ENGINE.md`, "Findings of chat 48".

## m5r (2026-12-18)

- **Outline piece set** added (slim line-art pieces with engraved details); it appears in Settings, Board and in the top-bar
  piece menu, and the picture import reads boards drawn with it. Details: `docs/PIECE_SETS.md`.
- The capture browser test now reports, when it fails, whether the board showed the plain fade instead of the capture effect (it
  failed once on its first attempt in two CI runs and passed on the retry; not reproduced in 12 runs with the CPU busy).
- CI checked: the run of 2026-12-18 passed (4 min 10 s, 71 browser tests in four shards); no change to the workflow.

## m5q (2026-12-18)

- **Levels below 1320 rebuilt.** Measured first: 100 and 250 played like a random mover, and 500, 800 and 1100 played alike.
  Now one continuous scale: candidate moves are ranked with a search whose depth grows with the level (1 to 4 plies), and
  every move has an attention lapse whose size shrinks smoothly with the level. Each level beats the one below it in games
  (25 to 36 of 36 wins), and the seam at 1320 is even (19 of 36). Details and numbers: `docs/ENGINE.md`, "Measured behaviour below 1320".
- Game review checked on 24 bot games: 195 of the 199 moves that lose 250 cp or more were rated mistake or blunder. No change.
- `strength.test.ts` rewritten for the new model (17 tests). Manual tools for calibration, games, thinking time and the review
  check added under `packages/*/tests/manual/` (not run by `pnpm test`).

## m5p (2026-12-17)

- Fixed: a just-played game could be lost by reloading at once.
- Install dialog redesigned; shown in every browser outside the installed app.

## m5o (2026-12-17): install help, fixes from the first CI run

- Safari and Firefox (where they can install) show the steps behind the Install button, which can be hidden.
- Fixed: a key pressed right after a game loaded could be ignored on a slow device.
- Fixed: an uncaught error when one screen change interrupted another.
- Fixed: with a wide system font, a game button label ran to its edge and the analysis board scrolled sideways at 400% zoom.

## m5n (2026-12-16): install button, Cloudflare Workers

- Added an Install button to the top bar, shown when the browser offers installation.
- Added `wrangler.jsonc` for Cloudflare Workers.
- Cloudflare no longer sends one-year cache headers: Workers applied them to "not found" answers too.
- Tooltips are now a polite live region (accessibility audit).
- Dependabot waits 14 days and skips TypeScript majors; CI lists failed browser tests on the run page.

## m5m (2026-12-16): Docker without a domain

- Fixed: the HTTP-only Compose command failed with "CHEZZ_DOMAIN is missing". Caddy now checks it when it starts.
- DEPLOY: `PNPM_VERSION` for Cloudflare Pages, `ENABLE_EXPERIMENTAL_COREPACK` for Vercel.

## m5l (2026-12-16): deployment checks

- Fixed: on Cloudflare Pages a missing asset or engine chunk returned the app page, cached for one year. Added `404.html`.
- Fixed: CI ran the browser tests without `CheZZ.html`, so the single-file tests were skipped.
- `@playwright/test` 1.65.2.

## CheZZ-m5k: documentation review, focus and zoom checks, release candidate 1.0.0

- **Version 1.0.0** in the root and web `package.json` (not tagged). Settings now reads "CheZZ 1.0.0 · built <date>"; the number comes
  from `apps/web/package.json` (it showed the milestone label "M5-1").
- **Fixed (engine download):** the strong-engine chunks were named after the Stockfish major version (`stockfish-19.wasm.001`) but
  cached for a year as immutable. A later Stockfish patch release under the same names would have left returning visitors with
  stale chunks that fail the checksum on every retry. The names now carry the first 10 hex digits of the WASM's SHA-256
  (`stockfish-19.<hash>.wasm.001`). `size-guard` checks every chunk against `engine-packs.json` (name, size, SHA-256).
- **Fixed (nginx):** a 404 under `/assets/` or `/engine-pack/` carried the one-year `immutable` header, so a chunk requested during
  a redeploy could stay "missing" in a browser for a year. The header is now added to successful responses only.
- **Fixed (dialogs):** Tab could land on a control hidden under the dialog's sticky button bar (the time chips of New game). The
  dialog measures the bar and reserves its height as `scroll-padding-bottom`. Closing a dialog now returns the focus to the
  control that opened it (it was lost).
- **New spec `focus-zoom` (6 tests), replacing the checks that were done by hand:** Tab goes round every screen and dialog (no trap,
  every stop on screen and not covered, a visible focus indicator, the focus stays inside a dialog, no positive tabindex);
  Escape closes a dialog or menu and returns the focus; at 200% and 400% page zoom (a 640 x 400 and a 320 x 200 CSS pixel window)
  there is no sideways scrolling and every control can be scrolled fully on screen. The Tab order of each screen is printed.
- **Lint:** the package boundaries now match the real graph: `core`, `engine`, `pieces` and `protocol` use no other CheZZ package,
  `analysis` uses core and engine, `vision` uses pieces.
- **Docs:** README, CONTRIBUTING, ARCHITECTURE (dependency graph, vision, protocol, current web layout) and DEPLOY (measured sizes,
  host limits checked on 2026-12-15, what is validated, a checklist for the first deployment) rewritten against the current app;
  ENGINE (chunk names) and IMPORT (photos of boards are not planned) corrected.
- **Validated here:** nginx (`nginx -t` and live requests, nginx 1.24) and Caddy (`caddy validate`, 2.11.9). The Docker image cannot
  be built in the sandbox.
- Linux Chromium: `pnpm verify` passes and all 69 browser tests pass (63 and the 6 new ones), with the full engine and the
  single-file build present.

## CheZZ-m5j: two timing races in the browser tests

- No change to the app. The owner's Windows run of m5i: 61 of 63 passed; the two failures were timing races in the tests.
- `openPgn` pressed End while the Open dialog was still closing, and keys are ignored while a dialog is open (analysis, phone).
  It now waits until the dialog is gone and checks that a move is current. Reproduced with the CPU slowed 6 and 10 times.
- The tooltip check of `single-file` now rests the pointer on the control again (up to three times) if the first hover was
  cancelled; a scroll event in the 350 ms before the tooltip appears cancels it. Not reproduced here; a repeat is printed as
  `tooltip "…": shown on hover attempt N`.

## CheZZ-m5i: video export waits for the pieces

- **Fixed:** the clip buttons could be pressed before the pieces were prepared. The clip was then a blank file of about a hundred
  bytes, saved without a message. This is what failed on the first run of `export-video` and passed on the second (a slow first
  start). The play, step and download buttons now stay disabled until the pieces are ready, with the line "Preparing the pieces…";
  if preparing fails the dialog says so and offers "Try again".
- New spec: the clip test runs again with the pieces delayed by two seconds. The fixed 600 ms wait in the old spec is gone.
  The clip test also passes with the CPU slowed 4 and 6 times.
- Lighthouse (Chromium, simulated phone): Accessibility 100, Best practices 100, SEO 100, Performance 86 to 91 (desktop 100).
  Added `robots.txt` (SEO was 90) and inlined the logo, so the first paint needs no second request.
- `globals` 17.14.0 to 17.15.0 (14 days old today).

## CheZZ-m5h: all browser checks run from `pnpm e2e`

- The last nine Python scripts are now specs and were removed: video export, see-through buttons, the single-file
  build, the full engine (download, use, naming, start-up, service worker) and the accessibility audit.
- The specs that need the engine files or `CheZZ.html` are skipped with the reason when those are missing.
- `axe-core` added as a development dependency. No change to the app.

## CheZZ-m5g

- Browser tests: nine more Python checks replaced by specs (board marks, capture effect, board editor, board colors,
  piece colors and presets, sound and vibration, dialogs, phone Back button and heat notice, shrinking).
- Passing tests no longer list red steps: retries are no longer written with `toPass` around an assertion.
- **Fixed:** pressing Back the instant a list, a dialog or the analysis board appeared could leave the app, because its
  history entry was added one frame late. It is now added in the same frame (found by the new phone spec).

## CheZZ-m5f

- Browser tests: eleven old Python checks replaced by specs in `e2e/` (play, two players, promotion, keyboard, analysis,
  review, learn from mistakes, library, library reviews, Settings). Every spec also fails on an uncaught app error.
- **Fixed:** an arrow key pressed the instant a game opened went to the previous game (the key listener is now a layout
  effect). The library test presses it at that instant.

## CheZZ-m5d

- Browser tests use the installed Edge on Windows. Photo import of real boards removed from the plan.

## CheZZ-m5c

- Layout test at 320, 178 and 80 px; browser tests run in CI; the update test removes its temporary files.

## CheZZ-m5b

- Playwright tests (`pnpm e2e`): engine reply, offline play, update notice.

## CheZZ-m5a

- The update notice stays until used or dismissed with "Later"; other messages no longer replace it.
- An open or installed app checks for new releases on reconnect, on return and hourly.

## M5-1 (chat 46)

- Removed: Settings, About CheZZ. The licence and the credits still travel with the app: `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` are served beside `index.html`, and `CheZZ.html` starts with the licence as a comment.
- New: the board can be played from the keyboard. Tab reaches it (a mouse or finger never gives it the focus, so the arrow keys keep stepping through the game); the arrow keys move a ringed square, Enter or Space picks a piece up and puts it down, Escape puts it back. The promotion picker is walked with the up and down arrows and hands the focus back to the board.
- New: a screen reader hears each move ("White pawn, b7 takes rook on a8, promotes to rook, check", "Black castles queenside"), the square the cursor is on, and "Not a legal move".
- Accessibility audit (axe-core, every screen and dialog, phone and desktop): the app has a level-one heading (the brand name) and the section titles are level two; the appearance pop-over is a group of buttons with a pressed state instead of a menu with headings inside it.
- New: `tools/e2e/keyboard-board.py` and `tools/e2e/a11y-audit.py`.

## M4-2b5 (chat 45, second round)

- Engine strength: choosing a preset moves the slider thumb and the number to it.
- The chosen option's highlight glides between buttons: every segmented control, strength and time presets, Settings and export tabs, board colors, piece sets, piece palettes and the quick picker.
- Smaller movement: move list, saved games, engine lines and captured pieces arrive with a fade or pop; legal-move dots and the move rating badge grow in; review accuracy counts up; rating sliders travel back on reset; folding sections open smoothly.
- New: Settings, About CheZZ (licence, no warranty, credits). Removed again in M5-1.
- All of it stands still when the system asks for reduced motion.

## M4-2b4 (chat 45)

- **Fixed:** the Maximum level searched 750 000 positions per move, less than the 2 500 000 of the levels just below it. It now gets 2 500 000 (`TOP_LIMITER_NODES`).
- Settings, Engine: shorter, plain descriptions. No engine name or version, no network or thread terms, no mention of the single-file build ("Available in the online version of CheZZ"). The out-of-date tip saying the engine level applies to games is gone.
- Replay clip: the capture effect of the board (knock, spin, fade, ring) is now in the exported video. The final position is held again (the recorder had been leaving out the unchanged frames).
- `engine-levels.py`, `engine-in-use.py` and `strong-engine.py` follow the single strength control.

## M4-2b3 (chat 44)

- Engine strength (Elo) is now the only strength setting for games; Light / Standard / Full moved out of New game and Options and applies to analysis and review. Below Maximum every game uses the same single-thread compact engine; Maximum uses the strongest engine installed.
- Fixed two tooltips showing at once (an ancestor's native `title` appeared beside the styled tooltip).
- The library's review queue waits while the analysis board reviews a game.

## Unreleased

### M4-2b, third slice (chat 43): the Full button locked in the single-file version, the level scale checked against the real engine

- **Owner's reports:** (1) in `CheZZ.html` the Full engine button could be chosen although the full neural network cannot be stored there. It is now shown locked (greyed, `aria-disabled`), hovering shows why, and pressing or tapping it shows the same text as a message at the bottom (`Segmented`: a locked option with a tip shows the tip as a toast when pressed, so a touch screen gets it too; the Light option locked by a depth limit gets the same). A stored Full reads as Standard there (`readPower`). The alias that swaps `engine-files` for its single-file twin in `vite.single.config.ts` now matches the import from any folder (it matched only `./engine-files`, so the new imports kept the hosted setting). (2) "The bot feels weaker than the Elo set": checked against the real Stockfish 19 lite (see `docs/ENGINE.md`, Strength).
- **Found and fixed:** below 1320 the levels ran backwards (800 lost to 500, 1100 to 800) and 1320 beat 1319 20 to 0; below 1320 the strength is now four anchors (100, 250, 500 and the engine's 1320) with a chance of playing the upper anchor's way that rises linearly between them (`StrengthPlan.blend`, `chooseMove`). Above about 3050 the node budget was too small for the engine's limiter to reach the depth where it chooses; the budget now rises to 2.5 million nodes at 3190 (`limiterNodes`). The levels 1320 to 2800 keep their budgets (a depth-limited version was tried and reverted: it played clearly worse).
- **Still open:** 800 and 500 are about equally strong (35.5 of 70) and the spacing below 1320 is compressed; levels above 3050 can be cut by the 8 second time budget on a slow device; calibration against a rating list is not done.
- **Tests:** `strength.test.ts` (14: budgets, anchors, blend chances, `chooseMove` with a blend), `tools/e2e/single-file-full.py` (locked, tooltip on hover, message on click and on tap with touch); verify passes. Build label `M4-2b3`.

### M4-2b, second slice (chat 42): capture animation, editor opens on the current board, reviewed games come back at once

- **Owner's reports fixed:** (1) in the game library the \"Imported\" button of the source filter showed its last letter on a second line. The four buttons shared the row equally and dialog buttons break a word anywhere to stay inside their border, so a narrow window or a wider system font cut the word. The buttons now keep every word whole (`min-width: min-content`, no break inside a word): they still share the row equally while they fit, a button that needs more room grows, and the ones that no longer fit one row move to a second row as whole buttons. Checked at 390, 340 and 300 px with the normal font and with DejaVu Sans (wide) in `capture-editor.py`; before the fix \"Imported\" and \"Two players\" were split at 340 px and at 390 px with the wide font. (2) The board editor opens on the position that is on the board (the move being looked at on the game screen) instead of the starting position, and a **Load current** button follows **Starting position** (both have tips now); on the main screen, where there is no game, the editor still opens on the starting position and the button is not offered. The four buttons sit in two even rows.
- **Capture animation** (owner's request). A captured piece is no longer just faded: it waits for the capturing piece to arrive (about 55% of the slide), is hit (a small push in the direction of the capture), is knocked away from the capturing piece, spins and fades, and a ring with a soft flash spreads from its square (`BoardView.takePiece`, `.piece.taken`, `.piece-burst`, `piece-taken` / `burst-ring` / `burst-glow` keyframes, ring color from `--brass`). It works for a tap-tap capture, a dragged capture (the dropped piece lands at once, the victim is animated at once instead of vanishing), en passant (the victim is found by the missing piece count of its color, the direction comes from the capturing pawn) and promotion with capture (the promoting pawn keeps its old fade, only the taken piece is knocked away). More than two pieces vanishing at once is a jump to another position, not a capture, and keeps the plain fade. It follows the Animations switch and the reduced-motion rule, and applies to the game board and the analysis board. **Not done:** the exported video does not show it (pieces there still just disappear at the end of the glide); the captured-pieces tray has no pop-in.
- **Persistent evaluation cache** (`engine/eval-cache.ts`: `PersistentEvalCache`, IndexedDB database `chezz-evals`, at most 12,000 evaluations, the oldest are removed every 200 writes, a 2,000 entry memory cache in front, falls back to memory when the database cannot be opened). The review queue and the analysis board share it, so a review that was stopped, or repeated, continues from what is known, also after the page was closed.
- **A game reviewed before shows its review at once.** Opening a game on the analysis board that has a review in the library calls `ReviewController.start(effort, root, { cachedOnly: true })`; `reviewLine` gained `cacheOnly` and `CacheMiss`: when every position is in the cache the marks, the graph, the verdict and the summary appear at once (rated again with the current thresholds, nothing searched, no engine started, nothing kept a second time); when one is missing nothing changes and nothing shows. This reads the evaluations from the cache instead of storing the graph with the game, which keeps the library small; the cost is that after the cache has dropped the evaluations (12,000 limit, cleared browser data) the game must be reviewed again.
- **Library filter** Reviewed or not / Reviewed / Not reviewed (`ReviewFilter`, a third list next to Result and Order; the lists wrap when the dialog is narrow).
- **Still open in M4-2b:** the queue does not pause while the analysis board reviews; review of imported games with a custom start position is untested; the stored review does not remember the engine thresholds.
- **Tests:** `review.test.ts` in the analysis package (cache only), two controller tests, `eval-cache.test.ts` (4), a library filter test, `library-review.py` (filter, game shown from the cache after a reload) and the new `capture-editor.py` (capture effects by tap and drag, editor start and Load current, no split words in the library filter at three widths with two fonts).

### M4-2b, first slice (chat 41): marks and arrows on the board, library sorted by accuracy, a dot while reviews run

- **Marks and arrows with the right mouse button**, as on Lichess and chess.com, on the game board and on the analysis board. Right-click a square to mark it; right-click it again to remove the mark. Hold the right button on a square and drag to another to draw an arrow (it is previewed while the button is held, and an arrow released outside the board ends on the edge square); drawing the same arrow again removes it, drawing it in another color changes its color. The color comes from the keys held when the button goes down: none red, Shift green, Ctrl or Cmd blue, Alt yellow (`--shape-*` tokens in `theme/tokens.css`). **A left click or tap on the board clears everything**, and so does any change of position (a move, Take back, stepping through the analysis); flipping the board keeps them on their squares. The context menu stays off over the board. Drawing never selects, deselects or moves a piece. Logic is in `features/board/shapes.ts` (colors, toggling, `samePieces`), drawing in `BoardView` (`shapeLayer` above the engine's arrows; marks are squares under the pieces). `BoardView.clearShapes()` is public. Tests: `shapes.test.ts` (10), `tools/e2e/board-marks.py` (33 checks, desktop and phone width).
- **Not done:** touch has no right button, so a phone cannot draw marks yet (long press and drag is the usual answer, say if wanted); the marks are not saved in the PGN, not drawn in the exported image or video and not on the board editor; the four colors are fixed (not in Settings, Colors).
- **Library sorted by accuracy:** the Order list gained "Highest accuracy first" and "Lowest accuracy first". A game against the engine counts the person's own side, any other game the average of both sides (`accuracyOf` in `query.ts`); games without a review are last in both orders. Tests in `library.test.ts` (2) and `library-review.py`.
- **A dot on the Library button while the review queue runs** (`LibraryAction`, `.btn.busy`, pulsing brass dot, new tip text), so it shows even after the dialog is closed. Checked in `library-review.py` (dot while the strip is shown, gone after Cancel).
- **Still open in M4-2b:** the evaluation graph and rated moves are not stored with the game; no persistent evaluation cache (IndexedDB); no filter for reviewed or unreviewed games; the queue does not pause while the analysis board reviews. Build label `M4-2b`.

### M4-2a (chat 40): no "Back to the game" over a finished library game, reviews kept with saved games

- **Owner's report fixed:** stepping through the history of a finished game opened from the library no longer shows the "Viewing move N / Back to the game" bar over the board. A finished game opened from the library has no game to go back to; the result stays in the moves card and the move list's buttons, the arrow keys and Home/End lead to the last position. The bar stays for a game that goes on: an unfinished library game, and any game played in this session (`PlaySession.offersReturn`).
- **A review is kept with its game.** `LibraryGame.review` (`StoredReview`: effort, engine id, time, and the per-side summary: accuracy, average loss, move classes). A review of the whole main line that finishes on the analysis board is attached to the saved game it belongs to (matched by `keyOfGame`; a game that is not in the library is never added, a review of a variation is not kept). `ReviewController` has an `onFinished` hook, `AnalysisSession` an `onReviewed` option.
- **Review from the list.** Select games, press Review (bulk bar): a background queue (`review-queue.ts`, one game at a time, the engine level and effort chosen in Settings) reviews them and keeps each result. A strip in the dialog shows the game and the positions done, with Cancel; rows say "Waiting for review" / "Reviewing…". The queue goes on when the dialog is closed and a toast tells how it ended. Games that already have a review at the chosen effort are left out and the dialog says so.
- **List.** A reviewed game shows `Accuracy · White 91 · Black 62`; the tip names the effort and the number of mistakes and blunders per side.
- **Not done (M4-2b):** the evaluation graph and the rated moves are not stored, so opening a reviewed game on the analysis board reviews it again (engine cache permitting); no filter or sort by accuracy; no count of waiting reviews outside the dialog; the queue does not pause while the analysis board is reviewing another game.
- **Other:** `review-queue.test.ts` (9), tests for `attachReview` / `byKey` and the `onFinished` hook, three session tests for `offersReturn`; `library.py` (history of a finished library game shows no bar; an unfinished one still does), new `library-review.py`; build label `M4-2a`.

### M4-1b (chat 39): top bar and shrinking, main-screen controls regrouped, library opens at the last position

- **Top bar overlap fixed.** With the Library button the top bar had four buttons, which do not fit beside the logo at 360 px and below; they wrapped onto a second row over the first player strip. The top bar is now Appearance, Sound and Settings and never wraps.
- **Shrinking rule.** The layout is drawn for windows of at least 320 x 320 px; in a smaller window the whole page is scaled by the same factor on both axes (`app/scale.ts`, CSS `zoom` on the root element), without a lower limit. `--app-w` and `--app-h` (layout pixels of the window) replace `100vw` and `100dvh` in the CSS, and the code that puts pointer positions into styles (board drag, editor drag, tooltips, line preview, list scrolling, top-bar fit) converts them with `toLayout()`. Dialogs, lists and tooltips scale with the page. Test: `tools/e2e/shrink.py`.
- **Main-screen controls regrouped.** Top bar: Appearance (one list with board colors as swatches and piece sets as previews, replacing the two menus), Sound, Settings. Panel bottom row: Library, Import, Export, Board editor, Analysis (the home screen without Export; the analysis screen has Library and Close analysis). Settings is no longer repeated in the bottom rows. `ui/Menu` has `iconOnly`, `anchorGroup` and `popClass`.
- **Library: a game opens where it ended.** A saved game opens on the play screen at its last position, as a finished game with its result in the moves card and no result dialog; the history can be stepped through, and Analysis, Export, Flip and the other actions are available. A result that no position shows (resignation, agreed draw, a PGN with only a Result tag) is restored (`outcomeOfResult` in `@chezz/core`; the new termination `unspecified` shows only the result). An unfinished game opens playable. A game that was only looked at is not saved again; one that was played on is saved as a new game. The library's button reads Open (it was Analyse).
- **Other:** `outcome.test.ts`, `scale.test.ts`, four session tests, `library.py` and the other e2e scripts updated (`learn.py` now dismisses the touch-device heat notice); build label `M4-1b`.

### M4-1 (chat 38): Game library

- **Every game is kept.** `apps/web/src/features/library/`: a finished game is saved by itself (`keepSession` in `auto-save.ts`, called from `play/store.ts`); a game that is left unfinished (a new game starts, the person goes back to the start screen, or the unfinished game offered at start-up is replaced) is kept as well, with the result `*`. A game with fewer than two half-moves that is left is not kept. Each record is the PGN plus a few copied fields (players, result, how it ended, side and engine Elo, clock, opening name, half-moves, date, a key that identifies the moves). Played games get the PGN tags Event, Site, Date, White, Black, WhiteElo / BlackElo (the engine's) and TimeControl.
- **Storage.** `storage.ts`: `GameStore` with an IndexedDB implementation (npm `idb` 8.0.4, database `chezz-library`, store `games`) and a memory store used by the tests and as the fallback; the library says when the browser gave it no database ("kept only until this page is closed") and shows a failed write in words. `library.ts`: `GameLibrary` (signals, writes in order, duplicates by key, `remove` returns the games so Undo can put them back).
- **Library dialog** (button in the top bar on every screen, `LibraryDialog.tsx`): search (every word must match players, opening, result, date, Elo, clock), source filter (All / Engine / Two players / Imported), result filter (White wins / Black wins / Draws / Unfinished), order (newest, oldest, longest, shortest), rows with checkbox, players, result chip (Won / Lost / Draw for games against the engine), date, moves, how it ended, opening, clock; click a row to open it on the analysis board at its first move; per-row Download and Delete; selecting games shows Download PGN, Copy PGN and Delete for the selection; Import PGN (one or more files, up to 1,000 games per file; games already in the library are skipped and counted); a storage note with the library size and the device's usage from `navigator.storage.estimate()`. What the last action did (and its Undo) is shown inside the dialog, not as a toast.
- **Fix, found by the new e2e: toasts were hidden behind every open dialog.** A modal `<dialog>` is in the browser's top layer, where no z-index rises above it. `ui/toast.tsx` now shows the toast as a manual popover (as tooltips already do), so it is visible above dialogs; it is still not clickable there (a modal dialog makes everything outside it inert), which is why the library keeps its Undo inside the dialog.
- **Other:** `positionHash` is exported from `@chezz/analysis`; `tools/e2e/library.py` (34 checks: save, list, search, filters, export, undo, import, open, reload, abandoned game, phone width); build label `M4-1`.
- **Not done (M4-2):** attaching the review to a saved game (accuracy badges in the list, background review queue), keeping the analysis tree edits, a remembered sort and filter, opening a game at its end instead of its start, `navigator.storage.persist()`.

### M3-5 (chat 37): Modern fixes, second extra piece set (Geometric), sound extras

- **Modern, owner's two fixes:** the queen is taller (centre point 8 instead of 16, sturdier points; the king's cross rose 3 units so it stays the tallest); the bishop's slit is shorter and centred, so its upper end is 8.5 units from the edge instead of 4.0. Details: `docs/PIECE_SETS.md`.
- **New piece set: Geometric** (straight edges, circles, one flat bar for a foot; `packages/pieces/src/sets/geometric.ts`, CC0). Listed after Modern in Settings, Board and in the top-bar piece menu. The picture-import model was rebuilt (`tools/vision/build-model.mjs` and `own-sets.test.ts` list `geometric`).
- **Sound extras (M3 (c)):** Settings, Sound now has three cards. "Play sounds for" has one switch per kind of event (Moves, Captures, Castling, Check and checkmate, Promotion, Game start and end, Illegal moves; disabled while Sound effects is off). "Vibration" has one switch, "Vibrate on moves": a short vibration for every event (patterns in `audio/feedback.ts`), working with sound off, shown disabled with a note where the browser cannot vibrate, off by default. One function, `feedback(event)` in `audio/feedback.ts`, now delivers every game event (sound if the master switch and the event's group are on, vibration if switched on); `PlayScreen`, `AnalysisScreen` and `Board` call it instead of `sounds.play`. Settings version 8 (`soundEvents`, `haptics`; missing values take the defaults, no migration step). There is no separate Silent set: the Sound effects switch is that (one concept, one control). Tests: `audio/feedback.test.ts` (new), `storage/settings.test.ts` (3 new), `tools/e2e/sound-options.py` (new; unsupported browser, desktop and phone with a stubbed `navigator.vibrate`, sound counted at `AudioBufferSourceNode.start`), `settings-tabs.py` updated for the three Sound cards.
- **Other:** build label `M3-5`.

### M3-4 (chat 36): Engine and Analysis merged in Settings, first extra piece set (Modern)

- **Settings is four tabs: Board, Colors, Sound, Engine.** The Analysis and Engine tabs are one tab now (`features/settings/EngineSettings.tsx`; `AnalysisSettings.tsx` is gone). Its four cards follow the order a person meets them: **Engine level** (Light / Standard / Full, still one setting for games and analysis), **Full engine** (the download), **Live analysis** (lines, depth, arrows) and **Game review** (effort, move ratings). Tab strings: `settings.tab.analysis*` removed, the Engine tip now lists everything the tab holds. Tests: `settings-tabs.py` (four tabs, the Engine cards, keyboard wrap, 390 and 340 px), `dialog-actions.py`, `overlay-buttons.py` and `screens.py` follow the new tab list.
- **New piece set: Modern** (flat, smooth silhouettes on one rounded bar; `packages/pieces/src/sets/modern.ts`, CC0). Shown in Settings, Board and in the top-bar piece menu with the other sets. The picture-import model was rebuilt with it (`tools/vision/build-model.mjs` lists `modern`; `own-sets.test.ts` reads Modern boards). Details and the review notes: `docs/PIECE_SETS.md`.
- **Other:** build label `M3-4`.
- **Not done in M3 (next):** the other piece sets (the owner looks at the sheet of each before it is built; ask which style next), (c) sound extras (per-event switches, haptics, a Silent set), hue/brightness/contrast sliders for the board, highlight colors for the selected square and legal-move dots.

### M3-3 (chat 35): Settings in five tabs, a solid dialog button bar

Owner's report after testing the colors: Settings is getting crowded, and the **Cancel** button of New game looks see-through at its top.

- **Cause of the see-through button.** The sticky button bar at the bottom of every dialog (`.dialog-actions`) faded in from `transparent`, and the buttons themselves use a 5 % white fill, so the time-control cards scrolling under the bar showed through them. The bar is now solid (`--modal-base`, the color the dialog ends in) and the fade is a strip above it (`::before`), so nothing sits behind a button. One change in the shared `Dialog`, so New game, Settings, Export, Import, Options, the result and the confirm dialogs all got it.
- **Settings is five tabs** (`ui/Tabs.tsx`, new: ARIA tabs with an icon above each label, arrow keys, Home and End, one tab stop; `Swap` animates the change of height): **Board** (Pieces, Board colors, Display), **Colors** (Piece colors with the palettes, Square marks, Analysis arrows, Color presets with Restore), **Sound**, **Analysis** (Live analysis: lines, depth, arrows; Game review: effort and the move-rating limits) and **Engine** (the Light / Standard / Full level, moved here from Analysis, still one setting for games and analysis; the Full engine download). Each group is a card (`.settings-card`). The color pickers sit two to a row where there is room; the board color gallery fills its width. Files: `features/settings/{BoardSettings,SoundSettings,AnalysisSettings,EngineSettings}.tsx`, `ColorsEditor.tsx` now renders cards, `SettingsDialog.tsx` holds the tabs. Settings always opens on Board (or on Engine when a section is asked for).
- **Bug found on the way:** the Settings buttons on the start and play screens passed the click event to the dialog as the section to open. It was ignored before; the tabs would have opened blank. Both call sites call `onSettings()` and `App` keeps only a named section.
- **Tests:** `tools/e2e/dialog-actions.py` (new; pixel test: the bar looks the same with the dialog's content hidden, in New game and three Settings tabs at three window sizes; `OLD_BAR=1` puts the old bar back and must fail, it changes thousands of pixels), `tools/e2e/settings-tabs.py` (new; five tabs on desktop, phone and a 340 px window, cards, keyboard, no cut labels, no sideways overflow, animated height), `tools/e2e/overlay-buttons.py` (new; every button on every screen and dialog that floats in a sticky, fixed or absolute layer has something solid behind it; the top bar and the frosted Viewing-move bar are left out on purpose). `colors.py`, `engine-in-use.py`, `engine-levels.py`, `engine-startup.py`, `strong-engine.py` and `screens.py` click the new tabs. `strong-engine.py` also had two stale steps from before M2d-4 (the game runs on the full network only at the Full level; the pack's worker is a `blob:` address): fixed.
- **Other:** build label `M3-3`.
- **Not done in M3 (next):** (b) the ~7 more piece sets (the owner looks at a sheet of each before it is built into the app), (c) sound extras (per-event switches, haptics, a Silent set), hue/brightness/contrast sliders for the board, highlight colors for the selected square and legal-move dots.

### M3-2 (chat 34): piece, square-mark and arrow colors, piece palettes, color presets

First slice (a) of the rest of M3 after the board colors: every color the owner asked to change, in one Settings section.

- **Settings, Colors** (`features/settings/ColorsEditor.tsx`): six ready-made **piece palettes** (Classic = the colors the app shipped with, Ivory & ebony, Gold & navy, High contrast, Coral & teal, Sage & wine), each shown as a white and a black king of the piece set in use on the two square colors; eight **color pickers** in three groups (Pieces: White pieces, White outline, Black pieces, Black outline; Square marks: Last move, King in check; Analysis arrows: Best move, Other moves), **Restore default colors** (disabled while nothing differs) and **Share your colors** (Copy preset, Paste preset, Save file, Load file). Changing a single color clears the palette mark (a palette is marked only while all four piece colors match it).
- **Color presets** (`storage/color-preset.ts`): a small JSON text or file `CheZZ-colors.json` with `kind: "chezz-colors"`, `version: 1`, the board (`theme`, plus the Custom board's `light` and `dark`) and the eight colors. Reading is strict about what is present and forgiving about what is missing: a field the preset leaves out keeps its current value (a short hand-written preset works), a present but invalid value (not `#rrggbb`, unknown board) refuses the whole preset and the message names the color ("The color for “Last move” is not a valid #rrggbb value, so nothing was changed."); text that is not a preset, a preset from a newer version and an unavailable clipboard each have their own sentence under the buttons (a status line that opens and closes with `Collapse`; nothing happens silently).
- **Where the colors are used:** `storage/colors.ts` holds the eight values (`Settings.colors`, settings version 7, a missing value takes its default) and writes them to `<html>` (`--piece-white-fill`, `--piece-white-stroke`, `--piece-black-fill`, `--piece-black-stroke`, `--c-last`, `--c-check`, `--arrow-best`, `--arrow-alt`); `theme/tokens.css` keeps the old values as defaults. The board's pieces, the captured pieces beside the names, the piece-set cards and menus (`PiecePreview`) and the board editor's tray read the variables; the last-move squares (`--hl-last` = the color at 42 %) and the check glow (`color-mix`) are derived from them; the exported **image and video** read the saved colors when each picture is drawn, so they match what the person sees.
- **Tests:** `storage/colors.test.ts` (defaults, damaged values, palettes, preset round trip, a short preset, every refusal reason, a wrong color named for each key); `tools/e2e/colors.py` (palette list, applying a palette, single pickers, Restore, Copy puts a valid preset on the clipboard, Paste after Restore, refused text, a refused file naming the color, a short file switching the board, persistence after a reload, button text inside its border; desktop and phone); the same colors checked on a real game (gold and navy pieces, green last move, pink check, arrows in the chosen color).
- **Other:** the hex value in every color row has a fixed width, so the pickers line up; build label `M3-2`.
- **Not done in M3 (next):** (b) the ~7 more piece sets (the owner looks at a sheet of each before it is built into the app), (c) sound extras (per-event switches, haptics, a Silent set), hue/brightness/contrast sliders for the board, highlight colors for the selected square and legal-move dots.

### M2d-4 (chat 33): the full engine behind the service worker, one engine level for games and analysis, toast from the bottom

Owner's report: the update message came in from the right; choosing Full in the analysis waited minutes on "Loading the full neural network…" and then showed the same "Standard · Compact neural network" row as Standard; the opponent showed "Full engine" when a game opened, New game had no engine choice and the pill vanished once a new game started.

- **Root cause of the minutes-long Full start (reproduced in Chromium with four threads and the service worker running; every earlier e2e blocked the service worker):** the engine script reads the address of its WASM from the URL fragment of its own worker address. A page controlled by a service worker gets the script from the cache with the fragment dropped, so the downloaded full engine asked for `/engine/stockfish-19.wasm`, which does not exist (the server answered with the HTML page: "Incorrect response MIME type"), never answered, and after the 60 s start-up limit `start()` quietly used the compact engine. The bundled compact builds were unaffected because their default WASM file exists. **Fix:** a downloaded pack now starts from a one-line `blob:` bootstrap script (`importScripts` of the real engine script) whose fragment carries the WASM address; a service worker never handles `blob:` URLs, so the address always arrives (`WorkerTransport.bootstrap`, revoked on terminate; 3 new tests). With the fix Full starts in about 15 s with 4 threads behind the service worker.
- **No silent fallback any more.** When the full neural network cannot start, `start()` records why (`EngineInfo.fallback`, shortened by `describeFailure`, also written to the console). The analysis row then says "Standard · Compact neural network" **and** a red line "The full neural network could not start (reason). Standard is searching instead. Try again"; in a game a toast says the same once and the pill's tooltip carries the reason. A new game starts the full network again (`getEngine(…, { retryFull })`).
- **One engine level for games and analysis.** `EnginePower` (was `AnalysisPower`; stored as `analysis.power`, so saved settings carry over) is the level for both. **New game** and the mid-game **Options** dialog have an **Engine** control (Light, Standard, Full) with its own tips and, while Full is chosen without the download, the same notice with the Download button (`features/engine/EngineLevelField.tsx`). The level is applied when the game starts or the options are applied, not while choosing. The playing engine follows the level: Light = compact network, one thread; Standard = compact network, up to four threads; Full = full network when downloaded (Standard until then); it is replaced before the next move when the level or the download changes.
- **The strip's pill always names the level that is playing** ("Light engine", "Standard engine", "Full engine"; filled when the full neural network is the one running) with network and threads in the tooltip. While the engine starts it shows what is about to run, so it no longer appears and disappears (`engineBadge` in `PlayScreen.tsx`, `runningLevel` in `engine-info.ts`, shared with the analysis row).
- **Update and status toasts rise straight from the bottom.** The entrance animation replaced the toast's `transform`, which dropped its `translateX(-50%)` centring, so it started half its width to the right and slid left. It is now centred without a transform (`inset-inline: 0; margin-inline: auto; width: fit-content`) and has its own `toast-in` keyframes (measured: the centre stays at the middle of the window, the top edge rises 28 px).
- **Other:** build label `M2d-4`; `tools/e2e/engine-levels.py` (service worker + four threads: New game control, Full analysis, the strip while the engine starts, a simulated failure); `engine-info.test.ts`. The Settings and analysis tip for the level now says it also applies to games.

### M3-1 (chat 31): board colors

- Eleven board color presets (Green, Walnut, Slate, Ink and new Brown, Ocean, Purple, Ice, Rose, Midnight, Sand) and **Custom**: two color pickers (light squares, dark squares) with a Reset, folded under the gallery until Custom is chosen (`Settings.customBoard`, validated `#rrggbb`, settings version 6). The top-bar color menu lists them all and scrolls when the window is short. Exports, the editor and the previews follow the colors through `--sq-light` / `--sq-dark`.
- `tools/e2e/board-colors.py` covers the gallery, the pickers, persistence after a reload, Reset and the menu height on a desktop and a phone viewport.

### M2d-3 (chat 31): engine levels renamed, download as a button, start-up

- The analysis engine is one control with three equal buttons: **Light, Standard, Full** (before: Light and Full as buttons and a small "Strong engine" link). Standard is the compact network on every thread; Full adds Stockfish's full neural network, which is a one-time download. `AnalysisPower` is `light | standard | full`; a stored `full` stays `full`, and until the download it behaves like Standard.
- Choosing Full without the download shows a notice under the control with the size, a **Download** button, progress and Cancel (`FullEngineNotice`); the links "Get the strong engine" and "Use the strong engine" are gone. The engine row names the level that is running (`Standard · Compact neural network · 4 threads`), and the loading text says "Loading the full neural network…" for Full.
- "Strong engine" is now "Full engine" everywhere (Settings card, pill in games, `docs/UI_COPY.md`).
- The 94 MB engine no longer loads every time the app opens: `warmUpEngine` starts only the compact engine at launch; a game against the engine loads the full one (before, analysing loaded two full engines at once).
- Start-up steps are recorded as `chezz.engine.*` User Timing measures; `tools/e2e/engine-startup.py` prints them; `tools/e2e/engine-in-use.py` covers the new flow.

### M2d-2, chat 30: which engine is running (owner: no spacing in the card, "how do I know the strong engine is used?")

- **Settings, Strong engine:** the status text and the Download / Remove buttons had no space between them (they sit inside the card's swap wrapper, which had no gap). The body is now its own grid with a 12 px gap.
- **Analysis, Engine card:** a row under the title says which neural network is searching and with how many threads ("Full neural network · 4 threads", "Compact neural network · 1 thread"). On Full without the pack it offers "Get the strong engine" (opens Settings on the Strong engine card); on Light with the pack installed it offers "Use the strong engine" (switches to Full). Installing or removing the pack while an analysis is open starts a new engine for Full at once (`engineChanged`).
- **Game against the engine:** a filled "Strong engine" pill next to the strength shows while the strong engine is installed and is the one playing. The playing engine is now replaced when a game starts or resumes (before, only at the engine's first move).
- **Other:** build label `M2d-2`; `AnalysisSession.engineInfo` and `engineInfoOf` (the neural network and threads of a started engine); 3 new session tests; `tools/e2e/engine-in-use.py`.

### M2d, chat 29: strong engine pack

- **Settings, Strong engine:** download the full Stockfish 19 network (about 94 MB) with a progress bar, Cancel (finished chunks are kept, the next download continues) and Remove. The card says what it is for, the size, and that it is a large download. In the single-file `CheZZ.html` it says the download is not available there.
- **Use:** once installed, the full network serves games against the engine, Full analysis and game review (at most 2 review engines on a computer, 1 on a phone). Light analysis keeps the compact built-in engine. Review evaluations of the two networks are cached under different engine ids.
- **Offline:** the manifest and chunks are stored, so an installed pack is found and started without a network. A new engine version removes the old chunks.
- **Build and hosting:** `pnpm build` writes `dist/engine-pack/` (about 196 MB; `CHEZZ_ENGINE_PACKS=0` skips it), caching headers for Vercel, Cloudflare Pages and nginx, scripts of the full builds precached, manifest addresses relative so any base path works. `PackStore.clear()` added.
- **Other:** build label `M2d`, vite 8.4.1, pnpm 12.26.0, Node 26.14.0. New `tools/e2e/strong-engine.py`; 14 new unit tests (`strong-engine.test.ts`) and one for `clear()`.

### M2c-16, chat 28: logo outline

- **Logo and icon:** the knight outline is smooth now. The traced edge had small nubs on both ear tips and a kink in the forehead that showed when zoomed in; the outline is re-fitted with the sharp corners (ear tips, the notch between the ears, the chin notch) kept, and it matches the old shape to 99.8%. All icons are regenerated.
- **Plan:** the strong engine pack (the full network download) is now its own milestone, M2d, right after these fixes, instead of a phrase inside M5.

### M2c-15, chat 27: round 14

- **Logo and icon:** the knight has no stand at all now. The two plinth shapes are removed and the neck runs straight into a plain rounded base, so the mark is one shape; the small bumps at the corners of the traced bottom edge are gone. All icons are regenerated.
- **Symmetric queen:** a line across the middle, from one side of the waist to the other.
- **Bishops (Classic and Symmetric):** the slit now rises to the right instead of falling to the right. The vision model was rebuilt for the new drawings.
- **Analysis:** the note under the depth choices is removed. The heat notice now says that light analysis stops at depth 14 and uses one thread. The locked depth choices stay (their tooltip explains why).

### M2c-14, chat 26: round 13 (owner's list, two screenshots)

- **Logo and icon:** the stand is narrower again (the owner said the round-12 change was not enough): bottom bar x 18 to 84 of 100 (was 13 to 87), step x 20.5 to 82.5 (was 17.7 to 85.5), centred on the neck. `pnpm icons` regenerated every icon.
- **Symmetric queen:** the sides bend in slightly towards the middle instead of running straight (waist at x 26 of 100). The queen is one outline now, so the faint line across the middle (the seam between two halves) is gone.
- **Symmetric rook:** drawn 1.2 times larger so it stands level with the other pieces. The vision model was rebuilt for the new drawings.
- **Board labels:** rank numbers in the bottom left corner of the squares on the left edge, file letters in the bottom right corner of the squares on the bottom edge (also in the exported board image).
- **Light analysis, depth:** the depth choices above the cap (18, 22, 26, no limit) are shown locked, the cap is shown as chosen, and a short note says why. The stored depth is kept, so switching to Full brings back the chosen one. The power tip and the heat notice now name the cap.
- **Heat notice:** the buttons are "Light analysis" and "Full analysis", one line each and the same size.
- **Review card:** the close button now has the same height as Review again, so their centres line up.
- **Game moves list:** 14 px of room between the buttons above and the first move.
- **Move ratings** (M2b-2b part 4): Settings, Analysis, Move ratings has four sliders (excellent, good, inaccuracy and mistake limits, in win-percentage points, 0.5 steps, always rising) and a reset. A finished review is rated again at once when a limit changes: `rerate` in `@chezz/analysis` reuses the stored evaluations, so no engine runs.
- Tests: `rerate`, the rating limits in settings, and re-rating through `AnalysisSession`.

### M2c-13, chat 25: round 12 (owner's list, uploaded screenshot)

- **Logo and icon:** the round-11 change was only about 7 % (the owner measured the same base in the screenshot), so it is now clearly narrower: the bottom bar runs from x 13 to 87 of 100 (was 10.36 to 92.87 originally, 11.8 to 88.4 in round 11); the step above is unchanged. `pnpm icons` regenerated everything.
- **\"Viewing move\", side panel:** the status line is no longer mounted and unmounted: it opens and closes in place (`Collapse`, class `status-slot`) with its own 280 ms duration (the shared `--dur-smooth` is 150 ms on phones), keeps the last text while it folds away and leaves no gap row behind when closed (negative bottom margin of one `--gap`).
- **\"Viewing move\", board bar:** frosted glass again, but light: a white tint (16 % to 6 %), a light top edge and a 2 px blur with a little extra saturation, so the pieces behind stay recognisable; the words stay on their dark chip.
- **Symmetric shadow:** the pieces threw their shadow towards the first player, which looks wrong from the other side of a face-to-face game. With the Symmetric set (`<html data-pieces=\"symmetric\">`, set in `App.tsx`) the shadow is an even 3 px halo with no direction; the lifted piece while dragging gets an even 8 px halo.
- **Symmetric queen and king, minimal:** the king is a single cross whose arms widen towards their ends (pattée); the queen is a plain crown with three points at each end and a small pearl on every point (a version without pearls read as a zigzag ribbon). No bands, lines or waist. Vision model rebuilt, own-set round trip green.
- **Heat and battery:** analysis now has a power setting, `light` or `full` (`AnalysisSettings.power`; engine panel options, settings dialog). Light: the lite single-thread build with a 32 MB hash, depth capped at 14 (`power.ts`, an unlimited search included), one engine for a game review instead of the recommended pool. Full: as before (up to 4 threads, 96 MB, the chosen depth). Phones (`pointer: coarse`) start on light; changing the setting mid-session replaces the engine. On a phone, opening analysis shows a notice first (`HeatNotice`): the engine uses the processor heavily, may make the phone warm and drain the battery; buttons \"Open with light analysis\" and \"Open with full analysis\", and a \"Don't show this again\" switch (`heatNoticeSeen`). It can happen on newer phones too, only later and less.
- **Nothing runs in the background:** ten seconds after the page is hidden (at once on `pagehide`) the live search stops and a running review is cancelled (`AnalysisSession.pause()`); the live search resumes when the page is visible again. Closing the analysis board or leaving the page already disposed the engines; the likely cause of the hot phone was the page staying alive in the browser's background.
- **Back button** (`app/nav.ts`): every open dialog, list (`Menu`) and the analysis board registers a layer with one history entry; Back closes the top layer instead of leaving the page, and a layer closed by the interface takes its entry away again (a push that arrives while a `history.back()` is under way waits for its `popstate`). On the page underneath (the game or the start screen) Back does what the browser does.
- **Review card spacing:** the button row, the chart and the verdict sit inside the animated wrapper (a block box), so the card's gap did not reach them; `.review-panel .morph-inner` is now a grid with a 10 px gap.
- **Board labels inside the squares:** rank numbers in the top left corner of the squares on the left edge, file letters in the top right corner of the squares on the bottom edge, 8 to 13 px (2.5 % of the board width), bold, each in the other square color darkened or lightened. A measurement over every piece of both sets showed at least 16 % of the square's width and 22 % of its height free in the upper corners (the lower corners only 13 % because of the plinths), so nothing overlaps. The frame strip is 7 px (was 15 px), so the squares are about 5 % larger on a phone. The board editor keeps its own outside labels.
- Tests: `power.test.ts` (depth cap, settings), `tools/e2e/back-and-heat.py`.

### M2c-12, chat 24: round 11 (owner's list on `CheZZ-m2c16.zip`)

- **Learn from mistakes** (M2b-2b part 2): once a review has finished, the review panel offers "Practise White's / Black's mistakes (n)" for each side that has any. The board goes to the position before each mistake or blunder of that side and the engine's choice stays hidden (no arrows, the engine panel folds away, the evaluation bar settles in the middle). A move played on the board is the answer: the engine's choice is "best"; a move below the `good` threshold (5 win-% points) is "good"; anything else is "poor" and the card names the better move and the win-% given away. A move the review already searched is rated from the review's own lines; any other move is searched with the review pool (quick preset). Buttons: Try again (removes the tried move, never the game's own move), Show solution, Skip / Next position / Finish, Stop practising. On phones the board scrolls into view when a question opens. `LearnController` (`features/analysis/learn.ts`, DOM-free, 8 tests), `LearnCard.tsx`, `tools/e2e/learn.py`.
- **Logo and icon:** the bottom bar of the plinth is narrower, mostly on the back (right) side: it now runs from x 11.8 to 88.4 of 100 (was 10.36 to 92.87); the upper step is unchanged. `pnpm icons` regenerated every icon, the favicon and the in-app logo (gap between the knights 38 px of 512).
- **Symmetric queen and king** no longer look like a ship's wheel. Both are drawn like the playing-card court figures: one crowned half and the same half turned upside down, joined at a waist 32 units wide. Queen: five points with a pearl on every tip, a band line at each end. King: a plain dome with a Latin cross on top, a line down the dome and a band line. They differ in the top only (points and pearls against dome and cross), like the Classic pair. The vision model was rebuilt (`own-sets` round trip is green).
- **Phone, top strip:** the first player strip started 2 px below the top buttons. `--topbar-h` is 66 px (the bar is 56 px tall), so there are 10 px between them wherever the board column starts below the bar.
- **"Viewing move" bar:** the bar is clear glass now (a faint tint, no blur), so the squares and pieces under it stay visible; the words sit on their own dark chip (72 % opaque, contrast about 6:1 on a light square) and the button is a brass pill. It slides and fades in over about 0.4 s with its own durations: the shared `--dur-smooth` is 150 ms on phones and, with an ease-in-out curve, the old fade looked instant there.
- **Board letters:** the tail of the g touched the frame because the letters were centred by the font's own metrics (a font with a tall ascent, such as Segoe UI, put the baseline 12.5 px down a 15 px strip). The letters now hang from a fixed baseline (an empty 10.8 px inline box with `line-height: 0`), so the clearance does not depend on the font; checked in four fonts at 4x.

### M2c-11, chat 23: round 10 (owner's list on `CheZZ-m2c12.zip`)

- **Round 11 (owner's message with a screenshot):** (1) the logo and icon knight is traced from his screenshot of the background knight (head, ears, eye, nostril, mane stripe) on a centred two-step plinth; the background itself is untouched (licensing note in `THIRD_PARTY_NOTICES.md`); (2) the "Your move" card is gone from the play screen and the side column again spans the full height of the board column: its first card (New game) is level with the top player strip, the moves card grows to the bottom of the board, the foot row is level with the bottom strip. Where the corner buttons would touch the column (windows narrower than about 1500 px) the whole screen starts below the bar, as before, so everything stays aligned; (3) logo and corner buttons have the same space above them as beside them (12 px); (4) phone: player strips 44 px (were 60); (5) the line height of status text is 1.4 so the descender of "g" in "Viewing move" is no longer clipped; (6) the "Back to game" bar over the board is more transparent (28 % instead of 55 %); (7) Classic king: same body, band and plinth as the queen; (8) Symmetric queen and king are seen from above (queen: ring with eight pearls and a jewel; king: crown with two crossing arches, an orb and four pearls); notable states (check, result, engine problem, viewing an earlier position) are one line inside the moves card.
- **Alignment (the owner's first point):** the 60 px foot row made everything beside the board uneven (panel 50 px lower than the top strip, foot buttons taller than the bottom strip, logo and buttons off the strip's centre line). One token now rules the band heights: `--row-h` is 60 px for the player strips, the status card and the foot buttons. The side panel starts level with the top edge of the board and ends level with the bottom strip (`height: bsz + row-h + gap`, `margin-top: row-h + gap`), so its status card sits beside the board's top edge and its foot row exactly beside the bottom strip; the band above it is free for the logo and the top-right buttons, which no longer collide with the panel, so `--panel-offset` is gone. In the compact layout the top bar is as tall as the top strip and the logo and buttons share its centre line (`:root[data-top='compact']`, set by `top-fit.ts`). `top-fit.ts` now measures the top strip instead of the whole arena box (the analysis arena box is wider than what it shows, which forced the full top margin on 1280 and 1440 px windows). Measured in Chromium at 1920x1080, 1600x900, 1440x900, 1366x768, 1280x720 and 1024x768 on the play screen, and at three sizes on the analysis screen: panel top = board top, status card = board top, foot row = bottom strip (top, bottom, height), logo and button centres = strip centre, no horizontal overflow. `.btn.stacked` keeps 48 px elsewhere (analysis tool rows).
- **Board coordinates:** letters and numbers are 12 px bold (were 10 px) in a 15 px frame strip (was 12 px; `--frame-pad` on `.board-wrap`, also used by the "viewing an earlier position" bar).
- **Classic king:** the stem is wider at the waist (26 units, was 18; the queen's is 31).
- **Symmetric set:** queen (double five-point crown with pearls on a jewelled band) and king (the bishop's lens with a cross at each end) redrawn after the owner rejected a first version (spiky crown, orb and cross); knight heads centred on one axis; pawn unchanged. Open alternatives rendered but not built: a queen seen from above (ring with eight pearls). Reasons in `docs/PIECE_SETS.md` ("Round 7"). The picture-import model was rebuilt (`own-sets.test.ts` still round-trips both sets).
- **Logo and icon knight:** the logo and icon now use the shape of the knight drifting at the bottom left of the page background (the owner's request): the head is traced from DejaVu Sans U+265E (the font that draws that text character in the sandbox) and stands on a two-step plinth centred under the neck (the earlier cburnett-derived outline had its neck right of the figure's middle, so a plinth centred on the figure looked "more to the left"). The background knight itself is untouched (still the `♞` character, same place and size): an earlier draft of this round replaced it with a masked SVG, which the owner had not asked for, and was reverted. The owner's font may draw a different knight than DejaVu Sans; a screenshot of the background knight would settle it. Provenance in `THIRD_PARTY_NOTICES.md`.
- **Tooling:** pnpm 12.23.0 to 12.25.1 (published 2026-11-29). Everything else was current (`pnpm outdated -r`: only the known `typescript` 6.0.3 lint isolation).

### M2c-10 and M2b-2b (first part), chat 22: round 9 (owner's 5-point list on `CheZZ-m2c11.zip`) and opening names

- **Piece shapes menu (top bar):** the Symmetric entry showed no picture because its caption "Identical from both sides" is wider than the Classic one and, with `nowrap`, squeezed the preview strip (a flex item with percentage-width SVGs has no minimum width) to 12 x 8 px. In a menu row the strip now keeps its natural size (`.menu-item .set-preview { flex: none }`, 22 px per piece).
- **Settings:** the hover message (`title` with the set description) on the piece-shape cards is gone.
- **Classic knight:** plinth 68 to 58 (the rook is 62, the bishop 58, the pawn 54) and the horse is narrower (body 31 to 70 at the foot instead of 26 to 74, back 72.5 instead of 77), so the base no longer looks wider than the other pieces.
- **Classic king:** redrawn. Cross rising from the cleft of a heart-shaped crown (two full round lobes), narrow band, waisted stem and flared foot. The three-lobe version read as a rook with side blobs, the dome before it as a helmet.
- **Analysis, engine lines:** hovering a move in a suggested line shows the board after the line has been played up to that move (`line-preview.ts`, same popup as the move list: mouse only, move number and SAN as the title, last move highlighted). The old tooltip on those buttons is removed so it does not cover the popup.
- **Opening names (M2b-2b part 3):** `packages/analysis/src/openings.ts` and the generated `openings-data.ts` (3,865 positions, 237 KiB, about 59 KiB gzipped) from the Lichess `chess-openings` dataset (CC0). Positions are keyed by a 53-bit hash of the first four FEN fields. `tools/openings/build.mjs` rebuilds the file. The analysis status card shows the ECO code and name of the last named position on the line up to the cursor, so the name stays after the book ends.
- **Book moves:** new class `book` (`MoveClass`, `MOVE_CLASSES`, label "Book move", brown `--class-book`, no board mark): the position after the move is a named opening position and the move loses less than `bookBelow` (5 points). A theory move that loses more is rated on its loss. Book moves still count in accuracy and ACPL with their real loss.
- **Picture import model:** rebuilt for the new king and knight. The Classic knight is added without its thickened and thinned copies (`plainOnly` in `tools/vision/build-model.mjs`): with them the green fixture read a bishop as a knight. New `packages/vision/tests/own-sets.test.ts` renders both CheZZ sets on a board and checks they are read back.

### M2c-9, chat 21: round 8 (owner's 7-point list on `CheZZ-m2c10.zip`)

- **Settings cards:** the piece-set cards were as small as 120 px (grid minimum) while the three-piece preview strip alone is 120 px wide, so on a narrow window or a phone the strip and the "Identical from both sides" text stuck out of the button. The grid minimum is now `min(100%, 140px)`, cards have `min-width: 0`, the strip shrinks with the card (`.set-preview > span` flexes, pieces at most 36 px) and the labels wrap.
- **Labels in dialogs:** every `.btn`, `.seg` and `.theme-option` inside a dialog now wraps its label (`white-space: normal`, `overflow-wrap: anywhere`, `text-wrap: balance`) instead of running past its border (the global `.btn` is `nowrap`). Found with a checker that measures the text rectangles of every button against its border box at seven window widths and with a wide fallback font (`DejaVu Sans`): 13 hits before (Settings cards and the segmented Standard, New game and Options "Against the engine", Export "Download .pgn/.fen"), 0 after. Board editor: its action and tool rows no longer use `nowrap` and ellipsis; the three actions are an `auto-fit` grid (`minmax(104px, 1fr)`), so a narrow column moves a button to the next row instead of squeezing its text.
- **"Board editor" button under the board (the owner's first point):** the label of the foot-row button was wider than its 59 px button (about 4 px past each border with the normal font, 10 px with a wide one) at every window width; the earlier ellipsis fix was only for the editor dialog. `.btn.stacked` now wraps its label under the icon (`white-space: normal`, balanced, no mid-word breaks) and the foot row has the same 60 px height and 2 px side padding as the game's own button row, so "Analysis" stays on one line and "Board editor" takes two. A hidden, collapsed Draw cell must not wrap letter by letter (`overflow-wrap: anywhere` made the row 83 px high in `tools/e2e/dialogs.py`; that value was removed again). Checked with the text-rectangle checker on the play, start and analysis screens (10 widths, normal and wide font): 13 + 5 hits before, 0 after.
- **Tooltips behind dialogs:** the tooltip was a fixed `div` with a z-index, but a modal `<dialog>` lives in the browser's top layer, which no z-index can beat, so tips in Settings (and in any dialog) were drawn under it. The tip is now a manual popover (`popover="manual"`, `showPopover()` before each tip so it is on top of whatever opened last) with `@starting-style` for its fade-in.
- **Pieces (Classic):** the knight is now one half of the Symmetric set's double-headed horse, drawn full size on the plinth (ears, muzzle, throat curving into the chest, mane line, eye and nostril); the logo knight is no longer used in the set. Bishop: mitre 37 wide (was 29), collar 41, stem flaring to 42, plinth 60 (it is now wider than the pawn at every height). Queen: crown raised so the centre ball reaches y 6 (was 14); gown waist 31 wide; plinth 70. King: no dome and no seams any more; a cross over a flat-rimmed crown with three tall rounded teeth on a flared cup, a collar and a straight tapering robe. Measured heights (of 100, with outline): king 91.5, queen 88, bishop 86.5, knight 85.5, rook 80.5, pawn 75 (before: 91, 81, 88.5, 81, 80.5, 75). Because nothing in Classic derives from another set any more, it is `CC0-1.0` again (`THIRD_PARTY_NOTICES.md`, `docs/PIECE_SETS.md`). The picture-import model was rebuilt from the new art (`PIECES_DUMP=/tmp/dump`, `node tools/vision/build-model.mjs /tmp/dump`); the vision tests still read the owner's boards as before.
- **Dependencies:** `chessops` 0.15.1 to 0.15.2 (published 2026-11-28; core perft/PGN/game tests and the web tests pass). `pnpm outdated -r` lists nothing else except `typescript` 6.0.3 inside `@chezz/config` (the known lint isolation: typescript-eslint 8.74.0 still needs TypeScript below 6.1).

### M2c-8, chat 20: round 7 (owner's 28-point list on `CheZZ-m2c9.zip`)

- **Pieces:** Classic uses the logo knight (`assets/brand/knight.svg` converted to absolute coordinates, scale 2.05, eye and nostril as marks); plinths grow with rank (pawn 54, bishop 58, rook 62, knight 68, king 66, queen 68); the king is a wide dome with a seam, the bishop a slim mitre, the queen has a ball on each of five points, no ball above the crown and a full gown. The knight derives from cburnett, so the set is `GPL-2.0-or-later` (`PieceSet.license` is now a union; `THIRD_PARTY_NOTICES.md`, `docs/PIECE_SETS.md`). The vision model was rebuilt (`PIECES_DUMP`, `node tools/vision/build-model.mjs`).
- **Sounds:** `tools/sounds/generate.py` no longer uses ringing sine modes (they sounded like glass); each voice is noise through damped bands (`resonance`, `Voice.bw`), spectral centroid about 800 Hz instead of about 1.8 kHz. Capture is one heavier, deeper hit plus a very quiet tick; game start is two soft knocks with no bell. Not yet judged by the owner's ears.
- **Levels:** eight presets (250, 500, 800, 1400, 1800, 2300, 2800, 3200). `MAX_ELO = 3200` is the unlimited engine; Stockfish's own `UCI_Elo` ceiling stays `ENGINE_ELO.max = 3190`. Saved 3190 is read as 3200 (`legacyTop`). Level chips use `grid4`.
- **Timers in Options:** `features/play/TimeField.tsx` is shared by New game and Options. Changing the time control in Options restarts both clocks from the current position (moves kept, the running side stays running).
- **Dialog scrollbar:** the JS-measured `--sb` padding (which transitioned while the dialog opened, so the engine form shifted and was off centre) is gone. `.dialog-body` uses `scrollbar-gutter: stable both-edges`; `--sbw` is measured once at start-up (`ui/scrollbar.ts`) and `--pad-x = 24px - --sbw`. Measured in Chromium: constant height while opening, equal left and right gaps with and without a scrollbar. Footer buttons wrap (`flex: 1 1 108px`).
- **Import:** one view (no tabs) for a pasted or dropped PGN, FEN or picture, or a chosen file; the board that will be opened is shown (`ui/PositionView.tsx`, reusing `boardSvg`; a picture that is not a legal position still previews); Edit position, Play from here and Analyse sit in the footer. The picture reader is `features/analysis/picture.ts` (`ImageImport.tsx` is gone). **Export:** PGN and FEN share one tab. Import and Export sit next to each other in the game screen.
- **Analysis:** hovering a move in the list shows a board popup (`MovePreview.tsx`, mouse only, 140 ms delay, move number, rating).
- **Board editor:** dialog widened (`.dialog:has(.editor)`), board up to 640 px with coordinates outside it; drag and drop on the board and from the tray with the game's follow and lean (`editor/drag.ts`); dropping off the board removes a piece; the click after a drag is swallowed so a drop outside the dialog does not close it; Remove is always present (disabled) and the look-alike switch keeps its space, so the board never shifts; button text no longer overflows; Castling, En passant, Half-moves and Move no. explain themselves (hover tooltip, tap the title to open a note).
- Checked in Chromium (desktop and 390 px): dialogs, import by text and picture, editor drag, tray drop, tips, hover popup. Not checked: touch dragging in the editor, the Export dialog in the browser, sounds by ear.

### M2c-7, chat 19: round 6 and M4a (picture import, board editor)

From the owner's test of `CheZZ-m2c8.zip` (with the original `CheZZ.html` and five test boards attached).

- **Menus resize and fade as one.** Two causes. `Morph` started its own 300 ms height transition on every frame of a running `Collapse` transition, so the frame trailed the content; and a second `.collapse` rule overrode the first one's delayed `visibility`, so content vanished at once while the layout was still closing. `Morph` now follows the content frame by frame (`transition: none`) while a layout transition runs inside it, the duplicate rule is gone, and `.swap` fades with the same duration and curve as the box.
- **Sounds: three sets to choose by ear.** Settings → Sound set (Clack, Wood, Felt) with a Preview button; Clack is the default: a 2 ms contact click and short, high wooden resonances, dry. All three are generated (`tools/sounds/generate.py`, original, CC0) and use the same nine event names, so a set can be replaced by recordings. Settings schema 5.
- **Classic redrawn from scratch.** One family on a common plinth: slender stems for king, queen and bishop (cross over a domed crown, spiked coronet, slit mitre), a battlement rook, a new horse-head knight with a mane drawn as short strokes, and the pawn kept but enlarged and centred in its square (top margin 18, bottom 10 of 100, before 26 and 9).
- **Export video is drawn like the original, only smoother.** The recorder no longer rebuilds an 82 KB SVG for every picture (40 to 60 ms each): squares and the twelve piece sprites are prepared once (`createFrameRenderer`), a glide runs in real time on `requestAnimationFrame` (a 50 ms timer takes over in a hidden tab), each drawn frame is handed to the recorder at once and held positions are repeated ten times a second. The preview in the dialog uses the same renderer.
- **Timers like the original.** A Custom row (minutes, increment, live preview), one wide No timer button, then Bullet (1 min, 1 + 1, 2 + 1), Blitz (3 + 2, 5 min, 5 + 5) and Rapid (10 min, 15 + 10, 30 min, 10 + 5, 20 min, 60 min) in three columns.
- **Depth and lines.** The depth buttons were cut to "1…" and "2…" because two controls shared one row; they are stacked now. Arrows are drawn for every requested line (up to five) and get thinner and fainter with their rank.
- **New game does not reset the game.** It opens the form over the running game; nothing changes until Start game is pressed, and Cancel returns to the game as it was.
- **Picture import and board editor (M4a, first version).** Import has a Picture tab: choose, drop or paste a screenshot; the board is found by its grid lines, empty and occupied squares are told apart, pieces are split into two colors and named by silhouette (`packages/vision`, see `docs/IMPORT.md`). The result opens in the new Board editor (also a button on the start and game screens): place, move and erase pieces, side to move, castling, en passant, counters, FEN, flip, and "change all similar pieces" for sets the recogniser does not know. Tests read the owner's five boards: four exactly, the fantasy set with every piece, color and group right and the pieces named by hand.

### M2c-7 Fixes after live testing, round 5 (chat 18, partial)

From the owner's round-5 list (chat 17). The first part of that list was done in chat 17 (no "Leave this game?" prompt, silent analysis stepping, one engine line by default, faster dialog, centred content, stronger touch lean).

- **Move sounds: one for each side, like chess.com.** The "Soft Felt" set is replaced by a wooden "Wood" set (`tools/sounds/generate.py`, original, CC0): a 2 ms contact click and four quickly damped resonances (330 Hz up to 2.2 kHz), low-passed at 5.2 kHz. A plain move has one fixed sound for the player (`move`) and a slightly higher, lighter one for the opponent (`move-opponent`); capture, castle, check, promotion, start, end and illegal are shared. There are no random variants and no pitch or level jitter any more (`move-2..5`, `capture-2..5` are gone). Against the engine the player's side is the human's; with two players White's moves use `move` and Black's `move-opponent`; in analysis a newly played move follows the same White/Black rule. Measured (not heard): move peaks at -10.4 dBFS, falls 40 dB in 134 ms, centroid 716 Hz. New `audio/sounds.test.ts`.
- **Export video now contains the piece movement.** Reproduced with the new `tools/e2e/export-video.py` (records a clip, decodes the downloaded file): the old clip had one still picture per move (5 packets for 4 moves). Causes: a canvas stream that samples by itself delivers a frame only when the browser composites the canvas, and a software VP9 encoder drops most frames of a canvas that changes every frame. Fixes in `ExportDialog.tsx`: the recorder is fed by hand (`captureStream(0)` + `requestFrame()` after each picture, then one rendering step is awaited so two pictures never share a frame), a glide is drawn as 12 pictures with pacing (`GLIDE_STEPS`; a slow device gives a slower glide, never a jump), VP8 is tried before VP9, and a last frame is pushed before `stop()` so the final position is held. The preview is unchanged (it still follows the clock). Result in the sandbox: 49 frames and 7.5 s for four moves (each frame costs 40 to 60 ms there, an 82 KB SVG per picture, so glides play in slow motion on that one CPU).
- **Classic pieces: knight, bishop, queen and king redrawn.** The knight is a slim horse head (long neck, small ears, tapered muzzle, two mane lines), original and not derived from the logo knight (the logo is cburnett-derived and must stay out of the piece sets). The bishop has a thin waisted stem on a narrow foot, the queen a gown that flares to the widest foot with a hem line, the king a rounded barrel body with a belt; the rook keeps its straight sides and the pawn its single low foot, so no two lower halves look alike. 22 piece tests pass; checked on a rendered sheet.

### M2c-6 Fixes after live testing, round 4 (chat 16)

Everything below came from the owner's test of `CheZZ-m2c5.zip`.

- **New game dialog no longer expands as it opens.** Cause: `Morph` measured its content in a layout effect, which runs before `Dialog` opens the native `<dialog>`; a closed dialog has no size, so the box started at 12 px and then grew to 608 px (the visible "expanding" animation). `Morph` now waits for the first real size (content with no client rects is skipped) and applies it without a transition; later changes animate as before. This also covers screens that are mounted while `hidden`.
- **New game dialog no longer appears behind the board.** Cause: during a view transition the named board (`view-transition-name: board`) is painted above the page snapshot, and the dialog (part of the new snapshot) was behind it until the transition ended. `ui/transition.ts` exports `transitioning`; `HomeScreen` opens its dialogs only when it is false, so the board glides first and the dialog then fades in over it.
- **Game buttons keep their text off the borders.** With five buttons (Draw in two-player games) the 54 px cells were narrower than the labels. Labels now wrap under the icon (balanced) with at least 5 px to the border, the row is 60 px high with four or five buttons, and the Draw cell is always in the row as a column that opens and closes (`0fr` to `1fr`), so switching between engine and two players slides the other buttons aside.
- **Single-file build now includes the engine.** `CheZZ.html` carries the lite single-thread Stockfish and runs it from a `blob:` script; the engine file is embedded in that script and answered by a small `fetch` shim, because a worker started from a `file://` page cannot fetch a `blob:` URL made by the page. Bot play, analysis and game review work from disk (`tools/e2e/single-file.py`). `vite.single.config.ts` has the `?base64` embed plugin and swaps `engine-files.ts` for `engine-files.single.ts`.
- **Updates reach the owner.** The update toast was drawn behind the New game dialog (dialogs are in the top layer), so a waiting service worker went unnoticed and the old version kept running. On the start screen a waiting update is now applied at once (nothing can be lost: an unfinished game is saved and offered again); during a game or an analysis the toast stays for two minutes and the update is applied when the person is back on the start screen. Settings shows the build (`CheZZ build M2c-6 · date`) so it is clear which version is running.
- New scripts `tools/e2e/dialogs.py` and `tools/e2e/single-file.py`.

### M2c-5 Fixes after live testing, round 3 (chat 15)

Everything below came from the owner's test of `CheZZ-m2c4.zip` (with the original `CheZZ.html` and a screenshot attached).

- Sounds: new "Soft Felt" set (`tools/sounds/generate.py`, original, CC0). The old set was a hard 0.1 ms click peaking at -2.7 dBFS on every move; the new move sound has a soft 2-8 ms attack, no energy above 3 kHz, peaks near -11 dBFS (move) and -8 dBFS (capture), and its body sits at 215 Hz and up so phone speakers still play it. Five variants of move and capture (was three). The player never picks the same recording twice in a row, varies pitch (+-6%) and level a little, and ignores a repeat of the same effect within 90 ms, so stepping quickly through a game cannot rattle.
- Classic pieces redrawn so the six kinds differ at a glance: a short round pawn on a single low foot, a slender bishop with a ball finial and a slanted cut, a queen with five ball-tipped points, a king with a thick cross over a broad domed crown, a rook with fold lines. The knight is unchanged.
- Export dialog follows the original: tab strip, one panel per format, the Video panel with canvas, three transport buttons (back, play and pause, forward), "Move i / n · clip a-b" label, a trim bar with two draggable handles and a playhead (press the bar to move the playhead), a progress bar that opens while recording and the two download buttons. Stepping, jumping, playing and recording all glide the pieces (220 ms by hand, 380 ms in a clip), backwards as well as forwards.
- Every change of size animates (new standing rule 11 in progress.md). `ui/Morph.tsx` provides `Morph` (a box whose height follows its content), `Swap` (old content fades out, new fades in, the box resizes) and `Collapse` (something that opens and closes in place). `Dialog` wraps its content in `Morph`, so every dialog resizes smoothly (tab changes, options that appear, wrapping text). Also used for the claim-draw row, the status cards, the review panel, the engine lines and the analysis notice. Measured: the export dialog goes 342 → 433 → 591 → 639 px over about 300 ms when switching from PGN to Video, where it used to jump.
- Flipping the board and then opening the analysis board keeps the orientation (`analyseGame(game, flipped)`).
- Arrow colors swapped: the engine's first choice is blue, the other lines orange.
- One Analysis button. The top one (Analyse) and the bottom one (Analysis) opened the same board, so the top one is gone and the bottom one takes its icon. The result dialog says "Analysis" too. It is no longer locked mid-game against the engine, as before.
- The game's buttons fill their row: Take back, Flip board, [Draw in two-player games], Resign and Options, with Options at the right. The row sizes its columns to the buttons (no empty cell). Claim draw opens as its own full-width row with an animation when a claim is possible.
- Continue-your-game dialog: the board behind it no longer fades in with the dialog (the board frame had a 0.5 s entrance fade that overlapped the dialog's own fade, so the board looked dim and grey for a moment). The board is drawn at its final colors from the first frame. Starting, resuming and leaving a game now use the same view transition as the analysis board, so the board glides instead of blinking.
- Mobile: making a move no longer scrolls the page down to the move list. `scrollIntoView` scrolls every ancestor; the move lists now scroll only themselves (`ui/scroll.ts`).
- Versions: vite 8.4.0, vitest 5.1.2, eslint 10.16.0, @types/node 26.6.11 (the rest was current).
- `tools/e2e` scripts updated for the new flow (a started game replaces the home board through a transition; the foot button is "Analysis"); all pass.

### M2c-3 Fixes after live testing: restored features, layout, sounds, levels (chat 13)

Everything below came from the owner's test of `CheZZ-m2c2.zip` against the original `CheZZ.html`.

- Layout: the top bar no longer reserves a full-width strip. The brand sits at the left edge and the buttons at the right edge (no centred 1560 px column); the board column uses the full height of the window whenever the corners are free. `app/top-fit.ts` measures the real boxes: both free → full height; only the side panel meets the buttons → the board keeps the full height and the panel starts below them (`--panel-offset`); the board would meet a corner (narrow windows, phones) → everything starts below the bar. Boards grew by 30 to 50 px at 1280 to 1680 px wide.
- Flip board works: pieces that stay on their squares were never moved when the orientation changed; they now glide to their new places.
- Face to face is one option, in two-player games only: it switches to the Symmetric pieces. The Seating section, "turn the board after each move" (`autoFlip`) and the turned far-side strip and pieces are gone.
- Strength: levels now run from 100 to 3190 (the slider stops at 100, was 500) with presets Beginner 250, Novice 500, Casual 800, Club 1100, Intermediate 1400, Advanced 1800, Expert 2200, Master 2700, Maximum 3190. Below 500 the engine searches one or two plies over (almost) every legal move and the draw flattens; see `docs/ENGINE.md` for the measured numbers.
- Unfinished game: every move is saved (`storage/saved-game.ts`); opening the app offers "Continue your game?" with the opponent, the number of moves and the clocks. A finished game, "New game" or starting another clears it. Games played on from an imported position keep their starting FEN.
- Analysis board from a game (and the foot button on the play screen) opens the current game on its last move, not an empty board. Opening and closing it is one view transition (the board glides between the two layouts) instead of a hard swap plus an entrance animation that made it blink (`ui/transition.ts`).
- Analysis move list: the main line is in two columns (number, White, Black) like the move list while playing; variations stay as indented inline blocks, and a Black move after a variation starts its own row marked "1…".
- Export restored (`features/play/ExportDialog.tsx`): PGN (copy, .pgn), FEN of the position on the board (copy, .fen), Image (PNG of the board in the current colors and pieces, copy or download) and Video (replay clip with start and end sliders, WebM and MP4 where the browser can record it).
- Import dialog: live "Detected: PGN · N half-moves / FEN position" line, load a file (.pgn, .fen, .txt), paste or drop anywhere in the window, and a second action, "Play from here", which opens the new-game dialog to play on from the imported game or position (`pendingGame`, `PlaySession` `game` option). The image tab and board editor are still to come (M4).
- Dragging: the original's follow-the-hand motion is back: the piece trails the pointer with a little lag and leans with the direction and speed of the hand, then relaxes (`BoardView`, `--tilt`). The grow-and-shrink "pop" after a move is removed.
- Captured pieces are shown on each side's strip with the material lead (`features/play/captures.ts`), and follow the position when stepping through the game.
- Sounds: move and capture sounds were silent because the sound effect never re-ran after a move (it only watched the game outcome); fixed, and the analysis board now plays them too. A new illegal-move sound. The sound set is synthesised again with a more realistic model (click, board resonances, small room) in three variants per move and capture (`tools/sounds/generate.py`); drop recordings under the same names to use your own.
- Tests: 280 (11 new: captures, saved game, session save/restore and play from a position, the new strength levels). `tools/e2e/two-player-face-to-face.py` follows the new face-to-face option.

### M2c-2 UI redesign: analysis board, review panel, import and settings dialogs (chat 12)

- Analysis screen rebuilt on the play screen's shell: top bar, player strips (names, Elo and event from the PGN headers, side to move lit), the framed board with the evaluation bar beside it (above it on phones), and a panel of cards: status, engine, game review, moves with the tree tools, board tools, settings and close.
- Engine card: switch, depth readout with a thinking dot, folding options (lines, depth, arrows) and the lines with score badges and faded move text. Review card: effort selector, styled progress with cancel, evaluation graph, verdict, an accuracy pair for both sides and a folding move-quality table. Close review sits next to "Review again".
- Import dialog: drop zone (drop a .pgn file onto the box), file picker, game-count chip, inline error. Settings dialog: sections (pieces, board, sound, analysis), switches, volume read-out, and the analysis settings (lines, depth, effort, arrows) next to the others.
- New: `ui/Switch`, compact and label-less `Segmented`, `features/analysis/options.ts` (shared option lists), `updateAnalysis` in settings, eval colors as tokens, six icons (trash, up, line, copy, folder, pulse), 44 px touch targets on touch screens (`pointer: coarse`).
- `tools/e2e/screens.py` also captures the analysis states (options, replace and import dialogs, review running and done, the mistake, settings). `review.py` uses the new effort control. All six e2e scripts and the 270 unit tests pass.

### M2c-1 UI redesign: design system, home and play screens (chat 11)

- `docs/DESIGN.md`: measured inventory of the original `CheZZ.html` (palette, type, radii, shadows, layout, every animation) and the design system built from it.
- Design system: `theme/{tokens,global,components,layout}.css` (tokens incl. motion, hatch + glow background, scrollbars, focus ring, `prefers-reduced-motion`), `ui/` components `Icon`, `Menu`, `Segmented`, `Dialog` (animated close, sticky actions), `toast` (with action), `TooltipHost` (styled tooltips for every `title`), `PiecePreview`.
- Screens: the app opens on the board with the **New game dialog** over it (replaces the separate start page; `SetupScreen` removed, `HomeScreen` + `NewGameDialog` added). Play screen rebuilt as in the original: top bar (board colors, piece set, sound), framed board, player strips with active glow, thinking dots and clocks, status card, controls, move list with navigation, footer (Import, Analysis board, Settings), "viewing move" bar over the board, result dialog with mark.
- Board motion: 250 ms piece slide, landing pop, capture shrink + fade, highlights and legal-move dots as in the original. Board colors Green, Walnut and Slate now use the original's colors.
- `tools/e2e/screens.py` (screenshots of 11 states on phone and desktop); the other smoke scripts updated to the new selectors. Behaviour unchanged: 270 tests pass.
- Not yet redone: analysis board, review panel, import dialog (still the old look; next chat).

### M2b-2a Review UI

- Game review on the analysis board: a "Review game" button rates every move of the line that holds the cursor (a variation is reviewed from the start position to its end). Effort: Quick, Standard or Deep (new setting `analysis.reviewEffort`, settings version 3, older settings migrate with the default). A pool of single-thread engines runs the positions in parallel (`createReviewPool`), with progress, cancel, and a retry that continues from the cache.
- Live analysis steps aside while a review runs (the person's own on/off choice is kept) and resumes afterwards; the evaluation bar follows the review while live analysis is paused.
- Results: evaluation graph (White's winning chances; fills in while the review runs; select or drag to move the board; mistakes and blunders marked), a rating symbol next to great moves, inaccuracies, mistakes and blunders in the move list, the same mark on the board square of the last move, a verdict for the current move (rating, evaluation before and after, the engine's choice), "Show best move" (adds the engine's choice as a variation), "Previous / Next mistake" (mistakes and blunders), and a summary per side (accuracy, average loss, count per rating; folded by default on a phone).
- The desktop side column now scrolls instead of clipping when the review panel is open.
- Tests: 24 new (review controller and session with a fake engine pool, rating presentation, formatters, settings migration); browser smoke test `tools/e2e/review.py` against the real Stockfish.

### M2b-1 Analysis board

- Analysis board (`apps/web/src/features/analysis`): opened from the start screen ("Analysis board", "Analyse a game"), from a finished game (result dialog and toolbar) and, in two-player games, at any time. Board with legal-move play, evaluation bar, live engine lines (1 to 5, depth limit or no limit, clickable moves, arrows for the best moves), move tree with variations (new moves become variations; delete from here, move up, make main line), copy PGN and FEN, flip, keyboard navigation.
- Open a game from pasted PGN/FEN text or a file; the first game of a multi-game text is used and skipped lines are reported.
- Analysis runs on its own engine (`createAnalysisEngine`: 96 MB hash, up to 4 threads) so it never interrupts a game in progress; results of finished searches are remembered while stepping through the game.
- Board: `BoardController` interface (play and analysis share the board), arrow layer with its own update path, so engine updates do not cancel a drag.
- Settings version 2 adds `analysis` (lines, depth, arrows); older settings migrate with defaults.
- `@chezz/analysis`: `pvMoves` (principal variation as UCI, SAN and move-number label).
- Tooling: pnpm 12.21.0 to 12.23.0, typescript-eslint 8.73.0 to 8.74.0 (still requires TypeScript below 6.1, so lint stays on 6.0.3, see ADR 0002).
- Tests: 34 new (analysis session with a fake engine, import parsing, score formatting, settings migration, `pvMoves`); browser smoke test `tools/e2e/analysis.py`.

### M2a Analysis engine layer

- `@chezz/analysis`: `analyzePosition` (MultiPV, streaming snapshots, abortable, every score from White's point of view), `pvToSan` / `formatPv`, and `reviewLine` for full-game review on an `EnginePool`: one search per distinct position, finished and cached positions need no engine, progress and per-position callbacks for a live graph.
- Move rating by win-percentage lost: best, excellent, good, inaccuracy, mistake, blunder, plus great (an only move that does not already win) and forced; accuracy and average centipawn loss per side; presets `quick`, `standard`, `deep` (100 k / 400 k / 1.5 M nodes).
- `EvalCache` interface with `MemoryEvalCache`; a failed or aborted review resumes from the cache.
- Tests: 59 unit tests with a deterministic material engine and 4 integration tests against the real Stockfish 19 (mate scores for Black, streaming and abort, a full short-game review with a found blunder, review served from the cache).
- `@chezz/engine` now exports its Node test transport as `@chezz/engine/testing/node-transport` for other packages' integration tests.

### M1b Play UI

- `@chezz/pieces`: piece-set model (silhouette parts with one clean outline, lines, marks), renderer, validator, and the first two original CC0 sets: Classic and Symmetric (point-symmetric; its knight is a double-headed horse). Tests rasterise every Symmetric piece and check that it looks the same turned upside down.
- Web app: start screen (engine or two players, color, engine strength as approximate Elo with presets, time control presets and custom, face to face, auto-turn), play screen with drag and tap moves, animation, legal-move dots, last move and check highlights, coordinates, promotion picker, flip, take back, resign, claim draw, agreed draw (two players), move list with navigation (buttons, arrow keys), result dialog with rematch.
- `PlaySession` (DOM-free, tested): game, clock (starts after White's first move, increment, flag timer), engine opponent behind a `MoveSource`, take back with clock restore, minimum thinking time, thinking budget from the clock, failure and retry.
- Engine in the browser: bundled lite builds served from `public/engine` (copied by `tools/copy-engine.mjs`), multi-thread build when cross-origin isolated, automatic fall back to single-thread. Verified in Chromium, including offline play from the service worker cache.
- Settings: versioned and migrated (`storage/settings.ts`): piece set, four board color themes, coordinates, legal moves, animations, sound, volume, last start-screen choices.
- Sound: seven original CC0 effects (move, capture, castle, check, promote, game start, game end) synthesised by `tools/sounds/generate.py`, played through Web Audio after the first tap.
- Brand mark: gap between the knights widened again (9% to 13%).

### Brand mark

- The gap between the two knights was widened a little more (9% to 13% of the large knight's height, about 26 px to 37 px at 512 px) after owner feedback. Regenerated with `pnpm icons`.

### M1a-2 Engine package

- `@chezz/engine`: `UciEngine` over a `UciTransport` (Web Worker transport included), UCI parsing and command building, option clamping to what the engine advertises, stop / abort / supersede semantics, failure and shutdown handling.
- Strength policy: `UCI_LimitStrength` / `UCI_Elo` from 1320 to 3190 with node caps, a fixed-node maximum level, and a MultiPV sampling layer from 500 to 1319.
- `EnginePool` for batch analysis, build manifest and `selectBuild`, `PackLoader` for the chunked, verified, resumable strong-engine download, `tools/split-engine.mjs` to prepare the chunks.
- Tests: unit tests with a scripted engine plus integration tests against the real Stockfish 19 lite engine (mate in one and two, MultiPV with WDL, node limits, stop, no-legal-move, pool, strength ordering).
- Brand mark: the gap between the two knights was widened slightly (5% to 9% of the large knight's height) after owner feedback.

### M1a-1 Core package, brand mark revision

- Brand mark: the two knights now sit together (small knight tucked against the large one, fixed clear gap of 9% of the large knight's height, widened slightly from 5% after owner feedback) instead of in opposite corners. Layout is computed from the silhouettes in `tools/icons/generate.mjs` (`LAYOUT.gap`, `LAYOUT.angle`).
- `@chezz/core`: `Game` (cursor, variations, take-back), `MoveTree`, `ChessClock` (injected time source), outcome rules (checkmate, stalemate, material, 3-/5-fold repetition, 50-/75-move, timeout, resignation, agreement), PGN import/export with variations, comments and glyphs, and position helpers (FEN validation with reason codes, castling as a two-square king move, promotion detection, UCI conversion).
- Tests: perft on six reference positions, en-passant regression, repetition, clocks, PGN round trips and error handling.

### M0 Foundation

- pnpm workspace, strict TypeScript, ESLint with package-boundary rules, Prettier, Vitest.
- Vite + Preact web shell, PWA skeleton (manifest, prompt-based updates), i18n catalog, single-file build.
- Docker, nginx, Caddy, Vercel and Cloudflare configs; CI and release workflows.
- New brand mark: the original CheZZ knight (eye and nostril as holes), shown as a large knight (bottom left) and a small one (top right).
- Naming rule documented in `docs/UI_COPY.md`: the product is always written CheZZ; lowercase only in technical identifiers.

## M2c-4 (chat 14)

- Sounds bundled and decoded locally (no network requests for audio).
- Start screen shows the saved game behind the resume dialog.
- Board coordinates drawn in the frame; analysis arrows redrawn as one shape in new colors; "Analysis" label.
- Export: equal Copy/Download buttons; video glides pieces between moves.
- Mid-game Options dialog (game type, side, strength).
