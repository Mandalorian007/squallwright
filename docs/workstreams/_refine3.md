# Refine wave 3 (D-032): from critic 2

Source: `docs/research/critic2-casual.md` (a cold portrait playthrough of 3df3379). Read it first, then `_refine2.md` for the push rules, which still apply:
- check and build, plus only the e2e specs you touch, via `node scripts/e2e-lock.mjs run -- <spec>`, with your dev server stopped
- screenshots at 390×844
- commit on `ws/<lane>`, run `git merge main` before hand-back, and log in `docs/workstreams/<lane>.md`
- about 75 min
- dev servers run with `NODE_ENV=development`, and the hub is stubbed

## PM decisions

- **Board size is the top priority.** Target: effective tap areas of **at least 56 px** at 390 portrait, and the board using **at least 55% of the height** between the HUD top bar and the coach bar. Nothing may be clipped that the player needs. The isometric look is part of the game's identity, so keep it unless the alternative is clearly better in side-by-side screenshots. Allowed tools:
  - zoom past the width bound and pan automatically to the action (the selected hero and its targets), with a one-finger drag to pan;
  - a camera yaw or tilt that turns the board so its long axis runs vertically;
  - snapping taps to the nearest tile centre within 24 px;
  - shrinking the dead sky.
  Prototype at least 2 of these, screenshot them side by side, pick the best, and log why.
- **One overlay per unit, by priority:** threat, then the preview change, then the name. Health pips show only on the selected or targeted unit. NEXT TURN is drawn on the tile floor, not as a pill.
- **Hints never hurt heroes silently.** Hero damage weighs about as much as a house hit in `hintPlan`, and any cost a hint carries is shown.
- **Bosses last 3–5 turns** for a novice player.
- **Upgrades:** the pick shows **3 cards** plus a **+2 hearts** card. "Keep the core" moves to a small link.
- **One help line at a time.** The boss turn slot reads "Turn 3 · Boss".

## Lanes

| Lane | Port | Owns | Items |
|---|---|---|---|
| **board3** | 5511 | `src/render/index.ts` camera/fit, `src/render/camera*`, `src/scenes/gestures.ts` (pan and tap snap), `tests/e2e/board5,tap4` | #1 (the PM decision above) |
| **overlay3** | 5512 | `src/render/overlays*.ts`, `overlays-dom.ts`, `health*.ts`, `playback.ts` | #5 declutter. #3: a hint ghost (see-through copy of the hero) on the destination tile plus a thick arrow, with the other lit tiles dimmed while a hint shows; read `HintPlan` from the scene through a small hook. Keep pills inside the viewport. |
| **hud3** | 5513 | `src/ui/hud.ts`, `carnival.ts`, `outcome.ts`, `readout.ts`, `src/ui/words.ts` | #2: ability card shows name and icon on line 1, a short status on line 2, max 2 lines. #8: icon-and-number chips, no "…" truncation, a "If you end turn now:" label, range read from live stats (Long Reach). #10: one help line, "Turn 3 · Boss", and "So close!" only for real near misses (otherwise "The Drowned held the shore. Try again?"). |
| **rules3** | 5514 | `src/rules/**`, `src/content/data/*.json` (numbers), `src/game/controller/assist.ts`, `scripts/balance*`, the run upgrade offer in `src/game/run*` | #4: hint weighting and stated costs (return the cost in `HintPlan`; hud3/scene show it). #6: tune boss HP or payoffs so the novice bot finishes every boss in 3–5 turns (check with `node scripts/balance.ts`), and keep novice and casual run win rates at 90% or more. #9: an offer of 3 upgrades plus a +2 hearts option, wired into the run screen (a small edit to the run view). |
| **intro3** | 5515 | `src/ui/intro-card.ts`, its battle hook, the weather chip flash | #7: each enemy card shows the first time that enemy is on the board, which includes battle 1 *after* the tutorial cues finish. Never stack two cards; queue them one per settle. Each weather type gets a one-line first card. Flash the chip and pop a ribbon when the weather changes mid-battle. |

On overlap, add a small hook and log it. The integrator resolves conflicts.
