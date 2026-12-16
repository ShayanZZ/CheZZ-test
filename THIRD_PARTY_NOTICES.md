# Third-party notices

CheZZ is licensed under GPL-3.0-or-later. This file lists third-party software that ships with it.
Licences were read from the npm registry on 2026-11-22. This is not legal advice.

| Component                          | Licence          | Used in                                  |
| ---------------------------------- | ---------------- | ---------------------------------------- |
| Stockfish 19 (`stockfish` package) | GPL-3.0          | `packages/engine` (the chess engine)     |
| idb                                | ISC              | `apps/web` (saved games)                 |
| chessops                           | GPL-3.0-or-later | `packages/core` (rules, FEN, PGN)        |
| Preact                             | MIT              | `apps/web`                               |
| @preact/signals                    | MIT              | `apps/web`                               |
| workbox-window                     | MIT              | `apps/web` (service worker registration) |

Every build ships these notices: the web app as `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` beside `index.html`, and `CheZZ.html` as a comment at the top of the file.

## Shape model for picture import (`packages/vision/src/model-data.ts`)

The built-in model of piece shapes holds numbers computed from the silhouettes of chess pieces: the open piece sets of Lichess (cburnett, merida, chessnut, companion, kosal, fresca, mpchess, alpha, pirouetti, leipzig, maestro, tatiana; see `https://github.com/lichess-org/lila/tree/master/public/piece` for each set's author and licence), CheZZ's own sets, and the chess glyphs of DejaVu Sans and FreeSerif. The numbers are used only to recognise pieces; none of the artwork is copied into this repository or the build. `tools/vision/build-model.mjs` downloads the sets into a git-ignored cache.

## Opening names (`packages/analysis/src/openings-data.ts`)

Opening names and ECO codes come from the Lichess `chess-openings` dataset (`https://github.com/lichess-org/chess-openings`), which its README places in the public domain under the CC0 1.0 dedication. `tools/openings/build.mjs` downloads the five tables, replays each line and writes a compact table keyed by a hash of the position.

## Logo and app icon: the knight

The knight in the CheZZ logo and app icon (`assets/brand/knight.svg`) is the horse's head of the knight drifting at the bottom left of the page background, traced from a screenshot of the owner's screen, ending in a plain rounded base that was drawn for this project; the neck runs straight into it. That background knight is a text character (U+265E) drawn by the system's font, so the traced silhouette comes from that system font (on the owner's Windows machine most likely Segoe UI Symbol, a Microsoft font; this has not been confirmed). **Open licensing item:** a silhouette traced from a proprietary font may not be free to use as a logo. Before a public release, redraw the head (or use a font with a free licence, such as DejaVu Sans, whose chess knight is similar but not identical) and check the licence. This is not legal advice. No piece set uses the logo knight: every piece of every set (Classic and Symmetric) was drawn for this project and is CC0.
