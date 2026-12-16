# Workstream: units2 (region boss models)

## Brief

You are the units2 lane of Stormwright, a phone-first iso weather-tactics game on the Thunderclap WebGPU engine, with procedural art only and no asset files.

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
