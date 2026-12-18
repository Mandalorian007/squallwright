# Critic pass 3: a cold casual player on a phone, full run

- **Build:** live https://mandalorian007.github.io/squallwright/ (the title shows v0.0.1+5c4af2f)
- **Date:** 2026-12-18
- **Device:**
  - Playwright Chromium, headed, with `--enable-unsafe-webgpu --use-angle=metal`.
  - 390x844, DPR 2, `hasTouch` and `isMobile`. Every input was a touchscreen tap. Fresh profile.
- **Hub:** `opulent-cat-636.convex.site` was stubbed locally, answering every `/v1/events` with accepted and no grants. Every other foreign host was aborted.
  - 8 hub requests, all served by the stub.
  - 0 aborted hosts.
  - The only console line was a WebGPU "vertex count of 0" warning.
  - Nothing reached the real hub.
- **Screenshots:** all in `/private/tmp/claude-501/s/891306163803/scratchpad/critic3/`, called `S/` below.
  - The numbered files (`00-title.png` to `145.png`, plus `lose1-6.png`) are mine.
  - Files with an `A-`/`B-`/`R-`/`L-`/`t1-` prefix in that folder belong to other runs. Ignore them.
- **Method:** I looked at every screenshot before deciding the next tap, with no blind loops.
  - I used Hint when stuck, the way a real casual player would. That was most turns, mixed with my own moves.
  - I didn't read the source. I read critic 2 only after finishing the run.

## The run

| # | Fight | Result | Time | Notes |
|---|---|---|---|---|
| 1 | Reedwater battle 1 (tutorial) | won turn 2 of 5, 3★ | ~88 s | The turn counter went 1, 1, 2. It **never jumped backwards**. |
| 2 | Reedwater boss: The Dredger | won in 3 turns, 3★ | ~130 s | |
| - | Upgrade: Long Reach (Bolt 1-6), then the map | | | |
| 3 | Gale Cliffs battle 1 | won, 2★ | ~79 s | |
| 4 | Gale Cliffs boss: The Anchor, **lost on purpose** | 6 turns of End turn, down to 0/10 hearts | ~54 s | Loss screen: S/lose6.png |
| 4b | The Anchor, Try again | won, 2★ | ~171 s | Hearts were restored to 10/10 and the board was the same. |
| - | Upgrade: Glacier (Rime +1 tile), then the map | | | |
| 5 | Rime Fens battle 1 (Lantern Mere) | won in 2 turns, 3★, 0 houses hit | ~91 s | Bolt chained through water for COMBO x3 (S/81-82). |
| 6 | Rime Fens boss: The Choir (3 singers) | won in 3 turns, 3★ | ~122 s | |
| - | Upgrade: Splinter, then the map ("The last region") | | | |
| 7 | Drowned Bay final: The Maelstrom, then The Engine | won turn 4, 2★, 1 heart lost | ~183 s | The Engine is a two-phase final. |
| | **Whole run, START to the "Run is won" screen** | 18/21★, 0 heroes down | **~16 min 50 s** (~1010 s) | This includes about 3-5 s of driver overhead per tap and the deliberate loss. |

**Run-end screen (S/145.png):**
- "YOU BROKE THE ENGINE!", followed by a short epilogue paragraph.
- 18/21 stars, with a row of stars for each battle.
- Battles won 7, Drowned sunk 24, Hearts lost 3, Hearts left 10/10, Heroes down 0.
- Buttons: Title, Read the last page, New run, and Link Discord ("Rewards go to your Stormwatch wardrobe").

## First impressions

- **The title (S/00-title.png) is clear and pitches the premise in one look.** START drops you straight into battle 1, playable about 11 s after load. There's no menu maze.
- **Tutorial battle 1 is the best stretch of the game.** It teaches in small steps:
  - preview chips;
  - CONFIRM with "Can take back";
  - an End turn guard when heroes can still act;
  - the "THE DROWNED MOVE" banner;
  - COMBO pops.
- **The board is noticeably bigger than in critic 2.** Tiles are about 55x50 CSS px diamonds, against 47x36 before. The board fills roughly half the portrait height, against 38-43%. I missed only 3 taps in the whole run, all for readability reasons, not size.
- **It feels like a phone game.** Tap a hero, tap a lit tile, and the ability arms. The End turn subtitle ("Houses safe" / "1 house hit") is still the most useful pixel on screen.

## Problems, with screenshots

### Hint can't quite be trusted (the biggest new theme)

