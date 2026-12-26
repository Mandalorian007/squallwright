# copy6: polish5 copy fixes (critic5 #5, #9, #10, #11, #13)

Fix lane after the critic5 cold run (`docs/research/critic5-polish5.md`). Port 5552.

## Done
- **#5 upgrade screen** (`src/scenes/run/flow.ts`, `styles.ts`): with 2 cores the header says "2 to pick" and the note "Pick one now, then one more."; after the first Take it reads "Pick an upgrade · 1 more to pick" / "Your last pick here." The Bay-only foot says "use your picks now". "Save it for later" now leaves a gold "1 upgrade saved" pill in the run strip (`run-saved-picks`) and the map foot says the saved upgrade waits for the next boss. The save hint says "(new cards then)" because the offer is redrawn after each boss (by design in `offeredUpgrades`). Card copy: Arc "Bolt's chain can skip one dry tile.", Splinter "Hits on frozen Drowned splash 1 nearby." (the first try was cut off at 390).
- **#9 Hint "Tap the glow"** (`src/ui/hint.ts`, `battle.ts`): the step is already armed, so touch players get "Tap Confirm." (mouse: "Click the marked tile.", since Confirm only shows on touch). Moves say "to the arrow". The tap words come before the gains, so the 2-line readout clips the gains and not the instruction.
- **#10 End turn with heroes unused** (`assist.ts` adds `idle` to safe/helpless plans): "Nothing can stop that hit this turn. Osric has nothing useful to do this turn, so tap End turn."
- **#13** (`src/ui/hud.ts`): the final reads "Turn N · Final", like "Turn N · Boss".
- **#11 Gale Cliffs 1★** (`src/ui/words.ts`): the result line now names the houses hit and gives one tip: "One star. 2 houses were hit. Tip: before End turn, sink or push any Drowned with a red badge on a house." (2★ gets the same tip.)

## Not done
- Hint solver on Gale battle 1: not changed. `hintPlan` already weighs the coming Drowned turn per step, but plans one hero at a time; a whole-turn search is a bigger change than this lane's budget.

## Gate
`pnpm check` (1066 tests), `pnpm build`, e2e run-flow, hint-button, edge-hint, hud-bounds green. Shots: `docs/research/shots-polish5/copy6/` (390x844).
