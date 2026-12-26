# overlay3: one overlay per unit, hint ghost (refine3 #5, #3)

Lane: overlay3, port 5512. Owns `src/render/overlays*.ts`, `overlays-dom.ts`, `health*.ts`, `playback.ts`.

## Log

### Items

- **#5 declutter: one overlay per unit.**
  - Priority order: a threat diamond, then the preview change, then the name.
  - `plateTag(..., threatened)` returns no tag when a threat diamond stands on the unit. `Overlays.threatUnits` → `health.threatened`.
  - Otherwise the plate shows the loss, or the name only when nothing is lost.
  - The kill and hurt outcome chips are gone: the unit's own plate carries the skull and the −n. Only the house chips ("Hits house!" and "Saves house") remain.
- **#5 pips only when it matters.**
  - At rest a small unit shows no plate, even when wounded.
  - The plate appears when the unit is picked, stands on a tile the selection targets (Drowned only), or is touched by a preview (loss or kill).
  - A boss (size 2+ or max HP 5+) at rest shows a compact number plate ("5 ▮", "14 ▮"), not a row of pips.
- **#5 NEXT TURN on the floor.**
  - The spawn label is painted on the tile: "NEXT / TURN", fitted every frame to the box of the tile's four projected corners, so it tracks any camera fit, zoom or yaw (board3).
  - It has no pill and takes no room in the chip layout.
  - It is skipped while a unit stands on the spawn tile.
- **Pills inside the viewport.** Threat diamonds are now clamped inside the layer like the other chips. The house chips were already clamped.
- **#3 hint ghost.**
  - Hint shows a see-through copy of the hero (the real unit model at fade 0.45, id `hint-ghost`), standing on the destination tile and facing along the move.
  - A thick arrow (a `markTop` shaft with a dark edge and an arrow head) runs from the hero to the destination, with a breathing wash and ring on the end tile. After a move, a thinner arrow runs on to the follow-up ability tile.
  - For a stand-still ability hint, the arrow points at the target.
  - While a hint shows for the selected hero, every other lit reach or target tile and lane bracket dims to 0.3.
  - The marks clear when the hint clears, when a cue shows, or when another hero is picked.

### Hooks outside the lane (overlap, small)

- `src/game/view.ts`: optional `RenderLayer.showHint?(hint | null)`, typed as `{unit, move, target}`.
- `src/scenes/battle.ts`:
  - `showHint` computes the `hintPlan` once and passes it to both `describeHint` and the new `showHintMarks(plan)`.
  - `clearHint` and `showCue` clear the marks.
  - `applySelection` clears them when another unit is picked.
- `src/render/index.ts` (board3 owns the camera; no camera code was touched):
  - `showHint` sets `overlays.hint` and places or removes the ghost model.
  - `health.threatened = overlays.threatUnits` is set before `health.frame`.
  - `health.targetTiles` is set in `select()`.

### Gates

- `pnpm check`: ok, with 995 unit tests passing.
- `pnpm build`: ok.
- e2e through `scripts/e2e-lock.mjs`: readout, units4, glyph9 and aim5 all pass (18 passed).
  - readout was updated for the new rest rule. No small unit shows a plate at rest, and a post-turn wound is read from the state.
- Unit test added in health.test.ts: the one-tag priority.

### Screenshots (390×844, scratchpad)

- Before: `ov3/v1-*`.
- After:
  - `ov3/v3-millrace-a.png` (floor NEXT TURN)
  - `ov3/v4-millrace-hint.png`
  - `ov3/v4-mill-dam-hint.png` (compact boss plate "5")
  - `ov3/v4-sea-wall-hint.png` (Osric ghost, thick arrow, dimmed grid)
  - `ov3/v4-blowhole-hint.png` (Wren move hint, boss "14")

### Gaps

- On a stand-still ability hint (millrace Bolt), the thick arrow lies along Bolt's own beam preview and reads weakly. A ring on the target would read better.
- On sea-wall, Osric's name tag can sit under a neighbour's threat diamond. Diamonds are clamped to the screen but not spaced away from plates.
- Not in this lane (HUD): the ability card's subtitle ("GUST / this move: ready") overflows its button at 390×844 once a move hint is up.
- SAVED!/SUNK! floaters were not re-checked for edge clipping this pass.
