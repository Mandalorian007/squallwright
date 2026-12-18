# Critic 5: polish wave 5, final cold check before the owner's playtest

**Setup**
- **Site:** live, https://mandalorian007.github.io/squallwright/. The portrait run was on build `0474848`. By the time of the landscape check, the site served `fb9e021`.
- **Browser:** Playwright Chromium, headed, WebGPU (`--enable-unsafe-webgpu --use-angle=metal`), DPR 2, touch and mobile emulation, a fresh profile per viewport.
- **Hub:** `https://opulent-cat-636.convex.site/**` was routed to a local stub. It got 8 requests and none reached the real hub.
- **How I played:** like a cold player. There was no `?sw=real` and no dev jumps; the live build has no probe anyway. I followed the Hint button and the coach line, tapped CONFIRM, and pressed End turn when Hint said to. On 360×780 I also aimed by hand, with no Hint.
- **Shots:** `docs/research/shots-polish5/critic5/` (JPEG, CSS scale).

## Rating: 8.5 / 10 (critic4: 7.5)

| | |
|---|---|
| Run | Won, 7 of 7 fights |
| Stars | **15 / 21** |
| Heroes down | 0 |
| Hearts | **6 lost** over the run, all healed back. Ended 10/10. |
| Time | About **9.5 min** from Start to the run-won screen, including my screenshot pauses. The first kill came about 15 s after Start. Battle 1 was done at about 2.3 min. |
| Console | **Silent:** no errors, no warnings, no page errors. Critic4 still had the 0-vertex and `[sw:hint]` warnings. |

| Fight | Stars | Hearts lost | Notes |
|---|---|---|---|
| 1. Reedwater battle 1 | 3★ | 0 | Took 2 turns, so the player now sees an enemy turn |
| 2. Dredger | 3★ | 0 | Won on turn 3 |
| 3. Gale Cliffs battle 1 | 1★ | 2 | 2 houses hit while following Hint |
| 4. Anchor | 1★ | 2 | |
| 5. Rime Fens battle 1 | 2★ | 1 | |
| 6. Choir | 2★ | 1 | |
| 7. Maelstrom + Engine | 3★ | 0 | Won on turn 4 |

**Why 8.5:** the five biggest critic4 problems are all fixed on the live build:

- The board fits whole and stays still.
- Battle 1 now shows an enemy turn.
- The upgrade screen speaks plain English.
- The final win goes straight to the run-won celebration.
- The Wind card arrives in fight 1.

Every screen says what to do next, and nothing broke. What keeps it from 9+:

- The one-card-per-turn queue pushes cards late, or drops them. The Squall card never showed.
- A few labels are cryptic or contradict the board.
- Landscape is cramped.

None of this blocks a playtest.

---

## Top 5 new / remaining findings

### 1. P1: The one-card-per-turn rule makes cards late, and the Squall card never showed
- **Viewport:** all.
- **What happened:**
  - **Brine beetle:** battle 1 turn 1 shows the Wind card (after the first Bolt, `04-after-bolt.jpg`). The "NEW DROWNED: Brine beetle" card waits until turn 2 (`15-enemy-5.jpg`), after the player has already killed a beetle.
  - **Rain:** the Dredger's turn 1 pill already reads **RAIN · On stripes** (`19-boss-start.jpg`), but the Boss card takes that turn. The Rain card comes on turn 2 (`20-boss-card-10.jpg`), after rain has already landed once.
  - **Squall (worst):** in the final, turn 2 opens under **SQUALL · 3 marks** with the Engine boss card (`44-final-card-11.jpg`). On turn 3 the weather is Frost (`44-final-preend-27.jpg`), so **the Squall card never appeared at all** this run. Critic4 did see it. The only lightning weather in the game went unexplained.
- **Steps:** play a normal run and watch which turn each NEW card lands on.
- **Likely file:** `src/ui/intro-card.ts` ("at most one per settled state" queue), and the card trigger in `src/scenes/battle.ts`.
- **Suggested fix:**
  - Let a weather card share the turn with a boss card (stack them back to back), or show it on the first settled moment the weather is on the chip.
  - Never drop a queued weather card because the weather moved on. Show it the next time that weather appears, or show it anyway.

### 2. P2 (borderline P1): The red threat badge on a house contradicts the "Houses safe" forecast
- **Viewport:** 360×780.
- **What happened:** battle 1 opened under Frost. A house carries a red "1" threat badge, while END TURN says **"Houses safe"** (`52-360-wren.jpg`; zoom of the same board in the run notes). The forecast seems to count Frost freezing the beetle in water first, which is correct but invisible.
- **Why it matters:** a cold player sees "the Drowned will strike here" and "houses safe" at the same time, right as the coach says "Red badges show where the Drowned will strike, so guard the houses."
- **Likely file:**
  - the threat badge layer in `src/render/overlays.ts` / `overlays-dom.ts`: dim or cross out a badge whose attacker will be frozen or shoved before it acts;
  - or the forecast copy in `src/ui/hud.ts`, for example "Houses safe (Frost stops it)".

