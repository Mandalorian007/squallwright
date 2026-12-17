# polish1: launch follow-ups

Branch `ws/polish1`, cut from main 0d94c0c. Port 5488.

## Log

### 2026-12-16: all five follow-ups landed

**What landed**

1. **The run's lost screen gives the cause (D-030b).** The epilogue now uses the same `lossCause` line as the battle loss panel, for example "3 houses were hit on turn 4. End turn shows the count before you commit." It falls back to the generic `text.run.lost[reason]` when there is no battle or hit count (a resumed save, for example).
2. **Rotating mid-battle no longer overflows.**
   - Cause: after a form-factor change the HUD re-parents the Almanac, and a re-parent restarts CSS animations. `sw-flip` (rotateY) therefore replayed, and the engine layout measured the transformed 64×81 box against the top region.
   - Fix: the one-shot attributes (`data-flip`, `data-lost`, `data-gain`) are removed on `animationend`, so nothing can replay them.
3. **Placement gives a soft warning, not a ban.**
   - In deploy, with a wright picked, any lit tile that would put one wright directly behind another on screen (`wrightsStack`, including the swap case) is drawn as a dim frame only.
   - The help line then says "Tap a lit tile to place Hesper, or tap Begin. Dim tiles hide one wright behind another."
   - With nothing picked and a pair already stacked, it says "Wren hides Hesper. Tap one, then a bright tile, or tap Begin."
   - Why not forbid: stacking is legal, the x-ray silhouette still shows the hidden wright, and tiles that refuse a tap for no visible reason confuse a cold player more than a dim one does.
   - The tutorial cue outranks this line on a fresh profile.
4. **Dead code removed.**
   - `src/render/aim.ts` and `aim.test.ts` (AimSolver).
   - From BoardCamera: `aimer`, the `aimed` flag, `aimBegin/aimAdd/aimKeep/aimMust/aimRect/aimFrame`, the `aiming` getter, `AIM_PAD`, and the aim-zoom camera unit test.
   - The `minus`/`minusEdges`/`skull`/`skullEdge` meshes, plus `pixelGlyph`, `SKULL*` and badgeGlyph's `minus` flag.
   - The aim5 and tap4 spec headers now describe D-030c's fixed framing. aim5 now asserts that the Bolt-armed zoom is exactly 1.
5. **The hub stubs answer like the real hub.** `/v1/events` returns `{ results: [{ event_id, status: 'accepted' }], grants: [] }`, one entry per posted event, in both `scripts/smoke-live.mjs` and `tests/e2e/fixtures.ts`. The shape is the engine's `EventResult`. The client matches results by `event_id` and keeps any event without a match queued, which is why it re-sent batches before.

**How to see it**

- Lost screen: lose a run (runwire spec "Lost again…" does it). The run's end screen repeats the battle panel's cause line.
- Rotation: `?scene=battle&seed=1` at 390×844, tap Begin, rotate to 844×390 and back, then check `__swOverflows()`. Screenshots are in `docs/design/screens/local/polish1/`.
- Dim tiles: `?scene=battle&seed=1` at 1280×720. Pick Hesper; tile (1,7) draws dim, and the help line explains why.

**Contracts**

- `Exit` (src/scenes/battle.ts) is now `{ kind: 'run'; state: GameState; lastHits?: number }`. `lastHits` is the houses hit on the last turn, set when the battle was lost.
- `RunFlowDeps.lastHits?: number` (src/scenes/run/flow.ts). `createRunScene` receives it from `main.ts`'s `toRun(state, fromBattle, lastHits?)`.
- `RenderLayer.select` (src/game/view.ts) and overlays `Selection` gained `crowded?: readonly {x,y}[]`. These are reach tiles drawn dim.
- `crowdedOf(state, unit, reach): Coord[]` and `stackedPair(state): [Unit, Unit] | null` are new in src/scenes/battle-model.ts. `highlightOf` fills `crowded` only in the deploy phase.
- Removed from BoardCamera: `aimer`, `aimBegin`, `aimAdd`, `aimKeep`, `aimMust`, `aimRect`, `aimFrame`, `aiming`.

**Verified vs assumed**

- Verified:
  - `pnpm check` (94 files / 956 unit tests) and `pnpm build` pass.
  - Focused e2e, 90 passed: polish1, runwire, discord, aim5, tap4, hud-bounds, hud, run-flow and board5.
  - The new `tests/e2e/polish1.spec.ts` rotates portrait→landscape→portrait after Begin and expects `__swOverflows()` to be `[]` at every step, no `.sw-alm[data-flip]`, and no "overflows its" console line.
  - New unit tests: `src/scenes/battle-crowd.test.ts` (3).
  - `ws/portrait1`'s committed work merges cleanly with this branch (`git merge-tree`).
- Assumed:
  - stack.ts's geometry assumes yaw π/4 and pitch 30–45°. portrait1 raises the portrait pitch to 62° and adds a crop. If that makes wrights overlap differently on screen, `STACK_COVER`/`PITCHES` need re-checking, or the dim tiles will be slightly off in portrait.
  - Nothing asserts directly that the client stops re-sending batches. The stub shape matches the engine's `EventResult` and the client's matching code (events.js).

**Proposed decisions**

- D-030b follow-up: crowded deploy tiles get a soft warning (dim plus a help line). They are not forbidden.

**Open issues**

- `turnHits` resets on each `step`. A mid-turn rewind can leave the count a little off. The HUD has the same limitation.
- portrait1 has uncommitted edits to `tests/e2e/tap4.spec.ts` (VIEWPORTS and its header). My header edit touches different lines (the "zoomed or not" bullet and `measure`'s doc), but the integrator should watch that file when merging.
- I removed the BoardCamera aim methods. portrait1's diff does not use them; it adds `cropKeep` instead.

**Requests**

- Integrator: merge `ws/portrait1` first or second, either order works. Then re-check that the stack dim tiles look right at 390×844 with the 62° pitch.
