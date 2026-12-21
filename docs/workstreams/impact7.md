# impact7 — impact core (wave 7 "Stormlit")

Brief: docs/workstreams/_vibe7.md; spec docs/research/feel7-combat.md §2(a) (A1–A5).

## Hook API (stable — vfx7 / death7 call this after merge)

`src/render/impact.ts`, singleton `impact`:

| Call | What |
|---|---|
| `impact.hit({ unit, dmg, kill, boss, hero, kind, dir, chained })` → seconds | Full recipe for one blow: hit-stop + camera kick + flash + squash, scaled by `hitStopMs`/`kickPx`. `kind`: `'hit'` (default) / `'bump'` / `'shatter'` / `'house'` / `'death'`. `dir`: board-tile direction target − source; null = straight down (lightning). |
| `impact.stop(ms)` | Hold board + fx clocks (sums, capped 250 ms). |
| `impact.kick(dx, dy, px, ms = 160)` | Camera kick along screen dir (CSS px, +y down); overlapping kicks take the max. |
| `impact.flash(unit, 'white' \| 'hurt' \| 'rime' \| [r,g,b], ms = 120)` | Per-instance flash on a unit model. |
| `impact.squash(unit)` | 180 ms squash 1.25×0.78 → 0.92×1.10 → 1. |
| `impact.held(dt)` → dt | What a layer should advance this frame (0 while a stop holds). fx passes its dt through it. |
| `impact.frozen` | A stop is holding. |

Playback already calls `hit` for every damage, bump, shatter, house hit and boss death — other lanes only call it for blows playback does not see. Reduced motion: stop/kick/squash are no-ops; flash becomes a 200 ms half-strength tint.

## Log

- **12-20 API first** (cf54bfe): `src/render/impact.ts` — `impact.hit(spec)`, `stop/kick/flash/squash`, `held(dt)`; tables `hitStopMs`/`kickPx`/`kickMs`/`kickAt`. Signature frozen for vfx7/death7.
- **Core** (4c392bf): Playback schedules impacts at the blow's land time (strike +60 ms, bump contact +100 ms) in a fixed sorted pool (12); stops sum and cap at 250 ms, chained depths 40 ms; landing micro-stop 40 ms; knockback ease-out-back 0.17 s/tile. Units: HDR tint + emissive flash (white / red hurt / rime), squash 1.25×0.78 → 0.92×1.10 → 1 over 180 ms; no new draws. Camera: damped directional kick added to the ortho left/top (max-amplitude wins), replacing the CSS canvas shake (`floaters.shake` now routes to it). Damage numbers 30/36/44 px, gold on a kill, held at 1.35× then spring. SUNK! at head + 0.15. fx `update` takes `impact.held(dt)` (board and fx freeze together; audio keeps wall time).
- **Tune after shots**: the sky flash (full-screen wash + WCAG governor) now runs on wall time; frozen it lingered as a white board for the whole stop and read as noise. Everything else kept at spec values.
- **Shots** `docs/research/shots-vibe7/impact7/` (`node scripts/repro/impact7-shots.mjs`, dev server :5562, hub stubbed): bolt kill, bolt hit, gust bump, enemy→hero, enemy→house; `*-25fps.jpg` full, `*-zoom.jpg` board crop. Rime shatter: no situation reached one in ≤2 actions, not captured.
- **Gate**: pnpm check ok (1079 tests), build ok; e2e battle 19/19, boss-turn 5/5, units4 2/2, onboard1 1/1 (one earlier run flaked on a WebGPU scissor-rect error during the spec's landscape resize; 3 reruns clean).
- **Gaps**: lean on knockback and landing dust (fx/vfx7); SUNK! neighbour nudge not done; rime shatter not filmed.
