# taps2 (refine wave 2, D-032): one tap to move, two taps to cast

Brief: `docs/workstreams/_refine2.md` (critic-casual #7).

## Log

- **Moves commit on one tap.** `battle.ts` `onTap`: a touch tap that `resolveTap` would arm as a
  move is dispatched at once (Undo is unlimited). `battle-model.ts` (hint2's file) is untouched:
  the conversion is a few lines in the scene, so `resolveTap` and its unit tests still describe
  the old two-tap arm, and the "move waits for Confirm" branches there (`why: 'waiting'`, the
  "Tap the tile again, or Confirm, to move." help line) are now unreachable by touch. The
  integrator or hint2 may delete them.
- **Abilities: the first tap on a target previews, a second tap on the same target fires.**
  This already worked (the `armedAt` 24 px check plus `sameAction` in `resolveTap`); a tap on a
  different target re-previews. The panel tip now reads "Tap again or Confirm".
- **Confirm is never in the Move slot.** `hud.ts`: Move stays visible and in place all the time.
  Confirm moved out of `.sw-abil__act` into the ability row, after the aimed panel, where the
  other ability steps aside while a target waits. Portrait: [Move][panel][Confirm][x].
  Landscape: Confirm sits under the panel and Move and Cancel stay at the foot. No CSS changes.
- **The tutorial:** the cues are event-driven (`move` and `cast` events), so they advance as
  before. `battle.spec` now walks the tutorial through: pick, a one-tap move, the ability cue,
  aim and a second-tap cast, and the cue clears.
- **e2e updated:** input2, battle, hud5, tap4, truth6, readout. Unit: `hud.test.ts`.
