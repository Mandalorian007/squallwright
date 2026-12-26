# Workstream: bosstune

## Brief

You are the bosstune lane of Squallwright, a weather-tactics game built on pure deterministic rules in src/rules.

- Worktree: .claude/worktrees/bosstune, branch ws/bosstune, off main at a3ff7d1.
- Follow docs/workstreams/_common.md.

Read first:
- docs/workstreams/bosses.md (the full Log, especially "Known gaps" and the balance tables)
- docs/workstreams/bot2.md
- DECISIONS D-022, D-024, D-025, D-026
- docs/rules.md R-12

Save this brief as the top of a new docs/workstreams/bosstune.md, with your Log below it.

Goals:
1. **The Anchor's danger.** The bot blocks the Anchor's chain easily, so most of that fight's danger comes from the Drowned that surface, not from the Anchor. Make the Anchor itself the threat while keeping its one idea: it never moves, so you move everything else. Options to consider:
   - The chain lane rotates on a telegraphed schedule.
   - Two chains.
   - The drag pulls into hazards.
   - Wounded, it sweeps.
   Keep everything telegraphed a turn ahead. Previews must equal results.
   Write the spec change in your doc as a proposal (R-12.x amendments). Don't edit docs/rules.md.
2. **Spawn granularity.** Spawn schedules jump sharply: four early spawns win 100%, while a spawn every turn wins 88–93%, with nothing in between. Give map designers a finer knob, for example a spawn every other turn, a count per turn, or spawn caps. Use the existing map format if it can express this; otherwise make an additive contract change and list it for PM review.
3. **Re-tune.** Hold these targets:
   - The full real route wins 45–65% (`pnpm balance -- 300`).
   - Bosses still end most lost runs.
   - Each boss fight takes a median of 4–7 minutes.
   Report the tables before and after.
4. **Tests.** Add scenario fixtures for the new Anchor behaviour (bad, ok and best lines) in src/rules/situations/boss-fixtures.ts. Previews must equal results. Run the soak with `pnpm soak:run 100`.

