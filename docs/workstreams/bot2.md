# bot2 · Branch: ws/bot2 · Base: main fef6b93 · Port: none
Owns: `src/game/controller/bot.ts`, `bot.test.ts` and this doc.
Decisions: D-022, D-024, D-025. Rules: R-11.8, R-12.

**Goal.** The bot finishes boss fights like a competent player, so balance numbers are honest.

1. **Boss stalls.** On blowhole and still-pool about 3% of seeds run 250+ actions (the worst is 500 turns). The real route's worst run is 2463 actions. Find out why the bot can't finish the Maelstrom: freezing, pushing it, never committing damage? Add a boss-finishing heuristic. Target: no boss battle over 150 actions across 300 seeds of every boss map.
2. **Re-run balance.** Run `pnpm balance -- 300` and report the boss rows plus the "Full run, real route" line, before and after. Better bot play will raise wins. If the full run goes above 65%, say which content knob the bay lane suggested (restore blowhole's turn-3 spawn, then still-pool's turn-5 spawn). Do not retune content yourself; report it.
3. **Lint warning.** Fix the long-standing Biome warning in bot.ts (optional chain).
4. **Tests.** Add a boss-length bound in bot.test.ts. Keep the real-route tests fast (under about 30 s).

Owns: src/game/controller/bot.ts, bot.test.ts, and your doc. A bosses lane is designing new region bosses in rules and content; keep the heuristic generic (boss = `def.boss` or size-2, as the rules define), not Maelstrom-specific.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/bot2 only, never touch main.

## Log

### Why the bot stalled
Every long boss fight I traced (300 seeds each of mill-dam, blowhole, still-pool and the-eye) had the same cause: **Wren was down**. She is the only wright who can hurt a boss in phase 1.
- With Wren down and the Maelstrom in phase 1, nothing the squad does can damage it: a unit pushed into the mouth is eaten, and Drowned avoid hitting bosses. Only a Squall card landing on the footprint can. Hesper froze the Maelstrom every turn (safe, so the bot liked it), and the fight ran until the weather finished it: up to 1374 turns (blowhole seed 118, 3236 actions).
- With Wren down in phase 2, the Engine can only be bumped, and the bot scored bumping a wright into it as a loss (−6 for the wright, +2 for the Engine).
- How Wren went down:
  - **Careless moves.** When no ability was worth taking, the bot returned the best of 4 sampled moves even when all four were bad. On blowhole seed 8 it walked Wren into the Maelstrom's ring at turn 1 and she was eaten.
  - **Acting before moving.** The bot takes any positive ability from where a wright stands, and acting ends movement. Against the Engine, Wren bolted from a tile its strikes were aimed at, then couldn't step off it.
- It was never freezing too early or pushing the boss: the boss-freeze rule held, and the boss is braced.
- The-eye never stalled, because the surfacing from turn 8 ends the fight one way or the other.

### What landed
`src/game/controller/bot.ts`. The changes apply only while a boss is on the board; regular battles play exactly as before (same rng draws, identical balance rows).
- `isBossUnit(b, u)`: a size-2 Drowned, or, in a boss or final battle, a Drowned of a kind not in the battle's `enemyPool`. The bot can't see content, so it uses what the state shows: bosses are placed by the map and never spawned. This covers the bosses lane's size-1 bosses (the Dredger, the Choir's singers) without naming them. `bossInPlay(b)` checks for any boss unit.
- **Move before acting.** If the best ability belongs to a wright that hasn't moved, the bot also scores every move for that wright plus the best ability after it. If moving first scores higher, it moves. This is the change that matters most (see the ablation).
- **Every move, never worse.** In a boss fight it scores all of a wright's moves, not 4 samples, and makes a move only if the move doesn't leave the wrights worse off (score ≥ 0). Otherwise it ends the turn.
- **Lean toward the boss.** Each tile closer to the nearest boss adds 0.5 to a move's score, so wandering drifts into bolt range. This is well below any threat cost (6 for a wright hurt).
- **Boss damage is worth finishing.** `BOSS_DAMAGE = 7` per point of damage to a boss (other Drowned stay at 2), so bumping a wright into the Engine for 1 is worth it when nothing else can reach. A preview that wins the battle scores +500.
- The Biome `useOptionalChain` warning is fixed (`if (target?.size !== 2)`).

`bot.test.ts`, 3 new tests (19 in the file):
- `isBossUnit`: size 2; a size-1 boss outside the pool; a pooled Drowned, a wright and a regular battle are not bosses.
- `scorePreview`: a 1-for-1 bump into a boss scores above 0; a won battle scores above 400.
- **Boss length bound:** every boss and final map (`kind !== 'battle'`), 12 seeds each, as `pnpm balance` plays them. Every fight ends won or lost in under 150 player actions, and more than half are won. It takes about 0.8 s.

### Ablation (300 seeds per map, boss battles alone)
| Bot | blowhole won / max actions | still-pool | mill-dam | the-eye |
|---|---|---|---|---|
| main (before) | 97% / 3236 | 95% / 1027 | 95% / 1549 | 82% / 67 |
| **bot2** | **100% / 73** | **100% / 102** | **100% / 115** | **99% / 94** |
| bot2 without move-before-acting | 100% / 193 | 100% / 1487 | 92% / 552 | 95% / 59 |
| bot2 with boss damage at 2, no win bonus | 100% / 86 | 100% / 70 | 100% / 95 | 99% / 101 |
| bot2 sampling 4 moves | 100% / 87 | 100% / 204 | 100% / 91 | 99% / 94 |

