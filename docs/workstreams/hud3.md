# hud3 · Branch: ws/hud3 · Base: main fef6b93 · Port: 5433
Owns: `src/ui/**`, `src/game/daily/card.ts`, the `daily` keys of `src/content/data/text.json`, `tests/e2e/hud*`, and this doc. A runwire lane edits `battle.ts`, `title.ts` and `main.ts`; don't touch those. A words2 lane edits other text.json sections. Follow `docs/workstreams/_common.md`.

Read: `docs/workstreams/critic.md` (findings and scorecard), `docs/workstreams/a11y.md` (R5), `docs/workstreams/hud2.md`, `docs/workstreams/integrate.md` (requests), `docs/design.md` (palette: the storm-glass is rime blue; three lights only), `src/ui/**`, `src/game/daily/card.ts`, `src/content/data/text.json`.

Fix these HUD items:
1. **The readout contradicts the forecast (critic P1).** The selection readout says "Kills 1 · houses safe" while the End-turn forecast says "2 houses hit". Make the readout clearly about this one action, for example "This bolt: 1 kill, no house hit". Or show the change against the forecast. The board must tell the truth; no contradictions.
2. **Cancel off-screen (critic P1).** At 844×390 the ability panel's Cancel button runs about 13 px past the bottom edge. Fix the layout at every viewport and add an e2e bounds check for all HUD buttons at 844×390, 667×375, 390×844 and 1280×720.
3. **Storm-glass pips are lamp orange.** The design gives the glass rime blue. Fix them, keep the three-lights law, and keep the a11y contrast tests passing.
4. **"ALMANAC" label clipped at the top edge at 844×390 (a11y R5).**
5. **Help line.** It may wrap to two lines (D-025); today it is cut off with an ellipsis in portrait. Keep it inside the layout.
6. **Daily card words.** Copy, the stat labels and the outcome words are hard-coded in `src/game/daily/card.ts`. They should come from `text.daily`. Check `text.daily`'s keys and add any missing ones to text.json under `daily` only.
7. **Banner timing.** Each "YOUR MOVE" and "TELEGRAPH" banner stays about 1.5 s. On a phone, shorter is better. Propose and implement a faster cadence without hiding information. Respect the HUD speed setting.

Verify with screenshots at all four viewports, read cold.

Gate: `pnpm check`, `pnpm build`, and the battle, smoke, mobile, daily-play, hud and a11y e2e under the lock. Commit on ws/hud3 only; never touch main.

## Log

### 2026-12-15: all seven items

**Branch** `ws/hud3`. **Routes checked**: `?scene=hud`, `?scene=hud&situation=3`, at 844×390, 667×375, 390×844 and 1280×720. Screens (git-ignored) are in `docs/design/screens/local/hud3/`.

1. **Readout vs forecast (critic P1-2).** The selection readout is now about the one action and says so. It reads "This bolt: kills 2 · no house hit · end turn: houses hit 2 → 0", next to "If you end now: 2 houses hit".
   - The end-turn part comes from running `forecastTurn` on the preview's state: the same rules, on a copy.
   - Its wording:
     - "still N houses hit" when the move doesn't change the forecast;
     - "houses hit b → a" when it does, coloured good when the number falls and bad when it rises;
     - "the battle is lost" or "no longer lost" when the move decides the battle;
     - nothing when the forecast is calm before and after.
   - Action counts are lower case after the lead. "houses safe" is now "no house hit".
2. **Cancel off-screen (critic P1-6).** Cancel moved out of the ability stack into a head row beside the wright's name (`.sw-abil__head`).
   - Phone landscape: a 44 px × square with the word hidden (aria-label "Cancel").
   - Portrait: it keeps its word, ordered after the hint.
   - The left rail also sheds Almanac detail in steps when it would overflow (`fitRail`, `data-fit` = more, next, when, fx, short). On 667×375 that drops only the "Tap for more" row.
   - New e2e `tests/e2e/hud-bounds.spec.ts` covers all four viewports. For every wright and every armed ability, every visible HUD button sits inside the viewport at ≥44 px. It also checks the a11y R5 label gap, the glass colour, the action readout and the help wrap.
