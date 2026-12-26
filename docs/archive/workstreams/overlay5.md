# overlay5: board overlay declutter (polish wave 5)

## Log

### 2026-12-18: critic4 #4, #8, #16, #18; uxa11y #5, #8

**Declutter rule.** Units come first, then the hint ghost and the armed tile, then numbers. Words come last.

- **Threat diamonds.** A diamond on a unit steps to the tile's right corner, as before. The base size goes from 26 to 23 px for the smaller post-rough5 tiles.
  - An empty tile's hit shows a mini 18 px diamond with its number. A bare "!" on an empty tile is dropped, because the hatch already says it. This removed the ring of 12 "!" diamonds that hid the Maelstrom.
  - A boss's non-anchor tiles get no diamond.
  - The hint's end tile gets only a mini diamond at its corner, so the hint ghost stays on top.
- **Chips** (kill/save/hit/hurt) are smaller. They search nearby spots (down, up, aside) for one that is clear of both the other badges and every unit's screen box. They fall back to the old stepping rule only if no spot is clear. Unit boxes come from `bodyBoxes()` in render/index.ts, which projects each unit's hit box to the screen.
- **"Hits house!" chip** is now #c62828 on white, about 5.6:1 (uxa11y #5, was 3.27:1).
- **NEXT TURN floor words** shrink to 62% if they would meet a unit or a badge. If they still would, they hide; the 3D spawn mark stays (uxa11y #8).
- **Name tag.** The picked wright's tag is dropped when it would cover another unit's box (HESPER over Osric). The card rail and selection ring still say who is picked.
- **Spent heroes (#16).** The model stays solid; the old see-through alpha made it a flat grey disc. It is now dimmed: darker, cooler, glow cut by 80% (`UnitModels.setDim`). A small bone ✓ badge sits at the tile's left corner (`BoardBadge` kind `done`).
- **Armed ability target (#18).** The armed tile gets a heavy bone frame, a ring and a fill, and the other targets dim. A "No effect" ability cannot be confirmed:
  - The Confirm button is disabled with `data-none` and the sub-label "No effect".
  - A second tap, the Confirm intent, or the keyboard confirm is refused with a note: "X would do nothing there. Tap a tile it hits."
- **Win stamps (#8).** SUNK!, SAVED! and combo stamps that would land within 150×50 px of each other stack upward, one per frame (floaters.ts).

**How to see it.**
- `?scene=maps&map=the-eye&hand=1`: the Maelstrom is no longer ringed by diamonds.
- `?scene=maps&map=mill-dam&hand=1`:
  - Pick Hesper: no name tag over Osric.
  - Press Hint: a mini diamond, and the ghost stays visible.
  - Act with Wren and Osric: they dim, with ✓ marks.

**Shots.** docs/research/shots-polish5/overlay5/ holds before-*, after-* (390) and after360-*. The after-* shots were taken before the last diamond shrink (26 to 23 px); after360 was taken after the rough5 merge.

**Contracts.**
- `BoardBadges.frame(items, project, show, avoid?)`: `avoid` is the unit boxes, as flat x, y, w, h.
- New `BoardBadge` fields and kinds: `mini?: boolean`, and kind `'done'`.
- Health: `HealthPips.bodies`.
- Units: `UnitModels.setDim(id, k)`.
- Selection: `Selection.armed` (in view.ts and overlays.ts).

**Verified vs assumed.**
- Looked at shots at 390 and 360: Maelstrom, Dredger hint, Hesper picked, spent heroes.
- Not seen live:
  - the stamp stacking at a real win;
  - the hit chip avoiding a plate at end-turn.
- Both are reasoned from code.

**Open issues.**
- **#17 Dredger, not done.**
  - Scaling it is blocked by kinds.test contracts: the 0.55 footprint and wrights taller than every Drowned. At 1.5 it fails 4 tests.
  - A signal kerb drawn under it in overlays did not show in shots and was removed.
  - It needs a units-lane call: a footprint exception or an outline pass.
- The vite file watcher in this worktree missed edits (stale modules). Restart the dev server before shots.
- `pnpm lint` fails on main's scripts/repro/*.mjs (rough5's files, import order and format). src/ and tests/ are clean.

**Gate.** typecheck, boundaries, public, vitest (1038), build: pass. biome on src/tests: clean. e2e readout, aim5, input2, units4, battle: 45 + 30 pass. battle and input2 now aim at a tile the cast hits, because a no-effect cast is refused.

**Requests.** The units lane should decide on #17, the Dredger's readability.
