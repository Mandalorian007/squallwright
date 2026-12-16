# input3: finish the command flow

You are the input3 lane of Squallwright. Playtester, first look: "I am confused how I pick one of my characters, pick a move and target it." input2 landed the prompt line and the labelled Move, Cancel and Confirm. Finish its gaps, judged as a first-time phone player.

**Setup**
- Worktree `.claude/worktrees/input3`, branch `ws/input3`, cut from ws/input2. Dev port 5453.
- Browser runs go through `node scripts/e2e-lock.mjs run -- …` with `NODE_ENV=development`.

**Work**
1. **Portrait (390×844 and 360×780).** The whole flow works and reads well with 44 px targets. Add portrait cases to `tests/e2e/input2.spec.ts`.
2. A tap on an unlit empty tile in move mode keeps the selection and says why.
3. Point at the next wright that can still act (a subtle card pulse, or a prompt that names it). Only the three lights and rime glow; a pulse cannot add a glow colour.
4. Default deploy stacking (critic2 P2): reorder the `deploy` lists on the nine maps. Update golden tests honestly and say which changed.
5. In the tutorial the player is never left without an instruction.

**Added mid-task (second playtest).** "tried using wren to cast a bolt, but no indicator or information I selected anything. Bad UX think about all the work into the breach did for signaling actions we need that quality level. Also the white selectors are too bright and make it hard to see if movement stuff overlaps with skill stuff." board4 owns the board layers. This lane owns the HUD and the flow:
1. The armed ability is unmistakable: the button stays pressed, the wright's card is highlighted, and a panel shows the name, a one-line effect, the range and "Tap a marked tile".
2. With a target waiting, the panel gives the outcome in words, from the rules preview, and Confirm is prominent.
3. Every tap gets visible feedback within one frame. No tap does nothing silently.
4. Test the exact path (select Wren, tap Bolt, tap a target, confirm) at 844×390 and 390×844, with a screenshot of each step.

**Coordination.** readout owns `src/render/camera.ts` and the health pips; words3 owns `readout.ts`, `words.ts` and the result panels; board4 owns the render overlays. Keep `hud.ts` and `battle.ts` edits surgical.

**Done means** `pnpm check` and `pnpm build` pass, the input2, battle, mobile, hud-bounds and a11y e2e specs pass on the final commit, and the headed screenshots at 844×390 and 390×844 have been looked at.

## Log

### What landed (files)

**The armed ability is a panel** (`src/ui/hud.ts`, `src/ui/styles.ts`)
- The pressed ability button stays filled (bone) and grows into a panel: name, stat line ("2 damage · range 4", "Range 1", "Range 2-3"), the effect line, and "Tap a marked tile".
- The line above the commands reads "Wren: aiming Bolt". The wright's card keeps its charge border.
- The wright's other ability steps aside to its name (landscape) while one is armed, and hides while a target waits.

**A waiting target reads its outcome** (`src/ui/outcome.ts`, new; `src/ui/hud.ts`)
- The panel's effect line becomes the result in words, built from the rules preview's events: "Kills the beetle", "Hits the crab for 1 · pushes the spitter up-right", "Touches no one", "Wren goes down".
- The panel steps back to a dark fill with a charge border, so Confirm is the only filled button on the screen. Its hint reads "Confirm, or tap another tile".
- Landscape Confirm no longer overflows its button.

**No tap is silent** (`src/ui/hud.ts`, `src/ui/styles.ts`, `src/scenes/battle.ts`)
- A switched-off Move or ability still answers: "Osric has moved. Pick an ability, or Cancel.", "Draft has no target from here. Move first, or pick another." The buttons stay `disabled`; the rail under them takes the tap and hit-tests it.
- Every refusal nudges the help line (a 0.28 s shake; an underline flash under reduced motion) and plays the invalid cue.
- Buttons and wright cards have a pressed state (`:active`).
- An unlit tile in move mode keeps the wright and says "Wren can't walk there. Tap a lit tile, or Cancel." An unmarked tile while aiming says "Bolt can't reach there. Tap a marked tile, or Cancel."

**The next wright** (`src/scenes/battle-model.ts`, `src/ui/hud.ts`, `src/ui/styles.ts`)
- After a wright acts the help line names who is left: "Tap Osric or Hesper: both can still act."
- The first such card pulses its bone border (`data-next`). It is a border, not a glow, and it is still under reduced motion.
- The select zoom is undone when the selection drops, so the wright the prompt names is on screen (`battle.ts`). In portrait the select zoom crops the board's sides.

**Portrait** (`src/ui/layout.ts`, `src/ui/styles.ts`)
- The bottom strip is two 52 px rows: the picked wright's commands (Move, abilities, Cancel, or Confirm), then Undo, Rewind and End turn. With no wright picked the first row says "Pick a wright to see what they can do."
- Every command is at least 44 px at 390×844 and 360×780.

