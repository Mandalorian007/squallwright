# bot · Branch: ws/bot · Base: main 0b47ebd · Port: none
Owns: `src/game/controller/bot.ts`, `bot.test.ts`, `fake-rules.ts`, `fake-rules.test.ts`, `scripts/balance.ts` (the run-choice parts) and this doc.
Decisions: D-017, D-020, D-022. Rules: R-14.

**Goal.** The bot plays whole runs sensibly. It is the balance instrument for every region (D-022 run-level targets) and the soak driver.

1. **Run stages.** `chooseBotAction` (src/game/controller/bot.ts) handles every run stage with seeded, deterministic choices. It uses no `Math.random`; take randomness from the state's rng or a seed.
   - **chooseRegion:** prefer the easier region first, or follow a simple rule; document it.
   - **reward**
   - **upgrade:** pick `mendGlass` when the glass is low, say ≤ 3 of 7 or when the threshold improves run win rate. Otherwise pick an upgrade by a simple priority you justify.
   - **continue**
2. **Fake rules.** Update `src/game/controller/fake-rules.ts` to match the real mending: +1 for a win, +2 for a clean win, and mendGlass. Make its tests agree.
3. **Balance.** Use scripts/balance.ts and update it if it has its own stage logic, so the full-run lines use the bot's real run choices. Report the before/after full-run table, 100 seeds. If wins become so high (over 65%) that Reedwater gets trivial, say so; do not retune maps.
4. **Tests.** Every stage gets a legal action. Bot full runs are deterministic for a seed. Over N seeds a full run ends in won or lost within a sane number of actions.

Another lane (perf) is writing scripts/soak-run.ts, which drives full runs. Keep `chooseBotAction`'s signature stable so it can use it.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/bot only, never touch main.

## Log

