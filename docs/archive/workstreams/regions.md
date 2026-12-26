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

### What landed (branch ws/regions)
- Two regions appended to `src/content/data/regions.json`: `gale-cliffs` (The Gale Cliffs) and `rime-fens` (The Rime Fens). Each is free order, 2 battles from a pool of 5, a boss map, the R-9.6 deck and its own enemy pool. Gale Cliffs: beetle 4, spitter 2, shellback 2. Rime Fens: beetle 3, siphon 2, tidecaller 2, spitter 1.
- 12 maps in `src/content/data/maps/gale-cliffs/` and `src/content/data/maps/rime-fens/`, only existing units and weather kinds.
- `src/content/regions.test.ts`: the region entries (pool, boss, deck), the 9-Drowned cap, distinct layouts, and one terrain invariant per map for the idea its blurb promises (a push from here ends in a fall, the ring is ice, and so on).
- `src/scenes/dev/maps.ts`: `?scene=maps&map=<id>[&seed=n]` opens any map as a real battle (the battle scene with the bot playing, so it never touches the save).
- `scripts/balance.ts`: the filter also takes region ids (`pnpm balance -- 300 gale-cliffs`). A one-line change.
- `src/content/index.ts`: 12 static imports and 12 `rawContent()` entries for the new maps. That file belongs to content, but it has no glob, so the maps can't load without it. See Requests.

### The maps
Gale Cliffs (wind, pushes, cliffs, edges):
| Map | Idea |
|---|---|
| sea-wall | The east side is cliff and two houses stand on its edge. Push the Drowned east, but don't stand on the edge in an east wind. |
| the-stair | A gorge crossed by two one-tile stairs. Anything pushed sideways on a stair falls. |
| windbreak | A stone wall with two gaps. Throw the Drowned into the stones; shellbacks shrug off bumps, so freeze them in the gap. |
| needles | Lone holes all over the board. Almost any push near one is a kill, yours included. |
| the-light | The lighthouse is reached only by a one-tile neck with cliff either side. |
| blowhole (boss) | The Maelstrom on a windy headland with cliffs at the edges. The wind feeds it the Drowned and the wrights alike. |

Rime Fens (frost, ice slides, freezing):
| Map | Idea |
|---|---|
| lantern-mere | Houses on isles in open water. A bolt hits everyone wading; frost locks them in place. |
| ice-road | Two ice lanes, each with a rock at one end and the cliff at the other. One tile of push skates a Drowned to a bump or a fall. |
| floodmeadow | Dry ground and two Tidecallers. Their floods grow your chains until frost turns them to ice. |
| reed-maze | Three channels cut by ice plugs. A bolt runs only to the next plug, and Rime makes new plugs. |
| black-ice | An ice sheet around a hole. A push toward the middle skates a Drowned in from three tiles out. |
| still-pool (boss) | The Maelstrom in a ring of ice. Push the Drowned onto the ice and they skate into its mouth. |

### How to see it
- `NODE_ENV=development pnpm exec vite --port <port> --strictPort`, then open `/?scene=maps&map=black-ice&seed=3`.
- 844×390 screenshots of all 12 (at the start, and about 4 s in): `docs/design/screens/local/regions/<map>-a.png` and `-b.png`. They are gitignored and local only.
- `pnpm balance -- 300 gale-cliffs rime-fens` (battles, plus run lines for those regions).

### Balance, first pass (superseded by D-022 below; kept for the record)
| Map | Bot wins | Glass lost | Est. min |
|---|---|---|---|
| sea-wall | 66% | 5.0 | 2.8 |
| the-stair | 65% | 4.7 | 2.9 |
| windbreak | 61% | 5.4 | 2.9 |
| needles | 64% | 5.3 | 2.9 |
| the-light | 64% | 5.2 | 2.8 |
| **Gale Cliffs battles** | **64%** | 5.1 | 2.9 |
| lantern-mere | 60% | 5.2 | 2.9 |
| ice-road | 63% | 5.1 | 2.9 |
| floodmeadow | 62% | 5.5 | 3.0 |
| reed-maze | 66% | 5.1 | 3.1 |
| black-ice | 60% | 5.3 | 3.1 |
| **Rime Fens battles** | **62%** | 5.2 | 3.0 |
| blowhole (boss) | 50% | 5.0 | 6.7 |
| still-pool (boss) | 50% | 5.0 | 13.0 |

Reference on the same run: Reedwater battles (reedbeds, sluice, the-cut, weir) average 66%, 5.1 glass; the-eye 53%, 5.2 glass, 10.6 min.

**Bosses without the bot's boss freeze.** `pnpm balance` boss lengths are inflated because the bot Rimes the Maelstrom. A scratch run that drops Rime on size-2 units (standing in for rules-core's fix) gives, at 300 seeds: blowhole 50%, 11.3 turns, 4.9 min; still-pool 50%, 15.4 turns, 6.3 min; the-eye 45%, 18.8 turns, 7.0 min. Re-measure once the fix lands. still-pool may then need one fewer spawn to sit inside 6 min.

