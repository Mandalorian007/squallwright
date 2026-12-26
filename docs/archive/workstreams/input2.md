# input2: the command flow

You are the input2 lane of Squallwright, a phone-first weather tactics game in the Into the Breach mold. Our playtester's first look: **the game feels unintuitive**.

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

## The flow, mapped

The command flow lives in three places: `src/scenes/battle-model.ts` (pure: what a tap means), `src/scenes/battle.ts` (applies it, talks to the HUD and the board) and `src/ui/hud.ts` (the buttons). Picking is `pick` in `src/render/index.ts`.

### Before (main at 2a40666)

| State | What the player sees | Taps out of it |
|---|---|---|
| Idle | Rail hint "Tap a wright to act". End turn is the loudest button from the first second. | Wright or its card: select (camera eases to 1.5×). Drowned: inspect card. |
| Wright selected, not moved | Reach as whitewash frames. Ability buttons in the left rail. No line saying what to do. | Reach tile: move waits. Same wright: deselect. Other wright: select it. Ability button: aim. Any other tile, or the sea: deselect. |
| Move waiting | Ghost and path. The help line "Tap again to confirm." is set but the readout shows the preview instead, so it is never seen. No button. | Same tile: move. Other reach tile: waits there instead. A miss: the wright is deselected. |
| Moved | Wright stays selected. With one usable ability (Wren), the game aims it (`auto`). | Ability button, target tile, Undo. |
| Ability aimed | Targets as tint and diamond. The button is `aria-pressed`. Cancel (X) in the rail. | Target: waits. **The same ability button: un-aims it.** A miss: back to the bare wright. |
| Target waiting | Full preview. Same hidden help line. No button. | Same tile: act. A miss: the ability is dropped. |
| Acted | Selection clears. Card reads "Done" in muted text. | |
| End turn | Two taps, always. The confirm shows the house forecast only. | |

### Judged against touch tactics conventions

Ranked by how often a first-timer hits each one.

| # | Gap | Status |
|---|---|---|
| 1 | critic2 C1: a tap aimed at a lit tile behind a wright selects the wright. Every move "up the screen" past a wright fails. | Fixed |
| 2 | critic2 C2: tapping the ability that already reads as chosen un-aims it; the next tap opens an inspect card. | Fixed |
| 3 | critic2 C3: nothing says a wright can act without moving. | Fixed (rail label and command line); tutorial wording is a request to clarity |
| 4 | No Confirm button. "Two taps" is the only way to commit, and the line that says so is hidden behind the preview. | Fixed |
| 5 | A missed tap while something waits throws away the whole selection. | Fixed: it drops only the waiting tap |
| 6 | End turn confirms without saying wrights can still act, and is the loudest button all turn. | Fixed |
| 7 | An ability with no legal target looks usable and only buzzes. | Fixed: "No target from here", disabled |
| 8 | Spent wrights look like ready ones on their cards. | Fixed on the cards; a board tint is a request to board3 |
| 9 | Cancel deselects everything, whatever was open. | Fixed: one step back |
| 10 | Default deploy stacks the wrights side by side (critic2 P2). | Request (content); C1 no longer depends on it |
| 11 | Nothing points at the next wright after one acts. | Left: see open issues |
| 13 | clarity: an out-of-reach tap while aiming cancelled the ability without a word. | Fixed: the aim stays, the line says "Bolt can't reach there. Tap a marked tile, or Cancel." |
| 14 | Undoing a move left the wright aiming the ability the game had picked after the move, so the lit tiles never came back. Found by my own e2e. | Fixed in `settle` |
| 12 | Playtest: "I am confused how I pick one of my characters, pick a move and target it." No line said what to tap when nothing was selected, Move was not a visible choice, and Cancel appeared only part of the time. | Fixed: a prompt for every state, a Move button beside the abilities, Cancel from the first tap |

