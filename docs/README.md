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
| [design.md](design.md) | Canonical vision | the user (from the design artifact) |
| [situations.md](situations.md) | The nine situations, which are also the rules' first tests, plus the three region-boss situations (101–103) | the user; bosses added by the bosses lane |
| [rules.md](rules.md) | The exact rules, with every ambiguity resolved, the region bosses included (R-11.7) | rules-spec, accepted by the PM (D-011); brought up to date by rulesdoc |
| [architecture.md](architecture.md) | Module contracts (C1–C11), boundaries, the view and title-backdrop contracts | rules-spec and foundation, accepted by the PM; brought up to date by rulesdoc |
| [engineering.md](engineering.md) | Toolchain, branches, the gate | foundation |
| [testing.md](testing.md) | Unit, scenario and e2e tests | foundation |
| [PLAN.md](PLAN.md) | Milestones and waves | PM |
| [STATUS.md](STATUS.md) | Where things stand | PM |
| [DECISIONS.md](DECISIONS.md) | Every decision that changes the design or a contract (D-001 on) | PM |

## Research
| File | What |
|---|---|
| [research/engine.md](research/engine.md) | How to use the Thunderclap engine |
| [research/sibling-games.md](research/sibling-games.md) | What the finished games on the same engine do |
| [research/stormwatch.md](research/stormwatch.md) | The Stormwatch hub |
| [research/render-spike.md](research/render-spike.md) | The render spike (2D vs 3D), with screenshots in `research/render-spike/` |

## Workstreams
Every lane has one brief with its log below it. Read [workstreams/_common.md](workstreams/_common.md) first.

| Group | Files |
|---|---|
| Common and waves | [_common](workstreams/_common.md) · [_wave0](workstreams/_wave0.md) · [_wave1](workstreams/_wave1.md) |
| Wave 0 | [foundation](workstreams/foundation.md) · [render-spike](workstreams/render-spike.md) · [rules-spec](workstreams/rules-spec.md) |
| Rules and content | [rules-core](workstreams/rules-core.md) · [content](workstreams/content.md) · [controller](workstreams/controller.md) · [bosses](workstreams/bosses.md) · [bay](workstreams/bay.md) · [regions](workstreams/regions.md) · [run-flow](workstreams/run-flow.md) · [runwire](workstreams/runwire.md) · [rulesdoc](workstreams/rulesdoc.md) |
| Board, effects, sound | [board](workstreams/board.md) · [board2](workstreams/board2.md) · [units](workstreams/units.md) · [fx](workstreams/fx.md) · [audio](workstreams/audio.md) · [music](workstreams/music.md) · [title-art](workstreams/title-art.md) · [perf](workstreams/perf.md) |
| HUD and shell | [hud](workstreams/hud.md) · [hud2](workstreams/hud2.md) · [hud3](workstreams/hud3.md) · [mobile-shell](workstreams/mobile-shell.md) · [battle](workstreams/battle.md) · [integrate](workstreams/integrate.md) · [tutorial](workstreams/tutorial.md) · [a11y](workstreams/a11y.md) · [offline](workstreams/offline.md) · [daily](workstreams/daily.md) |
| Words | [words](workstreams/words.md) · [words2](workstreams/words2.md) |
| Testing and review | [bot](workstreams/bot.md) · [bot2](workstreams/bot2.md) · [critic](workstreams/critic.md) |

Module notes live beside the code: `src/*/README.md` (audio, content, fx, game, render, scenes, stormwatch, ui).
