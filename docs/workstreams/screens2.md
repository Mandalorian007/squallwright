# screens2: the screens between battles, read cold

You are the screens2 lane of Squallwright. Worktree `.claude/worktrees/screens2`, branch `ws/screens2`, dev port 5454.

**Brief**
1. Cold review, then fix: play a run as a first-timer at 844×390 and 390×844 through the reward, upgrade, mend, region map, record and title Continue screens. For each: does a first-time player know what this screen is for, what each choice does, and what happens next? Fix copy and layout in `src/scenes/run/*` and the run-flow styles, and copy in `src/content/data/text.json`.
2. Clarity's leftovers: an idle nudge in the player phase (gentle, once, no new glow colour); words for the boss turn counter; a help line readable at phone size; "Stillwater" in the toast and aria-label should read "Rewind turn".
3. A weather legend, if board4 has settled the shapes; otherwise a request.
4. Added mid-task by the PM, top priority, from a player: "The continue button has a second line of text and it doesn't even fit in the button and gets cutoff." Fix every two-line button at 844×390, 667×375 and 390×844, and add an e2e assertion that no button's text overflows its box on the title and result screens.

**Gate:** `pnpm check`, `pnpm build`; the run-flow, runwire, daily-play, hud, mobile, a11y and buttons e2e under the lock.

## Friction found (before), and what changed (after)

Before shots: `docs/design/screens/local/screens2/before/`; after: `.../screens2/after/` and `docs/design/screens/local/buttons/` (all git-ignored).

| Screen | A first-timer's trouble | Now |
| --- | --- | --- |
| Title, Continue | "Continue · The Gale Cliffs, battle 3 of 3" broke after the dot into a second line in the big display face, squeezed against the button's edges (two lines of 30 px type in a 62 px button at 1280×720; the dot left hanging). | Always two lines on purpose: CONTINUE, then the place in the body face at 14 px. The button grows to hold it and the line wraps rather than clips. New run and Daily squall wrap inside their boxes too. |
| Region map | The foot said "Tap a region to read it", not what the screen is for or how to leave it. | "Pick a region, then Set out. Any order; the Bay comes last." |
| Reward | "Next: battle 2 of 3" was small, muted and at the far left, away from Continue. "A charge core washed up" did not say what a core is for. | The next line is brighter, larger and sits beside the button (above it in portrait). The chip reads "+1 charge core: an upgrade or a mend". |
| Charge core (upgrade and mend) | On a landscape phone the only words were the heading "A charge core": the note was hidden. A dead "Choose one" button. "Keep the core" unexplained. Nothing said the pick is one card, or what the lamp button would do. Mend read "+1: from 6 to 7 of 7." | The note shows at every size: "Spend it on one card. An upgrade lasts the whole run." The foot says what to do and what happens: "Tap a card to pick it, or keep the core until the next boss falls." Once picked: "Spends the core. Wren keeps Arc for the rest of the run." With only the Bay left it says to spend it now (a kept core would be lost: there is no boss after the Bay). Mend reads "Mends 1 mark: 6 to 7 of 7." |
| Run lost / won | "Hurt taken" is not a phrase anyone uses. | "Damage taken". |
| Record page | Clear as it was. | Unchanged. |
| Battle: help line | Small and italic. | Upright, weight 600, whitewash; 14 px in phone landscape, 15 px in portrait. |
| Battle: Rewind turn | The toast and the button's aria-label still said "Stillwater". | "Rewind turn: the turn runs back." / "Rewind turn: run this turn back". |
| Battle: boss turn counter | A bare "3" beside TURN in a boss battle, where every other battle shows "3/5". | "no limit" under the number, "Turn 3, no turn limit" in the your-move banner, and a tooltip. See the decision below. |
| Battle: an idle player | Nothing ever prompted a stalled player. | After 20 quiet seconds on the player's move with nothing selected, once a battle, the wright cards (or End turn, when every wright has acted) take the tutorial's charge outline. If no prompt line is up, one appears: "Tap a wright to move or act. End turn when you're done." Any tap or key clears it. No new colour, no new element. |

