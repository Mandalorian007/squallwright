# Workstream: review

## Brief

You are the review lane of Squallwright.
- **Worktree:** .claude/worktrees/review, on branch ws/review. It is cut from ws/bosstune, which is main plus the bosstune lane, and is about to merge.
- **Read first:** CLAUDE.md, docs/workstreams/_common.md, docs/rules.md, docs/architecture.md, the tail of docs/DECISIONS.md (D-024 to D-026), and docs/workstreams/bosstune.md (R-12.20–26).
- **Your doc:** save this brief at the top of docs/workstreams/review.md, with your Log below it.

**Goal: an adversarial correctness review of the code paths that most recently changed, with the bugs you find fixed.** Focus on the game's P0 promise: the preview equals the result, and the rules are deterministic and pure.

1. **Region bosses in src/rules/.** Cover the Dredger's dig, the Anchor's chain (both ways, drag, bump, chasm fall, can't be frozen, 2×2 footprint) and the Choir's frost flood.
   - Hunt for edge cases: both chain ends catching the same unit, a drag into another unit, an edge, a house or the 2×2 itself, a frozen unit as a block, a dead unit mid-resolution, and the order of events.
   - Write property tests: random legal action sequences over many seeds on the boss maps, with preview(state, action) deep-equal to applyAction, the forecast shown at turn start equal to what the enemy phase does, and saves round-tripping.
2. **Run flow:** the region map, reward, upgrade, save, Continue, and the end screens emptying the save. Hunt for stale saves, double rewards, the stage machine accepting illegal actions, and the daily squall seeded differently from preview.
3. **spawnCycle and spawnCap:** check they are deterministic, that the forecast marks match the spawns, and that the cap counts marks correctly.

**For each finding:**
- Write a failing test first, then make the minimal fix.
- Rules files are fair game for real bugs. Note any rules.md divergence for the PM; don't edit contracts.
- Keep a findings table in your doc: severity, repro, fix commit.
- If something is a design question rather than a bug, list it as a question for the PM instead of changing it.

**Constraints**
- **Gate:** `pnpm check` and `pnpm build`.
- **Branch:** commit on ws/review only. Before handing back, run `git merge main`; ws/bosstune will be on main by then.
- **Dev port:** 5443, if you need it.
- **Processes:** stop only the processes you start.

**Hand back** a concise report: the findings by severity, what you fixed, and what is left open.

## Log

### Summary

I found no bug in `src/rules/`. Under random play on the real boss maps, whole runs through the stage machine, and one-board corner cases, the rules held every promise I could put to them: the preview equals the result, the forecast equals the enemy phase, the rules never mutate their input, a saved state behaves like the one in memory, and the spawn marks shown are the spawns that surface. So there is no rules fix in this branch; it adds tests only.

The one P0 is outside the rules and already known: the board and the tooltip do not yet show the Anchor's two-way chain truthfully (F1). It is in files of other lanes, so it is a request, not a fix.

### What I added (tests only)

| file | what it checks |
| --- | --- |
| `src/rules/review.property.test.ts` | Random legal play on the real content: 60 seeds each on mill-dam, blowhole, still-pool and the-eye with mixed upgrades, and 6 seeds on every other map. After every action: the input (deep-frozen) is not mutated; `previewAction` equals `applyAction` in state and events; a state that went through JSON gives the same legal list and the same result; the events alone rebuild what the board shows (`test/applier.ts`); on `endTurn` the forecast equals the real turn up to the round end (with Fog, up to the surface step) and every mark on the board surfaces or is blocked, in order, as the def it showed; unfreezable units are never frozen; nothing overlaps or stands where it can't; the spawn cap holds. Every seventh step a list of actions not in `legalActions` (wrong phase, wrong unit, off the board, half a tile, a string for a number, run actions) must be refused with a RangeError. A finished battle takes no action and forecasts nothing. |
| `src/rules/review.run.test.ts` | 73 whole runs through `chooseRegion`, the battles, `continue`, the core screen and the end. Battles are hurried by editing the state between actions (the Drowned lifted off, or the glass cut to one mark), but every action goes through `applyAction` with the same preview, purity and save checks. A finished battle is folded into the run once: totals, mending (1, or 2 clean), one core and one page per boss, `regionsDone` without repeats. The battle a run action starts is exactly `newBattle` of the map the run named at its start, with the run's glass and upgrades. No stage is a dead end; at every stage every action not offered is refused (run actions in a battle, battle actions outside one, `rewind` after a result, unknown regions and upgrades, `startBattle`). The same seed plays the same run. |
| `src/rules/review.bosses.test.ts` | 21 one-board cases, each also checking forecast equals result. The Anchor: killed by its first catch's bump, it throws no second chain; the telegraphed way goes first; a frozen wright takes 0, is not dragged and shields the house; Shatter on a frozen catch; a bite that kills drags nothing; a drag over ice slides into the Anchor for one bump; the chain passes a mountain and the catch bumps it; a flier crosses the chasm; the last wright dying to the first chain ends the battle before the second lands; only the lane's row is caught. The Dredger: digs ground only, digs under whoever stands in the line, stops at the edge, does not dig frozen. The Choir: frost skips fliers, bosses and the already frozen, ices under a flier, and a Drowned it freezes skips its own attack; a wright it freezes can act next turn. Spawns: the cycle turn by turn, marks placed equal marks surfaced, the same seed gives the same marks, a met cap draws no dice, a Fog-hidden mark counts toward the cap. |

Edge cases from the brief that cannot happen, by construction: both chain ends catching the same unit (the lanes are on opposite sides of the Anchor); a drag into another unit or a house (the drag runs back along the lane, and the catch was the first unit or house on it, so only terrain, the chasm or the Anchor itself can be in the way).

### Findings

| # | severity | what | repro | fix |
| --- | --- | --- | --- | --- |
| F1 | P0 (board truth), open, not my files | The Anchor's telegraph is drawn and worded as a one-way line. `src/render/overlays.ts` `case 'line'` draws only the `dir` lane, marks all four tiles as hit and shows no drag. `src/ui/words.ts` `case 'line'` says "Hits the 4 tiles east of it for 1." The rules throw the chain both ways, catch only the first thing on each lane and drag it. The forecast overlay (events) is right; the standing intent is not. | Blowhole, turn 1: the west (or south) lane has no signal marks, yet a house or wright there is hit at end of turn. | None here. bosstune already asked board3 and hud for this (bosstune.md, Requests); `intentTiles` in `drowned.ts` returns both lanes. Still open on main at 2a40666. |
| F2 | Low, open, not my file | The title's Daily Squall label and the squall it starts can differ. `src/main.ts` `toTitle` reads the date once for `dailyLabel` and again inside `onDaily`. | Leave the title open across 00:00 UTC, then press the daily: the button says #N, the battle and its card are #N+1. | None here. Suggested: read the date once in `toTitle` and use it for both, or refresh the label when the day turns. |
| F3 | Low, open, not my file | After the battle that ends a run, the save still holds the ended run until the run scene's end screen opens. "Quit to title" from the result panel (or a reload there) leaves a Continue that says "the end of the run"; it opens the end screen, which then empties the slot. | Lose a run's battle, press "Quit to title" on the result panel. | None here. It is safe (no reward is taken twice, the slot is emptied on the next visit), so this may be as intended; see Q3. |
| F4 | Low (designer note), open, not my file | `src/content/data/maps/reedwater/mill-dam.json` `teaches` says the Dredger "digs a line of three"; its line is 4 (5 wounded). Not shown to players. | Read the file against `units.json` dredger `attack.length`. | None here: one word, for the content owner. |

Nothing was found in: the stage machine (no illegal action accepted, no double reward, no dead end), saves round-tripping through JSON at any point of a battle or run, `spawnCycle` and `spawnCap` (deterministic, forecast marks equal spawns, cap counts living non-boss Drowned plus marks, hidden ones included), or the daily's seeding (`dailySetup` is pure in the date; "Play it again" reuses the same setup; the daily never touches the run slot).

### rules.md divergences for the PM

- R-11.7e and the unit table still describe the old Anchor (12 HP, freezable, a single line, damage 0). The code is bosstune's R-12.20 to R-12.26: 16 HP, `freezable: false`, a two-way chain that bites for 1.
- R-11.3 does not mention `spawnCycle` or `spawnCap`.
- Worth a sentence in R-12.21: the `attack` event of a two-way chain lists both lanes' tiles even when the Anchor dies on the first end and the second never fires.

### Questions for the PM

- **Q1. The Choir's frost on a wright does nothing to the wright.** The song freezes in the Drowned step and everything thaws at the round end of the same turn, so the wright acts normally next turn. While frozen it takes 0 from later attacks that turn and resists pushes, so being sung at is a small gift. The AI scores it +2 as if it were a threat, and the forecast (which stops before the round end) shows the wright frozen. Likewise a Drowned standing in the song is frozen before its own attack and skips it. Is that the intent, or should a frost-song freeze last through the next player turn?
- **Q2. "New run" on the title overwrites a run in progress without asking.** `newRun` in `src/main.ts` writes the new run straight into the slot. Should it ask first when Continue is offered?
- **Q3. F3 above:** should the battle scene empty the slot as soon as the run ends, so the title never offers "the end of the run"?
- **Q4. The chain ignores terrain** (it passes rocks, mountains and chasms to its first unit or house). bosstune wrote it so; it reads a little odd against a mountain. Confirming it is intended.
- **Q5. A win check does not come before the Drowned finish acting.** If a boss dies in the weather step the battle is won at once, but if it dies during the Drowned step (the Anchor's bump) the rest of the Drowned still act first and can empty the glass. This matches R-10.4 and R-10.5; noting it because the new bump makes it reachable.

### Requests

- **board3 / hud (F1):** draw both lanes of a `both` line, each to its first catch, with the drag; word the tooltip as a chain ("Its chain runs N tiles both ways. Each end catches the first thing: 1 damage, dragged D tiles toward it; a house is hit."). Until then the board breaks non-negotiable 2 on Blowhole.
- **Shell owner (F2, Q2, Q3):** `src/main.ts`, as above.
- **Content owner (F4):** `mill-dam.json` `teaches`: "three" should be "four".

### Verified and assumed

- **Verified by test:** everything in the table of tests above, on the real content, in Node.
- **Verified by reading only:** the scenes' save handling (`src/main.ts`, `src/scenes/battle.ts`, `src/scenes/run/`, `src/game/controller/`), the daily's setup, and F1 to F4. I did not run the game in a browser or the e2e suite; this branch changes no shipped code.
- **Assumed:** the engine save store writes what it is given (its own tests cover that).

### Gate

- `pnpm check`: pass (see the hand-back for counts).
- `pnpm build`: pass.
- `git merge main` (2a40666) done before the final gate.

## Log 2: the PM's rulings, implemented

The PM ruled on the first hand-back: Q1 yes (the freeze carries over), F2 fix, F3 yes (empty the slot in the battle scene), F4 fix, Q2 left for the clarity lane, Q4 and Q5 intended and to be pinned by tests. This round changes shipped code, so it was gated with e2e.

### What changed

| ruling | change | files | test |
| --- | --- | --- | --- |
| Q1 | A wright frozen by the Choir's frost song stays frozen through the next player turn: no move, no ability, takes 0, can't be pushed. It thaws at the end of that turn. A Drowned the song freezes, and anything frozen by Rime or the Frost card, thaws at the round end of the same turn as before. | `src/rules/types.ts`, `src/rules/bosses.ts` (`frostSong`), `src/rules/battle.ts` (round end) | `src/rules/review.bosses.test.ts`: "a wright frozen by the song stays frozen through the next turn, shielded, then thaws" (written first, failed on the old thaw), "the song holds wrights only", "Rime and the Frost card are as before". The random walks (`review.property.test.ts`) still pass: preview equals apply, events rebuild the board, saves round-trip. |
| Q1, the board | The singer's intent line now says so: "Frost on a 2×2 patch: 1 water tile turns to ice. Wren freezes, and stays frozen through your next turn." The inspect panel of a frozen wright reads "Frozen: can't move or act, can't be hurt. Thaws when this turn ends." (true for every freeze a player can inspect on their own turn), or "Stays frozen through your next turn." while the Drowned's turn that froze her is still playing. The wright's card already says "Frozen" and its abilities are already off. | `src/ui/words.ts` (`frostWords`), `src/ui/hud.ts` (inspect line) | `src/ui/words.test.ts`: "the Choir's frost names the ice and who freezes" (one wright, and a wright with a Drowned). |
| F2 | `toTitle` reads the UTC date once; the Daily Squall label and the squall it starts use the same date. | `src/main.ts` | By reading; no test rig exists for `main.ts`. |
| F3 | The battle scene empties the save slot as soon as a run's battle ends the run (won or lost), and no longer writes the ended run back on Continue. The run scene's own emptying stays, for saves written by older builds. | `src/scenes/battle.ts` (`battleOver`, `exit`) | `tests/e2e/runwire.spec.ts`: "the slot is emptied as the run ends, before the end screen". It stages a last stand (one glass, a beetle on a house), loses, reloads from the result panel and expects no Continue; then loses again and checks Continue still opens the end screen. It failed before the fix. The older runwire test did not depend on the old behaviour (it stages an ended save by hand, which the run scene still clears) and is unchanged. |
| F4 | mill-dam `teaches`: "a line of three" is now "a line of four". | `src/content/data/maps/reedwater/mill-dam.json` | None (designer note, not shown to players). |
| Q4 | Pinned: the chain flies over rock, mountain, chasm and water to its first unit or house, and leaves the terrain as it was. | tests only | `review.bosses.test.ts`, "review: rulings pinned", two cases. |
| Q5 | Pinned: a boss that dies in the Drowned step does not stop the Drowned still to act; they can hit a house, and if that empties the glass the battle is lost though the boss is dead. | tests only | `review.bosses.test.ts`, "review: rulings pinned", two cases. |

### Change to `src/rules/types.ts` (PM-only file, changed under the Q1 ruling)

There was no frozen-duration mechanism: `Unit.frozen` is a boolean and the round end thawed everything. The smallest additive change is one optional field on `Unit`:

```ts
/**
 * Wrights only, set by the Choir's frost song (R-11.7f): the ice holds through the coming round
 * end, so the wright stays frozen for the whole next player turn and thaws at the end of it.
 * Absent otherwise.
 */
iceHolds?: true;
```

- `frostSong` sets it when the unit it freezes is a wright.
- The round end deletes it and skips that unit's thaw once; the next round end thaws it as usual.
- No event changed: the wright simply gets no `thaw` at the first round end, so anything that follows the events (render, audio, the test applier) keeps it frozen without knowing about the field.
- Old saves load unchanged: the field is optional and absent on every unit they hold.
- Nothing else in `types.ts` changed.

**Note on the event cause.** The Frost card and the song both emit `freeze` with cause `frost`, and only the song holds a wright. A reader of events alone can tell them apart only by the step (`weather` or `drowned`). If a lane ever needs to, a cause of its own for the song would be cleaner, but that changes an existing event, so I left it. PM's call.

### Proposed text for `docs/rules.md` (PM-only, not edited)

- **R-8.2 Thaw**, add: "Exception: a wright frozen by the Choir's frost song (R-11.7f) does not thaw at that round end. It stays frozen through the next player turn and thaws at the round end after it (`Unit.iceHolds`)."
- **R-11.7f**, after "freezes (`freeze`, cause frost)": "A wright frozen this way stays frozen through the next player turn (R-8.2)."

### Balance after Q1 (`pnpm balance -- 300`, the existing bot)

| line | bot wins | note |
| --- | --- | --- |
| still-pool (boss, from a full glass) | 99% (296 of 300; 4 lost to an empty glass) | 99% before. Glass lost 2.1 a battle (1.9 before), 10.2 turns. Above the 90% floor, so nothing was retuned. |
| The Rime Fens as played | 80% | |
| Full run, real route | 49% | Inside the 45-65% target. Of the 153 runs lost: 79 at a boss, 70 at a regular battle, 4 at the final. |

The bot does not plan around the song (it does not step off water on an even turn), so a player who reads the telegraph will lose fewer turns to it than these numbers do.

### Gate (round 2)

- `git merge main` (c20b904) into `ws/review`, then:
- `pnpm check`: pass (65 test files, 648 tests; boundaries and check-public ok).
- `pnpm build`: pass (check-dist ok).
- e2e under the lock, `NODE_ENV=development`: `runwire.spec.ts`, `run-flow.spec.ts`, `battle.spec.ts`: 36 passed, none skipped or flaky. The new runwire test was also run once with the F3 fix removed and failed there (Continue still offered).
- Not verified in a browser by hand: the new inspect-panel line and the singer's intent line (unit-tested for the words, not looked at on screen).
