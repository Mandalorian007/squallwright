# UX, visual polish and accessibility sweep: polish wave 5

Lane: uxa11y. Build: ws/uxa11y at fac2ce4. Date: 2026-12-18.

Method: Playwright with headless Chromium and WebGPU, against the dev server with the hub stubbed (`?sw=fake` for the Discord lines). Viewports were 360×780 (p360), 390×844 (p390), 430×932 (p430) and 844×390 (l844). Each screen got an automated audit: tap targets under 44px, unnamed buttons, AA contrast on solid backgrounds, font sizes under 11px, clipped text and `__swOverflows()`. I also read every screenshot by eye.

Screens covered: title (plain and Discord), How to play, battle HUD (idle, hint, pause, weather sheet, hero picked, moved, aiming, end turn, enemy phase, result), intro cards, all run jumps (chooseRegion, reward, bossReward, page, upgrade, secondRegion, bay, won, lost), daily, safe-area insets, keyboard focus, reduced motion, and a bot-played run through reward and upgrade.

Shots are in `docs/research/shots-polish5/uxa11y/`. Shot names below drop that prefix.

Severity: **P0** broken, **P1** confusing or ugly, **P2** nice to have.

## Top 10

| # | Sev | Finding | VP | Shot | Likely file |
|---|-----|---------|----|------|-------------|
| 1 | P0 | The new-weather intro card ("NEW WEATHER · Rain · Got it") draws over the battle loss panel and hides Try again and the stats. | l844 (any, timing dependent) | b-result-l844.jpg | src/scenes/battle.ts (intro queue / checkIntros), src/ui/intro-card.ts |
| 2 | P1 | The weather chip "RAIN On stripes" wraps to three lines, with "On / stripes" overflowing the chip. | p390, turn 4 | b-result-p390.jpg (top bar) | src/ui/carnival.ts (.sw-alm sizing) |
| 3 | P1 | The "DAILY #4" badge sits on top of the weather name, so the chip reads "WI[DAILY #4]". | l844 daily | daily-l844.jpg | src/scenes/battle.ts (~l.244 daily badge), src/ui/carnival.ts |
| 4 | P1 | Hearts pill overflow in landscape: the "10/10" label rides the pill's top border and the second row of hearts spills below the pill. | l844 | b-hint-l844.jpg, daily-l844.jpg, safe-battle-l844.jpg | src/ui/carnival.ts (hearts / PL glass) |
| 5 | P1 | The "Hits house!" danger badge fails AA: white on #ff4d4d at 14px is 3.27:1. It also covers the hero nameplate. | all | b-endturn1-p390.jpg | src/render/overlays-dom.ts:71 |
| 6 | P1 | The How to play modal uses the old muted green and beige palette with a beige button. It looks like a different game from the navy and yellow Storm Carnival UI. | all | howto-p390.jpg, howto-l844.jpg | src/ui/howto.ts, src/game/styles.ts (engine theme) |
| 7 | P1 | Upgrade screen: before you pick, the primary slot holds a disabled-looking "CHOOSE ONE" button (an instruction dressed as a button). "Keep the core for later" and "+1 charge core: an upgrade" are unexplained jargon. In landscape the grid is lopsided: two cards on the left, an empty middle, and the picked card jumps to the top right. | all; l844 worst | run-upgrade-p390.jpg, bot-p390-21.jpg, run-upgrade-selected-l844.jpg | src/scenes/run/view.ts, src/scenes/run/styles.ts |
| 8 | P1 | Run end (won and lost) is unbalanced in portrait: the buttons are right-aligned and split over two rows (Title + "Read the last page", then New run alone), with a big empty gap above them. The stats grid has an orphan "Heroes down", and the header still says "BATTLE 1 OF 1 · BOSS". | p360–p430 | run-won-p390-t3000.jpg, run-lost-p390-t3000.jpg | src/scenes/run/view.ts, src/scenes/run/styles.ts |
| 9 | P1 | Ability count badge `.sw-abtn__num` fails AA in landscape (3.29:1 at 13px). | l844 | b-pick-l844.jpg | src/ui/carnival.ts:430 (also :156) |
| 10 | P1 | Reward and run screens heal when hearts are already full ("+2 hearts healed" at 10/10, and the Heal hearts card shown only to say "Your hearts are full. FULL"). The header progress glyphs (circle and diamonds) and "1 core" have no label. | p390 | run-reward-p390.jpg, bot-p390-21.jpg | src/scenes/run/view.ts |

