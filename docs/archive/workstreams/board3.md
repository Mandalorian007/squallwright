# board3

## Brief

You are the board3 lane of Squallwright, a phone-first iso weather-tactics game on the Thunderclap WebGPU engine. You continue board2's render work.
- Worktree: <repo>/.claude/worktrees/board3, branch ws/board3, fresh off main at e438ecb.
- Follow docs/workstreams/_common.md. Dev port: 5435.
- Read docs/workstreams/board2.md (the full Log), docs/workstreams/critic.md, docs/workstreams/a11y.md and docs/design.md (palette, the three-lights law, silhouettes).

Save this brief as the top of a new docs/workstreams/board3.md, with your Log below it.

Goals:
1. **Units hidden behind houses and wrights (critic P1-6).** A unit, intent or threatened tile behind a house or a taller model must stay readable. Add an occlusion treatment, such as a silhouette outline through occluders or a fade of the occluder when something important is behind it. Keep it within the three lights, and keep picking correct.
2. **Portrait empty sky (critic).** At 390×844 the top third is empty sky. Use the space well: frame the board better, or add a quiet horizon or coast backdrop consistent with the title diorama in src/scenes/title-art. Never add clutter that competes with the HUD.
3. **Units dev scene.** src/scenes/dev/units.ts doesn't show the `engine` model; add it. You own that file for this change.
4. **Boss readiness.** A bosses lane is building three new bosses: the Dredger (digs channels that turn tiles into water), the Anchor (huge and immovable, drags along a line) and the Choir (linked Tidecallers). They may add new intent or event kinds. Read the rules side only if it's on main. Otherwise make sure the overlay and intent code paths are data-driven enough that a new intent kind is a small, local addition. Note in your Log where it plugs in.
5. **Perf.** Keep the battle at or under 25 KB per frame or lower it. Note the remaining allocation sites in src/render.

