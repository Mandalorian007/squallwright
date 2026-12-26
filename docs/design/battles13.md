# battles13: battles that last 3 to 5 turns, without more HP

Lane battles13 (wave 13). Problem: a regular battle ended after about 2.1 player turns for the
Hint bot (15% were won on turn 1). The battle could be won by killing the few Drowned on the
board, and that also wiped out the wave marked to surface that turn. Raising Drowned HP (D-034)
made battles longer but hurt casual win rates. The research report (*Casual tactics game design*)
recommends short battles that still have shape: 3 to 5 turns, survive/protect goals, telegraphed
reinforcements, stars for optional goals, full heal between fights, instant retry, and an Easy
option after a loss.

## What changed (rules, pure, in `src/rules`)

1. **The shore is clear only when no wave is still coming.** `checkWin` no longer wipes pending
   marks. A regular battle is won by killing every Drowned *and* having `wavesLeft(s) === 0`, or
   by holding until the last turn ends (as before). `wavesLeft` counts the marks on the board
   plus each later turn (before the final turn) whose schedule asks for marks. It reads only the
   schedule, never the spawn stream, so the forecast and the result agree (tested:
   `forecastTurn(...).events` is exactly the prefix of `endTurn`).
2. **Waves are telegraphed one turn ahead.** This already worked (`beginTurn` places marks, which
   surface at the end of the same turn). The board shows the simple "DROWNED / NEXT TURN" tile
   marker. Nothing new was drawn.
3. **Regular battles run 4 turns, with 2 waves.** Every regular map has `turnLimit: 4` and a
   schedule such as `[1, 2, 0]` (waves on turns 1 and 2, none on turn 3, the final turn places
   none). Gentler maps use `[1, 1, 0]`. The tutorial (millrace) has `[0, 0, 0]`: no waves, so it
   is still won by clearing the board in 2 turns. Boss maps are unchanged.
4. **Stars: 1 for the win, plus 1 per goal met, at most 2 goals.**
   - Regular: "No house hit" and "Win by turn N". N is the map's optional `starTurn`, otherwise
     `turnLimit - 1` (turn 3). N is never earlier than the turn after the last wave.
   - Boss and final: "No house hit" and "No hero down".
   - `battleGoals`, `battleStars`, `starsInReach` and `battleAim` are in `src/rules/goals.ts`.
     The HUD, the result panel, the reward screen (`flow.ts`) and the run's star record
     (`recordStars`) all read these functions, so they always agree.
5. **Easy after a loss.** `easyStart(b)` returns the same battle start with `easy: true`. Every
   wave's mark count is halved, rounded down (`marksThisTurn`), and marks already on the board for
   this turn are trimmed to match. The turn limit, houses and goals do not change. The loss panel
   offers **Try again on Easy** under **Try again** (not in the tutorial, not when already on
   Easy). Easy applies only to that battle; the next battle starts normal.
6. Full heal between battles and the one-tap retry already existed (`src/game/retry.ts`) and are
   unchanged.

## The one goal line (HUD)

The top bar's turn slot is now the only goal and turn element. In portrait it is a small
three-line badge: **★★☆** over **"Turn 2/4"** over **"Hold the shore"**, in soft body type.

- The aim reads "Hold the shore" while a wave is still coming, then "Clear the shore" once the
  last wave has surfaced. A boss fight keeps its slot exactly as before ("Turn" over
  "14 · Boss"), with no stars row and no aim line (the boss-turn fit test).
- The stars show the most stars still possible. A missed goal dims a star (gold, or a faint
  outline). The stars are drawn by CSS, so the slot's text stays "Turn 2/4".
- The tooltip spells out both goals: "Hold the shore: hold out until turn 4 ends. Stars for a
  win, no house hit and win by turn 3."
- To make room, the weather chip hides its icon in portrait (as it already did in boss fights),
  and both of its lines still fit at 390 px with nothing clipped. Below 380 px the chip also
  drops its band line ("On puddles"); the sheet a tap opens still has it.
- Landscape and desktop keep the old "Turn" over "2/4" with no stars or aim, because the
  landscape box is too narrow. Adding them there is left to a later HUD pass.

