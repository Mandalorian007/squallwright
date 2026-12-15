# Stormwright docs

## Roles
| Who | Owns |
|---|---|
| The user | Direction and playtesting. |
| PM (main session) | The plan, contracts (`src/rules/types.ts`, `docs/architecture.md`, `docs/rules.md`), briefs, `DECISIONS.md`, `STATUS.md`, merges to `main`, the gate and the quality bar. Writes no game code. |
| Lanes (worktree agents) | The files their brief owns. They commit to their own `ws/*` branch and hand back a log. |
| Critic (one per wave) | Plays the build cold and reports findings only. |

## Docs
| File | What | Written by |
|---|---|---|
| `design.md` | Canonical vision | the user (from the design artifact) |
| `situations.md` | Nine situations, which are also the rules' first tests | the user |
| `rules.md` | The exact rules, with every ambiguity resolved | rules-spec, accepted by the PM |
| `architecture.md` | Module contracts | rules-spec and foundation, accepted by the PM |
| `engineering.md`, `testing.md` | Toolchain, branches, gate, e2e | foundation |
| `PLAN.md`, `STATUS.md`, `DECISIONS.md` | Plan, state, decisions | PM |
| `research/` | Engine, sibling games, Stormwatch, render spike | research lanes |
| `workstreams/` | `_common.md` (every lane), `_waveN.md`, one brief and log per lane | PM (briefs), lanes (logs) |
