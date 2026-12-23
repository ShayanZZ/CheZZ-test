# Importing a position from a picture

`packages/vision` reads a chess position from a screenshot. It has no DOM and no network; it takes the pixels (`{ width, height, data }`, RGBA) and returns a `Detection`.

## How it works

1. **Board.** `findGrid` looks for the 8 x 8 grid whose lines carry the strongest edges: a coarse search on a shrunken copy, then a fine search on the full picture. The score is the average of the middle half of the 18 lines, so a strong picture frame cannot stand in for a grid.
2. **Squares.** Each square is shrunk to 64 x 64. Its own colour is the median of its edge; pixels that differ from it form the piece. Corner marks (file letters, rank numbers) are dropped, small gaps are closed, and what an outline encloses is filled (a white piece on a white square is only an outline).
3. **Occupied or empty.** By the silhouette's area and size; a legal-move dot is too small to count.
4. **Colour.** The inner brightness of each piece, split into two groups.
5. **Shape.** The silhouette is scaled into a 16 x 16 grid (aspect ratio kept) and compared with a built-in model of shapes (`model-data.ts`, built by `tools/vision/build-model.mjs` from the Lichess open piece sets, CheZZ's own sets and two fonts; only numbers derived from the silhouettes are stored, no artwork). Pieces that look alike are grouped and named together; a group of three or more is pawns, a group of two is not kings, and each side has one king.
6. **Orientation.** Judged from where each side's pieces stand; the person can flip it.

## What it cannot do (yet)

- Photographs of physical boards (perspective, glare). Not planned; only screenshots are read.
- Name pieces of an art style it has never seen (a fantasy set): it still finds every piece, colour and group, and the editor changes a whole group at once.
- Know whose turn it is when no last move is highlighted and no king is in check, or whether castling is still allowed: castling is offered where king and rook are at home, and the editor changes both.

## Tests

`pnpm exec vitest run packages/vision` reads the five boards in `packages/vision/tests/fixtures/` (supplied by the owner). `VISION_DEBUG=1` prints the grid and the placements.
