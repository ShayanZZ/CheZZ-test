# CheZZ — design system and the original design inventory

Written in M2c (chat 11) from the original `CheZZ.html`: its stylesheet (41 KB), its markup, and screenshots of it in
Chromium at 390 × 844 and 1440 × 900. Values are measured, not remembered. The tokens in
`apps/web/src/theme/tokens.css` are the single source of truth; nothing else in the app hard-codes a colour, radius,
shadow or duration.

## 1. What the original looks like

One screen, no start page: the board is always visible, the "New Game" dialog opens over it on launch. A top bar
(brand, board colours, piece set, sound), a column with the board in a raised frame between two player strips, and a
side panel (status card, controls card, move list, a footer row). Dark green ground, brass accent, serif headings,
generous rounding, soft shadows, and motion on almost every state change.

### Palette (`:root` of the original → our token)

| Original                    | Value                                          | Token                                                           |
| --------------------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| `--bg0`, `--bg1`            | `#0b1310`, `#122019`                           | `--bg-0`, `--bg-1`                                              |
| `--panel`                   | `#141f1a` / `--panel2` `#0f1814`               | `--panel`, `--panel-2` (cards are a 180° gradient between them) |
| `--ink`                     | `#ece7d8`                                      | `--ink` (headings in selected state `--ink-warm` `#f2dcab`)     |
| `--muted`, `--faint`        | `#93a396`, `#5d6f63`                           | same names                                                      |
| `--line`                    | `rgba(236,231,216,.09)`                        | `--line` (strong `.30`, modal `.14`)                            |
| `--brass`                   | `#d4a94e`, `--brass2` `#b98d33`, ink `#1b1406` | `--brass`, `--brass-2`, `--brass-ink`                           |
| `--bad`, `--good`, `--hint` | `#d96459`, `#8fbf77`, `#5ab0ff`                | `--danger`, `--good`, `--hint`                                  |

Board colours of the original: Green `#eeeed2 / #769656`, Dark Wood `#e3c193 / #9e6b45`, Tournament Blue
`#dee3e6 / #7c96aa`, Purple `#e9e3e9 / #9f90b3`, Marble `#f2ebe3 / #b9ae9d`, Neon Dark `#1f2428 / #0e1317`.
Ours (M2c): Green, Walnut and Slate now use the first three; **Purple, Marble and Neon Dark and custom colours arrive in
M3.** Last-move highlight `rgba(233,178,74,.42)`, selected `rgba(255,255,255,.24)` + 3 px inner ring, legal-move dot
31 % of a square at `rgba(16,28,16,.32)`, check = radial red glow.

### Type

Serif (`Palatino Linotype`, Palatino, Book Antiqua, Iowan Old Style, Georgia) for the brand, dialog titles, player names,
status line and card titles; sans (`Avenir Next`, Segoe UI, system-ui…) for controls; monospace (`ui-monospace`, SF Mono,
Cascadia, Consolas) for clocks, move list and number fields. No web fonts are loaded. Brand: 22 px serif, bold,
letter-spacing .28em. Card titles: 10.5 px serif uppercase, letter-spacing .26em, `--faint`. Field labels: 10.5 px
uppercase, letter-spacing .2em.

### Shape, depth, spacing

- Radii used: 6 / 8 / 10 / 12 / 14 / 16 px and a 99 px pill → `--r-xs … --r-2xl`, `--r-pill`.
- Shadows: card `0 14px 34px -22px`, popover `0 18px 44px -16px`, modal `0 40px 90px -30px`, tooltip with a 1 px
  dark ring, board `0 30px 60px -25px` + inset top highlight → `--shadow-*`.
- Layout constants: gap 8 px, row height 48 px, eval column 24 px, top bar 68 px.
- The page is a 45° 1.3 % white hatch, a brass radial glow at the top, a green glow bottom right, and two oversized,
  barely visible ♞ ♛ glyphs that drift (16 s). Scrollbars are thin brass thumbs.
- Breakpoints in the original: 981 px (side-by-side) and 980 / 760 / 640 / 600 / 480 / 430 / 400 px (phone). We use
  980 and 600.

### Shrinking

The layout is drawn for windows of at least 320 x 320 px. Below that the whole page is scaled by one factor (`app/scale.ts`: CSS `zoom` on `<html>`), so nothing reflows and nothing overlaps at any size. In CSS use `var(--app-w)` and `var(--app-h)` (the window in layout pixels) instead of `vw` and `dvh`; in code convert window pixels with `toLayout()`. Browsers keep a minimum text size, so below about 100 px wide boxes that hold text grow slightly out of proportion.

### Motion (all of it)

