# Piece sets

Status: Classic and Symmetric ship (M1b), Modern since M3-4 (chat 36), Geometric since M3-5 (chat 37), Outline since m5r (chat 47), Emblem since m5t (chat 48; a Figurine set shipped in m5s and was replaced; redrawn in m5u, chat 49); the other sets and the review of every set are M3. All art is original and CC0; never reuse existing sets (for example cburnett).

- Keep the Symmetric set. Its rule: every piece is identical after a 180 degree rotation, so two players
  facing each other see the same piece. Refine shapes for clarity; test each piece rotated.
- Add about seven more original sets: Staunton (Classic already is a turned, Staunton-style set, so this one is skipped unless the owner wants a more
  traditional carved look), flat modern (done: Modern), outline (done: Outline), shaded 3D style (needs gradient support in the
  renderer first), pixel (needs square joins in the renderer), geometric minimal (done: Geometric), Emblem (done). The owner looks at a review sheet of ONE set and says what to change before the next is built.
- A set is a folder with a manifest and 12 SVGs, checked by the validator in `packages/pieces`.

## How a set is written

`packages/pieces/src/sets/<id>.ts` exports a `PieceSet`: per role a list of `body` paths (the renderer fills them and draws one
outline around their union), optional `lines` and `marks`. Absolute path commands only (M L H V C Q A Z). Add the set to
`PIECE_SETS` and run `pnpm exec vitest run --project @chezz/pieces`; set `PIECES_PREVIEW=/tmp/sheet.png` to write a review sheet.
Symmetric sets are checked automatically against their own 180 degree rotation.

## Classic redesign (chat 15)

The owner found the pawn, bishop and king too alike. Classic now gives each kind its own silhouette: pawn short and round on a single low foot; bishop tall and slender with a ball finial, a pointed mitre and a slanted cut; queen with five ball-tipped crown points over a flared gown; king with a thick cross over a broad domed crown; rook with three teeth and fold lines. The knight is unchanged. All paths are original and CC0.

## Classic round 9 (chat 22)

The owner found the Classic knight's base wider than the other pieces and the king still like a rook. Knight: plinth 58 and a narrower body. King: a cross over a heart-shaped crown made of two round lobes (no dome, no flat top, so it cannot be read as a helmet or a battlement), a band, a waisted stem and a flared foot. Plinth widths now: pawn 54, bishop 58, knight 58, rook 62, king 66, queen 68.

## Classic round 2 (chat 18)

The owner found the Classic knight fat and the lower halves of the bishop, queen and king alike. The knight is now a slim horse head (original; the logo knight is not used in piece sets). Each of the three has its own lower half: bishop = thin waisted stem on a narrow foot; queen = gown flaring into a hem on the widest foot; king = rounded barrel body with a belt on the standard foot. Rook (straight sides) and pawn (single low foot) are unchanged.

## Classic round 3 (chat 19)

The owner found the round-2 shapes worse and asked for a redesign from scratch, keeping only the pawn (which also had to be centred or larger: its top margin was 26 of 100 against 9 at the bottom). Classic is now one family: every piece stands on the same two-step plinth, king, queen and bishop share a slender waisted stem and differ by their heads (a cross over a domed crown, a ball over a spiked coronet with five tipped points, a ball over a slit mitre), the rook has a three-tooth battlement and a tapered tower, and the knight is a horse's head in profile with one pricked ear, a mouth line and a mane of short strokes. The pawn keeps its ball, collar and bell, now 18 to 90 of 100 tall. Preview at any size: `PIECES_CELL=330 PIECES_PREVIEW=/tmp/sheet.png pnpm exec vitest run --project @chezz/pieces`; `PIECES_DUMP=<dir>` writes every piece as an SVG (used to build the picture-import model).

## Round 5 (chat 20)

The owner asked for the logo knight in the piece set (the large knight of the two-knight mark), a wider bishop foot, a king that does not look like the bishop, and no ball above the queen. Classic now uses the logo knight (converted to absolute coordinates and scaled by 2.05 into the 100 x 100 box, eye and nostril as marks), plinth widths that grow with rank (pawn 54, bishop 58, rook 62, knight 68, king 66, queen 68), a wide domed king crown with a seam and a band, a bishop with a slim pointed mitre, and a queen with a ball on each of five points, a full gown and no ball above the crown. Because the knight derives from cburnett, the set is marked `GPL-2.0-or-later` and `THIRD_PARTY_NOTICES.md` carries the attribution (not legal advice). The other sets are unchanged.

