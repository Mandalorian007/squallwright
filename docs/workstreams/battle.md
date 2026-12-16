# battle (wave 1) · Branch: ws/battle · Base: main d3adc6a · Port: 5416
Owns: `src/scenes/*.ts` except `title.ts`, `src/main.ts`, and `tests/e2e/battle*.spec.ts`.
Contracts: you consume C2 (rules), C6 (content), C10 (controller) and C11 (all the view layers). Decisions: D-010 and D-011.
**Why:** this is where it becomes a game. The design says "the board tells the truth": everything previews before you commit.

**Goal:** a complete, smooth battle loop, from the title to the battle to the result.

Other lanes are building rules, content, controller and every view layer in parallel, so:
- **Phase A (now):** build the scene against the contracts using thin stubs in `src/scenes/stubs/` (a fake rules API, a minimal render layer, and so on). Make the loop, input and event queue solid.
- **Phase B:** whenever the PM tells you a lane has merged, run `git merge main` and swap that stub for the real thing. Delete each stub once its real version is in.

**Items**
1. **`createBattleScene(ctx, opts)`:** loads content, builds rules and the controller (resuming a save if there is one), and creates the render, fx, ui and audio layers per C11. `render.render(frame)` is called before `fx.render(frame)`.
2. **Input** (touch and mouse), following the design's phone rules:
   - tap a wright to select it;
   - tap a reach tile to move;
   - choose an ability, then tap a target (a first tap previews and a second tap confirms on touch; hover previews on mouse);
   - tap empty space or press Escape to cancel;
   - hold to see through;
   - tap a Drowned to inspect it.

   Turn UI intents into rule `Action`s via `controller.legal()`. Never build an illegal action.
3. **Event queue** (architecture §4 and C11): group the events, call `play` on all four layers, wait for the longest, then `sync`. Input stays locked while it runs, and skip fast-forwards. In dev, log a mismatch whenever the view's settled state differs.
4. **Flow:** title Start leads to a new battle on Reedwater map 1 (from content), then the result panel, then Continue to the next map in M1 order, or back to the title. Pause has resume, restart and quit.
5. **Dev routes:**
   - `?situation=1..9` loads a situation via `setupOf`.
   - `?seed=` seeds the battle.
   - `?bot=1` lets the controller's bot play.
   - `window.__sw` exposes the state, legal actions and a dispatch probe for e2e.
6. **e2e** (`tests/e2e/battle*.spec.ts`), run only under the lock:
   - Play situation 1's best line through the real UI by taps, and assert the outcome through the probe.
   - Check that undo restores state.
   - Run a bot battle to completion.
   - Confirm no console errors.
7. **Feel:** selection and preview feedback must be instant, under 1 frame from a cached preview. Measure the input-to-highlight latency.

**Done when:** `pnpm check` and `pnpm build` pass and your e2e specs pass. Screenshots of a battle at 1280×720 and 667×375 are read cold. Everything is committed.

**Hand back:** the `## Log` plus a reply saying which stubs are still in place.

## Log

### 2026-12-15: Phase A, plus Phase B swaps for content, audio, controller, rules-core and mobile-shell

**Landed (all mine unless noted)**
- `src/scenes/battle.ts`: the scene. Builds the controller (resuming the run save), the render, fx, ui and audio layers, the camera and the event queue. It calls `render.render` before `fx.render`. It also has the pause and result panels and the dev probe `window.__sw.battle` (`BattleProbe`).
- `battle-model.ts`: pure input logic: `resolveTap`, `settle`, `highlightOf`, `actionUnder`, `selectionAfter`, plus the local `Controller` and `BoardCamera` types.
- `event-queue.ts`: groups events (one chain depth plays together), plays each group on all four layers, waits for the longest, then syncs. It has skip.
- `event-shadow.ts`: the dev mismatch check (`[sw:mismatch]` console error and `probe.mismatches()`).
- `gestures.ts`: tap, mouse hover, hold for see-through (350 ms), drag pan, and pinch zoom plus pan. The slop is 10 px. After a pinch, nothing counts as a tap.
- `flow.ts`: the M1 order is millrace, then reedbeds, then the-eye (`setupForMap`). A clean win gives +1 glass. Labels read "The Reedwater, battle N of 3".
- `battle-deps.ts`: the one place the collaborators are swapped.
- `src/main.ts`: `keepSaved(runSave)` at boot, and the title's Continue.
- `src/scenes/title.ts`, granted by the PM: the first button is "Continue · <label>" when a run is saved.
- `battle.test.ts`: 21 unit tests.
- `tests/e2e/battle.spec.ts`: 12 tests.

