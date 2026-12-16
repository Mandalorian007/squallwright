# clarity

Branch `ws/clarity`, cut from main at 83627e6. Dev port 5444.

## Brief

The playtester's first look at the live build: "the game feels unintuitive". This lane fixes that.

**Method**
1. Play cold as a first-timer: headed Chrome with WebGPU at 844×390 (touch) and 390×844, from the
   title through the region map, the first battle (the tutorial) and a second battle, with no dev
   routes. Keep a friction log here, with screenshots in `docs/design/screens/local/clarity/`
   (git-ignored).
2. Rank the friction.
3. Fix the top items: clearer affordances, plain-word preview text, just-in-time hints, idle nudges,
   and an always-reachable "How to play" with 3 or 4 procedurally drawn cards. Copy is short,
   sentence case and uses the world's nouns. Nothing new may glow (three lights only). Tap targets
   are at least 44 px.
4. Play cold again after the fixes and record before and after.

**Lane**
- May edit: tutorial, onboarding and help code, and new UI files.
- HUD and board file edits must be small and listed here for merge awareness.
- `src/rules` is read-only. Copy goes in `src/content/data/text.json` through the validated path.
- D-025 holds: a tutorial cue is one sentence, at most 12 words and 75 characters.
- input2 (`ws/input2`) owns the tap command flow (select, move, ability, preview, commit, undo and
  end-turn confirms, spent and next-wright cues). This lane keeps hints, onboarding, how-to-play,
  plain-word preview text and the New-run confirm.

**Gate**: `pnpm check` and `pnpm build` pass; the tutorial and run-flow e2e pass under the lock;
e2e expectations change only where copy changed on purpose. Commit on `ws/clarity` only; merge
main in before handing back.

**Added by the coordinator during the lane**
- `src/game/tutorial/cues.ts` must take its attack tiles from the rules, not its own logic.
- "New run" must ask before it ends a run in progress, in an in-game panel (no browser dialog).
- critic2's items: C4, C6, C5 copy, C11, C12 copy, C14, C16, C3 wording.

## Friction log (cold play, before)

Screenshots: `b01`–`b18`, `c01`–`c04`, `p01`–`p04`, `r02`, `r03` in
`docs/design/screens/local/clarity/`.

Ranked, worst first.

| # | Friction | Where | Status |
|---|---|---|---|
| 1 | Nothing says what the goal is. The deploy line talked about lit tiles, not about houses or the storm passing. | b03, p02 | Fixed |
| 2 | The first instruction ("Tap a wright") sits behind three or four notes, and nothing showed that a note wants a tap to go on. Cold, I waited. | b04–b07 | Fixed (Next chip) |
| 3 | The region map comes before any battle and means nothing yet. Its Almanac chips read "×4 ×3" with unnamed icons. | b02, p01 | Fixed |
| 4 | Almanac words name things that are not on the board: "Row 4", "Column 2", "east". The board has no numbers and no compass. | b05, b09 | Fixed |
| 5 | The opened Almanac card was broken on a phone: the glyph filled the panel, clipped the name and pushed Close off the screen; the effect line was hidden. | a05-almanac-open | Fixed |
| 6 | Two kinds of orange marks (attack rings and spawn marks), one explanation that covered both wrongly. | b05, b06 | Copy fixed; shape is board3's |
| 7 | "New run" ended a run in progress without asking. Enter on the title did the same. | c01 | Fixed |
| 8 | No way back to the rules once the tutorial has passed. | — | Fixed (How to play) |
| 9 | "Stillwater 1 left" explains nothing. | b08 | Fixed ("Rewind turn") |
| 10 | Tapping an ability's target out of range drops to move mode with no word of why. | b11 | For input2 |
| 11 | On touch, the action readout replaces the help line, so "Tap again to confirm." and the preview cue never show. | b12 | For input2 |
| 12 | A wright behind a tall rock cannot be tapped: the rock takes the tap. | b14 | For input2 / board3 |
| 13 | A Gust preview on a braced Shellback said nothing; the push just did not happen. | — | Fixed ("1 won't move") |
| 14 | After a boss win the HUD glass read 2/7 while the win panel read 3/7. | — | Fixed (a real display bug) |
| 15 | The help line is small and italic over the rain. | b04 | Left |
| 16 | The battle seemed to ignore taps for a few seconds after it opened. | — | Not reproduced; for input2 |