## All findings

### Battle

1. **P0 Intro card over the loss panel.** VP l844. Steps: start a battle and lose on a turn that also brings new weather (the seed-1 tour in t3 reproduces it). Result: the NEW WEATHER card covers "The Drowned held the shore. Try again?", and Try again is hidden until you tap Got it. Fix: drop or flush pending intros once the battle ends. Shot: b-result-l844.jpg. File: src/scenes/battle.ts (checkIntros), src/ui/intro-card.ts.
2. **P1 Weather chip wraps to three lines.** VP p390, any turn where the weather plus "On stripes" doesn't fit (Rain on turn 4). Shot: b-result-p390.jpg. Other turns fit (bot-p390-01.jpg, Wind). Fix: nowrap with a min-width, or drop "On stripes" to a single short line. File: src/ui/carnival.ts (.sw-alm, `.sw-alm__name` nowrap ellipsis l.299 covers the name but not the sub-line).
3. **P1 DAILY badge over the weather name.** VP l844 daily. Shot: daily-l844.jpg. File: src/scenes/battle.ts ~l.244, src/ui/carnival.ts.
4. **P1 Hearts pill overflow in landscape.** The label sits on the border and the hearts spill out of the pill. Shots: b-hint-l844.jpg, daily-l844.jpg, safe-battle-l844.jpg. File: src/ui/carnival.ts.
5. **P1 "Hits house!" badge contrast and z-order.** 3.27:1 measured at every viewport, and it covers the hero nameplate. Use a darker red (#c62828 gives about 5.6:1) or dark text. Shot: b-endturn1-p390.jpg. File: src/render/overlays-dom.ts:71 (`.sw-bdg--hit`).
6. **P1 `.sw-abtn__num` contrast** is 3.29:1 at 13px in landscape. File: src/ui/carnival.ts:430.
7. **P2 Loss panel heart icon.** It shows a full red heart while hearts are 0/10, and the title runs to two lines in portrait. Shot: b-result-p390.jpg. File: src/ui/hud.ts (result panel).
8. **P2 "NEXT TURN" floor labels** overlap enemies and the skull and danger badges, which looks cluttered. Shots: bot-p390-09.jpg, b-after-end-p390.jpg. File: src/render/overlays-dom.ts.
9. **P2 Selected roster names in landscape** (WREN, OSRIC) touch or clip at the top border of the chip. Shot: b-pick-l844.jpg. File: src/ui/carnival.ts.
10. **P2 Landscape Gust weather card** is crowded at six lines and uses an em dash. Shot: b-weather-l844.jpg. File: src/stormwatch/copy.ts or the weather copy table.
11. **P2 Empty band in portrait battle** between the hero chips and the bottom bar (about 120px at p390/p430). Shots: b0-p390.jpg, bot-p390-01.jpg. File: src/ui/carnival.ts (layout).
12. **P2 Disabled controls during the enemy phase** (Undo, Restart, Hint greyed) next to a bright yellow SKIP. This is fine, but SKIP gives no hint about what it skips. Shot: bot-p390-09.jpg.

### Wording and accessible names

13. **P2 End turn accessible name** is "End turn1 house hit", with no separator between the word span and the warning. File: src/ui/hud.ts ~l.951–961.
14. **P2 Weather aria-label** says "Tap for more" in one place and "Tap for more." in another. File: src/ui/hud.ts l.573 vs l.1560.
15. **P2 Control labels change with orientation.** Undo reads "Undo" in portrait but "Undo / Move" in landscape, with a stray small grey bar next to it. Restart reads "Restart turn" in portrait but "Restart" in landscape. Shots: b-hint-l844.jpg, b-hint-p390.jpg. File: src/ui/hud.ts l.875, l.909 (`sw-ctl__long`).
16. **P2 Exit wording** is "Quit to title" in battle but "Title" at run end. Pick one. Files: src/ui/hud.ts, src/scenes/run/view.ts.
17. **P2 Pause sheet jargon.** "Sound on" could be read as a state or as an action, and "Drowned act speed" is jargon. Shot: b-pause-p390.jpg.
18. **P2 "Next: New weather next turn."** is redundant. File: src/ui/hud.ts (forecast line).
19. **P2 Run-won stats** show "Hearts lost 10" next to "Hearts left 10/10", which reads as a contradiction. This may be a dev-jump data artifact, so confirm with a real run. Shot: run-won-p390-t3000.jpg.
20. **P2 Upgrade card labels** ("WREN · STORMCALLER") are 10px light grey. The audit flags them as under 11px. Shot: bot-p390-21.jpg.

### Title, help and Discord

21. **P1 How to play palette** (see Top 10 #6).
22. **P2 Title, landscape:** the Start button covers Hesper in the art. Shot: title-l844.jpg.
23. **P2 Title, p360 with the Discord line:** the button covers the heroes. Shot: title-discord-p360.jpg.
24. **P2 "Link Discord"** is styled grey and looks disabled. Shot: title-discord-p390.jpg. File: src/stormwatch/ (title line).
25. **P2 Viewport meta** sets `user-scalable=no, maximum-scale=1`, which blocks pinch zoom (WCAG 1.4.4). This is common for games but worth a deliberate call. File: index.html.

### Run flow

26. **P1 Upgrade screen** (see Top 10 #7). Portrait: run-upgrade-p390.jpg. Landscape after a pick: run-upgrade-selected-l844.jpg. Bot run: bot-p390-21.jpg.
27. **P1 Run-end layout** (see Top 10 #8).
28. **P2 Reward and bossReward** show "+1 charge core: an upgrade" as a gold pill with no explanation of what a core is. Shot: bot-p390-20.jpg.
29. **P2 Full-hearts heal** (see Top 10 #10). Shot: run-reward-p390.jpg.
30. **P2 Reward panel** floats mid-screen with the Continue button far away at the bottom right. In portrait, consider centring Continue or docking it under the panel. Shots: bot-p390-08.jpg, bot-p390-20.jpg.
31. **P2 No confetti** in the run-won dev jump at 300ms or 3s. Shots: run-won-p390-t300.jpg, run-won-p390-t3000.jpg. This may be on purpose for the jump route.

### Keyboard and focus

32. **P2 Battle focus order** is Weather, Sound, Pause, Hint, End turn, then the Wren, Osric and Hesper chips. The heroes sit above the bottom bar visually, so tab order doesn't match the layout. The board is only reachable as "Game view". Shot: kbd-battle-focus-p390.jpg.
33. **P2 Stray focus outline.** Once you use the keyboard, a faint grey rectangle outlines the whole command and ability row container. Shots: b-hint-p390.jpg, b-pick-p390.jpg, b-hint-l844.jpg.

## Passes

- **Tap targets:** every audited button is at least 44px. The smallest are sound and pause (44×44) and the How to play link (99×44).
- **Safe area:** insets are respected on title, battle and upgrade, in portrait and landscape (safe-*.jpg).
- **Reduced motion:** with `reducedMotion: 'reduce'` no CSS animations run. Run-end screens appear immediately (run-*-l844-reduced-*.jpg).
- **Focus:** the focus ring is a 3px white outline and is visible. Pause traps focus. Escape closes pause and How to play (kbd-pause-focus-p390.jpg).
- **Errors and overflow:** no console errors in any flow, and `__swOverflows()` was empty everywhere.
- **Contrast elsewhere:** all other text on solid backgrounds passes AA.
