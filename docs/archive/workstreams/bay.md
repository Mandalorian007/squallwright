# Bay lane

You are the bay lane of Squallwright, a phone-first turn-based iso weather-tactics game. Its rules are pure and deterministic in src/rules, and its content is JSON in src/content/data.

- Worktree: .claude/worktrees/bay
- Branch: ws/bay, fresh off main at 841774c
- Follow docs/workstreams/_common.md. Dev port 5427.

Read first:
- docs/DECISIONS.md, especially D-022 and D-024
- docs/rules.md R-14
- docs/workstreams/regions.md, the previous lane's Log, which has map tables, balance and tuning notes
- src/content/data/regions.json and the maps under src/content/data/maps/
- src/content/validate.ts and src/content/index.ts
- docs/workstreams/run-flow.md, its Requests section

Save this brief as the top of a new docs/workstreams/bay.md, with the Log below it.

Goal: make the real run route match R-14.1 and D-024.

1. **Drowned Bay region.** Add `drowned-bay` with `order: 'last'`, 0 battles and `bossMap: 'the-eye'`; the-eye keeps kind `final`. Give it a deck and an enemy pool that fit the final.
2. **Reedwater boss.** Reedwater gets a new boss map, kind `boss`, built around the Maelstrom and using only existing units and weather. It should be lighter than the-eye. Give it its own idea.
3. **Blurbs.**
   - Add the optional `blurb` to all four regions. The previous lane's doc has text for Gale Cliffs and Rime Fens; write Reedwater's and the Bay's.
   - Make validate.ts accept `blurb?: string`. RegionDef already has it on main.
4. **Region text.** Per run-flow's request, add the boss name and map position for each region to `text.regions[id]`. Then have src/scenes/run/copy.ts read them, keeping its own values only as a fallback.
   - Check the text schema in src/content, and copy.ts's current values.
   - Plain words, sentence case, and the world's nouns from docs/design.md.
5. **Balance (D-022).**
   - Use `pnpm balance -- 100` and the full-run lines; fix scripts/balance.ts's "Reedwater last" stand-in now that the Bay exists.
   - Targets: each regular battle loses at most 3 glass on average, and at least a third of battles lose 2 or more. Difficulty rises from Reedwater to Gale Cliffs to Rime Fens. The full run, over the real route, lands at 45–65% wins.
   - If the full run is low, lighten the region bosses' spawns first.
   - A bot lane (ws/bot) is concurrently improving the bot's run-stage choices and editing scripts/balance.ts. Keep your balance.ts edits minimal, and say in your log which numbers are provisional.
6. **Tests.** Extend src/content/regions.test.ts: the Bay is last, every free region is reachable, and a full run through the rules reaches `won` with the bot for some seed.