### What landed
- `src/game/controller/bot.ts`
  - `chooseRunAction(state, legal, opts?)`: the run-stage choice. `chooseBotAction` calls it for every non-battle state (and for a won or lost battle still in the run's reward stage). It draws no randomness at all, so the run choices depend only on the state.
    - **chooseRegion:** the first open region in `REGION_ORDER = ['reedwater', 'gale-cliffs', 'rime-fens']`, which is the design's route order and its intended difficulty ramp (Reedwater is the opening region, D-022). Regions not in the list come after, in the order the rules offer them (content order). The Bay is offered only last anyway. The two later ids are guesses from design.md; if content names them differently they simply fall back to content order.
    - **reward:** `continue`.
    - **upgrade (the core screen):** `mendGlass` when 2 or more marks are missing (glass ≤ 5 of 7, `MEND_MISSING = 2`), else the best open upgrade by `UPGRADE_PRIORITY`, else `mendGlass` if offered (a core on +1 beats a wasted core), else `skipUpgrade`.
  - `UPGRADE_PRIORITY = arc, crosswind, glacier, shatter, grounded, headwind` (the sweep is below).
  - `BotOptions` gains two optional fields: `mendAt` (mend at this glass or below) and `upgradePriority`. The signature of `chooseBotAction(rules, state, rng, opts?)` is unchanged.
  - **Bot fix:** `freezesBossEarly` no longer exempts Shatter. With Shatter owned, the bot froze the Maelstrom before Wren's bolts and won the-eye 60% of the time against 71% with no upgrade. With the exemption gone, it wins 72% (300 seeds).
- `src/game/controller/fake-rules.ts`: the fake run now has the real run's flow and mending.
  - `chooseRegion` and `continue` start battles, and `startBattle` is never legal, as in R-14.4.
  - Settling a battle mends +1 on a win and +2 on a clean win, capped, with `glassRestored` only when the glass changes. The mend is in the battle-ending action's events, as in the real `settleBattle`.
  - The region's second battle stands in for its boss: it drops a core and a page.
  - `continue` after it opens the core screen. The legal actions there are the open upgrades (all six ids), then `mendGlass` below the max, then `skipUpgrade`. `mendGlass` adds +2, capped.
  - The fake has no Bay, so the run is won once no core can be spent, or on a skip.
  - New exports: `FAKE_MEND_WIN`, `FAKE_MEND_CLEAN` and `FAKE_MEND_CORE`.
- `scripts/balance.ts`: the full-run section uses only the bot's run choices, with no stage logic of its own. It now has four lines.
  - **Reedwater as played** (new): the real `newRun`, as the game starts it.
  - **Reedwater in order** and **10-battle stand-in**: as before.
  - **3 regions + Bay** (new): the R-14.1 route shape. It has three free stand-in regions, each a copy of Reedwater with its maps drawn by seed, ending in the-eye played as a region boss (kind `boss`). Each boss drops a core, which the bot spends on the core screen. Then comes the Bay: the-eye as the final, for 10 battles in all. This is the only line where the bot's core choices matter, because the-eye as final ends the other runs.
  - New columns: actions per run (mean and max), plus losses by battle kind and where the cores went.
  - `BALANCE_BOT_OPTS='{"mendAt":4}'` passes `BotOptions` for sweeps. `BALANCE_BOT=<path>` loads another bot module, which is how the "before" numbers below were made.
- Tests
  - `bot.test.ts`, 11 new tests:
    - `chooseRunAction` unit cases: region order, continue, the mend threshold at every glass, priority past owned upgrades, the option overrides, mending rather than wasting a core, skip as the last resort, and no rng draws between battles.
    - Every stage gives a legal action on the real rules, including the core screen at every glass with 0, 3 or 6 upgrades owned.
    - A real run is deterministic for a seed.
    - 40 real runs end in won or lost in under 250 actions.
    - 30 real three-region routes go through the core screens to the end, and at least one is won with all four regions done.
    - Fake runs end deterministically, with a core screen reached.
  - `fake-rules.test.ts`, 5 new tests: battles start from chooseRegion and continue, never startBattle; a clean win mends +2, a dirty one +1, and a full glass is capped with no event, with the preview matching; the last battle drops a core and continue opens the core screen; the order of the core-screen offer; mendGlass +2, capped, the screen staying open while a core is left, and illegal at full glass.

### Balance (100 seeds, `pnpm balance`)
The per-map table is unchanged: the bot's battle play changed only with Shatter owned, which the per-map lines never have.

Before (main 0b47ebd's bot: an 80% chance to pick a random upgrade, else skip; never mends):

| Run | Battles | Runs won | Glass left | Glass at end | Battles won | Lost per won battle | Mended per win | Est. min | Actions (mean / max) |
|---|---|---|---|---|---|---|---|---|---|
| Reedwater as played | 3 | 65% | 67% | 4.0 | 2.6 | 1.0 | 0.7 | 9.5 | 86 / 105 |
| Reedwater in order | 6 | 57% | 60% | 3.4 | 5.4 | 1.1 | 0.8 | 16.7 | 154 / 182 |
| 10-battle stand-in | 10 | 54% | 58% | 3.2 | 8.7 | 1.1 | 0.9 | 25.1 | 233 / 282 |
| 3 regions + Bay | 10 | 15% | 24% | 1.1 | 5.7 | 1.1 | 0.8 | 21.3 | 197 / 352 |

The 3 regions + Bay line before: 67 of 85 lost runs ended at a boss, 9 at the final and 9 at a regular battle. Cores went to arc 27, grounded 27, skip 24, shatter 22, glacier 17, headwind 17 and crosswind 16.

After:

| Run | Battles | Runs won | Glass left | Glass at end | Battles won | Lost per won battle | Mended per win | Est. min | Actions (mean / max) |
|---|---|---|---|---|---|---|---|---|---|
| Reedwater as played | 3 | 65% | 67% | 4.0 | 2.6 | 1.0 | 0.7 | 9.5 | 86 / 105 |
| Reedwater in order | 6 | 57% | 60% | 3.4 | 5.4 | 1.1 | 0.8 | 16.7 | 154 / 182 |
| 10-battle stand-in | 10 | 54% | 58% | 3.2 | 8.7 | 1.1 | 0.9 | 25.1 | 233 / 282 |
| 3 regions + Bay | 10 | 19% | 28% | 1.4 | 6.1 | 1.1 | 0.8 | 22.7 | 209 / 345 |

The 3 regions + Bay line after: 70 of 81 lost runs ended at a boss (31 at battle 3, 18 at battle 6 and 21 at battle 9), 11 at the final and none at a regular battle. Cores went to arc 63, mend 39, crosswind 35 and glacier 13.

**Reading it**
- The first three lines don't change, because the-eye ends those runs as the final: no core is ever spent, and Reedwater is the only region. Their run choices are only chooseRegion and continue.
- **Reedwater as played** (what a player gets today: 2 maps, then the-eye) wins 65% of runs, at the top edge of D-022's 45–65%.
  - The regular maps are won 100% from full glass, so all of the challenge is the-eye.
  - Reedwater may feel easy, which D-022 already accepts. It is not over 65%, so I am not flagging it as trivial, but it sits on the line. No maps were retuned.
- **3 regions + Bay** wins only 15% before and 19% after.
  - This is not a balance verdict. It plays the-eye four times, three of them as a "region boss", and the-eye is the hardest map we have: 76% from full glass and about 64% from 4 glass.
  - Real region bosses don't exist yet. The line is the instrument for core-screen choices until they do.
  - It does show the D-022 shape: most lost runs end at a boss.

**Sweeps** (the 3 regions + Bay line, paired seeds)
- **The mend threshold** (400 seeds, mend at this glass or below):

  | Mend at | Runs won |
  |---|---|
  | 2 | 17% |
  | 3 | 18% |
  | 4 | 18% |
  | 5 | 19% |
  | 6 | 20% |

  At 200 seeds with the old priority, mending at 0 (never) won 11% and mending at 3 won 14%. Mending more never hurt. I chose 5 ("2 or more missing") over 6, so the full +2 always lands. The 6 vs 5 difference is inside the noise.
- **Each upgrade alone** (300 seeds, win rate):

  | Battle | None | Arc | Grounded | Headwind | Crosswind | Shatter (after the fix) | Glacier |
  |---|---|---|---|---|---|---|---|
  | the-eye, full glass | 71% | 72% | 71% | 68% | 73% | 72% | 72% |
  | the-eye, 4 glass | 64% | 65% | 64% | 62% | 64% | 65% | 65% |

  - On weir and sluice from 4 glass, every upgrade is within a point of none.
  - For this bot an upgrade is worth about one point of the-eye, while 2 marks of glass are worth about 5 (71% at full glass against 64% at 4). That is why the bot mends so readily.
  - The priority order is the reach upgrades first (Arc, Crosswind, Glacier), then Shatter, then Grounded (the bot already avoids bolting its own wrights), with Headwind last because it measurably hurts the bot.
  - Putting each upgrade first in turn gave 10–19% on the 200-seed line. The low end was Shatter first, before the fix; the rest are within noise.

### After merging main (841774c: real Gale Cliffs and Rime Fens, D-024)
- Main's `scripts/balance.ts` already handed every run stage to `chooseBotAction`. I kept its lines and added back:
  - `BALANCE_BOT` and `BALANCE_BOT_OPTS`;
  - the actions column, losses by battle kind, and what cores were spent on;
  - a "Route (D-024)" line. It plays every free region in the bot's order, then the Bay with the final. Until content has a region with `order: 'last'`, the Bay is stood in, and so is Reedwater's boss (the-eye played as kind `boss`). Once the Bay lands, the line uses real content without a code change.
  - My synthetic "3 regions + Bay" line is gone; real regions replace it.
- `BotOptions.regionOrder` was added for sweeps.
- Full runs at 100 seeds. Before is main's bot (`BALANCE_BOT` pointed at it); after is this branch:

  | Run | Battles | Before: won | After: won | After: glass left | After: actions (mean / max) |
  |---|---|---|---|---|---|
  | Reedwater as played | 3 | 65% | 65% | 67% | 86 / 105 |
  | Gale Cliffs as played | 3 | 73% | 73% | 76% | 91 / 463 |
  | Rime Fens as played | 3 | 64% | 64% | 69% | 104 / 752 |
  | Reedwater in order | 6 | 57% | 57% | 60% | 154 / 182 |
  | Gale Cliffs in order | 6 | 50% | 50% | 53% | 150 / 673 |
  | Rime Fens in order | 6 | 33% | 33% | 33% | 131 / 509 |
  | Route (D-024, stand-in Bay) | 10 | 17% | 28% | 34% | 225 / 1782 |
  | Every region, Reedwater last | 9 | 25% | 32% | 39% | 202 / 658 |

  - The single-region lines are identical: a region's boss ends those runs, so no core is spent.
  - On the route, the gain comes from the core screen. The old bot skipped 32 of its cores; the new one spent them on arc 57, mend 53, crosswind 30 and glacier 7.
  - Route losses: boss 53, regular battle 15, final 4. Most lost runs end at a boss, as D-022 wants. 32 of them end at the first boss (battle 3).
- **The full run is well under D-022's 45–65%** (28% on the route). Nothing is trivial, and no region's line is over 65% except Gale Cliffs as played (73%), which is a single region ending at its boss. Per the brief I did not retune maps. What costs the run is three bosses in a row at 76–86% each, plus the carried glass.
- Region order sweep (200 seeds, route line): all six orders of the three regions won 18–25%, within noise. The design order stays.
- Mend threshold re-swept on the real regions (200 seeds, route / every-region line): never 17/26%, mendAt 3 19/28%, mendAt 4 20/31%, **mendAt 5 (default) 24/30%**, mendAt 6 24/28%. The old upgrade priority with mendAt 5 got 17/27%. PD-B1 stands.
- **Long boss battles.** Some boss fights run hundreds of turns: blowhole seed 124 at 7 glass took 500 turns and 1161 actions, and still-pool seed 152 took 424 turns before a loss. That is 6 of 200 blowhole seeds and 5 of 200 still-pool seeds over 250 actions. The-eye never does this. The bot cannot finish the boss, and nothing ends the battle. All of these runs end, so the action caps hold, but the route's worst run is 1782 actions. See Open issues.

### How to see it
- `pnpm balance` (about 15 s).
- `pnpm exec vitest run src/game/controller/bot.test.ts src/game/controller/fake-rules.test.ts`.

### Contracts exposed
```ts
chooseBotAction(rules: RulesApi, state: GameState, rng: RngState, opts?: BotOptions): Action | null   // unchanged
chooseRunAction(state: GameState, legal: readonly Action[], opts?: BotOptions): Action | null
interface BotOptions { undoChance?; rewindChance?; moveSamples?; mendAt?: number; upgradePriority?: readonly UpgradeId[]; regionOrder?: readonly RegionId[] }
const REGION_ORDER: readonly RegionId[]
const MEND_MISSING = 2
const UPGRADE_PRIORITY: readonly UpgradeId[]
FAKE_MEND_WIN = 1, FAKE_MEND_CLEAN = 2, FAKE_MEND_CORE = 2   // fake-rules.ts
```
For the soak-run script (perf lane): the bot's run choices draw nothing from `rng`, so a run's battle play is the only consumer of the rng stream.

### Verified
- `pnpm check`: 393 tests across 42 files before the merge, and 421 across 44 after. `pnpm build` passes after the merge.
- Every bot action in the full-run tests is checked against `legalActions`.
- The real three-region route reaches the core screen and wins.

### Assumed
- The stand-in route (the-eye as a `boss` kind map) behaves like a region boss. The rules key boss behaviour only on `kind !== 'battle'`, plus `kind === 'final'` for the win reason and the run end.

### Proposed decisions
- PD-B1: the bot mends at 2 or more missing marks rather than at ≤ 3. The sweep says mending more often never hurts the run, and the threshold is an option for balance sweeps.
- PD-B2: drop the Shatter exemption from the boss-freeze rule. It was a bot heuristic, and it cost 11 points on the-eye.

### Open issues
- The D-024 route wins 28% against D-022's 45–65%. It is a content and tuning call for the PM, not a bot one.
- Boss battles on blowhole and still-pool can run 400+ turns. Either the rules need a turn limit or pressure on bosses, or the bot needs a boss-killing heuristic. This lane can take the second if asked.
- The "Lost 2+" column has landed on main: Reedwater battles 30–47%, Gale Cliffs 42–64% and Rime Fens 53–68%.
- Upgrades barely move the bot's results, which says more about the bot than the upgrades. The bot scores by preview, so it uses an upgrade only when a sampled move happens to set it up.
- `src/game/controller/bot.ts` has a Biome warning on `if (!target || target.size !== 2)` (useOptionalChain). It was there before; left as is.

### Requests
- Regions/content: Reedwater has no region boss yet (its bossMap is the final, the-eye), and there is no `drowned-bay` region. The route line stands both in until they land.