## Decision for the PM: the boss counter does not say "Boss acts in 2"

The brief suggested "Boss acts in 2". The rules have no boss countdown: a boss battle has `turnLimit === 0`, the number is the turn count going up, and the boss acts every turn through its ordinary intents. A countdown label would be a number the rules never resolve, which breaks "the board tells the truth". So the counter says what is true and was missing: this battle has no turn limit. If a real boss timer is wanted (the Maelstrom's pulse, say), it needs a rules field first; the HUD words are then one line.

## Files touched

Mine: `src/scenes/run/flow.ts`, `view.ts`, `styles.ts`; `src/content/data/text.json` (`screens.upgrade.note`); `src/ui/idle.ts` (+ test); `tests/e2e/buttons.spec.ts`; this file.

Other lanes' files, surgical: `src/scenes/title.ts` (Continue's CSS only); `src/ui/hud.ts` (rewind words, the idle nudge hooks, the turn sub-line and banner note); `src/ui/styles.ts` (`.sw-turn__sub`, the help line); `src/ui/hud.test.ts` (six tests added).

## Requests

- **board4 / PM: weather legend.** The shapes (rain streaks, frost stripes, gust arrows, the squall bolt, spawn chevrons, the hit ring) are on `ws/board4` only and not on main, so no legend was built: drawing one from unmerged shapes would risk the legend and the board disagreeing. Once board4 lands, the smallest good version is a row in How to play and the Almanac's "Tap for more" sheet: each shape drawn by the same function the board uses (ask board4 to export a `drawIntentGlyph(kind, ctx2d | svg)` or the path data from `src/render/intents.ts`), with two or three words each.
- **input3 (battle.ts):** the HUD cannot tell a tutorial cue from the prompt line. The nudge treats "a line with Next" or any tutorial highlight as the tutorial and stays away; a cue with neither can still get the outline after 20 s. If that ever reads wrong, pass a flag with `setHelp`.
- **words3:** `ui.idle` could live in `text.json` if the `ui` block's schema grows; the two nudge lines are in `src/ui/idle.ts` for now.
- **content:** `screens.route.note`, `screens.reward.*` and `screens.mend.note` are validated but unused by the run flow. `screens.mend.note` says "gets 2 marks back", which is wrong when the glass is one short; the card computes its own words.

## Log

### Hand-back

**Landed** (branch `ws/screens2`, main merged in at 1b85d04):
- Title Continue is two deliberate lines (the word, then the place beneath it) in a button that grows to fit; the pair below it wraps.
- `tests/e2e/buttons.spec.ts`: no button's text spills its box on the title, the nine run screens and the won/lost result panels, at 844x390, 667x375, 390x844, 1024x768 and 1280x720.
- Run screens: the foot line says what the picked card does and what happens next; the core chip, mend card, region hint and upgrade note are reworded; "Hurt taken" is "Damage taken".
- Battle HUD: "Rewind turn" in the toast and aria-label; "no limit" under the turn number in a boss battle; the help line is upright, heavier and 14 to 15 px; an idle nudge after 20 quiet seconds, once per battle, as the charge outline on the next thing to tap.

**How to see it:** `?scene=run&seed=1` then `__swRun.jump('upgrade')` and so on; the title with a saved run; `?scene=maps&map=mill-dam&hand=1` for the boss turn rail.

**Checked by eye** (headed shots): title Continue at 320x568, 667x375, 390x844; result panel, boss reward, upgrade and region map at 667x375 and 390x844; the help line at both; "no limit" in the turn rail at 844x390.

**Checked by unit tests only:** the idle nudge outline and the rewind toast in a live battle. My shot script did not get past Begin, so neither was seen headed.

**Gate:** `pnpm check` and `pnpm build` pass. Under the e2e lock: run-flow, runwire, daily-play, hud, hud4, hud-bounds, mobile, a11y and buttons, 63 passed.

**Open:** the weather legend (board4 not merged; see Requests).
