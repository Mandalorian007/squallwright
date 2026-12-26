# Wave 1: M1, one true battle

**Goal (M1):** one Reedwater battle is fully playable on desktop and phone, with all three wrights, Rain, Gust, Frost and Calm, beetles, spitters and shellbacks, the storm-glass, preview and undo. All nine situations pass as tests. It must look like `docs/design.md` (dark wet slate, lamp light, a black sea; D-010), not like a prototype.

Every lane runs in parallel from main `d3adc6a`. The contracts already exist:
- C1–C10 in `docs/architecture.md` and `src/rules/types.ts`
- C11 (the view layers) in `src/game/view.ts`

Build against those signatures. When another lane's work isn't on main yet, use your own stub behind the contract. Merge `main` into your branch whenever the PM says new work has landed.

| Lane | Branch | Port | Owns | Delivers |
|---|---|---|---|---|
| rules-core | ws/rules-core | none | `src/rules/**` except `types.ts` and `rng.ts`; `docs/situations.md` | C2 `createRules`, all of R-1 to R-15, the Drowned AI, the nine situations as passing tests, a replay determinism test, a perf bench |
| content | ws/content | none | `src/content/**` | C6 data for the 3 wrights, abilities and upgrades, the 6 Drowned, the Reedwater region (maps, deck, enemy pool), and a validating loader |
| controller | ws/controller | none | `src/game/controller/**`, `scripts/check-boundaries.mjs` | C10 controller, save and resume (C8), history and replay, a seeded bot, and a soak test |
| board | ws/board | 5411 | `src/render/**` except `src/render/units/**`; `src/scenes/dev/board.ts` | C11 `RenderLayer`: the diorama, all tile types, houses, camera, picking, see-through, selection, telegraphs, preview drawing and board event playback |
| units | ws/units | 5412 | `src/render/units/**`; `src/scenes/dev/units.ts` | Procedural models and animation poses for the 3 wrights and 6 Drowned that pass the silhouette test, plus a gallery |
| fx | ws/fx | 5413 | `src/fx/**`; `src/scenes/dev/fx.ts` | C11 `FxLayer`: rain, wet sheen, gust, frost, fog, squall marks, Bolt strikes, chain arcs, splashes, impacts, deaths, house hits and the Engine |
| hud | ws/hud | 5414 | `src/ui/**`; `src/scenes/dev/hud.ts` | C11 `UiLayer`: Almanac card, storm-glass, unit cards, ability bar, preview readout, end turn, undo, rewind, skip, inspect and the turn banner, all phone-first |
| audio | ws/audio | 5415 | `src/audio/**`; `src/scenes/dev/audio.ts` | C11 `AudioLayer`: procedural sound for every event, UI cues, storm ambience and a battle music bed |
| battle | ws/battle | 5416 | `src/scenes/*.ts` except `title.ts`; `src/main.ts`; `tests/e2e/battle*.spec.ts` | The battle scene: wiring controller → layers, input (tap, select, move, act, hold to see through), the event queue with skip, `?situation=`, title → battle → result |

**Not in wave 1:** the critic. It is launched by the PM once board, hud and battle have merged.

**Shared files:**
- `package.json` dependencies: none should be needed. Ask under Requests.
- `src/rules/types.ts`, `src/rules/rng.ts`, `src/game/view.ts` and `docs/architecture.md`: PM only.
- `src/game/*.ts` outside `controller/`: PM. Ask for palette entries under Requests.

**Merge order:** as lanes finish, each after a green gate on the merged result. The battle lane integrates last and keeps merging main.