Hint is usually right, and it costs nothing:
- no star penalty, no counter, no visible price anywhere;
- it auto-selects the hero and target;
- you just tap CONFIRM.

It needs one Hint tap per step. A move-then-act plan takes Hint, Confirm, Hint, Confirm. But it fails in five ways a casual player will notice:

1. **It says "End turn" while a hero could still hurt the boss.**
   - "Every house is safe this turn. Tap End turn." and "Nothing can stop that hit" appear with a hero still able to act on the boss (S/30.png, S/46.png, S/65.png, S/120.png, S/127.png).
   - In the final, the Maelstrom sat at 2 HP and Osric was unused when Hint said End turn (S/120.png).
2. **It abandons its own plan halfway.**
   - Final, turn 3: "move Wren to the glow, then use Bolt on the engine" (S/131.png).
   - I confirmed the move and tapped Hint for the Bolt step. It answered "Nothing can stop that hit this turn. Tap End turn." (S/132.png).
   - Wren still had Bolt ready, and the Bolt took the Engine from 6 to 3 (S/133-134.png). A player who trusted Hint would have skipped half the damage.
3. **It points at actions that are impossible.**
   - "Move Wren to the glow" came after Wren had already acted. MOVE was greyed and there was no CONFIRM (S/99.png).
   - "Rime on Osric" came while the chip read "No effect", with the boss at 1 HP (S/75.png).
4. **Its numbers disagree with the chips.**
   - The hint said "Saves 2 houses" while the footer read "3 houses hit" (S/12.png).
   - The hint said "Saves 3 houses" while the chip said "Saves house" (S/81.png).
5. **It ignores the boss's stated rule.**
   - The Dredger card says to Bolt the water, but the hints mostly used Rime.
   - The Maelstrom card says "Push the Drowned in and keep your heroes clear." Hint never pushed anything. It just Bolted the Maelstrom, so the signature mechanic of the final went unused (S/113.png, S/117-119.png).

### Weather intro cards arrive one turn late
- The Rain card appeared during Wind (S/23.png).
- The Wind card appeared during Frost (S/31.png).
- The Frost card appeared on Anchor turn 4 (S/lose3.png).
- So each card describes the weather you just left, which is worse than no card.
- The weather chip's subtitle reads "On stripes" for every weather type. Under FROST it wraps into "On / stripes" (S/89.png).

### Board framing
- **Left-edge clipping is back.**
  - On the Choir board, a house and a beetle are cut off at x=0 (S/94.png, S/101.png).
  - In the final, Osric stands at the left edge and one of his lit move tiles is half off-screen (S/113.png, S/122.png).
- **The NEXT TURN pill is still clipped at the right edge** (S/124.png, S/130.png, S/141.png).
- **The camera re-centres every time you select or move a hero** (S/83.png, S/85.png, S/115.png vs S/114.png). The tile you were aiming at shifts under your thumb.

### Mis-taps (3 in the whole run)

| # | Where | What happened |
|---|---|---|
| 1 | Dredger | The beetle was hidden under the boss HP label, and my tap read "No effect" (S/28.png). |
| 2 | Rime Fens battle 1 | The isometric angle made a beetle look in line. The game said "can't reach the beetle: not in a line" (S/86.png). That feedback was good. |
| 3 | Final | I tapped the Engine with Rime armed. The game said "Rime can't reach the Engine: nothing to freeze there. Try the glowing tile." (S/129.png). The lit targets were faint chevrons, and "nothing to freeze there" reads as if the Engine can't be frozen. |

### Overlays still pile up
- Name tags, HP pips, threat diamonds and boss HP labels cover units (S/22.png, S/25.png, S/42.png, S/43.png, S/45.png).
- A threat marker sits on top of the boss HP bar (S/72.png).
- This is better than critic 2, but not solved.

### Copy and labels
- **"Walk first" is wrong.**
  - The ability button says "Walk first", but the coach says "tap a lit tile to move, or Gust/Rime to act here" (S/07.png, S/67.png, S/115.png).
  - Tapping the ability without walking works (S/68.png, S/116.png).
- **The results screen has a "Read the guild's page" link in the middle of the run** (S/35b.png, S/77.png, S/110.png). It's an outbound detour at the exact moment the player should tap Continue.
- **The upgrade screen still offers "Keep the core for later" after the Choir,** even though its own footer says "Only the Bay is left: spend the core now" (S/111.png).
  - The run-end header still shows "1 core" (S/145.png), with nothing left to spend it on.

