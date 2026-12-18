# Critic 4: polish wave 5, cold phone run

Viewport: 390x844 portrait, DPR 2, touch emulation, headed Chromium with WebGPU, at commit fac2ce4. The hub was stubbed and saw 0 requests. Shots are in `docs/research/shots-polish5/critic4/`.

## Rating: 7.5 / 10

- **Run:** won 7 of 7 fights, 18 / 21 stars, 0 heroes down. Hearts were 10/10 at the end (3 lost and healed along the way).
- **Time:** about 9.5 min of wall clock from page load to the run-end screen. That includes my pauses for screenshots. The first kill came at about 1 minute. Battle 1 was done at about 80 s.

| Fight | Stars |
|---|---|
| 1. Reedwater battle 1 | 3★ |
| 2. Dredger boss | 3★ |
| 3. Gale Cliffs battle 1 | 3★ |
| 4. Anchor boss | 1★ |
| 5. Rime Fens battle 1 | 3★ |
| 6. Choir boss | 3★ |
| 7. Maelstrom and Engine final | 2★ |

**Why 7.5:** The run works from start to finish, with no broken screens or console errors. The only console output was the "warm" pass 0-vertex warning and two `[sw:hint] took 60/174 ms` warnings.

The Hint button carries a cold player through every fight. The preview chips ("Kills one", "Saves a house", "Wins the battle!") are the best part of the game, and the run-end screen with confetti, epilogue and star tally is a real payoff.

It loses points on four things:

- **Board framing:** the board is clipped at the left edge on most maps while 150 px of sky sits unused above it.
- **Clutter:** overlays stack on top of the heroes.
- **First Wind card:** it arrives a fight late.
- **Tutorial:** battle 1 can be won on turn 1, so a new player never sees the enemy turn.

## Top 5

1. **P1: Board clipped at the left edge, with dead space above.**
   - **Where:** Gale Cliffs battle 1 striped tiles are cut at x=0 (`35-gale1.png`, `36-gale1-board.png`). The Dredger, Anchor and final boards touch or cross the left edge (`14-boss-start.png`, `39-anchor-2.png`, `51-final-board.png`). In battle 1, Wren's move reach runs off-screen (`02-wren-selected.png`).
   - **The gap:** every battle leaves about 150 CSS px of empty sky between the HUD and the board.
   - **Viewport:** 390x844.
   - **Steps:** start any of these fights.
   - **Likely file:** camera fit / framing in `src/scenes/battle.ts` (board fit margins).
2. **P1: The first Wind card is a fight late.**
   - **What happens:** Wind is the active weather from battle 1 turn 1 (pill "WIND · On stripes", `01-after-start.png`), but "NEW WEATHER: Wind" first shows in fight 2. It stacks right behind the Dredger boss card, so two cards come back to back (`15b.png`).
   - **Before the card:** "On stripes" means nothing to a new player.
   - **What did work:** the Rain card came on the right turn (Dredger turn 2, `26-t2.png`), and so did the Squall card (final turn 4, `card-3.png`).
   - **Frost:** Rime Fens battle 1 opened under Frost with no card (`45-fens1.png`). I could not tell whether the Frost card had already shown in an earlier fight.
   - **Likely file:** the weather-intro trigger in the battle scene / intro card queue.
3. **P1: Battle 1 teaches nothing about the enemy turn.**
   - **What happens:** following Hint, a Bolt through water kills two beetles and move+Rime finishes the fight on turn 1 (`06-after-bolt.png`, `12-win-fx.png`). The player never presses End turn and never watches the Drowned move.
   - **The coach line:** "Red badges show where the Drowned will strike… Next ›" gets cut off by the win.
   - **Knock-on:** the first time a player sees an enemy phase is the Dredger boss.
   - **Likely file:** battle 1 map / spawn data, or the coach script.
4. **P1: Overlays pile up on the heroes.**
   - **Hero cover:** the HESPER name tag covers Osric (`11-after-move.png`). On Dredger turn 2, the boss HP bar preview, the Hesper tag, a threat badge and a "Saves house" chip all stack over Osric (`27-t2-hint.png`).
   - **Hidden targets:** the hint ghost destination sits under the red threat badges (`19-boss-hint.png`). A beetle disappears among the threat markers next to the boss (`16-boss-t1-board.png`).
   - **Final fight:** 12 "!" danger diamonds ring the Maelstrom (`51-final-board.png`). They are readable, but the boss is barely visible under them.
   - **Likely file:** the badge / label overlay layer in the battle UI.
5. **P1: The camera pans when you select Osric.**
   - **What happens:** in battle 1 the whole board shifts about 25 CSS px to the right (`06-after-bolt.png` to `07-osric.png`). This goes against the "camera stays still" rule and makes the next tap land in the wrong place.
   - **Likely file:** camera follow on select in `src/scenes/battle.ts`.

## All findings

