# tap4

## Brief

You are the tap4 lane of Squallwright. Playtest: "map needs to take up more screen, too hard to tap
what I want."

- Worktree `.claude/worktrees/tap4`, branch `ws/tap4`. Dev port 5457.
- Owns `src/render/camera.ts`, the board fit and keepout, and tap hit-testing (board picking).
  Not `src/ui` (hud4), overlays and colours (board4b), or units, health pips and occlusion
  (units4).

The job:

1. Generous hit-testing: a tap snaps to the nearest actionable target (a lit tile or a unit)
   within about 22 px, and a tap on a unit's body picks the unit. Unit tests for the math.
2. Landscape aim zoom when the zoom-1 tile height is under 44 px, like portrait's.
3. Portrait unselected: use the empty bands so tiles get bigger, whole board still visible.
4. Keepout everywhere: zoomed or not, no unit, house or lit tile under a HUD element at
   844×390, 667×375, 932×430, 390×844 and 360×780. HUD rects come from the DOM. The camera eases.
5. No per-frame allocations in the camera's update and fit.

## Log

### What landed (ws/tap4)

- **Taps (`src/render/tap.ts`, `src/render/index.ts` `pick`).**
  - The ray pass is unchanged: units' boxes first, then tile columns. An occupied tile picks its
    unit.
  - When the ray finds only a bare tile, the sea or nothing, a `TapTargets` list is built from
    the screen. It holds every lit tile as a diamond (priority 2) and every unit's body as a box
    from its feet to its head, 1.2 times its radius wide (priority 1; a unit faded for occlusion
    gets 0).
  - The nearest target within 22 CSS px wins, with ties going to the higher priority. Deep in a
    bare tile (inside the inner half of its diamond), only a direct hit on a target counts, so
    a tap on a bare tile's middle still means that tile.
  - Off the board, the old 44 px nearest-tile fallback stays.
  - This replaces the old D-012 snap (nearest lit centre within max(22, 0.45·th)).
  - Allocation-free: the typed arrays are preallocated.
- **Aim zoom (`src/render/aim.ts`, `BoardCamera.aimBegin/aimAdd/aimKeep/aimRect/aimFrame`).**
  - On a touch select (and when the lit tiles change), the camera solves for the largest zoom
    up to 1.5 at which:
    - the wright and every lit tile are on screen and clear of every HUD rect;
    - every unit (feet, head and plate, both sides of the body) and every house (roof, eaves,
      footprint corners) is either clear of the HUD or entirely off screen.
  - The search steps the zoom down from the cap. At each zoom it tries placements by distance
    from the free rect's centre (the ideal, the extremes, 13 samples, flush against each rect
    edge).
  - Where no zoom of 1.12 or more works, the view stays the whole board.
  - HUD rects are read from the DOM (`.sw-hud, .sw-float`; visible boxes only, not ones bigger
    than half the screen). In portrait the banner band is added as well. The aim runs again 2
    frames later, so the new selection's panel is in the rects.
  - Zoom and pan ease as before. A pinch or a drag cancels the aim frame until the next select.
- **Landscape zooms too.** The aim is gated on the zoom-1 tile height: under 44 px (every phone
  tested), it zooms up to 1.5; at 44 px or more (desktop, large tablets), it zooms only to the
  old focus cap.
- **Portrait pitch.** In phone portrait the pitch may rise to 56° (from 45°), so the spare
  height becomes taller tiles. The whole board still shows. Other forms keep 45°.
- **Camera, allocation-free.**
  - The state lives in one `Float64Array`.
  - `fit` re-solves pitch and scale only when its inputs change (canvas, free rect, band, pitch
    cap, board), and rewrites the projection in place only when zoom or pan moved.
  - `aim` reuses one eye vector and constant target and up vectors.
  - `tileSizePx()` returns a reused object (the dev probe copies it).
- **Tests.**
  - `src/render/tap.test.ts`: diamond and box distance, depth, snap radius, body hit beats a
    near miss, priority, capacity.
  - `src/render/aim.test.ts`: centring, keeping lit tiles off a rect, a house never half under
    the HUD, giving up.
  - `src/render/camera.test.ts`: the aim test adds the portrait HUD strips.
  - `tests/e2e/tap4.spec.ts`: five phone viewports. Checks the unselected and selected size,
    the keepout of units, houses and lit tiles against the live DOM, easing back on cancel, a
    tap past Wren's tile picking her, and a tap 15 px off a lit tile arming that move.
  - `tests/e2e/board5.spec.ts`: on the 8×8 board, landscape now zooms on a select too.

