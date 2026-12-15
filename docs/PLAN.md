# Plan

The vision is `docs/design.md`. The target is the full game it describes: three regions in any order plus the Drowned Bay, the three wrights with upgrades, the Almanac deck, all six Drowned, the storm-glass run, the Daily Squall, and phone-first play, polished enough to feel finished.

## User direction (verbatim)
- "I want you to build out this project to it's vision."
- "Github pages will be the delivery mechanism. thunderclap engine will be the key engine for the game."
- "YOU ARE THE PM."

## Milestones
| # | Milestone | Done when |
|---|---|---|
| M0 | **Foundation** | The scaffold, CI and Pages deploy are live and show a booting title. The exact rules spec and contracts are accepted. The render spike has settled D-005. |
| M1 | **One true battle** | One Reedwater battle is fully playable on desktop and phone: three wrights, Rain/Gust/Frost/Calm, beetles/spitters/shellbacks, the storm-glass, preview and undo. All nine situations pass as tests. |
| M2 | **Reedwater run** | The Reedwater region (several battles), Squall and Fog, the Siphon and Tidecaller, upgrades between battles, the Maelstrom boss, a win or loss screen and save/resume. |
| M3 | **Full run** | All three regions plus the Drowned Bay, the full route and story beats, all upgrades, audio and music. |
| M4 | **Daily and polish** | The Daily Squall, a tutorial-free first battle that teaches by layout, accessibility, a performance pass on phones, and a critic sign-off. |

Each wave ends with a critic pass. No build is shown to the user without measured headed frame times, a hand-played battle and a critic report.

## Waves
- **Wave 0** (`docs/workstreams/_wave0.md`): foundation, rules-spec, render-spike.
- **Wave 1** (M1): planned once wave 0 is merged. Likely lanes are rules-core, board, units, fx-weather, hud, input-camera, content-reedwater, audio and critic.
