# hud5 · Branch: ws/hud5 · Base: main 032dee6 · Port: 5465
Owns: `src/ui/**`, `src/content` text, the tap flow in `src/scenes/battle.ts` and `battle-model.ts`, `tests/e2e/hud5.spec.ts`, and this doc. aim5 owns the camera, aim and tap snapping in `src/render`, and glow5 owns the overlays. Every widget that can cover the board keeps `.sw-hud` or `.sw-float`, because the camera reads them.

Source: the critic4 cold pass on main (P1, P2-1 to P2-5, P3-6, P3-7).

## Log

### 2026-12-18: polish wave 5 (port 5544): HUD chrome, a11y, and the End-turn SKIP guard

Source: the uxa11y findings in `docs/research/` (polish 5), critic4 #9, and the coordinator's P1 from harden-polish5. The shots are in `docs/research/shots-polish5/hud5/`: the after set at all sizes, plus `before-*` for six key screens. Each set covers 360×780, 390×844, 430×932 and 844×390.

**What landed**
- **P1 (harden-polish5): a double or triple tap on End turn no longer skips the Drowned turn.**
  - `hud.ts` `onEnd`: a press on SKIP counts only if its pointerdown came after the button became SKIP (`busySince`) and at least 600 ms (`SKIP_GUARD_MS`) after the commit.
  - Keyboard (click with detail 0) skips at once. Every commit goes through `commitEnd()`, and that includes teach5's new Hint-pointed path.
  - Repro `scripts/repro/endturn-skip.mjs`: End+Confirm with a third tap 150 ms later now gives 4693 ms of enemy turn (966 ms before). End+Confirm alone gives 4160 ms.
  - Unit tests: "a double tap on Confirm never skips" and "a quick second tap after a Hint-pointed End turn never skips".
- **#2 / critic4 #9, chip fits:** the weather chip is a name plus one short line from the new exported `chipBand(card)`. Examples: "3 marks", "Hides 2", "Next is wide", "On stripes", "Wide stripes", "No tiles". The line is 15 px, nowrap, with an ellipsis. The chip flexes into the free width. It is one line at 360, 390 and 430. In landscape it is one line, or two when a wide card is next.
- **#3:** in landscape the DAILY tab sits under the band line (`DAILY_STYLE` in `battle.ts`) and no longer covers the name.
- **#4:** the landscape hearts pill is one row: count plus a 5×2 grid of small marks, with the big heart hidden. It fits at 844 and at ≤700.
- **#6:** `.sw-abtn__num` sits on `--sc-threat-lo` (white text at 5.6:1, so above 4.5:1).
- **#7:** at 0 hearts, the loss crest and the top pill's big heart are hollow (`data-empty`). The loss title is balanced and 32 px in portrait, two lines at 360.
- **#9:** landscape roster names no longer clip (the card has top padding and line-height 1.1).
- **#12:** during the enemy turn, SKIP reads "Skip / Enemy turn" with aria-label "Skip the enemy turn".
- **#13:** the End turn accessible name has a visually hidden ", " (`.sw-sr`) between the word and the sub line, for example "End turn, 5 houses hit".
- **#14:** the almanac hint is "Tap for more." everywhere.
- **#15:** landscape controls now use the portrait words ("Restart turn", wrapped), not "Rewind / 1 left". Disabled bar buttons are solid `--sc-panel-lo` with dimmed text. The "stray grey bar" was the board showing through the translucent disabled buttons.
- **#16:** "Back to title" is used in the pause sheet and on both result panels. It replaces "Quit to title".
- **#17:** in the pause sheet, Sound is a `role="switch"` (aria-label "Sound", On/Off, gold when on), and the speed row is labelled "Enemy speed".
- **#18:** the almanac's "Next:" line shows only when the next card is wide, as "Next card is wide", without the prefix.
- **#21:** How to play is restyled in Storm Carnival style. It has a navy card, gold display titles, 15 px soft text, icon tiles, and a gold "Got it" with a lip. Landscape uses two columns. Two cards in `text.json` were shortened to casual copy within the 100-char limit. The `buildHowTo`/`openHowTo` signatures are unchanged.
- **#32:** focus order follows the layout. `readingOrder()` moves the caption and card lanes before the bottom bar in the DOM, both at init and on layout change.
  - Portrait: Weather, Sound, Pause, readout, heroes, Hint, End turn.
  - Landscape: the left column (abilities) first, then the right.
