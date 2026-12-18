# Casual push (D-032): PM brief

Vision: `docs/vision-casual.md`. Read it first; it overrides design.md. Then read `_common.md`, with these **overrides for this push**:

- **Speed over ceremony.**
  - Gate: `pnpm check` and `pnpm build` only. **Do not run e2e.** The integrator will rewrite the specs.
  - If an existing unit test pins an old number or old behaviour you deliberately changed, update the test to the new truth. Don't delete coverage wholesale.
- **Screenshots: portrait 390×844 first**, then 844×390. Look at them as a cold casual player.
- Keep existing CSS class names and `data-*` hooks where you can, so the e2e rewrite is small. When you rename one, note it in your Log.
- Dev builds use the stub hub. Never add `?sw=real`, and never contact the real hub.
- Commit early and often to your `ws/<lane>` branch. Before hand-back, run `git merge main`, re-gate, then write the Log entry in your lane file.
- **Budget: aim to hand back within about 90 minutes.** Ship the core of your lane first, then polish.

## Lanes

| Lane | Model | Port | Owns | Delivers |
|---|---|---|---|---|
| **core** | Fable | 5491 | `src/rules/**`, `src/content/data/{units,abilities,upgrades}.json`, `src/content/data/maps/**`, regions.json **decks and enemyPool only**, `src/game/controller/bot*`, `scripts/balance*`, `docs/rules.md` | The rule changes, the numbers and the balance targets |
| **flow** | Opus | 5492 | `src/scenes/battle.ts`, `src/scenes/flow.ts`, `src/scenes/run/**`, `src/game/retry.ts`, `src/game/save-migration*`, `src/game/daily/**`, regions.json **battles field**, `src/stormwatch/**` (events and achievements only) | Run structure, retry, stars, auto-deploy in the scene, save migration |
| **skin** | Opus | 5493 | `src/ui/styles.ts`, `src/ui/layout.ts`, `src/ui/glyphs.ts`, `src/ui/hud.ts` (markup and layout), `src/scenes/title.ts`, `src/scenes/title-art/**`, `src/scenes/run/styles.ts`, `src/ui/outcome.ts` (visuals) | The "Storm Carnival" UI re-skin and portrait HUD |
| **world** | Opus | 5494 | `src/render/**` **except** `playback.ts`, `health.ts` and `overlays*`; `src/game/palette*`; `src/render/camera*` | The 3D look: palette, sky, lights, hero colours, the board filling the portrait screen |
| **juice** | Opus | 5495 | `src/render/playback.ts`, `src/render/health.ts`, `src/fx/**`, new `src/render/floaters.ts`, `src/audio/**` | Feedback: numbers, callouts, ribbons, confetti, hop, stings |
| **help** | Opus | 5496 | `src/scenes/battle-model.ts`, `src/render/overlays*`, new `src/ui/hint.ts`, `src/game/controller/**` except bot | Hint, ready glow, outcome badges, threat shape and number, undo-anything UI wiring |
| **words4** | Opus | 5497 | `src/content/data/text.json`, `src/ui/words.ts`, `src/ui/howto.ts`, `src/ui/readout.ts`, `src/game/tutorial/**`, `docs/design.md` | Plain language, a tutorial for the new rules, a how-to page, and a design.md rewrite to the vision |

When lanes overlap (`hud.ts` is the big one), the lane that owns the file edits it. Others add small hooks and say so in their Log. **The integrator resolves conflicts.**

## Contracts lanes rely on (core provides; others code against them and stub if needed)

- **Turn actions.** Each wright has `moved: boolean` and `acted: boolean`. Moving after acting is legal.
- **`undo`.** `undo` reverts the last player action of this turn, and repeats back to the turn's start. `restartTurn` is unlimited. Core adds rule-level helpers: `canUndo(state)` and `undoAction(state)`, or the existing history API extended. Core documents the exact names in its Log and in `docs/rules.md`.
- **Hearts.** `GLASS_MAX = 10` and the mend values live in `src/rules/run.ts`. Code keeps the identifier `glass`; the words say "hearts".
- **Stars.** `starsFor(housesHit: number): 1 | 2 | 3` in `src/rules/run.ts`: 0 houses hit → 3, 1 → 2, else 1. It is used by flow, skin and the share grid.
- **Hints.** `suggestAction(state): Action | null` is exported from the bot module (core) for help's Hint button. It must run in under 50 ms on a phone.
- **Auto-deploy.** `autoDeploy(state): GameState` (core, deterministic) places the wrights, and the battle starts at turn 1 without a deploy phase.

## Order

1. All seven lanes run in parallel.
2. Integrator (Opus): merge everything into main and run one full gate, rewriting e2e to the new UI. Then push, Pages, `smoke:live`, and a live portrait check.
3. Critic (Opus): plays the live build cold at portrait size and lists the top 10 rough edges.
4. Refine wave on the critic's list.