**Routes:** `?scene=battle`, `&situation=N`, `&seed=S` and `&bot=1`. All of them are dev-only. A situation or bot run never touches the save.

**Input (D-012)**
- Touch:
  - tap a wright to select it, which zooms to 1.5× around it;
  - tap a reach tile or target twice: the first tap previews, the second confirms. A second tap within 24 px of the first also confirms, even if the camera eased under the finger in between;
  - tap a Drowned to inspect it;
  - tap the sea to cancel and zoom out;
  - hold to see through;
  - drag to pan and pinch to zoom.
- Mouse: hover previews, one click acts. The select zoom is touch-only, so the camera never moves under the cursor.
- End turn and Rewind take two taps; Undo takes one.
- Escape steps back one level: resume, then skip, then disarm, then deselect, then pause. Enter confirms an armed action.
- An ability the game auto-picked never swallows a tap on another wright.
- Every built action is checked with `findLegal` against `legal()`, and the probe's `dispatch` refuses anything illegal.

**Flow:** title, then battle, then the result panel: Continue, Try again or Title. On a loss or at the end of M1, the run slot is discarded. Pause offers Resume, Restart, Quit and "Drowned act 1×/2×" (kept for the session only). On `onBackground`, the battle opens pause and calls `ctx.audio.pause()`. `onForeground` unpauses the audio and leaves the panel up.

**Save (C8, D-014):** the controller writes after every dispatch. My store is `createRunSave({ debounceMs: 0 })`, so a reload right after an action resumes exactly. e2e checks this by comparing state JSON before and after a reload, and again through the title's Continue.

**Measured (headless Chromium WebGPU, so not a frame-rate verdict)**
- Situation 1's best line played by touch, the whole battle turn: 9.6 s wall. Playback per action: bolt 1.12 s, each move 0.25 s, the Drowned turn 2.65 s.
- Bot battle, seed 5 on millrace: won in 28.8 s wall, 26 actions over 5 turns.
  - The Drowned turns played 3.80, 3.57, 3.23, 2.93 and 1.43 s.
  - They now run at `DROWNED_PACE` 1.4×. At 1× with the real rules they measured 2.0 to 5.3 s, over D-014's 2 to 4 s.
- Input latency: the handler takes 0.2-0.3 ms (median; max 1.1 ms). The highlight is in the next rendered frame. On the final run, tap-to-frame was 16.3 ms median, with headless frames 23 ms apart. A busier earlier run measured 81 ms against 58 ms frames. A headed 60 fps measurement is still to do (the critic pass).
- `pnpm check` (298 tests) and `pnpm build` pass. e2e battle + smoke + mobile: 31 passed.

**Verified vs assumed**
- Verified on the real rules:
  - situation 1's best line by taps and by clicks gives kills 1 and wright damage 2;
  - bot battles on all three M1 maps end with no event-shadow mismatch;
  - undo restores the units exactly;
  - resume is exact.
- Assumed:
  - the background pause has no e2e, because `onBackground` needs the page truly hidden;
  - the boss map 'the-eye' is only reached in unit tests (bot);
  - real board camera behaviour.

**Stubs that remain** (`src/scenes/stubs/`): `render.ts` (board), `fx.ts` (fx) and `ui.ts` (hud; that lane merged at 8e14efa, and I'm waiting for the PM's go to swap).

**Swapped and deleted:** content, rules, controller, bot, save and audio.

**Open issues**
- The stub board has no fit-to-viewport. In portrait 390×844, the 1.5× select zoom clips the board's left edge. The board lane's camera should own the fit. `onResize` is not wired, because the board layer measures itself.
- The Continue label comes from the map list (`progressLabel`), because M1 states carry `run: null`. Once runs exist, it should read `state.run`.

