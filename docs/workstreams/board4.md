# board4

## Brief

You are the board4 lane of Squallwright. You continue board3's render work on the board overlays.
- Worktree: <repo>/.claude/worktrees/board4, branch ws/board4, cut from ws/board3 at 1967ecc.
- Follow docs/workstreams/_common.md. Dev port: 5450. Headed and e2e runs go through
  `node scripts/e2e-lock.mjs run -- …`.
- Read CLAUDE.md, docs/design.md, docs/workstreams/board3.md and docs/workstreams/critic2.md.
- Top lens: the user finds the game hard to read. A first-time phone player's reading comes
  first.

Job: the board overlays in src/render (intents.ts, overlays.ts, board-query.ts and related).
- C7: a ×N badge where hits stack on one tile or unit.
- C5: spawn marks clearly different in shape from strike marks.
- C13: dim the hits a push or block averts.
- C9: each boss's result overlay (the Dredger's dig, the Anchor's drag, the Choir's flood and
  frost).
- C12: rain and frost band visuals.
- Chain pass-over tiles must read clearly differently from hit tiles.
- units2 ask 2: start drag lanes at `units.chainPointToward`. Ask 3: face the Anchor along its
  throw line.

Do not edit src/render/camera.ts or C15's portrait clipping (the readout lane), src/scenes/battle.ts
or gestures.ts (input2), or src/render/units/* (units3). Write Requests instead.

Verify with headed before/after shots at 844×390 and 390×844, read cold. Gate: `pnpm check`,
`pnpm build`, and the battle, board and a11y e2e under the lock on the final commit. Merge
origin/main just before hand-back. Commit on ws/board4 only.

PM note mid-task (from the clarity lane): the tutorial calls attacks "orange rings" and spawns
"orange ground marks", so keep those literally true. The Almanac copy says "the striped line", so
the band stays striped. C12: rain and frost look alike and fog reads cold; make them distinct. The
how-to-play cards (SVG, ws/clarity) must match the final shapes; note it under Requests if they
diverge.

## Log

Note: the worktree path is written as `<repo>/…` so `check:public` does not flag a home path.

### Playtest fix: selection and aiming (top priority, PM note 2)

The playtest feedback was: "tried using wren to cast a bolt, but no indicator or information I selected anything … the
white selectors are too bright and make it hard to see if movement stuff overlaps with skill
stuff". All of the fix is in `overlays.ts` and `assets.ts`.

- **Two layers that never mix.** Selection already carries the mode: `targets` is non-empty only
  while an ability is aimed.
  - Move range is an unlit slate fill with a thin bone hairline (`assets.thinFrame`). There is no
    glow and no charge.
  - Ability range is a faint charge fill with charge hairlines, lit at 0.35, which is under
    bloom.
  - While an ability is aimed, the move layer is not drawn at all.
  - The old bone dot on target tiles is gone.
- **No bright white selectors.**
  - The selected wright had glowing charge brackets (GLOW 2.6, which reads as white). They are
    replaced by an unlit bone ring under its feet and a bone hairline on its tile. The wright's
    own tile is marked whenever it is selected, in both modes.
  - Hover on a non-target is a crisp bone hairline, not the old whitewash frame at 0.85.
  - Hover on an ability tile is a charge hairline plus soft-glow brackets, with no fill flood.
- **Aimed preview in place (first tap).**
  - Struck tile: charge brackets at 0.6× the old glow, a charge hairline and a faint fill. It is
    the one bright focus on the board.
  - Chain path: unchanged (a charge zigzag).
  - Push: a bone arrow and a bone hairline ghost at the landing tile. Both are unlit; they used
    to be glowing whitewash.
  - Bump: the burst is unlit bone.
  - Kill: the cross is charge at soft glow (it was glowing whitewash).
  - Houses hit: unchanged (a blinking signal frame).
  - **Damage numbers:** "-1".."-6" glyphs (`assets.minus`, built from the same strokes as the ×N
    badges, with a dark edge). They stand upright over each unit that loses HP and does not die:
    charge on a Drowned, signal on a wright. They sit above the readout plate, centred on the
    unit's x, as agreed with the readout lane. A kill shows the cross instead of a number.
  - Overlays' own blinking 3D HP pips are removed, because readout's plate blinks the lost pips.
- **Moving.** The planned path is unlit bone balls (no charge while moving), and the destination
  gets a bone hairline. An enemy's previewed move keeps its charge path.
- **Quiet marks are self-lit.** The engine's standard material has no unlit mode, so the mark
  material is lit by the house lamps. The first after-shots showed pale move and aim marks next
  to a house blown out to white, and that brightness is what the playtester saw. Every quiet
  mark is now drawn at 0.4× its colour, with 1.1× of that as emissive. Lamps barely move it, and
  its emissive brightness stays far under bloom's 1.0 threshold. The quiet marks are move range,
  hover, selection, path, push, ghost and the ability-range brackets.
- **Ability range is charge corner brackets** over a faint charge fill. Move range is a slate
  fill with a full hairline. The two differ in shape as well as colour, so nobody has to tell
  bone from charge on a phone.
- **Palette.** Only charge (abilities and the strike focus) and signal (threats) are lit. Move,
  selection, hover, push and ghost marks are all unlit bone or slate.

### What landed (ws/board4)

The shapes follow one rule a first-time player can learn from the tutorial: **an orange ring
means a hit, an orange ground mark means a spawn, the striped line is the weather**.

- **Attack marks are literal rings (PM/clarity note).** Every tile a Drowned will hit now carries
  a flat signal ring (`assets.hitRing`, a target circle with four ticks) over the dashed frame and
  the dim fill. A house keeps its upright roof target. Tiles that are not hit never get a ring.
- **C7: ×N badges.** Where two or more hits land on one house, unit or tile this turn, an upright
  "×2"…"×6" in signal (with a dark edge so it reads on any ground) stands beside the roof target or
  over the unit's head. Hits are counted per intent and per footprint (a size-2 unit is one
  target), so one line crossing a big unit twice counts once. Seven-segment digits are built from
  strokes in `assets.ts` (`badgeGlyph`), procedural and no font.
- **C5: spawn marks are ground marks, not rings.** A small screen-square plate of dim signal on
  the ground, with three chevrons climbing out of it ("something comes up here"). No rings, so a
  spawn can never be read as a strike. Under reduced motion the chevrons stand still.
- **C13: averted hits dim.** `src/render/hit-diff.ts` runs `forecastTurn` on the base state and
  on the preview's state (only in the player phase, once per new preview) and diffs the attack
  tiles. While you preview a push or a block:
  - a tile whose every hit is stopped drops to an unlit ghost frame and ring (no fill, no glow,
    no roof target);
  - a tile the action adds a hit to (you pushed a Drowned's aim onto it) gets a blinking frame
    and ring;
  - ×N badges show the after-count.
- **C9: boss results.**
  - Dredger dig: the dug ground tiles show a tide-coloured pool with two slow ripples under the
    hit ring ("this becomes water").
  - Choir flood: flood tiles are now flagged `SOAK` (new flag in intents.ts, with a test). Ground
    shows the same pool and ripples, with no ring on a bare or unit tile (a flood only hits
    houses), and a house keeps its target. Frost floods show rime fill, frame and a flake glyph.
  - Anchor drag: the dragged unit's end tile gets the same ghost frame a push preview leaves.
- **Chain pass-over tiles** are three dim signal links along the lane: no frame, no fill, no ring,
  about a third of a hit's glow. They read as "a chain lies here", not "this is hit".
- **units2 ask 2:** a drag lane's pointer is now a chain of links from
  `units.chainPointToward(id, dx, dz)` down to the lane's first tile (falls back to the old arrow
  if the model has no chain point).
- **units2 ask 3:** in `driveUnits`, a unit whose intent is a dragging line faces along the line's
  `dir` before it is placed, so each of its anchors sits on its lane.
- **C12: weather bands stay striped, each with its own sign.**
  - Rain: tide-dark wet stripes with whitewash drops falling through each tile.
  - Frost: rime stripes (lightly lit) with flakes on every other tile.
  - Gust: unchanged pale stripes with sliding arrows.
  - Squall: charge brackets plus an upright charge bolt over each marked tile (the old
    brackets-around-hatch read as "<|||>").
  - Fog is the fx lane's (Request below).

### Plug-in points

- A new tile effect: add a flag next to `DIG/FROST/CATCH/CHAIN/SOAK` in intents.ts, set it in the
  intent's `INTENTS` entry, and branch on it in `Overlays.sink`.
- Badge counting lives in `Overlays.count` (called from the sink for anything that damages).
- The C13 diff is `overlays.diff` (`cleared`, `averted`, `added`); index.ts feeds it the base
  state in `sync` and `play`.

### Files outside src/render

None in the final diff. My `&hand=1` edit to src/scenes/dev/maps.ts was superseded by main's
identical feature and resolved to main's version in the merge.

### Tap flash (PM ask, from input3's "no silent taps")

`BoardView.tapFlash?(tile, kind)` is a new optional method in src/game/view.ts, implemented in
render. It flashes the tapped tile for 0.35 s as a hairline that grows a little while it fades,
over a faint fill. It allocates nothing per frame. The colour depends on the tap:
- `'refused'`: soft, unlit bone;
- `'move'`: the muted bone used for move paths, unlit;
- `'ability'`: the charge hairline, at soft glow that fades out.

### Dev fixture for units3 (PM ask)

`?scene=board&xray` (implies `&fixture`; add `&clean` to hide the panel) adds two beetles to the
hand-built board. One stands at (5,5), right behind the house at (6,6) from the camera. The
other stands in water at (2,6). It is a standing target for an e2e screenshot that guards the
see-through silhouettes. Dev-only, like the rest of the board scene.

### Requests

- **readout:** overlays now draw "-N" above your HP plate, centred on the unit's x, and no longer
  draw their own blinking pips. Please keep the plate's lost-pip blink, since it is now the only
  pip blink. The number does not hide while see-through is held yet; if you expose that state
  (or the plate's visibility) on render, I will follow it.
- **input3 / battle.ts:** on touch, the first tap on an ability tile is shown only through the
  preview (the strike brackets). A first tap on a move tile is shown through the path and the end
  hairline. Calling `render.hover(armedTile)` on the first tap (and `hover(null)` on cancel) would
  also give the tile the crisp hover outline on phones.
- **input3 / battle.ts:** call `render.tapFlash?.(tile, kind)` on every board tap: `'refused'` when
  the tap is not legal, `'move'` / `'ability'` when it arms or commits one. view.ts gained only
  this optional method.
- **(Done in board4b.)** **clarity (howto.ts SVG cards):** the board's shapes changed, so the cards diverge:
  - spawns are now a square ground plate with rising chevrons (the card draws an ellipse ring and
    a dot);
  - frost bands carry flakes and squall marks carry an upright bolt;
  - chain pass-over tiles are three dim links;
  - move range is unlit slate with a bone hairline, and ability range is charge hairlines;
  - the selected wright has a bone ring under its feet.
- **(Done in board4b.)** **fx:** fog reads cold. Make it a grey, matte sheet (no rime tint). Keep rain particles inside
  the board rect.
- **units3:** `setFade` for units under the aimed preview is still open from units2.

### Decision text (for the PM)

> D-board4: Selection uses two layers that are never drawn together. Move range is unlit slate
> with a bone hairline. Ability range is charge hairlines over a faint charge fill. The selected
> wright gets an unlit bone ring and a tile hairline, never a glowing bracket. In an aimed
> preview, the struck tile is the only bright mark. Each unit that loses HP shows an upright
> "-N" (charge on Drowned, signal on wrights) above its HP plate, and a kill shows a charge
> cross. Push, path and ghost marks are unlit bone. On the board, an orange ring means a hit, an
> orange ground mark with chevrons means a spawn, and a striped band with its own sign (drops,
> flakes, arrows, bolt) is the weather.

GPU timing: not measured in this lane.

### Verified

- `pnpm check`: 69 files, 710 tests. `pnpm build` and check-dist pass. `check:public` passes.
- E2E under the lock on 3d8d765 (merged with origin/main): battle, board and a11y specs,
  **29 passed**.
- Headed shots at 844×390 are in `docs/design/screens/local/board4/sel/` (git-ignored):
  - `before-*` is 1967ecc;
  - `after-*` is the first pass, before the quiet marks;
  - `after3-*` is final.
  - Each set covers situation 1 (`s1`) and a busy seed-11 board (`busy`), in five states:
    `wren-selected`, `wren-bolt-range`, `wren-bolt-pending`, `osric-selected` and
    `osric-move-pending`.
  - The units3 fixture is in `xray-844x390.png` and `xray-390x844.png`.
- Cold read of `after3`:
  - Aiming shows only charge corner brackets, with no flood. Moving shows only calm slate tiles
    with hairlines. They can't be confused.
  - The selected wright stands on a bone ring.
  - The struck tile is the one bright mark.
  - Open: on the busy board, white L-shaped glows sit at the house corners in every mode, and
    they are in the `before` shots too. They are not selection marks. They look like the house
    frames under lamp light; this lane did not chase them.
- Not shown in shots: a "-N" number (both bolt targets in these shots die, so they show the
  cross), and the tap flash (battle.ts does not call it yet).

## board4b (follow-up on ws/board4b)

### The white L-shaped glows at the houses

The cause is the house lamp, not bloom or an emissive. Each house has a lamp, which is a point
light at its tile's front corner, 0.35 above the ground. Close to the light, its falloff makes
it many times brighter than the moon. Any mark lying on the ground there, lit by the scene at
full colour, went white. Charge (#fff1c2) is cream to begin with, so it went first.

On the busy board the L shapes were the tutorial's intents cue: charge brackets and a frame on
both threatened house tiles, plus a frame on the attacker (D-023). The cue peaked at full charge
(2.6), right beside each lamp. Signal arrows and frames into a house tile, deploy frames and aim
brackets next to a house had the same problem.

**Fix (src/render/overlays.ts):**
- Every ground mark is now self-lit. A mark keeps almost no albedo (`SELF_K = 0.025`) and takes
  its colour from self-light divided by that, so the lamp adds next to nothing.
- New colours:
  - `C.cue` and `C.cueFill` for the tutorial cue, now dim charge at 0.3–0.6 of charge, under
    bloom;
  - `C.sigFlat` for signal arrows, frames, rings and bursts on the ground, with the same light as
    before, minus the lamp;
  - `C.houseSignal` for a house tile's dashed hit frame, at 0.6 of its old light;
  - `C.chgFlat` for the charge brackets on hover, strike and squall marks.
- The quiet marks and the deploy tint and frame now use the same scheme: `QK = SELF_K` and
  `QUIET = 0.44 / SELF_K`.
- Upright marks (the roof target, chevrons, badges and "-N") are unchanged. They stand off the
  ground and away from the lamp's peak.
- **Bisect.** At runtime I turned off one `Overlays` method at a time on `?seed=11`
  (`bisect-cue-on.png`, `bisect-cue-off.png`). The L shapes go with `cue()` alone. Even
  self-lit, charge at 0.6 still read as white (charge is cream). So the cue is now brackets
  only, with no frame on the tile or the unit, at 0.14–0.28 of charge over a faint fill.
- **For the PM.** The D-023 cue is now a dim charge bracket, no longer a bright outline. If it
  reads too faint in play, raise `glow` in `cue()`. Do not add the frame back.

### How to play art (src/ui/howto.ts, art only, wording untouched)

- Card 2: a Drowned's lane, with the chain's three links lying over the tile it passes, to a
  house with the ring over its roof. The spawn is now the board's plate with three rising
  chevrons (it was an ellipse and a dot).
- Card 3: the selected wright has a bone ring under its feet and a thin bone frame. The move
  tiles are slate with a quiet bone hairline. The aim tiles are moss with a faint charge wash and
  charge corner brackets. The bolt runs to the Drowned, with a "-2" in charge above it.
- Card 4: the gust push into the chasm stays. Frost appears as rime flakes on two tiles, and a
  squall as a standing charge bolt with a dark edge.

### fx (src/fx, outside this lane, at the PM's request)

- **Fog (overlays.ts):** fog is now a flat, grey, matte sheet. Each fog tile gets two thin slabs
  (slate lifted 40% toward bone), square to the board so they join, and breathing slightly. This
  replaces the pale gale puffs.
- **Rain (storm.ts):** the volume is the board's own square (half-width 4, around the anchor at
  the board's centre) and 7 high. No streak crosses the dark sea any more. The counts are scaled
  to keep about the old density over the board.

### Shots (git-ignored), docs/design/screens/local/board4/b4b/

- `before-busy-*`: ws/board4 at 77cee03, the same as `sel/after3-busy-*`. Main's HUD and
  camera changes landed after, so the after shots frame the board a little differently.
- `after-busy-*` and `after-s1-*`: this branch, at 844×390.
- `before/fx-*` and `before/howto-*`: before the art and fx changes. `fx-fog`, `fx-rain`,
  `fx-calm` and `howto-1..4` are after.

### critic3: white selectors, and move vs skill (the PM's top priority)

**Root cause, found by bisect.** The house lamps are point lights at each house tile's corner.
They lit every overlay mark near them, and up close their falloff took even a mark with 2.5%
albedo past white. Every white flare in the critic's shots is that, or the old full-colour
cue:
- deploy frames;
- the cue's filled diamonds on weather tiles;
- house outlines at turn start;
- the L shapes.

**Fix:**
- Marks now go on their own light layer. `MARK_LAYER = 2` is in overlays.ts.
- `Drawer.layers` sets the layer (draw.ts), and index.ts sets it around `overlays.draw`.
- The house lamps light layer 1 only (terrain.ts). The moon still lights the marks; the lamps
  skip them.
- On top of that, the self-lit scheme above keeps every mark's brightness set by code.

Per the PM's ruling:

| Layer | Now |
|---|---|
| Move range | Unlit slate fill (0.5) with a faint bone hairline (0.2). No glow. |
| Skill targets | The only selection layer that glows: charge brackets at 0.8 of charge, under bloom, over a faint fill. Only the armed ability's legal tiles. |
| Selection ring | Bone, thinner and dimmer (0.7 ring, 0.35 frame), quiet. |
| Squall marks | A faint charge hatch (the band's own sign) and a dim self-lit bolt glyph at 0.35. No brackets any more, since brackets mean "your ability hits this". |
| Rain band | Tide lifted 2× at 0.6 alpha (was 3.2× at 0.75). The pale strip in the seed-1 shots is terrain ice, not an overlay. |
| Deploy zone | Quiet bone tint and frame, lamp-free. |
| Tutorial cue (D-023) | Dim charge brackets only. No fill flood and no frame, on tiles or on the unit. |
| Threatened house at turn start | A self-lit signal dashed frame, lamp-free, so no white flash. |

Shots (git-ignored), in `docs/design/screens/local/board4/b4b/layers/`:
- `before-*` is main at a5a304c plus this branch's merge, without this work.
- `after-*` is this branch.
- Each has 844×390 and 390×844 versions of:
  - turn start and idle;
  - Osric selected;
  - Gust armed;
  - after Cancel.
- `../after-busy-*` is the seed-11 busy board.

**Not done (time).** The fog and rain changes above were made but have not been re-shot since
the slab was thinned.

**Lane note.** howto.ts (src/ui) was edited at the PM's earlier request, for the art only.
hud4 now owns src/ui, so the integrator should expect howto.ts in this diff.

### Sea light blob (PM addition)

The white-yellow blob over the water came from the house lamps' specular highlight on the
near-mirror sea, which breaks palette law.
- Sea roughness went from 0.12 to 0.35, and glossy (wet tops, ice) from 0.18 to 0.3
  (assets.ts).
- The lamp reach in terrain.ts is unchanged.
- Headed before and after shots at 844×390, on seeds 11 and 1, are in
  `docs/design/screens/local/board4/b4b/sea/` (`before-seed*.png`, `after-seed*.png`).
- Caveat: neither seed's opening frame shows a strong blob even in the before shot, so this
  pair shows the sea going matte (the open-water patches soften) rather than a blob going
  away. Recheck on the frame units4 traced. If it's still there, shorten the lamp radius
  (terrain.ts, 2.6).