**Targets.**
- Win rate: every regular map is within 60–70%.
- Difficulty: Reedwater 66% > Gale Cliffs 64% > Rime Fens 62%. The slope is gentle on purpose, because these bot numbers already sit at the floor of the band.
- Length: every battle is under 3.1 min. Bosses are within 6 min only without the freeze (blowhole 4.9, still-pool 6.3).
- Glass: **not met**. Every map, Reedwater included, loses about 5 glass on average and 3.3–4.6 in wins. The bot's glass loss and its win rate move together: a map tuned to 3 glass lost wins 85–95% (black-ice's first draft lost 3.0 glass and won 95%). The 3-glass target and the 60–70% target can't both be met with this bot. I tuned to win rate and the difficulty curve. See Requests.

### Boss proposals
**1. The Anchor (Gale Cliffs).** A drowned ship's anchor dragged by the Drowned, size 2, braced (gusts don't move it).
- Mechanic: each Drowned turn it drags itself 1 tile toward the cliff edge on its chain line, and every unit and house in the 2×4 band it sweeps is bumped (1 damage) and pushed ahead of it. It is broken by pushing Drowned or wrights into its chain tiles (a fixed line of tiles from the anchor to the cliff, drawn on the board), with 1 damage per bump. At 0 it surfaces as the Engine, as the Maelstrom does.
- Telegraph: the chain line is always drawn. Each Drowned turn, the band it will sweep is marked with signal arrows, and the end tile of every push it causes is marked, the same as a gust preview.
- Phases: 1) it drags 1 tile a turn; 2) at half HP it drags 2 tiles, and its chain swings to a new line, shown a turn early; 3) the Engine.
- Truthful: everything it does is a push along a fixed, drawn line, resolved by the existing push rules (R-6). The preview runs the same code. It never moves off its marked line.

**2. The Choir (Rime Fens).** Three Tidecallers fused under the ice, size 2, standing in water.
- Mechanic: each turn it sings one 2×2 frost or flood (alternating, shown on the Almanac line under the boss), turning water to ice or ground to water. Bolts chain into it only through water, so the player must keep a wet path open. Ice next to it shields it: each adjacent ice tile is 1 armor.
- Telegraph: its next song tile is marked a turn ahead, rime blue for frost and signal for a flood. Its armor count shows on its HP bar.
- Phases: 1) one song a turn; 2) at half HP two songs, the second shown when the first resolves; 3) the Engine on the ice.
- Truthful: songs use the existing Frost and flood resolution (R-7, the Tidecaller ability), and armor is a pure count of tiles on the board. Nothing hidden or random, and the next song is already on the board when you commit.

### Verified vs assumed
- Verified: `pnpm check` (346 tests) and `pnpm build`; all 12 maps load in `?scene=maps` and play under the bot with no page errors; the balance numbers above.
- Verified cold from the screenshots: the gorge, holes, ice ring, black-ice hole and reed channels all read on the placeholder board.
- Seen in the screenshots, not mine to fix: the TELEGRAPH and "Drowned act" banners cover the board's north corner at 844×390 (the beetle at black-ice (3,0) is hidden), and the Maelstrom draws as a 1-tile token. Both are battle/HUD/render work.
- Assumed: region blurbs show somewhere once a region field exists (see Requests); the nofreeze figures stand in for rules-core's fix.

### Requests (PM)
1. **RegionDef `blurb`.** The brief asks for a region blurb, but `RegionDef` (types.ts) and the validator reject unknown keys, so it is not in regions.json. Proposed: an optional `blurb` field (copy rules). Text ready to drop in:
   - Gale Cliffs: "The wind never stops on the cliffs. Push the Drowned off the edge before it pushes you."
   - Rime Fens: "The fens are freezing over. Ice carries whatever is pushed onto it, and frost holds whoever stays."
2. **`src/content/index.ts`.** I added the 12 imports and entries by hand (content lane file). Either acknowledge it, or have content switch to `import.meta.glob('./data/maps/**/*.json', { eager: true })` so new maps need no edit.
3. **Glass target vs win target.** See Balance. Either restate the glass target for this bot (about 5 per battle, 4 in wins) or let glass mending (D-020) close the gap, then re-run `pnpm balance -- 300 gale-cliffs rime-fens`.
4. **Real region bosses.** blowhole and still-pool are Maelstrom stand-ins. The proposals above need `units.json` entries and rules work (M3).
5. **Boss length.** Re-measure blowhole and still-pool after rules-core's boss-freeze fix.

### D-022 retune (main 0b47ebd merged: glass mending, the bot's boss fix, run-level targets)
The targets are now run-level: at most 3 glass lost per regular battle, at least a third of battles losing 2 or more, difficulty rising by region, and the bot winning 45-65% of full runs. My first-pass maps lost about 5 glass a battle, so every map was cut back to Reedwater's new scale. Every battle now starts with 2 Drowned and spawns 0-2 more: 2-4 Drowned a battle, as on Reedwater. blowhole is the Maelstrom alone with one spawn on turn 3. still-pool is the Maelstrom and a beetle, with one spawn on turn 5. No terrain changed, and every map keeps the unit its idea depends on: the shellback on windbreak, the Tidecallers on floodmeadow, the siphons on lantern-mere, reed-maze and black-ice.

