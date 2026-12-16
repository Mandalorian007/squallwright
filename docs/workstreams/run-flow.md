# Workstream: run-flow (wave 2)

Worktree `.claude/worktrees/run-flow`, branch `ws/run-flow`. Dev port 5418 (`NODE_ENV=development pnpm exec vite --port 5418 --strictPort --host 127.0.0.1`). Follow `docs/workstreams/_common.md` fully.

## Brief

**Goal.** Build every screen between battles in a run, so a run plays as D-013/D-014 describe: a run is 3 regions, each with 2 battles plus a boss, then the Bay. Read RunState and RunStage in src/rules/types.ts, and src/rules/run.ts with its applyAction run actions.

Screens to build:
- **chooseRegion:** a region map with the regions not yet done, their blurbs, and the region's weather deck shown as cards.
- **reward:** after a win, show the glass mended (D-020: +1 for a win, +2 for a clean win) and the reward choices, including "Mend the glass".
- **upgrade:** spend a charge core on a wright's upgrade. Show each upgrade's plain-words effect, from content.
- **Story page:** one guild record page per region boss.
- **Run won and run lost screens:** totals from RunState.totals.
- A run-progress strip: region, then battle N of 3.

Phone-first:
- Design for 844×390 and 667×375 landscape, and keep 390×844 portrait fully usable.
- Tap targets are at least 44 px. Respect the safe-area CSS vars `--sw-safe-*`. Nothing may depend on hover.
- Follow the palette and the three-lights law in docs/design.md and src/game/palette.ts. Fonts come from the existing @fontsource setup.
- Each screen should take a few seconds, because sessions are short (D-014).

**Owns:**
- src/scenes/run/** (DOM/CSS overlays plus scene glue)
- src/scenes/dev/run.ts, a `?scene=run` dev gallery that walks every stage on real rules via createRules(loadContent()), with a seeded newRun
- tests/e2e/run-flow.spec.ts
- this workstream doc

Do NOT edit:
- src/scenes/battle.ts, title.ts or main.ts, which the battle lane owns and is editing now.
- src/ui/**, which belongs to the hud lane.
- rules or content.

Expose a factory such as `createRunFlow(ctx, deps): { show(state): void; onAction(fn): () => void; dispose() }` that dispatches run Actions through the controller (src/game/controller). The PM will wire it between battles. Check how `?scene=` dev routes are registered (src/game/routes.ts, src/game/dev.ts). If registration needs a file you don't own, write a Request and say exactly what line is needed.

Rules may still be changing: rules-core is adding glass mending and a "mend" reward now (D-020). Code against types.ts as it stands on main, and degrade gracefully for reward kinds you don't know. Write any needed rules additions under Requests.

Look at your screenshots cold at all four viewports (844×390, 667×375, 390×844, 1280×720), and check `__swOverflows` if it exists.

Gate: `pnpm check` and `pnpm build`, plus your own e2e under the lock. Commit on ws/run-flow only, and never touch main. Hand back a concise report: what you built, the wiring the PM needs, Requests, and gaps.

## Log
