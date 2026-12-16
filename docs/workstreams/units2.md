# Workstream: units2 (region boss models)

## Brief

You are the units2 lane of Squallwright, a phone-first iso weather-tactics game on the Thunderclap WebGPU engine, with procedural art only and no asset files.

- Worktree: `.claude/worktrees/units2`, branch ws/units2, off main at a3ff7d1.
- Follow docs/workstreams/_common.md. Dev port: 5436.

Read first:
- docs/design.md: silhouettes, palette, the three-lights law. The Drowned glow only in signal; rime blue means cold.
- docs/workstreams/bosses.md: the boss specs.
- DECISIONS D-026.
- docs/workstreams/board2.md: how the Maelstrom and Engine models were built.
- src/render/units/**.

Save this brief as the top of a new docs/workstreams/units2.md, with your Log below it.

**Goal:** give the three new region bosses real models. Today they fall back to the stand-in shape. Each must read at phone scale (844×390), at least as big as the Maelstrom's footprint rule where its size allows (the unit test needs bosses wider than 1.8 and taller than any small Drowned, for size 2). Each must be distinct in silhouette from everything else.

1. **The Dredger** (mill-dam): size 1, conductive, digs channels. A drowned dredging machine or creature, with a bucket-chain or scoop and a dripping hull. It is the only size-1 boss, so it must still read as a boss: taller, with a crown or mast.
2. **The Anchor** (blowhole): size 2, braced, never moves, drags with a chain. A Shellback grown huge, with a barnacled shell and a ship's anchor or chain. Its chain lane is drawn by overlays, which a board3 lane owns, but give the model an anchor point the chain can leave from. Export where it is.
3. **The Choir singer** (still-pool): three of them stand in water, linked. Tall, thin, hooded tidecallers in a family resemblance to the existing Tidecaller, with mouths open toward the sky. They may want a slight shared sway, cut under reduced motion via `motionScale` / `onReducedMotion` in src/game/a11y.

Give each an idle animation, a hurt reaction and the existing pose hooks (attack or act). Add a "wounded" visual: at half HP or below, a crack, a lean, or dimmer signal.

**Rules**
- Owns: src/render/units/** and src/scenes/dev/units.ts (add the three to the dev gallery).
- A board3 lane owns the rest of src/render (overlays, camera, terrain). Coordinate only through Requests in your doc, and don't edit their files.
- No per-frame allocations: indexed loops, scratch objects.

**Verify**
- Take headed screenshots in `?scene=maps&map=mill-dam`, `map=blowhole` and `map=still-pool` at 844×390 and 390×844, plus the units dev gallery, and read them cold.
- Check GPU p50.

**Gate:** `pnpm check`, `pnpm build`, and the board and battle e2e under the lock. Commit on ws/units2 only, never touch main. Merge main before you hand back, then hand back a concise report.

---

## Log

### 2026-12-15: the three region bosses get real models

**What landed** (all in `src/render/units/`, plus the dev gallery):
- `bosses.ts` (new): build and animate functions for the Dredger, the Anchor and the Choir singer.
  - **Dredger** (size 1, scale 1.18, h 0.85): a barge hull with a bucket ladder and toothed scoop at the bow, a gantry mast with rope stays, and a bone crown with one eye on top. It is the tallest small Drowned. Act: hoist the ladder, then drive it down (the dig). Drips and crab legs.
  - **Anchor** (size 2, w 1.93, h 0.89, the tallest Drowned): a huge barnacled Shellback. The shell is a low dome under an upturned wreck keel, ringed with rust strakes and wreck plates. Its head is wide and low with four eyes. There are **two** ship's anchors, one at the bow-left and one at the stern-right (point mirrors), and each is chained over the shell to the keel. Act: both anchors are thrown up and out, fore and aft, then hauled home.
  - **Choir singer** (size 1, h 0.83): tall, thin and hooded, in a frosted tide puddle. The hood is tipped back, and the mouth is an open ring with an eye-glow throat facing the sky. The Choir shares one sway, taken from a shared clock, so the three move in step. Under reduced motion (`motionScale` / `onReducedMotion`) the sway is 0. Act: the hood goes back, the arms open and the puddle spreads.
  - **Wounded** (all three, eased 0..1): the unit leans or sags, the eye glow dims and falters, and a crack joint grows out of the shell (outline-colour bars).
- `pose.ts`: `AnimIn` gains `wounded` (0..1), `world` (the shared clock, held while frozen) and `motion` (0 under reduced motion).
- `kinds.ts`: the new kinds are `dredger | anchor | singer`, with `REGION_BOSS_KINDS`, `isBigKind(kind)` and `BIG_KINDS` now including `anchor`. `KindSpec.chains` holds the chain points (fore, aft).
- `drowned.ts`: `barnacles(...)` is exported and takes a `scale`.
- `index.ts` (the UnitModels contract adds):
  - `setStatus(id, { frozen?, mired?, charge?, wounded? })`, where `wounded` means hp × 2 ≤ maxHp.
  - `chainPoint(id, out: number[3], end: 'fore' | 'aft' = 'fore'): boolean` gives the world position of the posed anchor ring.
  - `chainPointToward(id, dx, dz, out): boolean` picks the chain end that leads toward the world direction (dx, dz).
  - New exports: `ANCHOR_CHAIN_POINTS: { fore, aft }` (model space, before `UNIT_SCALE`, facing +z), plus `ANCHOR_CHAIN_POINT` (= fore), `REGION_BOSS_KINDS`, `isBigKind` and `UNIT_SCALE`.
  - The pose list adds `'wounded'`.
  - Hit box, frozen shell and mire size use `isBigKind`.
- `src/scenes/dev/units.ts`: the gallery shows all 12 kinds plus two extra singers, so the whole Choir sways together. A **Wounded** button toggles the wounded look. Big kinds are framed by `isBigKind`.

**Route:** `?scene=units` (`&close=anchor|dredger|singer`, `&pose=wounded`, `&sil=1`). The bosses also appear in `?scene=maps&map=mill-dam|blowhole|still-pool`.

**Verified:**
- Unit tests: footprints, heights, triangles (Anchor 2.9k, below the 3k cap), glow-only-eye, the new boss laws, reduced-motion sway, and the two chain points (fore at +z, aft at −z, inside the footprint).
- `pnpm check` (618 tests) and `pnpm build`, both after merging main (with bosstune).
- Board and battle e2e under the lock: 22 passed.
- Headed screenshots, read cold: the gallery (plus `close=`, `pose=wounded`, `sil=1`) and the three boss maps at 844×390 and 390×844, saved in `docs/design/screens/local/units2/`.
- Perf, `units` scene, 844×390 at 1×: p95 18.6 ms, GPU 4.06 ms; passes.
  - Update allocation is about 15.8 KB/frame, against about 14 KB before (perf.md). The gallery now has 5 more units, and no new allocating code was added in `step` or `render`.

**Assumed:** the board places 2 × 2 units at the footprint centre and turns their facing toward the telegraphed line, so fore and aft lie along the line.

**Requests (board3):**
1. Pass `wounded: u.hp * 2 <= u.maxHp` in `units.setStatus`.
2. For the Anchor's two-way drag lanes, start each lane at `units.chainPointToward(id, dx, dz, out)`, where (dx, dz) is that lane's world direction. You can also use `chainPoint(id, out, 'fore' | 'aft')` directly.
3. Face the Anchor along its throw line, so the bow anchor sits on one side and the stern anchor on the other.

**Open issues:**
- At phone scale on the maps, the singers are small and slim. They read as hooded figures in rings, but they are the least prominent boss.
- The Anchor's two anchors sit on a diagonal: the bow anchor at the bow-left, the stern anchor at the stern-right. If board3 wants lanes to start on the unit's centre line, use the footprint edge midpoints instead of the rings.

**Proposed decisions:** none. Nothing that glows is new: Signal eyes only. Rime blue is used on the singer's frost shards, which fits the Rime Fens frost song.

### 2026-12-15 (later): boss silhouettes at phone size (critic2 C8 / P1-F)

- **Dredger:** scale 1.18 → 1.32, with the mast and crown lowered so its height stays 0.85. It now fills its tile (0.95 × 1.0, against the Shellback's 1.05). The crown eye is bigger. The flat silhouette is a box barge with a mast and yard, a spiked crown and a bucket ladder; no other Drowned has a mast.
- **Choir singer:** its arms are raised to the sky in a V, with bone fingers. The silhouette is a thin hooded spike with a V over a ring of water, unlike any dome. Scale stays 1.25 (h 0.83), because the Dredger must stay the tallest small Drowned.
- **Anchor:** unchanged. It is a 2 × 2 dome with an anchor on each side.
- Verified:
  - Silhouette view (`?scene=units&sil=1`): all three bosses differ from each other and from the beetle, spitter and Shellback domes.
  - `mill-dam` and `still-pool` at 844×390: the singers' raised arms read at phone size.
  - Screenshots `docs/design/screens/local/units2/v2-*.png`.
- Open: on mill-dam the bot's deploy puts Wren in front of the Dredger, so it is partly hidden there (C10, occlusion, belongs to board).