3. **Storm-glass marks** are rime `#a8e1ff`, flat, with no glow (rime is a colour, not a light). The a11y contrast unit tests pass.
4. **"ALMANAC" clipped (a11y R5).** In phone landscape the Almanac card is padded 9 px on top, so the label sits 10 px inside the card.
5. **Help line (D-025)** wraps to two lines (line-clamp 2) in every form factor, inside the readout band. There is no ellipsis at one line. Readout parts don't break mid-part.
6. **Daily card words** come from `text.daily`: the title kicker, the outcome by `reason`, the stat labels, Copy (`share`), the Copied note and the streak line (`streak.*` plus the `labels.best`/`labels.attempts` tries).
   - `daily.share` changed from "Copy result" to "Copy". daily-play e2e asserts the button names `Copy · Play it again · Continue`.
   - Stat labels now read "Houses saved" (was "Houses").
   - The streak line now uses the content's words: "Days in a row: 4. Days held in a row: 2." It used to be "Streak: N days played · M won".
   - The share *text* (`share.ts`) is unchanged; daily.spec pins its format.
   - New `src/game/daily/card.test.ts`.
7. **Banner cadence.** See "Banner cadence" below.

**Banner cadence (proposal, implemented).** The old banners held about 1.5 s for every step.
- New holds: "Your move" 0.9 s; the Drowned, telegraph and weather steps 0.75 s.
- At HUD speed 2× they halve, with a 0.45 s floor (`bannerSeconds(step, speed)` in `hud.ts`).
- "Your move" also goes as soon as the player taps a wright.
- No information is lost. Banners only name the phase; what happens in it plays on the board and in the log at the Drowned pace, which is unchanged. The turn label and forecast stay on screen throughout.
- Reduced motion is unchanged: the banner shows and hides without the slide.

**Contracts (in `src/ui`, mine).**
- `readPreview(p, forecast, ctx?: ActionContext)`, with `ActionContext = { what; before?; after? }`, in `readout.ts`.
- `bannerSeconds(step, speed)`.
- `mountDailyCard(…, { words? })` and `streakLine(words, streaks, attempts)`.
- New DOM: `.sw-abil__head` and `.sw-read__line`. Note: `.sw-abil__cancel` is no longer full width.

**Verified:** on the merge of main e438ecb: `pnpm check` (537 unit tests), `pnpm build`, and e2e battle, smoke, mobile, daily-play, hud, hud-bounds, a11y and board, 61 passed, 0 failed, 0 skipped. Screenshots read at all four viewports.
**Assumed:** that "Copy" over "Copy result" is acceptable copy. It is the content lane's call; the key is theirs to reword if the layout allows.

