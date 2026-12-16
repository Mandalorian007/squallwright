# Workstream: balance2

## Brief

You are the balance2 lane of Squallwright.

- Worktree: .claude/worktrees/balance2, branch ws/balance2, off origin/main.
- Read CLAUDE.md, docs/workstreams/_common.md, docs/design.md, docs/rules.md, the tail of docs/DECISIONS.md (D-024 to D-026), docs/workstreams/bosstune.md and the critic2 log.
- `pnpm balance -- 300` runs the bot across the real routes. Scripts that load game modules use Vite's runnerImport; see `load()` in scripts/balance.ts.

**Problem.** The hand critic found difficulty spikes. Weir is trivial (3 Drowned); then the Dredger drained the glass from 7 to 2. A full run takes 70 to 90 minutes by hand, long for a phone. Bot win rates near 100% on most maps hide the difficulty a person meets.

**Goals.**
1. **A human-proxy difficulty measure.** Add a weaker "novice" bot setting: greedy, one-ply, sometimes ignores threats. Report per-map win rate and glass loss for both bots.
2. **A smooth curve.** Within each region: battle 1 easier, battle 2 harder, then the boss. Region order is free, so each region's first battle should be gentle. Tweak spawns, schedules, spawnCycle and spawnCap, maps' houses and terrain, boss HP. Keep the route at 45 to 65% for the strong bot (D-026). Report novice numbers too. Target: the novice wins the first battle of any region at least 70% of the time.
3. **Session length.** Estimate minutes per battle from turn counts at 40 to 60 s per player turn by hand. Propose, without implementing, structural changes that bring a full run nearer 45 to 60 minutes. That is a PM decision.

**Coordination.** The review lane is changing the Choir's frost so a frozen wright stays frozen through the next player turn. When it merges, `git merge main` and re-measure still-pool.

**Owns.** `src/content/data/maps/**`, unit stats in content, `scripts/balance.ts`, and the bot's novice mode in `src/game/controller/bot.ts`. Do not edit src/rules.

**Gate.** `pnpm check` and `pnpm build`. The runwire e2e under the lock: its seed 22 must still win the Reedwater. Commit on ws/balance2 only. `git merge main` before hand-back.

**Added mid-task (PM, from qa).** The final (the-eye) is the easiest fight in the run: no other Drowned, no house threat, both hand wins lost no glass, while the Anchor and the Choir each cost 3. Propose a fix with numbers within the lane's files.

## Log

### What landed

1. **The novice bot** (`BotOptions.skill: 'novice'`, `chooseNoviceAction` in src/game/controller/bot.ts). It casts the best ability it has from where it stands before it thinks of moving, samples 3 moves per wright (the strong bot: 4, and every move against a boss), is blind to the forecast on 35% of its decisions, adds noise to every score, and never undoes or rewinds. When it is paying attention it walks toward the Drowned about to hit a house. The strong bot is unchanged: the branch sits before its first rng draw, and a test pins that.
2. **`pnpm balance` reports both bots.** New: a Difficulty table (both bots side by side per map, with "novice lost 2+" and hand minutes), a by-position table for the real route (reached, won, glass going in, glass lost, turns), a session-length line, and a "gentler map first" route line that simulates an ordered draw. Flags: `--bot=strong|novice|both`, `BALANCE_PATCH='{"maps":{...},"units":{...},"regions":{...}}'` to patch content for a sweep without editing files.
3. **Content.**
   - mill-dam: surfacing Drowned are beetles only (was beetle 2 : spitter 1). The spitters lobbed at houses from behind the Dredger, which a new player cannot answer while chasing the boss.
   - still-pool: the starting beetle at (6,7), next to the house at (7,6), is gone. It hit that house from turn 1.
   - ice-road: `spawnSchedule` [1,0,0,0] to [0,0,1,0]. black-ice: [1,1,0,0] to [1,0,0,0].
   - the-eye (the final): `spawnSchedule` [0,0,0,0,0,0,0,1] to [0,1] with `spawnCap` 1, and its `teaches` line rewritten to match. From turn 2 one Drowned surfaces at a time; the next comes only when the last is gone.
   - The Anchor: HP 16 to 14 (PM ruling). It is wounded at 7, not 8.
