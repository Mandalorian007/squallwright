# Integrate casual (D-032): phase A

The integrator merges the five finished casual lanes into local main. ws/core and ws/skin were still running and are not merged. main is not pushed: phase B pushes once every lane has landed.

## Log

### 2026-12-18: phase A (world, juice, help, flow, words4)

**Merges.** Each was a `--no-ff` merge into local main, in this order:
1. ws/world: clean.
2. ws/juice: clean.
3. ws/help: one conflict, in `src/render/index.ts`. The frame and dispose blocks needed both lanes' lines: `juice.frame()` with `boardBadges.frame(...)`, and `juice.dispose()` with `boardBadges.dispose()`.
4. ws/flow: one conflict, in `src/scenes/battle.ts` imports. I kept help's controller imports (`restartTurn`, `suggest`, `turnTouched`, `undoStep`) and added flow's `deployed` from `game/casual`. hud.ts and hud.test.ts auto-merged.
5. ws/words4: conflicts in `src/ui/words.ts`, `words.test.ts` and `hud.test.ts`. words4's copy won, since it is the voice lane:
   - `GIVE_UP_LABEL` is "Give up the run". Flow had "Give up run".
   - The loss foot reads "Start this battle over with the hearts you had. No limit."
   - The retry branch is `if (retry)`, so every non-tutorial offer counts. Tests use flow's `'always'` offer.

**Wiring**, in commit 22efe62:
- **Celebrate and rain.** `battle.ts` `battleOver` calls `celebrate(starsFor(housesHit))` on a win and `rainOut()` on a loss. Both come from `render/floaters`, and stars come from `game/casual`. This covers run, daily and tutorial battles, and fires once, after playback settles. No `starsEl` is passed: the reward screen (run/flow.ts) stamps its own star row.
- **Star words.** The reward screen adds `starWords(stars)` under the big star row, as `.sw-stars__words` with testid `run-stars-words`.
- **Hint.** `ui/hint.ts` uses `HINT_WORDS`: the label, the tip in its aria text, and `none` for the "nothing helps" line.
- **Undo.** `hud.ts` uses `UNDO_WORDS`: the Undo label, the aria text on Restart turn, and the `none` and `tip` lines in why-no-undo.
- **Tutorial.** `TUTORIAL_WORDS` in `battle.ts` is trimmed to the five live cues: selectWright, move, ability, intents and endTurn. The `RetiredCueId` type is still in `game/tutorial/cues.ts`, and is harmless.
- **Ribbon over banner.** The new `RIBBON_STEPS` set in `hud.ts` holds the `player` and `drowned` steps. The HUD step banner skips those steps because juice's ribbon announces them. The telegraph, weather, surface, phase and win banners stay. The hud tests are updated to match.
- **Labels.** In `hud.ts`, "Almanac" became "Weather" (the label, the aria text and the panel label), and "Storm-glass" became "Hearts" (the label and the meter aria). The empty-card line now reads "New weather comes at the start of each turn."

**Gate on main.** `pnpm check` passed: typecheck, lint, boundaries, public, and 98 files with 979 tests. `pnpm build` and check-dist passed. No e2e was run.

**Screenshot.** Taken at 390×844, `?scene=battle&seed=11`, dev server with the stub hub. There were no console errors and no hub requests. It shows the warm board, the hatched threat diamonds, the ready glow and the Weather and Hearts labels.

**For core:**
- The HUD still shows "Hearts 7/7", so `GLASS_MAX = 10` hasn't landed. Flow's save migration raises glassMax to whatever the rules say.
- There are two swap points:
  - `src/game/casual.ts`: re-export `starsFor` from `rules/run` and wrap `autoDeploy` in `deployed()`.
  - help's `assist.ts`: `suggestAction`, plus the `undo` and `restartTurn` action types. `rewind` is still capped by `rewindsLeft`, and core must lift that cap.
- `abilities.json` and `upgrades.json` still mention Draft and glass (from words4's log).
- `view.test.ts` pins the "+2 mend on a clean win". The vision says +3.

**For skin.** `hud.ts` changed under you, so merge main before hand-back:
- the UNDO_WORDS import
- the label renames
- `RIBBON_STEPS` in `showBanner`
- the empty-weather line

Four things are open:
- **Hint button.** Place a `[data-action="hint"]` button in the bottom bar. Until you do, help's fallback `.sw-hint-fallback` covers the Undo button in portrait, as the screenshot shows.
- **Wording.** `hud.ts:1531` still says "Pick a wright to see what they can do." The vision's word is "hero".
- **Board.** It still clips slightly at the right edge at 390 px.
- **Run styles.** flow injects its star styles in `#sw-run-stars` (run/flow.ts). You may restyle them, but the class names are the contract.
