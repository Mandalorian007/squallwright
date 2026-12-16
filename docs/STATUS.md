# Status

## Now
2026-12-15: The shipped game plays real runs: title with backdrop, region map, battles, reward, core, record pages and end screens. The M3 region bosses (Dredger, Anchor, Choir) are in the rules, but their models and overlays are still in flight. Wave 5 has 10 lanes running.

## What is checked, and how
- `pnpm gate` on main (631a9bf): build, check (566 unit tests) and e2e (85) all pass.
- `pnpm balance -- 300`: the real route wins 51%, and bosses end most lost runs.

## Before the playtest link
- The board draws the Anchor's drag and the Choir's frost (board3), and the bosses have models (units2).
- critic2 finds no P0.
- `smoke:live` passes on Pages (ship).
- The fallback screen is in place for phones without WebGPU (fallback).

## Lanes (wave 5)
| Lane | State |
|---|---|
| fx2 | running: flash governor, allocations, warm-up, rain follows the Almanac, boss effects |
| board3 | running: drag and frost overlays (P0), occlusion, portrait sky |
| units2 | running: Dredger, Anchor and Choir models |
| audio2 | running: boss sounds and music, hand check |
| fallback | running: no-WebGPU screen, device loss, boot robustness |
| bosstune | running: Anchor danger, finer spawn knobs |
| critic2 | running: hand-played full-run critique |
| hud4 | running: boss tips, wounded, skip-final-turn root cause |
| perf2 | running: perf rows for title, run and bosses; per-frame caching |
| ship | running: live Pages smoke, boundary exemption, release checklist |

### Critic notes queued (wave 1)
- Units: the wrights read small next to the Drowned at phone scale. The heroes should be at least as tall as a beetle. Check this in the real board.
- Engine warm-pass warning ("vertex count of 0"): this is an upstream ask, and e2e filters that one message.
