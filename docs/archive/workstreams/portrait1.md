# portrait1 — D-030c-2 bigger portrait board

Brief (from the PM): in portrait 390×844 the 8×8 diamond is width-bound (tiles ~47 × 42 px,
under the thumb target; ~35% of the screen black above and below). Make the portrait board
materially bigger and easier to tap without the camera ever moving on a pick (D-030c).
Prototype (a) a portrait-only square-on yaw and (b) a fixed zoom that crops the board's empty
corners; pick by screenshots and measured tile size. Landscape/desktop unchanged. Port 5487.

## Log

### 2026-12-16 — portrait crop chosen (option b)

**The geometry that decides it.** Eight columns across 390 CSS px cap a tile at 378 / 8 ≈ 47 px
across whatever the camera does: the narrowest an 8×8 square can be on screen is square-on
(8 tiles wide), and the diamond's widest row is also 8 tile-widths. So no un-cropped view reaches
56 px. A 56 px tile at 390 wide needs about 450 px of board, i.e. a crop.

**Prototypes, measured on `?scene=battle&seed=7` at 390×844 (tile across × down, CSS px):**
- before (diamond, width-bound, 62° pitch): 47.3 × 41.7. Board y 187–520 of a free band ~70–625.
- (a) yaw 0, square-on (camera-only hack, not committed): 47.3 × 41.5. Each tile's tap target
  is a full rectangle (about twice a diamond's area, and ~22 px from centre to edge against
  ~16 px), but the width is unchanged, the vertical void is unchanged (same board height), and
  it would need: every flat mark that uses `YAW` in src/render/overlays.ts re-aimed, unit and
  house facing (`-π/4`), occlusion's "x + y is nearer" rule, and `dirWord` (src/ui/words.ts:
  "up-right" would read "up" in portrait but "up-right" in landscape — the same map reading two
  ways when the phone turns). Screen: `protoA-yaw0-390x844.png`.
- (b) diamond, cropped at the side tips, corner tile centres K px inside the screen edge:
  K = 0: 55.7 × 49.2 (390), 51.4 × 45.4 (360), 61.4 × 54.2 (430).
  K = 12: 52.3 × 46.2 (390), 48.0 × 42.4 (360), 58.0 × 51.2 (430).

**Chosen: (b), crop to 56 px tiles, never past K = 0.** The diamond's left and right tips are single tiles, so letting the
land run past the screen's sides crops only the two side corner tiles (half of each stays on
screen, a 28 × 49 px target at 390) and the outer edge of their four neighbours; every other
tile is whole. At 390 the corner limit binds (55.7 px); at 430 the 56 px target binds first, so the corner
centres stay 19 px inside; a board whose tiles already reach 56 px (the 6×6 situations) is not
cropped at all (readout.spec caught that the first cut cropped them too). +18% across, +39% tile
area at 390, no art, rules-text or occlusion change, and the same
map reads the same way in both orientations. The framing is fixed (zoom 1, no movement on pick,
D-030c intact); a drag at zoom 1 already pans as far as the overhang, so a corner can be seen
whole, and a tap on the sea gives the framing back.

**What landed**
- `src/render/camera.ts`: `BoardCamera.cropKeep` (default NaN = off) and `cropTile` (56). When
  `cropKeep` ≥ 0, the zoom-1 fit lets the land overhang the free rect's sides until a tile is
  `cropTile` px across, but not past the two side corner tiles' centres sitting `cropKeep` px
  inside it; the pitch search then runs at that scale (so height can still bind). Refits when
  either changes.
- `src/render/index.ts`: `PORTRAIT_CROP_KEEP = 0`, `PORTRAIT_TILE = 56`, set only in phone
  portrait; the snug (landscape/desktop) path and every other form factor set NaN.
- `src/render/camera.test.ts`: 390×844 crop test (tile ≥ 55.5 and > 1.15× the plain fit, every
  tile centre on screen, land under the banner band, a drag brings a corner tile whole); a 6×6
  board is left uncropped.
- `tests/e2e/board5.spec.ts`: portrait floors are the tap-size assertion (390×844 ≥ 55.5 × 49,
  360×780 ≥ 51 × 45, 430×932 ≥ 55.5 × 49; 360 and 430 portrait added, which also runs the D-030c
  no-move test there). The measure lets a side sample of a tile run past the screen's side in
  portrait (by design), never its centre, and never anything under the HUD.
- `tests/e2e/tap4.spec.ts`: per-viewport `minW` floor (portrait as above, landscape at today's
  sizes), 430×932 added. `tests/e2e/hud-bounds.spec.ts`: 430×932 added.

**How to see it**: dev server, `?scene=battle&seed=7` at 390×844 with touch. Screens in
`docs/design/screens/local/portrait1/` (git-ignored): `before-<vp>.png`, `after-<vp>.png`,
`after-<vp>-pick.png`, `after-<vp>-bolt.png` for 390×844, 360×780, 430×932;
`protoA-yaw0-390x844.png`, `protoB-k{0,12}-<vp>.png`; `after-land-{844x390,667x375,1280x720}.png`.

**Measured, after** (zoom 1, 8×8, tile across × down): 390×844 55.7 × 49.2 (was 47.3 × 41.7);
360×780 51.4 × 45.4 (was 43.5 × 38.4); 430×932 56.0 × 49.4 (was 52.3 × 46.1). Landscape unchanged: 844×390 72.9 × 36.7 (corners x 167/677), 667×375
56.4 × 39.9 (136/531), 932×430 80.9 × 40.7, 1280×720 corners x 320/960.

**Contracts**: additive only: `BoardCamera.cropKeep: number` (NaN off), `cropTile: number`. No signature changed.

**Verified**: screenshots read cold at all three portrait sizes (turn start, Wren picked, Bolt
armed: the threat ring on the half-cropped corner house still shows); `pnpm check` (962 unit
tests); `pnpm build`; e2e board5 + tap4 + readout + hud-bounds (53 passed) after the final
change; earlier aim5, battle, board, input2, boss-turn, units4, rime1, truth6, onboard1 (all
passed except readout's 6×6 crop, since fixed).
**Assumed**: a half-visible corner tile is tappable enough on a real phone (it is a 28 × 49 px
triangle against the screen's edge, and the off-board nearest-tile pick (44 px) helps); not
hand-tested on a device.

**Proposed decisions**
- D-030c-2: phone portrait crops the diamond's side tips until tiles are 56 px across, never past
  the side corner tiles' centres on the screen's edges; every other tile is whole. Portrait tap floor 56 px across at 390 wide
  (51 at 360). Yaw stays 45° in every orientation.

**Open issues**
- 56 px is reached at 390 wide only; 360×780 gets 51.4 (56 there would put the corner tiles'
  centres 16 px off screen). Going further needs a pan rule or hint (declined: more crop).
- Black space above/below the board remains (~90 px above, ~75 below at 390×844), most of it
  the step-banner band and the HUD's own margins. Only more side crop can use it.
- A unit standing on a side corner tile is half off screen until the player drags; no hint is
  drawn. If playtests show players miss it, a small edge chevron on a cropped, occupied corner is
  the cheap follow-up.
- No e2e taps the half-visible corner tile on the real board (the unit test covers the drag).

**Requests**: none.