## Round 6 (chat 21)

The owner found the Classic knight's back out of position (the rump bulged past the plinth), the queen as short as the pawns, the bishop thinner than the pawns and the king like a soldier's helmet. Changes: the knight is half of the Symmetric double-headed horse at full size (not a copy: own plinth, mane line, eye and nostril); heights now follow value (king 91.5, queen 88, bishop 86.5, knight 85.5, rook 80.5, pawn 75 of 100, measured from the review sheet); the bishop has a 37-wide mitre, a 41-wide collar and a flaring stem on a 60-wide plinth; the queen's crown rises to y 6; the king is a cross over a flat-rimmed crown with three rounded teeth (no dome, no seam lines) on a flared cup and a straight tapering robe. Plinth widths: pawn 54, bishop 60, rook 62, knight 68, queen 70, king 70. With the logo knight gone the whole set is original again and is `CC0-1.0`.

## Round 7 (chat 23)

**Symmetric.** The owner liked the rook (battlement block), bishop (lens with a pearl at each end) and knight, but found the queen (eight-point star) and king (cross) almost unchanged from the original file. Both were redrawn in the same figurative style and still map onto themselves under a 180 degree turn:

- **Queen:** a crown at each end, five points with a pearl on every tip, on one shared band with three jewels. Pointed and wide.
- **King:** the sovereign's orb and cross at both ends: a domed crown with two arches under a Latin cross, on the same kind of band, with a line across the middle. Round where the queen is pointed, and the tallest piece (it reaches y 3 and 97 of 100).
- **Knight:** the two heads now stand on one vertical axis (`SHIFT` 1.2 centres both heads on x = 50, so their outlines line up like the rook's and the bishop's). Before, the top head was moved 7 units left and its twin 7 right to give a Z-like flow; the owner noticed that the halves did not line up. That offset was deliberate, not a drawing error, and is now gone.
- **Pawn:** unchanged (a disc with a ring: the only form that stays clean from both sides, and the smallest piece).

**Classic.** The king's stem is wider (62 to 74 units at the waist, from 18 to 26), close to the queen's 31.

## Round 8 (chat 24)

**Symmetric queen and king.** The owner said both looked like a ship's wheel (the previous drawings looked down on a crown: a disc with eight pearls, a disc with a plus-shaped arch). Both are now crowned figures again, built like a playing card's court figure: one half and the same half turned upside down (`rotated`), joined at a waist from x 34 to 66.

- **Queen:** five points (heights 15, 19, 19, 23, 23 from the middle outwards) with a pearl of radius 3.9 on every tip, a band line near the waist.
- **King:** a dome (top y 21) with a Latin cross above it (arms 9 units thick, the piece reaches y 6.5 and 93.5), a line down the dome and a band line.
- The pair differs in the top only (points and pearls against dome and cross), the same way the Classic queen and king differ. Checked at 46 px (a phone square): the crown points, pearls and crosses stay readable.

## Round 9 (chat 25)

The owner still did not like the double crowns of round 8 and asked for a more minimal design. **King:** one cross with arms that widen towards their ends (cross pattée), points (9, 36) to (91, 64) of the 100 box. **Queen:** a crown with three points at each end (width 56, tips 17 and 20 from the edge) and a small pearl (radius 4) on every point; the pearl-free version looked like a zigzag ribbon. No lines, bands or waist on either. The shadow of the whole set has no direction (`html[data-pieces='symmetric']`, see `board.css`).

**Symmetric, round 13.** The queen's sides bend in a little towards the middle (waist at x 26 and 74 of 100, quadratic curves) instead of running straight, and the queen is a single closed outline: two abutting halves left a faint line across the middle where the anti-aliased edges met. The rook is drawn at 1.2 times its earlier size (`ROOK_SCALE`, about 62 units wide) so it stands level with the king, queen and bishop.