- Move-before-acting does most of the work. Exhaustive moves remove the last tail (one still-pool fight at 204). The boss-damage weight hardly matters for length; it is there for the Wren-down-in-phase-2 case, which is now rare.
- Over 300 seeds of every boss map, no fight runs over 150 actions. The longest is 115 (mill-dam).

### Balance (`pnpm balance -- 300`)
Regular battle rows are identical before and after. The boss rows:

| Map | Kind | Before: wins | After: wins | Before: turns | After: turns | Before: actions | After: actions | Before: glass lost | After: glass lost | Ends after |
|---|---|---|---|---|---|---|---|---|---|---|
| mill-dam | boss | 95% | **100%** | 23.1 | 8.8 | 70.6 | 49.6 | 0.9 | 0.2 | bossDefeated 300 |
| blowhole | boss | 97% | **100%** | 23.2 | 6.8 | 69.5 | 36.1 | 0.0 | 0.0 | bossDefeated 300 |
| still-pool | boss | 95% | **100%** | 28.5 | 7.9 | 80.4 | 44.3 | 0.5 | 0.0 | bossDefeated 300 |
| the-eye | final | 82% | **99%** | 8.4 | 7.0 | 33.9 | 37.9 | 1.3 | 0.2 | engineBroken 297, glassEmpty 3 |

Full runs:

| Run | Before: won | After: won | Before: actions (mean / max) | After: actions (mean / max) |
|---|---|---|---|---|
| Reedwater as played | 93% | 98% | 117 / 649 | 98 / 142 |
| Gale Cliffs as played | 92% | 94% | 132 / 3046 | 86 / 153 |
| Rime Fens as played | 87% | 93% | 120 / 794 | 93 / 181 |
| Drowned Bay as played | 76% | 98% | 35 / 66 | 39 / 102 |
| **Full run, real route** | **54%** | **83%** | 352 / 2463 | 309 / 408 |

- Route losses before: final 50, regular battle 47, boss 40. After: regular battle 45, final 5, boss 1.
- `pnpm balance -- 300` now takes about 2 minutes, up from 80 s, because boss fights score every move.

**The full run is over 65%.** Bosses are near-free for a bot that plays them properly, and the-eye goes from 82% to 99%. D-022 also wants most lost runs to end at a boss, and now almost none do. As the bay lane suggested, the knob is to restore blowhole's turn-3 spawn (`spawnSchedule [0, 0, 1, 0]`), then still-pool's turn-5 spawn (`[0, 0, 0, 0, 1, 0]`). I measured both without committing (the content files are untouched on this branch):

| Content | blowhole wins / turns | still-pool wins / turns | Full run, real route: won | Losses by kind |
|---|---|---|---|---|
| as on main | 100% / 6.8 | 100% / 7.9 | 83% | battle 45, final 5, boss 1 |
| + blowhole turn-3 spawn | 100% / 7.4 | 100% / 7.9 | 80% | battle 49, final 8, boss 2 |
| + still-pool turn-5 spawn as well | 100% / 7.4 | 100% / 8.6 | 81% | battle 49, final 7, boss 2 |

**Neither knob is enough.** With this bot, a single late spawn barely touches a boss fight (blowhole goes to 299 of 300, with one glass loss), and the run stays near 80%. The run's losses are now at regular battles 5 and 8 and at the final. Getting back to 45–65% with bosses still doing the killing (D-022) needs a bigger lever. Two options: boss HP (the Maelstrom at 8 is about two of Wren's turns), or giving back the-eye's turn-1 beetle (on main it has only the Maelstrom and a turn-8 spawn). That is content, so I leave it to the PM or the bosses lane.

### How to see it
- `pnpm balance -- 300` (about 2 minutes), or `pnpm balance -- 300 blowhole` for one map.
- `pnpm exec vitest run src/game/controller/bot.test.ts` (about 15 s).

### Contracts exposed
```ts
chooseBotAction(rules: RulesApi, state: GameState, rng: RngState, opts?: BotOptions): Action | null   // unchanged
isBossUnit(b: BattleState, u: Unit): boolean
bossInPlay(b: BattleState): boolean
const BOSS_DAMAGE = 7
```

### Verified
- `pnpm check` (54 files, 518 tests) and `pnpm build` pass after merging main at 726c843.
- 300 seeds of each boss map: no fight over 150 actions (the longest is 115).
- Regular battles are unchanged: every regular row of `pnpm balance -- 300` matches main.
- The real-route tests are still fast: 3.8 s and 3.1 s.

### Assumed
- A boss is a size-2 Drowned or a Drowned outside the battle's enemy pool. If the bosses lane ever puts a boss kind into a boss map's pool, or spawns regular kinds that aren't in the pool, `isBossUnit` misreads them. The test pins the rule.
- The bot is now a strong boss player. That is closer to a competent person than the old bot was, but a person may not search every move.

### Proposed decisions
- PD-B3: balance reads boss rows from this bot. Boss fights are near-free for it (100% on the stand-in region bosses, 99% on the-eye). The bite has to come from content: the spawns the bay lane removed, or the real bosses.

### Open issues
- The full real route wins 83%, above D-022's 45–65%. This is for the PM or the bosses lane to retune; see the knob table above.
- Wren is still the only damage dealer against a phase-1 Maelstrom. If she falls there, the fight can only end by weather. With the new bot that no longer happens in 1200 fights, but a person can still get into that state. Whether the real bosses need a fallback is a design question for the bosses lane.

### Requests
- None.
