# Squallwright docs

Start with [cookbook.md](cookbook.md) if you have a request to make ("add an enemy", "reword the
tutorial"): it lists the exact files and steps for each kind of change.

## Roles
| Who | Owns |
|---|---|
| The owner | Direction and playtesting. Hub (Stormwatch) deploys and anything needing an account. |
| PM (main session) | The plan, contracts (`src/rules/types.ts`, `docs/architecture.md`, `docs/rules.md`), briefs, `DECISIONS.md`, `STATUS.md`, merges to `main`, the gate and the quality bar. Writes no game code. |
| Lanes (worktree agents) | The files their brief owns. They commit to their own `ws/*` branch and hand back a report. |
| Critic or panel (one per wave) | Plays the build cold and reports findings only. |

## Docs
| File | What |
|---|---|
| [design.md](design.md) | The current design: one doc, merged from the old design and casual vision (D-032 to D-053) |
| [cookbook.md](cookbook.md) | How to add a map, story line, enemy, hero, region or weather, ability tweak, copy change, achievement or sound |
| [rules.md](rules.md) | The exact rules; §0 (the casual rules) wins over later sections |
| [architecture.md](architecture.md) | Module contracts (C1–C12), boundaries, the view and title-backdrop contracts |
| [situations.md](situations.md) | The nine situations (the rules' first tests) plus the boss situations (101–104) |
| [DECISIONS.md](DECISIONS.md) | Every decision that changes the design or a contract (D-001 on) |
| [STATUS.md](STATUS.md) | Where things stand |
| [PLAN.md](PLAN.md) | Milestones, waves and what needs the owner |
| [engineering.md](engineering.md) | Toolchain, branches, the gate |
| [testing.md](testing.md) | Unit, scenario and e2e tests |
| [RELEASE.md](RELEASE.md) | The release checklist (gate, push, Pages, live smoke) |

Design notes for single features: [design/](design/) (battles13, bosses14, kit11, story13).
Module notes live beside the code: `src/*/README.md` (audio, content, fx, game, render, scenes,
stormwatch, ui).

## Research
| File | What |
|---|---|
| [research/engine.md](research/engine.md) | How to use the Thunderclap engine |
| [research/sibling-games.md](research/sibling-games.md) | What the finished games on the same engine do |
| [research/stormwatch.md](research/stormwatch.md), [stormwatch-integrations.md](research/stormwatch-integrations.md) | The Stormwatch hub |
| [research/discord-activities.md](research/discord-activities.md) | A Discord Activity wrapper |
| [research/render-spike.md](research/render-spike.md) | The render spike (2D vs 3D) |
| `research/casual-*.md`, `critic*-*.md`, `*-polish5.md`, `feel7-combat.md`, `artdir7-looks.md` | Audits and cold critiques from waves 4–7 |

## How lanes work
- The PM gives each lane a brief (owned files, goal, done-when). From wave 10 on, briefs live
  with the PM, not in the repo.
- One worktree per lane: `git worktree add -b ws/<lane> .claude/worktrees/<lane> main`. Commit to
  `ws/<lane>` only; `git merge main` into it before hand-back; never push or merge into `main`.
- Gate before hand-back: `pnpm check` and `pnpm build`, plus the e2e specs you touched under the
  lock (`node scripts/e2e-lock.mjs run -- pnpm exec playwright test <spec>`).
- Rules or contract changes are proposed to the PM as a DECISIONS line.

## Archive
- [archive/workstreams/](archive/workstreams/README.md): the 127 lane briefs and logs of waves
  0–9, with a one-line index.
- [archive/design-2026-12-18.md](archive/design-2026-12-18.md) and
  [archive/vision-casual.md](archive/vision-casual.md): the two design docs that design.md
  replaced.
- [archive/morning-report-casual.md](archive/morning-report-casual.md),
  [archive/morning-report-vibe.md](archive/morning-report-vibe.md): overnight wave reports.
