# Critic pass: a cold casual player on a phone

- **Build:** live https://mandalorian007.github.io/squallwright/ (v0.0.1+eb635a3)
- **Date:** 2026-12-18
- **Device:**
  - Playwright Chromium with WebGPU, 390x844, touch only, fresh profile.
  - The Stormwatch hub was stubbed locally, and no request reached it.
- **Played:**
  - title and How to play
  - Reedwater battle 1 (won, 3 stars) and the Reedwater boss (won, 2 stars)
  - the charge-core pick and the region map
  - Gale Cliffs battle 1: lost on purpose by passing every turn, then Try again, then played to turn 3 at 10/10
  - Hint, Undo, Restart and the lose modal
- **Screenshots:** all in `/private/tmp/claude-501/s/891306163803/scratchpad/critic-casual/`. Below I name them by file only, as `S/<file>`, where `S` is that folder.

I read `docs/archive/vision-casual.md` only after playing. The comparison is at the end.

## Verdict in one paragraph

The core is fun. My first Bolt into the water killed two beetles at once, and "SUNK!" went up. It was a genuine "oh, nice" moment. The previews ("After this bolt: houses hit 1 -> 0", "Breaks the dredger: battle won") make me feel clever instead of lost. And Try again takes the fear out of losing.

What lets a first-timer down is help that goes quiet or vague at the worst moment:
- Hint says "No hint right now" while a house is about to be hit.
- A targeting rule ("not in a line") is never taught.
- Several things show up unexplained: spawn markers, new enemy types, the boss.
- The boss board is clipped at the phone's edges.

Would I play another battle? Yes. Would I understand why I lost a house? Often not.

## First 15 seconds (S/01-title.png, S/02-howto.png)

- The title is clean: a big gold START and a one-line premise ("every house that's hit costs a heart"). I knew what to press.
- The top ~45% of the screen is empty sky. The diorama is the prettiest thing in the game, and it sits behind the buttons.
- "How to play" is a tiny link in the bottom-left. "Daily Squall" and "Link Discord" are bigger than it and compete with START. A first-timer doesn't know what a Daily Squall is.
- How to play has six icon rows. They are readable but text-heavy. It says "push, zap, freeze" and names Wren, Osric and Hesper before I've met them. In battle the abilities are called Bolt, Gust and Rime, so I had to remap the words.
- After START I landed straight in a battle. There was no "this is your first fight" framing, but the coach bar carried me. That was good enough, and fast.

## Moments of confusion

1. **Orange squares with a crescent/bread icon** on empty tiles (S/03-start.png, S/53-gale1.png). I had no idea what they were. A beetle appeared there next turn, so they are spawn points. They have no label and no tooltip.
2. **Red diamond "1" badges on empty tiles** (S/04-wren.png). I read them as "enemy here", but they are attack targets. "Threat" is never named in play.
3. **Preview chips collide and repeat** (S/06-bolt-aim.png). "Kills" and "Saves house" overlap each other, and the description reads "Kills the beetle · kills the beetle".
4. **"GUST" means two things** (S/12-gust-aim.png, S/64-g-osric.png). Osric's ability is GUST, and the weather chip at the top also says GUST "On striped tiles". When I was aiming Osric I didn't know whether the weather was mine.
5. **The coach contradicts the hero cards** (S/13-gust-after.png). It said "Tap Wren or Hesper: both can still act" while Wren's card showed a done checkmark.
6. **Hint gives up when I need it most** (S/27-boss-hint2.png):
   - On the boss, after one step, Hint said "No hint right now. Try End turn." A house was threatened, and I lost a heart (S/35-boss-hit-b.png).
   - It said the same on Gale Cliffs with Osric still free (S/64-g-osric.png). That time it was harmless.
7. **Hints are vague** (S/25-boss-hint.png, S/42-hint.png, S/54-hint.png):
   - "Wren bolts the water": which water?
   - "Osric gusts that way": which way?
   - The target tile pulses, but in a still frame I couldn't pick it out (S/pulse1-4.png).
   - "Hesper freezes the shellback" (S/70-g-t3b.png) is concrete, but "shellback" is an enemy name I was never told.
8. **"Can't reach: not in a line"** (S/29-rime-boss.png, S/30-rime-tile.png, S/46-aim.png). Rime and Bolt only fire in straight lines, which nothing taught me. The marked tiles are faint chevrons on grass, and I tapped the obvious enemy three times before I got it.
9. **"Rime: No Drowned in reach, walk first"** (S/14-hesper.png). It is helpful, but it's the first time I learned that "the Drowned" means the enemies.
10. **The boss shows up with no intro** (S/24-after-continue.png). There's no "this is the Dredger, here is its one rule". The turn counter reads "1 / no limit", which made me think something had broken.
11. **Restart is really "restart turn"** (S/56-restart.png, S/56b-restart-confirm.png). The button says Restart. Only the confirm text reveals that it rewinds the turn, not the battle.
12. **The heart math doesn't add up** (S/58-lose-t1..t4.png, S/58-lose-t4.png):
    - The title says each house hit costs a heart, yet hearts dropped 3 in one enemy phase, and one house badge showed "4".
    - The lose modal says "The Drowned got 3 houses on turn 4", while its own stats say "Houses hit 10" and "Damage taken 0".
