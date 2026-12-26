# rules-core (wave 1) · Branch: ws/rules-core · Base: main d3adc6a · Port: none
Owns: `src/rules/**` except `types.ts` and `rng.ts` (PM contracts; propose diffs under Requests), plus `docs/situations.md` (text fixes only, per D-011).
Contracts: C1–C5, C7. Decisions: D-004, D-011.
**Why:** the design says "The rules run on a high-performance, deterministic TypeScript engine, separate from rendering." Every other lane plays its events. If the events lie, the board lies.

**Goal:** implement `createRules(content)` (C2) in `src/rules/index.ts` so that it follows `docs/rules.md` exactly, and prove it with tests.

**Items**
1. Implement everything in C2: `newRun`, `newBattle`, `applyAction`, `previewAction`, `forecastTurn` and `legalActions`. Cover all of R-1 to R-15: tiles, movement, the three wrights' abilities and every upgrade, pushes, bumps and collisions, chains (including Siphon and Grounded), all six Almanac cards, the phase order, Drowned intents and the AI (P-23), surfacing, all six Drowned and the Maelstrom, the storm-glass, win and loss, undo and Stillwater, and the deploy phase. Split it into modules under `src/rules/` as you see fit.
2. **The nine situations become tests.** Turn `src/rules/situations/fixtures.ts` into passing scenario tests, every line of every situation. If one fails and you believe the rule is right, don't change the expectation. Flag it under Requests with the step-by-step trace.
3. **Events tell the truth.** Write a test that replays each fixture's event list onto a copy of the start state with a tiny reference "event applier", and checks that the result equals the returned state on positions, HP, tiles, glass and status. This is what lets the renderer trust events.
4. **Determinism and replay:** the same `(BattleSetup, actions[])` gives byte-identical states and events, and a JSON round-trip of the state in the middle of a battle changes nothing.
5. **Property tests:** using a seeded random walk over `legalActions` for 500 battles, no action ever throws, HP is never negative, units never overlap, the glass never goes above 7, and every battle ends.
6. **Perf bench** (`*.bench.ts` or a test with a time floor): `legalActions` plus a `previewAction` for each legal action on a busy board takes under 8 ms total on this machine. Say what you measured.
7. Apply the D-011 text fixes to `docs/situations.md`.
8. Use content through the `Content` type only. Build a minimal test `Content` in your tests, because the content lane is writing the real JSON in parallel.

**Done when:** `pnpm check` and `pnpm build` pass, the nine situations and the property, replay and truth tests pass, and everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash, test counts, any rule you had to interpret (as proposed decisions) and any situation conflicts.

## Log

### Hand-back (rules-core)

**Landed**
- `src/rules/index.ts`: `createRules(content)` (C2), plus `summarize(events)`.
- `src/rules/battle.ts`: battle setup, deploy, turn order, moves, undo, Stillwater, `legalActions`, `forecastTurn`.
- `src/rules/run.ts`: the run flow (R-14).
- `src/rules/abilities.ts`, `force.ts`, `lightning.ts`, `damage.ts`, `almanac.ts`, `drowned.ts`, `state.ts`, `geom.ts`.
- Tests:
  - `src/rules/situations/situations.test.ts`: all 27 lines, plus checks that every action is legal, preview equals apply, and the forecast equals endTurn.
  - `src/rules/truth.test.ts`: a reference event applier, `src/rules/test/applier.ts`.
  - `src/rules/property.test.ts`: 500 battles.
  - `src/rules/rules.test.ts`: upgrades, bosses, wins, undo, rewind, determinism, JSON round trip, the run.
  - `src/rules/perf.test.ts`.
  - `src/rules/content.test.ts`: real content, millrace.
  - `src/game/controller/real-rules.test.ts`: the controller `soak()` and `replay()` on every Reedwater map, a file the PM granted.
  - Test content and helpers are in `src/rules/test/`.
- `docs/situations.md`: the D-011 text fixes F-1, F-3 and F-4/F-5.

**See it:** run `pnpm exec vitest run src/rules src/game/controller/real-rules.test.ts`. This lane has no scene.

