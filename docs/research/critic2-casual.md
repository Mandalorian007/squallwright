# Critic pass 2: a cold casual player on a phone

- **Build:** live https://mandalorian007.github.io/squallwright/ (`#app[data-version]` = 0.0.1+3df3379)
- **Date:** 2026-12-18
- **Device:**
  - Playwright Chromium, headed, with `--enable-unsafe-webgpu --use-angle=metal`.
  - 390x844, DPR 2, hasTouch and isMobile, all input through touchscreen taps, fresh profile.
- **Hub:** `opulent-cat-636.convex.site` was stubbed locally (events accepted, no grants). Every other foreign host was aborted.
  - The hub log shows only stubbed `GET /pending` and `POST /v1/events`.
  - 0 aborts and 0 console errors.
  - Nothing reached the real hub.
- **Screenshots:** all in `/private/tmp/claude-501/s/891306163803/scratchpad/critic2/`. Below I name them by file only, as `S/<file>`, where `S` is that folder.
- **Source:** I didn't read it. I read `docs/archive/vision-casual.md` and critic 1 (`docs/research/critic-casual.md`) only after playing.

## What I played (wall-clock includes about 3-5 s of driver overhead per tap)

| # | Battle | Result | Time | Notes |
|---|---|---|---|---|
| 1 | Reedwater battle 1 (Millrace) | won turn 2 of 5, 3 stars | ~127 s | Tutorial tips in the coach bar. Hint used 5+ times. Undo and Restart turn tried. |
| 2 | Reedwater boss, The Dredger | won in 2 turns | ~107 s | Restart turn tried. Rime from Hint killed it from 2 of 5 pips. |
| - | Upgrade pick (Long Reach) and region map | | | |
| 3 | Gale Cliffs battle 1 (Sea Wall) | won turn 2, 2 stars | ~85 s | Wind weather. Hint carried the whole of turn 2. |
| 4 | Gale Cliffs boss, The Anchor | **lost on purpose** by passing 9 turns | ~77 s | Saw the "So close!" modal and Try again. |
| 5 | The Anchor, retry | won | ~160 s, about 10 turns | Hint and Confirm almost every step. 14 HP boss. |
| 6 | Region 3 battle 1 (water-ringed board, new round dark enemy) | won | ~50 s | See the caveat below. |
| 7 | Region 3 boss (three-body boss on frost/snow tiles) | in progress at turn 3, 9/10 hearts | | Stopped here for budget. |

**Caveat, my own process error.** To save time I ran 5 turns of "Hint, Confirm, End turn" as a blind loop. On The Anchor that loop finished the boss and then kept tapping straight through:
- the results screen;
- the second upgrade pick;
- the map;
- any intro card for region 3;
- the whole region 3 battle 1.

So I can't judge region 3's new-enemy intro card or the second upgrade screen. What it does show: **a fixed spot-tap of Hint/Confirm/End turn wins a battle by itself.** Screenshots: S/71-t7.png (region 3 battle 1) and S/71-t10.png (region 3 boss).

## First impressions

- **The title (S/01-title.png) is clean:** a gold Start, Daily Squall #4, Link Discord, and a "How to play" link.
- **How to play (S/02-howto.png)** is a tidy 6-row card.
- **Start drops me straight into battle 1 (S/03-start.png),** and the coach bar teaches in small steps ("Red badges show...  Next"). It's fast and doesn't feel like homework.
- **The look is bright and toy-like.** Red roofs, loud hero colours and the ice block for frozen units all read well.
- **The first feeling is "this is a phone game"**, which critic 1 did not get:
  - I tap a hero, then a lit tile. The ability arms itself after the move.
  - I tap an enemy and see a preview, then tap it again to fire.
  - The End turn subtitle ("Houses safe" / "1 house hit") tells me if I'm done.
- **The first thing I disliked was the board size** (see the measurements below). Plenty of empty sky sits above and below a board whose tiles are too small for a thumb.

## Board measurements (portrait 390x844 CSS px)

| Board | Board bounding box | Height | Share of 844 |
|---|---|---|---|
| Reedwater battle 1 (8x8 diamond) | x 6-384, y ≈152-495 | ≈343 px | **≈41%** |
| Dredger boss | y 152-517 | ≈365 px | **≈43%** |
| Gale Cliffs battle 1 | x 6-336, y 152-472 | ≈320 px | **≈38%** |
| Anchor boss / region 3 | y ≈150-515 | ≈365 px | ≈43% |

