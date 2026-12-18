# hint2: concrete Hint, straight-line teaching, coach line from the checkmarks (refine wave 2)

Lane row in docs/workstreams/_refine2.md. Critic items #1, #2 and #9 (docs/research/critic-casual.md).

## Log

- **#1, Hint always gives one concrete step.**
  - New `hintPlan(rules, state)` in src/game/controller/assist.ts, which returns `HintPlan {kind: step|safe|helpless, action, follow, risk, after, kills}`.
  - It starts from core's `suggest`. When houses are threatened and that pick saves none, a time-boxed `rescue` (35 ms) searches every ability, and every move plus that wright's follow-up ability. It keeps the line with the fewest houses hit.
  - The result is a `step` whenever the step saves a house, kills one or nothing is threatened. Otherwise it is `helpless` ("Nothing can stop that hit this turn. Tap End turn.") or `safe`.
  - Also new: `housesAtRisk`.
  - Unit test (src/game/controller/assist.test.ts) over 7 maps, including the bosses mill-dam, blowhole, still-pool and the-eye: always a legal step, a helpless answer or a safe answer. The slowest run took 14 ms.
  - src/ui/hint.ts `describeHint(state, plan)` produces "Hint: move Wren to the glow, then use Bolt on the beetle. Saves a house." or "Hint: Wren's Bolt on the beetle. Kills one. Tap the glow."
  - The move or ability is armed, so the preview chip shows. The ghost and target tiles are `[move tile, follow-up target]`.
  - The wording is kept to two lines at 390 px.
  - `HINT_WORDS.none` is now unused (words5 may drop it).
- **#2, straight-line teaching.**
  - `aimLine()` in battle-model is the aiming coach line on every pick of an ability, and it beats the tutorial 'ability' cue. Examples: "Bolt zaps in a straight line, 1-4 tiles. Tap a lit tile." and "Gust pushes a tile next to Osric."
  - Tapping an enemy that can't be reached flashes the nearest working tile (`nearestTarget`, which prefers one whose preview touches that enemy). The note ends "Try the glowing tile."
- **#9, coach line from the same state as the checkmarks.**
  - `canStillAct(legal, state)` drops wrights that have acted or are frozen.
  - flowHint, the hud's `setActive` and render's `setReady` all use it.
  - "Tap Osric or Hesper: both can still act." / "Tap X: still free to act."
- **Hooks in battle.ts (taps2's file), small only:**
  - `showHint` uses `hintPlan` + `describeHint`. It arms `focus.select.armed` and, when the hint is armed, calls `ui.sayNote(focus.text)` so the preview readout does not hide the hint.
  - `showForecast` passes `s` to `canStillAct`.
  - `flowHint` gets `rangeOf`.
  - `reachNote` flashes `nearestTarget` through `render.highlight`.
- **Request to frame2:** fill the valid target tiles in the hero colour. `highlightOf` already returns `unit`, so the renderer can tint by hero. I did not touch src/render.
- **Tests updated:**
  - src/scenes/battle.test.ts: aim and can-still-act strings.
  - tests/e2e/input2.spec.ts: "Bolt zaps in a straight line" and "both can still act" after Wren has acted (this was the #9 mismatch).
  - New: src/scenes/battle-model.refine2.test.ts.
- **Gate:**
  - `pnpm check`: ok.
  - `pnpm build`: ok.
  - e2e: input2 11/11 (after the fix), rime1 and battle passed.
- **Gaps:**
  - The hero-colour fill and the hint arrow are frame2's rendering.
  - No boss-map screenshot (there is no dev route); unit tests cover the bosses.
