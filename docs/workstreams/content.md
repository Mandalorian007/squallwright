# content (wave 1) · Branch: ws/content · Base: main d3adc6a · Port: none
Owns: `src/content/**`.
Contracts: C6 (the `Content` types in `src/rules/types.ts`; propose changes under Requests). Decisions: D-011.
**Why:** the design says maps, enemies, abilities and the Almanac deck are data, and Reedwater is the prototype region.

**Goal:** all the game data for M1 and M2's Reedwater, as JSON in `src/content/data/` with a typed loader (`src/content/index.ts` exporting `loadContent(): Content`) that validates every file and fails loudly.

**Items**
1. **Units:** the 3 wrights (Wren, Osric and Hesper) and the 6 Drowned, with every number from `docs/rules.md` (R-11 and others).
2. **Abilities and upgrades:** every ability and upgrade in rules.md, with player-facing copy in the design's voice (plain, short, sentence case).
3. **The Reedwater region:** 5 battle maps on the 8×8 board plus the Maelstrom boss map, the region deck (P-20), the enemy pool, and spawn tables per battle.
   - Each map teaches something, in the spirit of "Every rule has a reason": water channels for chains, a chasm edge, houses worth protecting, rock to bump into.
   - Battle 1 must teach the Bolt and the push without any text.
4. **Situation maps:** the nine situation boards are fixtures in rules, so you don't need to copy them. Do add a `sandbox` map that has every tile type.
5. **Validator:**
   - IDs are unique and every reference resolves.
   - Maps are 8×8 with the legal tile codes, have between 2 and 5 houses, and every spawn tile is legal.
   - Abilities reference real targets.
   - Write a test for every rule, including failure cases.
6. **Map stats:** a test that prints, for each map, its counts of houses, water, chasm and rock. Use it to keep the maps distinct from each other.

**Done when:** `pnpm check` and `pnpm build` pass, the loader validates everything, and everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash, test counts and a one-line description of what each map teaches.

## Log