- **Tile size:**
  - Each tile diamond is about **47-48 px wide by 36-37 px tall** (an axis step of about 24x18.5 CSS px).
  - The tappable area is about 850 px², roughly a **29 px square**. That is well under the 44 pt touch guideline.
  - I tapped the right tile almost every time only because I aimed at centres from screenshots. A thumb would miss.
- **Wasted space:**
  - Header ends ≈58 px.
  - Then about **94 px of empty sky** above the board.
  - Then **80-100 px of empty sky** below it, before the coach bar at ≈597 px.
  - The bottom UI (coach bar, hero cards, ability row, button row) takes 597-844 px, which is 29%.
  - So about 20-23% of the screen height is dead sky.
- **Compared with the pre-casual build:** that build was measured at 46% in the vision doc, so the board share is no better.
- **Clipping:**
  - The Dredger board's "NEXT TURN" pill is clipped by the right screen edge (S/26-boss.png through S/36). The Anchor's is clipped too (S/61-lose6.png, S/70-t6.png).
  - Critic 1's clipped heroes are fixed: no hero or house was off-screen.

## Problems found, with screenshots

### Hint (c)
- **Hint is good most of the time.** It names the hero, the ability and the target, and adds result chips ("Kills", "Saves house") and a CONFIRM ("Can take back").
  - "Wren's Bolt on the beetle. Saves a house. Tap the glow." (S/58-g2-h1.png)
  - "move Hesper to the glow, then use Rime on the beetle. Saves a house." (S/53-g-hint.png)
  - "Every house is safe this turn. Tap End turn." This is the "nothing more to do" case critic 1 asked for.
  - With a house threatened, Hint always gave a concrete step (S/18-hint5-threat.png, S/53-g-hint.png, S/65-anc-hint2.png). I never saw "No hint right now".
- **"The glow" is hard to find.**
  - "Hint: move Osric to the glow." (S/10-hint2.png, S/65-anc-hint2.png, S/68-h.png) In a still frame the glow tile is a slightly brighter diamond among a field of chevron-lit tiles. I relied on CONFIRM to do it for me.
  - A player who wants to tap it themselves can't find it.
- **Some hints don't say why, and sometimes they make you hurt yourself.**
  - "Hesper's Rime on Osric" froze my own hero, with no reason given (S/12-hint3.png).
  - "move Osric to the glow" put him on a NEXT TURN spawn tile (S/11-hint2confirm.png).
  - On The Anchor, the hint walked Osric into a red "1" threat (S/67-h.png). He went from 3 HP to 1 (S/70-t6.png), and the hint never mentioned the cost.
- **Hint plus CONFIRM is so strong that it plays the game for you.** Region 3 battle 1 was won with no reading at all (see the caveat). That's fine as a safety net, but there is no friction or prompt nudging the player to try it themselves.

### Tap flow (d)
- **Fixed since critic 1:**
  - Tapping the same target twice fires.
  - Moves commit on one tap.
  - CONFIRM still takes the slot next to MOVE, but it's rarely needed now.
- **The End turn guard works:**
  - With a hero idle, End turn turns into "CONFIRM, N can still act" and "If you end now: 1 house hit" (S/61-lose8 text).
  - On the losing turn it says "END TURN, the battle is lost". Excellent.
- **Restart turn needs a second tap** ("Tap Restart turn again to run the turn back", S/31-restart.png, S/32-restart2.png). That's fine, and it's labelled "Restart turn" now.
- **Undo** reversed a move instantly (S/09-undo.png).
- **"Pick a hero to see what they can do."** stays on screen under the hero cards even when the coach bar says something else (S/55-g-after.png, S/57-g-t2.png). That's two help lines at once.

### Clutter (b)
- **NEXT TURN pills sit on top of heroes** standing on spawn tiles (S/11-hint2confirm.png).
- **Red threat diamonds cover hero name tags** (S/08-osricmoved.png, S/33-boss-h2.png, S/47-g-wren.png, S/48-g-wren2.png) and hide a beetle (S/32-restart2.png).
- **The Kills chip covers Wren herself** (S/29-boss-hint.png) and covers houses.
- **One spot on the board piles up a "-2", the boss HP plate, the OSRIC tag, the HP pips and a red "1" diamond** (S/51-g-osric.png, S/67-h.png). That's five overlays in about 80x80 px.
- **The fading SAVED!/SUNK! text sits half off the board** (S/41-bosskill.png). The SAVED! pops in S/56-g-enemy.png are fine.
- **The boss HP plate is a 14-cell bar plus a number** ("14", "13"...). On a 29 px tile board it dominates the centre (S/60-anchor.png).

