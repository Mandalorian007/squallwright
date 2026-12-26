# integrate (M2) · Branch: ws/integrate · Port: 5424
Owns: `src/scenes/battle.ts` (except the hud lane's two spots: the deploy Begin and the pause DOM-click workaround), `src/scenes/title.ts`, `src/main.ts`, `tests/e2e/battle.spec.ts` (additions only) and a new `tests/e2e/daily-play.spec.ts`. Follow `docs/workstreams/_common.md`.

Read: `docs/DECISIONS.md` (D-012, D-014, D-021, D-022, D-023); the Requests in `docs/workstreams/{daily,tutorial,words,battle}.md`; `src/scenes/battle.ts`, `src/scenes/title.ts`, `src/main.ts`.

**Goal.** The merged modules aren't reachable from the game yet. Make them playable.
1. **Daily Squall.** Do the daily lane's requests:
   - `battle({ daily })` starts from `dailySetup(...).battle`, skips the run save and tracks glass per turn.
   - At the end it records the result and calls `reportDaily(result, null)`.
   - It shows `mountDailyCard`, mounted by the battle scene above or inside the result area, reachable at 844×390 and 390×844.
   - It continues to the title.
   - The title gets a "Daily Squall #N" button (`onDaily`, `dailyLabel`), wired in main.ts.
   - Words from `text.daily`.
2. **Tutorial on Millrace.** The tutorial lane's wiring as written in `docs/workstreams/tutorial.md`:
   - Create it on enter; skip it in bot mode.
   - `step` after `applySelection` and in `onSettled`, with the last dispatch's events.
   - `showHelp` priority: the scene's own lines, then the cue text.
   - Cue text from `text.tutorial` via `createTutorial`'s overrides, the words lane's ids mapped onto the cue ids; a cue with no words entry keeps its default.
   - Highlights: `render.highlight?.(...)` and `hud.highlight?.(...)` only if present (D-023 additive, not added to view.ts here).
   - A help-line tap through `hud.onExtra` kind `helpTap` if it exists; otherwise a TODO in this log.
3. **Title.** Continue (when a run is saved), then New run, then Daily Squall. A small "Replay the tutorial" in a secondary spot that calls `resetProgress`. Phone-first: 44 px targets, safe areas, the palette.

**Verify:** an e2e plays the daily from the title with the bot (`?bot=1`) to the result card; an e2e shows the first tutorial cue on a fresh Millrace; screenshots at 844×390, 667×375, 390×844 and 1280×720, looked at cold.

**Gate:** `pnpm check`, `pnpm build`, and the battle, smoke, mobile and daily e2e specs under the lock. `git merge main` before hand-back. Commit on ws/integrate only.

## Log

### 2026-12-15 · the daily and the tutorial are playable

**What landed**
- `src/scenes/battle.ts`
  - `BattleOptions.daily?: DailySetup`. A daily starts from `battleState(rules, daily.battle)`, never opens the run save (PD-D5), gets no tutorial, and tracks glass per turn with `createGlassTrack` (subscribed to the controller).
  - When it ends, `dailyOver` notes the last state, then `recordResult` into the daily slot (opened once per page) and `reportDaily(result, null)`. It mounts `mountDailyCard` inside the HUD's result panel (`.sw-result`, D-021): the panel gets `sw-result--daily`, the card replaces the HUD's own stats and notes, and "Quit to title" is hidden because Continue already goes to the title. The card's second button is `text.daily.retry` ("Play it again"): it restarts the same squall, still as a daily. Under the card sits `text.daily.done`. If no `.sw-result` exists (a stand-in HUD), the card goes into the panels layer on its own.
  - On a landscape phone (height ≤ 500) the card is laid out in two columns (outcome and stats beside the share text), so Copy, Play it again and Continue all fit at 667×375.
  - The tutorial: `createTutorial({ mapId: FIRST_MAP, text: tutorialText(text.tutorial) }, { progress, onProgress })` on enter, not in bot runs, situations or the daily. Its store is `openTutorialStore()` (exported; the engine save store `thunderclap:squallwright:tutorial`, opened once per page).
    - `stepTutorial` runs at the end of `applySelection`, with the armed ability's preview (null for a move). In `onSettled` the dispatch's events (`lastEvents`, kept in `dispatch`) are handed over and consumed by that same call. It never steps while the queue is busy.
    - `showHelp`: Stillwater confirm, then "Tap again to confirm.", then the cue's text, then the scene's deploy line. On Millrace the cue's deploy line takes the scene's place.
    - Highlights go through `render.highlight?.(tiles, unit)` and `ui.highlight?.(part)`, called only when the cue changes and only if the layer has the method (local optional types; `view.ts` is untouched).
    - `onExtra` handles `{ kind: 'helpTap' }` in its default branch (it is not in `HudExtra` yet): `tutorial.tap()`, then `showHelp()`.
  - Words to cues (`TUTORIAL_WORDS`): selectWright→select, preview→preview, almanac→almanac, intents→intents, push→push, chain→chain, glass→glass, endTurn→endTurn, spawn→spawns. `houseHit` has no cue, because the `glass` cue fires on a house hit. deploy, move, ability, friendlyFire, blocked and forecast keep the tutorial's default lines.
- `src/scenes/title.ts`
  - Continue (when saved) leads, then New run and Daily Squall side by side. With no save the buttons are Start, then Daily Squall. In portrait the Continue label drops its place ("The Reedwater, battle 1 of 3") to a smaller second line.
  - A quiet button style (bone on transparent, moss border) for the secondary buttons.
  - "Replay the tutorial" sits bottom left, opposite the version, as a 44 px text button. It answers "The tutorial will play again."
  - New options: `onDaily`, `dailyLabel`, `onReplayTutorial`.
- `src/main.ts`
  - `onDaily` starts `battle({ daily: dailySetup(loadContent(), utcDateKey(new Date())) })`, and `dailyLabel` is `${text.daily.title} #${squallNumber(today)}`.
  - A daily's restart keeps `daily`.
  - `onReplayTutorial` calls `resetProgress(openTutorialStore())`.
- `tests/e2e/daily-play.spec.ts` (new) and `tests/e2e/battle.spec.ts` (additions only), described under Verified.

**How to see it**
- `NODE_ENV=development pnpm exec vite --port 5424 --strictPort`, then `/` → Daily Squall #N. Add `?bot=1` to watch the bot play it.
- `/` → Start shows the tutorial's deploy line. Begin → "Orange marks show where each Drowned will strike."
- Screens: `docs/design/screens/local/integrate/`.

**Contracts exposed**
```ts
// src/scenes/battle.ts
interface BattleOptions { …; daily?: DailySetup }
function openTutorialStore(): ProgressStore | null;
function tutorialText(words: Readonly<Record<string, string>> | undefined): Partial<Record<CueId, string>>;
// src/scenes/title.ts
interface TitleOptions { …; onDaily?(): void; dailyLabel?: string | null; onReplayTutorial?(): void }
```

**Verified**
- e2e (under the lock):
  - The title's Daily Squall, played by the bot at 844×390 and at 390×844, reaches the result card. Copy, Play it again and Continue are all inside the viewport and at least 44 px. The run slot stays empty. Play it again replays the identical squall: the same share text, and the card says "best of 2 tries". Continue returns to the title.
  - The title shows Start then Daily, and Continue · …, New run, Daily once a run is saved. All of them fit at 844×390 with 44 px targets. Replay the tutorial clears the seen cues in the slot.
  - A fresh Millrace shows the deploy cue in the HUD's help line. After Begin it shows the words lane's intents line, so the override mapping works. A situation or a bot battle shows no tutorial line.
- I looked at screenshots at 844×390, 667×375, 390×844 and 1280×720 (title, title with a save, tutorial deploy, daily result).
- Gate numbers are in the final entry below.

**Assumed / not verified**
- The highlights and the help tap are untested in practice: neither `RenderLayer.highlight`, `HudLayer.highlight` nor the `helpTap` extra exists on main yet. They will work once those land with the D-023 signatures.
- The daily card's own words (Copy, the stat labels, the outcome words, the streak line) are the daily lane's hard-coded strings, not `text.daily`, because `card.ts` takes no words. They match `text.daily` today except for "Houses" vs "Houses saved" and "Copy" vs "Copy result".

**Proposed decisions**
- PD-I1: the tutorial runs only in a player's run, never in the Daily Squall, even when the squall draws Millrace. A first-time player who opens the daily first sees no help, and finishing that daily does not mark the tutorial done.
- PD-I2: the daily's result panel has one way out (Continue → title) plus the card's Play it again. "Quit to title" is hidden there.

**Open issues**
- The HUD's help line is one line with an ellipsis. In portrait (390 wide) the longer cue lines are cut off ("…then t…"). See Requests.
- "Replay the tutorial" resets the progress only. A player mid-run past Millrace sees it again on their next new run.
- The share text's emoji rows (🟩🟧🟥🟨) are outside the palette. They are share text, not game UI (daily lane's choice).