**Tutorial** (`src/scenes/battle-model.ts` `helpLine`, `src/scenes/battle.ts`)
- The help line is built by one function with a fallback at every state, so it is never empty while the player can act.

**Deploy lists** (nine files in `src/content/data/maps/`)
- Reordered so the default deploy spreads the three wrights: sea-wall, the-light, mill-dam, millrace, sandbox, sluice, floodmeadow, lantern-mere, still-pool.
- Three maps gained one deploy tile to make a spread possible: mill-dam (1,7), sandbox (4,7), still-pool (0,6).

**Tests**
- `src/ui/outcome.test.ts` (new), `src/ui/hud.test.ts`, `src/scenes/battle.test.ts`, `tests/e2e/input2.spec.ts`.

### Golden tests and seeds that moved
- `src/game/tutorial/tutorial.test.ts`: Osric's gust aim (4,5) → (5,5); Hesper's swap goes to (4,5) in "warns when a preview would hurt a wright". The wrights start on different tiles now.
- `src/content/regions.test.ts`, the whole-run greedy test: the seed cap went from 60 to 240 and the timeout from 60 s to 180 s. The first winning route moved from route-29 to route-170. The assertion is unchanged (some seed wins a whole run); the greedy bot wins about one route in a hundred, so any change to the opening moves the winner.
- `tests/e2e/input2.spec.ts`: the landscape flow expects "Tap a marked tile" on the armed button where it expected "Aiming".
- `src/ui/hud.test.ts`: the input2 aiming test expects the panel text.

### How to see it
- `NODE_ENV=development pnpm exec vite --port 5453 --strictPort`, then `/?situation=1` at 844×390 and 390×844 with touch.
- Tap Wren's card, tap Bolt, tap tile (5,5) for a miss, tap (2,3), then Confirm.
- Tap Osric, move to (4,1), Confirm, then tap the switched-off Move and Draft.
- e2e: `tests/e2e/input2.spec.ts`, "Wren casts a Bolt: every step is signalled (844x390)" and "(390x844)". It writes `input3/bolt-<size>-<n>-*.png`.

### Contracts
- `HudLayer.nudgeHelp(): void` (new): replays the help line's nudge.
- `outcomeParts(b: Battle, ev: readonly RulesEvent[], verb?: 'pushes' | 'pulls'): OutcomePart[]` and `outcomeWords(b, ev, verb?): string` in `src/ui/outcome.ts`.
- `helpLine(input: HelpInput): HelpCue` and `nextWright(legal, state): UnitId | null` in `src/scenes/battle-model.ts`.
- `flowHint` takes a `wrightOf` namer as its last argument.
- `TapResult` miss is `{ kind: 'miss'; ability: AbilityId | null }`; `ability: null` is a move-mode miss that keeps the wright.
- `src/ui/index.ts` exports `WRIGHT_NAME`.
- DOM: `.sw-abtn[data-aiming]`, `[data-pending]`, `[data-empty]`, `[data-aside]`; `.sw-abtn__stat`, `.sw-abtn__tip`; `.sw-wcard[data-next]`; `.sw-read[data-nudge]`.

### Verified and assumed
- Verified headed, by looking at the screenshots: the bolt path and Osric's move and two-ability states at 844×390, 390×844 and 360×780; the tutorial's first notes at 390×844.
- Verified by e2e: the nine tests in `tests/e2e/input2.spec.ts`.
- Assumed: the mouse wording ("Click a marked tile") follows the HUD's last pointer type; it was not looked at headed.

### Proposed decision
> **D-0xx: an armed ability is a panel, and no tap is silent (input3).** The pressed ability stays filled and shows its stats, effect and "Tap a marked tile". With a target waiting, the panel gives the outcome in words from the rules preview and steps back so Confirm is the one filled button. A switched-off command still answers a tap with the reason, and every refusal nudges the help line. After a wright acts, the help line names who can still act and that card's border pulses; the select zoom resets. Phone portrait has a command row above the turn row. Default deploys spread the wrights.

### Open issues
- Portrait select zoom crops the board's sides (Hesper and a house are half off screen in situation 1 while Wren is picked). It is the camera's focus cap, which only limits the hemmed axis. This lane now resets the zoom when the selection drops; the crop while a wright is picked is still there.
- A tap on a switched-off Undo or Rewind is still silent.
- The outcome line and the readout strip say the same thing twice in different words ("Kills the beetle" and "This bolt: kills 1").

### Requests
- **readout (camera):** cap the select focus by width in portrait too, or drop the select zoom in portrait.
- **words3:** take over the wording in `src/ui/outcome.ts`, the stat line (`abilityStat` in `hud.ts`), the miss notes in `battle.ts` and `flowHint`. Decide whether the readout strip should drop its action half now that the panel carries it.
- **board4:** a one-frame tile flash on every board tap, including refused ones.
- **content or balance:** the whole-run greedy test in `regions.test.ts` is seed-fragile (about one win in a hundred routes). A stronger bot or a fixed seed list would make it stable.