### Text bugs
- **The ability card overlaps two labels in hint/move mode.** "GUST"/"RIME" is drawn over "After this move: ready", and that text overflows the card onto 4 lines (S/10-hint2.png, S/12-hint3.png, S/33-boss-h2.png, S/53-g-hint.png, S/65-anc-hint2.png, S/68-h.png). It shows up on every hint that involves a move, so this is the most-seen bug.
- **Truncated chips:**
  - "Hits the anchor for ..." (S/67-h.png)
  - "kills the..."
  - "Hits the beetle for 2..."
  - "dredger ·..."
- **After the Long Reach upgrade, Bolt's card still says "range 1-4"** while 6 tiles are lit (S/48-g-wren2.png).
- **A preview contradicts its own forecast bar.** The boss bolt preview shows "Touches no one" while the bar reads "After this bolt: still 1 house hit · Osric takes 1 · Hesper takes 1" (S/39-bolt-aim.png). The bar is the end-of-turn forecast, but it reads as the bolt's own effect.
- **The boss turn counter reads "1 / no rush"** (S/26-boss.png, S/60-anchor.png). It's better than critic 1's "no limit", but it's still odd copy in a "Turn" slot.
- **"So close!"** appears after I passed 9 turns doing nothing (S/61-lose10.png). The tone doesn't fit, which is harmless. But the line "1 house hit on turn 9 took your last hearts" hides that I lost 10 hearts over 9 turns.

### Intro cards (e)
- **The Dredger** card is short and good ("BOSS", one rule).
- **The Anchor** card is good: "Its chain yanks the first thing in line. Put a Drowned in the way. No turn limit. Take your time." (S/60-anchor.png) That fixes critic 1's #6 for bosses.
- **Late and stacked:** right after the Dredger card, a second sheet appears: "New Drowned: Brine beetle". But beetles were already fought in battle 1, so it comes one battle too late, stacked on the boss card (S/26-boss.png sequence).
- **No intro for Wind** in Gale Cliffs battle 1 (S/46-gale1.png). The weather chip just says "WIND On stripes".
- **The boss weather changes every turn with no announcement.** It cycles RAIN, WIND, FROST on The Anchor (S/61-lose*.png text). It's only a header chip swap.
- I couldn't confirm a new-enemy card for region 3 (see the caveat).

### Upgrade and progression
- **The upgrade screen offers 6 cards plus "Keep the core / Choose one"** (S/43-upgrade.png). That's too many choices for a casual player at that moment. I took Long Reach, and then its card text never updated (above).
- **The region map is clear** (S/45-map.png): Lowmere, 1 of 4 regions held, Gale Cliffs = 2 battles, boss The Anchor.
- **Results cards are tight now** (S/25-win.png, S/42-after.png, S/59-g-result.png): stars, one line, "+1 heart healed", sunk/house chips, and a gold "CONTINUE: THE BOSS". Fixed since critic 1.

### Pacing (g)
- **Normal battles:** 85-127 s, each won on turn 2 of 5. That's quick, maybe too quick: with Hint, nothing pushed back.
- **Dredger:** 2 turns, trivially easy. Rime from 2 of 5 pips killed it, and the leftover beetle vanished.
- **Anchor:** 14 HP and no turn limit. Following Hint it took about 10 turns. With the hint loop, damage per turn was mostly 1-2, and the HP bar ticked 14, 13, 13, 12, 11, 10... That is the opposite pacing problem: a long grind after a 2-turn first boss.
- **Losing by passing:** 9 turns. 10 hearts drained at 1-2 per turn.

### Delight (f)
- SAVED! pops over houses (S/56-g-enemy.png).
- "SHORE CLEARED! Every Drowned is sunk. Nice work." with confetti (S/58-g2-end.png).
- The frozen ice block. The heart-preview pulse.
- "THE DREDGER IS DOWN!"
- The Anchor's chain drawn across the board (S/61-lose6.png) is a strong, readable telegraph.
- The water-ringed region 3 board and the frost/snow board look great (S/71-t7.png, S/71-t10.png). This is the "storm carnival" look working.

