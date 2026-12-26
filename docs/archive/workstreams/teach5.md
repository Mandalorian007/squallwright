# teach5 (polish wave 5): teaching, intro cards, Hint

Branch `ws/teach5`. Fixes critic4 #2, #3, #10, #15, #20 and #21, uxa11y #1 (P0) and #10, and harden5 #2.

## Log

- **uxa11y #1 (P0), a card over the result panel.** Once a battle is won or lost, `intros.check` flushes: it closes the card that is up and drops the queued ones. The dropped kinds stay unseen, so they are due in the next fight. `show()` refuses an over state, and `battleOver` runs `checkIntros` at once. Tests are in `intro-card.test.ts` and in the campaign test (no card after a result).
- **critic4 #2, harden5 #2: intro timing.**
  - The taught battle (millrace) holds cards only during the hands-on cues (pick, move, act), not until the whole tutorial is taught. So the Rain card shows on turn 1 after the first act, and the beetle card shows on turn 2 of the same battle.
  - The rule is now strictly one card per player turn, ranked boss, then the weather that is on now, then Drowned. The "weather follows the closed card at once" path is gone, which fixes the Dredger then Wind back to back.
  - A queued weather card that ends before its turn is dropped and comes back the next time that weather is on.
  - New `src/scenes/intro-campaign.test.ts` plays the real campaign on 5 routes, plus every map on a fresh profile, using the bot. It asserts:
    - each card's kind is on the board or active when it shows
    - at most one card per turn
    - no card-less turn while a card is due
    - a new boss goes first
    - the beetle is taught in millrace
    - nothing shows after a result
  - This test fails on the old intro-card.ts (mill-dam T1 and the-eye T1 got two cards).
- **critic4 #10.** A turn's card waits 0.9 s for the turn sweep. If the card is the weather the ribbon was about to name, the "Now: X" ribbon is dropped, so a card never sits under the ribbon. A ribbon that is still due waits while a card is open.
- **critic4 #15.** The coach line (`.sw-read`) is hidden while an intro card is up (CSS `:has`).
- **critic4 #3: battle 1 teaches the enemy turn.**
  - millrace has a 4th beetle at (6,0), out of every hero's reach on turn 1, and no turn-1 surfacing (`spawnSchedule` [0,1,0,0]). The battle is always at least two turns, so one Drowned turn always plays.
  - Hint-play over 150 seeds: all won on turn 2, 0.03 glass lost.
  - Balance bots (`pnpm balance -- 150 millrace --bot=all`): 100% wins, 2.2 to 2.3 turns.
- **critic4 #20.** End turn skips the "can still act" confirm while the HUD highlight is on End turn, which means Hint or the tutorial just said to end. This is in `hud.ts` and was made before hud5 took that file over. It is a 7-line block in `onEnd()`.
- **critic4 #21: Hint.**
  - When nothing beats ending the turn, `hintPlan` now first offers the best hit that costs at most 1 health and adds no house hit (`strike`). It then offers a safe approach move, now also when a hit is coming. Only after both does it say End turn.
  - The End turn copy now says why: "…, and no hero has a safe hit."
  - On the bosses the remaining End-turn hints are honest. Nothing can be hit from any move+act (checked by a script).
- **uxa11y #10.** The gust effect is now "Everything on the stripes slides 1 tile {dir}. Heavy ones hold." The tip is "Blow the Drowned into rocks or each other." No em dash.

### Gaps

- `pnpm check` on main fails lint on harden's `scripts/repro/*.mjs` (format and import order). That is not from this lane. src and tests lint clean.
- Frost on the Rime Fens turn 1 was not reproduced. Under the new rule it shows on turn 1 unless a boss or other weather takes that turn.
