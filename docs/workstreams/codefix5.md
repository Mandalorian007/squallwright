# codefix5 (polish wave 5): fixes for the code review

Branch `ws/codefix5`, from `ws/codereview`. Source: `docs/research/codereview-polish5.md`.

## Fixed

1. **P1, migrated mid-battle save loses hearts on Undo/Restart** (`src/game/save-migration-casual.ts`).
   The migration now lifts `battle.turnStart.glass`/`glassMax` by the same amount as the battle.
   `turnStart` is the only snapshot Undo (`turnActions` replayed from it) and Restart turn read.
2. **P2, Hint tap path.** The review's premise was half right: the HUD raised `{ kind: 'hint' }`,
   but the scene's `onExtra` had no `hint` case (the `hint` case at battle.ts:1131 is in
   `onIntent`, and nothing raises that intent). In the live scene the body delegation of
   `bindHintButton` was the only path that worked. Now there is one explicit path: the scene's
   `onExtra` handles `hint` (skipped for bot battles, latency marked as before), and
   `bindHintButton` ignores the HUD's own button (`HUD_HINT_SELECTOR = '.sw-ctl__hint'`) and only
   serves its fallback button. Enter/Space on the focused HUD button fire its click, so the
   keyboard takes the same path.
3. **P2, fallback button after dispose** (`src/ui/hint.ts`). A `disposed` flag stops the pending
   frame from adding the button and style.
4. **P2, daily stars from an older record** (`src/game/daily/record.ts`). The fallback now uses
   `max(houses damaged, glassMax - glass)`. A squall starts with a full glass and only a house hit
   takes glass (R-12.1), so on a win `glassMax - glass` is the hit count a fresh result scores.
   Exact for every real record; damaged houses stay a floor for odd data.
5. **Observation, double celebration on the final battle** (`src/scenes/battle.ts`). The battle's
   own confetti and win sting are skipped when the run is won (`run.stage === 'won'`), since the
   run-won screen plays its own beat next.

## Tests

- `src/game/save-migration-casual.test.ts`: Restart turn and Undo after migrating keep 7/10.
- `src/game/daily/daily.test.ts`: an old record reads the stars it would have been given.
- `src/ui/hint.test.ts`: one tap on the HUD button gives one hint; dispose before the first frame
  leaves no fallback; the fallback fires once and obeys `setEnabled`.
- `src/rules/undo-fuzz.test.ts`: the review's undo fuzz, kept under a permanent name.
- `tests/e2e/hint-button.spec.ts` (new): the HUD Hint button works by tap and by Enter, with no
  fallback beside it. No e2e touched the Hint button before; a first attempt at fix 2 (skip the
  HUD button in the binding only) broke the button in the browser while the unit test passed.

## Checked

- The "Try again" slot (`src/game/retry.ts`) needs no migration: its `start` field came in with
  the casual redesign itself (447af68), so no pre-casual save holds a start with the old glass.
  The first enter after loading keeps the migrated state as the start.
