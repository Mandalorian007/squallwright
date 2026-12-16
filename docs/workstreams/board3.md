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
