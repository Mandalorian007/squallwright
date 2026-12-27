# Status

Updated 2026-12-27 (wave 18–23 merges, D-054–D-088). The PM keeps this current at each merge.

## Now
The game is complete as a game. It is live on GitHub Pages and on the Stormwatch hub (staging
hub, game listed publicly since 12-16).

- **A full run:** title, prologue, 9 battles (the Reedwater tutorial run of 3 + the Dredger, Gale
  Cliffs 1 of 8 maps + the Anchor, Rime Fens 1 of 7 + the Choir, the Eye), upgrades after each boss, story
  scenes with portraits and boss meet scenes, an ending, and save/resume between battles.
- **Battles:** calm set-up turn, telegraphed waves, stars, Try again / Try again on Easy, Hint
  that teaches, unlimited undo and restart turn, boss dive and weak spots.
- **The Daily Squall:** one seeded battle per UTC day, offline, with a share grid.
- **Shell:** offline service worker, installable portrait app with install chip and share sheet,
  crash screen with save backup, new-version reload prompt, Settings (reduce motion, large text,
  vibration, reset progress, About), no-WebGPU fallback screen, How to play,
  Stormwatch link (Discord) with achievements and anonymous events.
- **Progress:** three difficulty levels, Battles replay, a Records page, star unlocks (extra
  upgrades and hero tints), lost and arrival story beats, and a next-storm prompt after a win.
- **Owner goal (12-26):** a production-level feature set, where any request is a trivial change.
  The production audit put the features at about 65% and changeability at about 60%; the plan to
  close both is in [PLAN.md](PLAN.md).

## What is checked, and how
- `pnpm check`: typecheck, Biome, boundaries, public scan and 1,780 unit tests in 189 files. Seed-heavy tests run a default depth; `pnpm test:deep` (in the gate) runs full counts
  (D-064). `pnpm gate:quick` is for small changes.
- `pnpm gate`: adds the build and 60 e2e specs (341 tests; about 7 minutes at 3 workers, about 21 at 1) under the
  machine-wide e2e lock.
- Contracts with their own tests: `src/rules/preview-truth.test.ts` (D-039, previews equal
  results), `src/scenes/guide-truth.test.ts` (D-046, every prompt is a good move),
  `src/content/validate.ts` (content), `starts.test.ts` (deploy safety),
  `scripts/grayscale-check.mjs` and `scripts/mark-count.mjs` (D-037, D-051).
- Balance (`pnpm balance`, `scripts/kit-stats.ts`, `scripts/tutorial-stats.ts`): casual runs
  about 90% won; Hint player about 3 turns per regular battle and 3.5 per boss; strong-bot 3 stars
  about 60% in region 2 and 72% in region 3 (D-053).

## Recent waves (12-26 to 12-27)
| Wave | What landed | Decisions |
|---|---|---|
| 13 | Calm board, one gold button, battles by waves, stars, story, onboarding by lesson | D-035–D-037 |
| 14–15 | Boss dive and weak spots, preview-truth fuzz test, colour discipline, 9-battle run, teaching Hint | D-038–D-041 |
| 16 | Portraits and moods, Wren-alone tutorial, calm opening, whole edge tiles | D-042–D-045 |
| 17 | Every prompt true, one idea per tutorial battle, Rime freezes / Bolt shocks, fixed battle frame, 2-row top bar, 2 marks a tile, boss meet scenes, fairer regions 2–3 | D-046–D-053 |
| 18 | tidy18, depth18, legible18, boss18, frame18, truth18, chain18, hearts18 | D-054–D-061 |
| 19–20 | docs, gatefast, settings, crash recovery, install and share, audio pass | D-062–D-066 |
| 19–21 | registry, hero panel room, Battles replay, Records, copy in text.json, HUD split, difficulty, tests keyed to copy | D-067–D-073, D-081 |
| 21 | HUD and battle copy keys, fx split, story beats, battle-scene split, Harpooner and Raker, star unlocks, bigger region pools | D-074–D-080 |
| 22 | Rule tunables, Continue at reward, i18n done (locale overlays, Spanish complete, Language setting); cloudsave, Activity and listings are owner-gated | D-082–D-084 |
| 23 | v1.0 panel ran (averages 7.5 / 7.4 / 7.1 / 6.6 / 6.4, bar 8); fixes merged (fix23a, a11y23, flow23); panel23b averages 7.9 / 7.8 / 7.1 / 7.5 / 6.6; fix24a and depth24 merged (bonus-goal third star, chain-kill peak); re-panel 2 ran (panel23c averages 7.75 / 7.75 / 7.4 / 7.4 / 7.0); fix25a and fix25b merged (bonus pill from battle 1, first-daily intro, Rain card at Millrace turn 3); re-panel 4 pending | D-085–D-088 |

## Lanes running
None.

## Known gaps (from the production audit)
- No real-phone perf numbers; the privacy text awaits owner sign-off.
