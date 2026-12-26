# Status

Updated 2026-12-26 (wave 18–20 merges, D-054–D-066). The PM keeps this current at each merge.

## Now
The game is complete as a game. It is live on GitHub Pages and on the Stormwatch hub (staging
hub, game listed publicly since 12-16).

- **A full run:** title, prologue, 9 battles (the Reedwater tutorial run of 3 + the Dredger, Gale
  Cliffs 1 + the Anchor, Rime Fens 1 + the Choir, the Eye), upgrades after each boss, story
  scenes with portraits and boss meet scenes, an ending, and save/resume between battles.
- **Battles:** calm set-up turn, telegraphed waves, stars, Try again / Try again on Easy, Hint
  that teaches, unlimited undo and restart turn, boss dive and weak spots.
- **The Daily Squall:** one seeded battle per UTC day, offline, with a share grid.
- **Shell:** offline service worker, installable portrait app with install chip and share sheet,
  crash screen with save backup, new-version reload prompt, Settings (reduce motion, large text,
  vibration, reset progress, About), no-WebGPU fallback screen, How to play,
  Stormwatch link (Discord) with achievements and anonymous events.
- **Owner goal (12-26):** a production-level feature set, where any request is a trivial change.
  The production audit put the features at about 65% and changeability at about 60%; the plan to
  close both is in [PLAN.md](PLAN.md).

## What is checked, and how
- `pnpm check`: typecheck, Biome, boundaries, public scan and about 1,430 unit tests in about
  150 files. Seed-heavy tests run a default depth; `pnpm test:deep` (in the gate) runs full counts
  (D-064). `pnpm gate:quick` is for small changes.
- `pnpm gate`: adds the build and 42 e2e specs (about 245 tests, about 5 minutes) under the
  machine-wide e2e lock.
- Contracts with their own tests: `src/rules/preview-truth.test.ts` (D-039, previews equal
  results), `src/scenes/guide-truth.test.ts` (D-046, every prompt is a good move),
  `src/content/validate.ts` (content), `starts.test.ts` (deploy safety),
  `scripts/grayscale-check.mjs` and `scripts/mark-count.mjs` (D-037, D-051).
- Balance (`pnpm balance`, `scripts/kit-stats.ts`, `scripts/tutorial-stats.ts`): casual runs
  about 90% won; Hint player about 3 turns per regular battle and 3.5 per boss; strong-bot 3 stars
  about 60% in region 2 and 72% in region 3 (D-053).

## Recent waves (all on 12-26)
| Wave | What landed | Decisions |
|---|---|---|
| 13 | Calm board, one gold button, battles by waves, stars, story, onboarding by lesson | D-035–D-037 |
| 14–15 | Boss dive and weak spots, preview-truth fuzz test, colour discipline, 9-battle run, teaching Hint | D-038–D-041 |
| 16 | Portraits and moods, Wren-alone tutorial, calm opening, whole edge tiles | D-042–D-045 |
| 17 | Every prompt true, one idea per tutorial battle, Rime freezes / Bolt shocks, fixed battle frame, 2-row top bar, 2 marks a tile, boss meet scenes, fairer regions 2–3 | D-046–D-053 |
| 18 (partly merged) | tidy18, depth18 (damage chips after Act I, hardy beetles, Shellback armor 2), legible18, boss18 (Dredger hulk, jam feedback) | none yet |

## Lanes running
| Lane | Wave | Scope |
|---|---|---|
| frame18 | 18 | the board uses the whole phone |
| truth18 | 18 | every pointer true (words, hint, kit card, tutorial cues, peek chips) |
| chain18 | 18 | Bolt shows its whole path |
| hearts18 | 18 | one honest health story (HUD hearts, plates, results) |
| docs19 | 19 | these docs, the cookbook, small dead-code fixes |
| gatefast | 19 | load-proof tests, a quick gate |
| settings20, crash20, pwa20 | 20 | settings screen, crash recovery, install and share |

## Known gaps (from the production audit)
- Copy and rule numbers are not data: changing Bolt's damage means editing prose in several
  places (copykeys, wave 19).
- No registries for heroes, abilities, weather and regions: ids are literal in many files
  (registry, wave 19). See [cookbook.md](cookbook.md) for today's steps.
- Three very large closures: `createHud`, `createBattleScene`, `createFxLayer` (wave 19 splits).
- No settings, credits or privacy page, difficulty choice, level select, or real-phone perf
  numbers yet (waves 20–21).
- e2e specs assert English text and raw coordinates (testkeys, wave 19).
