# regions (wave 2) · Branch: ws/regions · Base: main 3992704
Owns: `src/content/data/maps/gale-cliffs/**`, `src/content/data/maps/rime-fens/**`, the new region entries in `src/content/data/regions.json` (append only; the reedwater entry is untouched), content tests for the new maps, and this doc.
Decisions: D-013, D-014, D-015, D-019, D-020.

**Goal.** Author regions 2 and 3, Gale Cliffs and Rime Fens (the RegionId comment in `src/rules/types.ts` names them), using only the existing units and weather kinds, so the run in D-013 has real content.

**Per region:**
- An entry in `src/content/data/regions.json`, with name, blurb, enemyPool, deck and mapPool.
- At least 5 regular maps and 1 boss map in a new directory `src/content/data/maps/<region>/`. Follow the Reedwater map format and the content validator.
- Each map needs a distinct tactical idea, written in its blurb in plain words, and must exploit the region's weather identity: Gale Cliffs is about gusts, pushes, cliffs and edges; Rime Fens is about frost, ice slides and freezing.

**Boss maps.** Until M3 bosses exist, the boss map uses the-eye's boss (the Maelstrom) on new terrain, or a stronger encounter made from existing units. D-013 says a lane proposes the bosses: write two boss proposals (mechanic, telegraph, phases, why the board stays truthful) in this doc under "Boss proposals" for the PM.

**Balance.**
- Use `pnpm balance` (scripts/balance.ts). If it needs a flag to run these maps, add one only if scripts/balance.ts is trivially extendable. Otherwise write a Request and run it from a local scratch script (not committed).
- Targets: bot win rate about 60–70% per map, at most 3 glass lost per regular battle on average, and an estimated battle length of 5 minutes or less (6 or less for a boss). Difficulty rises from Reedwater to Gale Cliffs to Rime Fens.
- rules-core is concurrently adding glass mending (D-020) and fixing the bot's boss freeze. Numbers may shift after that merges; they are reported as of this branch.

**Do NOT edit:** Reedwater maps or `units.json` (rules-core is tuning those); rules; scripts other than as noted above.

**Check:** every map loads in a dev map viewer (a `?scene=` that takes a map id, if one exists); screenshots at 844×390, read cold.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/regions only; never touch main.

## Log