| # | Sev | Finding | Shots | Likely file |
|---|---|---|---|---|
| 1 | P1 | Board clipped left, dead sky above (see Top 5) | 02, 14, 35, 36, 39, 51 | battle camera fit |
| 2 | P1 | Wind card late, stacked behind the boss card (see Top 5) | 01, 15b, 26 | weather intro queue |
| 3 | P1 | Battle 1 never shows an enemy turn (see Top 5) | 06, 12, 13 | battle 1 data / coach |
| 4 | P1 | Overlay pile-up on heroes and targets (see Top 5) | 11, 16, 19, 27, 51 | overlay layer |
| 5 | P1 | Camera pans on hero select (see Top 5) | 06 → 07 | battle camera |
| 6 | P1 | Upgrade screen jargon: "core", "charge core: an upgrade", "Keep the core for later". The first offer showed two Hesper cards. On the last pick the copy correctly says "Only the Bay is left: spend the core now". | 31, 32, 43, 44, 48 | upgrade scene copy / offer roll |
| 7 | P1 | Final win modal: it is the old in-battle modal over the board, not the results screen. "Hearts lost 1 / Hearts left 9/10" is followed by "+1 heart, now 10/10", while the HUD already reads 10/10. "Drowned sunk 1" in the final undersells the fight. | 52, 54 | battle end modal |
| 8 | P2 | Win FX: the "SAVED!" and "SUNK!" stamps overlap into a jumble. | 12 | battle FX text |
| 9 | P2 | The SQUALL weather pill wraps to 3 lines ("3 marked / tiles"), overflows the pill and pushes into "Turn". | 52, card-3 | HUD weather pill |
| 10 | P2 | The Squall card slides up while the "NEXT TURN" banner is still sweeping in, so the banner is cut at the right edge. | card-3 | intro card vs turn banner timing |
| 11 | P2 | Run-end screen: confetti draws over the epilogue text in the first second (55). Stats and buttons only appear after about 3 s (56 vs 57). The 7 star groups wrap 6+1. "Heroes down" sits alone in a 2-column grid. The header still says "BATTLE 1 OF 1 · BOSS" and shows the core diamond. I saw no Discord link. | 55, 56, 57 | run-end scene |
| 12 | P2 | Results screen: CONTINUE is right-aligned with the left half empty. The header pips "● ◇ ★3 ◆1 core" are cryptic. The background is a flat gradient. | 13, 31 | results scene |
| 13 | P2 | Title: the top third is empty, and the hero heads are cut off behind the DAILY SQUALL button. | 00 | title scene |
| 14 | P2 | Map: "WEATHER HERE ×2 Rain ×5 Wind ×1 Frost" counts are unexplained. Counts of what: turns? | 34, 49 | map scene |
| 15 | P2 | An intro card overlaps the coach line, whose top peeks out above it. | 35 | intro card z-order |
| 16 | P2 | Spent heroes turn into flat grey discs that read as a different object. | 06, 21 | unit spent style |
| 17 | P2 | The Dredger is small and hard to read as a boss. | 14 | boss model scale |
| 18 | P2 | The chosen ability target is not clearly marked. The chip says "No effect" but CONFIRM is still offered. | 42 | ability preview |
| 19 | P2 | The refusal copy "Try the glowing tile" is singular when many tiles glow. | 41 | refusal copy |
| 20 | P2 | END TURN asks to confirm ("1 can still act") right after Hint said "Tap End turn". | 24 | end-turn confirm |
| 21 | P2 | Hint says "Nothing can stop that hit this turn. Tap End turn." on Anchor turns 1–2 and final turn 3 while heroes are unused. It is honest, but a player wonders why they can't at least hit the boss. Final turn 2 also said "Every house is safe" with Osric and Hesper unused and the Engine up. | 39–42 | hint solver copy |

## Morning-report "not seen live" items

- **Weather card timing.** Mixed. Rain (Dredger turn 2) and Squall (final turn 4) arrived on the turn they began. Wind did not: it was a fight late (finding 2). Frost was not seen on turn 1 of Rime Fens.
- **Run-end celebration.** It works and feels earned: confetti, the three hero portraits, the epilogue, ★18/21 with per-fight stars, then TITLE / READ THE LAST PAGE / NEW RUN. The polish nits are in finding 11. The in-battle final modal before it is the weaker part (finding 7).
- **Step 2 waiting for an intro card.** Works.
  - "Step 2: Hesper's Rime… Tap the glow" appears on its own after the move step (`11`, `20`).
  - In the final, the Engine boss card landed mid-turn. The hint flow continued cleanly after "Got it".
  - On Gale and the final, cards stacked one after another and each waited for its own "Got it".

## What a cold player feels

- **First minute (title to first kill):** good. One tap leads to the board and a clear "Tap a hero" prompt. Hint lights a glow, and the preview chip promises "Kills one". The Bolt-through-water FX lands, and two beetles sink inside about 60 s.
- **What next:** every screen says what to do (map SET OUT, upgrade CHOOSE ONE/TAKE, results CONTINUE). The weak spots are the "core" vocabulary and weather words that show before their card.
- **Jank:** none seen in play. There were no swallowed taps that were the game's fault. My early misses were driver selector bugs, not the game.
