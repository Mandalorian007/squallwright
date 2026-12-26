# frame4: board fit, calm camera, solid target fill (refine4 #6, #7, #9)

Lane: ws/frame4, port 5522. Owns `src/render/index.ts` camera/follow, `camera.ts`, `overlays*.ts`
target fill, `tests/e2e/board5,tap4,aim5,edge-hint`.

## What changed

- **#6 Board fit (index.ts `fitCamera` / `mustSpan`).** Portrait crop tile is no longer a flat
  56 px. On each battle sync the span across the screen (x - y) of every must-see tile (houses,
  spawn zone, deploy tiles, living units' footprints) is measured; the crop tile is the largest
  of 56 px that fits that span in the screen less 4 px a side, floored at 50 px (PM call). Maps
  whose must-see tiles never reach the side tips keep 56 px.
- **#6 Rest framing (`frameUnits`).** At rest the board frames, in order: all must-see tiles at
  0.8 of a tile's half-width; the same at body width (0.6, so a house or Drowned is whole); then
  units + spawn marks; then the wrights. At 360 the 50 px floor cannot hold both tips at 0.8, so
  the body pass keeps both tip houses / NEXT TURN tiles whole (Choir, weir, mill-dam).
- **#7 Calm camera.** `homePan` runs only when the map's must-see set changes (a new board), not on
  every sync. Deselect in portrait at zoom 1 no longer re-centres (`focus(null)` only resets after a
  pinch, or in landscape). A pick still pans only if her reach would be off screen (follow, as
  board3). Measured on the final at 390: x of tile (0,0) stayed at 197 px through pick, arm,
  cancel and move for all three heroes.
- **#9 Solid target fill (overlays.ts).** AIM_HERO fill alpha 0.5 -> 0.78 (k 0.85 -> 0.95) and a whole
  hero-colour frame over the tile, brackets kept on top; threat rings around targets take the
  hero colour.
- e2e floors: board5 and tap4 portrait minW 55.5 -> 49.5, minH 51/47 -> 46.

## Per-map table (8x8, tile px w x h, clipped = house/Drowned/spawn/NEXT TURN off screen at rest)

| Map | 390x844 | clip | 360x780 | clip | 844x390 |
|---|---|---|---|---|---|
| millrace | 56 x 51.9 | none | 56 x 47.7 | none | 72.9 x 36.7 |
| reedbeds | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| sluice | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| the-cut | 50.9 x 47.2 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| weir | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| mill-dam | 50.9 x 47.2 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| sea-wall | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| the-stair | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| windbreak | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| needles | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| the-light | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| blowhole | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| black-ice | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| floodmeadow | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| ice-road | 56 x 51.9 | none | 54.2 x 47.8 | none | 72.9 x 36.7 |
| lantern-mere | 54.6 x 50.6 | none | 50.3 x 46.6 | none | 72.9 x 36.7 |
| reed-maze | 50.9 x 47.2 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| still-pool (Choir) | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |
| the-eye (final) | 50 x 46.4 | none | 50 x 46.4 | none | 72.9 x 36.7 |

Landscape unchanged (72.9 x 36.7, no clip, no pick pans).

Before (56 px everywhere): 390 clipped weir, mill-dam, floodmeadow, still-pool; 360 clipped
the-cut, weir, mill-dam (NEXT TURN label at x 360-416), the-light, floodmeadow, lantern-mere,
reed-maze, still-pool. Pick pans were up to 25 px at 390 and 53 px at 360; now most are 0-2 px,
the largest 25 px (millrace Hesper, 56 px tiles) and 28 px at 360.

## Gaps

- At 360 the 50 px floor binds on most maps: both tips are whole at body width but the tip tiles'
  far corners can sit at the screen edge. Tap snap covers taps there.
- Picks still pan up to ~28 px when a hero's reach is off a tip (PM rule: pan only then).
