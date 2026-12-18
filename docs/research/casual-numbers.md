# Casual numbers: how hard is Squallwright, and which knobs move it

Measured 2026-12-18 on main `f7fc9ac`, real rules and content, headless. The harness is throwaway and
was not committed. It reuses `chooseBotAction` from `src/game/controller/bot.ts` and the `runnerImport`
loader of `scripts/balance.ts`, and patches content in memory for the variants. A copy of the script
is at `/private/tmp/claude-501/s/891306163803/scratchpad/casual-sim/casual-sim.ts`. To rerun it, copy it
into `scripts/` and run `node scripts/casual-sim.ts battles|runs|levers N bots variant`. Set `PROBE=1`
for the unwinnable probe and `REFILL=heal1|heal2|region|battle` for the glass-refill variants.

## The five players

| Bot | What it is | Stands in for |
|---|---|---|
| **strong** | The existing balance bot: one-ply lookahead on the forecast, samples moves, careful in boss fights. | A competent ITB player |
| **novice** | The existing `skill: 'novice'` (balance2): greedy, casts before moving, ignores the forecast 35% of the time, noise 4. Tuned in balance2 to match one hand-played fight. | A first-run player who reads the telegraphs |
| **casual** | Novice with blind 65%, noise 8 (new for this study). | A player who mostly ignores the forecast |
| **clueless** | Novice with blind 100%, noise 10. Still greedy for damage, still walks toward the Drowned. | Someone who never reads the orange rings |
| **random** | Uniform random legal ability or move (50/50), ends the turn when nothing is left. | A floor, not a person |

Glass is the shared grid: 7 marks, carried across the run. Every house hit costs 1 glass, so in this
data "glass lost" and "house hits" are the same number. A battle is lost when the glass empties or all
three wrights are down. Regular battles last 5 turns but end early when the shore is clear.

## 1. Single battles from a full glass (100 seeds per map per bot)

The win columns are strong / novice / casual / clueless / random. "Unwinnable after T1 / T2" is the
share of the random bot's games where the strong bot, taking over at the start of turn 2 (or turn 3),
wins 0 of 3 rollouts. On some maps the T2 figure is lower than T1, but only because games that had
already ended were not probed again.

