# Workstream: polish7 (glass arithmetic, clipping, occlusion subjects, P3s)

## Brief

Lane polish7. Worktree `.claude/worktrees/polish7`, branch ws/polish7, from main. Dev port 5468.

**Owns:** `src/ui/*`, `src/scenes/battle*.ts`, `src/content` text, `src/render/occlusion.ts`, and their tests. No rules or contract changes.

Tasks, from critic6:
- **P2-1.** Make the glass numbers add up. The end-turn forecast must include the mend. The result panel must show the glass before and after the mend.
- **P2-2.** Text clips at 844×390. `__swOverflows()` must catch clipped text. Nothing may clip at 844×390, 667×375 or 390×844.
- **P2-3.** Occlusion fades only units in front of a legal target or a unit the preview changes. The picked wright and her ghost never fade.
- **P3s.**
  - Use one "can still act" across the headline, the cards and End turn.
  - Fix the Almanac band wrap.
  - Give the portrait commit button a stable width.

---

## Log

### 1. Glass arithmetic (P2-1)

**Cause.** `forecastTurn` runs `forecastBattle`, which never settles the run. The forecast therefore said nothing about the mend. The result panel's "Glass left" showed the glass after the mend, so the numbers did not add up.

**Fix.**
- `forecastGlass(preview)` in `src/ui/readout.ts` runs the rules' own `settleBattle` on a clone of the forecast state, when the battle ends won or lost with a run. It returns `{ before, after, mended, max }`, summed from the `glassRestored` events.
- A winning forecast now adds "glass mends N → A/7".
- `resultPanel` (`src/ui/words.ts`) shows "Glass left" as the value before the mend. Its good line reads "The glass mends N → A / 7."

**Test.** `src/scenes/battle-glass.test.ts`. It sits under scenes because it drives the controller's bot, and ui may not import that.
- The bot plays 16 seeds from `firstRunBattle`.
- Before every end turn, the forecast glass must equal the glass after `applyAction`.
- On a mend, the forecast text must name it, and before + mended must equal after.
- The test requires at least one hit and at least one mend.

### 2. Clipping (P2-2)

**Check.** `src/ui/clip.ts` `clippedText(roots)` finds text that is clipped or spills out of its own box:
- line clamp
- overflow hidden or clip
- ellipsis
- visible overflow past the box

It skips:
- hidden, zero-size and opacity-0 elements
- nowrap text on the vertical axis (glyph overhang)

`exposeOverflows` in `src/game/dev.ts` adds its results to `__swOverflows()`. The e2e fixtures already assert on that call.

**Fixes.**
- **Inspect card.** If its words need more room than there is under the glass, it moves to the right column. There it fills down to Undo and Rewind, so no wright card peeks out from under it.
- **Move sub-line.** It now reads "Tap a tile" on one line, with no wrap, and is 10 px at 700 px wide or less.
- **"Hesper: move or act".** 10 px at 700 px wide or less.
- **Almanac banner note.** Now "Weather marks its tiles", which fits at 667.
- **Undo and Rewind.** 12 px at 700 px wide or less. At 13 px, "Rewind" spilled its 42 px box.
- **Turn banner note in the top band.** It may now wrap (up to three lines in the 44 px band) instead of ending in an ellipsis ("Turn 1 / 5 · Each wright moves and acts once" at 667).
- **An ability that steps aside while another is armed.** With no target, it now reads "No target here" on its one line. The full need ("Needs a unit 2–3 tiles off in a line") stays on the button when nothing is armed, and always stays in its aria-label.
- **Check tuning.** For text that is allowed to spill (overflow visible), the vertical check counts only past half a line. Display faces set at line-height 0.95, such as the Almanac name, "Paused" and the title, overhang by a few px and are not cuts.

**Result.** The probe shows zero hits at 844×390, 667×375 and 390×844. It covers the start, each wright picked, each Drowned inspected, and aiming and waiting.

### 3. Occlusion (P2-3)

- `Occlusion.keepSelf` holds the picked wright. `render/index.ts` `select()` sets it, in one line. The picked wright and her ghost never fade.
- Only *subjects* fade the units in front of them: a legal target tile or unit, or a unit the preview touches. Intent tiles, spawn marks, cue tiles and houses fade terrain only, never units.
- units4's guarantees still hold: units in `keepTiles` and `keepIds` never fade.
- Tests are in `src/render/occlusion.test.ts`.

### 4. P3s

- **One "can still act".** The HUD gains `setActive(ids)`. The battle scene feeds it `canStillAct(legal())`, the same list the headline uses.
  - A wright card reads Done once it has nothing legal left.
  - End turn's "N can still act" and the next-wright ring count from the same list.
  - The rail reads "Name is done".
  - Tested in `src/ui/hud.test.ts`.
- **Almanac band.** A wide card reads "Wide striped lines" instead of "The striped lines · wide".
- **Portrait commit slot.** Move and Confirm are a fixed 100 px wide. They were 165, then 104, then 102 px.

## Requests

- **Rules (PM).** Let `forecastTurn` settle the run, mend included, so the UI does not call `settleBattle` on a copy itself. `forecastGlass` would then just read the forecast.
- **Edits outside the lane**, both one-line and surgical:
  - `src/game/dev.ts`: `__swOverflows` includes `clippedText`. The brief asked for this check to be fixed.
  - `src/render/index.ts`: `occl.keepSelf = sel ? sel.unit : null` in `select()`.
