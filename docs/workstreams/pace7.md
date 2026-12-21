# pace7 — Drowned turn pacing (wave 7 "Vibe", feel7 §2(e))

Lane pace7, 2026-12-20. Brief: docs/workstreams/_vibe7.md; spec: docs/research/feel7-combat.md §2(e), top-8 #8.

## What changed
- **One strip, words in place (E1).** During the Drowned turn the HUD banner is a strip that goes up with the turn and stays until "Your turn" (or a skip / the settle). Its words change in place, "Weather" → "The Drowned move" → "More Drowned" → "Heads up", with a 120 ms crossfade (`data-swap`, CSS `sw-banner-swap`) and no fade-out between labels. Steps with nothing to show this turn (Calm weather, nobody surfacing, the Almanac's quiet draw) keep the last words and cost no time. `src/ui/hud.ts` `stripStep`, `STRIP_STEP_S`; old timed banners still serve steps outside a Drowned turn. The Engine's phase banner and the win banner still outrank the strip.
- **Step cost.** Each step banner used to add 0.4 s (`STEP_S`) to the queue, six times a turn. Now weather/drowned cost 0 (their own beats show them), surface/telegraph 0.1 (one crossfade).
- **Ribbon.** `RIBBON_HOLD` 0.7 → 0.45. Ribbon sweeps: "Your turn" 600 ms (120 ms whoosh-in, `RIBBON_MS.you`), "The Drowned move" 800 ms (was 1100 for both). Input is never held by the ribbon; intro cards wait `INTRO_AFTER_SWEEP_S` 0.9 → 0.6 (matches the shorter sweep), and the weather-change ribbon likewise 0.9 → 0.6. The final5 rule (an intro card opens before the turn's first tap) is unchanged.
- **Calm = 0 s** (`fx/durations` weather calm 0.6 → 0); rain/gust/frost onset 0.55 → 0.4, fog 0.6 → 0.45 (the weather keeps falling under the turn).
- **House hit beat** 0.5 → `HOUSE_BEAT` 0.42 (fx, board, HUD agree). The board's shake and the glass mark still run their full length under the next beat. Attacks stay one beat each.
- **Together beats.** `scenes/event-queue.ts` `together()`: the Drowned's walks (different units) share one beat, all surfacings rise at once. A unit's own second walk stays its own beat.
- **Drowned pace** 1.4 → 1.5 (`DROWNED_PACE`), still × the Enemy speed setting (1×/2×).
- **Hold to fast-forward (E2).** A press that starts during the Drowned turn plays it at 2.5 × pace while held (`drownedPace`, `HOLD_PACE`). Tapping End turn still skips behind the hud5 `SKIP_GUARD_MS` guard.
- Probe: `__sw.battle.beats()` lists the last dispatch's beats and their queue seconds.

## Timings (390×844, dev server, `history()` playback seconds at 1×)
| Battle | Before | After |
|---|---|---|
| Reedwater battle 1 (seed 11), turns 1/2/3 | 3.72 / 4.25 / 2.68 | 1.70 / 1.83 / 1.95 (turn 3 is the losing turn, ends on the loss stinger) |
| seed 3, turns 1/2/3 | 3.83 / 3.93 / 2.43 | 1.72 / 1.92 / 1.63 |
| Situation 8, the Maelstrom (boss, Calm), turns 1/2/3 | 3.92 / 2.72 / 2.90 | 1.83 / 0.72 / 0.88 |
| seed 11 turn 1, finger held | — | 0.68 |
These are idle-player turns (every attacker hits a house), the worst common case; a turn where the player killed something is shorter.

Beats of seed 11 turn 1 after (queue s, ÷1.5 for wall): weather 0.40, ribbon 0.45, 3 × house hit 0.42, heads-up intent 0.20, all walks 0.24.

## Tests
- `src/scenes/pace.test.ts`: walk/surface grouping, attacks stay separate, the typical-turn budget ≤ 1.8 s, ribbon/strip constants, speed and hold rates.
- `src/ui/hud-strip.test.ts`: strip stays up and changes words in place, Calm skips its words, a skip takes the strip.
- `src/fx/durations.test.ts`: Calm 0, house beat.
- `tests/e2e/pace7.spec.ts`: seed 11 turn ≤ 1.85 s with the strip never dropping between labels, walks merged; Calm costs 0 and the boss turn ≤ 2.1 s; holding a finger plays the turn in < 1.1 s.

## Shots (docs/research/shots-vibe7/pace7/)
before-250ms / before-1200ms (old serial banners), after-strip-drowned, after-strip-headsup, after-strip-mid-turn-e2e (390×844), after-strip-landscape-844.

## Gate
`pnpm check` ✓, `pnpm build` ✓, e2e battle, boss-turn, hud5, hint-button, pace7 ✓. onboard1 "a lost battle offers Try again" fails intermittently on a WebGPU scissor-rect validation error after its viewport resize; it fails 2 of 4 runs on main 529f658 without this lane's changes too (pre-existing flake).

## Not done / gaps
- E2 "1.5× default after the first battle": not done. The Enemy speed setting is still 1×/2× (its type is `1 | 2`; a 1.5 option touches the pause panel and save). The base pace went 1.4 → 1.5 instead.
- E3 (player action input unlock at impact + 250 ms) not done: it needs the impact lane's hit-stop hooks and touches every fx duration. Player actions are unchanged apart from the house beat.
- No 120 ms whoosh sound for the "Your turn" ribbon (audio lane).