## Fixed since critic 1, and not fixed

| Critic 1 issue | Now |
|---|---|
| #1 Hint silent or vague when a house is threatened | **Mostly fixed.** Always a concrete step, with "Every house is safe, tap End turn" when nothing is needed. **Still open:** "the glow" is hard to see, and hints don't explain or warn about self-harm. |
| #2 Straight-line rule untaught, faint targets | **Partly fixed.** The coach says "Rime freezes in a straight line, 1-4 tiles. Tap a lit tile." (S/69.png). Target tiles are still thin chevrons on grass. |
| #3 Board clipped, units buried under badges | **Clipping fixed for units, not for pills** (NEXT TURN cut at the right edge). **Badge stacking is not fixed** (S/67-h.png). |
| #4 Heart/house math inconsistent | **Better.** The lose modal says "Hearts lost 10 / Hearts left 0/10 / Drowned sunk 2", which is consistent. |
| #5 Gust/Gust name collision, jargon | **Fixed for weather:** it's now WIND. |
| #6 Boss and new enemies arrive unexplained | **Fixed for bosses** (Dredger and Anchor cards). **New-enemy cards are mistimed** (Brine beetle shown after beetles were fought). There's no Wind intro. |
| #7 Two taps for everything | **Fixed.** Double-tap fires, and moves commit on one tap. |
| #8 "Restart" only restarts the turn | **Fixed:** "Restart turn", with a confirm. |
| #9 Coach contradicts the screen, duplicate preview text | **The coach is correct now** ("Tap Hesper: still free to act", "No hero can do more. End the turn."). **But** there's a second, stale help line under the cards, and the ability-card overlap is new. |
| #10 Wordy flow between battles | **Results fixed.** The upgrade has 6 choices plus a core, which is still heavy. The "READ THE PAGE" detour is now an optional link. |
| Boss "no limit" | Now "no rush", plus "No turn limit. Take your time." in the intro. OK. |

## Top 10 rough edges, ranked by casual pain

1. **The board is too small for thumbs.** At 38-43% of the screen height, tiles are about 47x36 px diamonds (about a 29 px effective target). About 180 px of empty sky sits above and below.
   - **Fix:** fit the camera to the board's bounding box with a small margin. Pull the board up to just under the header, and down to the coach bar.
   - Target ≥ 55% of the height and ≥ 60 px diamonds.
   - Also add a tap-tolerance pass: snap a tap to the nearest *valid* tile within about 20 px when targeting.
2. **The ability card shows two labels on top of each other** in move/hint mode. "GUST/RIME" is drawn over "After this move: ready", which overflows to 4 lines (S/53-g-hint.png, S/65-anc-hint2.png). It appears on almost every hint.
   - **Fix:** one layout. The ability name and icon go on line 1, and a single short status ("Ready after move") goes on line 2. Clamp it to 2 lines.
3. **"The glow" is invisible in a glance.** Hint says "move X to the glow", but the glow is a faint brighter diamond among chevron-lit tiles (S/65-anc-hint2.png).
   - **Fix:** draw a ghost of the hero (a translucent copy) on the destination, plus a thick arrow from the hero. Dim every other lit tile while a hint is showing.
4. **Hints hurt your own heroes without saying so.** Examples: freezing Osric (S/12-hint3.png), parking Osric on a spawn tile, walking Osric into a threat that cost 2 HP (S/67-h.png to S/70-t6.png).
   - **Fix:** always add the cost chip to the hint preview ("Osric takes 2"). Add a reason clause for odd moves ("freezing Osric shields him from the chain").
   - Make the hint bot weight hero HP loss more heavily.
5. **Overlays pile up on one unit:** threat diamond, HP pips, name tag, damage "-2", boss plate and NEXT TURN pill (S/67-h.png, S/08-osricmoved.png, S/11-hint2confirm.png).
   - **Fix:** one overlay per unit at a time.
     - Priority order: threat on the unit > preview delta > name tag.
     - Show HP pips only on the selected unit or on units in the preview.
     - Put NEXT TURN on the tile's floor, not as a floating pill.
     - Keep every pill inside the safe area (the right-edge clip).
