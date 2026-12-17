# camera1 — D-030c fixed framing (launch wave 1)

Brief: `_launch1.md` row camera1 (port 5483). Problem from the live critic: in portrait the
camera re-zoomed and panned on every pick of a wright, an ability or Move; the board's edge was
clipped, tiles slid under the finger between the pick and the confirming tap (a confirmed Bolt
that "Touches no one"). Landscape: the aimed board ran under Undo/Rewind and the ability panel.

## Log

### 2026-12-16 — fixed framing per player turn

**What landed**
- `src/render/index.ts`: the aim zoom (board5/tap4/aim5) is gone from the battle. `camera.focus(tile)`
  no longer moves the camera; `focus(null)` still eases back to the whole board (a tap on the sea
  undoes a pinch). `select()` no longer re-aims. The view moves only for the player's own pinch
  or drag. Portrait's steepest pitch 56° → 62°: the board is width-bound in portrait (the diamond
  already spans the screen's width at zoom 1), so the spare height buys taller tiles (47 × 39 →
  47 × 41.5 px) and a taller board instead.
- `src/scenes/battle.ts` (small, local): `applySelection` no longer calls `render.camera.focus`
  for a picked wright and no longer resets the view when she is put down (so a pinch the player
  chose survives a confirm). The `focus` parameter is kept as `_focus` so no call site changes.
- `src/game/view.ts`: doc comment on `BoardCameraControl.focus` only (signature unchanged).
- `tests/e2e/board5.spec.ts`: the old "8×8 picked wright zooms in > 1.1" test is replaced by
  "D-030c: picking a wright, Move and an ability never moves the board" at 844×390, 667×375,
  932×430 and 390×844 (touch): the zoom and the four corner tiles' screen positions are identical
  (to 0.1 px, sampled over several frames) before the pick, after the pick, after arming Bolt,
  after Move, and after Cancel; the whole board is on screen and clear of the HUD each time.

**How to see it**: `?scene=battle&seed=7` on the dev server at 390×844 / 844×390 with touch; pick
Wren, arm Bolt, tap Move. Nothing on the board moves. Screens:
`docs/design/screens/local/camera1/{before,after}-<vp>-{0turn,1pick,2bolt}.png` (git-ignored).

Measured (corner tile (0,0) and (7,7) centre, left/right corners, zoom), turn start → picked →
Bolt armed:
- before, 390×844: zoom 1 → 1.14 → 1.14; (0,0) y 219 → 248 (the board slid 29 px and its left
  corner went off screen).
- after, every viewport: identical at all three steps. 390×844 (0,0)=(195,207) (7,7)=(195,499),
  left/right tile centres x 29.6/360.4; 844×390 corners x 167/677 (Undo starts at x 722, the
  left column ends at x 127); 667×375 x 136/531; 1280×720 unchanged from before.

**Contracts**: none changed. `BoardCameraControl.focus(tile, zoom?)` keeps its signature; a tile
is now a no-op. `BoardCamera.aimBegin/aimAdd/aimMust/aimKeep/aimRect/aimFrame/focusCap` and
`AimSolver` (src/render/aim.ts) are still there and unit-tested but unused by the battle.

**Verified**: screenshots at 390×844, 844×390, 1280×720, 667×375 (read cold); the new e2e test;
`pnpm check` (929 unit tests); `pnpm build`; e2e board5 + aim5 + tap4 + hud-bounds (45 passed)
and battle + input2 (29 passed). Tile sizes at zoom 1: 844×390 72.9 × 36.7, 667×375 56.4 × 39.9,
932×430 80.9 × 40.7, 390×844 47.3 × 41.7.
**Assumed**: enemy playback never drove the camera (no camera call in playback.ts) so it is
unchanged; nothing else in the game called the aim path.

**Proposed decisions**
- D-030c-1: phone portrait pitch tops out at 62° (was 56°).
- D-030c-2 (for the PM/design): in portrait the 8×8 diamond is bound by the screen's width, so it
  cannot grow further without clipping; ~100 px of the free rect stays empty above and below
  it. The only big lever left is a portrait-only camera yaw of 0° (a square-on board rather than
  a diamond): the same screen width would hold tiles about twice the area (47 px squares). That
  is an art/readability change (intents, occlusion, unit facing) — a lane of its own, not a tweak.

**Open issues**
- Tiles in portrait are 47 × 41.5 px at zoom 1: just under the 44 px thumb height; units still
  read small. A pinch is still there for players who want closer.
- `AimSolver` and the camera's aim API are dead code now; delete them (with aim.test.ts) once
  D-030c is accepted, or keep for a future explicit "zoom to" button.
- aim5.spec.ts and tap4.spec.ts still describe the aim zoom in their headers; their assertions
  hold at zoom 1 (everything seen, nothing under the HUD).

**Requests**: none.