4. **Tests that pinned the Anchor's HP** (PM-authorized, outside the lane): src/ui/hud.test.ts and src/ui/words.test.ts now read the Anchor's HP and its wounded mark from content instead of the literals 16 and 8.

### How to see it

- `pnpm balance -- 300` (about 6 minutes for both bots). `pnpm balance -- 150 --bot=novice mill-dam` for one map.
- The "before" columns below are the same script with the old content patched back in through `BALANCE_PATCH`, on merged main, so both sides use the same rules and the same novice.

### Results (300 seeds, merged main with the review lane's frost change)

Per map, from a full glass. S = strong bot, N = novice. Glass is the mean lost.

| Map | Kind | S wins | N wins before → after | S glass before → after | N glass before → after | Turns |
|---|---|---|---|---|---|---|
| millrace | battle | 100% | 99% | 1.0 | 1.4 | 5.0 |
| reedbeds | battle | 100% | 100% | 0.8 | 1.0 | 5.0 |
| sluice | battle | 100% | 100% | 1.2 | 1.6 | 5.0 |
| the-cut | battle | 100% | 100% | 1.4 | 1.9 | 5.0 |
| weir | battle | 100% | 98% | 1.6 | 2.8 | 5.0 |
| **mill-dam** | boss | 99 → 100% | **81 → 88%** | 1.7 → 1.3 | **4.1 → 3.4** | 8.8 → 7.5 |
| sea-wall | battle | 100% | 98% | 1.8 | 2.2 | 5.0 |
| the-stair | battle | 100% | 100% | 2.4 | 2.4 | 5.0 |
| windbreak | battle | 100% | 100% | 1.8 | 1.8 | 5.0 |
| needles | battle | 100% | 97% | 1.6 | 2.4 | 5.0 |
| the-light | battle | 99% | 99% | 1.8 | 2.1 | 5.0 |
| **blowhole** | boss | 98 → 99% | **51 → 71%** | 1.7 → 1.2 | **5.8 → 5.0** | 8.3 → 7.2 |
| lantern-mere | battle | 100% | 100% | 2.1 | 2.3 | 5.0 |
| **ice-road** | battle | 99 → 100% | 97 → 98% | 2.0 → 1.7 | **3.1 → 2.3** | 5.0 |
| floodmeadow | battle | 99% | 97% | 2.3 | 2.6 | 5.0 |
| reed-maze | battle | 99% | 99% | 2.0 | 2.8 | 5.0 |
| **black-ice** | battle | 100% | 95 → 99% | 2.2 → 1.7 | **3.0 → 2.2** | 5.0 |
| **still-pool** | boss | 99% | **21 → 74%** | 2.1 → 1.8 | **6.5 → 4.5** | 10.2 → 8.7 |
| **the-eye** | final | 99% | 39 → 35% | **0.2 → 1.4** | 2.6 → 4.8 | 7.0 → 7.9 |

The real route by position, strong bot (won it / glass lost there):

| Battle | Before | After |
|---|---|---|
| 1 battle | 100% / 1.3 | 100% / 1.3 |
| 2 battle | 99% / 1.3 | 99% / 1.3 |
| 3 mill-dam | 93% / 1.9 | 98% / 1.4 |
| 4 battle | 99% / 1.9 | 98% / 1.8 |
| 5 battle | 92% / 1.9 | 92% / 1.8 |
| 6 blowhole | 91% / 1.3 | 96% / 1.0 |
| 7 battle | 94% / 2.1 | 97% / 1.8 |
| 8 battle | 88% / 2.0 | 95% / 1.7 |
| 9 still-pool | 80% / 2.1 | 91% / 1.7 |
| 10 the-eye | 97% / 0.2 | 97% / 1.4 |

