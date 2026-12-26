# refine1: win screen, HUD text, win check (D-032 casual redesign)

Branch `ws/refine1`, from main 5913cd8.

## Log

- **2026-12-18. Win check.** The shore-clear check already ran after the weather step, after the Drowned attacks, after the surface step, and after every ability. A move did not run it. The move path now calls `checkWin` too, as a backstop (src/rules/battle.ts). New tests in rules.test.ts cover a win from weather with no kill and a win from a plain move or end turn on an empty board.
- **Heal test.** battle-glass.test.ts now really tests healing. A win heals +2 (`MEND_WIN`) and a clean win +3 (`MEND_CLEAN`), never above 10 (`GLASS_MAX`). It checks 24 bot-played seeds that start at 9 or 4 hearts.
- **Turn label.** The label now reads "Turn 1 of 5" (`turnLabel` in words.ts). The HUD shows "1 of 5" in the body font, at weight 800, not in upper case.
- **Portrait HUD text floor.** Portrait HUD text is now at least 15 px: ability text, tips and hints, the aiming stat, the control buttons, the end-turn sub and the turn label.
  - **One exception:** the weather chip's band (`.sw-alm__band`) stays at 14 px, with the name at 18 px (17 px at 360 wide). Two 15 px lines do not fit in the 46 px chip, and `__swOverflows` reports them clipped.
  - **Not covered:** landscape (844×390) still has 11–13 px text; this lane only covered portrait.
  - **Overflow checks:** `__swOverflows()` returns [] at 360×780, 390×844 and 844×390.
- **Win screen.** The win screen is now one block, `.sw-run__win`, sitting in `.sw-run__center--win`, which lifts it toward the optical centre. In order, it holds:
  - the eyebrow and the "X holds" heading
  - the stars
  - one line of star words
  - a heal pill, `.sw-run__heal` (testid run-mended, with data-kind healed, full or none). At 10/10 the pill reads "Hearts full!", never "+N".
  - the stat chips

  The big glass meter and the flavour line are gone. If the run recorded no stars, for example after a dev win, the stars come from `starsFor(housesHit)`.
- **Critic #10.**
  - **Continue button:** it now names the next screen (`RewardView.go`): "Continue: pick an upgrade", "Continue: the boss", "Continue: battle N" or "Continue: pick a region". The foot hint line is removed.
  - **Lore page:** the guild's page is now an optional quiet link, `.sw-run__link` (testid run-read-page), under the results. The page chip is gone.
  - **Charge-core chip:** it says "an upgrade or hearts" only when hearts are below max, which is the only time the rules offer `mendGlass`.
  - **Upgrade cards:**
    - Each card now shows its hero's ability icon (`.sw-run__uicon`; bolt, gust, rime or heart) and a one-line effect from `UPGRADE_SHORT` in flow.ts. The full text is the card's title.
    - Portrait is one column, so each effect fits on one line.
    - The hearts card shows whenever the rules offer it.
  - **Confetti:** confetti (`.sw-party`) now fades out above the bottom bar, and the cannon fires from 62% height, so Continue stays clear.
    - **Other lane's file:** this is a small edit in src/render/floaters.ts, which belongs to the juice lane.
- **Gates.**
  - `pnpm check`: 985 tests passed.
  - `pnpm build` and check-dist: ok.
  - e2e through e2e-lock: run-flow, runwire, buttons, boss-turn, onboard1 and polish1 passed.
    - An earlier runwire run at 667×375 failed with an overflow from the stars' pop overshoot. The stars row now has padding, and the rerun passed.