| Region | Map | Kind | Win S / N / C / Cl / R | Turns (novice) | Glass lost S / N / C / Cl / R | Wrights down N / R | Random: unwinnable after T1 / T2 | Clueless: unwinnable after T2 |
|---|---|---|---|---|---|---|---|---|
| reedwater | millrace | battle | 99% / 98% / 95% / 97% / 2% | 3.9 | 2.1 / 2.3 / 2.6 / 2.6 / 7.0 | 0.1 / 0.2 | 7% / 55% | 0% |
| reedwater | reedbeds | battle | 100% / 100% / 100% / 100% / 2% | 2.8 | 1.9 / 2.0 / 2.1 / 2.2 / 6.9 | 0.0 / 0.1 | 28% / 27% | 0% |
| reedwater | sluice | battle | 99% / 93% / 95% / 86% / 2% | 4.0 | 3.0 / 3.9 / 3.9 / 4.5 / 7.0 | 0.0 / 0.2 | 27% / 57% | 6% |
| reedwater | the-cut | battle | 95% / 91% / 80% / 72% / 2% | 4.3 | 3.2 / 3.9 / 4.9 / 5.0 / 7.0 | 0.1 / 0.2 | 18% / 67% | 6% |
| reedwater | weir | battle | 98% / 95% / 98% / 86% / 0% | 3.7 | 3.4 / 3.6 / 3.9 / 4.2 / 7.0 | 0.0 / 0.0 | 13% / 47% | 7% |
| reedwater | mill-dam | boss | 100% / 99% / 99% / 98% / 7% | 2.9 | 1.0 / 1.7 / 1.8 / 2.2 / 6.7 | 0.1 / 0.6 | 0% / 2% | 0% |
| gale-cliffs | sea-wall | battle | 100% / 99% / 97% / 92% / 2% | 3.0 | 2.0 / 2.4 / 3.0 / 3.6 / 7.0 | 0.0 / 0.1 | 1% / 51% | 1% |
| gale-cliffs | the-stair | battle | 100% / 98% / 99% / 97% / 11% | 4.0 | 2.1 / 2.9 / 3.0 / 3.2 / 6.7 | 0.0 / 0.2 | 1% / 32% | 0% |
| gale-cliffs | windbreak | battle | 100% / 100% / 100% / 100% / 35% | 4.3 | 0.7 / 0.9 / 0.8 / 1.3 / 6.2 | 0.0 / 0.2 | 0% / 0% | 0% |
| gale-cliffs | needles | battle | 100% / 100% / 100% / 100% / 3% | 2.9 | 1.6 / 1.7 / 2.0 / 2.1 / 6.9 | 0.1 / 0.2 | 4% / 39% | 0% |
| gale-cliffs | the-light | battle | 100% / 100% / 99% / 95% / 4% | 2.7 | 1.9 / 2.3 / 2.4 / 3.0 / 6.9 | 0.0 / 0.1 | 0% / 31% | 0% |
| gale-cliffs | blowhole | boss | 100% / 98% / 88% / 82% / 0% | 5.0 | 0.5 / 3.5 / 4.0 / 4.3 / 7.0 | 0.2 / 0.5 | 0% / 3% | 0% |
| rime-fens | lantern-mere | battle | 97% / 99% / 93% / 87% / 5% | 2.9 | 2.7 / 2.9 / 3.3 / 3.7 / 6.9 | 0.0 / 0.3 | 4% / 48% | 1% |
| rime-fens | ice-road | battle | 100% / 100% / 100% / 96% / 3% | 2.8 | 1.6 / 2.1 / 2.5 / 3.0 / 7.0 | 0.0 / 0.1 | 0% / 33% | 0% |
| rime-fens | floodmeadow | battle | 100% / 100% / 100% / 100% / 8% | 2.5 | 1.1 / 1.4 / 1.7 / 2.1 / 6.9 | 0.0 / 0.1 | 0% / 17% | 0% |
| rime-fens | reed-maze | battle | 100% / 100% / 99% / 97% / 2% | 3.2 | 1.4 / 2.1 / 2.3 / 3.0 / 7.0 | 0.0 / 0.2 | 2% / 27% | 0% |
| rime-fens | black-ice | battle | 100% / 100% / 100% / 100% / 70% | 2.7 | 0.0 / 0.1 / 0.1 / 0.2 / 4.8 | 0.0 / 0.3 | 0% / 0% | 0% |
| rime-fens | still-pool | boss | 100% / 100% / 96% / 92% / 5% | 5.6 | 0.7 / 2.6 / 3.0 / 3.7 / 6.9 | 0.0 / 0.4 | 0% / 1% | 0% |
| drowned-bay | the-eye | final | 100% / 80% / 67% / 50% / 0% | 5.9 | 0.5 / 2.5 / 3.0 / 3.0 / 5.8 | 0.8 / 2.2 | 0% / 1% | 3% |

Means:

| Bot | Regular: win / glass lost / turns | Boss+final: win / glass lost |
|---|---|---|
| strong | 99% / 1.9 / 3.1 | 100% / 0.7 |
| novice | 98% / 2.3 / 3.3 | 94% / 2.6 |
| casual | 97% / 2.6 / 3.4 | 88% / 3.0 |
| clueless | 94% / 2.9 / 3.6 | 80% / 3.3 |
| random | 10% / 6.8 / 3.5 | 3% / 6.6 |

What this says:
- **One battle on its own is easy** for anyone who aims at the Drowned at all. A player who never
  reads the forecast still wins 94% of regular battles. Random play loses about 90%. Of the five bots,
  only random is sensitive to the per-battle numbers: there's a cliff between "attacks something" and "doesn't".
- **Wrights almost never die**: 0.2 or fewer per battle everywhere except the-eye (0.8 for the novice, 1.5 for clueless).
  Wright HP is not where the difficulty is. The glass is.
- **Battles are short**: 2.5 to 4.3 turns, because clearing the shore ends a battle early. Most
  regular battles end with `shoreCleared`.
- **An "already lost" battle is rare for any player who aims**: 0-7% by the end of turn 2, worst on the
  Reedwater maps (sluice, the-cut, weir). For random play, 30-67% of regular battles can't be saved by
  the end of turn 2. A couple of wasted turns with houses under threat can't be recovered.
- **Hot spots**: the Reedwater's sluice, the-cut and weir cost weaker players 3.6-5 glass per battle,
  and Reedwater is the region the bot plays first. Blowhole and still-pool cost weak players 3-4 glass.
  The-eye is the only fight that weak bots often lose outright (50-80% win).