### Pacing and bosses
- **Each boss feels different.** This is the strongest improvement since critic 2.

| Boss | What makes it distinct |
|---|---|
| The Dredger | Water-focused, 3 turns. |
| The Anchor | Chain telegraph. Down to a few turns from about 10. |
| The Choir | Three 7 HP singers. One Bolt through the pool hit 2 of 3 (S/96.png). |
| The final | A ring of red threat tiles around the Maelstrom (S/113.png), then a surprise second phase, "The Engine" (S/126.png). |

- **Boss fights now run 2-3 minutes and 3-4 turns.** That's inside the 3-5 turn target from the vision doc.
- **Normal battles still end on turn 2** in about 80-90 s. That's snappy, but with Hint there's little pushback.
- **The final's payoff is good but thin.**
  - The two-phase reveal lands.
  - The epilogue is a warm paragraph, and the per-battle star row is a nice receipt.
  - But it's a text card: no confetti, no animation of the bay going still. "Link Discord" sits beside "New run", so the climax ends on a sign-up prompt.

### Upgrades
- **The upgrade screen is clear and short:** 3 hero cards plus Heal Hearts, each with a one-line effect (S/36-37.png, S/78.png, S/111.png).
  - Heal Hearts is correctly greyed out with "FULL".
  - "Choose one. It lasts for the rest of the run." is a good line.
- **The effects are hard to feel.** After Long Reach, the Bolt card shows "1-6" (S/116.png), which is fixed since critic 2. But Glacier and Splinter never visibly changed anything I noticed, because Hint chose my targets.

### Loss and Try again
- **The loss screen is excellent** (S/lose6.png):
  - "The Drowned held the shore. Try again?"
  - "1 house hit on turn 6 took your last hearts. Tip: End turn warns you first."
  - "Start this battle over with the hearts you had. No limit."
  - Try again, Give up the run, and Quit to title.
- Try again restored 10/10 and the same board (S/52.png).
- The End turn warning ("Hits house!" with a red CONFIRM) did its job (S/69.png, S/140.png).

### A moment I'd have quit?
- **The Anchor retry, at about 3 minutes, was the closest.**
  - The boss died at the end of a turn with 1 HP left.
  - Hint had told me to End turn while a hero could still attack.
- **The final's turn 3 also felt bad.** Hint told me to give up on damage, and I didn't believe it.
- Neither moment was a real rage-quit, because the forecasts are honest and hearts barely dropped.

## Fixed since critic 2 / not fixed

| Critic 2 item | Now |
|---|---|
| #1 Board too small (38-43%, 47x36 tiles) | **Mostly fixed.** About 50% of the height, about 55x50 tiles. Only 3 mis-taps in a full run. Left-edge clipping is back on some boards. |
| #2 Ability card shows two labels on top of each other | **Fixed.** "GUST / After move" and "BOLT / ⚔3 ⌖1-6" are clean (S/104.png, S/116.png). |
| #3 "The glow" invisible | **Better.** The hint now draws an arrow from the hero to a lit destination (S/104.png, S/117.png). Ability target chevrons are still faint (S/128.png). |
| #4 Hints hurt your own heroes silently | **Changed shape.** Hint now under-acts instead: it ends the turn early, abandons plans and mismatches numbers (see above). The "If you end turn now: Osric takes 2 · Hesper takes 2" forecast is clear (S/134.png). |
| #5 Overlay pile-up | **Reduced, not solved** (S/72.png). |
| #6 Boss pacing swings (2 turns vs about 10) | **Fixed.** Every boss took 3-4 turns and 2-3 minutes. |
| #7 Enemy and weather intros mistimed or missing | **Boss and enemy cards are fine** (the Tidecaller card arrived on time). **Weather cards now exist but are one turn late.** |
| #8 Previews truncate or contradict | **Mostly fixed.** "If you end turn now:" is now labelled, and Bolt range reads 1-6 after the upgrade. **Hint text vs chip mismatches remain** (S/12.png, S/81.png). |
| #9 Upgrade screen of 6 cards plus a core | **Fixed:** 3 cards plus Heal. The stale "Keep the core" on the last pick remains. |
| #10 Two help lines, "no rush", "So close!" | **Fixed.** One coach line, "Turn 2 · Boss", and "The Drowned held the shore." |
| NEXT TURN pill clipped at the right edge | **Not fixed** (S/124.png). |

## Top 10 rough edges, ranked