- **#33:** row containers never show a focus outline. The help highlight (`data-hl`) is now a gold, rounded, breathing ring in place of the pale square, which read as a stray focus box around the ability row. It does not animate under reduced motion.
- **#25:** `index.html` keeps `user-scalable=no`. The comment explains why: a double tap must pick a tile, the text is 15 px and up, and OS zoom still works.

**How to see:** `pnpm dev`, then play a battle at 360/390/430 portrait and at 844×390. Open Pause, How to play (title), and lose a battle (dev "Dev" button, lose). Tap End, Confirm, and tap again fast: the Drowned turn plays out.

**Contracts**
- `chipBand(card)` is exported from `src/ui/hud.ts`.
- The SKIP guard is 600 ms after the commit and needs a fresh pointerdown. All End commits must go through `commitEnd()`.
- The pause mute is `role=switch` named "Sound".
- The result and pause sheets use "Back to title".

**Verified:**
- `pnpm typecheck`, unit tests (1061 passed, 112 files), `pnpm build` + check-dist, check:boundaries and check:public, all on main e537f68 merged in.
- e2e under the lock: a11y, hud, hud4, hud5, hud-bounds, truth6, buttons, daily, daily-play, hint-button, battle, input2, readout, mobile, smoke, edge-hint, units4 and aim5 pass: 132 of 133. The one failure is on main, not this lane: `smoke.spec.ts:110` expects the no-WebGPU card at rgb(12, 24, 25), but harden5's 782df28 restyled it to `--sc-panel` (rgb(31, 42, 68)). That spec needs its expected colour updated.
- Shots looked at by eye at all four sizes.
- The visually hidden ", " in End turn carries `opacity: 0`, so `ui/clip.ts` doesn't report it as clipped text.

**Gate gap:** `pnpm lint` (`biome check .`) fails on main's own files: `scripts/repro/*.mjs` (harden) and `src/game/save-migration.test.ts`. None of them are in my lane, and my files are formatted and clean except for two older optional-chain warnings in `hud.ts`.

**Assumed:** VoiceOver and TalkBack were not run on a device. The switch and separator were checked in the DOM and the aria tree only.

**Open issues**
- #11: in portrait, the band of about 120 px between the board and the roster is the reserved ability row in the fixed portrait grid (`[60, fill, 52, 72, 128]`). Collapsing it would make the bar jump on every pick. A tighter board fit belongs to rough5's camera.
- Landscape focus order goes column by column (left abilities, then the right column). It is logical, but it is not top-to-bottom across both columns.

**Requests**
- **content:** the howto cards 3 and 6 in `text.json` changed (casual copy).
- **specs** that match "Quit to title", "Sound on" text, "Drowned act speed" or "Next:" must use the new words.


### 2026-12-16: all nine items

Screens (git-ignored) are in `docs/design/screens/local/hud5/` (e2e) and the session scratchpad (headed, by hand). Both sets cover 844×390, 667×375 and 390×844.

