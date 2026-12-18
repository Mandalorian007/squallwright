# final5 (polish wave 5): floater pile-up, intro card timing

Branch `ws/final5`. Shots: `docs/research/shots-polish5/final5/`.

## Log

- **Floater pile-up on a boss kill** (`src/render/floaters.ts`). On the Dredger's death, SUNK!, SAVED!, BUMP!, -1 and COMBO! no longer land on each other.
  - Timing: pops whose anchors are within 2.5 tiles of each other start at least `POP_STAGGER` (0.12 s) apart. This holds when they are queued, and again when one that waited for room is placed.
  - Space: each pop has a box sized from its word and font (`popBox`). On its first frame it takes the first clear spot over its unit: right over it, half a word aside, or up to two rows up.
  - The check counts the climb that the older pops still have to make (`riseAt`), so a fresh pop never sits where an older one is rising to.
  - If no near spot is clear, the pop waits, up to 0.45 s. After that it takes the nearest clear spot further out (at most 130 px above the anchor), or the least-covered one.
  - Boxes are clamped inside the layer: off the HUD (the top 110 px) and off the sides.
  - Tests are in `floaters.test.ts`. They replay a Gust kill burst (8 pops in 0.9 s) and check two things: no two visible pops share pixels on any frame, and the starts are spaced by at least the stagger.
  - Shots: `gust-kill-before.png` / `gust-kill-after.png`, and `bolt-kill-before.png` / `bolt-kill-after.png`. Each is 12 frames at about 60 ms apart, 390×844.
- **Intro card after the first tap** (`src/scenes/battle.ts`, `src/ui/intro-card.ts`).
  - While a turn's card is due but still waiting out the 0.9 s "Your turn" sweep, game input is locked (`introPending()` uses `intros.wouldShow(state)`). The Hint button waits silently for the card.
  - So a card always opens before the player can act, never in answer to the first tap. The Hint glow and coach come only after "Got it".
  - Test: `wouldShow` cases in `intro-card.test.ts`.
  - Browser check on mill-dam: Hint plus a unit tap at 0.6 s did nothing, the card opened at about 1.0 s, and Hint worked after "Got it". Shots: `intro-card-first-tap.png`, `intro-hint-after-card.png`.
- **critic5 #1 (P1): cards late or never** (`intro-card.ts`, `PER_TURN = 2`).
  - A player turn may open two cards, back to back. The second follows the first one's "Got it", ranked boss, then the weather on the chip, then Drowned. A third waits a turn.
  - So the Dredger is followed by Rain/Wind on turn 1, and the Engine by Squall on its turn. The Squall card can no longer be lost to a weather change.
  - A queued weather card that ends unshown stays due for its next appearance (unchanged).
  - The "Now: X" ribbon is dropped when the weather's own card follows the boss's.
  - This reverses teach5's strict one-card-per-turn rule (harden5 #2), and it is capped at two so it never becomes a wall of cards.
  - `intro-campaign.test.ts` now asserts: at most `PER_TURN` cards a turn, and the weather on the chip at the start of a turn gets its card that turn. With `PER_TURN = 1` it fails on mill-dam T1 and the-eye T1.
  - Shot: `intro-second-card-same-turn.png`.

## Gaps

- The taught battle (millrace) still holds its cards through the hands-on cues, by teach5's design. Its turn-1 cards open after the first act, not at turn start.
- In a very crowded burst, a late pop can land about 100 to 150 px from its unit; it does not overlap anything. Stamps stay over the board, under the HUD.
- The rise (the Web Animation on the inner span) is not visible in happy-dom, so the unit test checks the base boxes. The rise clearance was checked by eye in the browser sheets.
