# hud3 · Branch: ws/hud3 · Base: main fef6b93 · Port: 5433
Owns: `src/ui/**`, `src/game/daily/card.ts`, the `daily` keys of `src/content/data/text.json`, `tests/e2e/hud*`, and this doc. A runwire lane edits `battle.ts`, `title.ts` and `main.ts`; don't touch those. A words2 lane edits other text.json sections. Follow `docs/workstreams/_common.md`.

Read: `docs/workstreams/critic.md` (findings and scorecard), `docs/workstreams/a11y.md` (R5), `docs/workstreams/hud2.md`, `docs/workstreams/integrate.md` (requests), `docs/design.md` (palette: the storm-glass is rime blue; three lights only), `src/ui/**`, `src/game/daily/card.ts`, `src/content/data/text.json`.

Fix these HUD items:
1. **The readout contradicts the forecast (critic P1).** The selection readout says "Kills 1 · houses safe" while the End-turn forecast says "2 houses hit". Make the readout clearly about this one action, for example "This bolt: 1 kill, no house hit". Or show the change against the forecast. The board must tell the truth; no contradictions.
2. **Cancel off-screen (critic P1).** At 844×390 the ability panel's Cancel button runs about 13 px past the bottom edge. Fix the layout at every viewport and add an e2e bounds check for all HUD buttons at 844×390, 667×375, 390×844 and 1280×720.
3. **Storm-glass pips are lamp orange.** The design gives the glass rime blue. Fix them, keep the three-lights law, and keep the a11y contrast tests passing.
4. **"ALMANAC" label clipped at the top edge at 844×390 (a11y R5).**
5. **Help line.** It may wrap to two lines (D-025); today it is cut off with an ellipsis in portrait. Keep it inside the layout.
6. **Daily card words.** Copy, the stat labels and the outcome words are hard-coded in `src/game/daily/card.ts`. They should come from `text.daily`. Check `text.daily`'s keys and add any missing ones to text.json under `daily` only.
7. **Banner timing.** Each "YOUR MOVE" and "TELEGRAPH" banner stays about 1.5 s. On a phone, shorter is better. Propose and implement a faster cadence without hiding information. Respect the HUD speed setting.

Verify with screenshots at all four viewports, read cold.

Gate: `pnpm check`, `pnpm build`, and the battle, smoke, mobile, daily-play, hud and a11y e2e under the lock. Commit on ws/hud3 only; never touch main.

## Log