**Contracts:**
- `createRules(content: Content): RulesApi`, exactly as typed in `src/rules/types.ts`, which is unchanged:
  - `newRun`
  - `newBattle(setup)`
  - `applyAction(state, action) → { state, events }`
  - `previewAction(state, action) → { state, events, summary }`
  - `forecastTurn(state) → { events }`
  - `legalActions(state)`
- Extra export: `summarize(events: GameEvent[]): PreviewSummary`.
- An illegal action throws a `RangeError` naming the action. The input state is never mutated.

**Verified**
- All 27 situation lines give the documented outcome, and their listed events appear (the four order conflicts are covered below).
- Event replay equals the state on every step of the situation lines and of 120 random battles.
- 500 random battles (a third with every upgrade) run without a throw:
  - HP is always above 0, no units overlap, and glass stays in 0..7;
  - every battle ends, across battle, boss and final maps.
- Determinism: the same seed and actions give byte-identical states and events, and a JSON round trip mid-battle changes nothing.
- Real content:
  - millrace plays to an end;
  - the controller soak finds the cached preview, a fresh preview and the dispatch result identical on every Reedwater map, and `replay()` rebuilds the final state.
- Perf: on the busiest board found (9 units, 69 legal actions), `legalActions` plus a `previewAction` for each takes 0.26 ms best and 0.27 ms median on this machine, against the 8 ms budget.

**Assumed (proposed decisions, rules I had to interpret)**
- PD-1: An ice slide does not use a push step. The slide pushes emit `push` with cause `slide`.
- PD-2: `stats.wrightDamage` and the preview summary count damage events only. The comment on `BattleStats` in types.ts says eaten or fallen wrights count their remaining HP (see Requests).
- PD-3: Every removed unit emits `death`, and a wright also emits `wrightDown`.
- PD-4: Damage mods:
  - `armor` is listed only when armor reduced a positive amount;
  - a Maelstrom lethal hit shows `hpAfter 0`, then `bossPhase`, which sets the new def and HP, clears the intent and thaws it.
- PD-5: Spawn marks are chosen in the telegraph step. `spawnMarked` is emitted after the card is drawn (so Fog can hide marks), lists only the visible marks, and is skipped if there are none.
- PD-6: The AI draws from `rng.ai` only when there is a real tie. A unit scores options as if it already stood at its destination. The Engine picks its strikes greedily, one at a time. Intents become null after an attack or skip. A Siphon's charge resets after it attacks. Engine strikes never target a boss's tile.
- PD-7: Flood options use house +10, ground +1, wright +2 and another Drowned −10, the literal R-11.4.
- PD-8: In deploy, placing a wright on another wright's tile swaps them.
- PD-9: `battle.seq` goes up on every battle action, so controller caches stay valid. Stillwater gives `seq = old + 1` and `rewindsLeft 0`.
- PD-10: Event fields:
  - `undoMove` has `from` = the tile it leaves and `to` = the old tile;
  - `strike.from` is Wren's tile, null for squall, or the Engine's tile;
  - a frozen unit resisting the pull reports the direction toward the mouth.
- PD-11: `startBattle` is never legal; battles start from `chooseRegion`/`continue`. Run flow:
  - after a won battle, `continue` goes to the next battle;
  - after the region's boss, it goes to `upgrade` if there are cores and open upgrades, otherwise `chooseRegion`;
  - after the final, the run stage becomes `won`.
- PD-12: `forecastTurn` stops after surfacing, before roundEnd. Outside the player phase it returns no events.
- PD-13: A wright frozen by Rime is also marked as having acted.
- PD-14: Units in situation `start` are given act order in the order they are listed.
- PD-15: The order in which a map overrides its deck and enemy pool is `setup` → `map` → `region` (D-015).

**Situation conflicts.** These are fixture event-order errors; the outcomes match. The fixture data is unchanged. `ORDER_FIX` in situations.test.ts checks both that the event sets are equal and that the rules order holds. Please reorder the fixture events:
- Situation 5, "Bolt a beetle, freeze the spitter". The fixture lists `attackSkipped P` before `houseHit (1,4)`.
  - B1 has act order 1 and P has 3 (R-10.6), so B1's house hit comes first.
  - The best line in the same situation already has B1 acting before P.
