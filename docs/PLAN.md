# Plan

Updated 2026-12-26 (docs19). The design is [design.md](design.md); where things stand is
[STATUS.md](STATUS.md).

## Owner direction (verbatim, newest first)
- 2026-12-26: "instead of pushing to 80% the new target wil be aiming for a production level
  feature set you judge how far that is. If I can show up request anything and then trivial
  request changes and edits then we are in a good place."
- 2026-12-26: visually clean, casual, story-led, objectively fun.
- 2026-12-18: the game was too hard; make it casual (D-032).
- 2026-12-15: "I want you to build out this project to it's vision." "Github pages will be the
  delivery mechanism. thunderclap engine will be the key engine for the game." "YOU ARE THE PM."

So the bar has two halves: **(A) features** a production game has, and **(B) changeability**: a
request such as "add an enemy" or "reword the tutorial" is a small, safe edit.

## Milestones
| # | Milestone | State |
|---|---|---|
| M0 | Foundation: scaffold, CI, Pages, rules spec, render approach | done 12-15 |
| M1 | One true battle | done 12-15 |
| M2 | Reedwater run | done 12-16 |
| M3 | Full run: three regions, the Bay, bosses, story beats, audio | done 12-16 |
| M4 | Daily and polish | done 12-18; reshaped by the casual redesign (D-032) |
| M5 | Casual, clear and story-led (waves 7–18) | wave 18 finishing |
| M6 | **Changeable** (wave 19): registries, copy as data, split god-closures, tests keyed to ids, quick gate, docs and cookbook | in progress |
| M7 | **Product shell** (wave 20): settings, credits and privacy, difficulty, crash screen, install and share, real-phone perf, audio coverage | in progress (settings20, crash20, pwa20) |
| M8 | **Replay and content** (wave 21): level select, unlocks, deeper regions 2–3, two new Drowned, more story, records page | planned |
| M9 | **Reach** (wave 22, mostly needs the owner): a second language, cloud save, telemetry, Discord Activity, production hub, store listings | planned |
| M10 | **Release candidate** (wave 23): a cold panel with every lens ≥ 8, 1,000-run soak per difficulty, save compatibility, final phone perf, 1.0.0 | planned |

## Wave 19 lanes ("Changeable"; no player-visible change except bug fixes)
| Lane | Done when |
|---|---|
| hudsplit | no file over 800 lines in `src/ui/hud/`; HUD tests unchanged and green |
| battlesplit | `battle.ts` under 600 lines; e2e unchanged and green |
| fxsplit | `fx/index.ts` under 500 lines; budgets unchanged |
| registry | one table per hero, ability, weather and region; literal ids outside registry, content and tests ≤ 3 |
| copykeys | all player copy in keyed data, rule numbers templated from JSON; Bolt damage is a one-number edit |
| testkeys | tests assert keys and test ids, not words or coordinates; `fake-rules.ts` gone |
| gatefast | 5 back-to-back `pnpm test` runs green under load; `pnpm gate:quick` ≤ 90 s |
| docs19 | STATUS, PLAN, README current; workstreams archived; one design doc; [cookbook.md](cookbook.md) |

The splits, registry and copykeys wait for the wave-18 lanes that own the same files.

## Needs the owner
- Privacy policy text and contact; what the hub may keep.
- Stormwatch (Convex) deploys for any new achievement, cloud save, telemetry, the production hub
  or an Activity flow.
- The Discord developer portal for an Activity.
- Store and listing accounts (itch.io, Discord app directory).
- Real-device perf runs (the owner's phone or a device-cloud account).
- A production domain, if any.

## How waves run
The PM plans a wave, writes one brief per lane and merges finished lanes into `main`; each lane
works in its own worktree on `ws/<lane>` (see [README.md](README.md)). Each wave ends with a
cold critic or panel pass before the owner sees a build. Older wave briefs and logs are in
[archive/workstreams/](archive/workstreams/README.md).
