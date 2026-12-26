# board6: board and HUD agree, spawn label, landscape room, frost stripes (polish5)

Inputs: docs/research/critic5-polish5.md findings 2, 3 and 4, plus the Frost stripe note. Port 5553.

## Done
- **#2 Red badge vs "Houses safe"** (millrace seed 23, 360×780). The forecast was right: Frost freezes
  the beetle before it strikes. `stoppedUnits()` / `HitDiff.stopped()` (src/render/hit-diff.ts)
  list the Drowned whose intent the end-turn forecast cancels: `frozen` means attackSkipped,
  `gone` means it died or fell first. Overlays dim a stopped intent like a vanishing one. Its house
  gets a pale-blue ❄ (or ✕) "stopped" badge instead of the red count. aria-label: "Attack stopped:
  frozen before it strikes". Tests: hit-diff.test.ts "stopped intents".
- **#3 Spawn label**: "NEXT TURN" now reads "DROWNED / next turn" (aria "Drowned rise here next
  turn"). It already skips tiles that hold a unit. Spawn marks are cleared on battleWon or
  battleLost (playback) and on a won or lost sync (model), so they don't sit under the boss-down
  FX. Font cut to fit the tile (the e2e overflow watchdog flagged it at the first size).
- **#4 Landscape 844×390**:
  - END TURN shows its forecast sub-line whenever the readout line carries the forecast
    (`fcInLine()`, which covers portrait and short landscape). It now says "Houses safe" / "1 house hit".
  - Bottom blocks get 10px off the screen edge when there's no bottom inset (layout.ts
    BOTTOM_M). Move and ✕ moved from bottom 386 to 380.
  - The ability column grew from 216 to 240 (ABIL_MIN), which pulls the weather card and hearts up
    so the "Osric: aiming Gust" caption no longer crowds the hearts.
  - The camera fit holds 8px off the bottom edge.
- **Frost stripes**: no stripes over chasm or sea tiles. On a tile holding a unit, the hatch drops
  to 22% and the flake is skipped, so beetles read through the stripe.

## Gaps
- The near corner's **cliff** still runs off the bottom at 844×390; the top-face corner is on
  screen. The camera's own fit (BoardCamera.fit) ignores a taller skirt in fitFrame. I tried a
  skirt of 1.0 and reverted it. A bigger bottom margin costs board size: board5 asserts tile width
  >= 71 at 844×390, and LAND_BOTTOM 12 measured 70.97. A fix needs the PM to choose between a
  smaller board and cropping the cliff.

## Gate
pnpm check (1066 unit tests) and pnpm build pass. e2e battle, units4, hud-bounds, hud5, board5,
aim5, glyph9, boss-turn and board: 83 passed.

Shots: docs/research/shots-polish5/board6/ before-*/after-* for frost-stopped (millrace 23),
gale-frost (needles 16), light-frost (the-light 3) and millrace 1 at 390×844, 360×780 and
844×390, plus land-{idle,picked,aiming,hint}.