1. **Hint tells you to End turn while a hero can still hit the boss** (S/120.png, S/127.png, S/30.png, S/65.png).
   - **Fix:** before saying "End turn", check every unacted hero for any boss or enemy damage. If one exists, suggest it ("Osric can still Gust the Maelstrom").
   - Reserve "End turn" for when no useful action remains.
2. **Hint abandons its own two-step plan** (S/131.png then S/132.png: the move was suggested, then Bolt was refused).
   - **Fix:** when Hint proposes a move-then-act plan, store it. The next Hint tap must return step 2 (or CONFIRM it straight away) unless the board changed.
   - Better still, let one CONFIRM perform both steps.
3. **Weather intro cards show one turn late** (S/23.png, S/31.png, S/lose3.png).
   - **Fix:** trigger the card on the turn the new weather *starts*, before the player's first input. Key it off the chip's current value, not the previous one.
4. **Hint ignores the boss's own rule.** The Maelstrom says "push the Drowned in", the Dredger says "Bolt the water", and Hint does neither.
   - **Fix:** give boss mechanics a bonus in the hint scorer, so the first hint on a boss demonstrates the rule from its intro card. Mention it in the hint text: "Gust the beetle into the Maelstrom: it sinks."
5. **Hint numbers and targets disagree with the board.**
   - "Saves 2/3 houses" vs the chip (S/12.png, S/81.png).
   - A hint for a hero who has already acted (S/99.png).
   - "Rime on Osric" when the chip says "No effect" (S/75.png).
   - **Fix:** build the hint text from the same preview object that draws the chips. Filter out heroes that have acted.
6. **Board clipping at the screen edges.**
   - The left edge on the Choir and the final (S/94.png, S/113.png, S/122.png).
   - The NEXT TURN pill on the right (S/124.png).
   - **Fix:** fit the camera to the board's bounding box *plus* unit and label extents, with a safe-area margin of at least 12 px. Clamp pills inside the viewport.
7. **The camera re-centres on every hero select or move** (S/114.png to S/115.png).
   - **Fix:** keep the camera fixed during the player phase. Pan only if the selected hero or its targets would fall off-screen, and then ease it in over about 250 ms.
8. **"Walk first" label vs "or act here"** (S/07.png, S/115.png).
   - **Fix:** label the ability button "Tap to use here" (or show the range chips straight away) until the hero moves, then "After move".
9. **Faint targets and confusing refusals** ("Rime can't reach the Engine: nothing to freeze there", S/128-129.png).
   - **Fix:** give ability target tiles the same solid fill as move tiles, in the ability's colour.
   - Reword the refusal to "Out of line: Rime goes in straight lines. Try a lit tile."
10. **The end of the run is quieter than it should be, and leaks outward.**
    - There's a mid-run "Read the guild's page" link (S/35b.png, S/110.png).
    - A "Keep the core" option on the last pick contradicts its own footer (S/111.png).
    - "Link Discord" sits on the win screen (S/145.png).
    - **Fix:**
      - Remove outbound links from mid-run results.
      - Hide "Keep the core" when no picks remain.
      - Give the win a 3-second beat (confetti, the bay draining, the three heroes) before the stats card.
      - Move Link Discord below New run, or onto the title screen.

## 3 things to keep

1. **The honest forecast and the End turn guard.**
   - "If you end turn now: 1 house hit · Osric takes 2".
   - The red "Hits house!" CONFIRM.
   - "1 can still act".
   
   These saved me more often than Hint did (S/134.png, S/140.png).
2. **The loss screen and Try again** (S/lose6.png). It explains exactly why you lost, gives one tip, and restarts with your hearts. There's no shame and no limit.
3. **Bosses that each have an idea:**
   - the Choir's pool;
   - the Anchor's chain;
   - the Maelstrom's ring of threat tiles that turns into the Engine;
   - plus water COMBO chains (S/81-82.png).
   
   That's the "Into the Breach soul" actually showing.

## Rating: would a casual phone player finish this run?

**7 / 10.**
- The run is about 15-17 minutes and forgiving. Hearts barely moved, and Try again is free.
- Every screen has one obvious gold button, so a casual player who leans on Hint will reach the Engine.
- What holds it back from 8-9 is trust. Hint is the casual player's lifeline, and three times in this run it told me to stop when I still had damage to deal. It also once dropped its own plan halfway.
- A player who notices this stops believing the hints. A player who doesn't notice finishes the run without ever learning the mechanics the bosses ask for.
- Fix ranks 1, 2 and 4 and this is an 8.
