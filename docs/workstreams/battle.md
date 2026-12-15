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