**Requests**
1. **PM / board:** add `camera: BoardCamera` (`zoom`, `focus(tile|null, zoom?)`, `panBy`, `zoomAt`) to C11 `RenderLayer`. Until then, I use `cameraOf(render)` duck-typing, so with no camera there are no gestures.
2. **PM / hud:** my scene-owned pause and result panels overlap the HUD's planned result panel. Decide who owns them; I'm happy to delete mine. UiIntents for continue, restart and quit would let the HUD own them.
3. **PM:** a settings slot for the Drowned speed (it's session-only now).
4. **PM:** `src/game/dev.ts` `SwState` has no battle field. I expose the probe as `__sw.battle` from main.ts, without editing dev.ts.
5. **PM:** `title.ts` was edited under the D-014 grant: Continue first, Start becomes "New run", and the confirm key only starts when no button has focus.

### 2026-12-15: the bossPhase fix, and D-021 (real fx and HUD)

**Done**
- Merged main at 26eef8c.
- **The failing bot test was a shadow gap, not a rules bug.** On the-eye, seed `a`, action 18 (`ability wren bolt (3,4)`), the Engine (d1, phase 1) took `damage hpAfter 0` and then `bossPhase {unit: d1, phase: 2, hp: 6}`. The state is right: the Engine rises into phase 2 at full health, with no death event. The event shadow didn't know `bossPhase`, so it kept hp 0. It now applies `bossPhase` (hp = `e.hp`). I added a unit test for that case.
- **D-021:**
  - `RenderLayer.camera` is used directly. `cameraOf` and the local `BoardCamera` are gone.
  - `createFx` from `src/fx` is in. The stub board's `core` is the renderer's retained `RenderCore`, made with fx's `retainedCore()` so the two share it.
  - `createUi(ctx, { audio })` (HudLayer) is in, with `SwAudio` as the mixer.
  - My pause and result panels and their CSS are deleted. The HUD's Pause raises `pause`, and the scene holds until `resume`. `quit` goes to the title. `continue` goes to the next battle; after a loss it retries the battle, and after M1 or a won situation it goes to the title. `speed` sets the Drowned pace.
  - `setForecast` runs after every settle. `setHelp` says "Tap again to confirm" (touch, armed), the Stillwater confirm and the deploy line. `setSpeed` runs on enter.
  - The HUD takes End turn's two taps, so the scene dispatches `endTurn` as soon as it's raised.
  - Event playback groups with fx's `beats()` (`groupEvents` is now that function).
  - Escape, Back and the phone going to the background open the HUD's pause panel by clicking its Pause button (there is no `openPause` on HudLayer).
  - A reload on a result panel now goes on to the next battle (won) or starts fresh (lost), because the HUD only opens the result from events.
- e2e now drives the HUD's buttons by role and class, and adds a deploy screenshot.

**Verified**
- `pnpm check`: 323 tests pass. `pnpm build` passes, and check-dist is ok.
- e2e battle + smoke + mobile, under the lock: 31 passed.
  - Situation 1 by touch took 8.5 s wall. Playback: bolt 0.77 s, each move 0.25 s, Drowned turn 2.43 s.
  - Latency: handler median 0.7 ms (max 28 ms, on the dispatching tap). Tap to frame: median 36 ms against a 31 ms headless frame.
  - Bot battle, seed 5 on millrace: won in 27.5 s wall, 26 actions, 5 turns. Drowned turns took 3.55, 3.35, 3.17, 2.80 and 1.15 s.
- I read the screenshots cold: deploy with Begin, the bolt preview at four sizes, pause, and the HUD's result panel.

**Stubs that remain:** only `src/scenes/stubs/render.ts` (board). fx and ui are swapped and deleted.

**Requests (these replace requests 1–3 above; D-021 resolved them)**
1. **hud: deploy.** The HUD's End turn is disabled outside the player phase, so it can't confirm a deploy. Until it raises `endTurn` in deploy, with a "Begin" label, the scene shows its own Begin button (testid `begin`) at the foot of the board. Then I'll delete mine.
2. **hud:** expose `openPause()` on HudLayer. For now, the scene clicks `.sw-turn button[aria-label="Pause"]` for Escape, Back and backgrounding.
3. **PM (engine.ts):** add `Escape` to the input's `globalKeys`. A focused button currently swallows Escape. The workaround is that the scene blurs a HUD button after a pointer click (`detail > 0`, outside panels).
4. ~~hud: speed not saved~~. This is resolved by the HUD follow-up (2862e7c), which I merged.

**Follow-up after 2862e7c**
- The scene reads `hud.speed` once at battle start. `{kind:'speed'}` only changes the playback pace, and the session speed setting is gone.
- `continue` after a loss now goes to the title (the run is over and the save is discarded), not to a retry. A lost situation (dev) still retries.
- Gate: `pnpm check` (328 tests), `pnpm build` (check-dist ok), and e2e battle + smoke + mobile (31 passed). The bot battle on seed 5 was won in 27.0 s.