`scripts/balance.ts` (merged with main's full-run section):
- the region-id filter, and a "Lost 2+" column (share of battles that lost 2 or more glass);
- run lines for every region: "in order" (the whole pool and then the boss, one region alone), "as played" (the region's 2 battles from its pool and then the boss, the real flow);
- "Every region, Reedwater last": the real run flow over all three regions, with the bot choosing the order of the free ones. Reedwater has to go last because the-eye is `final` and ends the run (see Requests);
- a region line counts as won when its region is done (`regionsDone`), not only at `stage: 'won'`. Before that fix, non-final regions always read 0%.

**Battles (300 seeds, `pnpm balance -- 300`, ws/regions on 0b47ebd)**
| Map | Bot wins | Glass lost | Lost 2+ | Est. min |
|---|---|---|---|---|
| sea-wall | 100% | 1.8 | 48% | 2.7 |
| the-stair | 100% | 2.4 | 67% | 2.5 |
| windbreak | 100% | 1.8 | 60% | 2.7 |
| needles | 100% | 1.6 | 45% | 2.7 |
| the-light | 99% | 1.8 | 46% | 2.6 |
| **Gale Cliffs battles** | 100% | **1.9** | **53%** | 2.6 |
| blowhole (boss) | 85% | 1.9 | 45% | 7.5 mean, 3.9 median |
| lantern-mere | 100% | 2.1 | 61% | 2.7 |
| ice-road | 99% | 2.0 | 57% | 2.7 |
| floodmeadow | 99% | 2.3 | 66% | 2.8 |
| reed-maze | 99% | 2.0 | 57% | 2.9 |
| black-ice | 100% | 2.2 | 65% | 2.8 |
| **Rime Fens battles** | 99% | **2.1** | **61%** | 2.8 |
| still-pool (boss) | 80% | 2.6 | 59% | 7.2 mean, 4.5 median |
| *Reedwater battles (reference)* | 100% | 1.25 | 37% | 2.6 |
| *the-eye (reference)* | 71% | 2.5 | 41% | 4.5 |

**Runs (300 seeds)**
| Run | Battles | Runs won | Glass at end |
|---|---|---|---|
| Reedwater as played | 3 | 63% | 4.0 |
| Gale Cliffs as played | 3 | 74% | 4.2 |
| Rime Fens as played | 3 | 64% | 3.4 |
| Gale Cliffs in order (all 5 + boss) | 6 | 50% | 2.6 |
| Rime Fens in order (all 5 + boss) | 6 | 33% | 1.5 |
| Every region, Reedwater last | 9 | **24%** | 1.6 |

**Against the targets**
- Glass per battle: met. Reedwater loses 1.25, Gale Cliffs 1.9 and Rime Fens 2.1, all under 3.
- Battles losing 2 or more glass: met. 37%, then 53%, then 61%.
- Rising difficulty: met per battle (1.25 < 1.9 < 2.1 glass) and for bosses (blowhole 85% > still-pool 80%). It is not met per region "as played", because Reedwater carries the-eye, the final.
- Full run: **24%, below 45-65%.**
  - Where runs die: 60 runs at the first boss, 49 at the second, 37 at the-eye, and few in regular battles. That matches "lost runs end at a boss or late".
  - Each boss ends 15-35% of the runs that reach it. Three bosses in a row cap the run near 0.8 × 0.75 × 0.7 ≈ 40% even before glass runs low. Raising it further means near-free bosses: with the Maelstrom alone, blowhole and still-pool are 96-97% wins at 0-0.4 glass, and the run reads 42%, with no bite left.
  - The run-stage bot is provisional (the bot lane's work: `mendGlass` when low, upgrade picks), so I stopped here rather than hollow out the bosses. Re-run `pnpm balance -- 100` after that lands. If it is still low, the next lever is a lighter boss spawn (still-pool's turn-5 beetle, blowhole's turn-3 spawn), not the battles.
- Boss length: the medians are 3.9 and 4.5 min. The means (7.2-7.5) come from a tail of long Maelstrom fights.

### Requests (D-022 additions)
6. **Region order and the final.** the-eye is `kind: final` inside a free-order Reedwater, so a real run that picks Reedwater first ends after 3 battles. A full run can't be measured honestly until the Bay (or a `last` region) holds the final, or Reedwater becomes `order: 'last'`, or the-eye becomes a `boss`. My stand-in line forces Reedwater last.
7. **Bot lane:** once run-stage choices land, re-run the full-run line. The region tuning above assumes a better run bot will raise it.
8. A lint warning on main (`src/game/controller/bot.ts:86`, useOptionalChain) isn't mine. `pnpm check` still passes.
