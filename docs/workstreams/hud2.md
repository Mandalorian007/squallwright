# hud2 · Branch: ws/hud2 · Base: main 841774c · Port: 5430
You are the hud2 lane of Squallwright, a phone-first turn-based iso weather-tactics game. You continue the hud lane's work on the battle HUD (DOM, in src/ui).

- Worktree: .claude/worktrees/hud2
- Branch: ws/hud2, fresh off main at 841774c
- Follow docs/workstreams/_common.md. Your dev port is 5430.

Read:
- docs/workstreams/hud.md (the previous lane's brief and Log)
- docs/workstreams/words.md (the content keys that now exist)
- docs/DECISIONS.md D-021 and D-023
- src/game/view.ts
- src/ui/**
- src/game/palette.ts
- src/content/data/text.json and abilities.json/upgrades.json
- docs/design.md (palette, phone rules)

Save this brief as the top of a new docs/workstreams/hud2.md, with your Log below it.

**Goal**

1. **Wright colours.** Use `WRIGHT_PALETTE` and `PALETTE.wren/osric/hesper` (D-023 PD-W2) for the wright identity in the roster and the inspect card.
2. **Ability and upgrade words.** Ability buttons and the inspect card use `abilities[id].action` and `.effect`. Upgrade lines use `upgrades[id].effect`. Keep them short enough at 667×375.
3. **Highlights and help taps.**
   - Add `HudLayer.highlight(part | null)` (D-023): a charge outline or pulse on a named HUD part, for tutorial cues.
   - Agree the part names with the tutorial cues in src/game/tutorial (read its cue list). Export the part-name type.
   - Add the `helpTap` extra: tapping the help line raises `onExtra({kind:'helpTap'})`.
   - Add both to view.ts's HudLayer. D-023 approves that additive edit.
4. **Deploy help line.** A board2 lane is making deploy tiles visibly marked. Keep the "lit tiles" wording, but make sure it comes from content if a key exists.
5. **Banners.** The TELEGRAPH and "Drowned act" banners cover the board's north corner. A board2 lane is adding a camera safe-rect. Expose the HUD's top-band height as a plain getter, `hud.safeInsets(): {top,right,bottom,left}` in CSS px, and add it to view.ts. Make the banners compact on short landscape screens.
6. **Accessibility.** An a11y lane may add aria/focus attributes in src/ui. Merge main before hand-back and keep both.

Owns: src/ui/**, the HudLayer additions in view.ts, tests/e2e/hud*, and your doc. An integrate lane is editing src/scenes/battle.ts and will call `hud.highlight?.(...)` and handle `helpTap`.

Verify with screenshots at 844×390, 667×375, 390×844 and 1280×720 through `?scene=hud` and the battle, and read them cold.

Gate: `pnpm check`, `pnpm build`, and the battle, smoke and mobile e2e under the lock. Commit on ws/hud2 only; never touch main. Hand back a concise report.

## Log

### Files
- `src/ui/words.ts`: wright colours from `WRIGHT_PALETTE` (D-023 PD-W2); ability buttons read `abilities[id].action`; ability and upgrade lines read `.effect`; new `DEPLOY_HELP`.
- `src/ui/hud.ts`: `highlight(part)`, `helpTap`, `safeInsets()`, banner placed in the top band, coloured inspect card with upgrade lines.
- `src/ui/styles.ts`: charge outline and pulse for `[data-hl]` (no pulse under reduced motion), tappable help line, one-line banner band, wright stripe on the inspect card.
- `src/ui/layout.ts`: the landscape top row goes from 40 to 44 px, and the portrait caption lane from 30 to 44 px, so the help line is a 44 px tap target. The board is width-bound in landscape, so it does not shrink.
- `src/ui/index.ts`: exports for the above. `src/ui/hud.test.ts`: 8 new tests.
- `src/game/view.ts`: additive edit, approved in D-023.
- `src/scenes/dev/hud.ts`: the hud dev scene. It is not on my owned list, but it is the HUD's own test bench. It uses `WRIGHT_PALETTE` and has new probe levers.
- `tests/e2e/hud.spec.ts`: new spec at 667×375 touch. It covers highlight, help tap height and event, and the banner staying in the band.

### Route
- `?scene=hud` (dev only).
- `window.__swHud` gains `highlight(part)`, `safeInsets()`, `setHelp(text)` and `inspectUnit(id)`, alongside `fire(name)` and `log`.

### Contracts (exact)
- `src/game/view.ts`:
  - `export type HudPart = 'almanac' | 'glass' | 'endTurn' | 'abilities' | 'forecast';` This equals the `HudPart` in `src/game/tutorial/cues.ts`, and a test checks they match.
  - `export interface ScreenInsets { top: number; right: number; bottom: number; left: number }`
  - Optional members on `UiLayer`: `highlight?(part: HudPart | null): void;` and `safeInsets?(): ScreenInsets;`
- `src/ui/hud.ts`:
  - `HudLayer` has `highlight(part: HudPart | null): void` and `safeInsets(): ScreenInsets`. Both are required on HudLayer.
  - `HudExtra` gains `{ kind: 'helpTap' }`. It is raised by a tap, Enter or Space on the help line, and only while help is showing. The help line gets `role="button"` only then.
  - `export const HUD_PARTS: readonly HudPart[]`
- `highlight` targets:
  - almanac: the Almanac card
  - glass: the storm-glass
  - abilities: the ability button group
  - endTurn: the End turn button
  - forecast: the "if you end now" line if it shows, otherwise the forecast readout, otherwise End turn
- Only one part is highlighted at a time. It survives re-renders, and `null` clears it.
- `safeInsets()` returns the CSS px from each viewport edge to the board's free rect (`ctx.ui.layout.freeRect`). The banner never enters that rect in landscape.

  | Viewport | top | right | bottom | left |
  |---|---|---|---|---|
  | 844×390 | 44 | 139 | 0 | 139 |
  | 667×375 | 44 | 128 | 0 | 128 |
  | 390×844 | 72 | 0 | 160 | 0 |
  | 1280×720 | 44 | 269 | 0 | 269 |
- `DEPLOY_HELP` (from `src/ui`) is `text.tutorial.deploy` if content has that key. It does not today, so it falls back to "Place your wrights on the lit tiles, then Begin."

### Verified
- Screenshots at 844×390, 667×375, 390×844 and 1280×720 in `?scene=hud` and the battle. They are in `docs/design/screens/local/hud2/` and were read cold. `__swOverflows()` found no overflows and there were no page errors.
- Landscape: the turn banner ("TELEGRAPH · The Drowned mark their targets") is one line inside the top band and covers no tile.
- Portrait: the banner floats under the top strip, above the board, as before.
- At 667×375:
  - The Bolt button reads "Bolt a tile and its water".
  - The inspect card shows Wren in her palette mustard, with the Bolt effect and the Arc upgrade effect.
  - The help line wraps to at most two lines.
- Unit tests and e2e results are given in the hand-back report.

### Assumed
- The integrate lane wires the battle side; see Requests. So far `highlight` and `helpTap` have only been exercised in the dev scene and in tests.

### Proposed decisions
- A tappable help line has a 44 px minimum height, which the top band and portrait caption lane now give it.
- In short landscape, the step banner is a one-line strip in the top band, not a card over the board.

### Requests
- **integrate (`src/scenes/battle.ts`):**
  - Use `DEPLOY_HELP` in place of the hard-coded string at about line 212.
  - Call `hud.highlight?.(cue?.highlight?.hudPart ?? null)` when the cue changes.
  - On `onExtra({kind:'helpTap'})`, advance the tutorial (`tutorial.tap()`).
- **board2 / render:** `hud.safeInsets()` equals `freeRect`. Use it if the camera ever needs insets outside the layout kit.
- **content / words:** add `text.tutorial.deploy`. The tutorial's CUE_TEXT.deploy ("Your wrights start on the lit tiles. Swap them if you like, then tap Begin.") is a good candidate. `DEPLOY_HELP` picks it up with no code change.

### Open issues
- On a 667×375 screen, a help line longer than about 2 lines is clamped with an ellipsis. The tutorial copy should stay short.
- No a11y lane changes were on main at merge time, so there was nothing to reconcile.

### Gate (after `git merge main`)
- `pnpm check`: 439 unit tests passed. `pnpm build`: ok, check-dist ok.
- e2e under the lock (battle, smoke, mobile and the new hud spec): 37 passed.