Owns: src/render/** and src/scenes/dev/units.ts. An fx2 lane owns src/fx, a hud3 lane owns src/ui, and runwire owns battle.ts, title.ts and main.ts.

Verify:
- Take headed screenshots at 844×390, 667×375, 390×844 and 1280×720 of situations 3 and 6 and the real Millrace, and read them cold.
- Measure GPU p50 at the phone viewports, before and after.

Gate: `pnpm check`, `pnpm build`, and the battle, board and a11y e2e under the lock. Commit on ws/board3 only, never touch main. Merge main before you hand back. Hand back a concise report.

## Log

Note: the brief's worktree path is written as `<repo>/.claude/worktrees/board3` so that
`check:public` does not flag a home path.

### What landed (ws/board3)

- `src/render/intents.ts` (new): the Drowned intents as data. `INTENTS` is a mapped type over
  `Intent['kind']`, so a new kind fails the build until it has an entry. Each entry has
  `tiles(u, it, hit, board)`, optional `pointer(u, it, out, lane)` and optional
  `drag(u, it, board, out, lane)`. Tile flags: `DIG` (turns to water), `FROST` (sung cold),
  `CHAIN` (chain passes over), `CATCH` (chain stops here). An unknown kind at run time still shows
  any `x, y` or `tiles` it carries, and warns once in dev.
- `src/render/board-query.ts` (new): `boardQuery(model)` gives `kind`, `unitAt`, `resists`
  (frozen, braced or boss), `flier`, `eater`, `def` and `conducting` (a conductive, unfrozen
  boss on water or wet ground). Unit traits come from `loadContent()`.
- **Boss telegraphs (P0, board truth):**
  - Anchor `line` with `drag`, including `both: true` (R-12.20): each lane runs from its own
    footprint edge to its first unit or house (same test as `chainCatch`).
    - Tiles the chain only passes over get a dim ring and dashed frame, with no fill.
    - The catch tile gets the full signal hit mark.
    - A caught unit gets one arrow per tile it will be dragged, simulated with R-6 on the view:
      edge stop, bump into a unit, rock, mountain or house (burst mark), chasm fall or eaten by
      the eye (kill cross), ice slide.
    - A resisting unit (frozen, braced or boss) gets no arrow.
    - Each lane has its own pointer.
  - Flood with `frost: true` (the Choir): a rime-blue fill and dashed rime frame on the 2×2,
    in place of signal. A house tile gets only the frame.
  - A conductive boss standing in water or on wet ground gets two tide rings under it, the same
    quiet ripple language as water. They are unlit, so they don't count as a fourth light.
- `src/render/occlusion.ts` (new; critic P1-6):
  - A house, rock or mountain, or a unit, standing in front of a unit, threatened tile, spawn or
    cue tile fades when it covers at least 22% of that target's screen rect (analytic boxes, no
    GPU readback).
  - Terrain eases to 0.72 see-through and keeps its lit windows.
  - Faded units draw with a blend "ghost" material at 0.38 alpha.
  - Picking treats a faded tile column as see-through, and a faded unit wins only if no unfaded
    unit is under the pointer.
  - Allocation-free.
- `src/render/overlays.ts`: draws every intent through the table (no per-kind switch any more).
- `src/render/terrain.ts`: per-tile `fade` input.
- `src/render/camera.ts`: `currentPitch` getter.
- `src/render/index.ts`: wiring.
- Tests: `intents.test.ts` (11) and `occlusion.test.ts` (4). These cover the two-way chain on
  blowhole's layout with its chasm fall, a bump against the Anchor, a house catch, a braced
  resist, the frost flags, and the conducting rules.
- Before the units2 handover I edited `src/render/units/index.ts`: `setFade(id, alpha)`, faded
  instances drawn with a ghost material, and `big` replacing `kind === 'maelstrom'` so the Engine
  counts as big. I also added the `engine` model to `src/scenes/dev/units.ts`. Both edits are
  small and both lanes now belong to units2.

### How to see it

- `?scene=maps&map=blowhole`: the Anchor's two lanes, catch and drag arrow.
- `?scene=maps&map=still-pool`: the frost flood in rime, and the singers' tide rings.
- `?scene=maps&map=mill-dam`: the Dredger's dig hatch.
- `?scene=battle&situation=6`: occlusion; the houses in front of a threatened tile fade.

### Plug-in points for new bosses and intents

- An `INTENTS` entry in `src/render/intents.ts`: tiles, pointer, drag and lanes (`MAX_LANES`).
- `BoardQuery` if a new intent needs to know more about the board.
- New tile flags are drawn in `Overlays.sink`.
- Event playback: the `src/render/playback.ts` switch (no default, so a new event type fails the
  type check), and `Overlays.previewEvent` for the forecast (default ignore).
- Models: `unitKindOf` and `MODEL_KINDS` in `src/render/units/` (units2).

### Verified

- `pnpm check`: 586 tests pass.
- `pnpm build` and check-dist: ok.
- The battle, board and a11y e2e: see the hand-back report.
- Headed shots (`docs/design/screens/local/board3/`, git-ignored):
  - blowhole: two lanes, a catch on the west lane with its drag arrow, and the east lane running
    over the chasm;
  - still-pool: the frost flood reads rime, clearly not signal;
  - mill-dam.
- GPU p50, before (e438ecb) and after (this branch, which also includes main's fx2 and hud4):

  | Viewport | s3 | s6 | s7 | mill |
  | --- | --- | --- | --- | --- |
  | 844×390 | 1.79 → 1.90 | 1.90 → 2.03 | 1.88 → 2.01 | 1.83 → 1.99 |
  | 667×375 | 1.42 → 1.50 | 1.50 → 1.53 | 1.48 → 1.52 | 1.44 → 1.50 |
  | 390×844 | 1.77 → 1.79 | 1.87 → 1.90 | 1.86 → 1.89 | — |

  All are far under budget. The landscape +0.1 ms is not isolated from main's fx2 changes.

### Assumed (not seen in a shot)

- A drag ending in a chasm fall or an eater, and a resisted catch: unit tested, not shot.
- A unit pushed into lane 2 by lane 1's drag (R-12.21 computes lane 2 when it fires): not
  modelled. The Anchor's drag only pulls along lane 1, so I believe this can't happen.

### Open issues and follow-ups

- **Portrait sky (goal 2): not done.** A far-coast backdrop (headlands and cloud banks behind the
  board, shown only in a tall view) was built. It could not be seen in the 390×844 shot (too dark,
  or under the fog sheet), so I removed it rather than ship an unverified change. Next step: a
  lighter tint above the fog, verified by a shot.
- **Perf (goal 5):** this hand-back has no `pnpm perf` byte run. The new code allocates nothing
  per frame (scratch objects, shared `START`, indexed loops).
  - Known non-frame allocations: `rayBox` and `nearestTile` per pick, `toScreen` per call,
    `highlight` array maps, and `syncModels`/`model.sync` Set or spread on sync.
- The chain's pass-over tiles still read close to hit tiles at a glance. Consider dimming them
  further.
- Queued from the coordinator (critic2 P1s and the units2 asks, after this merges):
  - C9: show each boss's result;
  - C7: ×N badges;
  - C5: spawn mark shape;
  - C13: dim averted hits;
  - C15: portrait right-corner clip;
  - C12: rain and frost bands;
  - units2: `wounded` in `setStatus`, `chainPointToward` for lane starts, and facing the Anchor
    along its throw.
  - C10 (x-ray) moved to units3.

### Requests

- **Units lane (units2/units3):** units2's merge dropped my `setFade(id, alpha)` from
  `src/render/units/index.ts`, so faded units no longer turn see-through. Houses, rocks and
  mountains still fade. `Occlusion.unitFade[i]` is ready. Please add `setFade(id, alpha)` back
  (a ghost blend material, alpha `1 - f * (1 - UNIT_FADE_ALPHA)`); the call site is marked in
  `src/render/index.ts`.
- Done here after units2 landed: `setStatus` now gets `wounded: hp * 2 <= maxHp`.
  `chainPointToward` for lane starts and facing the Anchor along its throw are still follow-ups.

---

# board3 (refine3): a board big enough to tap on a phone

## Brief (refine3, docs/workstreams/_refine3.md, PM decision #1)

Portrait tiles are too small to tap. Target: taps of at least 56 px at 390 portrait, and the board
filling at least 55% of the height between the HUD top bar and the coach bar. Prototype at least
2 approaches, compare them at 390×844 and 360×780 on a normal map (millrace) and a boss map
(mill-dam, the Dredger), pick one, build it, and log why. Landscape must not regress, and the
overflow guard must stay clean. Owns `src/render/index.ts` (camera/fit), `src/render/camera*`,
`src/scenes/gestures.ts`, and `tests/e2e/board5,tap4`.

## Log

### Prototypes (dev route `?scene=maps&map=<id>&hand=1`, NODE_ENV=development, port 5511)

Tile = the iso diamond's width × height in px; "area-eq" = sqrt(area/2), the side of a square with
the same tap area. Board % = board height ÷ the free rect between the top bar and the coach bar.

| Variant | 390×844 tile | 390 board % | 360×780 tile | 360 board % | Verdict |
|---|---|---|---|---|---|
| Before (refine2, whole board in the width) | 47.3×43.8 (area-eq 32.2) | 350/532 = 66% | 43.5×40.3 | 323/468 = 69% | below 56 |
| **A: iso, side tips cropped to 56 px + pan on pick** | **56.0×51.9** (area-eq 38.1) | **415/532 = 78%** | **56.0×47.7** (area-eq 36.6) | **382/468 = 82%** | **chosen** |
| B: yaw 0 (square view, whole board) | 47.3×43.8 rectangles (area-eq 45.5) | about 66% | 43.5×40.3 | about 69% | rejected |
| C: yaw 0 + crop to 56 | 56 | — | — | — | rejected |

The same figures hold on millrace and mill-dam because every map is 8×8. Overflows are `[]` for
every variant.

- **Why A.** It is the only variant that meets the 56 px target and keeps the iso diorama look
  (vision-casual). The cost is the two side tips (corner tiles (0,7) and (7,0)): their centres sit
  up to 16 px past the screen edge. They are empty on every shipped map's opening, D-031's edge
  chevron still marks one that holds a lit move, and a pick now pans them into view.
- **Why not B.** It has the best tap area (square tiles), but it is still only 47 px across. It
  also loses the iso look, and every overlay glyph (intent arrows, NEXT TURN pills, hit marks) is
  drawn for yaw 45°. That would mean redoing overlay3's work.
- **Why not C.** It reaches 56 px only by hiding 2 whole columns (16 tile centres off screen).
  Nothing at rest shows they exist.

### What shipped (A)

- `src/render/index.ts`
  - `PORTRAIT_CROP_KEEP = -16`: the D-030c-2 crop is back, tile 56 px across.
  - New `follow(sel)`, portrait only: on a pick, the board pans sideways (never zooms) just far
    enough to show the hero's tile, every reach tile and every target. Each tile's centre and
    `FOLLOW_KEEP` 0.8 of its half-width must sit at least `FOLLOW_MARGIN` 2 px inside the free
    rect. 0.8 is past edge-hint's 0.75 slack, so a followed corner never draws a chevron.
  - New `frameUnits()`, at sync with no pick, after each layout solve and on busy→idle: frames
    every living unit, or the wrights alone when that span is too wide, anchored on the board
    centre. So a hero standing on a cropped tip is never off screen at rest (360 mill-dam: Osric
    on (1,7) is shown at x=19).
- `src/render/camera.ts`
  - `cropKeep` now accepts negative values ("px past the edge"); NaN means off.
  - `keepInView(box, anchor, margin)`: the smallest pan that brings a screen box inside the free
    rect. When the box is wider than the rect it keeps the anchor in instead. Moves under half a
    px are ignored.
  - `layouts`: a counter of layout solves, so the view knows when to re-frame.
  - Exported `shift()` helper.
- **Tap snap is unchanged.** `src/render/tap.ts` already snaps a tap within 22 px of a lit tile's
  edge, and 44 px nearest-centre. That is more than the brief's "24 px from centre".
  `gestures.ts` is untouched.

### Overlap hook

- D-030c said "a pick never moves the board". I revised it: in portrait a pick may slide the
  board sideways, and only when the action set is clipped. It never zooms, and landscape never
  moves.
- The hook is render-side only (`select` / `sync` / `update` in `src/render/index.ts`). There is
  no change to `battle.ts`.
- `tests/e2e/edge-hint.spec.ts` was updated: the portrait case now checks that a pick pans
  Hesper's corner move on screen and that no chevron shows.

### Measurements after (dev server, both maps)

| Viewport | Tile | Board / free rect | Overflows |
|---|---|---|---|
| 390×844 | 56.0×51.9 | 415/532 px = 78% (free rect y 60, h 532; was 66%) | [] |
| 360×780 | 56.0×47.7 | 382/468 = 82% (was 69%) | [] |
| 430×932 | 56.0×51.9 | 67% | [] |
| 844×390 (landscape) | 72.9×36.7, unchanged (board5 floor 72/36.5) | 75% | [] |

### Tests

- `src/render/camera.test.ts`:
  - negative crop gives 56 px with the tip at most 16.5 px past the edge;
  - `keepInView` pans just enough, and is idempotent;
  - `shift` cases.
- `tests/e2e/board5.spec.ts`:
  - portrait floors raised to 55.5 px across (51 / 47 / 51 tall);
  - the portrait crop allowance is back, plus the two side tips up to 16 px past;
  - the D-030c test now allows a portrait pick to slide the board sideways without zooming. It
    still asserts the exact frame in landscape.
- `tests/e2e/tap4.spec.ts`: the same floors, with comments for the pick pan.
- `tests/e2e/edge-hint.spec.ts`: as above.

### Gate

- `pnpm check`: 102 files, 998 tests passed.
- `pnpm build`: ok (check-dist ok).
- e2e via the lock, dev server stopped: board5 + tap4 + edge-hint, 32 passed.

### Screenshots

`<scratchpad>/board3/final-{390x844,360x780}-{millrace,mill-dam}.png`, panels: before | A |
A with a hero picked | B (yaw 0). Single shots: `fin-*.png`, `fin-*-sel.png`, `fin-844x390-millrace.png`.

### Gaps

- NEXT TURN pills on the cropped right tip can sit partly off screen. Keeping pills inside the
  viewport is overlay3's job.
- The dark sky above the board is the 76 px step-banner band (`topBand`). I kept it; the board
  already fills 78–82% of the free rect.
- Width is 56 px, but the diamond's area-equivalent square is about 38 px. Tap snap makes up the
  difference: a tap within 22 px of a lit tile lands on it.
- At rest on 360 mill-dam, `frameUnits` shifts the board about 12 px. That puts 4 empty tile
  centres past the right edge instead of 2.
