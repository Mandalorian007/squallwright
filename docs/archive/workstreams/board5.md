# board5

## Brief

You are the board5 lane of Squallwright. Playtest feedback: "map needs to take up more screen, too
hard to tap what I want."

- Worktree: `<repo>/.claude/worktrees/board5`, branch `ws/board5`, off `ws/readout`.
- Follow `docs/workstreams/_common.md`. Dev port: 5455.

Goal: make the board's tiles as large as possible at 844×390, 667×375, 932×430 and 390×844,
while every control stays at least 44 px and nothing overlaps a tappable tile. Target: 25% more
tile width than the readout lane's numbers in landscape, and a real gain in portrait.

Design calls from the PM (open to measurement):

1. Landscape rails: narrow them, compact the wright cards, move rarely used buttons to a small
   top-corner cluster.
2. Top band: remove it as a reserved strip; the help line and turn info float over the sea.
3. Use the diamond: HUD clusters in the bounding box's empty corners; the camera fits the
   diamond, not its bounding box, against the HUD's shapes.
4. Portrait: an aim zoom that frames the lit tiles and their source and eases back; it must
   never hide a lit tile.

Keep: wright, action, target flow; the help line; input3's armed-ability panel; health plates;
three lights only.

Files: `src/ui/layout.ts`, `src/ui/styles.ts`, `src/ui/hud.ts` (layout and markup only),
`src/render/camera.ts`, the camera and HUD parts of `src/render/index.ts`.

## Log

### What landed (ws/board5)

