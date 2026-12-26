# aim5

## Brief

A cold critic on main found that tap4's select zoom hurt readability:
- At 844×390 with Wren aiming Bolt, enemy target rings and enemies were clipped at the top.
- At 390×844, the zoomed board sat up and to the left, cropping enemies on the right. About
  200 px of empty space was left between the board and the bottom HUD.

The PM's new ruling amends tap4. While a wright is selected, the player still sees every
threat: every enemy, every house, every intent or target marker and all of her lit tiles stay
fully on screen and clear of the HUD. The zoom is the largest that allows this, capped at 1.5,
and there is no zoom below about 1.1. The frame centres in the free area between HUD elements,
not on the screen. tap4's tap snap stays, and the camera still eases.

- Worktree `.claude/worktrees/aim5`, branch `ws/aim5`, port 5463.
- Owns `src/render/aim.ts`, `camera.ts` and `tap.ts`.

## Log

### What landed (ws/aim5)

**The solver (`src/render/aim.ts`)**
- Adds a new kind of point, `mustSee`. It must be on screen (inside the 10 px pad) and clear of
  every HUD rect, and it grows the aim box.
- tap4's `keepOut` ("off screen, or clear of the HUD") is still there, but the aim no longer
  uses it.
- Centring: once a placement fits at the chosen zoom, the box slides 2 px at a time along x,
  then y, then x again, as far as it still fits each way, and settles in the middle. The frame
  therefore centres in the room the HUD leaves. In portrait, the board sits midway between the
  top bar and the bottom panel.
- Allocation-free, with preallocated buffers. It runs on a select or an arm, never per frame.

**The camera (`src/render/camera.ts`)**
- `aimMust(wx, wy, wz)` projects a world point into the solver.
- `update` and `fit` are unchanged and still allocation-free.

**The aim feed (`src/render/index.ts`, the `aim()` block only)**
This file is not in my brief, but the camera's aim input lives there, and tap4 wrote this same
block. Every point that used to be `aimKeep` is now `aimMust`:
- each unit: feet, head and plate, and both sides of the body;
- each house: roof, eaves and footprint corners.

It also adds these as `aimMust`:
- every tile a Drowned intent hits (render `intentTiles`): the ring's four corners, plus the
  "×N" badge's spot above and to the right;
- every spawn mark;
- every squall mark.

The no-zoom threshold (`FOCUS_MIN` 1.12) and the 1.5 cap are unchanged.

**Taps (`src/render/tap.ts`)**
Unchanged. tap4's 22 px snap carries the smaller zooms.

**Tests**
- `src/render/aim.test.ts`, three new cases:
  - a must-see point holds the zoom down and stays on screen and clear;
  - the solver gives up rather than hide one;
  - it centres in the gap between a top bar and a bottom panel, not at the screen's middle.
- `tests/e2e/aim5.spec.ts`: the seed 7 battle at 844×390, 667×375, 390×844 and 360×780, on
  turn 1 and on turn 2 (after the Drowned have acted). It runs unselected, then with Wren picked,
  then with Bolt armed. Each time, these must be on screen and not under a `.sw-hud` or
  `.sw-float` element:
  - every unit's feet, head and sides;
  - every house's roof and eaves;
  - every intent tile's corners;
  - every spawn and squall mark;
  - every lit tile.

  Intent tiles come from the rules (`src/rules/drowned.ts` `intentTiles`, imported in the page
  from the dev server), not from the render code under test.

### Tile sizes (CSS px, seed 7 battle, w × h, zoom)

| viewport | unselected | Wren picked, before | Wren picked, after | Bolt armed, before | Bolt armed, after |
| --- | --- | --- | --- | --- | --- |
| 844×390 | 72.9 × 36.7 | 91.9 × 46.3 (1.26) | 86.0 × 43.3 (1.18) | 88.9 × 44.8 (1.22) | 86.0 × 43.3 (1.18) |
| 667×375 | 56.4 × 39.9 | 71.0 × 50.2 (1.26) | 66.5 × 47.0 (1.18) | 68.8 × 48.6 (1.22) | 66.5 × 47.0 (1.18) |
| 390×844 | 47.3 × 39.2 | 70.9 × 58.8 (1.50) | 53.9 × 44.7 (1.14) | 70.9 × 58.8 (1.50) | 53.9 × 44.7 (1.14) |
| 360×780 | 43.5 × 36.1 | 65.2 × 54.1 (1.50) | 49.6 × 41.1 (1.14) | 65.2 × 54.1 (1.50) | 49.6 × 41.1 (1.14) |

- On turn 2 (after) every viewport gets a little more zoom: 1.26 in landscape, 1.22 in portrait.
- Before, on turn 1, the spec fails at 844×390 and 667×375 with Bolt armed: a squall mark at
  (7, 1) is under End turn or off screen. Portrait fails too: the house at (7, 2) is off screen.
- The unselected size is unchanged at every viewport, for the reason under "Unselected" below.

### Unselected

- At zoom 1 the whole land already reaches the HUD on both axes. In 844×390, the far corner sits
  just under the help banner and the near corner at the screen's bottom edge. The left and right
  corners sit against the side columns.
- A bigger zoom-1 frame would put bare land under the HUD or off screen, so I left it alone.
- The selected frames show that a "threats only" frame could reach about 1.18 to 1.26 in
  landscape (43 to 46 px tiles) while unselected. That would mean the unselected view no longer
  shows the whole land, and it would re-solve as units move. That is a design call, and the
  camera would also need phase hooks from `src/scenes/battle.ts`. See "Decisions for the PM",
  point 3.

### Verified

- `pnpm check` and `pnpm build` pass.
- e2e: aim5, tap4, board5, input2, mobile, hud-bounds and battle all pass (82 tests). tap4's
  932×430 selected frame is now 95.5 × 48.1 (1.18), down from 121.4 × 61.1 (1.5).
- Headed WebGPU screenshots, in `docs/design/screens/local/aim5/` and `aimbefore/`:
  - 844×390: every ring, both houses, the squall mark by Undo and every enemy are in view.
    Nothing is clipped at the top.
  - 390×844 and 360×780: the board is centred in the gap between the top bar and the prompt,
    with both side houses on screen.

### Assumed, not verified

- No hand play on a real phone.
- Rain, frost and gust bands are whole rows, so they are not must-see points. Only squall marks
  are.
- The badge spot is an estimate: up to a roof's height, a little to the right of the tile.

## Decisions for the PM

1. **Every threat stays seen while aiming (aim5, amends tap4's aim zoom).**
   - While a wright is selected, the frame keeps every unit, every house, every tile a Drowned
     intent hits (with its badge), every spawn and squall mark, and her lit tiles fully on
     screen and clear of the HUD.
   - The zoom is the largest that allows that, up to 1.5. Below 1.12 there is no zoom.
   - Units and houses may no longer leave the screen.
2. **The aim frame centres in the free area (aim5).** Among the placements that fit, the frame
   sits in the middle of the room the HUD leaves on each axis, not at the screen's centre. In
   portrait it centres in the gap between the top and bottom HUD.
3. **Proposed, not done: an idle "threats" frame.** While nothing is selected, the same solve
   (with wrights in place of lit tiles) could zoom landscape to about 1.2, for 43 to 46 px tiles,
   with every unit, house and threat still in view. Bare land corners would then go under the
   HUD. It needs a phase hook (player turn, not busy) from `src/scenes/battle.ts`.

## Requests

- **PM:** `src/render/index.ts`'s `aim()` block changed, because the camera's feed lives there.
  No other part of that file changed except the `intents` import.