13. **The Gale Cliffs description promises chasms** ("push the Drowned over the edge") (S/53-gale1.png). I couldn't see any chasm tile. A new white round enemy also appeared with no explanation.
14. **The charge core** (S/49-bosswin-b.png, S/51-core.png):
    - The results said "Next: spend your charge core", but the button said "READ THE PAGE". That led to a dense lore text wall (S/50-page.png), and only then to the pick.
    - The pick cards are text only, with no icons, and use the word "chains".
    - The header says "an upgrade or hearts", but no hearts option was shown.

## Fun and feel

- **Best moment:** the Bolt-water chain kill, with "SUNK!" and the beetles dropping (S/07-bolt-mid.png, S/08-bolt-after.png). This is the hook. Show it in the first 30 seconds of every first session.
- **The second-best moment:**
  - The boss finisher preview, "Breaks the dredger: battle won" (S/47-aim2.png), then confetti. Knowing that the tap will win before I tap it is a great feeling.
  - The frozen Dredger rendered as an ice block (S/41-hint.png) is a lovely readable state.
- **Turn rhythm:**
  - The "THE DROWNED MOVE" and "YOUR TURN" banners give a nice beat (S/18-enemy-a.png).
  - The End turn button's live subtitle ("Houses safe", "1 house hit") is the single most useful piece of UI in the game. I checked it every turn.
- **Two taps for everything:**
  - Select hero, then ability, then tile, then CONFIRM. Moves and End turn need confirming too.
  - Safety is good, but on a phone it feels slow. CONFIRM also takes the MOVE button's slot, so the button I just used changes meaning under my thumb (S/26-boss-aim.png, S/66-g-gust.png).
- **Losing:**
  - It was kind: "So close!", Try again, the same starting hearts, no limit. I didn't feel punished.
  - But by turn 4 of a pass-every-turn game there were ~7 enemies (S/58-lose-t3.png). A casual player who is merely bad, not passive, could feel swamped.
- **Undo** is instant and step by step (S/31-undo.png). It made me willing to experiment. Keep it.

## Visual issues

- **The boss board is clipped at the screen edges** (S/24-after-continue.png, S/40-freeze-aim.png):
  - Osric is half off-screen.
  - A spawn marker is cut off.
  - A "Saves house" chip is cut off at the left edge.
- **Badges and labels stack on units** (S/24-after-continue.png, S/28-hesper-rime.png, S/66-g-gust.png):
  - A beetle was hidden under its HP pips plus a threat diamond.
  - The HESPER/OSRIC name tag is covered by a preview chip.
- **Targeting overlay is low contrast.** Reachable tiles are thin yellow chevron corners on bright green (S/67-g-hint.png). They are fine up close and invisible at a glance.
- **Hint highlight is too subtle.** The pulse doesn't survive a glance (S/pulse1-4.png).
- **Results screens are sparse and repetitive** (S/23-win-b.png, S/49-bosswin-b.png):
  - large empty areas
  - "Three stars" said twice
  - "+1 hearts" (grammar), shown while I was already at 10/10
  - confetti drawn over the Continue button
- **Ability chip is a sentence, not an icon.** "Hits the beetle for 2 · pushes the beetle up-right · pushe..." is truncated (S/66-g-gust.png).
- **Wasted space on the title** (S/01-title.png): there is a lot of empty sky above the logo.
- What works:
  - the diorama style, the bright houses, the hero colours and the weather stripes
  - the ice-block freeze
  - the threat diamonds with numbers

## Top 10 rough edges, ranked by casual pain

1. **Hint goes silent or vague exactly when a house is in danger.** It said "No hint right now. Try End turn" while a house was about to be hit (S/27-boss-hint2.png), and its tips are vague ("bolts the water", "gusts that way").
   - **Fix:**
     - Whenever any threat is open, Hint must return a full concrete step.
     - Draw a solid ghost of the exact result: a hero outline on the move tile, a thick arrow to the target, and the preview chip.
     - If truly nothing helps, say why ("Nothing can stop that hit; End turn").
2. **The straight-line targeting rule is never taught, and targetable tiles are faint** (S/29-rime-boss.png, S/46-aim.png).
   - **Fix:**
     - Add one coach line the first time an ability is selected: "Bolt fires in a straight line, 1-4 tiles."
     - Fill valid tiles with a solid tinted wash in the hero's colour, not corner chevrons.
     - When you tap an invalid enemy, flash the nearest tile that would work.
3. **Board clipped and units buried under badges on phone** (S/24-after-continue.png, S/40-freeze-aim.png).
   - **Fix:**
     - Fit the board camera to the board's actual extents plus a margin for chips.
     - Cap stacked overlays at one per unit: show HP pips only on selection or hover, and lift threat diamonds off the unit.
     - Keep preview chips inside the safe area.