The same, novice (won it / glass lost there / runs that reached it of 300):

| Battle | Before | After |
|---|---|---|
| 1 battle | 100% / 1.6 / 300 | 100% / 1.6 / 300 |
| 2 battle | 97% / 1.7 / 299 | 97% / 1.7 / 299 |
| 3 mill-dam | 60% / 3.6 / 291 | 73% / 3.0 / 291 |
| 4 battle | 94% / 2.2 / 176 | 95% / 2.1 / 213 |
| 5 battle | 83% / 2.0 / 166 | 85% / 2.1 / 202 |
| 6 blowhole | 22% / 4.1 / 138 | 35% / 3.7 / 172 |
| 7 battle | 70% / 3.1 / 30 | 92% / 2.1 / 60 |
| 8 battle | 52% / 2.4 / 21 | 82% / 2.3 / 55 |
| 9 still-pool | 0% / 3.3 / 11 | 36% / 2.9 / 45 |
| 10 the-eye | none reached | 25% / 3.8 / 16 |

Run lines:

| | Before | After |
|---|---|---|
| Full run, real route, strong | 49% | **69%** (band 45 to 65%; it was 59% with the Anchor at 16) |
| Strong runs lost by kind | boss 79, battle 70, final 4 | battle 51, boss 36, final 6 |
| Full run, novice | 0% | 1% |
| Reedwater as played, strong / novice | 92% / 59% | 97% / 71% |
| Gale Cliffs as played, strong / novice | 83% / 21% | 89% / 32% |
| Rime Fens as played, strong / novice | 80% / 8% | 86% / 37% |

Against the targets:
- **Route 45 to 65% for the strong bot:** 69%. **Not met.** Before the Anchor change it was 59%. The Anchor at 14 was ruled on this lane's estimate of about 64%, taken from an HP 13 run; the estimate was wrong. A Gale Cliffs run that survives the Anchor now carries more glass into everything after it (positions 7 to 9 each rose 2 to 6 points). Measured ways back, strong bot, 300 seeds, none of them landed:

  | Change on top of the Anchor at 14 | Strong route | What it costs |
  |---|---|---|
  | nothing (landed) | 69% | over the band |
  | the Anchor at 15 instead | 66% | novice wins blowhole 61%, not 71% |
  | ice-road back to [1,0,0,0] | 67% | novice glass there 2.3 to 3.1 |
  | black-ice back to [1,1,0,0] | 67% | novice glass there 2.2 to 3.0 |
  | both Rime Fens schedules back | 65% | both of the above |
  | a second starting beetle at blowhole (0,3) | 60% | novice wins blowhole 48%, which undoes the Anchor change |
  | blowhole `spawnCap` 1 to 2 | 52% | strong loses 2.7 glass there, not 1.2; novice not measured |
