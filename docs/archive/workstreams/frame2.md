# frame2 (refine wave 2): render frame and overlays

The frame2 row of `_refine2.md`. This lane owns `src/render/**`.

## Log

- **#3 Camera.** `PORTRAIT_CROP_KEEP` is now `NaN` in `src/render/index.ts`, which turns the D-030c-2 portrait side crop off. That crop was clipping the boss tiles. Every map now fits with its whole board plus a chip margin. Checked by hand on all 19 maps at 390×844 (the four bosses included), and on the bosses at 360×780, 430×932 and 844×390. Portrait tiles are now about 47 px across at 390, 43.5 px at 360 and 52 px at 430. `tests/e2e/board5.spec.ts` was updated to match: the portrait floors are lower, and the crop tolerance is gone, so no tile may hang off any side.
- **Declutter.**
  - Health plates are "quiet" (`HealthPips.quiet`). A plate shows only on a unit that is picked, wounded or previewed to lose hp, or that is big or a boss.
  - House threat diamonds count hits and not damage, because each hit costs one heart (the PM decision).
  - A threat diamond on a unit's tile moves to the tile's right corner.
  - Outcome chips hang under the tile's near corner, and kills on the same tile merge into one chip (`×n`).
  - The DOM badge layer measures each chip and steps it clear of the chips already placed, then clamps it inside the layer, keeping 6 px from the safe edges.
- **Ready glow.** A wright that can still act now gets:
  - a breathing wash in its hero colour;
  - two thick rings;
  - an outward ripple every 1.5 s, which is off under reduced motion.
- **SAVED!** This never showed in play. Turn 1 is synced without a `step: player` event, so playback never snapshotted the aimed houses. The fix is a new `playback.synced(phase, turnStart)` hook, called from `index.ts` `sync()`, which takes that snapshot at the start of each player turn.
- **Valid target tiles.** Ability targets are filled in the acting hero's colour (wren yellow, osric green, hesper blue), with a bone frame and hero-colour corner brackets. The lane uses the same hue. Units that are not heroes keep the old charge look. Hook for hint2: this keys off `Selection.unit` and `Selection.targets`, and nothing else is needed.
- **Spawn tiles.** Each spawn mark carries a small "NEXT TURN" pill on its own tile (a new `spawn` badge kind). It is hidden while a win is previewed.
- **Gates.**
  - `pnpm check` passed (982 tests).
  - `pnpm build` passed.
  - e2e passed for board5, aim5, units4, glyph9, hud-bounds, board and boss-turn.
- **Gaps.**
  - Pip size is unchanged.
  - Plates on regular units at full health are now hidden until the unit is tapped.
  - SAVED! was confirmed by tracing the logic, not seen in a full hand play.
  - On a crowded tile, a "NEXT TURN" pill can sit close to a unit's name tag.
