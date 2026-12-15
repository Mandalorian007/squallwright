# foundation (wave 0) · Branch: ws/foundation · Base: main · Port: 5401
Owns: root config files (`package.json`, `pnpm-lock.yaml`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `biome.json`, `index.html`, `.gitignore`, `.nvmrc`), `scripts/**`, `.github/**`, `.claude/settings.json`, `tests/e2e/**`, `src/**` except `src/rules/**`, `docs/engineering.md`, `docs/testing.md`.
Everything else goes under Requests in your log. `src/rules/` belongs to rules-spec and `spikes/` belongs to render-spike: don't create files there.
Decisions: D-001, D-002, D-003, D-006, D-007, D-008.

**Goal:** a repo where any later lane can clone, `pnpm install`, `pnpm check`, `pnpm dev` and see a booted Stormwright title screen, and where every push to `main` deploys to https://mandalorian007.github.io/stormwright/.

**Items**
1. **Toolchain** (copy and adapt from `~/repos/repos/graveward`; `docs/research/sibling-games.md` lists the files):
   - pnpm@10 with `packageManager` set, Node 22 (`.nvmrc`), TS strict with `@webgpu/types`, Vite with `base: './'`, Vitest, Playwright and Biome.
   - Depend on `@thunderclap-engine/engine@^2.2.1`.
   - Fonts: Big Shoulders Display and Instrument Sans via `@fontsource`. If one is missing, propose the closest substitute.
   - Map `@game/*` to `src/*`.
   - Exclude `spikes/**` from the app's tsconfig, Biome and Vite, but not from check-public.
2. **Scripts:** adapt `check-boundaries.mjs`, `check-public.mjs`, `check-dist.mjs`, `e2e-lock.mjs` and `gate.mjs`.
   - Boundaries: `src/rules/**` may import only `src/rules/**` and type-only `src/content/**`, with no engine, DOM or `Math.random`.
   - e2e ports: hash each worktree path into 5600–5999.
   - e2e lock: share the machine-wide lock path Graveward uses, if it is one, so the games don't fight over the GPU. Otherwise make one and propose making it shared.
   - `pnpm check` must pass on an empty `src/rules/`, and also once rules-spec's `types.ts` and `rng.ts` arrive.
3. **Hook:** add `.claude/settings.json` with Graveward's Biome PostToolUse hook.
4. **CI:** add `.github/workflows/pages.yml` (check, build, upload `dist`, deploy), modelled on Graveward's. Pages is already set to the "GitHub Actions" source. Also add `ci.yml` running check and build on pull requests and `ws/*` pushes, if Graveward has an equivalent.
5. **Boot shell:**
   - `src/main.ts` calls `createGame`, shows a WebGPU-unsupported screen in the game's palette (D-002), and runs a scene stack.
   - Scenes: `title` (the name "Stormwright" in Big Shoulders Display over a deep-sea `#0c1819` field with a lamp-gold accent, plus a Start button) and an empty `battle` scene placeholder.
   - `src/stormwatch/config.ts` exports a hub URL of `null`.
   - Dev routes, inert in production: `?scene=<name>`, `?seed=<n>`, `?situation=<1-9>` (parsed only; the battle lane wires it) and `window.__sw` probe.
   - Folder skeleton with a short README per folder saying who owns it: `src/game/`, `src/scenes/`, `src/scenes/dev/`, `src/render/`, `src/fx/`, `src/ui/`, `src/audio/`, `src/content/`.
6. **e2e:** one smoke spec that boots, sees the title through the probe, clicks Start and sees the battle scene.
7. **Docs:** write `docs/engineering.md` (branches, worktrees, merge direction, the definition of done) and `docs/testing.md` (test layers, lock, ports, gate, the SwiftShader caveat), adapted from Graveward's.
8. **Deploy for real:** push nothing yourself. The PM pushes after merge. Make sure `pnpm build` output passes `check-dist`, and that the built `dist/index.html` opened from a sub-path (`/stormwright/`) loads its assets: test with `vite preview --base` or a static server under a sub-path.

**Done when:**
- `pnpm check`, `pnpm build` and the smoke e2e pass (under the lock).
- Screenshots of the title are taken at 1280×720 and 667×375 and read cold.
- Servers are stopped by PID.
- Work is in small commits with nothing uncommitted.

**Hand back** in the `## Log` below, plus a reply: branch, hash, per-item result, exact counts, verified vs assumed, what's not done and why, proposed decisions and requests.

## Log
