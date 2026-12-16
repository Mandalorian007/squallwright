# Workstream: units4 (aimed-at fade, pips, wright identity, beetle, light blob)

## Brief

You are the units4 lane. Worktree `.claude/worktrees/units4`, branch ws/units4, cut from main. Dev port: 5459.

**Owns:** `src/render/units/`, `src/render/health.ts`, `src/render/occlusion.ts`, and the unit-fade wiring in `src/render/index.ts` (surgical edits only). It does not own camera or picking (tap4), overlays, tile colours or rings (board4b), or `src/ui` (hud4).

Tasks, from the critic3 cold playtest:

1. **P2.** The enemy you are aiming at fades nearly out of sight (R-013, R-015). Targetable and targeted units are exempt from the fade.
2. **Health pips.**
   - Adjacent plates overlap, and a plate floats off a hidden unit (t1-008, R-034). Fix both.
   - Make the hit count readable at phone size.
   - Decide whether a numeral is needed.
3. **Wrights are hard to tell apart.** Give each a distinct, unlit identity mark that matches its HUD card band.
4. **The brine beetle's body is white and looks lit.** Drowned bodies are dark.
5. **A bright white-yellow blob floats over water** (L-014, R-015, t1-008). Identify it, and fix it if it is in this lane's files.
6. Optional: per-part transforms for Drawer.mesh, built at mount.

**Gate:**
- `pnpm check` and `pnpm build` pass.
- The units, battle, a11y and input2 specs pass.
- Headed shots at 844×390 and 390×844 are checked.
- This log is written and the work is committed on ws/units4.

---

## Log

### 1. Aimed-at units never fade (occlusion.ts, index.ts)

**Cause.** A unit was faded whenever it stood in front of another target, either a unit or an intent tile. In R-013 the spitter Wren aims at stands in front of a beetle and an intent tile, so it faded to 0.38 at the very moment it was the subject.

**Fix.** `Occlusion` has two new inputs, and a unit matching either never fades:
- `keepTiles` holds the armed ability's legal targets. `select()` sets it from `sel.targets`, which is non-empty only while an ability is armed. A unit whose footprint covers one of these tiles is kept.
- `keepIds` holds every unit the pending preview touches: its hp, position or frozen state changes, or it dies. `previewTouched()` diffs the model against `preview.state.battle.units`, into one reused Set. `showPreview()` refreshes it, and `sync()` clears it.

**Also changed.**
- Tutorial cue tiles (the `extra` arg) now fade terrain only, never units. A wright ghosted for a cue tile behind it read as missing at deploy (t1-008).
- `UNIT_FADE_ALPHA` goes from 0.38 to 0.5, so a ghost still reads as who it is.

**Tests.** Two new unit tests cover keepTiles/keepIds and previewTouched, plus one for cue tiles.

### 2. Health plates (health.ts)

**Size.**
- Pips are 7×10 px (6×8 when max > 5), up from about 4 px.
- A lost pip is hollow, as before.
- A previewed hit blinks with the cross, as before.

**Placement.**
- Each plate has a caret pointing down at its unit's head, so it is anchored to that unit.
- The caret follows the head when the plate is pushed sideways (`--cx`).
- Collision layout runs per frame with no allocation:
  - Plates are insertion-sorted by screen y into a reused Int32Array.
  - Each plate steps sideways toward its own head, or up over the plate it hits, up to 8 tries.
  - The side number and the kill cross count toward the box.
- The plate DOM is written only when x, y or the caret changes.

**Numeral.** None is added below 8 hp. Seven-pixel pips read at 844×390, and the count is at most 5 on any unit in play. The existing rule stays: a numeral shows only when max > 8.

**Tests.** `units4.spec.ts` asserts that no two plate rects overlap, at deploy, after Begin, and on each bolt preview, at both viewports.

### 3. Wright identity disc (wrights.ts)

Each wright stands on a flat, unlit disc 0.6 tiles across, in its identity colour, with an outline ring:
- Wren: `C.idWren`
- Osric: `C.idOsric`
- Hesper: `C.idHesper`

These are the same PALETTE values the HUD cards use for `--sw-wright`, so the board and the card match. The disc is lit like any other part and has no glow.

### 4. Beetle body (drowned.ts)

The shell is now `drownedBody` (#22302f) with a bone rim ring and a silt carapace. Only the eyes glow, in signal. The x-ray rim and the base ring still keep it readable in water.

### 5. The light blob: not in this lane

**Cause.** The blob is the house lamps' specular highlight on the near-mirror sea material. I confirmed it headed:
- With sea roughness at 0.7, the blob at the board's far corner disappeared and nothing else changed.
- With both sea and glossy at 0.7, the result was the same.

**Where.**
- `src/render/assets.ts:209`: the sea material has `roughness: 0.12`.
- The lamps are at `src/render/terrain.ts:380-383`, at height `LAND_Y + 0.35` with radius 2.6.
- The same mechanism on inner water tiles is `glossy` at `roughness: 0.18` (assets.ts:203).

I reverted the experiment; this lane changed no files for it. See the Requests section.

### 6. Drawer.mesh per-part transforms

Not done. It touches the board's Drawer and stand-ins, outside this lane, and nothing here needed it.

### Gate

- `pnpm check`: 800 tests pass. `pnpm build` passes.
- e2e under the lock with NODE_ENV=development: units4, battle, a11y, input2, readout and board, 45 passed.
- Headed shots are in `docs/design/screens/local/units4/` (git-ignored):
  - deploy, with three wrights side by side;
  - bolt armed;
  - the bolt preview on the spitter behind the house.
  
  Each is at 844×390 and 390×844. The aimed spitter is solid, the plates sit apart with their carets, and the discs read.

## Decisions proposed (for the PM)

- **D-units4a.** Occlusion never fades a unit that is a legal target of the armed ability, or that the pending preview changes. Tutorial cue tiles fade terrain only. The ghost alpha goes from 0.38 to 0.5.
- **D-units4b.** Health plates are anchored to their unit by a caret, and are laid out without collisions (they step sideways or up). Pips are 7×10 px. No numeral at 8 hp or below.
- **D-units4c.** Each wright stands on an unlit identity disc in its HUD colour (PALETTE.wren, osric, hesper).

## Requests

- **board (assets.ts and terrain.ts owner): the light blob (critic3 L-014, R-015, t1-008).** The house lamps make a hot specular point on the sea, at roughness 0.12 (`src/render/assets.ts:209`), and on water tiles at 0.18 (`:203`). It reads as a floating light, which breaks the three-lights law. Suggested fixes:
  - raise sea roughness to about 0.35 and glossy to about 0.3 (keeping a soft streak); or
  - lower the lamp light's radius or height (`src/render/terrain.ts:383`).
  
  Before and after need a headed check at 844×390.
