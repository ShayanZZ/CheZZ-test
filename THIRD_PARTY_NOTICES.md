# Third-party notices

CheZZ is licensed under GPL-3.0-or-later. This file lists third-party software that ships with it.
Licences were read from the npm registry on 2026-11-22. This is not legal advice.

| Component                          | Licence          | Used in                                  |
| ---------------------------------- | ---------------- | ---------------------------------------- |
| Stockfish 19 (`stockfish` package) | GPL-3.0          | `packages/engine` (the chess engine)     |
| Maia-3 5M model (CSSLab)           | AGPL-3.0         | the computer opponent                    |
| ONNX Runtime Web                   | MIT              | runs the opponent model                  |
| idb                                | ISC              | `apps/web` (saved games)                 |
| chessops                           | GPL-3.0-or-later | `packages/core` (rules, FEN, PGN)        |
| Preact                             | MIT              | `apps/web`                               |
| @preact/signals                    | MIT              | `apps/web`                               |
| workbox-window                     | MIT              | `apps/web` (service worker registration) |

Every build ships these notices: the web app as `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` beside `index.html`, and `CheZZ.html` as a comment at the top of the file.

## Opponent model (`packages/engine/models/`)

Maia-3 5M, by the Computational Social Science Lab, University of Toronto (<https://github.com/CSSLab/maia3>), under
the GNU Affero General Public License 3.0 (`packages/engine/models/LICENSE-AGPL-3.0.txt`). The file is an ONNX
conversion with half-precision weights (bqrio/maia3-onnx, via <https://github.com/BastiQ/chessoracle-maia>), used
unchanged. GPL-3.0 section 13 permits combining it with this program; keep the source public.

## Shape model for picture import (`packages/vision/src/model-data.ts`)

The built-in model of piece shapes holds numbers computed from the silhouettes of chess pieces: the open piece sets of Lichess (cburnett, merida, chessnut, companion, kosal, fresca, mpchess, alpha, pirouetti, leipzig, maestro, tatiana; see `https://github.com/lichess-org/lila/tree/master/public/piece` for each set's author and licence), CheZZ's own sets, and the chess glyphs of DejaVu Sans and FreeSerif. The numbers are used only to recognise pieces; none of the artwork is copied into this repository or the build. `tools/vision/build-model.mjs` downloads the sets into a git-ignored cache.

## Opening names (`packages/analysis/src/openings-data.ts`)

Opening names and ECO codes come from the Lichess `chess-openings` dataset (`https://github.com/lichess-org/chess-openings`), which its README places in the public domain under the CC0 1.0 dedication. `tools/openings/build.mjs` downloads the five tables, replays each line and writes a compact table keyed by a hash of the position.

## Logo and app icon: the knight

The knight in the CheZZ logo and app icon (`assets/brand/knight.svg`) is the horse's head of the knight drifting at the bottom left of the page background, traced from a screenshot of the owner's screen, ending in a plain rounded base that was drawn for this project; the neck runs straight into it. That background knight is a text character (U+265E) drawn by the system's font, so the traced silhouette comes from that system font (on the owner's Windows machine most likely Segoe UI Symbol, a Microsoft font; this has not been confirmed). **Open licensing item:** a silhouette traced from a proprietary font may not be free to use as a logo. Before a public release, redraw the head (or use a font with a free licence, such as DejaVu Sans, whose chess knight is similar but not identical) and check the licence. This is not legal advice. No piece set uses the logo knight: every piece of every set (Classic and Symmetric) was drawn for this project and is CC0.

## Chesskit (move classification)

`packages/analysis/src/classify.ts` and `material.ts` are adapted from Chesskit, © GuillaumeSD and contributors,
https://github.com/GuillaumeSD/Chesskit, licensed under AGPL-3.0. Those two files stay under AGPL-3.0.

## Eyes piece set

By Maurizio Monge, https://github.com/maurimo/chess-art (recolored).

```
MIT License

Copyright (c) Maurizio Monge

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Piece pictures supplied by the project owner

Regal, Heraldic, Alien and the Cactus bishop are traced from picture files supplied by the owner
(`packages/pieces/src/sets/owner-art.ts`). The owner confirms that he has the rights to them.