Owns:
- src/rules/**
- src/content/data/units.json (boss entries)
- the boss and region map JSON
- additive changes to types.ts (PM review)
- your doc

A units2 lane is building boss models, and a board3 lane is drawing the Anchor's chain lane. If you change what the Anchor telegraphs, list the exact intent shape under Requests.

Gate: `pnpm check` and `pnpm build`. Commit on ws/bosstune only, and never touch main. Merge main before you hand back. Hand back a concise report.

---

## Log

### Result in one paragraph

The Anchor now throws its chain both ways at once, along one row or column. The chain bites for 1, and Rime can't freeze the Anchor. When it's wounded, the drag becomes 3. Blowhole gained a chasm moat in the east lane: a unit dragged across it falls. The Anchor still never moves, and its two-way line is telegraphed a turn ahead like any line intent. Previews equal results in every fixture, in the random walk and in the soak.

Map designers have two new spawn knobs, both additive and optional: `spawnCycle` (a repeating pattern after the schedule) and `spawnCap` (a ceiling on living plus marked Drowned). With these the full route wins 50%, bosses (and the final) end 80 of 150 lost runs, and each boss median is 4.0–6.6 min.

### R-12.2x amendments (proposal; docs/rules.md not edited)

- **R-12.20 Two-way chain.** A line attack may carry `both: true`, which is legal only with `drag`. The intent's `dir` names an axis: the AI only offers `N` (column) and `E` (row). The line runs from the footprint's `dir` edge, as R-12 already says, and also from the opposite edge along the same row or column, `length` tiles each way. Each end catches its own first unit or house.
- **R-12.21 Resolution order.** `dir`'s end resolves completely first: the hit, the bite, the drag and any bumps, falls and deaths. Then the opposite end resolves. If the Anchor dies during the first end, the second doesn't fire. The opposite end's tiles are computed when it fires. This is the same as at telegraph time, because the Anchor never moves.
- **R-12.22 Bite.** The Anchor's chain deals `damage: 1` to the unit it catches, before the drag. This is ordinary attack damage, so armour and frozen apply: a frozen unit takes 0 and resists the drag (R-6). A frozen wright or Drowned is therefore an "ice block" that holds a lane.
- **R-12.23 Unfreezable.** The Anchor has `freezable: false`, so Rime on it is not a legal target. (Before, Hesper froze it in 3.6 of 7 turns, which was most of why the fight was safe.)
- **R-12.24 Wounded.** Unchanged in mechanism: wounded (`hp*2 <= maxHp`, read at telegraph) gives drag +1, so the drag is 3.
- **R-12.25 AI choice.** The option value for a `both` line is the sum of the R-11.4 chain values of the two ends, each worked out as in R-12 for a single line. The rest of the R-11.4 score is unchanged, with ties broken by rng.ai.
- **R-12.26 Map: blowhole.** There is a chasm at (5,3) in the east lane, so a unit dragged west across it falls (R-6). The houses are at (1,3) in the west lane, (3,7) in the south lane (moved from (2,7)) and (6,6). The Anchor stays at (3,3). The spawns are `spawnSchedule [1]` with `spawnCap 1`. The Anchor has 16 HP (was 12).

Considered and rejected:
- **Sweep when wounded:** it would hit a whole arc, can't be blocked, and is a different idea from "block the lane".
- **The lane rotating by turn parity:** fully predictable, so the bot and players simply pre-position, and it added little danger in probes.
- **The hazard pull alone, with one chain:** the bot still blocked the single lane with Rime.

The two-way chain gets the "hazard pull" in through the moat, and makes blocking cost two bodies.

### R-11.3 amendment: spawn knobs (proposal)

- `MapDef.spawnCycle?: number[]` (boss and final maps only; the validator rejects it on `kind: 'battle'`). Once `spawnSchedule` runs out, turn `t` uses `spawnCycle[(t-1-schedLen) mod len]`. Without a cycle, behaviour is unchanged: boss maps repeat their last entry, and battles use 0.
- `MapDef.spawnCap?: number`: marks placed this turn are cut so that the number of non-boss Drowned (living plus marks already on the board) stays at or below the cap. Bosses never count.
- Both are copied into `BattleState` (`spawnCycle?`, `spawnCap?`) by `newBattle` and `cloneCore`. They only matter where they're set, so old saves and maps are unchanged.

Granularity on mill-dam (200 seeds; before, the only options were `[1]` = 93% and `[1,1,1,1,0]` = 100%):

| Spawns | Wins | Glass lost | Median min |
|---|---|---|---|
| [1] (old) | 93% | 2.2 | 4.2 |
| [1] + cap 3 | 94% | 2.2 | 4.2 |
| [1] + cap 2 | 95% | 2.0 | 4.0 |
| [1] + cycle [1,1,0] | 100% | 1.6 | 4.0 |
| [1,1] + cycle [0,1] | 100% | 1.4 | 3.6 |
| [1] + cap 1 | 100% | 1.2 | 2.9 |
| [1,1,1,1,0] (old) | 100% | 1.5 | 4.1 |

Glass lost is the finer dial: each fight's win rate saturates, and the run is lost through glass carried forward.

### Contract changes for PM review (additive only)

`src/rules/types.ts`:
- `Intent` line variant: `both?: boolean`.
- `AttackDef` line: `both?: boolean`.
- `BattleState`: `spawnCycle?: number[]` and `spawnCap?: number`.
- `MapDef`: `spawnCycle?: number[]` and `spawnCap?: number`.
- The doc comment on `spawnSchedule` now mentions the cycle.

### Edits outside my lane (please review)

- `src/content/validate.ts`: accepts and checks the new keys.
  - `both` must be a bool and needs `drag`.
  - `spawnCycle` must be ints 0..BOARD, have at least one entry, and is not allowed on battles.
  - `spawnCap` must be an int from 0 to BOARD².
  - The zone-size check (`most`) now also counts the cycle entries.
- `src/content/data/text.json`: the Anchor `tip` is rewritten for the new chain ("Its chain runs both ways down a row or column and bites. Block each lane, best with a Drowned."). The blowhole `blurb` and `teaches` are in its map JSON, which I own.

### Requests

**To board3 (draws the Anchor's chain lane) and units2 (boss models).** The Anchor's telegraph now has exactly this shape:

```ts
{ kind: 'line'; dir: 'N' | 'E'; length: 4; damage: 1; dig: false; drag: 2 | 3; both: true }
```

- When `both` is true, draw two lanes: one from the footprint's `dir` edge, the other from the opposite edge, along the same row or column. Each lane runs to its first catch or to `length`.
- `drowned.ts` now exports `lineTiles(ctx, dir, length, from, u)`. `intentTiles` already returns both lanes' tiles (`dir`'s first, then the opposite's), so a renderer that uses `intentTiles` gets them for free.
- Each catch should show the bite (1) and a drag arrow of `drag` tiles back toward the Anchor. If the drag crosses a chasm, show the fall. `forecastTurn` already reports it as a `fall` event, and the preview equals the result.
- units2: the model may want a chain or shackle on both sides. A wounded Anchor shows `drag: 3`.
- hud and words: the tooltip should say "both ways", "bites 1" and "can't be frozen". See Known gaps for the exact spots.

**To bot (not urgent).** The bot already finds the ice-block counter (it freezes Wren or Osric in a lane: 2.4 and 2.0 freezes per fight). Nothing is needed.

### Before and after (`pnpm balance -- 300`)

The regular battles are unchanged in every row.

| Map | Wins before | Wins after | Glass before | Glass after | Turns before | Turns after | Median min before | Median min after |
|---|---|---|---|---|---|---|---|---|
| mill-dam | 93% | 99% | 2.3 | 1.7 | 8.5 | 8.8 | 4.3 | 4.0 |
| blowhole | 99% | 98% | 1.3 | 1.7 | 7.0 | 8.3 | 4.4 | 5.1 |
| still-pool | 99% | 99% | 1.9 | 1.9 | 10.1 | 10.1 | 6.6 | 6.6 |
| the-eye | 99% | 99% | 0.2 | 0.2 | 7.0 | 7.0 | 4.0 | 4.0 |

Full run, real route:

| | Before | After |
|---|---|---|
| Win rate | 51% | 50% |
| Lost to a boss | 87 | 77 |
| Lost in a battle | 59 | 70 |
| Lost to the final | 1 | 3 |

Bosses plus the final still end most lost runs: 80 of 150.

Where the Anchor's damage comes from (my probe, 300 seeds, per fight):

| | Before | After |
|---|---|---|
| Houses hit by the Anchor | 0.21 | 1.40 |
| Houses hit by the other Drowned | ~1.05 | ~0.26 |
| Wright damage from the Anchor | 1.17 | 1.63 bite + 1.59 bump |
| Times the Anchor was frozen | 3.6 | 0 |

The Anchor is now the threat, not its adds.

### Tuning path (blowhole, 300 seeds unless noted)

- Two-way chain with an extra house at (7,3): HP 14 won 76% and HP 16 won 54%, far too lethal, so that house was removed.

| HP | Spawns | Wins | Glass lost | Median min |
|---|---|---|---|---|
| 12 | [1,1,0] | 97% | 1.6 | 4.0 |
| 14 | [1,1,0] | 95% | 2.1 | 4.6 |
| 16 | [1,1,0] | 93% | 2.6 | 5.1 |
| 14 | [1,0] | 98% | 1.4 | 4.3 |
| 14 | [0] | 100% | 0.7 | 4.0 |
| 12 | [1] cap 1 | 100% | 0.7 | 3.8 |
| 14 | [1] cap 1 | 99% | 1.2 | 4.4 |
| 16 | [1] cap 1 | 98% | 1.7 | 5.1 |

- HP 14 with [1,1,0] won only 45–46% on the route, the bottom edge of the target. HP 16 with cap 1 (one Drowned at a time, so the Anchor does the work), plus mill-dam cycle [1,1,0], came to **50%**.

### Tests

- `boss-fixtures.ts`:
  - 102 "Feed the chain" was rewritten for the bite and the two-way chain.
  - New 104 "Both ways at once":
    - bad: hits both houses;
    - ok: gust the beetle into the east chain, and it falls in the moat;
    - best: also freeze Wren in the west lane as an ice block, so no glass is lost.
  - All lines are checked: legality, preview equals apply, and forecast equals endTurn.
- `bosses.test.ts`:
  - two-way tiles from a size-2 footprint;
  - the resolution order;
  - the AI picking the axis by the sum of both ends;
  - Rime on the Anchor is illegal;
  - wounded drag 3;
  - HP read from content;
  - `marksThisTurn` with schedule, cycle and battles;
  - `spawnCap` counting living Drowned and marks but not bosses;
  - the blowhole cap carried into the battle.
- The existing random walks on the real boss maps still pass.
- Gate:
  - `pnpm check`: 58 files, 574 tests passed.
  - `pnpm build`: ok, check-dist ok.
  - `pnpm soak:run 100`: 100/100 completed, 56% won, deterministic, saves round-trip, previews tell the truth.

### Verified vs assumed

- Verified: all the numbers above (scripts in this worktree; the probe script was a scratch file and is not committed), fixtures and soak.
- Assumed: that minutes from `Est./Median min` track real play. The bot's ice-block play may be stronger than a new player's, so blowhole is likely harder for humans than 98% suggests. A hand-play pass is worth doing.

### Known gaps

- **Truth gap until the Requests land (non-negotiable 2):** two places only handle `dir`, so the board doesn't show the opposite lane. Both need to land before the merged build ships.
  - The `case 'line'` in `src/render/overlays.ts` draws only the `dir` lane. The fix is to run the same loop again for `opposite(dir)`, starting at `sx = dx<0 ? ux+size-1 : ux` (mirrored) when `it.both` is true, and add a second arrow.
  - The `case 'line'` in `src/ui/words.ts` says "Hits the 4 tiles north of it". When `both` is set it should say something like "Throws its chain both ways along the column: each end bites 1 and drags 2."
- `spawnCycle` and `spawnCap` are only used on mill-dam and blowhole; still-pool is unchanged.
