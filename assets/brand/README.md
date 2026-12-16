# Brand assets

- `knight.svg` is the single source for the mark: a horse's head traced from the chess knight (U+265E) of DejaVu Sans that
  ends in a plain rounded base, with no separate stand (see `THIRD_PARTY_NOTICES.md`). The mane stripe, eye and nostril are cut out
  as holes (a mask), so they keep their size at every scale.
- `pnpm icons` builds every other asset from it: `icon.svg`, `logo-mark.svg`, and the favicon, Apple touch, PWA and
  maskable icons in `apps/web/public` and `apps/web/src/assets/knight-mark.svg` (one white knight, used as a CSS mask for the drifting knight in
  the page background, so the background and the logo are the same drawing).
- The mark is two knights: a large one at the bottom left and a small one at the top right, close together. The small
  knight slides in from the top right until the silhouettes are a fixed gap apart (`LAYOUT.gap`, as a share of the large
  knight's height; `LAYOUT.angle` is the direction it slides in from). The pair is then scaled and centred in the icon
  (`LAYOUT.pad`). To make the knights closer or further apart, change `gap` (currently 0.13, ≈37 px at 512) and run `pnpm icons`.
  Layout constants and colours are at the top of `tools/icons/generate.mjs`.
- Colours: brass `#d4a94e` on dark green `#122019`, as in the original CheZZ icon.
- This is an exception for the logo only. The in-game piece sets must stay original (see `docs/PIECE_SETS.md`).

## Changing the logo

Only `knight.svg` is a source file. Everything else is generated from it by `pnpm icons`: `icon.svg` and `logo-mark.svg` in this folder, `apps/web/src/assets/logo-mark.svg` (the logo in the app header) and the favicon, Apple touch icon and PWA icons in `apps/web/public`.

- `pnpm build` and `pnpm build:single` do **not** run `pnpm icons`. They use the generated files as they are.
- To change the drawing, edit `knight.svg` (a vector editor such as Inkscape, Illustrator or Figma; Photoshop only edits raster images), run `pnpm icons`, then build.
- If you edit a PNG in `apps/web/public` by hand, the build keeps your version until the next `pnpm icons`, which overwrites it. The header logo is an SVG, so it does not follow PNG edits.