### Tile sizes (CSS px, seed 7 battle, 8×8 board, w × h)

| viewport | unselected before | unselected after | selected before | selected after |
| --- | --- | --- | --- | --- |
| 844×390 | 72.9 × 36.7 | 72.9 × 36.7 | 72.9 × 36.7 (zoom 1) | 94.8 × 47.7 (zoom 1.30) |
| 667×375 | 56.4 × 39.9 | 56.4 × 39.9 | 56.4 × 39.9 (zoom 1) | 71.0 × 50.2 (zoom 1.26) |
| 932×430 | 80.9 × 40.7 | 80.9 × 40.7 | 80.9 × 40.7 (zoom 1) | 121.4 × 61.1 (zoom 1.5) |
| 390×844 | 47.3 × 33.4 | 47.3 × 39.2 | 70.9 × 50.1 (zoom 1.5) | 70.9 × 58.8 (zoom 1.5) |
| 360×780 | 43.5 × 30.8 | 43.5 × 36.1 | — | 65.2 × 54.1 (zoom 1.5) |

The landscape unselected size is unchanged. It is bound by board5's corner HUD: the board's
left and right corners already sit between the side columns. Growing it means a smaller HUD,
which is hud4's lane.

### Verified

- `pnpm check` and `pnpm build` pass.
- e2e: tap4, board5, input2, mobile, hud-bounds and battle pass (67 tests), on the tree merged with origin/main.
- Screenshots looked at (`docs/design/screens/local/tap4/`, WebGPU Chromium):
  - 844×390, 667×375 and 390×844, unselected and selected.
  - At 667×375 selected, the first cut left the white Drowned half under the Hesper card and a
    house under End turn. There were three bugs:
    - the DOM rects were skipped (`offsetParent` is null for fixed widgets);
    - unit keep points were on the centre line only;
    - house keep points were at ground level (`topOf('house')` is 0), not the roof.

    All three are fixed, and the spec now checks body sides and roofs. The keepout costs some
    zoom in landscape (1.26 to 1.30 instead of 1.5), and the tiles stay over 44 px tall.
- After merging origin/main (units4, board4b), the only conflict was `select()` in
  `src/render/index.ts`. Both sides are kept: units4's `occl.keepTiles` and tap4's re-aim.

### Assumed, not verified

- No hand play on a real phone. The aim reads the DOM rects once per select, plus once 2 frames
  later; a HUD that resizes later than that (a long help line wrapping) is not re-read.
- Units and houses may go off screen in a zoom (the brief allows it). At 844×390 the far-right
  house leaves the screen while Wren is picked.

## Decisions for the PM

1. **Generous taps (amends D-012).** When the ray finds no unit and no lit tile, a tap within
   22 px of a lit tile or a unit's body picks it (lit tiles first). Inside the inner half of a
   bare tile, only a direct hit counts. Off the board, the nearest tile within 44 px.
2. **Aim zoom on every phone.** A touch select zooms (up to 1.5) whenever the zoom-1 tile is
   under 44 px high, in landscape as well as portrait. The frame keeps the wright and every lit
   tile on screen and clear of the HUD. Every unit and house is clear of the HUD or off screen.
   Where that needs less than 1.12, it does not zoom.
3. **The aim's HUD is the DOM.** The camera reads `.sw-hud` and `.sw-float` rects. New HUD
   widgets must carry one of those classes to be kept clear.
4. **Portrait pitch up to 56°** (readout's "up to 45°"). On phone portrait only, giving 17% taller
   tiles at 390×844 with the whole board visible.

## Requests

- **hud4:** every HUD widget that can cover the board should carry `.sw-hud` or `.sw-float`
  (the aim's keepout reads only those). Landscape unselected tiles can only grow if the corner
  clusters shrink.
- **units4:** a public `units.bodyScreen(id)` or similar would let picking use the real
  silhouette instead of a box.
