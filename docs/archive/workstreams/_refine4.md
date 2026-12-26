# Refine wave 4 (D-032): from critic 3

Source: `docs/research/critic3-casual.md`, a full cold run of 5c4af2f, rated 7/10. Read it first. The push rules in `_refine2.md` still apply:
- gate: check and build, plus only the e2e specs you touch, run through e2e-lock with your dev server stopped
- dev servers run with NODE_ENV=development, and the hub stays stubbed
- screenshots at 390×844
- `git merge main` before hand-back
- log your work in `docs/workstreams/<lane>.md`
- budget about 75 min

## PM decisions
- **Hint never says "End turn" while any hero who hasn't acted can deal damage or reduce harm.** A damage-only step (hitting a Drowned or the boss) is always better than "nothing to do".
- **A hint is a plan.** After step 1 is taken, the next Hint tap (or the auto-coach line) gives step 2 of the same plan, unless the board changed in a way that makes the plan worse.
- **Hint text comes from the same preview that draws the board chips.** It never claims something the chips don't show.
- **Boss mechanics:** the scorer rewards a boss's own rule (Dredger: bolt the water; Maelstrom: push Drowned in; and so on). The hint names it ("…Bolt the water by the Dredger: it zaps him").
- **Camera:** keep it still during the player's turn. Pan only if the chosen action's tiles would be off screen. Never re-centre on every pick.
- **Board fit:** nothing the player must see may be clipped: a house, a Drowned, a move tile or a NEXT TURN label. If 56 px tiles plus labels don't fit at 360 wide, use the largest tile size that does (floor 50 px). Tap snap covers the rest.

## Lanes
| Lane | Port | Owns | Items |
|---|---|---|---|
| **hint4** | 5521 | `src/game/controller/assist.ts` (+tests), `src/ui/hint.ts`, the hint hook in `src/scenes/battle.ts`, `scripts/balance-hint-bot.ts` | #1, #2, #4, #5. Measure with the hint-only bot before and after: report "End turn while damage was available" count, win %, and mean turns per boss. |
| **frame4** | 5522 | `src/render/index.ts` camera/follow, `camera.ts`, `overlays*.ts` target fill, `tests/e2e/board5,tap4,aim5,edge-hint` | #6 clipping (Choir and final boards at 390 and 360, NEXT TURN on screen), #7 calm camera, #9 solid target-tile fill in the hero colour. |
| **polish4** | 5523 | `src/ui/intro-card.ts` and its hook, `src/ui/hud.ts`, `src/ui/words.ts`, `src/content/data/text.json`, `src/scenes/run/**` | #3 weather card on the turn the weather starts. #8 "Walk first" changed to "Use here" or "After move" as appropriate. #9 refusal copy ("Out of line: Rime goes in straight lines"). #10 end of run: no lore link on mid-run results, no "Keep the core" when the footer says spend it, a celebratory run-win moment (use `celebrate()` from floaters), and the "Link Discord" link moved under the stats, not next to New run. |
