# hud2 · Branch: ws/hud2 · Base: main 841774c · Port: 5430
You are the hud2 lane of Stormwright, a phone-first turn-based iso weather-tactics game. You continue the hud lane's work on the battle HUD (DOM, in src/ui).

- Worktree: .claude/worktrees/hud2
- Branch: ws/hud2, fresh off main at 841774c
- Follow docs/workstreams/_common.md. Your dev port is 5430.

Read:
- docs/workstreams/hud.md (the previous lane's brief and Log)
- docs/workstreams/words.md (the content keys that now exist)
- docs/DECISIONS.md D-021 and D-023
- src/game/view.ts
- src/ui/**
- src/game/palette.ts
- src/content/data/text.json and abilities.json/upgrades.json
- docs/design.md (palette, phone rules)

Save this brief as the top of a new docs/workstreams/hud2.md, with your Log below it.

**Goal**

1. **Wright colours.** Use `WRIGHT_PALETTE` and `PALETTE.wren/osric/hesper` (D-023 PD-W2) for the wright identity in the roster and the inspect card.
2. **Ability and upgrade words.** Ability buttons and the inspect card use `abilities[id].action` and `.effect`. Upgrade lines use `upgrades[id].effect`. Keep them short enough at 667×375.
3. **Highlights and help taps.**
   - Add `HudLayer.highlight(part | null)` (D-023): a charge outline or pulse on a named HUD part, for tutorial cues.
   - Agree the part names with the tutorial cues in src/game/tutorial (read its cue list). Export the part-name type.
   - Add the `helpTap` extra: tapping the help line raises `onExtra({kind:'helpTap'})`.
   - Add both to view.ts's HudLayer. D-023 approves that additive edit.
4. **Deploy help line.** A board2 lane is making deploy tiles visibly marked. Keep the "lit tiles" wording, but make sure it comes from content if a key exists.
5. **Banners.** The TELEGRAPH and "Drowned act" banners cover the board's north corner. A board2 lane is adding a camera safe-rect. Expose the HUD's top-band height as a plain getter, `hud.safeInsets(): {top,right,bottom,left}` in CSS px, and add it to view.ts. Make the banners compact on short landscape screens.
6. **Accessibility.** An a11y lane may add aria/focus attributes in src/ui. Merge main before hand-back and keep both.

Owns: src/ui/**, the HudLayer additions in view.ts, tests/e2e/hud*, and your doc. An integrate lane is editing src/scenes/battle.ts and will call `hud.highlight?.(...)` and handle `helpTap`.

Verify with screenshots at 844×390, 667×375, 390×844 and 1280×720 through `?scene=hud` and the battle, and read them cold.

Gate: `pnpm check`, `pnpm build`, and the battle, smoke and mobile e2e under the lock. Commit on ws/hud2 only; never touch main. Hand back a concise report.

## Log