## 2. Full runs (200 seeds; 10 battles: 3 regions × 2 + boss, then the-eye; glass carried over)

| Bot | Runs won | Battles won (of 10) | Where runs die (battle#:map, top) |
|---|---|---|---|
| strong | **66%** | 7.3 | 2:sluice 12, 2:weir 11, 2:the-cut 9 |
| novice | **12%** | 4.1 | 6:blowhole 39, 3:mill-dam 24, 2:the-cut 16 |
| casual | **5%** | 3.1 | 6:blowhole 42, 2:sluice 20, 3:mill-dam 19 |
| clueless | **0%** | 2.2 | 3:mill-dam 33, 6:blowhole 24, 2:sluice 23 |
| random | **0%** | 0.0 | battle 1, always |

**The glass economy makes the game hard, not any one battle.** The novice wins 94-98% of battles from
a full glass but finishes only 12% of runs. Each battle costs 2.3-3.5 glass. A win mends +1, or +2
if no house was hit, which weak players rarely manage. So the glass drains by about 1.5 a battle, and a
7-mark glass runs dry around battle 4-6. Run deaths pile up at the first boss after the glass gets
low (mill-dam at #3, blowhole at #6), not at the hard maps. Even the competent bot finishes only 66%.

## 3. Levers

### 3a. Battle-level levers (40 seeds × 19 maps per variant)

Each cell is regular win / boss win / mean glass lost (and wrights down where shown).

| Variant | novice | casual | clueless | random |
|---|---|---|---|---|
| base | 98% / 96% / 2.4 / 0.1 | 97% / 88% / 2.6 / 0.1 | 93% / 78% / 3.0 / 0.2 | 10% / 3% / 6.7 / 0.3 |
| enemy-1 (one fewer starting Drowned, regular maps) | 100% / 96% / 1.6 | 100% / 88% / 1.8 | 99% / 78% / 2.2 | 29% / 3% / 6.2 |
| nospawn (no reinforcements, regular maps) | 100% / 96% / 2.0 | 100% / 88% / 2.2 | 98% / 78% / 2.6 | 16% / 3% / 6.6 |
| ehp-1 (all regular Drowned −1 HP) | 100% / 96% / 1.3 | 100% / 89% / 1.4 | 100% / 81% / 1.7 | 26% / 4% / 6.3 |
| dmgup (every wright ability +1 damage) | 100% / 100% / 1.0 | 100% / 96% / 1.2 | 99% / 91% / 1.5 | 24% / 9% / 6.3 |
| glass10 | 100% / 97% / 2.4 | 100% / 91% / 2.7 | 100% / 85% / 3.1 | 27% / 6% / 9.1 |
| glass12 | 100% / 97% / 2.4 | 100% / 91% / 2.7 | 100% / 85% / 3.1 | 47% / 8% / 10.4 |
| whp5 (wrights 3 → 5 HP) | 98% / 99% / 2.3 / 0.0 | 97% / 92% / 2.6 | 94% / 84% / 2.9 | 11% / 4% / 6.7 |
| edmg-1 (Drowned attacks of 2 → 1) | no change | no change | no change | no change |
| move4 (wrights move 4) | 98% / 93% / 2.4 | 97% / 92% / 2.5 | 93% / 83% / 3.0 | 10% / 6% / 6.7 |
| turns4 / turns3 (regular battles) | ≈ base | ≈ base | 95-98% / 78% | 20% / 42% regular |
| bosshp-25 (bosses −25% HP) | 98% / 98% | 97% / 91% | 93% / 88% | 10% / 7% |
| enemy-1 + ehp-1 | 100% / 96% / 0.9 | 100% / 89% / 1.0 | 100% / 81% / 1.3 | 49% / 4% / 5.6 |
| glass10 + dmgup | 100% / 100% / 1.0 | 100% / 96% / 1.2 | 100% / 92% / 1.5 | 48% / 14% / 8.2 |

### 3b. Run completion by lever (200 runs each): the number that matters

For `refill`: none is today's rules (+1/+2 per win). heal1 and heal2 add an extra +1 or +2 glass after
every won battle. region refills the glass at the start of each region. battle refills it before every battle.

| Variant | strong | novice | casual | clueless |
|---|---|---|---|---|
| **base** | 66% | 12% | 5% | 0% |
| edmg-1 | 65% | 12% | 6% | 0% |
| whp5 | 69% | 15% | 6% | 2% |
| turns4 | 73% | 12% | 6% | 1% |
| move4 | 73% | 20% | 7% | 0% |
| bosshp-25 | 68% | 25% | 8% | 2% |
| turns3 | 85% | 17% | 9% | 3% |
| nospawn | 89% | 32% | 11% | 5% |
| refill=region | 73% | 27% | 14% | 3% |
| glass10 | 90% | 33% | 17% | 4% |
| refill=heal1 | 81% | 41% | 25% | 6% |
| glass12 | 96% | 50% | 27% | 7% |
| enemy-1 | 96% | 48% | 29% | 8% |
| refill=heal2 | 88% | 63% | 44% | 18% |
| glass10 + refill=region | 96% | 69% | 49% | 21% |
| ehp-1 | 98% | 70% | 50% | 19% |
| refill=battle (no carry-over) | 94% | 71% | 53% | 31% |
| enemy-1 + ehp-1 | 100% | 73% | 55% | 26% |
| glass10 + refill=heal1 | 98% | 73% | 56% | 23% |
| ehp-1 + refill=heal1 | 99% | 83% | 62% | 37% |
| glass10 + ehp-1 + refill=heal1 | 100% | 89% | 72% | 51% |
| **dmgup** | 99% | **91%** | **75%** | **56%** |
| **glass10 + dmgup** | 100% | **96%** | **86%** | **69%** |

With the big levers on, the-eye (the final) becomes the last wall. Under dmgup, 22 of the casual
bot's 50 lost runs die there. Under glass10 + ehp-1 + heal1, 85 of the clueless bot's 98 losses do.

### Lever ranking (casual-proxy run completion, base 5%)

1. **Wright ability damage +1**: 5% → 75%. This is the strongest single lever. It turns two-hit kills
   on 3-HP Drowned into one-hit kills, so the shore clears a turn sooner and fewer houses get hit
   (glass lost per battle drops from 2.6 to 1.2). It is also the most "Blizzard" of the levers:
   players feel strong, and there are no new rules.
2. **Drowned HP −1**: 5% → 50%. It works the same way as more damage (fewer hits to kill), but it
   is weaker because bosses and armour are untouched.
3. **The glass economy** (no change to combat rules): full refill per battle 53%, +2 heal per win
   44%, glass 12 27%, +1 heal 25%, glass 10 17%, refill per region 14%. Carry-over is what kills
   casual runs. Removing it alone takes the clueless bot from 0% to 31%.
4. **One fewer starting Drowned**: 5% → 29%. Removing reinforcements entirely reaches only 11%.
5. **Boss HP −25%**: 5% → 8% (novice 12% → 25%). It is cheap and targeted, but small.
6. **No measurable effect**: wright HP 5, Drowned damage −1, wright move 4, and shorter battles
   (turns 4 or 3). Wrights rarely die, and most battles already end by `shoreCleared` before the
   turn limit, so these knobs miss what actually drains a run.

### Suggested casual target, for the PM

Stacking **ability damage +1 with glass 10** (or damage +1 with +1 heal per win) puts the casual
proxy at 85-90% run completion and the clueless proxy near 70%, with the strong bot at 100%. After
that, challenge would have to come back as an option (a harder mode or boss modifiers) rather than as
the default. The-eye also needs its own pass, because it becomes the only real wall: weak bots lose
there mostly to wrights going down (0.8-1.5 per fight). Random play stays bad under every lever.
Its best result is 89% of regular battles won, and only with enemy-1 + glass10 + turns4. Getting an
aimless player to win needs help in the UI (suggested targets, threat highlighting), not number changes.

## Caveats

- The bots are proxies. The novice was calibrated against one hand-played fight (balance2), and casual and
  clueless are uncalibrated variants of it. Every aiming bot still always attacks *something*.
  The biggest likely gap from a real first-timer is pushing Drowned, or bolting chains, into their own houses
  and wrights by mistake. These bots don't model that.
- Battle levers ran on 40 seeds per map (about ±5 points per cell), run levers on 200 (about ±3 points),
  and the base tables on 100 seeds per map.
- `dmgup` adds +1 to every wright ability, Gust and Draft included (1 → 2). `enemy-1` removes the first
  non-boss starting Drowned on each regular map. `nospawn` and `turns*` touch regular maps only.
  The glass variants set the run's and the battle's glass max.
- Runs use the bot's own region order (Reedwater, Gale Cliffs, Rime Fens) and its own choices of upgrades and mends.