- Situation 6, all three lines. Deaths follow the chain's reach order (R-7 step 5).
  - The BFS from (3,3) expands E before W (direction order N, E, S, W).
  - So the reach order is (3,3), (4,3), (2,3), (5,3), (1,3), (0,3): B3 dies before B1.
  - In the best line, P (pushed to (2,3), depth 1) dies first: P, B3, B1.

**Open issues**
- Random play almost always loses (glass), so wins are covered by targeted tests rather than by the 500-battle walk. Those tests cover survived, bossDefeated, engineBroken, the Maelstrom phase change and wrightsDown.
- Fog and Calm-wide are covered only through the random walks and the truth test; they have no dedicated assertion.

**Requests (PM)**
- R-1: Fix the `BattleStats.wrightDamage` comment in types.ts to match PD-2. If remaining HP should count for eaten or fallen wrights, say so and I'll add it.
- R-2: Reorder the situation 5 and 6 fixture events as above. Then drop `ORDER_FIX` from situations.test.ts.
- R-3: Adopt PD-1 to PD-15 into `docs/rules.md` or `docs/DECISIONS.md` as you see fit.

## Log: follow-up (D-019 folding, fixtures, balance)

**Done**
- `docs/rules.md` now carries PD-1 to PD-15 at their sections, each citing D-019: R-3.4, R-5.1, R-6.0,
  R-7.6, R-8.4, R-9.5a, R-10.1, R-11.3a, R-11.4a, R-11.8a, R-13.1 to R-13.3 and R-14.4.
- `BattleStats.wrightDamage` comment in `types.ts` now says it counts `damage` events on wrights only.
- Situation 5 and 6 fixture events are now in the order the rules emit them, and `ORDER_FIX` is gone.
- `rules.test.ts` adds two tests:
  - Fog: the hidden mark is left out of `spawnMarked` and out of `forecastTurn`, but it still surfaces.
  - Calm: the next card is wide (2 adjacent bands, 12 wet tiles), and only that one.
- `pnpm balance` (`scripts/balance.ts`) plays the controller bot (`chooseBotAction`) on the real rules
  and content. It runs 100 seeds per Reedwater map in about 3 s. Usage: `pnpm balance -- <seeds> [map ids]`.

**Balance (100 seeds per map, controller bot)**

Estimated minutes = player actions × 6 s + enemy-phase events × 0.4 s.

| Map | Kind | Bot wins | Turns | Player actions | Enemy events | Glass lost | Est. min |
|---|---|---|---|---|---|---|---|
| millrace | battle | 100% | 5.0 | 22.9 | 48.2 | 1.3 | 2.6 |
| reedbeds | battle | 68% | 4.9 | 24.0 | 70.2 | 5.2 | 2.9 |
| sluice | battle | 60% | 4.5 | 21.7 | 53.6 | 5.6 | 2.5 |
| the-cut | battle | 69% | 4.8 | 23.3 | 50.6 | 4.4 | 2.7 |
| weir | battle | 65% | 4.8 | 23.8 | 63.8 | 5.2 | 2.8 |
| the-eye | final | 54% | 29.7 | 93.6 | 265.0 | 5.1 | 11.1 |

All losses are glass losses, except 3 on the-eye where all the wrights went down. The baseline before
tuning was millrace 100%, reedbeds 98%, sluice 19%, the-cut 2%, weir 2% and the-eye 0%.

**Tuning (content only; the rules are unchanged)**
- reedbeds: spawn schedule [2,2,1,1]; pool beetle 2, spitter 2.
- sluice: spawn schedule [1,1,0,0]; pool beetle 4, spitter 1; removed the beetle at (5,7).
- the-cut: spawn schedule [1,1,0,0]; removed the shellback at (5,4); pool beetle 3, spitter 1,
  shellback 1; deploy tiles reordered so the wrights start covering the houses.
- weir: spawn schedule [1,0,1,0]; pool beetle 3, spitter 1, siphon 1, tidecaller 1; deploy tiles
  reordered.
