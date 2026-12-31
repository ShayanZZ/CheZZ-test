# CheZZ — Rebuild Progress & Handoff

> **For Claude, at the start of every new chat:** read this whole file, then the files named under "Current state". Do not re-plan.
> Before finishing, update §6 and §7 and hand over the project zip and `CheZZ.html`. Older detail is in `docs/HISTORY.md`: search it
> when needed, never read it whole. Keep this file under 60 KB.

Last updated: 2026-12-28 (build `CheZZ-m6u`).

## 1. Standing rules (from the owner, Shayan — apply to every chat)

1. **Always check and use the latest stable version** of every library, tool and engine. Verify with
   `npm view <pkg> version` (and the official site for engines/runtimes) at the start of every chat. Never rely on memory.
   If the latest version is unusable in the sandbox or breaks a dependency, say so explicitly — do not silently downgrade.
2. **Professional product copy.** Write professional names, descriptions and tooltips. The owner's explanations and
   examples are background to understand intent — never paste them into the UI. All strings live in the i18n catalog;
   every non-obvious control has a tooltip; terminology follows `docs/UI_COPY.md`.
3. **Production quality, no re-refactoring.** Public GitHub repo, others will contribute, features will be added later
   (online multiplayer next). Prefer the structure in §4 over shortcuts. Do not copy code from the original
   `CheZZ.html` just because it exists — it was AI-generated, is not trusted, and should be re-done properly.
4. **Multi-chat protocol.** If a milestone does not fit in one chat, split it. At the end of each chat:
   hand over the complete project zip, update §6 and §7 of this file. Report estimated context usage at the end of every
   reply (see §7). Tell the owner when to continue in the same chat vs. start a new one.
5. **Deployment targets:** Vercel, Cloudflare Pages, and a VPS via Docker Compose. Plus a single-file HTML build.
6. **Concise answers.** The owner prefers short responses over long trade-off discussions. Give a recommendation, not a debate.
7. **The owner tests live and reports exact behavior.** When his observation contradicts an explanation, trust the observation.
8. **The name is always "CheZZ"** (capital C, capital ZZ) in everything the owner or a player can see: UI, titles, manifest, docs,
   release and file names (`CheZZ.html`, `CheZZ-m0.zip`, the repo folder `CheZZ/`). Lowercase `chezz` only where npm/Docker/env
   conventions force it (`@chezz/*`, `chezz-web`, `CHEZZ_*`, manifest `id`). Full rule: `docs/UI_COPY.md`.
9. **Never drop a feature of the original when rebuilding or enhancing.** Before calling a screen done, compare it with `CheZZ.html` feature by feature (menus, dialogs and their options, sounds, motion, captured pieces, export/import, resume) and either keep the feature or say plainly that it is scheduled and in which milestone. The owner found export, import options, drag motion, sounds and captured pieces missing in chat 13 and was rightly upset. Any removal needs his explicit OK.
10. **The look of the original `CheZZ.html` is the visual reference and a requirement, not a nice-to-have** (added chat 10). The owner
    built a modern, animated UI with its own menus; the rebuild so far has plain menus, basic buttons and almost no motion, and he rejected it.
    Every new screen uses the design system from M2c (`docs/DESIGN.md`). Judge UI work by side-by-side screenshots against the original, not by
    "it works". The original's _code_ is still not ported; its _look and motion_ are matched.

11. **Every change of size is animated** (added chat 15). Wherever a section grows, shrinks, appears or disappears (dialog tabs, options that
    show or hide, wrapping text, a row that opens, a panel that changes state) it must resize with a transition — never an instant jump and never a
    blink (a fade that restarts, or an entrance animation on top of a view transition). Use `ui/Morph.tsx` (`Morph`, `Swap`, `Collapse`); `Dialog`
    already wraps its content in `Morph`. Check every new screen for this before calling it done.

12. **Everything beside the board lines up** (added chat 23). The side panel starts level with the top edge of the board and ends level with the bottom player strip; the status card sits beside the board's top edge and the foot row beside the bottom strip, and the logo and top-right buttons share the top strip's centre line. One token, `--row-h` (60 px), is the height of the strips, the status card and the foot buttons; never give one of them its own height. After any change to a row height, run the alignment probe (§8, chat 23) at 1920x1080, 1440x900, 1366x768, 1280x720, 1024x768 and 390x844 on the play and analysis screens.

13. **Every hand-over has two files** (added chat 27): the zip (`CheZZ-m2cNN.zip`, source without `node_modules`, `dist` and `dist-single`) and `CheZZ.html` from `pnpm build:single`. Presenting a file costs no context, only one build call, so do it every round, after `pnpm verify` and after the last change.

14. **Nothing is silent and one concept has one control** (added chat 32, after the owner called the engine behaviour "inconsistencies and vague implementations"). (a) When something the person chose cannot run (the full engine fails to start, a download is missing, a feature is unavailable), the screen says so and why, with a way to retry; never fall back quietly and never show a label for something that is not running. (b) A setting that affects several places (the engine level: analysis, games, Settings) is **one** setting with the **same control, names and tips everywhere it matters**; before adding a control to one screen, search for every screen that the same choice touches. (c) Test the app the way a visitor meets it: **with the service worker active** (most e2e scripts block it, which hid the chat-32 bug), with several cores (CDP `Emulation.setHardwareConcurrencyOverride`) and after a reload.