Already right, and kept: one tap selects; tapping the same wright deselects; move reach (frames) and ability targets (tint and diamond) look different; Undo is always in the right rail, names the wright, and greys out when there is nothing to undo; nothing needs a long press (hold is an extra: see-through and inspect).

### After

| State | What the player sees | Taps out of it |
|---|---|---|
| Idle | Prompt: "Tap a wright to pick them." End turn is a plain button until every wright has acted. When nobody can do more: "No wright can do more. End the turn." | |
| Wright selected | Rail: "Wren: move or act", then the choices as labelled buttons: **Move** ("Tap a lit tile", filled because it is the choice to start with) and each ability, with **Cancel** beside Move. Command line: "Tap a lit tile to move, or Bolt to act here." An ability with nothing in reach reads "No target from here". | As before, and **a lit tile wins over any model standing in front of it**. |
| Move waiting | Preview, and a **Confirm** button with Cancel beside it in the rail head. | Same tile or Confirm: move. A miss or Cancel: only the waiting move goes. |
| Moved | Rail: "Wren: can act". Move reads "Moved" and is off. With one ability it aims itself; with two the prompt says "Pick an ability to act." | |
| Ability aimed | The button fills bone and reads "Aiming: tap a target". Command line: "Aiming Bolt. Tap a marked tile to see what it does." | **The same button: still aimed.** Move: back to the lit tiles. Cancel: back to the bare wright. |
| Target waiting | Preview, Confirm ("Confirm Bolt" to a screen reader), Cancel. | Same tile or Confirm: act. A miss or Cancel: still aiming. |
| Acted | Card dims (name, pips, edge). Prompt: "Tap another wright." while one is left. | |
| End turn | First tap: "Confirm" with "2 wrights yet to act" when some have not acted (true whatever they could reach), the house forecast otherwise (the forecast line stays above the button either way). | Second tap ends. |

Cancel, Escape and Back all take the same single step: the waiting tap, then the ability, then the wright.

## Files touched

