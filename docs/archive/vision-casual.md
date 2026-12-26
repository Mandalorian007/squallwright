> **Archived (docs19, 2026-12-26).** Superseded by [docs/design.md](../design.md), which merges this file with the decisions through D-053. Kept for history.

# Squallwright, casual: the vision (D-032)

> Into the Breach's soul, with Heroes of the Storm's welcome.
> A battle is a 3-minute puzzle you can't really fail. A run is a 25-minute evening.

The research is in `docs/research/casual-lens.md`, `casual-audit.md`, `casual-visual.md` and `casual-numbers.md`. The pre-redesign build is tagged `pre-casual`. This document overrides `docs/design.md` wherever they disagree; design.md will be rewritten to match.

## Why

- Single battles were already fine: every bot that aims at enemies wins 94–99% of them.
- What hurt was everything around them:
  - **The glass leaked across the run.** One 7-mark glass covered 10 fights, and a win mended only +1. Casual-proxy bots finished **5%** of runs, and the game's own novice stand-in finished **1–12%**.
  - **Runs were long.** A first run took 70–90 minutes.
  - **There were about 75 rules to learn.**
  - **Mistakes stuck.** You could undo a move only, and only once per battle.
  - **It looked dark and dull.** The board filled 46% of a phone screen and was wrapped in black.

Heroes of the Storm kept Dota's core (lanes, heroes, team fights) and cut the chores: last-hitting, items, solo farming, 45-minute games. We do the same to Into the Breach.

## Keep (the soul, untouchable)

1. Every enemy attack and spawn is shown before you commit.
2. Previews always match the result (non-negotiable #2).
3. Position beats damage: pushes, bumps, enemies hitting each other, weather as a third side.
4. Protect the houses, not the kill count.
5. Three distinct wrights:
   - Wren strikes (Bolt).
   - Osric pushes (Gust).
   - Hesper freezes (Rime).
6. Short battles on a clock, deterministic and seeded, with the Daily Squall.

## Cut or soften (the chores)

| Was | Now |
|---|---|
| 7 glass for the whole run, +1 per win | **10 hearts**, shown as hearts. A win heals **+2**, a clean win **+3**. |
| A lost battle ends the run | **Lost battle → "Try again"**, unlimited, from that battle's start with that battle's starting hearts. The run ends only if you choose to give up. Retries send nothing to the hub. |
| 10 fights, 70–90 min | **7 fights**: every region is 1 battle + its boss. The Bay is the finale. About 25 min, saved between battles. |
| Move, then act, and acting locks movement | **Move and act in any order.** Each wright gets one move and one ability per turn. |
| Undo a move only; Rewind once per battle | **Undo anything this turn**, abilities included, step by step. **Restart turn** is unlimited. |
| Your bolt hurts your own wrights | **Lightning never hurts wrights** (Grounded is the default). It still hurts houses: friendly fire stays a real cost. |
| Abilities deal base damage | **All wright abilities +1 damage.** This was the measured #1 lever. |
| Osric: Gust and Draft | **Osric: Gust only.** |
| 6 weather cards | **Rain, Gust, Frost.** Squall appears only in the Bay. **No Fog, no Calm.** |
| Siphon, mire, frozen-slide edge rules | Removed from play (the content no longer spawns them). |
| Bosses with 2–3 extra rules | **One readable rule each**, tuned so the novice bot wins ≥ 90%. |
| Deploy phase | **Auto-deploy.** Wrights start on sensible tiles, and the battle opens on turn 1. |
| Jargon (Almanac, storm-glass, telegraph) | Plain words: **Weather**, **Hearts**, **attack**. Names stay (wrights, the Drowned, regions). |

## Add (the welcome)

- **Stars instead of fail states.** Each battle earns 1–3 stars:
  - ★ win
  - ★★ at most 1 house hit
  - ★★★ no house hit
  
  The run screen and the share grid show stars. Mastery replaces punishment.
- **Hint.** One tap and the strong bot's next suggested action is outlined: the wright, the tile and the target. It is unlimited and free.
- **Ready glow.** Wrights that still have a move or an ability pulse softly.
- **Outcome badges** on previews: big icons for "Kills", "Saves house" and "Hits house".
- **Threat by shape and number.** Attack tiles are hatched, with a diamond badge that shows the damage. They are colour-blind safe.
- **Juice:**
  - floating damage numbers
  - "SUNK!" and combo callouts
  - "SAVED!" over spared houses
  - a turn ribbon ("Your turn", "The Drowned move")
  - a selection hop
  - stars and confetti on a win
  - a warm "So close! Try again" on a loss

## Look: "Storm Carnival"

- **A bright twilight toy diorama:**
  - saturated grass, warm block sides, red roofs
  - a gradient sky instead of a black void
  - the board fills the portrait screen
- **Loud hero colours:**
  - Wren yellow `#ffcf33`
  - Osric mint `#38d39f`
  - Hesper ice `#5ab8ff`
  
  The Drowned stay murky teal and violet, so heroes and enemies never share a hue.
- **Chunky UI:**
  - navy panels with a 14 px radius and 3 px outlines
  - pressable buttons with a lip
  - one gold primary button per screen
  - a 14 px text floor and 44–56 px hero numerals
  - icons over sentences
- **Portrait first.** Landscape still works, but the portrait phone layout is the one we judge.
  - Top bar: hearts, weather chip, pause.
  - Then the full-width board.
  - Then one help bubble.
  - Then three round hero buttons.
  - Then ability chips (icon + number).
  - Bottom: Undo, Hint, and a gold End turn.
- The old "three lights only" law (CLAUDE.md #3) is **retired**. New law: glow and saturation are for things you can act on or must react to (heroes, threats, houses, the primary button). Scenery stays calmer than the actors.

## Targets (checked by `pnpm balance` bots, not by hand)

| Measure | Target |
|---|---|
| Novice-bot run completion (no retries) | ≥ 90% |
| Casual-bot run completion | ≥ 80% |
| Every boss, novice bot | ≥ 90% |
| Strong bot | ~100% |
| Typical battle | 3–5 turns, 2–4 minutes |
| Full run | about 25 minutes |

A hard mode ("Squall rules" = the pre-casual numbers) is backlog, not this push.

## Delivery

Brief: `docs/archive/workstreams/_casual.md`. Seven lanes run in parallel, then one integration and live deploy, then a critic pass and a refine wave. Testing stays light during the migration:
- Lanes run `pnpm check` and `pnpm build` only, never e2e.
- The integrator runs one gate and rewrites the e2e specs to the new UI.