**Round 14.** The Symmetric queen has one line across its middle (waist to waist). The slit of both bishops rises to the right (Classic `M58 32L42 46.5`, Symmetric `M59 35L41 65`); it fell to the right before.

## Modern (chat 36, M3-4)

First of the extra sets (flat modern style): `packages/pieces/src/sets/modern.ts`, id `modern`, CC0, not symmetric. Smooth silhouettes with no plinth steps: one rounded bar is the foot of every piece (pawn 42 wide, knight 46, bishop 50, rook 52, queen and king 56). Heads: ball pawn; rook with one wide notch (two merlons, not Classic's three teeth); egg-shaped bishop mitre with a ball and a slit rising to the right; queen with five plain points (no balls); king with a cross over a low three-point crown (no dome, so it is not a helmet); the queen and king share one gown so the cross is the difference. The knight is the same horse profile as Classic's with a different base and a curved mane line: **the owner may want a more different horse**. Heights (tops, in drawing units): king 3, queen 8, bishop 9, knight 14, rook 16, pawn 22. The picture-import model includes the set (`tools/vision/build-model.mjs` now lists `modern`; `own-sets.test.ts` reads it). Review sheet: `PIECES_PREVIEW=/tmp/sheet.png PIECES_CELL=170 pnpm exec vitest run --project @chezz/pieces` (Modern is the bottom two rows; `PIECES_CELL=46` for phone size).

### Modern, chat 37 (owner: queen not tall enough, bishop slit too close to the edge)

The queen's crown is taller (centre point 8, was 16; inner points 20, outer 28; valleys at 37 and 39) so the queen is now clearly above the rook and the knight and level with the bishop's ball; the king's cross went up by 3 units (top 3) so the king stays the tallest. The bishop's slit is shorter and centred in the egg (`M43 47L55 34.5`): its upper end is now 8.5 units from the edge (it was 4.0), the lower end 10 (it was 11.3).

## Geometric (chat 37, M3-5)

Second extra set (`packages/pieces/src/sets/geometric.ts`, id `geometric`, CC0, not symmetric): straight edges, circles and one flat bar for a foot (corner radius 1.2; pawn 46 wide, knight 46, bishop 50, rook 52, queen and king 56). Heads: a ball on a cone (pawn); a block with two square notches and a line under the crenellation (rook); a diamond with a ball on top and a slit rising to the right, on a cone (bishop); an angular horse with faceted mane line and a round eye (knight); a three-peak crown with a ball on each peak (queen); a flat crown block under a cross (king). Heights (tops): king 5, queen 8, bishop 9.4, knight 13, rook 17, pawn 22. The bishop's slit ends are 6.9 and 7.6 units from the diamond's edge (checked numerically, the owner asked for this margin on Modern). The picture-import model includes the set (`tools/vision/build-model.mjs`, `own-sets.test.ts`). Review sheet: `PIECES_PREVIEW=/tmp/sheet.png PIECES_CELL=170 pnpm exec vitest run --project @chezz/pieces` (Geometric is the bottom two rows; `PIECES_CELL=46` for phone size).

## Outline (chat 47, m5r)

Third extra set (`packages/pieces/src/sets/outline.ts`, id `outline`, CC0, not symmetric): slim line-art pieces. The contour is
1.7 units (the other sets use 2.2) and every piece carries engraved lines: a seam on the two-step plinth, rims and folds, a small
glint on each ball. Heads: ball pawn; rook with three teeth and stone courses; slim mitre with a slanted slit (`M45.5 43.5L54 32.5`,
ends 8.3 and 7.7 units from the mitre's edge, measured on the curve); queen with five ball-tipped points over one band; king with a cross joined to a three-lobed crown
(no dome, so it is not a helmet); a long-necked horse with a pricked ear, two mane lines, a mouth line, eye and nostril. The queen and
king share one gown. Heights (tops): king 3.5, queen 6.7, bishop 6.3, knight 12.5, rook 16, pawn 20.5. The contour was first 1.0 and
was too faint for white pieces on light squares at phone size (0.5 px at 46 px), so it is 1.7. The picture-import model includes the
set (`tools/vision/build-model.mjs`, `own-sets.test.ts`). Review sheet: `PIECES_PREVIEW=/tmp/sheet.png PIECES_CELL=150 pnpm exec
vitest run --project @chezz/pieces` (Outline is the bottom two rows; `PIECES_CELL=46` for phone size).

## Emblem (chat 48, m5t; redrawn four times in chat 49, m5u; replaces the Figurine set of m5s)

The owner found the extra sets too alike: every piece had the same stem and foot and only the head differed, while the chess.com and
Lichess main sets differ in the whole shape. Emblem (`packages/pieces/src/sets/emblem.ts`, id `emblem`, CC0, not symmetric) gives
each piece a silhouette of its own on one thin base. History: m5t heads on a thin stand (rejected); a stepped foot with collar and trumpet
neck (rejected: same bottom on king, queen and bishop); one base and one top line for all six (rejected: king like a grave, queen sharp,
rook like a perspective drawing, thin knight neck, bishop like a bowling ball, pawn as tall as the rest); then a rounded set (pearl
crown, straight tower, arch bishop). The owner then sent screenshots of the chess.com pieces (green board) and the Lichess pieces
(blue board) and asked for the chess.com queen, bishop and knight and the Lichess king as models, every piece unique at a glance and none
sharing parts. The current version is drawn for this project (similar in idea, not copied outlines):

- **Pawn:** a round pin, the smallest piece (ball r 14). **Rook:** a battlement with a curved waist that flares to the base (wider at the
  bottom than at the top, so no perspective look) and a door arch. **Bishop:** a leaf-shaped mitre with a ball on its tip and a slit that
  hooks across the middle. **Queen:** a five-point crown, a ball on every tip, over a bowl that narrows to the base. **King:** two big rounded
  lobes with a leaf between them, a band and a small cross. **Knight:** a horse head with one ear, two mane lines, eye, nostril and mouth on
  a broad neck (48 units at the base).
- **One thin base per piece** (`base(width)`, one rounded bar, 46 to 62 wide): no collar, no neck, no second step.
- **Heights as in the other sets:** king and queen tops at 5.4, bishop 9.4, knight 12, rook 17, pawn 30.

**In the other sets (chat 49).** Bishop against pawn: in Classic, Modern, Outline and Geometric the pawn is drawn smaller than the rest
(`scaleArt(pawn, 0.92 to 0.95, 0.91 to 0.94)`, enlarged a little after the first, too small, attempt) and the bishop slimmer, except in
Outline where the owner wanted it a little fatter (1.06). The king is lowered uniformly until its top is as high as the queen's
(`matchTop(king, queen)`). Classic's bishop is now a leaf-shaped mitre with a hooked slit on the two-step plinth (inspired by the chess.com
bishop, not the same). Outline: the king's cross is bigger and the rook's stray vertical line in the top centre is gone. Modern: the
knight's back no longer sticks out past its foot. `scaleArt`, `artTop` and `matchTop` are in `path.ts`.

**Cut-outs (chat 49).** A second subpath inside a body path is a hole: `pieceMarkup` fills with `fill-rule:evenodd`, so the board shows
through it and it gets its own outline. `crescent()` in `path.ts` draws the chess.com-like cut used by the Classic and Emblem bishops
(width 11; below about 8 the outline closes the gap). Emblem's base is now 5.5 high (bodies end at y 85) and its pawn is as tall as the
pawns of the other sets. Symmetric bishop with a cut: two preview variants were sent (two crescents half a turn apart, or one
S-shaped cut); not applied until the owner chooses.

Review sheet: `PIECES_ONLY=emblem PIECES_CELL=170 PIECES_PREVIEW=/tmp/sheet.png pnpm exec vitest run --project @chezz/pieces` (`PIECES_CELL=46`
for phone size). The picture-import model includes the set (rebuild after any art change, see `docs/HISTORY.md`). Shaded and pixel still need the
two renderer options (gradients, square joins): ask the owner before building them.

## Ornate, Pixel and 3D

Ornate is engraved (beaded plinths, masonry, jewels). Pixel is drawn as text sprites on a 5-unit grid. 3D derives shadow and
highlight bands from each solid's profile, using the optional `shades` and `lights` layers of `PieceArt`.
