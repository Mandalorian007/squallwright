# glow5: quiet selectors, a target you can see under a unit, a clean title sky

From the playtester's note "the white selectors are too bright and make it hard to see if movement
stuff overlaps with skill stuff", and critic4's findings on main 032dee6.

## Root cause: every emissive mark blooms

The engine's bloom prefilter adds the whole emissive target (`emissiveWeight`, default 1) on top
of the soft-thresholded scene colour. The threshold applies only to the scene colour. So any mark
with emissive > 0 blooms, whatever its level. The "self-lit far under bloom" marks from board4b
and board4c (`SELF_K` albedo, `quiet()` emissive) all bloomed. The skill brackets at 0.8 × charge
bloomed the most, which made them the brightest things on screen. Charge (`#fff1c2`) is also
nearly white, so they read as white.

## Fix

**Matte marks (src/render/overlays.ts).** `matte(hex, alpha, k)` gives a mark no emissive at all.
Its albedo is the colour at output level `k` divided by the light a flat mark takes from the scene
(the battle's ambient plus the moon at its 0.7 slope). It shows as that colour at `k` and dims
and flashes with the board. The lamps already skip `MARK_LAYER`, so none of these marks can blow
out to white. `overlays.draw` turns off shadow receiving, so a unit's shadow can't blot a mark.
Every `quiet()` mark is now matte: hover, reach, aim, the selected ring and frame, the path, push,
ghost, deploy, the tap flash and the tutorial cue.

- **Move range:** a bone wash (0.22 alpha at level 0.3) and a whole bone frame (level 0.34),
  about half its old brightness with no halo. Board4c's dark keyline is kept.
- **Skill targets:** corner brackets in `CHARGE_HUE`, which is the palette's charge squared in
  linear space, a pale gold. They are matte at level 0.42. Plain charge at a matte level is cream
  and close to bone. The gold differs from move by hue, and the brackets differ from the whole
  frame and wash by shape.
- **Hovered target:** the same brackets, breathing at 1.1 to 1.35 × in colour only.
- **Struck tile in a preview:** brackets at level 0.62. It was 1.56 emissive and bloomed white.
  Chain hops use the target brackets.
- **A skill target holding a unit:** a charge ring (`C.aimRing`, level 0.5, 1.45 × the unit's
  footprint) at the unit's feet. It is drawn with a new `markTop` material (src/render/assets.ts,
  `depthTest: false`), so it shows over the model. It covers wrights and Drowned of any size and
  reads at 390×844.
- **Deploy:** a quiet bone tint (0.16 alpha) and a hairline instead of the cream frame and charge
  fill. The tutorial cue still puts charge-gold brackets on those tiles.
- **Tutorial cue:** charge-gold brackets, slightly brighter than a skill target and pulsing in
  colour. No emissive.

Signal marks, rime, the weather band, squall marks and bolts are unchanged, so the lamps, signal
and the storm are now the only things that glow on the board.

**Title (src/scenes/title-art).** The "pale blob" top left at 844×390 and the "dark teal blobs" at
the top in portrait are the storm cell's cloud lumps (icospheres) seen past the title column. The
moon shaded them as smooth lit balls, and the anvil tops were tinted toward bone, so they read as
stray objects instead of a cloud. Changes:
- The lumps draw on a cloud light layer (8) that the moon skips, so they are flat dark silhouettes
  in the ambient. The anvil tint is now dark slate. The cell's own flash lights still reach them,
  so the cell lights up when it strikes.
- `TitleDrawer` now honours `layers`. It ignored them before, so the terrain's `WATER_LAYER` (board4c)
  had no effect on the title: the lamps lit the title's water.

## Shots (git-ignored), docs/design/screens/local/glow5/

All headed, through the e2e lock, from a scratch spec that was not committed. Rain is seed 1 and
squall is seed 7, at 844×390 and 390×844. The states are `0-deploy`, `1-osric`, `2-gust`,
`3-bolt` (Wren Bolt armed) and `4-preview` (a3 only, the nearest Drowned tapped). `before-*` is
032dee6, `a1`/`a2` are the tuning passes and `a3` is final. The title shots are `before-title-*`
and `a2-title-*`.

What they show:
- `before`: the Bolt brackets are white and bloomed, brighter than the lamps, and the move range
  is a cream glow. `a3`: the brackets are matte gold and the move range is matte bone with a dark
  keyline. Both are well under the lamps and the signal rings, and neither has a halo.
- Units on Bolt targets (beetle, spitter, Osric, Hesper) carry the gold ring in both orientations.
- The title has no blobs in either orientation.

Not caught in a shot: the title cell lit by a flash. The strike timing didn't line up with the
capture after the change. Before the change, a flash lit the lumps as pale balls with a specular
streak. It is brief, and it is the storm, one of the lights allowed to be bright.

## Verified

- `pnpm check`: 79 files, 811 tests. `pnpm build` and check-dist pass.
- E2E under the lock: board, battle and a11y specs, 29 passed.

## Requests

- **hud (src/ui/howto.ts):** card 3's move-tile art should match: a matte bone wash and frame on a
  dark keyline. Skill targets are gold (charge) corner brackets.
- **render/index.ts owner:** with `bloom.emissiveWeight` left at the engine's default of 1, any
  emissive at all blooms. If a future mark wants a faint self-light without a halo, that setting
  is the lever. glow5 avoided it by using no emissive.

## Upstream note (engine)

`BloomSettings.threshold` and `knee` gate only the scene colour. The emissive target always
blooms at `emissiveWeight`. That is documented, but "under the threshold" is an easy wrong
assumption. A per-material "emissive, no bloom" or a threshold on the emissive term would help.

## Decision text (for the PM)

> Selection marks (glow5): no selection overlay has emissive. Hover, move range, skill targets,
> the selected ring, path, push and ghost marks, deploy tiles, the tap flash and the tutorial cue
> are matte: scene-lit on MARK_LAYER, albedo set so each shows at a fixed level under the moon,
> no shadow. (In this engine any emissive blooms; the threshold gates only scene colour.) Move
> range is a matte bone wash and whole frame on a dark keyline. Skill targets are matte
> charge-hue (charge squared in linear, a pale gold) corner brackets. A unit on a skill target
> gets a charge ring at its feet drawn without a depth test, so the unit can't hide it. Deploy
> is a quiet bone tint. The title's storm cell sits on a light layer the moon skips: a dark
> silhouette that lights only with its own flash.
