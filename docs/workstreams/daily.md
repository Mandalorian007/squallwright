# daily (M2) · Branch: ws/daily · Port: 5421
Owns: `src/game/daily/**`, `src/scenes/dev/daily.ts`, `tests/e2e/daily.spec.ts` (optional) and this doc. Does not edit `title.ts`, `battle.ts` or `main.ts` (the battle lane is editing them), the hud, rules or content: wiring goes under Requests with exact lines.

**Goal.** The Daily Squall is one seeded battle per UTC day, the same for everyone, playable offline (D-014).

1. **Pure module, `src/game/daily/**`.**
   - Today's UTC date to the daily setup: deterministic map choice from all region map pools in content, wrights/upgrades loadout, deck and seed via `dailySeed`.
   - Use only rules/content APIs, and no `Math.random`. Inject the date for tests.
   - Unit tests: same date gives an identical setup; different dates differ; every map choice is valid.
2. **Result record:** best result per date, and a streak (consecutive days played or won, and which, defined clearly). Saved through the engine save store under its own key (patterns: `src/game/engine.ts`, D-016, D-018).
3. **Share text:**
   - A short spoiler-free text summary of the day's result, Wordle-style: date, outcome, turns, glass left, houses saved, and a small emoji grid of the 8×8 at the end or of the glass marks. Under 200 chars.
   - Copy it to the clipboard with `navigator.clipboard`, plus a fallback.
   - No network.
4. **Stormwatch hook:** if `src/stormwatch/config.ts` has a non-null hub URL, a function to post the result (inert while the URL is null). Follow whatever API `src/stormwatch` already defines. No network call that runs when the URL is null.
5. **Dev scene, `?scene=daily` (`src/scenes/dev/daily.ts`):** shows today's setup and lets you pick a date, plays it through the controller (bot allowed), then shows a result card with share text.
   - Phone-first DOM: 44 px targets, safe areas, palette from `src/game/palette.ts`.
   - Screenshots at 844×390 and 390×844, looked at cold.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/daily only.

**Hand back:** the `## Log` plus a reply: the API, the wiring needed, and Requests.

## Log
