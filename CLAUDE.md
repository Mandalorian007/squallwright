# Squallwright

A turn-based weather tactics game in the Into the Breach mold. Three squall-wrights defend a drowned coast on 8×8 isometric boards by reading the Almanac and aiming the weather. It runs in the browser on WebGPU, built on the Thunderclap engine (`@thunderclap-engine/engine` from npm), and ships on GitHub Pages (https://mandalorian007.github.io/squallwright/).

**Read first, in order:**
1. `docs/README.md` (the hub) and `docs/cookbook.md` (how to make each kind of change)
2. `docs/design.md` (the one current design; the old design and casual vision are in `docs/archive/`)
3. `docs/situations.md` (the nine situations, which are also the rules' first test cases)
4. `docs/rules.md` (exact rules) and `docs/architecture.md` (contracts)
5. `docs/engineering.md`
6. `docs/research/engine.md` (how to use the engine)
7. `docs/DECISIONS.md`
8. your brief (from the PM; lane notes of waves 0–9 are in `docs/archive/workstreams/`)

## Non-negotiables
1. **The rules are a pure, deterministic engine.**
   - `src/rules/` is plain TypeScript: no DOM, GPU, engine or `Math.random` imports. It runs in Node.
   - `applyAction(state, action) → { state, events }`, seeded via `src/rules/rng.ts`.
   - Previews and undo run the same code on a copy of the state.
   - Everything else may import rules; rules import nothing from the game. This is enforced by `pnpm check:boundaries`.
2. **The board tells the truth.** Every intent, push, chain, weather card and hazard the rules will resolve is shown before the player commits. If a preview and the result ever differ, that is a P0 bug.
3. **Casual first (D-032, `docs/design.md`).** The game is a bright "Storm Carnival" toy diorama. Glow and saturation are only for what you act on or react to (heroes, threats, houses, the primary button); scenery stays calmer than the actors. Accessibility and a cold casual player's comfort come first.
4. **Phone-first input.** Portrait phone is the primary layout, with 44 px minimum tap targets; landscape must still work.
5. **`pnpm check` and `pnpm build` pass** before you report done. No skipped or flaky tests; fix the cause.
6. **All art and audio are procedural** (code). No image, model or audio files. Fonts come from `@fontsource` packages (bundled, never fetched at runtime).
7. **Public repo.** No secrets, tokens, personal names, emails or home paths (`pnpm check:public`). No runtime network calls, except the optional Stormwatch hub URL in `src/stormwatch/config.ts`, (on since D-029: `https://opulent-cat-636.convex.site`, staging; `null` is the kill switch). Storage goes through the engine save store only.
8. **Performance:** 60 fps on an integrated GPU and on a mid-range phone viewport. No per-frame allocations in `update`/`render` hot paths.
9. **Stay in your lane.**
   - Edit only the files your brief owns. If you need a change elsewhere, write it under "Requests" in your workstream log and work around it.
   - Contracts (`src/rules/types.ts`, `docs/architecture.md`, `docs/rules.md`) and `docs/DECISIONS.md` are PM-only: propose changes, do not make them.
   - Worktree agents commit to their own `ws/*` branch only. Never merge into, rebase onto, push or force-push `main`; the PM merges. Bringing `main` into your own branch (`git merge main`) is fine and expected before hand-back.
10. **Dev-only routes** (`?scene=`, `?seed=`, `?situation=`, `?bot=1`, `window.__sw`) must be inert in production builds (`import.meta.env.DEV`).
11. **This machine exports `NODE_ENV=production`.** Start dev servers and e2e with `NODE_ENV=development`, or `import.meta.env.DEV` is silently false.

## Commands
- `pnpm dev`
- `pnpm check` (typecheck, lint, boundaries, public, unit tests)
- `pnpm build`
- `pnpm test:e2e` (Playwright, headed-capable WebGPU, under the machine-wide e2e lock)
- `pnpm gate:quick` (build, lint changed files, unit tests, smoke e2e: about a minute; for small changes)
- `pnpm gate` (build, check with `pnpm test:deep`, e2e; the PM runs it on merged main)
- `pnpm fix` (Biome autofix)

Use pnpm only, with Node ≥ 22. Start your own dev server on a port your brief gives you (`NODE_ENV=development pnpm exec vite --port <port> --strictPort`), and stop it by its PID when you are done.

## Conventions
- TypeScript strict. Biome: 2-space indent, single quotes, line width 100.
- Unit tests are colocated `*.test.ts` files (Vitest). Scenario tests for the nine situations live in `src/rules/situations/`.
- `@game/*` maps to `src/*`.
- Player-facing copy is plain words, sentence case and short. The world's nouns come from `docs/design.md` ("Words": heroes, the Drowned, weather, hearts).
- Decisions that change the design or a contract go in `docs/DECISIONS.md`, written by the PM.

## Engine
Use `@thunderclap-engine/engine` from npm at `^2.2.1`. The local clone at `~/repos/thunderclap-engine` is read-only: see `docs/guide/*.md`, `src/*/README.md`, `demos/tactics/` (iso board and picking) and `demos/arpg/` (3D iso, lights, particles).

Finished games on the same engine are also read-only references:
- `~/repos/repos/graveward` (3D, process, gate)
- `~/repos/last-rune` (bolt chains, Pages deploy)
- `~/repos/hearth-wild` (phone UI)

Engine bugs go back upstream as an "upstream ask" in your log, with a workaround that uses only the public API.
