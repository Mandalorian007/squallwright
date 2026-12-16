# readout

## Brief

You are the readout lane of Squallwright. Playtest feedback, top priority: "map needs to take up
more screen too hard to tap what I want … why can't I see health bars with hit count available
it's confusing."

- Worktree: `<repo>/.claude/worktrees/readout`, branch `ws/readout`, off main at a351401.
- Follow `docs/workstreams/_common.md`. Dev port: 5449.

Two jobs:

1. **The board fills the screen.** The camera (`src/render/camera.ts`) fits the board into the
   HUD's free rect with margins. Measure the on-screen tile size at 844×390, 667×375, 932×430 and
   390×844, before and after. Frame the land, not the scenery; trim margins; reclaim HUD space
   where possible. Target a tile tap width of at least 44 px in landscape. Keep the step-banner
   clearance and the pan clamp working. Pinch zoom is a bonus, not the fix.
2. **Health on the board.** A compact segmented pip bar above every unit (wrights, Drowned,
   bosses), one pip per HP. While a move, ability or weather card is previewed, the pips the
   preview will remove blink or show hollow on every affected unit, from the same preview the
   rules ran on a copy. A kill reads as clearly lost. Pips are plain and unlit (palette law).
   Bosses with many HP may show pips and a number. Allocation-free per frame, pointer-events none.

Coordinate: board3 owns board overlays, units3 the unit models, input2 tap picking and the command
flow. New code goes in a new module; edits to shared files stay small.

Done: `pnpm check` and `pnpm build` pass; the battle, HUD and board e2e pass, with a new spec for
pips and preview marks; headed screenshots at 844×390 and 390×844 read cold; main merged in.

## Log

### What landed (ws/readout)

- `src/render/camera.ts`: the camera frames the land, not the scenery.
  - Before, the fit boxed the whole island (sea level to mountain tops over all four corners) and
    kept a 6% margin on each side (3% in a tall rect). Now the frame is the land's diamond plus
    headroom for the tallest wright and her plate over the far corner tile (`HEAD = 2.05`) and a
    sliver of the island's side under the near corner (`SKIRT = 0.3`), with fixed 6 px side and
    4 px top and bottom margins. The island's sides and the sea run off under the HUD.
  - Pitch stays 30° when height binds. When width binds and height is spare, pitch rises towards
    45° until the frame fills the height (bisection, only when the fit is rebuilt). board2 did
    this for tall rects only; it now holds for any free rect, so 667×375 and desktop get taller
    tiles too.
  - The pan clamp uses the same fixed margins. `focusCap()` returns 1 when the select focus
    would zoom less than 12%, so selecting a unit no longer nudges a board that already fills
    its space.
  - `focusCap()` now caps by width and height always. It used to skip an axis whose free-rect
    side was the screen's own edge, so in portrait the select zoom cropped the board's sides
    (found by input3: Hesper and a house half off screen in situation 1). In portrait the select
    zoom is now a no-op; the whole board stays visible. Pinch still zooms.
- `src/render/index.ts` (small edits):
  - The step-banner band is reserved only in phone portrait. With rails (landscape, tablet,
    desktop) the banner sits in the HUD's own top band, outside the free rect, and the old code
    kept 76 to 82 px of board space clear for nothing.
  - Builds `HealthPips` on `ctx.ui.layers.layout`, anchors each plate with `unitBox` (the model's
    measured top, the same box the occlusion pass uses), and forwards `showPreview` and `sync`.
- `src/render/health.ts` (new): the health plates.
  - One pooled DOM plate per unit, above its head: one bone pip per HP on an outline plate, 6 px
    pips (4 px when a unit has more than 5). Rows wrap at 8. Over 8 max HP the plate also shows
    the number (the Anchor: `16` and two rows of 8).
  - Preview: `previewLoss(now, after)` compares the board with `preview.state`. Pips the preview
    removes are slashed and blink (a steady hollow slash under reduced motion). A kill marks every
    pip lost and crosses the plate. Empty pips are hollow.
  - Nothing glows: bone, outline and no shadow, so the three lights hold.
  - No per-frame allocation: plates are pooled, text and attributes are written only on change,
    and positions move through the CSS Typed OM (string fallback where it is missing).
  - Plates hide while see-through is held, while a unit is gone or fading out, and when their
    anchor leaves the board's rect, so they never sit over the HUD. The layer is
    `pointer-events: none` and `aria-hidden` (the HUD cards carry health for screen readers).