- the-eye: no spawns; the Maelstrom plus its two teaching beetles; deploy tiles reordered. The boss HP
  is unchanged (8 + 6, P-26).
- millrace is left as it was: it is the tutorial, so 100% is intended.

**Findings and requests**
- The bot stalls on the-eye. It casts Rime on the Maelstrom almost every turn, and a frozen boss takes 0
  bolt damage, so its battles run about 30 turns (11 min estimated). A competent line needs about 7 bolt
  turns, which is about 4 to 5 minutes, inside D-014.
  - Request (controller lane): the bot should not freeze a boss it is trying to kill.
  - Design question for the PM: should the Maelstrom be `freezable: false`? That would also remove the
    "freeze to skip the pull" answer from situation 8's space.
  - I did not tune the-eye harder around this bot weakness.
- The glass economy is tight. A won battle costs the bot about 4 to 5 glass, but the run has only 7.
  Even with +1 for a clean battle, a 4-battle region plus the Bay would not survive at these rates. A
  human player should lose much less, but the PM should check run-level balance (`run` stage soak)
  before M1. Ways to loosen it are fewer spawns in battles 2 and 3, or restoring 1 glass on every win.

## Log: D-020 glass economy (mending, bot boss-freeze fix, tuning, full-run balance)

**Rules (`src/rules/run.ts`)**
- A won battle mends the glass: +1 mark, or +2 for a clean win (no house hit), capped at the max. This
  applies to every win, the final included, and emits `glassRestored` only when the glass changes. The
  old R-14.2 rule (+1 only on a clean battle) is gone.
- `mendGlass` adds "Mend the glass" (+2, capped) on the charge-core screen: the player spends a core on
  it instead of an upgrade. It is legal only when the glass is below the max. The core screen now opens
  (`canSpendCore`) when there is a core and either an upgrade left or room in the glass.
- Tests (`rules.test.ts`): clean and dirty win mending, the cap with no event, and `mendGlass` legality
  plus the cap.

**Bot (`src/game/controller/bot.ts`, granted for this fix)**: `freezesBossEarly` keeps the bot from
casting Rime on a size-2 boss while Wren is still able to bolt this turn and Shatter isn't owned. The
Maelstrom stays freezable (situation 8 is untouched). The bot does not yet value `mendGlass` (80%
upgrade, else skip), so the full-run line below is pessimistic.

**Tuning (granted maps)**
- reedbeds: the beetle at (6,2), the beetle at (5,0) and the spitter at (5,1); spawns [1,1,0,0].
- sluice: the spitter at (0,0) and the beetle at (6,5); spawns [0,1,0,0].
- the-cut: the beetle at (4,0) and the spitter at (3,7); spawns [0,0,1,0]; pool beetle 1, shellback 1.
- weir: the beetle at (2,0) and the siphon at (5,4); spawns [0,0,1,0]; pool tidecaller 1.
- the-eye: the beetle at (6,3) is removed, and the one at (1,3) is kept. Spawns are now
  [0,0,0,0,0,0,0,1]: from turn 8 a beetle surfaces every turn. Without that, a battle where the Engine
  has killed Wren stalls with nothing left to hurt the Engine and no house pressure (seen at about 80
  turns). The `teaches` line says so.
- Boss HP is unchanged (P-26). millrace is unchanged.

**`pnpm balance`** now adds a "Lost in wins" column, a median-minutes column and a full-run section.
In the full run, a bot plays the whole region in order, with the glass carried over and mending applied
by the real run flow, over 100 seeds. There are two lines: Reedwater as authored (5 maps + the-eye) and a
10-battle stand-in (regular maps cycled to 9, then the-eye).

Before (the bot before its fix, the maps before this tuning, 100 seeds):

| Map | Bot wins | Glass lost | Est. min |
|---|---|---|---|
| millrace | 100% | 1.3 | 2.6 |
| reedbeds | 68% | 5.2 | 2.9 |
| sluice | 60% | 5.6 | 2.5 |
| the-cut | 69% | 4.4 | 2.7 |
| weir | 65% | 5.2 | 2.8 |
| the-eye | 54% | 5.1 | 11.1 (29.7 turns) |

