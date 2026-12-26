# Refine wave 2 (D-032): from the cold critic

Source: `docs/research/critic-casual.md` (a live, cold portrait playthrough of eb635a3). Read it first, then `docs/vision-casual.md` and `_casual.md`. The push rules from `_casual.md` apply:
- **Gate:** `pnpm check` and `pnpm build`, plus only the e2e specs for the files you touch, via `node scripts/e2e-lock.mjs run -- <spec>`, with your dev server stopped.
- Screenshots at 390×844 first.
- Commit often on your `ws/<lane>` branch, and never touch main.
- Run `git merge main` before hand-back.
- Append a `## Log` to `docs/workstreams/<lane>.md`.
- Budget: about 75 min.

refine1 is running at the same time and owns: the run/result/upgrade screens, the hud turn label and text sizes, and the rules win check.

## PM decisions (these settle the critic's open questions)

- **Hearts:** every hit on a house costs one heart. The threat badge number on a house is the number of hearts it will cost. Every screen counts the same thing: the top bar, End turn's forecast, the loss cause and the loss stats.
- **The weather card "Gust" is renamed "Wind".** Osric's ability stays Gust. Rename the player-facing words only; code ids stay.
- **One name per ability everywhere:** Bolt, Gust and Rime, each with a verb the first time it appears ("Bolt: zap in a straight line").
- **Moves commit on one tap** (Undo is unlimited). Abilities preview on the first tap of a target and fire on a second tap of the same target. A Confirm button may remain, but never in the MOVE button's slot.
- **"Restart" reads "Restart turn".**

## Lanes

| Lane | Port | Owns | Critic items |
|---|---|---|---|
| **hint2** | 5501 | `src/ui/hint.ts`, `src/game/controller/**` (incl. `assist.ts`, `suggestAction` callers), `src/scenes/battle-model.ts`, the tutorial cue logic in `src/game/tutorial/**` | **#1**: Hint always gives one concrete step when anything is threatened (ghost on the move tile, an arrow to the target, the preview chip); if nothing helps, say why. **#2**: teach the straight line on the first pick of each ability (coach line); fill valid target tiles in the hero colour (request the overlay from frame2, or add it in battle-model highlights); tapping an unreachable enemy flashes the nearest working tile. **#9**: coach text from the same state as the hero checkmarks. |
| **frame2** | 5502 | `src/render/**` (camera, overlays*, overlays-dom, health, index) | **#3**: fit the camera to the board plus a chip margin on every map (bosses included) at 360/390/430 portrait and 844×390; nothing clipped. Declutter: one overlay stack per unit, health pips shown small or only on select, chips kept inside the safe area, and outcome chips that never overlap. Make the ready glow clearly visible. Check why "SAVED!" never showed in play (playback) and fix it. Valid target tiles filled in the hero colour (for hint2). Spawn tiles labelled "next turn". |
| **words5** | 5503 | `src/content/data/text.json`, `abilities.json` (text only), `src/ui/words.ts`, `readout.ts`, `howto.ts`, new `src/ui/intro-card.ts` | **#4**: hearts/houses copy and the loss cause and stats agree. **#5**: Wind rename, How to play uses Bolt/Gust/Rime, and a one-line intro card the first time each enemy type appears. **#6**: boss intro card with its one rule; boss turn counter "no limit" changed to a friendly phrase; drop any promise the map doesn't keep (chasms). **#8**: "Restart turn". **#9**: duplicate preview phrases ("kills the beetle · kills the beetle"). Provide `showIntroCard(kind)`; the battle scene hook can be a small edit in `battle.ts`. |
| **taps2** | 5504 | `src/scenes/battle.ts` (input and flow), `src/scenes/gestures.ts`, `src/ui/hud.ts` (control row only) | **#7**: moves commit on one tap; abilities: the first target tap previews, a second tap on the same target fires; Confirm never in the MOVE slot; e2e specs for tap flow updated. |

When files overlap, add small hooks only and note them in your Log. The integrator resolves the rest.
