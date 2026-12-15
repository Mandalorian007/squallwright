# Status

## Now
2026-12-15: Wave 0 running. foundation is merged (258d64e), gate green, deployed to https://mandalorian007.github.io/stormwright/ (title screen only). rules-spec and render-spike are still running.

## What is checked, and how
- `pnpm gate` on main: build, check (31 unit tests), and e2e (10 smoke tests) all pass.
- CI and Pages workflows pass on GitHub; the site returns 200.

## What nobody has tried
- Real phones (iOS Safari 26, Android Chrome).
- Frame rate in a headed window.

## Lanes
| Lane | Branch | State | Last hash |
|---|---|---|---|
| foundation | ws/foundation | merged | 258d64e |
| rules-spec | ws/rules-spec | running | |
| render-spike | ws/render-spike | merged | 4efa5aa |