- **Phone landscape has no rails and no top band.** `src/ui/layout.ts`: the form's grid is one
  `fill` cell, and all eight widgets are placed by rect (the engine's `free` placement) from one
  pure function, `landscapeRects(width, height, safeArea)`:
  - top left: the readout or help line, 44 px high, over the sea beside the board's far corner
    (up to three lines of 12 px; a card only while it says something). The turn banner takes
    the same place while events play.
  - left column under it: the Almanac (56 to 96 px, whatever the commands can spare), the
    storm-glass (34 px), and at the bottom the picked wright's commands (Move, Cancel, the
    abilities, input3's armed panel).
  - top right: turn, mute, pause (132×44).
  - right column under it: the three wright cards (44 px each), then undo and rewind
    (two 44 px buttons), the forecast and End turn at the bottom.
  - The side columns are 100 to 132 px wide (were 128 to 150): as slim as two 44 px buttons
    where the width binds (667 px), and as wide as the board cannot use anyway where the height
    binds (844, 932).
  - The inspect card opens over the left column, as before.
- **The camera fits the board's outline, not a box in a box.** New `src/render/frame.ts` (pure):
  `fitFrame(bounds, keepouts, w, h)` finds the largest board outline (the land's diamond, the
  bodies and plates of units on its edge tiles, a sliver of the island's side) that is inside
  the screen and touches none of the HUD's blocks (`hudKeepouts`: the readout, the turn cluster
  and the two columns), searching position, scale and pitch. It returns the outline's box, and
  `BoardCamera.fit` given that box lands on the same view, so the camera's own fit is
  unchanged. It runs when the screen or the board's size changes (1 to 25 ms), never per frame.
  `src/render/index.ts` calls it in phone landscape; the other forms keep the free-rect path.
- **Aim zoom** (`BoardCamera.aimBegin/aimAdd/aimFrame`, `src/render/index.ts`): after a touch
  select, the camera frames the wright and every tile lit for her (her reach, then an armed
  ability's targets) at up to 1.5×, and re-frames when the lit set changes. Where the lit
  tiles span the board it shows the whole board. A pinch or a drag hands the camera back until
  the next select; dropping the selection eases back out (the scene's existing
  `camera.focus(null)`). It only runs where a tile at zoom 1 is under 56 px across (portrait
  on the 8×8 board); in landscape the board does not move on select.
- Health plates in phone landscape show anywhere on the safe screen (they used to hide outside
  the rails' free rect, which is now the whole screen).

### Tile sizes (8×8 battle `?scene=battle&seed=7`, CSS px, real WebGPU Chromium)

| Viewport | readout (before) | board5 (after) | Width | Height |
| --- | --- | --- | --- | --- |
| 844×390 | 65.1 × 32.6 | 72.9 × 36.7 | +12% | +13% |
| 667×375 | 49.9 × 35.2 | 56.4 × 39.9 | +13% | +13% |
| 932×430 | 72.8 × 36.4 | 80.9 × 40.7 | +11% | +12% |
| 390×844, whole board | 47.3 × 33.4 | 47.3 × 33.4 | 0 | 0 |
| 390×844, wright picked (aim zoom 1.5×) | 47.3 × 33.4 | 70.9 × 50.1 | +50% | +50% |

The 25% landscape target is not met: see below.

Why landscape stops there: at the 30° pitch the board with a wright's headroom is 5.3 tiles
tall, so a 390 px screen holds a 73 px tile with no HUD at all (375: 70 px, 430: 81 px). 844
and 932 are now at that ceiling: the HUD costs them nothing. A wider tile there needs a lower
pitch or less headroom (see Proposed decisions). At 667 the width binds; the solver spends the
spare height on pitch (45°), which makes the tile taller, the dimension a thumb misses first.

### How to see it

- `?scene=battle&seed=7` or `?scene=battle&situation=1` at a phone viewport.
- Screenshots (git-ignored): `docs/design/screens/local/board5/e2e-<viewport>.png`,
  `-selected`, `-aim`, `-8x8-selected`.
- `tests/e2e/board5.spec.ts` prints the sizes and checks that no HUD element is over any tile.

### Verified

- `pnpm check` passes (743 unit tests, with new `src/render/frame.test.ts` and an aim-zoom case
  in `src/render/camera.test.ts`), after merging main.
- One e2e turn under the machine lock, which builds first: `board5`, `readout`, `battle`,
  `board`, `hud`, `hud4`, `hud-bounds`, `mobile`, `input2`, `a11y`: 75 passed, 0 failed.
- `board5.spec.ts` at the four phone viewports: the sizes above; no `.sw-hud` or floating
  element under any tile's centre or 40% of the way to its corners; every HUD button at least
  44 px and on screen, also with the armed panel open; with a wright picked and with Bolt
  armed, every lit tile on screen and clear of the HUD; on the 8×8 board in portrait the select
  zooms to 1.5× and Cancel brings the whole board back; in landscape the select does not move
  the board.
- Looked at the 844×390, 667×375 and 390×844 screenshots.

### Assumed, not verified

- Safe-area insets (a notch) are passed through `landscapeRects` and the solver but were only
  run with zero insets.
- Frame times were not re-measured; nothing was added to the per-frame path except three number
  compares in `fitCamera`.
- Not played by hand on a real phone.

### Proposed decisions (for DECISIONS.md, PM to write)

- **D-board5-1. Phone landscape places the HUD in the board's empty corners.** No rails and no
  top band; every widget has a rect from `landscapeRects`, and the camera fits the board's
  outline against those rects. A new landscape widget gets a rect there and, if it can cover
  the board, a keepout.
- **D-board5-2. Landscape tiles are capped by the screen's height at the 30° pitch.** 844×390
  is at 72.9 px (+12%), 932×430 at 80.9 px (+11%): the 25% target cannot be met there without
  changing the view. Options if more is wanted, from the frame's geometry and not measured: pitch 26° gives about
  8% more width and 5% less height per tile; cutting the headroom over the far corner (plates
  tucked beside units) gives about 10%.
- **D-board5-3. Aim zoom where tiles are small.** A touch select frames the wright and her lit
  tiles (up to 1.5×) when a tile is under 56 px at zoom 1; never past the point where a lit
  tile would leave the screen. This reverses input3's "portrait never zooms on select" for the
  8×8 board; enemy intents outside the frame are off screen until the selection drops.

### Open issues

- Portrait at zoom 1 is unchanged (47.3 px): the width binds, so folding the two bottom rows
  into one would not grow a tile, and was left alone.
- The portrait help line is 36 px high (before this lane too); landscape's is 44.
- The landscape columns are narrow: the armed panel's text wraps to three or four short lines
  at 667 px. Wording belongs to words3.
- `fitFrame` assumes a square board (true of every board today).

### Requests

- `src/scenes/battle.ts` (not mine): none needed. The aim zoom rides the existing
  `camera.focus` and `render.select` calls.