## What changed (before → after)

After screenshots: `a01`–`a06`, `z01`–`z04`, `p05`.

**The first minute**
- Start on a fresh save goes straight into the first battle. The region map opens once the tutorial
  has been finished once (before: title → region map → Set out → battle). Bot runs keep the map.
  `z02-deploy`.
- Deploy line. Before: "Your wrights start on the lit tiles…". After: "Guard the houses until the
  storm passes: swap wrights, then tap Begin."
- Notes show a "Next ›" chip on the help line, so a note reads as something to tap past. `a04-note`,
  `z03-turn1`.
- Tutorial lines, after:
  - intents: "Orange rings show what each Drowned will hit this turn."
  - spawn: "New Drowned rise on the orange ground marks when the turn ends."
  - glass: "Each house hit drops the storm-glass: empty, and the run is lost."
  - ability: "Pick an ability, then tap a marked tile to see what happens."
  - move (C3 wording): "Tap a lit tile to move, or an ability to act here."
- "Your move" never covers a help line: with a line showing, the banner does not show; a line that
  arrives under the banner replaces it at once. (The tutorial has no timers: a note goes on a tap
  on the line or on any action, an instruction goes when the player does it.)
- A mouse player with no touch screen reads "Click" where a finger reads "Tap".

**How to play**
- Four cards with flat drawings made in code (inline SVG from the palette, nothing glows): "Guard
  the houses", "Read the orange", "Aim the storm", "Use the weather". One card at a time, Back and
  Next at 46 px. Reached from the title corner and from the pause panel. `a02-howto-*`, `p05-howto`.
- Copy is in `text.json` under `howto`, validated (3 or 4 cards, a title and a text of at most 100
  characters each).

**Title**
- New run over a saved run asks first: "Start over? Your current run ends." with "Keep my run"
  (focused) and "Start over", both at least 44 px, in the title itself. Enter with nothing focused
  continues the saved run. `a01-newrun-ask`.

**Words**
- Directions are screen directions: up-right, down-right, down-left, up-left.
- The Almanac's band is "The striped line" (the board stripes it); no row or column numbers. The
  inspect card's "Row 4 · column 2" is gone.
- Fog with nothing to hide reads "Nothing to hide" (before: "0 spawn marks · Hides a spawn mark").
- "Stillwater" on the button reads "Rewind turn"; the armed line is "Tap Rewind turn again to run
  the turn back." The Stillwater name stays in the aria-label and the toast.
- An action preview says "1 won't move" when a push reaches a braced, frozen or boss unit.

**Screens**
- The opened Almanac card fits a phone: small glyph, name, effect, when, tip, next and Close all on
  screen. `a05-almanac-open` → `a05-almanac-open-after`.
- Region map chips read "Rain ×4", "Gust ×3" under "Weather in the Almanac here". `a06-route-after`.
- Run strip: "1 core", and "Storm-glass" beside the meter.
- HUD glass after a won battle shows the run's mended glass, the same number as the win panel.

**Tutorial internals**
- `cues.ts` `intentTiles(b, u)` and `threats()` now call the rules' `intentTiles`; the lane's own
  attack-tile logic is gone. Three tests cover it.

## Edits in other lanes' files (for merge awareness)

- `src/ui/hud.ts` (hud): `setHelp(text, more?)` and the `data-more` flag; pause panel "How to play"
  button; "Rewind turn" label; `showBanner` skips "Your move" over a help line and `setHelp` ends
  it; `renderGlass` uses the run's glass once the battle is won; inspect card meta is "Ground".
- `src/ui/styles.ts` (hud): the "Next ›" chip; opened Almanac card sizes.
- `src/ui/words.ts`, `src/ui/readout.ts` (hud): direction words, "The striped line", fog, "won't
  move". Tests updated to the new copy.