Screens (390×844, git-ignored): `docs/design/screens/local/battles13/`:
`battle-390x844-turn1-spawn-goal.png` (turn 1, a spawn marker, the goal badge with 3 stars),
`battle-390x844-turn2-stars.png` (a house hit dims one star, two markers),
`battle-360x780-turn1.png` (the narrow phone),
`battle-390x844-lost-lone.png` (turn 3/4 "Clear the shore" behind a loss panel; a lone dev
battle, so no retry buttons).

## Numbers (`scripts/kit-stats.ts`)

Full runs, 60 seeds, classic deck:

| bot | regular turns/battle | boss turns | runs won | battles won | regular turn-1 wins |
|---|---|---|---|---|---|
| hint, before | 2.09 | 2.79 | 60/60 | 100% | 15% |
| hint, after | **3.11** | 2.79 | 60/60 | 100% | **0%** |
| novice, before | 3.01 | 3.27 | 58/60 | 100% | 6% |
| novice, after | 3.51 | 3.18 | 59/60 | 100% | 0% |
| casual, before | 3.25 | 3.30 | 55/60 (92%) | 99% | 4% |
| casual, after | **3.56** | 3.29 | 55/60 (92%) | 99% | 0% |

Lone battles, 40 seeds a map, from a full glass:

| | turns | glass lost | won |
|---|---|---|---|
| hint/regular, before | 2.12 | 0.48 | 100% |
| hint/regular, after | 3.08 (per map 3.00 to 3.42; millrace 2.00) | 0.52 | 100% |
| casual/regular, before | 3.31 | 2.22 | 100% |
| casual/regular, after | 3.58 | 2.31 | 100% |

Sweeps tried, lone battles (hint / casual turns): 5 turns `[1,1,1,0]` gave 3.97 / 4.32 (too
long, and casual full runs dropped to 53/60); 4 turns `[1,1,0]` gave 3.06 / 3.45; `[2,1,0]` gave
3.09 / 3.57; `[1,2,0]` gave 3.19 / 3.70. The shipped mix uses `[1,2,0]` on most maps and
`[1,1,0]` on the four gentlest.

Targets: Hint no faster than 3 turns on regular fights, met (3.11; tutorial excepted). Casual win
rate ≥85%, met (92% of runs, 99% of battles, unchanged).

Costs and open items:
- Turns where the Hint bot leaves a hero idle went from 23% to 35%. Between waves there is
  sometimes nothing to hit. Waves that land where a hero must move to meet them would help (a
  map pass).
- **Bosses are unchanged** (2.8 turns for Hint). Making them longer structurally needs boss phases
  (for example, a shield that drops when the adds are sunk), which is a rules change for a later
  lane.
- Easy's effect on win rate was not measured by kit-stats (the bots never take the loss panel).
  By construction it halves every wave.
- Fog: `wavesLeft` counts hidden marks. Fog was removed from casual decks (D-032). If it returns,
  the forecast (which drops hidden marks) still matches, because the win check reads the same
  `wavesLeft`, but the aim line would say "Hold the shore" for a wave the player cannot see.

## Contracts the PM owns (proposed text)

`src/rules/types.ts` gained only optional, additive fields, which the brief needed:
`BattleState.easy?`, `BattleState.starTurn?`, `MapDef.starTurn?`. The turnLimit comment now says
"4 for regular battles".

Proposed **rules.md R-12.3** (shore cleared): "A regular battle is won at once when no Drowned
stands *and no wave is still coming*: no spawn mark on the board and no later turn before the
final one whose schedule places marks. Killing the last Drowned no longer washes out marked
tiles."

Proposed **rules.md R-0.15** (battle length): "Regular battles last 4 turns with two telegraphed
waves (turns 1 and 2); the final turn places none. The tutorial battle has no waves."

Proposed **rules.md R-16 (stars)**: "A won battle earns 1 star plus 1 per goal met. Regular: no
house hit; win by turn N (map `starTurn`, else turnLimit − 1). Boss/final: no house hit; no hero
down. Easy (offered after a loss) halves every wave, rounded down."

Proposed **DECISIONS D-035**: "Battle length comes from waves, not HP (supersedes D-034's HP
route). Regular battles: 4 turns, 2 telegraphed waves, win when the shore is clear and no wave
remains. Stars = win + 2 optional goals, shown in one HUD goal line. Easy after a loss."
