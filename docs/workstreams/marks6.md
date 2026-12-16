# marks6: target marks, cue clean-up, occlusion and plates, damage read

Lane: render (`src/render/*`). Branch `ws/marks6`. From the critic5 cold-play notes.

## Log
- **P1 Rime showed no brackets.** Cause: flat tile marks lay on the tile's own top. Water sits
  0.3 under the land, so the near land columns hid most of a water tile's mark and the water
  slab (it bobs ±0.018) drew over the rest. Every water target (Rime, and Bolt on water) showed
  one corner or none. Fix: `markTop` in `overlays.ts`. A flat mark over water lies at the land
  rim, where all four corners are in view. The conducting boss's tide rings stay at the water.
  Test: `overlays.test.ts` plays every situation line and then random play forward. For every
  ability with legal targets it checks that a bracket set sits over each target, above the
  tile, the rim and the water's bob. This covers water, ground and ice. The test fails without
  the fix.
- **P2 stale brackets after Cancel.** The selection cleared correctly. The brackets that stayed
  belonged to the tutorial cue (D-023 charge brackets on its cued tiles). `cue()` now does this:
  - Cue tiles get brackets only when they are targets of the armed ability.
  - Otherwise they get a pulsing charge hairline.
  - They are hidden while a wright is selected and none of her targets or move tiles is cued.

  The same change removes the gold brackets from a bare spawn cue (P3).
- **P2 crab behind Wren.**
  - A model in front fades once it covers 10% of a unit behind it (was 22%).
  - Plates that clash now step sideways, toward their own head. They go up only after a step
    of a whole plate width plus 24 px. Plates no longer stack.
  - Tests are in `occlusion.test.ts` and `health.test.ts`.
- **P3.**
  - The preview's harm number on a Drowned is matte bone with no emissive. Harm to a wright
    stays signal.
  - A damaged house shows unlit damage. Each hit adds a roof hole (a dark gap with a whitewash
    rim), and the walls crack. The chimney goes at the first hit.
- Checks: `pnpm check` and `pnpm build` pass. These e2e specs pass under the lock: board,
  board5, units4, battle, aim5 and smoke (54 tests).

## Requests
- None.

## Proposed DECISIONS (PM)
- Amend D-023. A tutorial cue tile gets charge brackets only while it is a legal target of
  the armed ability. Otherwise it gets a charge hairline. It is hidden while a wright is
  selected and none of her move or target tiles is cued. Gold brackets mean "skill target"
  only.
- Flat tile marks over water lie at the land rim, not at the water surface.
- The player's damage numbers on the Drowned are matte bone. Signal is kept for harm to
  wrights.
- A damaged house reads by shape, unlit: roof holes and wall cracks per hit, and no chimney.
