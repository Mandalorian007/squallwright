# board4c: move range and the water light spot

Follow-up to board4b (see `board4.md`, "board4b"), from the PM's review of its shots.

## 1. Move range was too faint

**Cause:** the reach fill was slate at 0.5 alpha, lit by the scene. On dark moss under the night
light, slate is nearly the board's own value, so it vanished. The bone hairline (0.2 alpha,
`thinFrame`) was too thin to carry it alone at phone size.

**Fix (src/render/overlays.ts, `selection()` and `C.reach*`):**
- A bone wash (`C.reachFill`, bone 0.3, self-lit through `quiet()`, scale 0.86).
- A whole bone frame (`frame` mesh, the thick one, bone 0.85, self-lit, scale 0.84).
- A dark keyline under it (`C.reachKey`, outline colour 0.8, unlit, scale 0.9), so the edge stays
  crisp over the pale striped rain band.
- Inset, so each tile reads as its own lit square, not one merged flood.
- Everything stays self-lit far under bloom: no halo, nothing new glows.

**Move against skill:** move is a filled bone square with a whole frame. Skill is charge corner
brackets with no fill. They are never drawn together (aiming hides the reach). In the shots they
can't be confused.

## 2. Light spot on a water tile

**Cause:** the house lamp's specular on the glossy water top, beside the house (seen in portrait
on seed 1, the water tile under the upper house).

**Fix (src/render/terrain.ts):** water tiles and the sea are drawn on `WATER_LAYER` (4). The lamps
light layer 1 only, so they skip the water. The moon and fx lights (lightning) still light it.
The lamp's radius and height are unchanged, so the houses' windows and the light they cast on the
ground are as before.

## Shots (git-ignored), docs/design/screens/local/board4c/

Headed, through the e2e lock. `before-*` is 38f803e; `after-*` is this branch.
- `rain-s1` (rain) and `squall-s7` (squall), at 844×390 and 390×844.
- Each in three states: `1-osric` (selected), `2-gust` (Gust armed), `3-cancel`.
- Extra: `after-rain-s5` and `after-rain-s8` at 844×390, where the reach meets the rain band.

What they show:
- `before`: the reach tiles are invisible. `after`: they read at a glance in every shot, rain and
  squall, both orientations, and over the rain band's stripes (s8).
- Gust armed shows only charge brackets, with no fill.
- The bright spot on the water in `before-rain-s1-390x844-*` is gone in `after`.

Seen but not chased: a dim olive blob floats above the board's far corner (top of the portrait
shots, in `before` too). It is not on water and not a lamp spot.

## Verified

- `pnpm check`: 77 files, 800 tests. `pnpm build` and check-dist pass.
- E2E under the lock: board, battle and a11y specs, 29 passed.

## Requests

- **hud4 (src/ui/howto.ts):** card 3 draws the move tiles as "slate with a quiet bone hairline".
  They are now a bone wash with a full bone frame on a dark keyline. Update the art to match.

## Decision text (for the PM)

> Overlay layers (board4c): move range is an unlit bone wash with a whole bone frame on a dark
> keyline, inset per tile (it replaces "unlit slate fill with a bone hairline"). Water and sea sit
> on light layer 4 (`WATER_LAYER`), which the house lamps don't light, so no lamp specular lies
> on the water.