| Original keyframe          | What it does                                             | Ours                                        |
| -------------------------- | -------------------------------------------------------- | ------------------------------------------- |
| `rise`                     | board frame fades/rises in, .5 s `.2,.8,.3,1`            | `rise` on `.board-wrap`                     |
| `pop`                      | moved piece swells on landing, .35 s bounce              | `pop` on `.piece.landed .piece-art`         |
| `modalIn/Out`, `mup/mdown` | backdrop fade; sheet slides 16 px, 300 ms in, 160 ms out | `modal-in/out`, `sheet-up/down` in `Dialog` |
| `pulse`                    | active player's dot, 1.6 s                               | `pulse` on `.plate-dot`                     |
| `blink`                    | "engine is thinking" dots, 1 s                           | `blink` on `.plate-think`                   |
| `tickdown`                 | clock under 20 s while running                           | `tick-down` on `.clock.low.running`         |
| `drift`                    | background glyphs                                        | `drift` on `.bg-glyph`                      |
| `impspin`                  | import spinner                                           | `spin` (used when the import UI is rebuilt) |

Other timings: piece slide 250 ms `--ease-smooth` (`cubic-bezier(.4,0,.2,1)`), menus and sheets `--ease-menu`
(`cubic-bezier(.16,1,.3,1)`), hover lift `translateY(-1px)`, collapsible sections animate `grid-template-rows`,
capture shrinks the piece to .3 and fades it. Phones use 150 ms instead of 300 ms. `prefers-reduced-motion` turns
every animation and transition into an instant state change (global rule in `global.css`; the original had none).

## 2. The design system we built on it

`apps/web/src/theme`: `tokens.css` (all tokens + board themes) · `global.css` (ground, scrollbars, focus ring, reduced
motion) · `components.css` (buttons, fields, segmented, chips, cards, menus, dialogs, toast, tooltip, keyframes) ·
`layout.css` (top bar, board column, side panel, responsive rules). Screen-specific CSS lives next to its screen:
`features/play/play.css`, `features/board/board.css`, `features/analysis/analysis.css`.

`apps/web/src/ui`: `Icon` (20 × 20 stroke icons) · `Menu` (pop-over list, outside click, Escape) · `Segmented` ·
`Dialog` / `ConfirmDialog` (native `<dialog>`, focus trap, animated close) · `toast()` + `ToastHost` (optional action) ·
`TooltipHost` (one styled tooltip for every `title`; keeps the accessible name) · `PiecePreview` · `BrandMark`.
Buttons are classes, not a component: `.btn`, `.btn.primary`, `.btn.accent`, `.btn.stacked`, `.icon-btn`, `.chip`, `.seg`.

Rules: no colour, radius, shadow or duration outside the tokens; every control has a `title` (tooltip) and an accessible
name; colour is never the only cue; touch targets ≥ 44 px on phones (checked for the controls on the play screen; the
analysis screen is still to be checked); i18n for every string.

## 3. Status per screen (end of chat 12)

| Screen / part                                                                           | State                                                    |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Top bar (brand, board colours, piece set, sound)                                        | done                                                     |
| Home = board + New game dialog (replaces the start page)                                | done                                                     |
| Play: plates, clocks, framed board, side panel, moves                                   | done                                                     |
| Dialogs: new game, resign / draw / new-game confirm, result, settings, promotion picker | done (settings has sections and switches)                |
| Toasts, tooltips                                                                        | done                                                     |
| Analysis board (layout, eval bar, lines, tree, tools)                                   | done (chat 12): bar beside the board, above it on phones |
| Review panel (graph, verdict, accuracy, summary)                                        | done (chat 12)                                           |
| Import dialog                                                                           | done (chat 12): drop zone, file picker, status chips     |

### Deliberate differences from the original

- No evaluation bar and no **Hint** during a game against the engine (the owner's M1b decision: analysis opens when the
  game is over). The bar exists on the analysis board.
- Missing for now because their features are not built: **Mode** button (the new-game dialog does it), **Board Editor**
  and **Export** (M4), captured pieces and material difference beside the player name (listed for M2c-2).
- The new-game dialog keeps the strength slider + eight named chips, and the time presets are grouped Bullet / Blitz /
  Rapid with a Custom option.
- The close animation of a dialog plays for Escape, backdrop click and the result dialog; buttons that confirm close it
  without the fade (needs a shared close context; low priority).

## 4. How to check

`pnpm build && pnpm --filter @chezz/web preview --port 4173 &` then `python3 -u tools/e2e/screens.py` writes
`docs/design/<screen>-<phone|desktop>.png` for 11 states. Compare with screenshots of the original opened from
`file://` (the original opens with its New Game dialog; "Start game" shows the board).