Owns:
- src/content/data/** and src/content/index.ts
- src/content/validate.ts, for the blurb only
- src/content/regions.test.ts
- src/scenes/run/copy.ts
- your doc

Do not edit rules or types.

Gate: `pnpm check` and `pnpm build`. Commit on ws/bay only, and never touch main. Hand back a concise report with the tables.

## Log

### 2026-12-15 · Hand-back

**What landed** (branch `ws/bay`)
- `src/content/data/regions.json`:
  - New `drowned-bay` region: "The Drowned Bay", `order: 'last'`, 0 battles, empty pool, `bossMap: 'the-eye'`.
    - Enemy pool is everything: beetle 4, spitter 2, shellback 1, siphon 1, tidecaller 1. The Eye keeps its own pool override, so this one is the fallback.
    - Deck: rain 3, gust 3, frost 2, squall 2, fog 1, calm 2. It is a mixed storm, with more squall than Reedwater, which the Eye used to borrow.
  - Reedwater's `bossMap` is now `mill-dam`.
  - Every region has a `blurb`. Reedwater: "Rivers and reed beds, and rain most days. Wet ground carries a bolt, so the water is on your side." The Bay: "The bay floor, bare at low tide. The Maelstrom turns here, and the Engine turns under it." Gale Cliffs and Rime Fens use the regions lane's text.
- `maps/reedwater/the-eye.json` moved to `maps/drowned-bay/the-eye.json`, with `region: 'drowned-bay'`. It is still kind `final`, and its blurb now says the bay floor, not the mere.
- New `maps/reedwater/mill-dam.json` ("The Mill Dam", kind `boss`): see the table below.
- `src/content/validate.ts`:
  - Regions accept an optional `blurb` (checked as copy).
  - `text.regions[id]` accepts optional `boss` (a label) and `at` ({x 0–100, y 0–64}). This goes past "blurb only", because item 4 needs it. See Requests.
- `src/content/types.ts`: a new `RegionText` (`intro`, `boss?`, `at?`), used by `ContentText.regions`, and re-exported from `src/content/index.ts`. This is content's own types file, not the rules contract.
- `src/content/data/text.json`: each `text.regions[id]` gains `boss` and `at`. The `at` values are copy.ts's.
- `src/scenes/run/copy.ts`: `REGION_COPY` is now built from `loadContent().text.regions` by the new `regionCopyFrom(text)`. Its own table is only a fallback. `regionAt`, `storyPage` and the exports view.ts uses are unchanged.
- Boss spawns lightened (see Balance): `blowhole` is the Maelstrom alone with no spawns, `still-pool` is the Maelstrom and a beetle with no spawns, and `the-eye` starts with the Maelstrom alone, still surfacing every turn from turn 8.
- `scripts/balance.ts`: the "Every region, Reedwater last" stand-in is now "Full run, real route": `pack.regions` as they are, the bot choosing the free order, the Bay last. That is the one edit.
- Tests:
  - `src/content/regions.test.ts` gains 6 tests: the Bay is last, every free region ends at a `boss` (not the final), every free region can be chosen first and the Bay opens only once all three are held, blurbs and boss text exist, the Mill Dam's leat invariant, and a whole run reaches `won`.
  - `src/content/index.test.ts` expects Reedwater's boss to be `mill-dam`.
  - `src/scenes/battle.test.ts` (one line, outside my lane): "M1 ends at the Eye" now expects M1 to end at Reedwater's boss map. See Requests.

**The Mill Dam** (Reedwater boss)
| Field | Value |
|---|---|
| Idea | The Maelstrom broke through the mill dam. The Drowned must wade the leat to reach the village. |
| Board | The Maelstrom at (3,1). A leat of water runs along row 4 (x 1–6), just south of the ring. Houses at (1,6), (7,6) and (5,7). Rocks at (0,3), (7,3), (6,6) and (0,7). |
| Lesson | A bolt anywhere on the leat hits everyone wading. A push north from its middle drops a Drowned into the ring to be eaten. Frost turns the leat to ice, and then a push along it slides. |
| Drowned | The Maelstrom and one beetle, plus one surfacing on turn 2, then none. Pool: beetle 2, spitter 1. |
| vs the Eye | The Eye: endless surfacing from turn 8 and a five-kind pool. The Mill Dam: one spawn in all. |

**How to see it**
- Board: `NODE_ENV=development pnpm exec vite --port 5427 --strictPort`, then `/?scene=maps&map=mill-dam&seed=3`.
- Route: `/?scene=run&seed=3`. Its stand-ins step aside now that content has all four regions.
- Screenshots: `docs/design/screens/local/bay/` (route at 844 and 1280, mill-dam a and b). Read cold: the leat and the ring telegraph read clearly. The region panel shows "3 battles · boss: The Maelstrom at the mill dam".
- `pnpm balance -- 100`.

**Contracts exposed**
- `RegionDef.blurb?: string` is filled for all four regions (D-024).
- `ContentText.regions: Record<RegionId, RegionText>`, where `interface RegionText { intro: string; boss?: string; at?: { x: number; y: number } }`.
- `src/scenes/run/copy.ts`: `regionCopyFrom(text: Pick<ContentText, 'regions'>): Record<string, RegionCopy>`. `REGION_COPY` and `regionAt(id, index)` are unchanged.

**Boss names.**
- design.md's region bosses (the Dredger, the Anchor and the Choir) don't exist yet. Every region boss is a Maelstrom stand-in.
- So `text.regions[id].boss` names the fight you actually get: "The Maelstrom at the mill dam", "The Maelstrom in the blowhole", "The Maelstrom in the still pool" and "The Maelstrom and the Engine". "The board tells the truth" seemed to rule out promising a Dredger.
- When the real bosses land, change the names in text.json and nothing else.

### Balance (100 seeds, `pnpm balance -- 100`, ws/bay before merging main)

**Battles**
| Map | Kind | Bot wins | Glass lost | Lost 2+ | Est. min (median) |
|---|---|---|---|---|---|
| millrace | battle | 100% | 1.3 | 32% | 2.6 |
| reedbeds | battle | 100% | 0.9 | 31% | 2.5 |
| sluice | battle | 100% | 1.3 | 30% | 2.7 |
| the-cut | battle | 100% | 1.4 | 42% | 2.5 |
| weir | battle | 100% | 1.6 | 47% | 2.7 |
| **mill-dam** | boss | 95% | 1.0 | 23% | 4.9 |
| sea-wall | battle | 100% | 1.5 | 42% | 2.7 |
| the-stair | battle | 100% | 2.3 | 64% | 2.4 |
| windbreak | battle | 100% | 1.8 | 52% | 2.7 |
| needles | battle | 100% | 1.6 | 45% | 2.6 |
| the-light | battle | 100% | 2.0 | 51% | 2.7 |
| blowhole | boss | 96% | 0.0 | 0% | 3.5 |
| lantern-mere | battle | 100% | 2.2 | 63% | 2.7 |
| ice-road | battle | 100% | 2.0 | 63% | 2.7 |
| floodmeadow | battle | 99% | 2.3 | 68% | 2.7 |
| reed-maze | battle | 99% | 1.9 | 53% | 2.8 |
| black-ice | battle | 100% | 2.1 | 63% | 2.8 |
| still-pool | boss | 97% | 0.4 | 11% | 4.3 |
| the-eye | final | 83% | 1.1 | 16% | 3.5 |

**Runs**
| Run | Battles | Runs won | Glass at end |
|---|---|---|---|
| Reedwater as played | 3 | 90% | 5.6 |
| Gale Cliffs as played | 3 | 89% | 5.8 |
| Rime Fens as played | 3 | 85% | 5.2 |
| Drowned Bay as played | 1 | 79% | 5.6 |
| **Full run, real route** | 10 | **52%** (48% at 600 seeds) | 3.9 |

- Where full runs are lost (100 seeds): battle 2: 3, battle 3: 7, battle 4: 5, battle 5: 7, battle 6: 3, battle 7: 2, battle 8: 8, battle 9: 1, battle 10 (the Eye): 12. 31 of the 48 losses come at a boss or in battles 8–10.
- The bot always takes the free regions in content order: Reedwater, then Gale Cliffs, then Rime Fens.

**Against the targets**
- Glass per regular battle: met. Reedwater loses 0.9–1.6, Gale Cliffs 1.5–2.3 and Rime Fens 1.9–2.3, all under 3.
- At least a third of battles lose 2 or more: met. About 50% over the 15 regular maps; Reedwater is lowest at 30–47%.
- Rising difficulty: met for battles (glass lost 1.3 < 1.8 < 2.1, and Lost 2+ 36% < 51% < 62%) and for regions as played (90% > 89% > 85%). The bosses are nearly flat (95/96/97%). The Eye at 83% is the hardest fight.
- Full run: **52% at 100 seeds and 48% at 600**, inside 45–65%.

**How it got there**
- With the real route and the regions lane's bosses, the full run was 30%. The bosses were mill-dam 91%, blowhole 86%, still-pool 80% and the Eye 74%.
- Step 1, as D-024 says: lighten the region bosses' spawns. blowhole lost its turn-3 spawn, and still-pool lost its turn-5 spawn. That gave 41% at 100 seeds.
  - Later spawns didn't help. A turn-6 spawn on still-pool dropped it to 73% in-run, because boss fights run 15–27 turns under the bot, so even a late spawn bites.
- Step 2: the Eye starts with the Maelstrom alone (the turn-1 beetle is gone), with surfacing from turn 8 unchanged. Alone it went from 74% to 82–83%. That gave 48–52%.
  - Moving the Eye's surfacing from turn 8 to turn 10 changed nothing measurable, so I left it at turn 8.

**Provisional**
- Every run number is provisional. The run-stage bot (mend versus upgrade picks, region order) is the bot lane's work in progress. A better run bot raises the full run, so once it lands, re-run `pnpm balance -- 100`.
- If the run then goes over 65%, put the bite back in the region bosses first: blowhole's turn-3 spawn, then still-pool's turn-5 beetle. Leave the battles alone.
- Boss lengths are long under the bot: 17–27 turns on average, with medians of 3.5–4.9 minutes. That is the bot wandering into range (4 sampled moves), and won't apply to a person.
- The "10-battle stand-in" line in balance.ts is now redundant next to the real route. I left it so my balance.ts diff stays small. The bot lane may drop it.

### Verified vs assumed
- Verified:
  - `pnpm check` passes (411 tests) and so does `pnpm build`.
  - The balance tables above.
  - mill-dam loads and plays in `?scene=maps` with no page errors.
  - The route screen reads the new boss text (Playwright at 844×390 and 1280×720).
- Assumed: player difficulty tracks the bot's. These bosses may now feel easy to a person, as D-022 already expected of Reedwater.

### Proposed decisions
- **PD-B1:** region bosses stay near-free stand-ins (95–97% for the bot) until the real bosses (the Dredger, the Anchor and the Choir) land. The Eye is the run's one hard fight.
- **PD-B2:** the Eye starts with the Maelstrom alone. The final is about the Maelstrom, the Engine and the surfacing from turn 8, not a beetle at the start.
- **PD-B3:** until the real bosses exist, boss names in `text.regions` name the Maelstrom fight that is actually there.

### Open issues
- The M1 path (`src/scenes/flow.ts`, still what main.ts runs) now ends at the Mill Dam, a region boss, instead of the Eye. That is right for "Reedwater then its boss", but the shipped M1 no longer ends with the Engine. Once main.ts starts real runs (run-flow's request 1), this goes away.
- view.ts shows `text.regions[id].intro` in the region panel and uses `blurb` only as a fallback, so the new blurbs aren't on screen yet.

### Requests
1. **PM: lane edges.**
   - Item 4 needed `text.regions[id]` to grow `boss` and `at`. So I touched `src/content/types.ts` (the new `RegionText`) and `checkStory` in validate.ts, beyond the blurb.
   - I changed one assertion in `src/scenes/battle.test.ts` (M1's last map is Reedwater's boss, not `the-eye`), because the new boss broke it.
   - Please accept both or reassign them.
2. **Run-flow:**
   - view.ts could call `regionCopyFrom(c.text)` with the content it is handed, rather than the module-level `REGION_COPY` built from `loadContent()`. That way stand-in content (`runContent()`) gets its own words.
   - Decide whether the region panel shows `blurb` or `intro`. Today it shows the intro, and the blurb is only a fallback.
3. **Bot lane:** re-run `pnpm balance -- 100` after the run-stage choices land, and keep the "Full run, real route" line.
4. **Content tests can't use the bot.** check-boundaries rule 8 forbids content importing `src/game/controller`. So the "a whole run reaches won" test uses a small greedy player in the test file: the bot's method in miniature, and it wins within the first 20 seeds. If you'd rather it ran the real bot, that test belongs in `src/game/controller/` or `src/scenes/`.