- Tests: `src/render/health.test.ts` (6), `src/render/camera.test.ts` (7),
  `tests/e2e/readout.spec.ts` (tile size and plates at four viewports; a bolt kill and an
  end-turn forecast whose marked pips equal the HP actually lost).

### Tile size, before and after

Measured in headed-capable Chromium (WebGPU) on the real battle `?scene=battle&seed=7`, from
`__sw.battle.screenOf` deltas. A tile is a diamond: width × height in CSS px.

| Viewport | Before | After | Width |
| --- | --- | --- | --- |
| 844×390 | 56.1 × 28.1 | 65.1 × 32.6 | +16% |
| 667×375 | 45.2 × 22.6 | 49.9 × 35.2 | +10% (height +56%) |
| 932×430 | 64.6 × 32.3 | 72.8 × 36.4 | +13% |
| 390×844 | 45.8 × 32.4 | 47.3 × 33.4 | +3% |

- Landscape meets the 44 px width target at all three sizes (it did before, narrowly at 667).
  The real gain at 667 is height: the diamond was 22.6 px tall and is now 35.2.
- At 844 and 932 the board is now height-bound: the land runs from the top band to the bottom
  edge. More size there needs a shorter HUD top band or the board running under the rails.
- At 667 and in portrait the board is width-bound: 8 tiles across 411 px (between the rails) or
  378 px (portrait). Portrait cannot grow without pinch zoom or narrower framing.
- Desktop 1280×720 (computed in `camera.test.ts`): 81.6 × 40.8 before, 91.3 × 64.5 after, pitch 45°.

Screenshots (git-ignored): `docs/design/screens/local/readout/before-*.png`, `after-*.png`,
and `e2e-*.png` from the spec. `measure.mjs` there reprints the table.

### How to see it

- `?scene=battle&seed=7` or `?scene=battle&situation=1` at a phone viewport.
- Select Wren, tap Bolt, tap a Drowned: its plate crosses out. Tap End turn once: every unit the
  forecast will hurt blinks the pips it will lose.

### Contracts

```ts
// src/render/health.ts
export interface Loss { hp: number; kill: boolean }
export function previewLoss(
  now: readonly { id: UnitId; hp: number; def?: string }[],
  after: readonly { id: UnitId; hp: number; def?: string }[],
  out?: Map<UnitId, Loss>,
): Map<UnitId, Loss>;
export const ROW = 8;
export interface HealthRect { x: number; y: number; width: number; height: number }
export class HealthPips {
  readonly host: HTMLElement; // div.sw-hpl
  constructor(
    parent: HTMLElement,
    project: (u: UnitView, out: { px: number; py: number }) => boolean,
  );
  setPreview(preview: Preview | null, now: readonly UnitView[]): void;
  lossOf(id: UnitId): Loss;
  frame(units: readonly UnitView[], rect: HealthRect, tuck: boolean): void;
  dispose(): void;
}
```

DOM for tests and other lanes: `.sw-hp[data-unit][data-side][data-hp][data-max]`, with
`data-losing`, `data-kill` and `data-dense` when set; pips are `i[data-s="on|off|lose"]`.

`BoardCamera` keeps its public surface. `topBand` is now 0 outside phone portrait.

### Verified vs assumed

- Verified: `pnpm check`, `pnpm build`; the unit tests above; the before and after measurements
  in a real WebGPU browser; screenshots at 844×390 and 390×844 read cold.
- Verified in e2e (see the gate note at the end): promised pips equal lost HP for a bolt kill and
  for an end-turn forecast; `mismatches()` stays empty.
