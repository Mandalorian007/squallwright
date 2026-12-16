# Status

## Now
2026-12-15: M2 is merged: the real board, HUD, run flow, four regions, music, offline, the Daily Squall, the tutorial and accessibility. Wave 4 is running: real runs wired into the shipped game, M3 region bosses, and critic and a11y fixes.

## What is checked, and how
- `pnpm gate` on main: build, check (499 unit tests) and e2e all pass.
- `pnpm balance -- 100`: the real route wins 49%.
- `pnpm perf`: battle p95 is 17.5-19.6 ms at 4x CPU on phone viewports. fx-heaviest is still over the gate (fx2 is fixing it).

## What nobody has tried
- Real phones (iOS Safari, Android Chrome).
- Real runs in the shipped build. main.ts still plays one battle (runwire is fixing it).

## Lanes (wave 4)
| Lane | Branch | State |
|---|---|---|
| board2 | ws/board2 | first pass merged (highlights, deploy tiles, Maelstrom and Engine, portrait tilt); running the critic and a11y render queue |
| runwire | ws/runwire | running: real runs, Continue, title music, update line, latency test fix |
| fx2 | ws/fx2 | running: flash governor, allocations, warm-up, rain follows the Almanac |
| hud3 | ws/hud3 | running: readout vs forecast, Cancel bounds, glass pips, labels, daily words, banner cadence |
| title-art | ws/title-art | running: procedural title backdrop |
| bot2 | ws/bot2 | running: bot finishes bosses, honest balance |
| bosses | ws/bosses | running: M3 Dredger, Anchor, Choir |
| words2 | ws/words2 | running: tutorial lines, records, consistency pass |

### Critic notes queued (wave 1)
- Units: the wrights read small next to the Drowned at phone scale. The heroes should be at least as tall as a beetle. Check this in the real board.
- Engine warm-pass warning ("vertex count of 0"): this is an upstream ask, and e2e filters that one message.
