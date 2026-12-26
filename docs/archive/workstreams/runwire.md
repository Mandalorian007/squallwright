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

### 2026-12-15 · pass 1

**What landed**
- `src/main.ts`: the flow between scenes.
  - The title's Start (New run) calls `rules.newRun`, writes the save, and opens the run scene at `chooseRegion`.
  - The run scene's `onBattle` opens the battle scene with that state. When a run's battle ends, its result panel's Continue exits with a new `{kind:'run', state}` and main opens the run scene again (reward, upgrade, lost or won).
  - Continue (`resumeRun`) resumes the save and picks the scene with `sceneFor`: a battle still in play opens the battle, anything else opens the run scene. On an end screen the slot is discarded, so a finished run is not offered again.
  - The Daily Squall is unchanged (one battle, no run, no save). Bot and situation runs never touch the player's slot.
  - The dev handle adds `__sw.run` (`state()`) and `__sw.keep(state)`, which writes the run slot so tests can stage a save.
- `src/scenes/flow.ts`: the M1 helpers are gone. Nothing else used them; the e2e and dev routes were checked. New: `FIRST_REGION`, `newRunState`, `firstRunBattle`, `sceneFor`, `runOver`, `runLabel` and `tutorialMap`.
- `src/scenes/battle.ts`:
  - **Run battles.** A run's battle exits to the run scene. `?scene=battle` without a save starts a new run's first Reedwater battle. Only a battle still in play resumes from the save.
  - **Bot.** The bot's dice are per battle (`bot:<seed>/<region>/<index>`).
  - **Tutorial.** It teaches the run's first battle, whatever map it drew (`tutorialMap`).
  - **Help line.** `DEPLOY_HELP` drives the deploy line, and a proper `helpTap` case advances the tutorial.
  - **Highlights.** Cue highlights go to `render.highlight?.` and `ui.highlight?.`; the casts are gone.
  - **Words.** `TUTORIAL_WORDS` adds `deploy`, `move`, `ability`, `friendlyFire`, `blocked` and `forecast` (the words2 request).
  - **Continue label.** `savedRunLabel` uses `runLabel`.
  - **Latency probe.** It now pairs each tap-to-frame sample with that frame's render-to-render interval (`latency().interval`).
  - **Bug fix.** A skip that dropped the battle's last beat meant the HUD never opened the result panel, and the battle had no way on. Players could hit this with skip as well as the bot. `onSettled` now replays just the end events (battleWon/Lost, glassRestored, coreGained) on the HUD and audio when the panel is missing.
- `src/scenes/title.ts`:
  - The title theme (`audio.setTheme('title')`).
  - The R-O1 line, "Update ready · Restart" (`data-testid="update-ready"`, top right). It listens through `onUpdateReady` and unsubscribes on exit.
  - The title-art backdrop (`mountTitleBackdrop`, with update, render and dispose).
- `src/scenes/run/scene.ts` (wiring), music:
  - On the region map: the title theme.
  - Setting out: `playStinger('regionChosen')` plus `setRegion`.
  - Reward and core screens: the region theme.
  - Run actions: `audio.play(events)`, which covers the glassMended and upgradeChosen stingers.
  - End screens: `runWon`/`runLost` only when `endStingerPlayed` is false, i.e. reached by Continue rather than straight from the battle that already played it.
- `src/scenes/run/flow.ts` (words2 requests):
  - The lost screen adds `resultLine(text, 'lost', seed)` under the reason.
  - The won screen adds "Read the last page" (`run-read-last`), which opens `finalPage(text)` as page 4 of 4, with a Back button (`run-last-page`, `run-page-back`).
- Tests:
  - `src/scenes/battle.test.ts`: new flow tests, and bot battles through a run's Reedwater for 3 seeds with event shadows.
  - `tests/e2e/runwire.spec.ts` (new): the bot real run, Continue at 4 viewports, and the run's end at 4 viewports.
  - `battle.spec.ts`: the latency fix (D-025), and the tutorial on seed 13, which draws Millrace.
  - `smoke`, `mobile` and `offline` specs: Start now lands on the `run` scene.

**How to see it:** `NODE_ENV=development pnpm exec vite --port 5431 --strictPort`.
- `/` then Start: a real run.
- `/?bot=1&seed=13`: the bot wins the Reedwater.
- Screenshots are in `docs/design/screens/local/runwire/`.

**Contracts**
```ts
// scenes/flow.ts
newRunState(rules, seed): GameState                       // stage chooseRegion
firstRunBattle(rules, seed, region = 'reedwater'): GameState
sceneFor(state): 'battle' | 'run'
runOver(state | null): boolean
runLabel(content, state | null): string | null           // 'The Reedwater, battle 1 of 3' …
tutorialMap(state, fallback): MapId
// scenes/battle.ts
BattleOptions.onExit(to: {kind:'title'} | {kind:'run'; state} | {kind:'restart'; state})
BattleProbe.latency(): { handler: number[]; frame: number[]; interval: number[] }
// scenes/run/scene.ts
RunSceneOptions.endStingerPlayed?: boolean
```

**The latency test (D-025)**
- The assertion is median tap-to-frame < 1.5 × max(16.7 ms, median frame interval measured while the taps landed) + 2.
- It also checks that each sample is no longer than the frame it landed in. That holds by construction unless the highlight misses the next frame.
- Measured wall time (the old after-the-fact rAF probe) is gone.

**Verified**
- `pnpm check` and `pnpm build`.
- The runwire e2e: the bot plays seed 13 from the title through millrace and two more battles to the boss, the page, the core (takes Arc), Gale Cliffs, and its first battle. It ran in about 26 s.
- Continue on a reward save opens the run scene with exactly that state.
- The run scene's Continue opens battle 2, and the title then says "battle 2 of 3".
- A lost save opens the lost screen and empties the slot.
- The full e2e under the lock: 85/85 on the branch with main merged in (after hud3). `pnpm check` passed 538 tests, and `pnpm build` and check-dist were ok.
- Other lanes' specs edited where Start now opens the run: `daily-play` (Start, then Set out, before the battle), `smoke` (the title-fit pixel allows the title-art backdrop: dark, not exactly `#0c1819`).
- Screenshots read cold: the title, region map, reward and lost screens look right at every size.

**Assumed**
- The "Update ready" line has no e2e: nothing in `register.ts` can fake a waiting worker. It is the plain listener wiring.
- The music calls are checked by reading the audio API, not by ear.

**Proposed decisions**
- PD-RW1: the tutorial teaches a run's first battle, whatever map the Reedwater drew (Millrace only when the shuffle puts it first). It never runs on the daily, situations or bots.
- PD-RW2: reaching a run's end screen empties the save slot. A reload on the end screen goes to the title with no Continue.

**Open issues**
- A legacy save with no run (old M1 saves) still plays in the battle scene and then goes to the title.
- The title's "Start" label could read "New run" when nothing is saved. That is a words call.

**Requests**
- hud: `src/ui/words.ts`'s `DEPLOY_HELP` comment is stale (words2 noted it).
- PM: `docs/workstreams/_common.md` says to run only your own specs, while this brief asked for the full e2e; I ran the full suite.
