# help: guidance and clarity (D-032)

Branch `ws/help`, port 5496. Read `../vision-casual.md` (Add), `_casual.md` and `../research/casual-lens.md`.

## Do

1. **Hint** (`src/ui/hint.ts`): the button `data-action="hint"` (skin places it; add a fallback if absent). It calls core's `suggestAction(state)`; stub it with a greedy pick until core lands. It outlines the suggested wright, then the tile or target, with a pulsing ring and a help-bubble line ("Try: Wren bolts the beetle"). Unlimited.
2. **Ready glow:** wrights with a move or an ability left get a soft pulsing ring, and spent wrights dim slightly.
3. **Outcome badges** on previews: icons for "Kills", "Saves house" and "Hits house!" (red), "Hurts wright" (no longer possible for lightning, but bumps can), placed near the target. Data comes from the existing preview and forecast in battle-model.
4. **Threat by shape and number:** Drowned attack tiles are hatched, with a diamond badge showing the damage. They must read without colour (colour-blind safe). Put it in `src/render/overlays*`.
5. **Undo-anything UI:** wire the Undo button to core's step-undo and Restart turn to unlimited restart; remove the "1 left" counters. Stub against the current API until core lands and note the swap point.
6. **Tap target directly:** when an ability has exactly one sensible target or direction, a tap on the target fires the preview (no extra direction pick). Use your judgement: keep the confirm step if a mis-tap could hurt a house.

## Log

### 2026-12-18 (engineer, lane help)

All six items are in. Gate: `pnpm check` passes (966 tests), and so does `pnpm build`. No e2e was run, per the brief. Merged with main (already up to date).

- **Hint:** `src/ui/hint.ts` handles the text ("Try: Wren bolts the beetle") and the button binding. The scene (`battle.ts` `showHint`) selects the wright and the ability. It pulses the target with the tutorial outline (`render.highlight`) and puts the line in the help bubble. End turn is highlighted when nothing helps. It is unlimited. If skin has not placed a `[data-action="hint"]` button, a fallback `.sw-hint-fallback` button (`data-testid="hint"`) is added bottom-left.
- **Ready glow:** `RenderLayer.setReady?(ids|null)` is new in `view.ts`, and `battle.ts` `showForecast` calls it from `canStillAct`. A breathing ring in the hero colour sits under each wright that can still act. Spent wrights fade to 0.72 through `units.setFade`.
- **Threat:** hit tiles get the `hatch` mesh, and a DOM diamond shows the summed damage per tile, or `!` when there is no number. The diamonds come from the new `src/render/overlays-dom.ts` (`BoardBadges`, on `ctx.ui.layers.layout`, `data-testid="board-badges"`). No diamond is drawn for a Drowned the preview kills, for an averted tile, or for a plain soak.
- **Outcome badges** on preview, in `Overlays.buildOutcomes` (icon plus word): "Kills", "Saves house" (`diff.cleared`), "Hits house!" in red (houseHit or `diff.added`), and "Hurts <wright>" (a dashed border).
- **Undo-anything:** Undo goes through `assist.undoStep`. Restart turn uses `assist.restartTurn` and is uncapped; the scene's two-tap arm stays. There is no "1 left" counter. The label is renamed **Rewind turn → Restart turn** (aria too), and the confirm sub "Can’t undo" is now "Can take back".
- **Tap target directly** (`battle-model.ts` `directAbility`): with a wright picked and no ability chip, a tap on a Drowned that exactly one of her abilities can hit aims that ability and previews it. It always arms first (mouse too), and a second tap fires it. Hovering a Drowned on desktop previews the same thing.

**Swap points (core):**
- `src/game/controller/assist.ts`: `suggest` uses `bot.suggestAction` when it exists, else the strong bot. `undoStep` and `restartTurn` look up the legal action types `'undo'` and `'restartTurn'`, else fall back to `undoMove` and `rewind`.
- `src/ui/hud.ts` `stepUndoLegal`: checks whether `'undo'` is legal.

All of these switch over by themselves when core lands. Until then, Undo after an ability stays off, and `rewind` is still capped by the rules (`rewindsLeft`). Core must lift that cap.

**Hooks in other lanes' files:**
- `battle.ts` (flow): hint, undo and restart routing, setReady.
- `hud.ts` (skin): logic and wording only, no class changes.
- `view.ts`: the `hint` intent, `setReady`.
- `render/index.ts` (world): BoardBadges frame, spent fade, setReady.
- `overlays.ts`: ready rings, hatch, threat and outcome collection.

**Gaps:**
- No screenshot was taken: badge placement and size at 390×844 need a look.
- The fallback hint button may overlap skin's bottom bar until skin places the real one.
- The hint picks with the strong bot (about 1 ply), which may take over 50 ms on big boards; the dev console warns if it does.