1. **P1: the inspect card never covers the commit controls.**
   - In phone landscape, `placeInspect` in `src/ui/hud.ts` puts the card under the storm-glass, down to the top of the first shown ability button.
   - When that leaves less than 96 px (always, with a wright's commands up), the card goes to the right column instead. There it sits under the turn row, down to the top of Undo and Rewind turn, over the roster cards. The roster cards are not commit controls, and the card lets taps through and closes on the next press.
   - The card is placed again on every HUD render, so it moves when the commands come up or go.
   - While a move or a target waits for Confirm, a tap on a unit opens no card:
     - `resolveTap` returns a miss (`why: 'waiting'` for a waiting move).
     - The help line says "Wren's move waits: Confirm or Cancel it first.", or for an aimed ability, why it can't reach.
     - A target the ability can take is still taken as the target.
2. **P2-1: legible controls at 667×375.**
   - In phone landscape, Undo reads "Undo / Move" and Rewind reads "Rewind / 1 left". The word "turn" is hidden by `.sw-ctl__long`, and the aria-label is unchanged.
   - Labels are 13 px, with no wrap.
   - The Almanac name doesn't wrap, and the "none yet" card drops its glyph (`data-none`). scrollHeight now equals clientHeight (59/59 at 667).
   - At ≤700 px wide, the Move name is 13 px so "MOVE" fits its 52 px button.
   - Every button is at least 44 px in both directions.
3. **P2-2: Draft while Gust is armed.** The other ability shows its name and one line, ellipsed ("Needs a unit 2 t…"), never a bare name.
4. **P2-3: reasons during a move preview.** `showCommand` passes `afterMove` to the HUD: the abilities usable from the previewed spot, read from `controller.preview(move).state` (the rules' own legal actions). While a move waits, an ability usable there reads "After this move: ready", and one that isn't usable is switched off.
5. **P2-4: another wright while an ability is aimed.**
   - The tap is refused: the selection doesn't change, the tap flashes 'refused', and the help line says "Wren is aiming Bolt. Cancel first to pick another wright."
   - A wright that is a legal target previews as the target, as before.
   - An ability the game picked for you (auto) still lets a tap on another wright choose it. This rule comes from input2 and is unchanged.
   - Because the readout shows the action preview while something waits, a refusal then goes over it. The new optional `HudApi.sayNote` uses the control-note slot, which `readMode` now checks first. The note goes on the next selection or preview change.
6. **P2-5: "can't reach" gives a reason.**
   - `reachWhy` in `battle-model.ts` uses content's minRange and maxRange and the four lines. Its words are "not in a line", "out of range (4)", "too close (2 to 3)", "blocked", and for Rime "nothing to freeze there".
   - The help line reads: "Bolt can't reach the beetle: out of range (4). Tap a marked tile, or Cancel."
7. **P3-6: the tutorial's Next.**
   - Next itself worked. The bug was that a note was hidden under the command line once a wright was picked (`helpLine`), and any action then sent the hidden note away unread. Each later note came up and was hidden again, so after the first Next the tutorial seemed to stop.
   - Now a note keeps the line, with its Next chip, until it is tapped or an action is taken. Only a tap waiting for Confirm (on touch), or deploy with a wright in hand, takes the line back. Move and the ability buttons carry the command meanwhile.
   - I fixed this in the scene. `src/game/tutorial` is unchanged.
8. **P3-7: loss panel stats.** The panel counts hits only: "Houses hit 7" beside "Glass left 0 / 7" (each hit is one mark of glass). The house-count row ("Houses untouched" on a loss, "Houses standing" on a win) is gone, so no two numbers can seem to disagree.
9. **Tests.**
   - Unit tests in `battle.test.ts` cover the armed-wright refusal, no card while a move waits, the `reachWhy` reasons, and a note kept with a wright picked.
   - `words.test.ts` and `hud.test.ts` follow the single house framing.
   - The new `tests/e2e/hud5.spec.ts` runs at 844×390, 667×375 and 390×844. It checks two things:
     - With a wright's commands up, no inspect card overlaps Move, the abilities, Confirm, Cancel, Undo or Rewind turn. While a move waits, a Drowned tap opens no card and says why.
     - An aimed ability keeps the selection on a tap on another wright, and the help line says "Cancel first".

**Gate:** `pnpm check` (814 tests) and `pnpm build` pass. These e2e specs pass under the lock: hud5, hud4, hud-bounds, buttons, input2, mobile, a11y, battle, runwire, hud, smoke, board, daily-play and tap4.

## Requests

- **PM (DECISIONS), proposed text:** "**HUD (hud5):**
  - The inspect card never covers Move, the abilities, Confirm, Cancel, Undo or Rewind turn. In phone landscape with commands up, it sits in the right column over the roster.
  - While a move or target waits for Confirm, a unit tap opens no card. It is the target, if legal, or the help line says why.
  - With an ability aimed, a tap on another wright is refused ('Cancel first to pick another wright'). The selection never switches silently.
  - 'Can't reach' names its reason (not in a line, out of range, too close, blocked).
  - A refusal shows over a waiting preview.
  - While a move waits, the abilities read from the previewed spot ('After this move: ready').
  - A tutorial note keeps the help line until Next or an action, even with a wright picked. This amends critic2 C3 for notes.
  - The result panel counts 'Houses hit' and 'Glass left' only. This replaces the words3 'Houses standing / Houses untouched' rows."
- **Words, for the content owner:** the Spitter's inspect card says "Moving it won't change its aim." twice: once in the intent and once in the tip (seen at 667×375). One copy can go.
- **Tutorial lane, optional:** `spawns` (a state cue) doesn't come up on Next while a wright is selected, and comes later instead. That is fine, but a note that is always queued in order would read better.
