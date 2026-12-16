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
