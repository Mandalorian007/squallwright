# Casual audit: what makes Squallwright hard

Research for the "Heroes of the Storm" redesign: keep the genre's core (telegraphed enemies, push/freeze/chain, houses to protect) and cut what a cold, casual phone player can't absorb. Read-only audit of `main` at f7fc9ac (2026-12-18). Sources: docs/design.md, docs/rules.md, docs/situations.md, docs/DECISIONS.md (D-012 to D-031), docs/archive/workstreams/balance2.md and critic2.md, `src/rules`, `src/content`, `src/ui`, `src/scenes`, `src/game/tutorial`.

**The headline numbers.** The game's own human-proxy bot (the "novice", balance2) wins **1% of full runs**. It wins the regular battles 82–100% of the time, but the three region bosses only 35–73% and the final 25% (balance2, "after" column). A full run is 10 fights; the critic measured **70–90 minutes** for a first-timer (critic2). One loss anywhere (glass 0, or all three wrights down) ends the whole run, and only the tutorial battle and run battle 1 can be retried.

---

## 1. Concept count

E = Essential (keep; it's the genre), N = Nice (keep but hide, defer or simplify), C = Cuttable for a casual version. About **75 distinct rules**. A casual version should aim for about 25.

### Frame and turn

| # | Concept | Where | Mark |
|---|---|---|---|
| 1 | Houses: protect them; every hit costs glass, a house can be hit again and again | R-12.1 | **E** |
| 2 | Storm-glass: 7 marks, the health of the **whole run**, carried between battles | R-12.2, run.ts:37 | **E as an idea, C as run-wide** (make it per battle) |
| 3 | Win: survive 5 turns **or** clear the shore; bosses have no turn limit | R-12.3 | E (the turn counter); the "clear the shore" early win is N |
| 4 | Lose: glass 0 **or** all 3 wrights down, and either one ends the run | R-12.4 | E (one fail state); the run-ending part is C |
| 5 | Telegraph: orange rings show each Drowned's next hit | R-11.2 | **E** |
| 6 | Order numbers: Drowned act in a numbered order, bosses first | R-10.6 | C (it matters only when Drowned hit each other) |
| 7 | Six-step turn order: telegraph, almanac, you, weather, Drowned, surface | R-10 | N (players need only "weather, then they attack") |
| 8 | Deploy phase: place 3 wrights on lit tiles before turn 1 | R-10.1 | C (auto-deploy, optional drag) |
| 9 | Move, then act; acting locks movement; free interleave | R-4.3 | **E** |
| 10 | Undo move (only until an ability resolves) | R-13.1 | E, and widen it |
| 11 | Rewind turn ("Stillwater"), once per battle | R-13.2 | E, and make it unlimited |
| 12 | Two taps: preview, then confirm ("Can't undo") | D-012 | E |
| 13 | Forecast under End turn (what happens if you stop now) | R-13.3 | **E** (the best casual tool the game has) |
| 14 | Spawn marks: new Drowned rise next turn; the mark doesn't say which kind | R-11.3 | E; N to reveal the kind |
| 15 | Blocking a spawn by standing on it (1 damage to the blocker) | R-10.4.6 | N |
| 16 | Drowned hit each other (no friendly-fire protection for them) | R-11.2 | E (it's a payoff, not a burden) |

### Wrights and abilities (3 wrights, 4 abilities, 3 HP, move 3)

| # | Concept | Mark |
|---|---|---|
| 17 | Wren **Bolt**: a tile 1–4 away in a line, 2 damage, falls from the sky (units in between don't block), can't target houses or rock | **E** |
| 18 | Chains: Bolt runs through every connected water or wet-ground tile and hits **everyone** on it | **E** (the signature) |
| 19 | Friendly fire: chains, Squall and the Engine hurt wrights, Wren included | **C** (make Grounded the baseline) |
| 20 | Osric **Gust**: the first unit takes 1, then every unit in the 3 tiles ahead is pushed 1, farthest first | E, simplified (push only the first unit) |
| 21 | Osric **Draft**: the first unit 2–4 away (not 1), 1 to a Drowned, 0 to a wright, pulled up to 2 | **C** (a second ability doubles Osric's choices) |
| 22 | Hesper **Rime**: the first unit **or water** 1–4 away; 2 to a Drowned, then freeze; water turns to ice; a wright is only frozen and counts as acted | E for "hit and freeze"; C for "Rime a wright" and N for water to ice |
| 23 | Frozen: skips its attack, can't move or act, doesn't conduct, can't be eaten, thaws at round end | E (skips its attack); the rest is N |
| 24 | Shatter: any hit on a frozen Drowned is +2 and thaws it; a frozen wright takes 0 | N |
| 25 | Frozen units slide like pucks when pushed, until they bump | C |

### Physics: push, bump, fall

| # | Concept | Mark |
|---|---|---|
| 26 | Bump: 2 to a Drowned, 1 to a wright or boss; both sides take it; a pushed unit never pushes another | E (one number: "bumps hurt") |
| 27 | A bump into a house hits the house (costs glass) | N, a gotcha |
| 28 | The board edge stops a push with no damage | N |
| 29 | Chasm: a pushed unit falls and dies (not fliers or bosses) | **E** |
| 30 | Mired: a ground Drowned pushed into water stops there and skips its next move | C |
| 31 | Ice: pushes slide across it for free steps; walking never slides | N |
| 32 | Braced: can't be pushed (Shellback, bosses) | N |
| 33 | Melee aim moves with the unit, lob aim is fixed; floods and strikes are fixed | **E** (the core ITB lesson), but it needs icon support |

### Tiles (8 kinds)

Ground; wet ground (conducts, dries after 2 weather steps); water (conducts, walkable, mires); ice (no conduction, breaks chains and Arc, slides); chasm (falls); rock; mountain (same as rock); house (bump plus glass). Marks: water and chasm **E**; wet ground **N** (keep it, but cut the 2-turn decay to "until the next weather"); ice **N**; rock and mountain should merge into one tile (**C** as a separate rule).

### Weather: the Almanac (6 cards plus meta rules)

| # | Card | What it does | Mark |
|---|---|---|---|
| 34 | Rain | one row or column wet for 2 turns | E |
| 35 | Gust | every unbraced unit in a band slides 1 | E |
| 36 | Frost | water in a band turns to ice; units in that water freeze | N |
| 37 | Squall | 3 random strikes for 2 that chain (6 when wide); hurts wrights | N (keep it as a hazard, drop the chain) |
| 38 | Fog | hides 1 spawn mark (2 when wide), the game's only hidden information | **C** |
| 39 | Calm | does nothing, but the next card is wide (2 bands); no stacking | **C** |
| 40 | Bands (row/column, axis, direction) and the "wide" rule | | N/C |
| 41 | Region decks: different mixes per region, reshuffle when empty | regions.json | N (one deck is enough) |

The first region's deck (Reedwater) holds all 6 cards, so a new player meets every card in the first three fights. The tutorial map uses only Rain, Gust, Frost and Calm.

### Drowned (5 regular kinds, 5 bosses)

| # | Unit | Rules to learn | Mark |
|---|---|---|---|
| 42 | Brine beetle | 3 HP, move 3, melee 1; aim moves with it | **E** |
| 43 | Spitter | 3 HP, lobs 1 at a fixed tile 2–4 away (Chebyshev, over units) | **E** (the fixed-aim counterpart) |
| 44 | Shellback | 3 HP, melee **2**, braced, armor 1 | N (one "tank" archetype) |
| 45 | Siphon | 2 HP, flier, **drinks lightning** (no damage, +1 charge, max 2, attack 1+charge), chains dead-end on it, likes water | C (a counter to the signature ability; it punishes the player's main tool) |
| 46 | Tidecaller | 2 HP, floods a 2×2 within 3, makes water | N |
| 47 | AI preference: houses +10, wrights +6, other Drowned −10 | | hidden; fine |
| 48 | **Dredger** (Reedwater boss): 5 HP, line of 4 for 1, digs water, conductive, wounded line +1 | | N |
| 49 | **Anchor** (Gale boss): 14 HP, 2×2, chain thrown **both ways**, catches the first unit or house, bite 1, drags 2 (3 when wounded), flies over terrain, can't be frozen, ends resolve in order | | **C** as designed (the heaviest rule set in the game) |
| 50 | **Choir** (Fens boss): 3 singers of 8 HP, flood on odd turns, **frost song on even turns**, a frozen wright stays frozen a full extra turn, conductive | | **C** as designed |
| 51 | **Maelstrom** (final, phase 1): 8 HP, eats every unit in its 12-tile ring (diagonals included), a unit pushed in is eaten, a frozen unit resists | | N |
| 52 | **Engine** (final, phase 2): 6 HP, 3 greedy chaining strikes a turn, can't be frozen | | N |
| 53 | Wounded: at half HP a boss's attack grows | | C |
| 54 | Conductive bosses: chains run through them | | N |
| 55 | Size-2 units: footprint, line origin corner, any tile targets them | | N |
| 56 | Spawn cycle and cap on boss maps | | hidden; fine |

### Run, meta and daily

| # | Concept | Mark |
|---|---|---|
| 57 | Route: 3 regions in any order (region picker), then the Bay | N |
| 58 | Each region: 2 battles, then a boss, so 10 fights | **C** at this length |
| 59 | Glass carried across all 10 fights; +1 for a win, +2 for a clean win | C (per-battle health instead) |
| 60 | Charge cores: 1 per region boss; spend on an upgrade **or** mend 2 glass; skip keeps the core | N |
| 61–66 | 6 upgrades, of which a run gets at most 3: Arc (gap jump, not over ice, frozen units or Siphons), Grounded, Headwind, Crosswind, Splinter, Glacier | N (Arc and Crosswind are rule-heavy; Grounded should be baseline) |
| 67 | Record pages (story) after each boss | N |
| 68 | Wrights down: out for the battle, back at full HP next battle | E |
| 69 | Retry: unlimited on the tutorial; once on a run's first battle; never after | E, and widen it |
| 70 | Daily Squall: one battle, one wright without upgrades, two with one each, one extra card | N |
| 71 | Wet decay, Calm stacking, deck reshuffle, spawn-block damage, rewind legality, undo legality | C (edge rules a player trips over) |

---

## 2. Cognitive load per turn

A typical regular battle turn on an 8×8 board (map data from `src/content/data/maps/*`):

- **Your pieces:** 3 wrights, each with up to about 24 move tiles (move 3, Manhattan) and then 1 ability. Wren's Bolt has up to 16 target tiles, Osric has Gust in 4 directions **plus** Draft in up to 4, and Hesper has up to 4 Rime targets. Free interleaving means the **order** of the three wrights also matters (6 orders). One wright alone has roughly 24 × 10 ≈ 240 move-and-act combinations, and the useful turn is a joint choice over all three.
- **Threats:** 3 starting Drowned on every regular map (4 on reedbeds; 5 on the sandbox), plus 0–2 spawns across the battle (schedules `[1,0,0,0]` Reedwater, `[0,0,1,0]` Gale, `[0,0,0,1]` Fens, `[2,1,0,0]` Millrace). So there are usually **3–5 orange intents**, 0–2 spawn plates, 2–5 houses (`h` count 2–5) and one weather band (two after a Calm, 3 or 6 strike marks for a Squall).
- **What you must simulate in your head** (the preview helps, but only one action at a time): chain BFS reach (who stands on connected water, wrights included), push order (farthest first), bump damage on both sides, whether a push lands in water (mire) or on ice (slide), the **weather moving units before they attack** (a gust drags a beetle's melee aim with it but not a spitter's lob), and whether a kill or freeze removes a threat.
- **Decisions a turn:** at least 6 real ones (3 moves and 3 targets), plus order, plus End turn. Osric alone is a 2-ability choice. Each ability takes 2 taps, then Confirm.
- **What's hidden:** Fog-hidden spawn marks (R-9.1), what kind of Drowned rises from a mark (R-11.3), the card after next, where each Drowned moves and aims **next** turn (intents cover one turn only), and Siphon charge growth. Everything else is shown, and the forecast is exact apart from Fog (R-13.3).
- **HUD surface in battle** (`src/ui/hud.ts`, 2,479 lines): the storm-glass, the Almanac card, 3 roster cards, the ability buttons plus Move, Cancel and Confirm, Undo, Rewind turn, End turn (with its 2-tap "N can still act" warning), the forecast band (up to 4 lines), the help line, the inspect card, the action readout, the step banners and pause. The board layer adds health pips, ×N stacked-hit badges, spawn plates, weather stripes, drag lanes, push arrows, ghost marks and the x-ray. That is a lot of channels for a phone.

---

## 3. Fail states and punishment

- **A battle is lost** when the glass hits 0 or all three wrights are down (R-12.4). Resolution stops at once (R-10.5).
- **A lost battle ends the run** (R-12.4, `run.ts:settleBattle`). The exceptions: the tutorial battle (Millrace) never ends a run and can be retried without limit; a standard run's **first** battle can be retried **once** (`src/game/retry.ts`, D-030a). Everything after that is permadeath for the run.
- **The run's health is shared:** glass 7 for all 10 fights (`run.ts:37`). It is mended by +1 for a win or +2 for a clean win (`run.ts:85–87`), or +2 for a charge core spent instead of an upgrade (`run.ts:89`). The novice bot loses 1.4–2.8 glass per regular battle and **3.0–5.0 per boss** (balance2), so it reaches bosses already low. The bosses are the wall: the novice wins mill-dam 88%, blowhole 71% and still-pool 74% from a full glass, but 73%, 35% and 36% from where the route leaves it; the final is 25–35%.
- **Run length:** 10 fights. Regular battles are 5 turns, bosses 7–9 turns on average. At a practised 40–60 s a turn that is 37–56 minutes; a first-timer takes **70–90 minutes** (critic2) plus 9 sets of between-battle screens (reward, record page, core screen, region picker).
- **Undo:** a move can be undone only until any ability resolves (R-13.1). **Abilities can't be undone.** Rewind turn works **once per battle** (`battle.ts:133`, `rewindsLeft: 1`) and doesn't re-roll anything.
- **Wrights:** 3 HP each; a down wright sits out the rest of the battle (and so the turns get harder), and comes back next battle.
- **Gotchas that cost glass with no warning before the forecast:** your own Bolt chain hits your wright; a push bumps a Drowned into a house; Gust weather slides a beetle so its melee lands on a house; a Squall chains into your wright; the Anchor's chain catches a house in the lane you didn't watch; the Choir's frost locks a wright for two turns.
- **Feedback:** the loss panel names one cause ("3 houses were hit on turn 2…", D-030b). It's good, but it arrives after the punishment.

---

## 4. Numbers (the tuning that drives difficulty)

| Thing | Value | File |
|---|---|---|
| Wright HP / move | 3 / 3 (all three) | `src/content/data/units.json` |
| Bolt | 2 damage, range 1–4, chains | `src/content/data/abilities.json`; `src/rules/lightning.ts` |
| Gust | 1 to the first unit, push 3 tiles × 1 (2 with Headwind) | abilities.json; `src/rules/abilities.ts:180` |
| Draft | 1 to a Drowned, range 2–4, pull up to 2 | abilities.json; abilities.ts |
| Rime | 2 to a Drowned, then freeze, range 1–4 | abilities.json; abilities.ts:134 |
| Shatter | +2 on a frozen Drowned | `src/rules/damage.ts` |
| Bump | 2 to a Drowned, 1 to a wright or boss | `src/rules/force.ts:19` (hard-coded) |
| Splinter shards / spawn block | 1 / 1 | damage.ts:106; battle.ts |
| Beetle | 3 HP, move 3, melee 1 | units.json |
| Spitter | 3 HP, move 2, lob 1 at 2–4 | units.json |
| Shellback | 3 HP, move 2, melee 2, armor 1, braced | units.json |
| Siphon | 2 HP, move 3, melee 1 + charge (up to 3) | units.json |
| Tidecaller | 2 HP, move 2, flood 2×2 within 3 | units.json |
| Dredger / Anchor / Choir singer ×3 | 5 / 14 / 8 each (24 total) | units.json |
| Maelstrom, then Engine | 8, then 6 | units.json |
| Houses per map | 2–5 (Millrace 2, weir 5, most 3) | `src/content/data/maps/*/*.json` |
| Starting Drowned | 3 on almost every regular map; bosses: boss + 1 beetle (mill-dam, blowhole), 3 singers (still-pool), Maelstrom alone (the-eye) | maps |
| Spawns | Reedwater `[1,0,0,0]`; Gale `[0,0,1,0]`; Fens `[0,0,0,1]`; Millrace `[2,1,0,0]`; mill-dam `[1]` + cycle `[1,1,0]`; blowhole `[1]` cap 1; the-eye `[0,1]` cap 1 | maps |
| Turn limit | 5 (regular); 0 = none (bosses, final) | maps |
| Storm-glass | 7 max for the run, −1 per house hit | `src/rules/run.ts:37` |
| Glass mend | +1 win, +2 clean win, +2 per core | `src/rules/run.ts:85–89` |
| Cores | 1 per region boss, so at most 3 of 6 upgrades | run.ts:settleBattle |
| Rewinds | 1 per battle | `src/rules/battle.ts:133` |
| Wet | 2 weather steps | `src/rules/almanac.ts:180` |
| Weather decks | Reedwater R4 G3 F2 S1 Fog1 C2 (and so on) | `src/content/data/regions.json` |
| AI weights | house +10, wright +6, Drowned −10; Engine: wright +6, Drowned −3 | `src/rules/drowned.ts:172–178, 273` |
| Run | 3 regions × (2 battles + boss) + the Bay = 10 fights | regions.json (`battles: 2`) |

**What the storm-glass does:** it is a single 7-point pool for the whole run. Every house hit (melee, lob, line, flood, dig, the Anchor's catch, or a bump into a house) takes 1. At 0 the run ends. Kills don't refill it; wins refill +1/+2. It is the main source of difficulty: a bad turn in fight 3 is still costing you in fight 9.

---

## 5. Simplifications with the biggest payoff (ranked)

1. **Losing a battle should not end the run.** Make the glass per battle (refilled each fight), or give the run "lives" (for example 3 retries), or let a lost battle be replayed from its start. This removes compounding loss, which is why the novice's 82–100% battles become a 1% run. Touches `run.ts:settleBattle`, `state.ts:lose`, `src/game/retry.ts`, the run flow and outcome UI, and the hub's `run_ended`.
2. **A shorter run:** 1 battle + boss per region (regions.json `battles: 1`, 7 fights), or 2 regions + the Bay. With #1 this gives a 20–30 minute arc. It's a data change.
3. **No friendly fire from the player's own lightning:** make Grounded baseline (wrights immune to Bolt; optionally to Squall too). That removes the nastiest surprise and frees an upgrade slot. One flag check in `damage.ts`.
4. **Bosses with one readable rule each, and less HP.** The Anchor's two-way drag, the Choir's alternating frost song with its 2-turn freeze, and the Maelstrom's diagonal ring are the hardest reading in the game and where the novice dies. Lower HP (Anchor 14 → about 8, singers 8 → about 4) and drop the second clause of each (one-way chain; flood only; ring without diagonals).
5. **One ability per wright:** cut Draft, so Osric is Gust only. That halves Osric's branching and removes "2–4 not 1" and "0 to wrights". Optionally Gust pushes only the first unit (then there is no farthest-first rule).
6. **A smaller weather deck:** Rain, Gust and Frost (maybe Squall as a pure hazard). Cut Fog (the only hidden information) and Calm (an invisible "next is wide" rule). One deck for every region. Wet lasts until the next weather.
7. **More forgiveness in a turn:** unlimited Rewind turn (the state is already snapshotted at `turnStart`), and undo of the last ability (previews are deterministic, so this is cheap). It's a casual staple: ITB itself has a turn reset.
8. **Trim the status and tile rules:** cut mire, frozen units sliding like pucks, the Siphon's lightning drinking, ice slides from pushes; merge rock and mountain. Every one of these is a sentence the player must hold while reading a preview.
9. **Sturdier wrights:** HP 3 → 4 or 5. With Grounded baseline this makes "all wrights down" rare, which leaves one fail state (houses).
10. **Cut deploy:** auto-place the wrights (keep drag-to-reposition as optional). That removes a phase and a tutorial step before the first real decision.
11. **Upgrades as plain power,** not new rules: for example "+1 Bolt damage" or "+1 move" instead of Arc's gap-jump exceptions. Every core always buys something (no mend-or-upgrade dilemma).
12. **Reveal the spawn kind** on its mark, and hide the order numbers unless they matter.

---

## 6. How hard a big change is in the code

**Easy (data only, validated by `src/content/validate.ts`):**
- HP, move, attack damage and ranges for every unit: `src/content/data/units.json`.
- Ability damage and ranges: `abilities.json` (the rules read `abilityDef(...).damage` and the ranges).
- Run length and decks: `regions.json` (`battles`, `deck`, `enemyPool`, `mapPool`).
- Map houses, terrain, starting units, spawns, `turnLimit`, `spawnCap` and `spawnCycle`: `maps/<region>/<id>.json`.
- All copy (tutorial cues, how-to cards, upgrade text): `text.json`, `upgrades.json`. Cues are capped at 12 words / 75 characters by the validator.
- Re-tune with the existing bots: `pnpm balance` (strong and novice, `BALANCE_PATCH` sweeps without editing files; `src/game/controller/bot.ts`).

**Medium (a hard-coded constant or a single branch in `src/rules`):**
- Glass max 7 (`run.ts:37`), the mend amounts (`run.ts:85–89`), rewinds per battle (`battle.ts:133`), bump damage (`force.ts:19`), Headwind steps (`abilities.ts:180`), wet duration (`almanac.ts:180`), Calm wide (`almanac.ts:132,218`), shatter +2 (`damage.ts`), AI weights (`drowned.ts`).
- Grounded as baseline: one check in `damage.ts` step 1, plus the upgrade list.

**Hard (cross-cutting, many files):**
- **The run-loss model** (#1): `rules/run.ts` (`settleBattle`, stages), `rules/state.ts:lose`, `rules/types.ts` (`RunState`, stages), `game/retry.ts`, `scenes/run/flow.ts` (689 lines) and `view.ts`, `ui/outcome.ts`, the save shape (`game/controller/save.ts`, with a migration), `stormwatch/reporter.ts` and `payload.ts` (`run_ended`), the daily (`game/daily/*`), and the rules tests.
- **Removing an ability, weather kind, enemy or tile:** they are string unions in `rules/types.ts` (`AbilityId` at line 36, `WeatherKind` at line 145), so a removal ripples through `rules/abilities.ts` / `almanac.ts` / `drowned.ts`, `render/intents.ts` (one table entry per intent kind, enforced by the type check), `render/overlays.ts` (1,440 lines), `fx/storm.ts`, `ui/hud.ts` (2,479 lines), `ui/words.ts` (956) and `readout.ts`, `game/tutorial/cues.ts`, `ui/howto.ts`, the bot, the content validator and `text.json`. **Cheaper route:** leave the union alone and stop using the kind in content (drop Fog and Calm from every deck, drop Draft from Osric's `abilities` list in units.json, drop the Siphon from enemy pools). That is data-only, and the HUD already builds buttons from the wright's ability list. Delete the code later.
- **Deploy removal:** the `phase: 'deploy'` state in `rules/battle.ts:128,366`, the tutorial's `deploy` cue, the HUD deploy flow, and the stacked-deploy warning (`render/stack.ts`). A cheap route: auto-confirm the default deploy in the scene (`scenes/battle.ts`) without touching the rules.
- **Boss redesigns:** `rules/bosses.ts`, `drowned.ts` (options and values), `render/intents.ts` (drag lanes, frost flood), `render/units/bosses.ts`, the boss audio, `ui/words.ts` boss words, and the boss fixtures.
- **Test and doc drag:** exact-number assertions live in `rules/rules.test.ts` (634 lines), `rules/situations/fixtures.ts` and `boss-fixtures.ts` (13 situations), the `review.*` property tests, `ui/hud.test.ts` (891), `ui/words.test.ts` (517), `game/tutorial/tutorial.test.ts` (410) and the e2e. docs/rules.md section ids (R-x.y) are cited from the types and fixtures. A rules change means updating fixtures, not fighting them. The property tests (preview equals apply, forecast equals the enemy phase) are worth keeping as the safety net.
- **The architecture is on the redesign's side:** the rules are pure, deterministic and data-driven (D-004); previews and forecasts are free (`previewAction`, `forecastTurn`); the HUD's words come from running the rules on a copy (hud4, words3), so copy follows rule changes automatically; and saves snapshot the turn start, so more undo is cheap.