15. **Below the smallest layout everything shrinks in proportion, without limit** (added chat 39, the owner's rule, recorded now). The layout is drawn for windows of at least 320 x 320 px. In a smaller window the whole page is scaled by one factor (CSS `zoom` on `<html>`, `app/scale.ts`, `min(width / 320, height / 320)`), so every part keeps its size relative to the others at any size. New CSS must use `var(--app-w)` and `var(--app-h)` where it would use `100vw`, `100dvh` or a percentage of those (`94vw` becomes `calc(var(--app-w) * 0.94)`); new code that puts a pointer or `getBoundingClientRect` position into a style must go through `toLayout()`. Test: `e2e/shrink.spec.ts`.

## 2. Product decisions (locked)

- **Language / build:** TypeScript (strict) + Vite, pnpm workspaces monorepo
- **UI:** Preact + signals; board rendered imperatively (smooth drag/animation)
- **Rules / PGN:** `chessops` wrapped by `packages/core` (replaces all custom rules code)
- **Engine:** **Stockfish 19** via npm `stockfish` (nmrugg/stockfish.js, GPLv3). Custom engine is dropped.
- **Engine builds:** Lite single-thread (~1.7 MB) precached always. Lite multi-thread (~1.6 MB) auto-used when cross-origin isolated. Full NNUE (~94 MB) = opt-in download, shipped as ≤20 MiB chunks. ASM-JS = last-resort fallback.
- **Difficulty (rebuilt chat 49, m5u):** one depth-and-error model for every level from 100 to just below 3200 (no `UCI_Elo` limiter), labelled as an approximate rating comparable with chess.com and Lichess; 3200 = unlimited engine. Fitted by games between neighbours, against Lichess's computer levels rebuilt with the real engine, and by error shares: `docs/ENGINE.md`, "The human scale".
- **License:** **GPL-3.0-or-later** (Stockfish + chessops are GPL). `LICENSE`, `THIRD_PARTY_NOTICES` (shipped as `LICENSE.txt` / `THIRD_PARTY_NOTICES.txt` beside the app and as a comment in `index.html`; no About screen, removed at the owner's request in chat 46). Original art/sounds: CC0. (Not legal advice.)
- **Piece sets:** Original, license-clean designs. **Keep the Symmetric set** (purpose: two people on one phone, face to face — every piece must look identical from both sides, i.e. invariant under 180° rotation; refine shapes for clarity). Add ~7 more original sets in the styles other games use: Staunton, flat modern, outline, shaded 3D-style, pixel, geometric minimal, figurine.
- **Colors:** Board-theme gallery + custom light/dark squares + hue/brightness/contrast; custom piece fill/outline; highlight/arrow/check colors; exportable presets.
- **Sounds:** Replace the old synthesized beeps with realistic, chess.com-style sound sets: self move, opponent move, capture, castle, check, promotion, game start, game end, low-time warning, illegal move, notification. **chess.com's actual audio files are proprietary — never copy or extract them.** Create original CC0 sounds with the same feel (wooden piece-on-board impact with natural variation, softer UI cues). Sample-based playback (preloaded/decoded WebAudio buffers, short Opus/MP3 files, precached by the PWA, base64-inlined in the single-file build). Sound-set manifests are data, like piece sets (default "Classic Wood", plus alternatives and "Silent"), with master volume, per-event toggles and optional haptics on mobile. The owner judges the sound quality by ear and gives feedback — iterate on it; the set system lets him drop in any CC0/licensed recordings he prefers.
- **Analysis:** Move tree with branches; MultiPV 1–5; full-game review (win-probability classification, accuracy %, ACPL, eval graph); retry / learn-from-mistakes; opening names; Lichess-style settings; parallel review via pool of single-thread workers (no COOP/COEP needed).
- **Game library (chosen feature):** Every game auto-saved; list/search/filter/sort; open any game in Analysis; run review later (background queue); attach cached analysis to the game; bulk PGN import, export selection; storage meter. IndexedDB.
- **PWA:** Precache app + lite engine + assets with a "Preparing offline mode" progress screen; opt-in strong-engine pack in its own cache + persistent-storage request; auto-update on launch when online, applied between games, never mid-move.
- **Single-file:** `pnpm build:single` → `CheZZ.html` (everything inlined incl. lite Stockfish). Built by CI on each release and attached to the GitHub Release. No service worker, no multithreading. Verify from `file://` in Chromium/Firefox/WebKit.
- **Image import:** Postponed. v2 later: screenshots only (small trained model). Photos of physical boards: dropped by the owner.
- **Multiplayer:** Not built now. Seams only: `MoveSource`, `protocol` package, `apps/server` scaffold.
- **Icon & logo:** The **original CheZZ knight** (cburnett-derived; attribution in THIRD_PARTY_NOTICES) is kept for the icon only, after the owner rejected a new from-scratch knight ("the icon got worse"). Adjusted to look like a Z: head moved 1.2 units left, flat full-width base bar, seam closed. The mark is **two knights: large bottom-left, small top-right** (like his ZZ icons; references `icon128*.png`). Flat brass `#d4a94e` on `#122019`. Source `assets/brand/knight.svg`; `pnpm icons` regenerates everything. chess.com artwork must not be used (proprietary). Piece sets in the game still must be original. Same artwork is the single source for the favicon, PWA/maskable/Apple icons and the in-app logo (`BrandMark`). (history of the drawing: docs/HISTORY.md; source of truth is `assets/brand/knight.svg`.)

**Main-screen controls (chat 39, the owner asked for the best arrangement and left the choice to us):** the top bar holds the controls of the app itself (Appearance, Sound, Settings; icon only); the panel's bottom row holds what is done with games and positions (Library, Import, Export, Board editor, Analysis; labelled). Appearance is one button with one list (board colors as swatches, piece sets as previews), replacing the two menus; Settings, Board still holds the same choices and the custom colors. The analysis screen's bottom row is Library and Close analysis. Do not add a fifth top-bar button: it does not fit at 320 px.

Suggested-feature backlog (priority order after v1.0): shareable position/PGN links · board arrows & circles saved in PGN ·
keyboard move entry + screen-reader support + color-blind-safe themes · premove / touch move-confirm · puzzles (verify dataset license) ·
Chess960 (chessops supports it) · training modes · bot personalities · stats dashboard · online multiplayer (friend-by-link first) ·
image import v2 · store wrappers.

## 3. Versions

Exact pins live in the `package.json` files; releases younger than 14 days are not adopted. Check `pnpm outdated -r` and
`npm view <pkg> time` at the start of each chat. Node 26 (27 is alpha), pnpm 12.26.0. **preact 11.3.0 adopted on 2026-12-19.**
Held, with the day each becomes eligible: @types/node 26.6.12, stockfish 19.0.2, @playwright/test 1.66.0 and
@preact/signals 2.12.0 (all 12-24), eslint 10.17.0 (12-25), prettier 3.10.3 and typescript-eslint 8.76.0 (12-28), vite 8.4.4 (12-29),
pnpm 12.30.1 and typescript 7.1.2 (12-31). `typescript` 6.0.3 in `packages/config` is deliberate (lint only).

## 4. Target architecture

```
CheZZ/
├─ apps/
│  ├─ web/            Vite + Preact PWA
│  │   src/{app,features/{play,analysis,library,editor,settings},ui,theme,audio,storage,i18n,pwa}
│  └─ server/         scaffold only (multiplayer WebSocket rooms, later)
├─ packages/
│  ├─ core/           chessops wrapper: Game, MoveTree, clocks, results (no DOM)
│  ├─ engine/         Engine interface, Stockfish UCI worker, StrengthPolicy, worker pool, engine-pack loader
│  ├─ analysis/       review pipeline, classification, accuracy, openings
│  ├─ protocol/       typed client/server messages
│  ├─ pieces/         piece-set manifests + SVGs + validator
│  ├─ vision/         reads a position from a screenshot (grid, squares, colors, shapes; no DOM)
│  └─ config/         shared tsconfig / eslint presets
├─ deploy/            Dockerfile, docker-compose.yml, Caddyfile, nginx.conf, vercel.json, cloudflare/_headers
├─ tools/             build-single, split-engine, icon generation, size guard
├─ docs/              ARCHITECTURE.md, ENGINE.md, PIECE_SETS.md, DEPLOY.md, UI_COPY.md, ADRs
└─ .github/           workflows, issue/PR templates
```

Design rules: `MoveSource` interface (Human / Engine / Remote / Replay) · `Engine` interface behind Stockfish ·
themes and piece sets are data (folder + manifest) · versioned settings schema with migrations · one store + controllers,
board is a pure view · i18n from day one · package-boundary lint rules (packages never import apps; `core` has no DOM).

Hosting notes: Cloudflare Pages caps single files at 25 MiB → CI size guard; full Stockfish (~94 MB) ships as ≤20 MiB chunks.
Multithreaded engines need `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`
(provide headers for Vercel, Cloudflare, nginx; app auto-detects `crossOriginIsolated`). PWA needs HTTPS (Caddy profile on VPS).

**M0 deviations from the tree above:** `vercel.json` is at the repo root (Vercel reads it there); Cloudflare's `_headers` is in
`apps/web/public/` (must land in the build output); `assets/brand/` holds the icon source; `tools/` has `icons/generate.mjs`,
`size-guard.mjs`, `finalize-single.mjs`; the web app has `vite.shared.ts` (manifest + isolation headers) and `vite.single.config.ts`.

## 5. Original `CheZZ.html` (UX reference only, do not port the code)

Features to re-implement properly (UX worth keeping): dark-green visual identity · vs-engine and two-player modes · face-to-face seating ·
mode switch mid-game · clocks with presets + custom · undo/redo/flip/resign/hint · eval bar · board editor (FEN, castling, ep, clocks) ·
PGN/FEN import · export PGN/FEN/image/replay video · sound effects (to be replaced, see Sounds in §2) · save/resume · drag & drop · promotion dialog ·
responsive layout · keyboard shortcuts.

## 6. Milestones (detail in `docs/HISTORY.md` and `docs/CHANGELOG.md`)

- [x] M0 Foundation
- [x] M1a-1 Core package
- [x] M1a-2 Engine package
- [x] M1b Play UI
- [x] M2a Analysis engine layer
- [x] M2b-1 Analysis board
- [x] M2b-2a Review UI
- [x] M2c-1 UI redesign: design system + home and play screens
- [x] M2c-2 UI redesign: analysis board, review panel, import + settings dialogs
- [x] M2c-3 Fixes after live testing
- [x] M2c-4 Fixes after live testing, round 2
- [x] M2c-5 Fixes after live testing, round 3
- [x] M2c-6 Fixes after live testing, round 4
- [x] M2c-7 Fixes after live testing, round 5
- [x] M4a Image import + board editor, first version
- [x] M2c-8 Fixes after live testing, round 7
- [x] M2c-9 Fixes after live testing, round 8
- [x] M2c-11 Fixes after live testing, round 10
- [x] M2c-12 Fixes after live testing, round 11
- [x] M2c-13 Fixes after live testing, round 12
- [x] M2b-2b Review extras (the owner may still tune `DEFAULT_THRESHOLDS`)
- [x] M2d Strong engine pack
- [x] M2d-2 Which engine is running
- [x] M2d-3 Engine levels and start-up
- [x] M3-1 Board colors
- [x] M2d-4 Engine start behind the service worker, one engine level, toast
- [x] M3-2 Piece, mark and arrow colors, palettes, color presets
- [x] M3-3 Settings in tabs, solid dialog button bar
- [x] M3-4 Engine and Analysis in one Settings tab, first extra piece set (Modern)
- [x] M3-5 Modern fixes, Geometric piece set, sound extras
- [x] M4-1 Game library, first slice
- [ ] M3 Appearance & Sound
- [x] M4-1b Owner's round on the library and the main screen
- [x] M4-2a No "Back to the game" over a finished library game; reviews kept with saved games
- [x] M4-2b First slice: board marks and arrows, library order by accuracy, queue dot
- [x] M4-2b Second slice: capture animation, editor on the current board, reviewed games back at once
- [x] M4-2b Fourth slice: Maximum budget, plain Engine copy, capture effect in the clip
- [x] M4-2b Fifth slice: interface animation and About
- [ ] M4 Library, Editor, Import/Export
- [x] M5-1 Accessibility first slice, About removed
- [x] M5-2 Browser tests: every check runs from `pnpm e2e`
- [x] M5-3 Docs review, focus and zoom spec, content-hashed engine chunks, release candidate 1.0.0
- [x] M5-4 Piece-set tiles equal, Figurine set, engine levels measured against published error rates (no level change yet)
- [ ] M5 Release hardening

## 7. Current state

**`CheZZ-m7e` (chat 62, 2027-01-01):** release check done: `pnpm verify` with engine files, all 80 browser tests, Docker build
steps rehearsed without Docker, `wrangler deploy --dry-run`. Cactus lines matched to the bishop (2.1), its pot hairline gone,
bolder Crescent preview; Dockerfile pnpm pin fixed; docs updated. 3 build-tool advisories wait for the 14-day rule (01-08).
**Next:** owner tests Safari, Firefox and a phone, deploys with the `docs/DEPLOY.md` checklist, green CI, tags v1.0.0.

**`CheZZ-m7d` (chat 62):** m7c plus Add/Remove colors button labels, spacing, a test for saved piece colors. Open: the
Crescent tile preview is faint; a hairline sticks out beside the Cactus bishop pot (older).

**`CheZZ-m7c` (chat 62):** smaller pawns in Crescent, Origami, Deco, Stencil, Alien; finer Cactus edges; darker Swim green;
Deco knight base aligned; new set and board order; Pieces tab first; Sand & forest preset and saved custom piece colors;
American spelling everywhere (owner's rule: write "color"). **Next:** owner's test.

**`CheZZ-m7b` (chat 62):** Crescent redrawn as open line art (own knight, not the logo's); Origami, Deco and Stencil sets
(`sets/modern.ts`), 20 sets; boards Plum, Olive, Mocha and Crescent (the image's colors). **Next:** owner's test.

**`CheZZ-m7a` (chat 62):** new **Crescent** piece set (`sets/crescent.ts`, own line drawings in the style of an image the owner sent;
the knight is deliberately not a copy) and a **Cream & charcoal** piece color preset. **Next:** owner's test.

**`CheZZ-m6z` (chat 62):** all 16 `pnpm audit` advisories fixed (lint and build tooling only) with `overrides` in
`pnpm-workspace.yaml`; `docs/ANALYSIS.md` rating rules rewritten from the code. **Next:** owner's test (Safari, Firefox, phone),
deployment checklist in `docs/DEPLOY.md`, green CI, tag v1.0.0. typescript 7.1.2 and Playwright 1.66.1 qualify on 12-31.

**`CheZZ-m6y` (chat 62):** review table scaled to the panel's text, Book now after Good; move-list marks centred and glyphs inset;
**Dusk** board added; Settings tabs are Board (board colors, display, highlights, arrows, color preset), Pieces (set and colors),
Sound, Engine, with Restore per tab. **Next:** owner's test, then tag v1.0.0.

**`CheZZ-m6x` (chat 62):** four boards added (Eucalyptus, Navy, Graphite, Burgundy), Ice removed (saved Ice becomes Slate); Appearance
shows four per row; Settings shows the version only. Review table follows the owner's screenshot (ten rows, own icons); **Miss** is back
as our own rule on top of Chesskit (`classify.ts`); every rated move has a board mark; forced moves count as Best in the table.
Opening data checked against upstream (3,865 of 3,865); editor has an Openings picker (`openings-lines.ts`, never grep or print it).
`pnpm verify` passes (580 tests); browser tests and a visual check not done. **Next:** owner's test, then tag v1.0.0.

**`CheZZ-m6w` (chat 61):** owner approved the SVG traces; they replace the PNGs in `sets/owner-art.ts`. Added board sliders
(`settings/BoardTune.tsx`), gzipped Stockfish in `CheZZ.html`, new tagline "even offline", CHANGELOG filled from m6k. Trimming
ONNX Runtime was not done (needs a source build). **Next:** owner tests, checks deployments, tags v1.0.0.

**`CheZZ-m6v` (chat 61):** screenshot import matches CheZZ's own sets by color thumbnails (`vision/src/templates.ts`, data from
`tools/vision/build-model.mjs`: rebuild after any art change). Checked at 56, 72, 90, 110 px. Owner confirmed the picture rights.
`CheZZ.html` (23 MB) is mostly Maia (12.7 MB) and ONNX Runtime (5 MB); shrinking it is offered, not asked for.

**`CheZZ-m6u` (chats 60-61):** piece sets frozen (owner: good for now; duck previews closed). Version 1.0.0. Eligible updates applied.
Regal, Heraldic, Swim screenshot reading is `it.fails`. Picture art is fetched on demand (`sets/pictures.ts`; anything drawing pieces
calls `watchPictures()`); main chunk 1.07 MB / 0.44 MB gzip. Phone tile heights fixed. `docs/ENGINE.md` updated. **Next:** owner:
confirm picture rights, final test, check deployments, tag v1.0.0. Tagline ("online or offline" may suggest online play) awaits his answer.

**`CheZZ-m6t` (chat 59):** owner's set order; picker shows four per row. Duck king and queen options sent as preview (heart-shaped wings, Regal style), awaiting his pick; game pieces unchanged.

**`CheZZ-m6s` (chat 58):** picture sets recolored to game colors; Swim rook back to shorts, pawn and knight shorts cut to their outlines; duck king original and window rook; larger cactus rook and bishop. Awaiting review.

**`CheZZ-m6r` (chat 57):** Regal, Heraldic, Alien and the Cactus bishop now use the owner's picture files (`sets/owner-art.ts`); confirm artwork rights before any public release. Swim wear is the original rook shorts refitted (`swim-wear.ts`). Screenshot-import tests fail for some sets.

**`CheZZ-m6q` (chat 56):** Regal, Heraldic, Alien added (own vectors after the owner's references); emblem, duck, cactus, Formal knight and Swim fixes. Awaiting owner review.

**`CheZZ-m6p` (chat 55):** emblem king, duck king/queen/rook/knight, cactus bishop/king, Swim rook/pawn/knight redone. **Open:** three new sets from `Sets.zip` (see below). Piece sheets: one row per set, 6 white then 6 black.

**`CheZZ-m6o` (chat 54):** Modern, Geometric, Crystal removed; Casual renamed Swim (green, resized); duck pawn, knight, bishop, rook; beach pawn; cactus bishop and king; Ornate raised gold, pawn line removed; Emblem king cross. **Still open:** (1) add three sets from the owner's `Sets.zip` (Alien: only king, queen, pawn given; draw the rest; "Set 1" name Regal, crescent-star on king and bishop replaced by +; "Set 2" name Heraldic), own vectors, not traced; (2) Swim: redesign knight and its shorts, pawn and knight in shorts like the rook's old ones, rook in a tank top; (3) owner picks duck king/queen from `CheZZ-duck-royals.svg`. (4) One vision test fails: screenshot import reads the duck bishop as a king and the duck king as a pawn.

**`CheZZ-m6n` (chat 53, fourth round):** Casual king, queen, rook and bishop are now traced from the owner's images (`tools/pieces/trace-casual.py`, refs in `tools/pieces/ref/`); knight (vest) and pawn (polo) are drawn in the same style with garments clipped to the shape. New **Crystal** set: faceted pieces computed in `sets/crystal.ts` (`PieceArt.facets`). **Next:** owner's verdict on both; middle tones for other sets still open.

**`CheZZ-m6m` (chat 53, third round):** Ornate knight and plinth are traced from the owner's images (`tools/pieces/trace-ornate.py`, `tools/pieces/ref/`), shafts meet the plinth, no dot on the pawn. Casual is now chess silhouettes in blue swimwear and shorts (`PieceArt.cloth/trim`), replacing the green figures; keep blue small on kings and rooks or the recogniser takes white for black. Beach: rook reverted, knight belly lines back, king rays, queen crown line and surfboard stripe meet their outlines. Cactus knight eye dark again. Formal: queen head is one circle under the hat (`PieceArt.over`), king pockets back, square rook pockets and placket line, no grey on the knight. 3D: same light on every piece, rounded rook rim. **Next:** owner's verdict; middle tones for other sets still open.

**`CheZZ-m6l` (chat 53, second round):** Outline removed; new **Casual** set (green clothes via `PieceArt.leaf`); **Ornate** redrawn with `golds` trim on patterned plinths; 3D rook/knight taller, new knight head and mane, left key light, brighter king/queen tops; Formal faces/neck/jacket fixed; loose detail lines removed or joined (Formal, Casual, Beach, Duck); stronger `shades` tone; previews are black pawn/king and white knight; swatch circles; several custom boards with add/remove (`Settings.customBoards`). New sets must be listed in `tools/vision/build-model.mjs`. Art must stay clear of the square's edge (roughly y 6-94) or screenshot recognition fails. **Next:** middle tones for the sets beyond Beach and Formal's knight (still open from the owner's request); owner's verdict.

**`CheZZ-m6k` (chat 53):** owner's round on four sets. Cactus redrawn (ordinary chess shapes, single-tick spines, sage/dark green with pink/orange tulips, pots in the piece colors: `PieceArt.leaf/blooms`, `--leaf-fill`, `--bloom-fill`). 3D is now rendered from real models seen from above (`tools/pieces/render3d.py` -> `sets/sculpted-art.ts`, grey-alpha PNG; do not use WebP, resvg ignores its alpha). Formal: neckties on king and rook, bow tie on knight, queen hat line and neck. Beach: no green, parts joined to the shapes. Vision model rebuilt; `pnpm verify` passes (567 tests); browser tests not run. **Next:** owner's verdict.

**`CheZZ-m6j` (chat 52, handover):** 15 piece sets, all registered: Classic, Symmetric, Modern, Geometric, Outline, Emblem, Ornate,
Pixel, Eyes, Duck, Beach, Cactus (Classic in flowerpots), Ghost, Formal, 3D (keep last). Themed five are in `sets/themed.ts`.
Latest owner-requested redesigns (duck knight, Beach king/queen, Ghost colors/knight/pawn, Formal instead of a swimwear set,
Cactus, 3D from a top-down view) **await his verdict**. Vision model covers all sets. `pnpm verify` passes; browser tests not run.
No exact copies of Chessskins art (no license; permission email drafted for him).
**Open:** his review of the sets (and the 15-set Appearance menu on his devices); `pnpm e2e`; `docs/ENGINE.md` is outdated;
newer eligible dependency releases; release test round and tag v1.0.0; his decisions on tagline, mobile load speed, smaller
CheZZ.html, board color sliders; touch drawing of arrows saved in PGN.

**`CheZZ-m6i` (chat 52):** duck knight simplified (duck still preview), Pixel pawn smaller. Owner asked for near-exact copies of the
Chessskins sets with small changes: **declined** (no license; "free" is the price). Open route: permission from
support@chessskins.com (draft given), then add them exactly. **Next:** owner's verdict on the previews and the pawn.

**`CheZZ-m6h` (chat 52):** owner rejected the first duck (shared body, pieces too alike). Four **preview** sets in
`packages/pieces/src/sets/previews.ts` (Duck redrawn, Beach with green, Cactus, Ghost): original designs, a different silhouette per
piece, **not registered**. Chessskins pages he linked give no license to copy (own art: no redistribution; community: hosting
permission only). `PieceArt.tints` + `PieceSet.tint` added. **Next:** owner's verdict; register the approved ones (then rebuild the
vision model and add them to its lists).

**`CheZZ-m6g` (chat 52):** Pixel rook and pawn enlarged; **Eyes** set added (Maurizio Monge, MIT, from the original SVGs,
`PieceArt.drawing`). Duck set drawn as preview only (`sets/duck.ts`, not registered; wait for the owner). Not added: his Swimsuit,
Cactus, 3D, Omate and Spooky images (Swimsuit/Cactus: Chessskins, no redistribution; the rest: no licence found). Needs a licence or
proof of ownership. **Next:** owner's verdict on the sets and the duck.

**`CheZZ-m6f` (chat 52):** three piece sets added: Ornate (detailed), Pixel, 3D (last in the list, as the owner asked). `PieceArt` gained
`shades` and `lights` (translucent, work with any piece color). Vision model rebuilt; `pnpm verify` passes (513 tests); browser
tests not run. **Next:** owner's verdict on the three sets; newer releases now eligible are not applied yet (`pnpm outdated -r`).

**`CheZZ-m6e` (chat 51):** low levels, see `docs/CHANGELOG.md`. Measured on real moves of players rated under 900:
log-likelihood -2.00 (600, T 1.2) vs -2.04 (500, T 1). Owner decided: stay with Maia3-5M (no 23M download); above the model's
range Stockfish keeps doing the work. All tests passed: 486 unit, 77 browser (`--shard=i/14`
on a 1-CPU sandbox, `library-review.spec.ts` included). Offered, not yet asked for: a smaller `CheZZ.html` (gzip Stockfish, trimmed ONNX runtime).

**`CheZZ-m6d` (chat 51):** see `docs/CHANGELOG.md`. Owner: **no other site’s name in the game**; naming them told us what he
wants. Levels are tournament Elo (`levels.ts`, ChessGoals pairs; under ~1400 estimated). Review follows Chesskit: change it
there first, no home-made overrides. In a lost position a queen giveaway rates “excellent” (win % unchanged).
Seen once: `library-review.spec.ts:61` timed out on a 1-CPU sandbox (also on m6c).

**`CheZZ-m6c` (chat 51):** review styles Chess.com / Lichess, see `docs/CHANGELOG.md`. **Opponent unchanged on purpose.** The owner
saw the 500 level give its queen away. Measured on the same real Lichess positions, share of moves giving away a rook or queen
(for 4+ pawns), players vs Maia plan: 800-999: 4.3 / 4.2 %; 1000-1199: 3.4 / 2.8 %; 1200-1399: 2.2 / 1.8 %; 1400-1599: 1.3 / 1.2 %.
Filtering such moves would make the levels stronger than real players. Add only if he asks for it after seeing these numbers.
Not re-measured: 1700+. Browser tests run: review, settings, library-review, single-file (12 passed); run the full `pnpm e2e`.

**`CheZZ-m6a` (chat 50):** opponent below the top level is **Maia-3** (`packages/engine/src/maia/`, worker
`apps/web/src/engine/maia*.ts`, model `packages/engine/models/`, AGPL-3.0), with a Chess.com / Lichess rating choice;
Stockfish judges its candidates at strong levels and plays the top level. Calibration and method:
`tools/calibration/README.md`. Analysis follows Chess.com's definitions: **Blunder** = large drop plus lost material or an allowed mate; **Miss** (new)
= a large drop that only fails to punish the opponent's error, or a forced mate let slip; material is counted where the
exchange settles (`classify.ts`, `material.ts`). Checked on the owner's 29-move game of 2026-12-24.
**Verify:** app probabilities against the Python tuning; error table with the shipped settings; strong levels with the lite
Stockfish; full browser tests; `docs/ENGINE.md` still describes the old model.

**`CheZZ-m5u` (chat 49):** (1) **Engine levels rebuilt** (owner: make every level match chess.com and Lichess human levels): one
depth-and-error model for 100 to just below 3200 (no `UCI_Elo` limiter), 3200 = unlimited engine; fitted by games between
neighbours, against Lichess's computer levels rebuilt with the real engine, and by error shares. Numbers, method, tools
(`profile.manual.ts`, `lichess.manual.ts`, `matches.manual.ts`, `calibrate.manual.ts`): `docs/ENGINE.md`, "The human scale".
The owner's complaint (500 blunders far more than a person) is addressed: 250 cp or more on 17 % of moves (was 27 %), queen-sized
losses 2.5 % (was 8 %). The label now reads "≈ 1500 Elo" (no "engine Elo"). (2) **Emblem redrawn** (owner: the shapes did not look
good): stepped foot, collar and trumpet neck, tapering tower, ogive mitre, coronet over a cup, domed crown with arches, new horse
head; sheet shown by the Emblem section of `docs/PIECE_SETS.md`; vision model rebuilt. **Not verified by the owner:** the new
Emblem pieces by eye on every board color; how the levels feel (he is the only test against people: 100 to 800 are placed by the
ladder, not by a Lichess level). **Not measured (one core is too slow):** 2800 against Lichess level 7 (2800 beat 2300 12 of 12), games
between 2800, 3000 and 3200. **Next:** the owner's verdict on Emblem, Outline; levels adjusted from his live feedback (the anchors
are the table in `docs/ENGINE.md`, one line each in `ANCHORS`); then M4a-2 / M2b-2b extras. Sandbox: background jobs started
with `setsid nohup` were killed at the end of some calls in this chat: poll within the same call (`sleep` up to 280 s) or run in
chunks; a run of 24 games at depth 12 takes more than 15 minutes on one core.

**`CheZZ-m5u`, second half (chat 49, after the owner's tests):** (1) the 500 level played aimless moves (king walks, rooks on a7 and
h7, a shuffled bishop): the weak levels now choose among natural moves (`packages/engine/src/naturalness.ts`, `docs/ENGINE.md`), and the
levels were re-fitted by games and against the rebuilt Lichess levels; the engine is still Stockfish (depth-limited lines plus the human
choice). (2) **Emblem redrawn a third time** (rounded and soft, one thin base, five tall pieces at one height, smaller pawn, king as a
three-lobed crown, queen as a crown of pearls, straight rook, arch bishop with a centred slit, thick-necked knight). (3) In Classic,
Modern, Outline and Geometric the pawn is smaller, the bishop slimmer and the king lowered to the queen's top (`scaleArt`, `matchTop`).
(4) Board colors: new default **Sage** (light #b7c4a8, dark #6f8f68: exactly the colors of the sample sheets; the owner rejected #eeeed2); the old Green is second in the list in
Walnut's place; Walnut removed (saved Walnut becomes Brown). The owner did not want the blue color: not built. **Not verified by the
owner:** the new Emblem by eye, the feel of the 500 level, the Sage color. **Third round (same chat, after his screenshots of chess.com and Lichess pieces):** Emblem redrawn from them (see `docs/PIECE_SETS.md`), Classic bishop redesigned, Outline bishop fatter / bigger king cross / rook line removed, Modern knight back pulled in, pawns slightly bigger again. **Next:** his verdict on these; then M4a-2 / M2b-2b extras.

**`CheZZ-m5u-d` (chat 49, fourth round):** bishop cut-outs (Classic fatter, Emblem), Emblem fixes (lower base, queen, knight, king
lines, pawn height), Symmetric bishop cut as a preview only, board themes Mauve / Teal / Clay / Stone instead of Purple / Midnight /
Rose / Sand, custom board starts black and white, in-app color picker (HEX first). Checks: unit tests, lint, typecheck, all browser
tests (69 passed, 5 skipped). **Not verified by the owner:** the new pieces and colors. **Next steps:** (1) the owner's verdict on
these, on the Symmetric bishop preview and on how the 500 level plays; (2) M5 release hardening: his test round, the first real
deployments with the checklist in `docs/DEPLOY.md` (Vercel, Cloudflare Pages, Docker on the VPS), then tag `v1.0.0`; (3) open
milestones: M2b-2b review extras, M3 (Shaded and Pixel piece sets need renderer options: ask first), M4 (M4a-2 vision in a
worker, turn and castling detection); (4) open questions: the tagline reads like it promises online play, mobile performance
(86 to 91, lazy loading), whether Maximum thinks too long, tuning of the move-rating limits.

**`CheZZ-m5t` (chat 48, second half):** (1) The owner finds the extra piece sets too alike and wants sets with clearly different
silhouettes like chess.com and Lichess (king, queen and bishop are just heads on a small stand): **Figurine removed, Emblem added**
(`docs/PIECE_SETS.md`); sheet shown, waits for his OK, as does Outline. Build the next sets (shaded, pixel) with the same rule: the
silhouettes must differ, not only the heads. (2) He wants the engine levels to match how people play at that rating in online
games (so the labels do not mislead), still based on Stockfish: this is the rebuild of the whole scale described below
(`docs/ENGINE.md`, "Findings of chat 48"); he asked whether it stays Stockfish-based (yes: same engine, strength set by search
depth plus small slips, checked against published human error rates; chess.com and Lichess ratings differ from each other and
from any engine scale, so it can only be approximate). He has not yet picked between the three options listed in the m5s block.

**`CheZZ-m5s` (chat 48):** (1) Settings, Board: all piece-set tiles are one size (the Symmetric caption is gone; browser test added).
(2) Figurine piece set built (replaced by Emblem in m5t).
(3) preact 11.3.0 adopted. (4) **Engine levels, the owner's complaint (500 blunders far more than a 500 player, "worse since m5q"):
he is right, and it is NOT fixed yet.** Measured: the 500 level loses 250 cp or more on 27% of moves (600 cp or more on 8%); published
figures for players under 600 are 1 to 4 blunders per 100 moves. A depth ladder with small lapses gives human-like rates (500:
about 7 to 10%, 800: 4%, 1100: 3%) and a clean order, BUT Stockfish's limiter (the presets 1400 and up) is weaker than its label:
a depth-5 bot beats it 23 to 24 of 24 at every level from 1320 to 1900, so making 500 to 1100 human-like breaks the order of the
presets. Full numbers, the trial tools (`strength-trial.ts`, `matches-trial.manual.ts`) and the plan: `docs/ENGINE.md`, "Findings of
chat 48". **(Done in chat 49, see above:** probe the limiter at 2300 and 2800 against
depths 6 to 9, set the anchors, check neighbours by games, change `ANCHORS` / the seam in `strength.ts`, rewrite the strength unit
tests, update `LEVELS` copy if needed, re-measure error shares. Then: the owner's verdict on Figurine and Outline, M4a-2 / M2b-2b extras.
Do not run `pkill -f` or `kill` by pattern in the sandbox: it kills the shell that contains the pattern (happened twice in chat 48).

**`CheZZ-m5r`:** (1) **CI is green.** The owner's run of 2026-12-18 (commit f6c82b5) passed: 4 min 10 s, 71 browser tests in four
shards (the 9 min 24 s run before it had failed on three specs that later chats fixed). So the owner's wish for about 10 minutes
is already met and the workflow is unchanged; the `e2e` job is kept (it found the reload bug of m5p and the timing bugs since).
Readable without a login: the public run pages at `github.com/<owner>/CheZZ-test/actions/runs/<id>` show the annotations with the
failing test names (the GitHub API is rate-limited from the sandbox). (2) One flaky test: `capture.spec.ts:33` failed on its first
attempt in two runs (0 effects seen for the two-click capture) and passed on the retry; not reproduced in 12 runs with the CPU busy;
the spec now also reports `plain` (a plain fade seen instead of the effect), so the next flake names its cause. No app change.
(3) Cloudflare Pages: `docs/DEPLOY.md` already says not to create a Pages project (Workers is deployed and works); if the owner
wants Pages anyway: build command `pnpm build`, output directory `apps/web/dist`. (4) **Outline piece set** added (sheet shown, waits
for his OK; contour 1.7 after a first draft with 1.0 was too faint at phone size); vision model rebuilt. `pnpm lint`, `format:check`,
`typecheck` and `pnpm test` (482 unit tests) pass; browser specs run on Linux: capture, settings, single-file, a11y, overlay-buttons.
**Next:** owner looks at the Outline sheet and says what to change, then the next set (figurine; shaded and pixel need the two
renderer options first, ask him), then M4a-2 / M2b-2b extras.

**`CheZZ-m5q`:** the engine levels below 1320 rebuilt (the owner's complaint from the chat after m5p, which was never put in this
file). Measured first: 100 and 250 played like a random mover and 500, 800 and 1100 played alike. Now one continuous scale
(search depth 1 to 4 plus an attention lapse that shrinks with the level; `ANCHORS` in `packages/engine/src/strength.ts`).
Games: every level beats the one below it (25 to 36 of 36), 1320 against 1319 is even (19 of 36). The game review was checked on
24 bot games and needed no change (195 of 199 moves losing 250 cp or more are rated mistake or blunder). Numbers, method and the
manual tools (`packages/engine/tests/manual/`, `packages/analysis/tests/manual/`): `docs/ENGINE.md`. Unit tests rewritten (17).
**Open items from the owner's last chat (all answered in m5r):** (1) GitHub CI `e2e` failed again after
m5p: ask for the red test names or the log text; (2) he asks whether the e2e job is needed and wants CI to take about 10 minutes
(it already runs 4 shards, but every shard repeats `pnpm build` and `pnpm build:single`; plan: one build job that uploads
`apps/web/dist` and `CheZZ.html`, shards download them, cache the Playwright browser, and run the checks in parallel with the
build); (3) the Cloudflare Pages project (chezz-test.pages.dev) still returns 404 while the Workers deployment works (ask which
build command and output directory the Pages project uses; the repo is set up for Workers, `wrangler.jsonc`).
**Next:** (done in m5r) the three items, then the remaining piece sets, one at a time.

**`CheZZ-m5p`:** both CI failures of m5o fixed. (1) Real bug: a game left just before a reload was lost, because the IndexedDB
write was cancelled after the saved copy was deleted; `features/library/outbox.ts` now keeps it until the database has it.
(2) Test timing: `openPgn` pressed End before the view transition had put the new board up. Install popup redesigned after the
owner's TetriZZ one, and the button now shows in every browser outside the installed app. Verify (469 unit tests) and the
install, library, analysis, a11y, overlay-buttons, shrink and single-file specs pass on Linux; the other specs were not run.
prettier 3.10.2 adopted. **Next:** owner reads CI; then the remaining piece sets, one at a time (start with Outline).

**`CheZZ-m5o`:** Vercel and Cloudflare Workers are deployed (no Pages project). Install help for Safari/Firefox added
(`app/InstallButton.tsx`, `e2e/install.spec.ts`). Fixed four of the six CI failures' causes; the library "unfinished game"
failure is unexplained. Next: read the CI result, then the remaining piece sets (new chat).

**`CheZZ-m5n`:** Vercel deployed (preset "Other"). Cloudflare moved to Workers static assets (`wrangler.jsonc`). Install button
added. Workers config tested with `wrangler dev`; long cache rules removed from `_headers`. CI `e2e` failed on the first push;
all 69 ran here without a failure (in groups), so read the names on the next run (GitHub annotations). **Not finished:** piece sets (4 of the planned
Classic, Symmetric and about 7 more: Modern and Geometric exist). `v1.0.0` waits for green CI; the owner asks for the remaining sets.

**`CheZZ-m5m`:** fixed the HTTP-only Compose command (a required variable in the `https` profile stopped it); added the Cloudflare
and Vercel build variables to DEPLOY. A git clone of the repo installs and builds. The owner has a step-by-step deploy guide
(a Claude Doc, "Deploying CheZZ"). App code is as in m5l.

**Done in `CheZZ-m5l`:** the owner passed all 69 tests on m5k. `@playwright/test` 1.65.2 adopted (replaces the note in §3);
nothing else is eligible on 12-16 (newer: vite 8.4.4 from 12-29, pnpm 12.29.0 from 12-24, stockfish 19.0.2 from 12-24).
CI actions are on their latest major. Cloudflare Pages checked with `wrangler pages dev`; added `public/404.html` (missing files
were returned as the app page with a one-year cache). CI now builds `CheZZ.html` before the browser tests. Docker build stage
replayed on a clean tree. Next: the owner does the real deployments (`docs/DEPLOY.md` checklist), then tags `v1.0.0`.

**Done in `CheZZ-m5k` (release candidate 1.0.0; details in `docs/CHANGELOG.md`):** versions checked (nothing eligible; see §3). Docs review done:
README, CONTRIBUTING, ARCHITECTURE, DEPLOY rewritten against the app, ENGINE and IMPORT corrected. nginx (live) and Caddy validated here;
the Docker image and the Vercel and Cloudflare deployments are not (checklist in `docs/DEPLOY.md`; Vercel Hobby may refuse the 196 MiB
output, then use `CHEZZ_ENGINE_PACKS=0`). Real bugs found and fixed: engine chunks had version-only names but one-year immutable caching
(now content-hashed, checked by `size-guard`); nginx cached 404s for a year; Tab could land under a dialog's sticky button bar; focus was
not returned to the opener when a dialog closed. New spec `e2e/focus-zoom.spec.ts` automates the focus-order and 200%/400% zoom checks
(it prints the Tab order of every screen). Lint boundaries match the real package graph. Version 1.0.0 set (not tagged); Settings shows it.
Linux Chromium: `pnpm verify` and all 69 browser tests pass (full engine and single-file build present).

**Done earlier, in `CheZZ-m5j` (tests only; the app is as in m5i) and `CheZZ-m5i`:** m5i on Windows: 61 of 63 passed. The two failures were timing races in the specs, not app faults: `openPgn` pressed End while the Open dialog was closing (fixed, reproduced with the CPU slowed 6x and 10x), and the tooltip check in `single-file` (a stray scroll can cancel the 350 ms tooltip; the spec now re-hovers via `hoverForTooltip`, not reproduced here, a repeat prints a line). `export-video` passed. m5i: the owner ran m5h on Windows: all tests passed, but `export-video` failed on the first run and passed
on the second. Cause found and fixed (a real bug, not only a flaky test): the clip buttons worked before the pieces were
prepared, and a clip recorded then was an empty 110-byte file, saved silently. The buttons now stay disabled with "Preparing
the pieces…" until the pieces are ready, and a failure says so with "Try again" (`ExportDialog.tsx`, three new strings). The spec
lost its fixed 600 ms wait and gained a slow-start test (piece decoding delayed by 2 s); the clip test also passes with the
CPU slowed 4x and 6x. Lighthouse (simulated phone, Chromium): Accessibility 100, Best practices 100, SEO 100 (added
`robots.txt`), Performance 86-91 (desktop 100; the cost is the 339 KB app chunk booting, LCP is the logo painted after it).
The logo is inlined (`?inline`). `globals` 17.15.0 adopted. On Linux Chromium: `pnpm verify` (469 unit tests) passes; of the
browser tests only `export-video` (2), `single-file` (3), `a11y` (2), `overlay-buttons` (2) and `shrink` (6) were run this
chat, so the full `pnpm e2e` (63 tests) is for the owner.

**Owner to test:** `pnpm install`, `pnpm build`, `pnpm build:single`, `pnpm e2e` (69 tests; needs both builds, or two groups are skipped).
If a spec fails, send the red error text. Then run `pnpm e2e focus-zoom` once and read the printed "Tab order, …" lines: whether each
order makes sense is the one check left to a person (it looked logical here: top bar, board, game controls, move buttons, footer actions).

**m5u-p (2026-12-23):** owner tested: screenshot import and Cloudflare deploy are good. Blunder cut-off 20 -> 15 points (`classify.ts`), new marks (`ClassMark.tsx`). His 16...b6 position: review numbers match a 6M-node search within 0.4 pawns. **Open: the 500 level is too weak** (recorded: loses 2.5+ pawns on 15% of moves). Next: re-fit 250-1400 aiming at about 7% for 500, keeping each level beating the one below (manual tools in `packages/engine/tests/manual/`), then owner judges.

**m5u-o (2026-12-23):** library remembers filters and order (`features/library/view.ts`); persistent storage is requested when the library holds games. Custom-start review was already tested (stale note). Owner is testing screenshot import, deployments and move ratings; wait for his results, then tag v1.0.0. Planned in §2 but never built, ask him: board hue/brightness/contrast sliders.

**m5u-n (2026-12-23):** Copy PGN after a review carries its move signs as NAGs (tree not changed); no eval comments. pnpm 12.28.0 (12.29.0 from 2026-12-24, with stockfish 19.0.2, @playwright/test 1.66.0, @preact/signals 2.12.0 and @types/node 26.6.12 once each is 14 days old: check dates). Nothing else is left that does not need the owner, except M3 piece sets (ask first).

**m5u-m (2026-12-23):** play ends a game by itself on threefold repetition and at 50 moves, as chess.com does (`PlaySession.ruling`; the Claim draw button is gone; analysis and `@chezz/core` unchanged). Lichess instead offers a claim button plus an auto-claim preference: add only if he asks. Applied Dependabot PR #4 (vite 8.4.2, typescript-eslint 8.75.0, both past 14 days). Owner: move animation is OK; keep the current Symmetric bishop (preview dropped, closed). Still open: his screenshot-import test, first real deployments, then v1.0.0.

**m5u-l (2026-12-23):** turn is read from the last-move highlight (`packages/vision/src/turn.ts`: exactly two tinted squares, one occupied; else White, check overrides). M4a-2 is complete; try it on real chess.com/Lichess screenshots. Still open: symmetric bishop preview, move-animation check, "draw by repetition" notice (asked what he expects).

**m5u-k (2026-12-23):** screenshot reading runs in an inline worker (`features/analysis/vision.worker.ts`; works in both builds, `e2e/picture.spec.ts`); a picture with Black's king in check now opens with Black to move. Left of M4a-2: turn detection from the last-move highlight.

**m5u-j (2026-12-23):** arrival overshoot/lean (`settle`) removed at the owner's request: a piece glides and stops, no end effect (do not add one back). Screenshot import now sets castling rights where king and rook are at home (part of M4a-2; turn detection and the worker are still open). Still open: symmetric bishop preview, "draw by repetition" notice (ask what he expects).

**m5u-i (2026-12-23):** Emblem knight cheek line joins the jaw; arrival settles once with no swing back (260 ms); wrong drop returns in 180 ms. Waiting on the owner: symmetric bishop preview.

**m5u-h (2026-12-23):** Emblem knight refitted to the owner’s edited image; landing ring removed, arriving pieces now overshoot and lean along their direction (`settle`); drop-back slides again (stale `instant` class). Waiting on the owner: symmetric bishop preview.

**m5u-g (2026-12-23):** Emblem knight redrawn (flowing mane); quiet moves now land with a soft ring and press (`land` in board-view.ts; not in the replay clip). Waiting on the owner: symmetric bishop preview.

**m5u-f (2026-12-22):** Emblem queen bottom narrower and rounded, bishop on the common stand, knight muzzle reshaped; bishop ball joins cleaned (Classic, Emblem). Symmetric bishop with cuts sent as a preview only, waiting for the owner (not in the code).

**m5u-e (2026-12-22):** Emblem bishop/king/queen/knight redrawn, stands restored, Classic bishop slot; color picker survives scrollbar use and has per-color reset; analysis sends move history. Open: "draw by repetition" notice; measure the 500 level (review of owner game).

**Next (M5, in order):** owner's test round (above); first real deployments with the checklist in `docs/DEPLOY.md` (Vercel, Cloudflare Pages,
Docker on the VPS); then tag `v1.0.0` (steps in CONTRIBUTING.md, "Releasing"). Lighthouse and the docs review are done.

**Open, ask the owner:** the tagline "Play, analyse and review chess — online or offline." can be read as promising online play (there is none until multiplayer): keep or reword; mobile Performance is 86-91 because the whole app is one 339 KB chunk: lazy-load the analysis, library, editor and export screens (the size gain is not measured yet) or leave it for after v1.0; should Settings have a bottom button bar (it has none; the old dialog check expected one); narrow-window overlap (his browser and resize method are unknown); wording of the analysis engine row
("neural network · N threads"); whether Maximum thinks too long; tuning of the move-rating limits from real reviews.

**Later:** touch drawing of marks and arrows, saving them in PGN; more piece sets (one at a time, sheet first; shaded and pixel need
renderer options, ask first); M4a-2 (vision in a worker, turn and castling detection for screenshots).
Import from photos of a real board is dropped (owner's decision); do not plan it.

**Kept as is:** the ECO code stands before the opening name (the usual convention) unless the owner asks otherwise.

**Context-usage protocol:** Claude cannot read an exact meter. At the end of every reply Claude gives an estimate
(approximate tokens used and % of a conservative 200k planning budget) and a recommendation:
continue here (< ~60%), finish the current step then hand over (~60–75%), or start a new chat now (> ~75%).
Tip: the old `CheZZ.html` costs about 75k tokens whenever it is attached **or** stored in the Claude Project files — remove it from the Project (keep a copy locally) and re-add it only when a UX detail must be checked.

## 8. Sandbox notes (more in `docs/HISTORY.md` §8)

- Node 26 + pnpm: `mkdir -p /opt/n26 && cd /opt/n26 && npm init -y && npm i node@26 pnpm@12.26.0`, then put
  `/opt/n26/node_modules/.bin` on `PATH`.
- `CHEZZ_ENGINE_PACKS=0` skips the 196 MB engine pack in `pnpm verify` / `pnpm build`. Single file: `pnpm build:single`.
- Start the preview from `apps/web`: `(nohup setsid pnpm exec vite preview --port 4173 --host 127.0.0.1 > /tmp/p.log 2>&1 < /dev/null &)`.
  Never `pkill -f` with a pattern that the same command contains.
- Vitest runs from the repo root: `pnpm exec vitest run --project web|@chezz/core|...`.
- Specs: `CHEZZ_CHROMIUM=/opt/pw-browsers/chromium-*/chrome-linux64/chrome`; the suite takes far over 300 s, so run it a
  few files at a time (`full-engine` needs two runs by itself on one core; use `-g`). Use the helpers in `e2e/helpers.ts`; keys are ignored while a dialog is still closing.
- e2e: scope to `.analysis` or `.board:visible` (the play screen stays mounted). Most scripts block the service worker;
  the last group of `full-engine.spec.ts` shows how to test with it.
- After piece art changes rebuild the vision model (`tools/vision/build-model.mjs`, see HISTORY §8).
- Never grep the whole tree without excluding `openings-data.ts`: one match prints the whole file (about 100k tokens).