6. **Boss pacing swings wildly:** the Dredger dies in 2 turns, while The Anchor (14 HP, no limit) takes about 10 turns of 1-2 damage.
   - **Fix:** tune both bosses to 3-5 turns. Raise the Dredger's HP or add a phase. Cut The Anchor to about 8 HP, or give the "put a Drowned in the way" trick a big payoff (for example, a yanked Drowned hits the Anchor for 3).
7. **New-enemy and weather intros are mistimed or missing.**
   - "New Drowned: Brine beetle" appears on the boss, after beetles were fought in battle 1.
   - Wind gets no card.
   - Boss weather changes every turn silently.
   - **Fix:** show each enemy card the first time that enemy is *on the board*, and never stack two cards. Show a 1-line weather card on first sight ("Wind: units on stripes slide 1 tile at end of turn").
   - When the weather changes mid-battle, flash the chip and add a coach line.
8. **Preview text truncates, contradicts itself or goes stale.**
   - "Hits the anchor for ...".
   - "Touches no one" sits next to "Osric takes 1 · Hesper takes 1" (S/39-bolt-aim.png).
   - Bolt says "range 1-4" after Long Reach lit 6 tiles (S/48-g-wren2.png).
   - **Fix:** icon + number chips (a bolt icon "2", a push arrow, a heart "-1").
     - Label the bottom bar "If you end turn now: ..." so it isn't read as the ability's effect.
     - Read range from the live stats, including upgrades.
9. **Upgrade screen: 6 cards plus a "Keep the core" option** is a menu, not a moment (S/43-upgrade.png).
   - **Fix:** offer 3 cards, each with an icon and a 6-word effect, and a visible "or +2 hearts" card. Put "Keep the core" behind a small link.
10. **Two help lines at once, and odd copy.**
    - The coach bar and "Pick a hero to see what they can do." are both on screen (S/55-g-after.png).
    - The turn slot reads "1 / no rush".
    - "So close!" after a 9-turn pass-out.
    - **Fix:** one help line. Remove the under-card line, or show it only when nothing is selected and the coach is empty.
      - Turn slot: "Turn 3 · Boss" instead of "no rush".
      - Lose header: "So close!" only when the battle was within 1-2 hearts. Otherwise "The shore fell".

## 3 things to keep

1. **The tap flow:**
   - tap a hero, tap a tile (the move commits and the ability auto-arms);
   - tap a target twice to fire;
   - the End turn guard ("N can still act", "If you end now: 1 house hit", "the battle is lost").
   
   This is the biggest single improvement since critic 1. It finally feels like a phone game.
2. **Previews and forecasts that are always right,** plus SAVED!/SHORE CLEARED! payoffs. The End turn subtitle ("Houses safe" / "1 house hit") is still the most useful pixel in the game.
3. **Forgiveness:**
   - Undo, Restart turn (confirmed), and Try again from the same hearts with "No limit".
   - The honest lose summary (hearts lost, hearts left, Drowned sunk), with options to give up or quit.
   - The boss intro cards ("Take your time").

## Vision vs. what I saw (docs/archive/vision-casual.md, read after play)

- **Delivered:**
  - 10 hearts and stars
  - Try again, unlimited
  - region = 1 battle + boss
  - move and act in any order
  - unlimited Undo and Restart turn
  - outcome badges and threat diamonds
  - SAVED!, SUNK!, confetti
  - "So close! Try again"
  - one readable rule per boss, now actually shown
  - plain "Wind" instead of the Gust clash
  - auto-deploy
- **Still short:**
  - **"The board fills the portrait screen"**: it fills 38-43% of the height.
  - **"Icons over sentences" and "ability chips (icon + number)"**: chips are still sentences, they truncate, and they overlap in move mode.
  - **"Hint: the wright, the tile and the target outlined"**: the wright and target are clear, the tile ("the glow") is not.
  - **"A win heals +2, a clean win +3"**: a 2-star win showed "+1 heart healed" from 9/10. That may be the cap, but the card doesn't say "Hearts full" in that case. The 3-star "Hearts full!" did read correctly.
  - **"Typical battle 3-5 turns, 2-4 minutes"**: normal battles end on turn 2 (about 1.5-2 min), and The Anchor runs about 10 turns. Both miss the band, in opposite directions.
  - **"Glow is for things you can act on"**: the hint glow is the thing that most needs glow, and it has the least.
