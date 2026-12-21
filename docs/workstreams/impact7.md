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
