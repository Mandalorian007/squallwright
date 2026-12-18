# boss5: bosses read as bosses (polish wave 5, critic4 #17)

Owned: `src/render/units/**` and its tests.

## Problem
On a phone (a tile is ~47 px at 390, 43.5 at 360) the Dredger was a small brown box with a "12" tag, much like the rocks. The Choir singers looked like any other Drowned. The Anchor and the Maelstrom read by size but had no boss mark. overlay5 could not scale the Dredger: `kinds.test.ts` holds every size-1 unit to a 0.55 footprint and every wright 0.2 taller than every Drowned. Its overlay kerb did not render.

## Done
- **Boss frame.** Every boss kind (`BOSS_KINDS`: dredger, anchor, singer, maelstrom, engine) stands in a glowing violet square frame on its own tiles: half 0.5 for size 1, 0.97 for 2×2. A 4-sided torus, yawed 45°, at feet + 0.03. It breathes gently, holds steady under reduced motion, dims with `setDim`, fades as the boss dies and goes away on a fall. The Dredger's hull hid a round ring; the square's corners stand clear of the model. The frame stays on the boss's own tiles and never reaches a neighbour's model. One draw.
- **Boss keyline.** The x-ray module has a third mode, `boss`: a 3 px violet rim (`BOSSLINE_PX`, `BOSSLINE_HEX`) in place of the 1.5 px bone Drowned keyline. It is matte, never emissive, and uses the same depth trick, so it only shows on a boss standing in the open. Four draws per boss kind on the board.
- **Bigger size-1 bosses.** Dredger 1.32 → 1.5 (h 0.97), singer 1.25 → 1.42 (h 0.94). The Dredger is now the tallest Drowned.
- **Colour.** `UNIT_HEX.boss = #a259ff`. No tile, threat, highlight or hero uses violet, and it contrasts with the green grass.

## Documented test exceptions (kinds.test.ts)
- Footprint: a size-1 boss may reach `BOSS_HALF` = 0.62 (other size-1 units: 0.55). The Dredger's bow reaches 0.61. A neighbour's model keeps 0.45 back from the shared tile line, so the two never touch.
- Height: wrights must stand 0.2 taller than every non-boss Drowned, as before, and at least 0.05 taller than every boss. Osric (1.11) is still over the Dredger (0.97).
- The singer's pool sits 0.041 into the ground at its boss scale, so bosses get minY ≥ -0.05.
- "Dredger tallest small Drowned; Anchor taller still" became: the size-1 bosses are taller (+0.1) and wider than every small minion, and the Dredger is the tallest Drowned.
- xray.test: the boss keyline is the boss violet, differs from the bone keyline, and is ≥ 3 px.

## Shots (`docs/research/shots-polish5/boss5/`, `?scene=maps&map=<id>&hand=1`, intros seen)
`before|after` × `360|390` × `mill-dam` (Dredger), `blowhole` (Anchor), `still-pool` (Choir), `the-eye` (Maelstrom).

## Gate
`pnpm typecheck`, boundaries, public, vitest 1060/1060 pass. biome on src/tests: clean (`pnpm lint` still fails on main's scripts/repro and two pre-existing src warnings, not touched here). `pnpm build` passes. e2e units4 + boss-turn: 7/7 pass.

## Gaps
- The HP tag sits on the Dredger's mast and crown, so its tallest part is hidden. The tag position belongs to the HUD/overlays lane.
- The Dredger is still mostly dark iron and rust. The violet frame and edge name it, but at a glance it reads as a marked unit, not a huge monster. A bigger change would need a model redesign (a taller gantry, a brighter crown), and a taller model would clash with the HP tag.
- The frame is violet; the critic and intro card don't mention it. If the owner wants it explained, the intro card could say "Bosses glow violet" (intro-card lane).
