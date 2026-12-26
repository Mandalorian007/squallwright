# polish9: live-build fixes (stray SUNK!, weather card timing)

- **Stray second SUNK! in the sky.** A Bolt chain that sank two Drowned called SUNK!, SUNK!, COMBO!. With `MAX_CALLOUTS` 2 the
  second SUNK! queued; and a callout whose anchor was taken by the kill's damage number climbed one or two lines over it
  (the shared `SPOTS`), so over a unit near the top of the board it stood far up in the sky, and its fade (gold on the
  dark plate, at part alpha) read as a murky green second word.
  - `render/playback.ts`: one SUNK! per action. A second kill in the same action calls COMBO! (`COMBO ×n` after) in the
    stamp's place, never a second SUNK!.
  - `render/floaters.ts`: callouts place from their own `SLAM_SPOTS`: a line under (over the sinking body) or half a word
    aside first, at most one line up (on time or late). Numbers keep the final5 layout.
  - Tests: `floaters.test.ts` (a two-kill Bolt chain shows SUNK! then COMBO!; a callout never stands over a kill number).
- **Weather card after the first cast.** Not hud8's mid-selection guard (End turn clears the pick, and nothing auto-picks
  at battle start): teach5 held every intro card in the taught battle through the hands-on cues, so the weather's card
  waited until the player had acted. Now `intros.hold(pred)` holds only the Drowned cards there; the weather's card opens
  at the turn's start, before the first tap (final5's input hold), and the "Tap a hero" lesson follows it. The hud8 guard
  stays for later triggers; ≤ 2 cards a turn holds (a held card waits for a later turn). Test in `intro-card.test.ts`.
- **pace7 seed 11 (1.85 s of 1.85 s).** Left alone. The beats are weather 0.40, ribbon hold 0.45, 3 × house hit 0.49,
  heads-up 0.20, walks 0.24 (queue s, ÷ 1.5). The rise since pace7 (house hits were 0.42) is impact7's 70 ms house
  hit-stop, three times; it is the blow's feel, not dead air, and the ribbon hold is already shorter than the sweep.