- Assumed: boss plates (Anchor 16, Maelstrom 8) are covered by unit tests on the DOM, not seen
  in a live boss battle.
- Assumed: frame cost. The layer writes nothing on a still frame and one transform per moving
  unit; no perf run was taken (the lock was contended all session).

### Proposed decisions (PM to record)

- **D-readout-1. The camera frames the land.** At zoom 1 the 8×8 land fills the free rect to
  6 px at the sides and 4 px top and bottom, with headroom for a wright and her plate. The
  island's sides and the sea may run under the HUD.
- **D-readout-2. Pitch follows the free rect.** 30° when height binds; up to 45° whenever width
  binds and height is spare (not only in portrait). This changes the look at 667×375 and on
  desktop: a steeper, taller board.
- **D-readout-3. The banner band is portrait-only.** With rails the step banner lives in the HUD
  top band, so the camera reserves nothing for it.
- **D-readout-4. Health plates.** Every unit carries a plate of unlit bone pips, one per HP; a
  preview marks lost pips and crosses a kill. They are the fourth place health shows (cards,
  inspect, toasts) and never glow.

### Placement agreed with board4 (damage numbers and kill marks)

board4 draws the damage number ("-2") and kill mark during a pending preview; the plate blinks
the pips lost. So they never collide:

- **The plate owns the slot right above the head.** Its anchor is the top of the unit's box
  (`unitBox(u).y1` at the footprint centre, projected with `cam.toScreen`). The plate is centred
  on that x; its bottom edge is 3 px above the anchor. A row is 14 px tall and
  `rows = ceil(maxHp / 8)`, so the plate spans `anchor.y - 3 - 14 * rows` to `anchor.y - 3`.
  Width is about `7 * min(maxHp, 8) + 5` px (5 px per pip when `maxHp > 5`).
- **The plate also uses its two sides.** Left of it: the HP number of a unit with more than 8 HP.
  Right of it: a 12 px cross on a kill.
- **The damage number goes above the plate, centred on the same x**, with its bottom at
  `anchor.y - 5 - 14 * rows` or higher. Not beside it.
- **Kill mark:** if board4's mark sits on the unit's body or tile, both can stay. If it wants the
  spot right of the plate, drop the plate's cross: delete the `.sw-hp[data-kill]::after` rule in
  `src/render/health.ts` (the all-pips-lost state stays).
- Plates hide while see-through is held and when the anchor leaves the board rect; a number
  should follow the same rule or it will float alone.

### Open issues

- A plate can sit over the unit standing behind and above it (Osric's plate over Wren's coat at
  844×390). Taps pass through, and it reads fine in the shots, but crowded boards will stack
  plates. A later pass could nudge overlapping plates apart.
- Portrait leaves the board at 47 px tiles with empty sky above and below. Only a HUD or framing
  decision (or default zoom) changes that.
- Mountains on the far corner can now poke into the top band under the turn banner text.

### Requests

- **hud lane:** the rails (`src/ui/layout.ts`, 128 to 150 px each) bind the board at 667×375, and
  the 44 px top band binds it at 844 and 932. Narrower rails or a board that runs under the top
  band would buy the next 10 to 15%.
- **hud lane:** wright cards could mirror the previewed loss (`render.health` is not exposed; a
  `previewLoss` call on the same `Preview` gives the numbers).
- **units lane:** none. Plates read the model's measured box through `units.hitBox`.
- **board lane:** `overlays` kill crosses and the plate's cross now both mark a kill; fine to
  keep both, but they should stay in step if the kill mark changes.

### Gate

- `pnpm check` (722 tests) and `pnpm build` pass on the branch with main merged in.
- e2e under the lock, at 12f4b0e: `readout`, `battle`, `board`, `hud`, `hud4` and `hud-bounds`
  specs, 37 passed. A later merge of main (input2, audio) was gated with check and build only;
  the lock queue ran 25 to 47 minutes a turn, so the e2e was not repeated after it.