### 3. P2: The "NEXT TURN" floor label is cryptic and appears in every fight
- **Viewport:** all.
- **What happened:** a brown "NEXT TURN" label sits on a tile in almost every fight, often near a hero or the boss (`16-t2.jpg` by Wren, `19-boss-start.jpg` over the Dredger, `33-fens1.jpg`, `43-final-start.jpg`). It also stays on screen through the boss-down FX (`29-anchor-c-26.jpg`).
- **Why it matters:** it marks a spawn tile, but nothing says *what* comes next turn. Over the Dredger it reads like "the boss acts next turn".
- **Likely file:** `src/render/overlays.ts:861-875` (spawn mark text).
- **Suggested fix:** "Drowned next turn" or a small beetle icon plus "next turn", and hide it once the fight is won.

### 4. P2: Landscape (844×390) is cramped and the board is cut at the bottom
- **What happened:**
  - The board's front corner and bottom row run off the bottom edge (`61-land-battle.jpg`).
  - The "Osric: aiming Gust" caption is drawn *under* the hearts panel, so it reads "Os… aiming Gust" (`62-land-c-7.jpg`).
  - The MOVE / ✕ buttons at bottom-left touch the screen edge.
  - The END TURN button loses its forecast line ("Houses safe" / "1 house hit") in landscape.
- **Steps:** at 844×390, start a fresh run and pick Osric.
- **Likely file:** the landscape layout in `src/ui/hud.ts` (left action column) and the battle camera fit in `src/scenes/battle.ts` (landscape margins).

### 5. P2: Upgrade screen, "2 TO PICK" copy contradicts itself, and a saved pick leaves no trace
- **The "2 TO PICK" screen** (`39-upgrade3.jpg`): the header says "PICK AN UPGRADE · **2 TO PICK**", the line under it says "**Choose one.**", and the footer says "pick **one** now".
- **After the first TAKE** (`41-upg3-second.jpg`): the header drops to plain "PICK AN UPGRADE" with no "1 more" or "last pick".
- **After "Save it for later"** (`32-after-save.jpg`): the map shows no badge or line saying a pick is banked.
- **A saved pick is not kept:** I saved on an offer that showed Glacier. Glacier was gone from the next offer (now Splinter), so saving cost me the card I wanted.
- **Leftover jargon:** "Bolt jumps a one-tile dry gap", and "Shattered ice hits neighbours for 1" (what shatters ice?).
- **Likely file:** the upgrade scene copy in `src/scenes/run/copy.ts` and `src/scenes/run/view.ts`, and the map header.

## Other new findings