**Requests**
- **hud:**
  - (1) let the help line wrap to two lines in phone portrait (or shrink it), so tutorial cues aren't cut;
  - (2) add `highlight(part: HudPart | null)` and the `{ kind: 'helpTap' }` extra (D-023). The scene already calls and handles them.
  - TODO (tutorial step 4): until `helpTap` exists, `onTap` notes clear only on the next action.
- **render:** `highlight?(tiles, unit)` on RenderLayer (D-023). The scene already calls it.
- **daily:** let `mountDailyCard` take `text.daily` words (labels, outcomes, share/copied, streak lines), so the card follows content.
- **PM:** PD-I1 and PD-I2.

### 2026-12-15 · gate after `git merge main` (051fb8a, with the real board and the hud's Begin and pause)
- `pnpm check`: 43 files, 397 tests, boundaries and public ok. `pnpm build`: ok; check-dist found no dev routes and Stormwatch off.
- e2e under the lock: battle, smoke, mobile, daily and daily-play, 43 passed, 0 skipped, 0 flaky (2.0 min).
- I retook the screenshots on the real board at the four sizes and looked at them. The deploy cue reads in the HUD's help line, and Begin is on the HUD. The daily card fits at 667×375: Continue ends at y 305. The title's Continue / New run / Daily stack fits in portrait.
