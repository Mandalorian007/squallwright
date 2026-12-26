# board8: weather marks, chasms that read as void, Drowned that stand off the grass

Lane of wave 8. A cold critic scored the colour/vibe 8/10, so the direction stays. This lane fixed
three board-read problems.

## What changed
- **Weather bands** (`src/render/overlays.ts`, `band()`): the white "picket fence" bars on wind tiles
  and the faint rain stripes are gone. Every rain/gust/frost band tile gets the same soft wash
  (alpha 0.13, matte, never blooms), plus one sign of its weather:
  - Rain: two small ripples (`ripple`, a new thin ring mesh) that spread and fade at offset
    spots, so they are never concentric like a target, with falling drops on empty tiles.
  - Wind: a soft arrow along the push, with two streaks sliding with it.
  - Frost: a matte rime flake.
  Tiles with a unit on them are dimmed to 0.3, so the band never fights a unit, a threat (orange/red)
  or a gold target. Squall keeps its charge hatch and bolt. Reduced motion freezes the slide and
  ripple phases.
- **Chasms** (`src/render/terrain.ts`, `chasm()`): these used to draw nothing, so the teal sea showed
  through and read as water. Now each chasm has a near-black floor at the sea base and two dark veils
  that let the upper cliff walls show and fade into black. Each land or ice neighbour also gets a thin
  pale lip along the edge.
- **Drowned separation**: the keyline is now cool (`#93c4c6`, was warm `#8f8a76`) and 2 px (was
  1.5) in `src/render/units/xray.ts`. Under each size-1, non-boss Drowned (`plates()`) there is a dark
  base plate with a cool rim disc, drawn as two flat discs in one batch. Bosses keep their violet 3 px
  outline and no plate. Heroes are unchanged.

## For other lanes
- fx8: a fall into a chasm now ends on a black floor at `BASE_Y`. A splash at `SEA_Y` is hidden under
  it. A dust puff at the lip, or a fade, would match the void better.
- Tests: the selection-ring test (`overlays.test.ts`) picks out picks as `ring`+`mark`. That is why
  the weather and plate marks use `ripple` and discs, not `ring`.

## Evidence
- Shots: `docs/research/shots-vibe8/board8/` (`before-*` and after, at 390x844 and 844x390;
  rain, gust, frost, squall, chasm (the-cut), needles (many chasms), boss (mill-dam)).
  Regenerate with `SW_URL=... node scripts/repro/board8-shots.mjs`.
- Frame times, headed, 390x844 at dpr 2 (`scripts/repro/board8-perf.mjs`): p95 18.3–18.7 ms in
  every weather and on the chasm board, the same as before (18.2–18.6). The host was loaded, so a
  few runs showed isolated spikes.