| # | Sev | Finding | Viewport | Shot | Likely file |
|---|---|---|---|---|---|
| 6 | P2 | A Frost weather stripe column is drawn over empty sea off the board's notch in Gale Cliffs battle 1 | 390×844 | `25-gale1.jpg`, `26-gale1-preend-8.jpg` (right of the bottom house) | weather tile marks in `src/fx/storm.ts` / overlays: filter to board tiles |
| 7 | P2 | At turn start the weather banner ("WEATHER · The storm picks its tiles") is still sliding in from the right edge when the NEW card covers the screen, so the banner shows clipped at the right | 390×844 | `15-enemy-2.jpg` | `src/ui/weather-flash.ts` vs intro card timing (critic4 #10, now on a different banner) |
| 8 | P2 | Run-won: confetti still falls over the epilogue text in the first second. The hero portraits slide in over the header hearts row (`10/10` hidden) before they settle. | 390×844 | `46-finalwin-05.jpg` vs `-06` | run-end view in `src/scenes/run/view.ts` |
| 9 | P2 | Hint's first step in battle 1 says "Tap the glow" while about 10 tiles glow in Bolt range and the target is already chosen, with CONFIRM ready. "Tap Confirm" would be truer. On move steps the "glow" is a faint ghost plus arrow that is hard to spot. | 390×844 | `02-hint.jpg`, `07-hint2.jpg` | `src/ui/hint.ts` copy |
| 10 | P2 | Final fight: Osric sat unused for turns 2–4 while Hint said "no hero has a safe hit. Tap End turn" (same as critic4 #21) | 390×844 | `44-final-preend-27.jpg` | hint solver |
| 11 | P2 | Gale battle 1: following Hint exactly still lost 2 houses (1★). The first suggestion read "Kills one. Hits for 2". A Hint-follower gets 1★ with no idea what to do better. | 390×844 | `26-gale1-preend-8.jpg`, `27-gale1-result.jpg` | hint solver (does not plan for the enemy turn) |
| 12 | P2 | Beetles standing among Frost stripe columns are hard to see (white bars cover them) | 360×780 | `52-360-wren.jpg` (top-left beetle) | stripe render alpha |
| 13 | P2 | Turn label is "Turn 1 · Boss" for bosses but just "Turn 1" in the final. Small inconsistency. | 390×844 | `43-final-start.jpg` | `src/ui/hud.ts` |

## Critic4 findings: status on the live build

| Critic4 # | Finding | Status |
|---|---|---|
| 1 | Board clipped left, dead sky above | **Fixed (portrait).** Every board fit whole at 390×844 and 360×780, centered, with no clipping (`01`, `19`, `28`, `36`, `43`). Landscape still clips the bottom (new #4). |
| 2 | Wind card a fight late | **Fixed.** It shows in battle 1 turn 1, after the first action (`04-after-bolt.jpg`). The queue now delays other cards (new #1). |
| 3 | Battle 1 never shows an enemy turn | **Fixed.** Battle 1 took 2 turns in both portrait and landscape. The "HEADS UP · The Drowned pick their targets" banner plays (`15-enemy-1.jpg`). |
| 4 | Overlay pile-up | **Mostly fixed.** The final's 12 "!" diamonds are now a hatched orange zone (`43-final-start.jpg`). Tags and badges overlap less (`34-fens1-c-4.jpg`, `37-choir-c-16.jpg`). The "NEXT TURN" label is still extra clutter (new #3). |
| 5 | Camera pans on hero select | **Fixed.** The board corner stayed in the same pixel place across select, move and ability in every fight I checked (`01` → `05` → `09` → `13`). |
| 6 | Upgrade jargon ("core") | **Fixed.** "PICK AN UPGRADE · Choose one. It lasts for the rest of the run.", one card per hero, "Wren keeps Long reach for the rest of the run.", "Save it for later" (`22`, `23`). The 2-pick wording is still off (new #5). |
| 7 | Final win shows the old in-battle modal | **Fixed.** Win → "YOU BROKE THE ENGINE!" banner → SUNK/SAVED → the run-won screen after about 2.5 s (`46-finalwin-01` → `-06`). |
| 8 | SAVED!/SUNK! stamps jumble | **Mostly fixed.** They are now offset (`20-boss-c-21.jpg`) and touch only slightly (`29-anchor-c-26.jpg`). |
| 9 | Squall pill wraps to 3 lines | **Fixed.** It reads "SQUALL · 3 marks" on one line (`44-final-card-11.jpg`). |
| 10 | Card vs NEXT TURN banner | **Still present** in a new form: the weather banner is clipped under the card (new #7). |
| 11 | Run-end: confetti over text, late stats, 6+1 stars, header | **Mostly fixed.** The header reads "THE LOWMERE · RUN WON". Stars wrap 4+3. The stats grid is 3+2, and Link Discord is present. Confetti still covers the text for about 1 s (new #8). |
| 12 | Results: CONTINUE right-aligned, cryptic pips | **Fixed.** CONTINUE is full width and centered, and the header is "★ 3 ♥♥… 10/10" (`18-b1-result.jpg`). |
| 13 | Title top third empty, heads cut | **Fixed.** The title sits high, and the heroes stand clear below the buttons (`00-title.jpg`). |
| 14 | Map weather counts unexplained | **Fixed.** It shows weather chips plus "Mostly Wind, with some Rain and Frost." (`24-map.jpg`). |
| 15 | Intro card over coach line | **Fixed.** I saw no overlap. |
| 16 | Spent heroes as grey discs | **Fixed / improved.** Spent heroes keep their model with a ✓ badge (`11-after-gust.jpg`). |
| 17 | Dredger small | Not re-judged closely. It reads OK, with a purple aura and HP tag (`19-boss-start.jpg`). |
| 18 | "No effect" target still confirmable | Not hit this run. |
| 19 | "Try the glowing tile" singular | Not hit this run. |
| 20 | End-turn confirm right after Hint's "Tap End turn" | **Not seen.** End turn went straight through every time Hint said so. |
| 21 | "Nothing can stop that hit" while heroes are idle | **Still present** (new #10). |

## Card timing, celebration, upgrade, board fit (the asked-for checks)

- **One card per turn:** holds. Two cards never stacked back to back; each waited for its own "Got it", and the hint flow carried on cleanly after it. The cost is lateness: Brine beetle and Rain each came a turn late, and Squall never showed (top #1).
- **Final win → run-won:** works and feels earned. The flow is "YOU BROKE THE ENGINE! The storm is over." over the board, then the run-won screen with portraits, epilogue, ★15/21 and per-fight stars, then BACK TO TITLE / READ THE LAST PAGE / NEW RUN. The last page (the Engine's founding order) is a nice payoff (`47-last-page.jpg`).
- **Upgrade wording:** plain and clear for a single pick. The 2-pick screen needs a copy pass (top #5).
- **Board fit:** the whole board is visible and the camera is still in portrait at 390 and 360. Landscape clips the bottom (top #4).

## What a cold player feels

- **First minute:** title → START → board with "Tap a hero to pick them." Hint shows the Bolt with a "Saves house" chip and CONFIRM, the first beetle sinks with a big SUNK!, and the Wind card explains the stripes right then. Clear and quick.
- **Mid-run:** the loop of Hint, Confirm and End turn carries you, but a Hint-follower gets 1–2★ on Gale and Fens without learning why. The result screen says "Keep every house safe for three", but not how.
- **Jank:** none. No swallowed taps and no console noise. FX were readable at 1× enemy speed.
- **Biggest "huh?" moments:**
  - the "NEXT TURN" floor label;
  - a red badge on a house while END TURN says "Houses safe";
  - Squall lightning arriving with no card.