**Requests**
- Content/PM: add `daily.manual` ("Select the text to copy it.") to `DailyText` and `validate.ts`. `card.ts` holds it as a constant until then. I didn't add the key, because `c.exact` would fail validation.
- Daily lane: `share.ts` `outcomeWords` (used in the share text) could read `text.daily.outcomes` too, so the card and the shared text never disagree.
- a11y (optional, from R5's notes): an aria-label on End turn when it reads Confirm or Skip. Not done; it is battle.ts's call site.

### 2026-12-15: merged main (e438ecb)

- `DEPLOY_HELP` now reads `text.tutorial.deploy` (words2 added it). The stale comment and the fallback are gone.
- Banner height: hud3 changed only the banner's *timing*, not its size or position, so board2's `BANNER_H = 66` in `src/render/camera.ts` still holds.
  - Request (board3/PM): if the constant should go, the HUD can report the banner's band as a top inset from `hud.safeInsets()`. I didn't add that here, because nothing in the banner layout changed and it would move the board for every caller.
- The daily tries clause reads "Your best of N tries." daily-play e2e pins the lower-case "best of N tries".

### 2026-12-18: refine3 (#2, #8, #10)

**Branch** `ws/hud3`. **Routes checked**: `?scene=battle&seed=7` (and seed 2 for a killing Bolt), `?scene=hud` with a boss battle, a lost battle; at 390×844, 360×780 and 844×390. Screens (git-ignored) are in `docs/design/screens/local/hud3/`. `window.__swOverflows()` is empty at all three on every step shot.

1. **#2 Ability card, two lines max (portrait).** Line 1 is the icon and the name. Line 2 (`.sw-abtn__line`) is one short status ("After move", "Walk first", "No target", each ≤ ~75 px so it fits the 360-wide card) or icon-and-number chips. The long words (what it does, the tip, the count badge) are hidden in portrait; they stay in the aria-label and on the coach bar. Landscape and desktop are unchanged. The `[class]` bump in carnival.ts lifts these rules over styles.ts's aiming and pending card rules.
2. **#8 Chips.** `outcomeChips(b, events, max)` in outcome.ts: star Win, house −N, heart −N or Down, skull N, sword N (damage to Drowned that survive), rime N, gust N, else "Ice" or "No effect". The pending card shows the first 2; an idle or aiming card shows sword damage and the reach ring with the live range. No "…" anywhere: the line is nowrap with an overflow clip as a backstop.
3. **#8 Live range (Long reach).** `liveRange`, `abilityStat` and `liveAbilityWords` in hud.ts add `GROUNDED_REACH` to Bolt when the run holds `grounded`: the card chips, the landscape stat line ("range 1–6"), the ability text ("1 to 6 away") and the inspector. **Hook outside my files:** `rangeOf` in `src/scenes/battle.ts` (no owner this wave) now does the same, so the coach bar's aim line and the dim lane say 1-6 too.
4. **#8 Forecast label.** "If you end turn now:" (`FORECAST_LEAD`). A selected action reads "After this bolt, if you end turn:".
5. **#8 Hint cost.** `costWords` in hint.ts appends " Osric takes 2." (or "Wren takes 1 and Osric takes 3.") after the gains. It reads rules3's `cost?: { unit, damage }[]` (their commit 17181ea on ws/rules3) and is a no-op when the field is missing, null or empty. hint.ts has no owner this wave: logged as a hook.
6. **#10 One help line.** The command row's own hint (`.sw-abil__hint`) shows in portrait only when nothing is picked and the coach bar is empty. input2.spec now expects it hidden while the coach says "Tap a hero to pick them".
7. **#10 "Turn 3 · Boss".** `turnLabel` takes `kind`. The HUD renders the count and a `.sw-turn__boss` span. Portrait reads "Turn / 14 · Boss" and the weather chip drops its icon to make room. Landscape's turn box is 35 px wide, so "Boss" stacks small and gold under the number. The "no rush" sub-line is gone. boss-turn.spec checks "14 · Boss" and the fit at 5 viewports.
8. **#10 Loss title.** `nearMiss(b)` is true when:
   - the boss is at ≤ max(2, ¼) health;
   - it is the last turn of a timed battle;
   - or at most one Drowned with ≤ 2 health is left.

   Only then is the title "So close!". Otherwise it reads "The Drowned held the shore. Try again?", which takes 3 lines at 360 wide and 1 in landscape.

**Gate:** `pnpm check` passed (1000 unit tests) and `pnpm build` passed. e2e under the lock, with my dev server stopped:
- 47 passed: hud-bounds, boss-turn, onboard1, input2 and a11y;
- 60 passed: aim5, battle, board5, hud5, readout, rime1 and units4.

**Note:** vite's watcher ignores paths under `.claude/`, so a dev server started in a worktree doesn't hot-reload. Restart it to see an edit.
