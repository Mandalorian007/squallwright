# bosses14: the boss dive

Wave 14 lane. Goal: a skilled player's boss fights last 4–5 turns instead of about 2.8. The fights
should feel like an event with a turn in the middle, without crushing casual players (casual bot
runs ≥ 90%, battles ≥ 97%).

## The rule (one rule for every region boss)

> **At half health a boss dives. It calls up Drowned. Sink them and it rises.**

- **Threshold.** `dive.at = floor(sum of the bosses' starting HP / 2)`. The Choir counts its three
  singers' HP together.
- **The crossing hit stops at half.** Any damage past half is lost. A big Bolt can't skip the phase,
  so the fight always has a middle act. A hit that can only sink one singer without reaching
  half doesn't count as crossing.
- **The dive.** Every boss with `dive` goes under (`submerged`). Its intent is cleared: the
  telegraph disappears, so the board shows no boss attack is coming. While under it takes 0 damage
  (damage mod `submerged`), can't be frozen, sets no intent, and no scheduled wave is marked.
- **The call.** `calls` Drowned (`def`, beetle) surface **at once** on the free spawn tiles
  farthest from any house, with reading order breaking ties. No RNG decides the placement. They
  arrive like any fresh Drowned: they telegraph in the enemy phase and strike a turn later. The
  player always has something to hit right away, with a full turn of warning.
- **The rise.** When the last called Drowned sinks, the bosses rise (`bossRise`). They telegraph in
  the next enemy phase, so a rise never brings an attack the board didn't show. A boss dives once
  per fight.
- **Who dives.** Dredger: calls 2. Anchor: calls 2. Choir: calls 1. **The Eye doesn't dive.** It
  already has its own phase (Maelstrom → Engine). Every Engine-dive variant I swept cut the casual
  win rate at the Eye to 73–85%.

Presentation (clarity veto): one calm banner per transition, "The Dredger dives / Sink the
Drowned it calls to bring it up." and "The Dredger rises". The submerged boss sinks into its
tile, dimmed and without an intent. No new UI layers.

### Economy tweak

A boss win now always mends like a clean win (3 glass, `MEND_CLEAN`). Longer boss fights meant
fewer clean wins, so casual players reached the Eye with less glass. Losses cluster at the Eye.

## Numbers (scripts/kit-stats.ts, full runs, 200 seeds each)

"Before" is the same build with every `dive` patched to null (`BALANCE_PATCH`). It includes the
mend tweak. The untouched main baseline was hint 2.79 boss turns, casual 92/100 runs, and 99%
of battles won.

| bot | runs won | battles won | boss turns | blowhole | mill-dam | still-pool | the-eye | hero idle |
|---|---|---|---|---|---|---|---|---|
| hint, before | 200/200 | 100% | 2.78 | 2.98 | 2.98 | 2.44 | 2.73 | 34% |
| **hint, after** | 200/200 | 100% | **3.54** | **3.83** | **3.88** | **3.73** | 2.73 | 45% |
| novice, before | 198/200 | 100% | 3.21 | 3.03 | 3.58 | 3.06 | 3.17 | 60% |
| novice, after | 195/200 | 100% | 4.58 | 4.84 | 5.38 | 5.02 | 3.07 | 70% |
| casual, before | 183/200 (91.5%) | 99% | 3.32 | 3.23 | 3.66 | 3.14 | 3.25 | 64% |
| **casual, after** | **179/200 (89.5%)** | **98%** | 4.86 | 5.22 | 5.70 | 5.08 | 3.40 | 73% |

Boss glass lost per fight (hint) fell from 1.21 to 0.34. Called Drowned come up far from houses,
and the boss doesn't attack while it is under.

### Tuning I swept and rejected

- Called Drowned from the map's pool (spitters and the like): hint 4.1 turns, casual battles 93%.
- Engine dive at the Eye: casual Eye win rate 73–85%.
- Choir at 8 HP with calls 2: hint lost 2 of 100 runs at still-pool, casual 82–87%.
- Lower HP with calls 2 (18/20/8): hint blowhole fell back to 3.0, and casual was no better.
- Called marks that surface at the end of the turn (the first version): casual 85.5% at 200 seeds,
  plus a dead turn with nothing to hit. Surfacing at once was better on both counts.

### Against the targets

- Hint: Dredger, Anchor and Choir fights are 3.7–3.9 turns, up from 2.4–3.0. That is short of a
  clean 4+, and the Eye is unchanged at 2.7. To get to 4+ I would need more HP or more calls, and
  casual already sits at the line.
- Casual runs: 89.5% with the dive, 91.5% without it. Battles: 98%. At n=200 one standard error
  is about ±2.2 points, so 89.5% is within noise of the 90% target but under it.

## Contract changes (PM-owned files; all additive and optional)

`types.ts`: `Unit.submerged?`, `Unit.called?`, `SpawnMark.called?`, `BattleState.dive?`,
`UnitDef.dive?: { calls; def? }`, the damage mod `'submerged'`, and the events
`bossDive { units, def, marks }` and `bossRise { units, def }`.

Proposed rules.md text, R-12.d (the dive): see "The rule" above.

Proposed DECISIONS entry: D-0xx. Region bosses get one mid-fight phase, the dive. The Eye keeps
Maelstrom → Engine. A boss win mends 3.

## Bug fixed in passing

`cloneCore` (state.ts) dropped `easy` and `starTurn` on every clone and snapshot (battles13).
Previews, Stillwater undo and resolves all lost Easy mode and the star turn. Now it copies them,
plus `dive`. There is a test in `src/rules/dive.test.ts`.

## Left open

- **Idle heroes** (the brief's smaller fix). The Hint bot ends 34% of turns with an idle hero, and
  45% with the dive: while the boss is under there are only two targets for three heroes. I didn't
  do a map pass on wave timing. Report only.
- The maps' `teaches` lines now name the dive, but `teaches` isn't shown in game. The in-game
  telegraph is the boss's inspect line plus the banner.
