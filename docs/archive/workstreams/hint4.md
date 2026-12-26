# hint4: the Hint as a plan (refine4 #1, #2, #4, #5)

Lane files: `src/game/controller/assist.ts` (+ `assist.refine4.test.ts`), `src/ui/hint.ts`, the
hint hook in `src/scenes/battle.ts`, `scripts/balance-hint-bot.ts`, `src/scenes/hint-chips.test.ts`.

## Log

- **#1: no End turn over useful damage.** `hintPlan` always searches every line of every hero who
  can still act (ability where it stands, move, move + ability). The old one only searched when a
  house was threatened, and threw away a damage-only line when no house could be saved. Each line is
  weighed by houses hit plus hero health, minus kills (the coming turn included), damage (boss
  damage counts double) and the boss rule. End turn is suggested only when no line beats it. When
  nothing is in reach and nothing threatens, the hint walks a hero closer ("nothing is in reach yet"),
  so a hint-only player no longer stalls. A seeded still-pool run had stalled for 26 turns.
- **#2: plan continuity.** `hintPlan(rules, state, prev)` keeps `prev.follow` as step 2 while it is
  still legal and does at least what it promised (`expect`). battle.ts remembers the shown plan. If
  the hinted move is the next dispatch, the scene shows step 2 by itself once the move has played
  ("Step 2: Hesper's Rime on …"). Any other action drops the plan.
- **#5: hints only for heroes who can still act** (not acted, not frozen, as the cards' `canStillAct`).
- **#5: words from the chips.** The plan carries `gain` (win, saved, housesHit, kills, hits,
  shields, rule). These are counted exactly as `outcomeChips` and the hit diff's "Saves house" badge
  count them. "Saves 3 houses" for three hits on one house is gone. The hint shows at most two
  phrases. The new `src/scenes/hint-chips.test.ts` cross-checks the numbers against `outcomeChips`
  and `HitDiff`.
- **#4: boss rules.** Detected and rewarded (about one kill's worth), and named in the intro tip's words:
  - Dredger: a Bolt off its tile that reaches it ("The water zaps the Dredger.").
  - Choir: a Bolt that zaps 2+ singers or one off the target ("The pool zaps 2 singers.").
  - Maelstrom: a Drowned eaten, in the step or the coming turn.
  - Anchor: its chain catches a Drowned in the coming turn.

### Hint-only bot, 100 seeds, every map (`BALANCE_BOT=./scripts/balance-hint-bot.ts node scripts/balance.ts 100 --bot=strong --battles`)

| | before | after |
|---|---|---|
| End turn hinted | 3104 | 2723 |
| …while a free hero could hurt a Drowned | 539 | 59 |
| …of them at no cost to a house or hero | 434 | 0 |
| Plans dropped at step 2 (of moves taken with a follow-up) | 684 / 5919 | 0 / 6128 |
| Steps for a hero who had acted | 26 | 0 |
| Win % | 100%, the-eye 99% | 100% everywhere |
| Boss mean turns: mill-dam / blowhole / still-pool / the-eye | 3.0 / 3.0 / 3.3 / 4.6 | 2.7 / 3.3 / 3.2 / 4.6 |

In the remaining 59, all the damage costs a house or a hero more than it gains. Boss rules hinted
(first steps): choir 218, dredger 9, anchor 2, maelstrom 0.

## Requests

- ui/outcome.ts (polish lane): a Rime on a wright reads "No effect". It should show a shield chip,
  because the freeze shields the wright (the hint says "Shields Osric from N").

## Gaps

- A move + follow-up hint states the whole plan's gain. The move's own chip shows only the move,
  so the board confirms the numbers at step 2.
- The Maelstrom rule is detected but was never the best line in 100 seeds of the-eye. Pushing into
  the eye is rarely available.
- Search is time-boxed at 60 ms, and a search that has found nothing helpful yet continues past it.
