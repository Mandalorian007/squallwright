# Status

## Now
2026-12-15: Wave 0 is merged: foundation, render-spike (3D diorama, D-010) and rules-spec (accepted, D-011). Wave 1 (M1, one true battle) launched with 9 lanes. Live site: title screen only.

## What is checked, and how
- `pnpm gate` on main: build, check (31 unit tests), and e2e (10 smoke tests) all pass.
- CI and Pages workflows pass on GitHub; the site returns 200.

## What nobody has tried
- Real phones (iOS Safari 26, Android Chrome).
- Frame rate in a headed window.

## Lanes
| Lane | Branch | State | Last hash |
|---|---|---|---|
| foundation, render-spike, rules-spec | (wave 0) | merged | 258d64e, 4efa5aa, f44f9d7 |
| rules-core | ws/rules-core | merged (follow-up running: glass economy) | 608aeed, 0664c4c |
| content | ws/content | merged | 06255d4 (+ D-015 3e1eb4f) |
| controller | ws/controller | merged | 836020a |
| board | ws/board | running | |
| units | ws/units | merged | 33c4039 |
| fx | ws/fx | merged | 95ef12d |
| hud | ws/hud | merged 8e14efa; follow-up running: phone layout, owns pause/result panels | |
| audio | ws/audio | merged | 99f1f77 |
| battle | ws/battle | running: fix event-shadow test, swap real fx/hud, D-021 | b35bc4d |
| mobile-shell | ws/mobile-shell | merged | c303391 |
| run-flow | ws/run-flow | running (wave 2): region choice, reward, upgrade, story, run end screens | |
| regions | ws/regions | running (wave 2): Gale Cliffs and Rime Fens maps, boss proposals | |
| tutorial | ws/tutorial | running (wave 2): Millrace teaching cues, pure module | |
| daily | ws/daily | running (wave 2): Daily Squall setup, streak, share text | |
| perf | ws/perf | running (wave 2): pnpm perf (phone viewports, 4x throttle), full-run soak | |
| music | ws/music | running (wave 2): region themes, boss music, stingers | |

### Critic notes queued (wave 1)
- Units: the wrights read small next to the Drowned at phone scale. The heroes should be at least as tall as a beetle. Check this in the real board.
- Engine warm-pass warning ("vertex count of 0"): this is an upstream ask, and e2e filters that one message.
