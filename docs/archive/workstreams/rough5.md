# rough5: board fit, no pick pan, the final under 4 turns, the Maelstrom hint (polish wave 5)

Lane files: `src/render/index.ts` (camera fit and follow), `src/content/data/units.json`
(Maelstrom), `src/content/data/maps/drowned-bay/the-eye.json`, `src/game/controller/assist.ts`
(+ `assist.rough5.test.ts`), e2e `board5`, `tap4` and `edge-hint`. `src/render/camera.ts` was
read but not changed.

## What landed

- **The whole board fits in phone portrait (critic4's clipped boards).** The board3/frame4 crop
  is gone (`PORTRAIT_CROP_KEEP`, `PORTRAIT_TILE`, `PORTRAIT_TILE_MIN`, `MUST_MARGIN` and the
  `mustSpan` tile sizing are removed). That crop let the side tips of the 8×8 diamond run off
  screen so the tiles could be 50-56 px, and a cold player read it as a cut-off board. Now every
  orientation fits the full board into the free rect between the top HUD and the coach line:
  - Tile widths: 43.5 px at 360, 47.3 at 390, 52.3 at 430, 72.9 at 844×390 (landscape is unchanged).
  - The side margins are 8-9 px.
  - The pitch turns the spare height into taller tiles, up to the portrait pitch cap.
  - The tiles go under 50 px only at 360 and 390, because an 8-wide board can't fit those widths
    at 50 px.
  - `newBoard()` keeps the "re-home on a new map" behaviour that `mustSpan` used to provide.
- **No pan on a hero pick.** `REACH_KEEP = 0` means a pick only slides the board for a move tile
  more than half off screen. Now that the whole board fits, no tile is ever off screen, so a pick
  never pans at any size.
- **The final runs under 4 turns.**
  - The Maelstrom drops from 8 HP to 6.
  - The-eye spawns from turn 1 (`spawnSchedule [1,1]`; spawnCap stays 1). There is a Drowned on
    the board during the eye phase, so the fight keeps its threat, and the "teaches" text now
    says turn 1.
  - The rules.md table and the DECISIONS D-026 (c) note are updated.
- **The Hint values feeding the Maelstrom.** `MAELSTROM_WORTH = 2` applies per Drowned eaten,
  where other boss rules get `RULE_WORTH = 1`. A Gust that pushes a Drowned into the ring is now
  worth about 3.8, ahead of chipping the eye with Bolt or Rime (2.4) or a plain kill (2.2).
  `assist.rough5.test.ts` builds the final with a beetle one tile outside the ring. The Hint
  names "Osric walks to (2,0), Gust (2,1)" with `rule: 'maelstrom'`, and the coming turn eats
  the beetle.

## Numbers (200 seeds; files in the lane scratch)

| | before | after |
|---|---|---|
| the-eye, hint-only bot: mean turns | 4.6 (median 4, max 12) | **3.6** (median 4, max 10) |
| the-eye boss length: strong / novice / casual / clueless | 3.8 / 4.1 / 4.2 / 4.4 | 3.4 / 3.6 / **3.8** / 3.8 |
| the-eye wins: strong / novice / casual / clueless | 100 / 98 / 95 / 81 | 100 / 99 / 96 / 81 |
| full run, real route: strong / novice / casual / clueless | 100 / 99 / 92 / 74 | 100 / 99 / 95 / 75 |
| pick pan at 360 (millrace Hesper; the-eye Osric) | 40.4 px; 17 px | 0 (whole board on screen) |

Sweeps tried before choosing the change:
- Maelstrom 7 HP alone: no change (4.6).
- Engine 5 HP: 4.3.
- Maelstrom 6 HP alone: 3.1, but the eye phase had no Drowned at all and it felt trivial.
- The spawn change with the eye at 7 or 8 HP: 4.4.

Casual full-run wins rose by 3 points, which is at the edge of the ±3 limit.

## How to see it

- `?scene=maps&map=sea-wall&hand=1&seed=1` at 360×780, 390×844 or 430×932. Every tile is inside
  the screen and clear of the HUD, centred left and right. Pick any hero and the board does not
  move.
- `?scene=maps&map=the-eye&hand=1&seed=1`: a Drowned surfaces on turn 1 and the eye has 6 HP.

## Verified

- A Playwright sweep covered all 19 maps × {360×780, 390×844, 430×932, 844×390}, sampling every
  tile's centre and its four 0.45-tile edge points. None are off screen and none are under an
  interactive HUD element. I looked at screenshots of sea-wall (Gale Cliffs 1), the-eye and
  reed-maze at 390 and 844×390, with the coach card dismissed.
- Board margins at 390: 153 px above the tiles' top samples and 499 px for the bottom samples,
  with the coach line at about 597. In other words, about 95 px of empty space sits above the
  board and about 100 px below it, so the board is centred vertically to within about 10 px.
- `pnpm check`: typecheck, lint, boundaries and public all pass. 1028/1030 unit tests passed.
  The 2 that failed (`property.test` 500 walks, `bot.test` prefers-kills) were 30 s timeouts
  while the load average was 21 from parallel lanes and my sweeps. Both pass when rerun alone.
- `pnpm build` passes, including check-dist.
- E2E, run through e2e-lock with my dev server stopped: board5 + tap4 + edge-hint 32/32 pass, and
  aim5 8/8 passes.
- Pick pans, measured with Playwright on 12 maps × 3 heroes: 0.0 px at 360×780 and at 390×844.
  Critic4's Osric pan at 390 is gone.

## Assumed / open

- **The board still leaves about 95 px of empty sky above it at 390 portrait.** Filling that
  height needs a steeper pitch than the 68° cap, where the wrights start to read as discs. I left
  the cap alone.
- **NEXT TURN labels:** the fit uses the board box's HEAD headroom over the far tile. I did not
  check every label separately.
- **The Maelstrom push is still rarely offered in real play.** The hint-only bot saw 0 push
  chances on the-eye: Drowned surface far from the ring, and the eye flips on turn 2. The scorer
  now ranks the push first whenever one exists. Making it come up more often would be a spawn
  zone or content change.
- **The unit test's board was already hinted correctly before the weight change.** The
  push-in was 2.8 against 2.4. The new weight widens the margin; it does not fix a case that was
  wrong before.
- The portrait floors in board5 and tap4 are now 43/40 at 360, 47/43.5 at 390 and 52/48 at 430.
  The 50 px tap target no longer holds at 360 or 390. Tap snap (NEAREST_PX 44) still applies.

## Requests

- PM/design: say whether the 47 px portrait tiles at 390 (43.5 at 360) are acceptable as the
  price of a never-clipped board.