- **Novice wins a region's first battle at least 70%:** every regular map is 97 to 100% from a full glass; on the route, positions 1, 4 and 7 are 100%, 95% and 73%. Met, and it was met before this lane too. The first battles were never the problem.
- **Bosses still end most lost runs (bosstune's target):** no longer true for the strong bot (battle 51, boss 36). It is very true for the novice (boss 219 of 296).
- **Smooth curve:** better at all three bosses. The Anchor is still the steepest step for the novice: on the route it wins blowhole 35% (from 22%) and loses 3.7 glass there (from 4.1).

### The novice as a measure

- Calibration point: the critic lost 5 glass to the Dredger by hand; the novice lost 4.1 on the same content. The critic called weir trivial, and the novice loses 2.8 there, its worst Reedwater battle, so the novice is harsher than a careful person on regular maps.
- The novice / strong glass ratio is 1.0 to 1.9 on battles and 2.5 to 3.5 on bosses. Pressure nobody can answer (the-stair's spitter, lantern-mere's siphon) costs both bots the same. Pressure that needs a plan costs the novice far more.
- Who hits the houses in a boss fight, per fight, novice vs strong (old content): mill-dam: Dredger 2.4 vs 1.3, spitters 1.1 vs 0.3, beetles 0.5 vs 0.0. blowhole: the Anchor itself 4.4 vs 1.6, the Drowned 1.5 vs 0.3. still-pool: the starting beetle 3.3 to 4.0 vs 0.0, the singers' floods 2.0 vs 1.6.
- Sweep of the blindness setting (150 seeds, current content, novice glass lost at blind 0 / 0.35 / 0.7): millrace 1.1 / 1.4 / 2.0, weir 2.0 / 2.8 / 4.6, ice-road 2.0 / 2.3 / 3.1, mill-dam 3.4 / 3.4 / 3.4. Blindness moves the regular maps and does nothing in a boss fight, where shallow search is what hurts. With noise 0 at blind 0.35: 1.3, 2.6, 2.3, 3.4. 0.35 was kept because it puts the Dredger near the critic's hand result without making weir absurd.
- The novice wins about 1% of full runs. Read its per-battle numbers, not its run line: a first-run player learns across ten battles, and the novice does not.

### The final (the-eye)

The qa finding is right in the numbers: before, the strong bot lost 0.2 glass there and the fight had no Drowned until turn 8, by which time it was over (7.0 turns). The fight is very sensitive to escorts, because the houses sit in the corners and the wrights must stay off the ring. 150 seeds from a full glass, strong wins / novice wins / strong glass / novice glass:

| Variant | S wins | N wins | S glass | N glass |
|---|---|---|---|---|
| as it was | 99% | 36% | 0.2 | 2.7 |
| **[0,1], cap 1 (landed)** | 99% | 33% | 1.4 | 4.8 |
| [0,0,1], cap 1 | 97% | 37% | 1.1 | 4.3 |
| one spawn on turns 4 and 8 | 98% | 35% | 0.5 | 3.8 |
| one spawn on turns 3, 6, 8+ | 93% | 30% | 1.3 | 4.4 |
| every other turn from 2, no cap | 92% | 28% | 2.2 | 5.5 |
| every turn from 3, no cap | 85% | 23% | 3.2 | 5.4 |
| one starting beetle at (7,3) | 97% | 28% | 2.7 | 5.4 |
| one starting spitter at (7,3) | 98% | 23% | 2.4 | 6.0 |
| starting beetle (7,0) and spitter (4,7) | 93% | 7% | 3.5 | 6.5 |
| two starting beetles (7,0), (7,7) | 65% | 3% | 5.3 | 6.7 |

The landed variant costs the strong bot about what a region boss costs (1.5 on the route, bosses 1.4 to 1.8) and keeps its win rate (98%). There is always exactly one Drowned to push into the mouth, which is the fight's own lesson. The route moved from 60% to 59% (measured with the Anchor still at 16). Starting escorts are too swingy: they reach a corner house before a wright can. This reverses the "lightened for the run" note of D-024, so it needs a line in DECISIONS (Proposed decisions 1).

### Session length

At 40 to 60 s per player turn (the brief's figure):

| Fight | Turns | Minutes |
|---|---|---|
| A regular battle (turn limit 5) | 5.0 | 3 to 5 |
| mill-dam | 7.5 | 5 to 8 |
| blowhole | 7.2 | 5 to 7 |
| still-pool | 8.7 | 6 to 9 |
| the-eye | 7.9 | 5 to 8 |
| A won run (10 fights) | 56 | 37 to 56, before the screens between battles |

The critic measured 70 to 90 minutes for such a run, which is 75 to 95 s per turn all in. So turn counts already fit the 45 to 60 minute target at a practised pace; the overrun is a new player's thinking time plus nine sets of between-battle screens.

### Proposed decisions (PM)

PM rulings after the first hand-back: 1 stays, and the PM records that it reverses D-024's note. 2, 3 and 4 are declined for now, because saves between battles make a phone session one battle (3 to 9 minutes) and the run works as a multi-session arc; to be revisited after the next playtest. The Anchor goes to 14.

1. **The final has company.** the-eye spawns one Drowned at a time from turn 2 (landed in content; amend D-024's "lightened" note or revert the file).
2. **One battle per region, not two** (`battles: 1` in regions.json, a content change). Measured with `BALANCE_PATCH` at 200 seeds: a won run is 41 turns (27 to 41 min at 40 to 60 s; about 51 to 65 min at the critic's pace) across 7 fights and 6 between-battle screens instead of 9. The strong bot then wins 81%, because it loses the three battles that drain glass before each boss, so it needs a retune to get back under 65%: one fewer mend, or harder bosses. This is the only change measured that gets a first-time run under an hour.
3. **Four-turn battles** (`turnLimit` 5 to 4 on the 15 regular maps): saves 6 turns, about 4 to 6 minutes. Not measured. It also shrinks the window in which the schedules land, so every map would want a pass.
4. **Play the gentler drawn map first.** `regionMaps` shuffles the pool, so content cannot say which battle comes first. Simulated in the balance script by sorting each region's two drawn maps by novice glass lost: the novice's first battle costs 1.3 glass instead of 1.6 and its second 2.1 instead of 1.7, which is the battle 1 easier, battle 2 harder shape the brief asks for. With the Anchor at 16 win rates did not move (strong 62% vs 59%, within noise). With the Anchor at 14 the ordered draw reads 62% against 69% for the real route, a gap this lane has not explained. Needs a rules and contract change: for example `MapDef.tier?: 1 | 2`, with `regionMaps` ordering the drawn maps by tier. Cheap, but it only shapes the curve; it does not make the run easier.

### Verified vs assumed

Verified:
- `pnpm check` passes (68 files, 693 tests) and `pnpm build` passes, on the final content with the Anchor at 14, after `git merge origin/main` (39c6a68).
- runwire e2e under the lock: 10 of 10 passed on the final tree (the Anchor at 14, origin/main at 39c6a68 merged). Seed 22 still wins the Reedwater through mill-dam.
- Every number above is from 300 seeds unless it says 150 or 200.
- The review lane's frost change is merged. It did not move still-pool for either bot on the old content (strong 1.9 to 2.1 glass, novice 6.4 to 6.5, inside noise).

Assumed, not checked:
- Nobody has played the changed maps by hand. The novice stands in for a person, with the limits above.
- The frost change may hurt a person more than it hurts the bots, which rarely stand a wright in the Choir's flood.
- No other lane's e2e spec was run. None names the-eye's schedule, but the full gate has not run on this branch.
- At 300 seeds a route win rate carries about 3 points of sampling noise either way.

### Open issues

- The strong route is 69%, over D-026's band, since the Anchor went to 14. The table under "Against the targets" lists the measured ways back; the PM picks.
- The Anchor is still the novice's steepest step (35% on the route).
- The strong bot now loses more runs in regular battles than at bosses, against bosstune's target.
- weir reads as hard for the novice (2.8) and trivial by hand. Left alone; the hand result wins.
- Gale Cliffs has no gentle map for an ordered draw to pick first: its pool spans 1.8 to 2.4 novice glass, where Reedwater spans 1.0 to 2.8.

### Requests

1. Done: the Anchor's HP (PM ruled 14 and authorized the three test edits).
2. **`MapDef.tier` and an ordered draw in `regionMaps`** (src/rules/types.ts, src/rules/run.ts), if proposed decision 4 is taken. Declined for now.
3. **`battles: 1`** in src/content/data/regions.json, if proposed decision 2 is taken, followed by a retune in this lane. Declined for now.
4. Done on main: the two stale lines in `stageLastStand` were already gone after `git merge origin/main`, so this lane did not touch tests/e2e/runwire.spec.ts.
