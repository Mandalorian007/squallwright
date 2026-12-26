# Engineering

## Tooling
- pnpm 10 (`packageManager` is pinned), Node 22 or later (`.nvmrc`), TypeScript 7 in strict mode.
- Vite 8 with `base: './'`, so the build loads from any sub-path, such as `/squallwright/` on Pages.
- Vitest 5: tests sit next to their code as `*.test.ts` and run in Node by default. A test that needs the DOM starts with `// @vitest-environment happy-dom`.
- Playwright runs the e2e tests on headless WebGPU (see `docs/testing.md`).
- Biome lints and formats. A hook in `.claude/settings.json` formats each file as an agent edits it.
- `@game/*` maps to `src/*`.

| Command | Runs |
|---|---|
| `pnpm check` | typecheck (four configs, below), lint, `check:boundaries`, `check:public`, unit tests |
| `pnpm build` | typecheck, `vite build` to `dist/`, `check:dist` |
| `pnpm gate` | build, then check, then the e2e suite inside the lock (`docs/testing.md`) |
| `pnpm fix` | Biome with `--write` |

The typecheck runs four configs:
- `tsconfig.json` covers the game, without its tests.
- `tsconfig.test.json` covers the game's unit tests, which may also use `node:` modules (fixture files, golden values).
- `tsconfig.node.json` covers the configs, scripts and e2e.
- `tsconfig.rules.json` covers `src/rules/` with no DOM library and no ambient types, so the compiler rejects a browser global in the rules.

`spikes/` is out of all four, and out of Biome, Vite and Vitest. Each spike is a standalone package with its own `pnpm install`, not part of the workspace. `check:public` still scans the spikes.

## The checks
- **`check:boundaries`** (`scripts/check-boundaries.mjs`, D-004):
  - The engine is imported only through its public entry points.
  - `src/rules/` imports only `src/rules/`, plus `import type` from `src/content/`. No package, no engine, no DOM, no `Math.random`, `crypto`, `Date`, `performance` or timers.
  - `src/content/` imports only content and `src/rules/types.ts`.
  - Only `src/stormwatch/` imports the engine's network entries. No game file calls `fetch`, `WebSocket` and the like, or touches `localStorage` itself.
- **`check:public`**: the repo is public, so no emails, home paths or credentials, in any tracked or new file.
- **`check:dist`** fails a build that has:
  - dev-only code (the `__sw` probe, dev route reads, dev scene paths);
  - an unreplaced build-time global;
  - any address off the game's origin (except the Stormwatch hub's origin, on since D-029);
  - a root-absolute URL in `index.html`.

## Branches and worktrees (D-007)
- `main` is always green and always deployable. Pages deploys from it. Only the PM merges into it.
- Each lane works in a fresh worktree under `.claude/worktrees/<lane>`, on its own branch (`ws/<lane>` or `ws/w<N>-<lane>`), cut from current `main`.
- A lane never merges into, rebases onto or pushes `main`. It never force-pushes, never pushes at all unless its brief says so, and never touches another worktree.
- **Merge direction:**
  - `main` goes into the lane: before hand-back the lane runs `git merge main` into its branch, resolves conflicts in its own files and re-runs the gate.
  - The lane goes into `main` only through the PM, with `--no-ff`, as "Merge ws/<lane>: <player-facing change>", and only after the gate passes on the merged result.
- In a fresh worktree, run `pnpm install` first.
- Dev servers use the port in your brief, with `--strictPort` and `NODE_ENV=development`. This machine exports `NODE_ENV=production`, which turns the dev routes off.
- Stop only the processes you started, by PID.
- **Machine contention:** a lane runs `pnpm check`, one `pnpm build` and only its own e2e specs. Never run the full suite: the PM runs it on merged `main`.
- **Commit early and often**, in small, descriptive commits. Committed work survives a lane running out of budget; uncommitted work is lost.
- **Contracts** are PM-only: `src/rules/types.ts`, `docs/architecture.md`, `docs/rules.md` and `docs/DECISIONS.md`. To change one, propose the exact diff in your hand-back.

## Definition of done (every lane)
1. The brief's deliverables exist and work in the running game, not only in tests.
2. `pnpm check` and `pnpm build` pass in your worktree, and so do your own e2e specs under the lock. New logic has unit tests; rules have thorough ones.
3. No console errors or warnings in a run, and no per-frame allocations in hot paths.
4. You have looked at it: screenshots at 390×844 (portrait phone, the layout we judge) and one landscape size, saved outside the repo or in `docs/design/screens/local/<lane>/` (git-ignored), read cold as a first-time player, with the problems you saw fixed.
5. `main` is merged into your branch and the gate passes again.
6. Your hand-back report to the PM covers (before wave 10 this was a `## Log` in the brief, now in `docs/archive/workstreams/`):
   - what landed (files);
   - how to see it (route);
   - the contracts you expose, with exact signatures;
   - what is verified and what is assumed;
   - the decisions you propose;
   - open issues and requests.
7. Everything is committed on your branch.
