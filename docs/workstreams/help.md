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