4. **Heart and house math is inconsistent.** The rule is "each house hit = 1 heart", but I lost 3 hearts per phase, saw a "4" badge on a house, and the lose modal read "Houses hit 10 / Damage 0" (S/58-lose-t4.png).
   - **Fix:**
     - Make one rule and say it everywhere. If damage to a house is N hearts, the title and How to play must say so, and the house badge should show hearts.
     - Make the lose summary count the same thing the top bar counted.
5. **Names collide, and jargon leaks:**
   - Gust is both an ability and a weather card.
   - How to play says push, zap and freeze, but the game says Gust, Bolt and Rime.
   - "the Drowned", "shellback", "chains" and "charge core" are never introduced.
   - **Fix:**
     - Rename the weather card or the ability.
     - Use the same words in How to play and in battle ("Bolt (zap)").
     - Introduce each enemy name with a one-line card the first time it appears.
6. **Spawn markers, new enemies, the boss and terrain arrive unexplained** (S/03-start.png, S/24-after-continue.png, S/53-gale1.png). There is no boss intro, the turn counter says "no limit", and the chasm promise isn't visible.
   - **Fix:**
     - Show a 2-second intro card for the boss ("The Dredger: freeze it, then bolt it") and for each new enemy type.
     - Label spawn tiles "Arrives next turn".
     - Show chasm tiles clearly, or drop the chasm line.
     - Show "Boss: no turn limit" in words.
7. **Every action takes two taps, and CONFIRM takes the MOVE slot** (S/26-boss-aim.png, S/66-g-gust.png).
   - **Fix:**
     - Tapping the same target twice confirms (preview on the first tap, commit on the second).
     - Never repurpose the MOVE button. Put CONFIRM where the tapped target is, or in a fixed slot.
     - With Undo unlimited, consider letting moves commit on one tap.
8. **"Restart" only restarts the turn** (S/56-restart.png).
   - **Fix:** label it "Redo turn" or "Restart turn" on the button itself. Reserve "Restart" for restarting the battle from the pause menu.
9. **The coach bar contradicts the screen, and preview text duplicates.** The coach said "Wren or Hesper can still act" while Wren showed done (S/13-gust-after.png), and the preview read "kills the beetle · kills the beetle" (S/06-bolt-aim.png).
   - **Fix:**
     - Derive the coach text from the same "can act" state as the hero checkmarks.
     - Remove duplicate effect clauses.
     - Lay out outcome chips so they never overlap. Stack them, or merge them into one chip.
10. **The flow between battles is wordy and mismatched** (S/49-bosswin-b.png, S/50-page.png, S/51-core.png). Results are sparse and repeat themselves, "+1 hearts" shows at full hearts, "Next: spend your charge core" sits next to a READ THE PAGE button, the lore page is a text wall, the upgrade cards have no icons, and the promised "or hearts" option is missing.
    - **Fix:**
      - Make the results one tight card: stars, the hearts change ("Hearts full" when capped), and one gold button whose label matches the next screen.
      - Make lore optional (a small "Read" link).
      - Give each upgrade an icon and a 6-word effect, and show the hearts option.

## 3 great things that must be kept

1. **Outcome previews that are always right.** "After this bolt: houses hit 1 -> 0", "Breaks the dredger: battle won", and the End turn subtitle ("Houses safe", "1 house hit"). This is Into the Breach's soul made readable for a casual player.
2. **The Bolt-into-water chain kill with "SUNK!"** It is the most satisfying, most teachable moment in the game. Lead with it.
3. **Forgiveness:** step-by-step Undo, unlimited Try again from the same hearts, and the warm "So close!" modal. I was never afraid to try things.

## Vision vs. what I saw (docs/archive/vision-casual.md, read after play)

**Delivered:**
- 10 hearts
- stars (1-3)
- Try again from that battle's start, unlimited
- region = 1 battle + boss
- move and act in any order
- unlimited Undo, plus Restart turn
- outcome badges
- threat diamonds with numbers
- the "SUNK!" callout
- the turn ribbon
- confetti
- "So close! Try again"
- the bright diorama with loud hero colours

**Short of the vision:**
- **Hint.** The vision says it outlines "the wright, the tile and the target". I saw text plus a faint pulse, and sometimes no hint at all.
- **"Boss: one readable rule each".** The rule is never shown to the player.
- **"Icons over sentences" and ability chips with "icon + number".** The chips and upgrade cards are sentences, and they truncate.
- **"The board fills the portrait screen".** It fills it too far on the boss map and gets clipped.
- **"Jargon replaced with plain words".** "Charge core", "chains" and the Gust/Gust collision remain.
- **"A win heals +2, a clean win +3".** The results showed "+1 hearts" at a 10/10 cap, which reads as wrong even if it's capped.
- **"Hearts" as the single currency.** The per-house damage numbers and the lose-modal stats break the promise that "each house hit costs a heart".
- **Not seen:**
  - "SAVED!" over spared houses
  - a ready glow I could clearly notice on wrights that can still act