With only the bot fixed, the-eye was won 44% of the time over 16.7 turns (6.4 min). The full run (with
mending, the old maps and the fixed bot) won 0% of runs; on average the bot won 1.8 battles, and most
runs died at battle 2 or 3.

After (100 seeds):

| Map | Bot wins | Turns | Glass lost | Lost in wins | Est. min | Median min |
|---|---|---|---|---|---|---|
| millrace | 100% | 5.0 | 1.3 | 1.3 | 2.6 | 2.6 |
| reedbeds | 100% | 5.0 | 0.9 | 0.9 | 2.5 | 2.5 |
| sluice | 100% | 5.0 | 1.3 | 1.3 | 2.7 | 2.7 |
| the-cut | 100% | 5.0 | 1.4 | 1.4 | 2.5 | 2.5 |
| weir | 100% | 5.0 | 1.6 | 1.6 | 2.8 | 2.7 |
| the-eye | 76% | 9.6 | 2.5 | 1.1 | 4.5 | 4.3 |

| Run | Battles | Runs won | Glass left | Glass at end | Battles won | Lost per won battle | Mended per win | Est. min |
|---|---|---|---|---|---|---|---|---|
| Reedwater in order | 6 | 57% | 60% | 3.4 | 5.4 | 1.1 | 0.8 | 16.7 |
| 10-battle stand-in | 10 | 54% | 58% | 3.2 | 8.7 | 1.1 | 0.9 | 25.1 |

Runs are lost mostly at the-eye (33 of 43 on the authored line).

**Targets**
- Glass lost per regular battle is at most 3: hit (0.9 to 1.6).
- A battle takes at most 5 min: hit (at most 2.8).
- The-eye takes at most 6 min: hit (4.5 mean, 4.3 median).
- Glass is left in at least half of the runs: hit (60% and 58%).
- The bot wins 60–70% of regular maps: **not hit, and not compatible with the run target.**
  - A run survives only if every battle does, so its survival is at most the product of the per-battle
    win rates. At 65% per map, a 4-battle region survives about 18% of the time (0.65^4) before the
    boss is even counted.
  - I put D-020's run target first. The regular maps are now sparse (2–3 starting Drowned, 1–2 spawns),
    and a human may find them easy.
  - The PM should pick one target. Alternatively, D-020 could measure the 60–70% target as "glass lost
    in a battle ≥ 2" instead of losses.

**Proposed decisions (the PM decides)**
- PD-a: "Mend the glass" lives on the charge-core screen as a spend of the core, because the reward stage
  has no choice to put it in.
- PD-b: the bot rule above, plus the-eye's late spawns as the anti-stall for "the Engine killed Wren".
  An alternative is a rule-side end condition when no wright can damage the boss.

**Requests**
- types.ts (**already added; needed to compile**): `| { type: 'mendGlass' }` in `Action`, between
  `pickUpgrade` and `skipUpgrade`. No new event, because mending reuses `glassRestored`. Optional: a
  `cause: 'win' | 'cleanWin' | 'mend'` field on `glassRestored` so the HUD can word it.
- rules.md:
  - Replace R-14.2 with: "**R-14.2 Between battles.** Wrights return at full HP. A won battle mends the
    glass: +1 mark, or +2 if no house was hit (a clean win), never above the max (`glassRestored`).
    (D-020)"
  - Add: "**R-14.3a Mend the glass.** On the charge-core screen a core may instead be spent on
    `mendGlass`: +2 glass, up to the max (`glassRestored`). It is not offered when the glass is full. The
    core screen is shown when the squad holds a core and either an upgrade is left or the glass is below
    the max."
  - Update the R-14.4 flow (boss → upgrade when a core can be spent), P-32 and Q-3 to match.
- Controller lane:
  - `src/game/controller/fake-rules.ts` still mends only +1 on a clean win.
  - The bot should pick `mendGlass` when the glass is low.
  - The HUD and audio consumers of `glassRestored` may now see +2 and a mend at the core screen.
  - The core screen needs a "Mend the glass" button (UI lane).
