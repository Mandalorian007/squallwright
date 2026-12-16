# hud5 · Branch: ws/hud5 · Base: main 032dee6 · Port: 5465
Owns: `src/ui/**`, `src/content` text, the tap flow in `src/scenes/battle.ts` and `battle-model.ts`, `tests/e2e/hud5.spec.ts`, and this doc. aim5 owns the camera, aim and tap snapping in `src/render`, and glow5 owns the overlays. Every widget that can cover the board keeps `.sw-hud` or `.sw-float`, because the camera reads them.

Source: the critic4 cold pass on main (P1, P2-1 to P2-5, P3-6, P3-7).

## Log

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