- `src/scenes/battle.ts` (battle): the `more` flag in `showHelp`, the rewind line, `forMouse`.
- `src/main.ts` (battle): `newRun` opens the first battle when the tutorial is unfinished.
- `src/scenes/title.ts`: New-run ask, Enter continues, "How to play" link.
- `src/scenes/run/flow.ts`, `src/scenes/run/styles.ts` (run-flow): chip names in short landscape,
  the deck label, "core(s)" and "Storm-glass" on the strip.
- `src/content/types.ts`, `src/content/validate.ts`, `src/content/data/text.json`: `howto`.
- `tests/e2e/battle.spec.ts` (new tutorial lines), `tests/e2e/daily-play.spec.ts` (Start opens the
  battle; New-run ask), `tests/e2e/runwire.spec.ts` (`stageReward` no longer sets out from a map).

## For input2

1. An ability target tapped out of range cancels to move mode silently. Say why ("Out of reach")
   or keep the ability armed.
2. On touch, the action readout replaces the help line, so "Tap again to confirm." and the
   `preview` cue never show while an action is armed. The readout should carry the confirm words.
3. A wright standing behind a tall rock cannot be picked: the rock's inspect opens instead (Osric
   at 3,6 on Millrace). Their rail card still selects them.
4. Possible dead time for taps in the first seconds of a battle. Seen once cold, not reproduced.
5. The `move` cue's words are mine ("Tap a lit tile to move, or an ability to act here."); when it
   shows is yours.

## Requests

- **board3:** attack rings and spawn marks need different shapes; the tutorial lines now say
  "orange rings" for attacks and "orange ground marks" for spawns. If the spawn mark's shape gets a
  plain name, tell me and I will use it. The how-to card "Read the orange" draws a ring and a
  ground mark and should follow the board's final shapes.
- **board3 (C12):** rain and frost tiles look alike and fog reads as cold. This needs a visual
  change; copy cannot fix it. The Almanac already names the weather in words beside each glyph.
- **board3:** the Almanac's band is called "the striped line" everywhere now. The stripes on the
  board must stay for that to hold.
- **PM:** C4 as asked said "show the region map after" the first battle. The rules go from a won
  battle to its reward and then the region's next battle, so the map first shows when the
  Reedwater is held. Showing it earlier would need a new run stage (a contract change).

## Log

**Landed** (all on `ws/clarity`, main merged in): everything under "What changed".

**How to see it:** `NODE_ENV=development pnpm exec vite --port 5444 --strictPort`, clear site data,
press Start. How to play is in the title corner and the pause panel. For the New-run ask, start a
run, go back to the title and press New run.

**Contracts exposed**
- `text.howto: { title, cards: { title, text }[] }` (3 or 4 cards).
- `HudLayer.setHelp(text, more?)`.
- `openHowTo(stack, doc, words, onClose?)` and `buildHowTo` in `src/ui/howto.ts`.
- `forMouse(line)` in `src/scenes/battle.ts`.
- `intentTiles(b, u)` in `src/game/tutorial/cues.ts`.

**Verified**
- `pnpm check`, `pnpm build`.
- By hand in headed Chrome at 844×390 touch: fresh Start into the battle, the deploy line, the
  notes with the Next chip, the how-to cards from the title, the New-run ask and Keep my run, the
  opened Almanac card, the region map chips.
- At 390×844: the how-to card and the Next chip.
- e2e under the lock: battle, daily-play, run-flow, runwire, hud and hud4 specs, 40 passed. Other specs were not run.

**Assumed, not seen on screen**
- "Click" for mouse players, "won't move" and the banner rule: unit-tested only.
- The glass fix after a boss win: read from the code (the HUD reset its shown glass to the
  battle's number after the mend played); not replayed through a boss.
- The run strip labels and the pause panel's How to play at 390×844.

**Left**
- No idle nudge was added. The help line and the rail hint "Tap a wright to act" cover the first
  turn; a timed nudge needs the command flow, which is input2's.
- The reward, upgrade, mend and record screens and a full second battle were not cold-reviewed.
- The boss battle's turn counter is a bare number with a small "Turn" word (C16).
- The help line's size and italics (friction 15).
- C12 legend: no legend was added; it waits on board3's shapes.
- The Stillwater toast and the aria-label still use the name "Stillwater".

**Proposed decisions**
- Screen directions (up-right and so on) replace compass words in all player copy.
- A first-timer's Start skips the region map.
