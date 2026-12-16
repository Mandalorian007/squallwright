# Workstream: runwire (real runs in the shipped game)

Worktree `.claude/worktrees/runwire`, branch `ws/runwire`, dev port 5431. Follow `_common.md`.

## Brief

**Goal:** the shipped game plays real runs. Today `main.ts` still runs the M1 path (`newM1Battle`, run null).

1. **Real runs.**
   - A new run starts from `rules.newRun(...)` and opens the run scene (`createRunScene`) at `chooseRegion`.
   - When the stage becomes `battle`, go to the battle scene. When the battle leaves `battle`, go back to the run scene.
   - Won and lost go to the run scene's end screens, then the title.
   - Title "Continue" resumes exactly where the save is: mid-battle opens the battle; between battles opens the run scene.
   - Keep the Daily Squall and the Millrace tutorial working. Millrace now appears only when the run's Reedwater picks it, so keep the tutorial's choice of battle sane.
   - Delete the M1 path only if nothing else needs it (check the e2e specs and the dev routes).
2. **Music.** The title calls `audio.setTheme('title')`. The region map plays `regionChosen` (via `setRegion`, or `playStinger` if needed). The run end screens call `playStinger('runWon'|'runLost')` if the battle didn't already.
3. **Offline update line (R-O1).** The title shows a small "Update ready · Restart" line via `onUpdateReady` from `src/game/offline/register.ts`, and unsubscribes on exit. Never mid-battle.
4. **Tutorial help tap.** `hud.onExtra({kind:'helpTap'})` advances the tutorial. The deploy line uses `DEPLOY_HELP` from `src/ui`. Call `hud.highlight?.(cue.highlight.hudPart)` and `render.highlight?.(...)`, checking the names match what exists.
5. **Flaky test fix (D-025).** The tap-to-frame latency assertion in `tests/e2e/battle.spec.ts` ("situation 1's best line, by taps") failed once at 129 ms against < 92 ms. Measure against the page's own measured frame interval, with a sane floor, never wall time under contention.
6. **Title art.** If `mountTitleBackdrop` (title-art lane) has landed on main, mount it from `title.ts` behind an optional import; otherwise leave a TODO.

**Owns:** `src/main.ts`, `src/scenes/flow.ts`, `src/scenes/title.ts`, `src/scenes/battle.ts`, `src/scenes/run/**` (wiring only), `tests/e2e/*` additions.

**Verify:** an e2e plays a real run with the bot from the title (region map, battles, reward, core screen, a second region; may stop once the second region starts). An e2e checks Continue restores a between-battle save to the run scene. Screenshots at 844×390, 667×375, 390×844 and 1280×720 to `docs/design/screens/local/runwire/`, read cold.

**Gate:** `pnpm check`, `pnpm build`, the full e2e under the lock. Commit on `ws/runwire` only; `git merge main` before hand-back; append the Log.

## Log