- `src/scenes/battle-model.ts`: a miss while armed only disarms; `stepBack`, `canStillAct`, `flowHint` (new, pure).
- `src/scenes/battle.ts`: `chooseAbility` no longer toggles; Cancel and Back use `stepBack`; the `confirm` extra; `showHelp` shows the command line; `showCommand` feeds the HUD.
- `src/ui/hud.ts`: `HudCommand`, `HudLayer.setCommand`, `HudExtra { kind: 'confirm' }`; the Confirm button; Aiming and no-target states; rail label; End turn's look and confirm text.
- `src/ui/hud.ts` and `src/scenes/battle.ts` again for the playtest note: `HudExtra { kind: 'move' }`, the Move button and the `.sw-abil__act` row (Move or Confirm, with Cancel), Cancel shown whenever a wright is selected.
- `src/ui/styles.ts`: `.sw-abil__act`, `.sw-abil__move`, `.sw-abil__confirm`, `.sw-abtn[data-aiming]`, the dimmed done card. All flat colour: nothing new glows.
- `src/ui/index.ts`: exports `HudCommand` and `ABILITY_NAME`.
- `src/render/index.ts` (board3's file, one 4-line branch in `pick`): with a selection up, a tap whose tile column is a lit tile returns that tile before the unit boxes are considered.
- Tests: `src/scenes/battle.test.ts`, `src/ui/hud.test.ts`, `tests/e2e/input2.spec.ts` (new).

## Requests

- **clarity (cue copy):** done by clarity (the `move` cue now reads "Tap a lit tile to move, or an ability to act here"); my prompt uses the same words. The command-line wording is in `flowHint` in `src/scenes/battle-model.ts`; change any of it freely, the tests that pin it are in `src/scenes/battle.test.ts` and `tests/e2e/input2.spec.ts` (the e2e matches only "to move, or" and "to act from here").
- **content / PM (default deploy, critic2 P2):** rules place the wrights on the first three tiles of a map's `deploy` list. On nine maps those three touch in a row or an L (two adjacent pairs): sea-wall, the-light, mill-dam, millrace, sandbox, sluice, floodmeadow, lantern-mere, still-pool. Reorder each list so the first three do not touch, and where the tiles are all one row (mill-dam, sandbox) add or move a tile. I did not do it from the scene: dispatching deploy swaps at battle start would change every seed's opening state and history.
- **board3 (optional):** a spent-wright tint on the board (a wright that has acted drawn a step darker, no glow), so "who is left" reads on the board as well as on the cards. The render view does not read `acted` today; it would need to take it from the synced state.

## Log

### Hand-back

**What landed** (files under "Files touched"): the command flow reworked around four rules. One line always says what to tap next. The choices for a selected wright are labelled buttons (Move, each ability) with Cancel beside them from the first tap. A waiting tap shows a Confirm button as well as accepting the second tap. Nothing a player taps cancels in silence.

**How to see it:** `?scene=battle&situation=1` at 844x390 touch (tap Osric, a lit tile, Confirm, Undo, Bolt, a far tile, End turn). `?scene=battle&seed=11` for tiles behind wrights. The e2e writes screenshots to `docs/design/screens/local/input2/`.

**Contracts exposed**
- `src/ui/hud.ts`: `export interface HudCommand { canMove: boolean; usable: readonly string[]; confirm: string | null }`; `HudLayer.setCommand(command: HudCommand | null): void`; `HudExtra` gains `{ kind: 'confirm' }` and `{ kind: 'move' }`.
- `src/scenes/battle-model.ts`: `stepBack(legal: readonly Action[], sel: Selection): Selection`; `canStillAct(legal: readonly Action[]): UnitId[]`; `flowHint(state: GameState, legal: readonly Action[], sel: Selection, device: Device, nameOf: (ability: AbilityId) => string): string | null`; `TapResult` gains `{ kind: 'miss'; ability: AbilityId }`; `settle` drops a game-picked ability when the wright can move again.
- `src/render/index.ts` `pick`: with a selection up, a lit tile under the tap wins over any unit box.

**Verified:** unit tests; the e2e listed in the hand-back message; screenshots 02 and 03 read by eye at 844x390 (Move, Cancel, Confirm fit the left rail at 44 px or more; nothing new glows, the chosen button is flat bone).
**Assumed, not verified:** portrait (390x844): Move is hidden there and Confirm and Cancel sit in the ability strip by CSS only; never looked at. Mouse wording goes through clarity's `forMouse`. "Before" screenshots were never captured (the lock queue starved the job and the source had moved on); the Before table is from the code and critic2's write-up.

**Findings handed to me, and where they stand**
- critic2 C1, C2, C3: fixed, C1 and C2 under e2e.
- clarity (1) silent cancel: fixed. (2) hidden "Tap again to confirm": the Confirm button and the armed line replace it. (3) wright behind a tall rock: left to board3's fade; not re-tested by me. (4) taps ignored at battle start: not reproduced; input is locked while events play, and the opening plays events, which is my best guess.
- qa (a) the lit tile behind the selected wright's own body: the same `pick` branch covers it (any lit tile wins over any unit box); the e2e covers a tile behind another wright, not the wright's own. (b) the Anchor's box over (2,3): covered when (2,3) is a lit tile; with nothing selected the box still wins and the tap inspects the Anchor. (c) no-target ability: disabled, reads "No target from here".

**Proposed decisions:** D-012 gains "a Confirm button stands beside the second tap"; D-014's one line now always carries a prompt in the player phase outside the tutorial.

**Open issues**
- In the tutorial a cue outranks the prompt, so the prompt is silent while a cue shows.
- No pointer to the next wright after one acts beyond the prompt "Tap another wright." and the dimmed card.
- A tap on an unlit, empty tile in move mode still deselects the wright without a word.
- Default deploy and the board tint for spent wrights are requests above.
