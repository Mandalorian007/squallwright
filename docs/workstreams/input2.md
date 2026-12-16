# input2: the command flow

You are the input2 lane of Stormwright, a phone-first weather tactics game in the Into the Breach mold. Our playtester's first look: **the game feels unintuitive**.

A parallel lane, clarity, owns hints, onboarding and how-to-play. **Your lane owns the command flow itself**: how a player selects a wright, picks a move or ability, sees what it will do, commits it, undoes it, and ends the turn by touch. The goal is that a new player does the right thing without being told.

**Setup**
- Worktree: `.claude/worktrees/input2`, on branch `ws/input2`, cut from origin/main.
- Dev port 5445: `NODE_ENV=development pnpm exec vite --port 5445 --strictPort`. Stop it by its PID when you're done.
- Read CLAUDE.md, docs/workstreams/_common.md, docs/design.md ("How a turn works", "Playing on a phone"), D-012 and the other input and mobile entries in docs/DECISIONS.md, and src/game/controller and src/ui.
- Save this brief as the top of docs/workstreams/input2.md, with your Log below it.

**Method**
1. **Map the flow as it is now.** Write out the state machine: idle → wright selected → move preview → moved → ability chosen → target preview → committed. Note every tap and where it leads, and screenshot each state at 844×390 touch in headed Playwright Chrome with WebGPU.
2. **Judge it against strong touch tactics conventions.** These are patterns, not any specific game's look:
   - One tap selects. Tapping a highlighted tile previews and a second tap commits, or a clear Confirm button commits.
   - Tapping empty space or the same unit deselects.
   - Abilities show as big, labelled buttons with costs and the outcome.
   - Move and attack ranges are visually distinct.
   - The next wright that can still act is obvious, and spent wrights look spent.
   - Undo is always visible and says what it undoes.
   - End turn warns, with one confirm, when wrights still have actions.
   - Nothing important needs a long-press or hover.
3. **Fix the gaps.** Rank them by how often a first-timer would hit them, then fix the top ones in the controller and HUD. Keep tap targets at least 44 px and keep the rules' preview as the only source of truth. Nothing new may glow beyond the three lights.
4. **Write e2e that drive the flow by touch** for the core loop: select, move, ability, commit, undo, end turn.

**Coordination**
- clarity, on ws/clarity, may also touch HUD files. Keep your edits focused on the command flow, list every file you touch in your doc, and `git merge main` often. The PM will tell you if clarity lands first.
- board3 owns src/render overlays. If you need the board to draw something new, such as a spent-wright tint or a range-style split, make a narrow API request in your doc or keep the edit minimal.
- Do not edit src/rules.

**Gate**
- `pnpm check`, `pnpm build`, and the battle, hud, tutorial and run-flow e2e under the lock with NODE_ENV=development.
- Commit on ws/input2 only. `git merge main` before you hand back.

**Hand back** a concise report: the flow before and after, the gaps you fixed, the gaps left, and the files you touched.

## Log
