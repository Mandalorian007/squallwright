# foundation (wave 0) · Branch: ws/foundation · Base: main · Port: 5401
Owns: root config files (`package.json`, `pnpm-lock.yaml`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `biome.json`, `index.html`, `.gitignore`, `.nvmrc`), `scripts/**`, `.github/**`, `.claude/settings.json`, `tests/e2e/**`, `src/**` except `src/rules/**`, `docs/engineering.md`, `docs/testing.md`.
Everything else goes under Requests in your log. `src/rules/` belongs to rules-spec and `spikes/` belongs to render-spike: don't create files there.
Decisions: D-001, D-002, D-003, D-006, D-007, D-008.

**Goal:** a repo where any later lane can clone, `pnpm install`, `pnpm check`, `pnpm dev` and see a booted Squallwright title screen, and where every push to `main` deploys to https://mandalorian007.github.io/squallwright/.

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
   - Scenes: `title` (the name "Squallwright" in Big Shoulders Display over a deep-sea `#0c1819` field with a lamp-gold accent, plus a Start button) and an empty `battle` scene placeholder.
   - `src/stormwatch/config.ts` exports a hub URL of `null`.
   - Dev routes, inert in production: `?scene=<name>`, `?seed=<n>`, `?situation=<1-9>` (parsed only; the battle lane wires it) and `window.__sw` probe.
   - Folder skeleton with a short README per folder saying who owns it: `src/game/`, `src/scenes/`, `src/scenes/dev/`, `src/render/`, `src/fx/`, `src/ui/`, `src/audio/`, `src/content/`.
6. **e2e:** one smoke spec that boots, sees the title through the probe, clicks Start and sees the battle scene.
7. **Docs:** write `docs/engineering.md` (branches, worktrees, merge direction, the definition of done) and `docs/testing.md` (test layers, lock, ports, gate, the SwiftShader caveat), adapted from Graveward's.
8. **Deploy for real:** push nothing yourself. The PM pushes after merge. Make sure `pnpm build` output passes `check-dist`, and that the built `dist/index.html` opened from a sub-path (`/squallwright/`) loads its assets: test with `vite preview --base` or a static server under a sub-path.

**Done when:**
- `pnpm check`, `pnpm build` and the smoke e2e pass (under the lock).
- Screenshots of the title are taken at 1280×720 and 667×375 and read cold.
- Servers are stopped by PID.
- Work is in small commits with nothing uncommitted.

**Hand back** in the `## Log` below, plus a reply: branch, hash, per-item result, exact counts, verified vs assumed, what's not done and why, proposed decisions and requests.

## Log

### 2026-12-15: foundation, wave 0 (branch `ws/foundation`)

**What landed (files)**
1. **Toolchain:**
   - `package.json`: pnpm 10 pinned, engine `^2.2.1`, TS 7 strict, Vite 8, Vitest 5, Biome 2, Playwright (lock 1.66.0), and @fontsource Big Shoulders Display and Instrument Sans.
   - `pnpm-workspace.yaml` (the root is the only package).
   - Configs: `tsconfig.json` (game), `tsconfig.test.json` (unit tests, plus node types), `tsconfig.node.json` (configs, scripts, e2e), `tsconfig.rules.json` (`src/rules` with no DOM and no ambient types).
   - `vite.config.ts` (`base: './'`, `__APP_VERSION__`), `biome.json` (ignores `spikes/`), `globals.d.ts`, `.nvmrc`, `.gitignore`.
2. **Scripts:**
   - `scripts/check-boundaries.mjs`: rules purity, content layering, storage, network, and engine reach through public entries only.
   - `scripts/check-public.mjs`
   - `scripts/check-dist.mjs`: adds a root-absolute URL check for `index.html`.
   - `scripts/e2e-lock.mjs`
   - `scripts/gate.mjs`
   - Unit tests for the boundary, public and lock scripts.
3. **Biome hook:** `.claude/settings.json` formats each file an agent edits.
4. **CI:**
   - `.github/workflows/ci.yml`: check and build on every PR, and on pushes to `main` and `ws/**`.
   - `.github/workflows/pages.yml`: check, build, upload and deploy from `main`.
   - `.github/workflows/e2e.yml`: manual, SwiftShader.
5. **Boot shell:**
   - `index.html`: boot splash, sub-path-safe relative URLs, OG tags.
   - `src/main.ts`.
   - `src/game/`: `engine.ts`, `palette.ts`, `fonts.ts`, `styles.ts`, `routes.ts`, `dev.ts`.
   - `src/scenes/title.ts` and `src/scenes/battle.ts` (a placeholder).
   - `src/stormwatch/config.ts`: `STORMWATCH_HUB_URL = null`.
   - The unsupported-WebGPU screen is restyled in the palette and names Chrome/Edge, Safari 26, iOS 26 and Android 12.
   - READMEs in `src/{game,scenes,scenes/dev,render,fx,ui,audio,content,stormwatch}`.
6. **e2e:**
   - `playwright.config.ts`
   - `tests/e2e/{ports,fixtures,helpers}.ts`
   - `tests/e2e/smoke.spec.ts` (10 tests)
7. **Docs:** `docs/engineering.md` and `docs/testing.md`.
8. **Deploy check:** `pnpm build` ends in `check-dist`, and `smoke.spec.ts` loads the production build under `/squallwright/`.

**How to see it**
- `NODE_ENV=development pnpm exec vite --port 5401 --strictPort`, then open:
  - `/` for the title. Start, or Enter, opens the battle placeholder.
  - `/?scene=battle&seed=7&situation=3`
  - `/?nogpu` for the unsupported screen.
- `window.__sw.state()` in the console.
- To probe from Playwright on `127.0.0.1`, add `--host 127.0.0.1`: Vite binds `localhost` to `::1` only.

**Contracts exposed** (shell-owned; lanes may rely on them)
- `src/game/engine.ts`:
  - `type Action = 'confirm' | 'back'`
  - `type SwCtx = EngineCtx<Action, null>`
  - `engineOptions(root: HTMLElement, extra?: Partial<CreateGameOptions<Action, null>>): CreateGameOptions<Action, null>`
  - `GAME_TITLE`
  - Lanes add new actions here (shell-owned; ask).
- `src/game/routes.ts`:
  - `interface DevRoutes { scene: string | null; seed: number | null; situation: number | null; noGpu: boolean }`
  - `parseDevRoutes(search: string): DevRoutes`
  - `NO_ROUTES`
- `src/game/palette.ts`: `PALETTE` (the 11 named colours from `docs/design.md`) and `linearRgb(hex: string): { r: number; g: number; b: number }` for `frame.clearColor`.
- `src/scenes/battle.ts`:
  - `interface BattleOptions { seed: number | null; situation: number | null }`
  - `createBattleScene(ctx: SwCtx, opts?: BattleOptions): Scene<unknown, Frame, Camera>`. This is a placeholder for the battle lane to replace, keeping the signature.
- Dev scenes: `src/scenes/dev/<name>.ts` default-exports `(ctx: SwCtx, routes: DevRoutes) => Scene` and opens at `?scene=<name>` as `data-scene="dev:<name>"`.
- `window.__sw` (dev only): `{ state(): { scene, ready, version }, routes, ctx, start(), toTitle() }`. `window.__swOverflows()` ships in production, as Graveward's does.
- `#app[data-scene]` is one of `title`, `battle`, `dev:<name>` or `unsupported`. `#app[data-ready="true"]` is set once the loop runs.

**Gate (final, after `git merge main`, which was already up to date at ef677e0)**
- `pnpm gate` is green:
  - build: check-dist ok (7 files, 2 scripts); Stormwatch off.
  - check:
    - typecheck in 4 configs
    - Biome
    - boundaries: 27 files, 29 engine entry points
    - public: 69 files
    - vitest: **5 files, 31 tests passed**
  - e2e: `smoke.spec.ts` **10 passed** (6.4 s) under the lock.

**Verified**
- Title screenshots at 1280×720 and 667×375, the unsupported screen and the dev battle, all read cold. They are in `docs/design/screens/local/foundation/` (git-ignored).
- At both sizes:
  - The title fits.
  - Start is 44 px or more and inside the viewport.
  - The pixel at (8, h/2) is exactly `#0c1819`.
- No request leaves the origin; the fixture aborts any that tries.
- Both fonts load from the origin.
- Dev routes and `__sw` are inert in the build.
- The build boots under `/squallwright/`.
- The shared lock queued behind render-spike's measuring run as designed. Its spike copy uses the same lock file.
- **Scratch merge** of this branch with `ws/rules-spec` (177059a, `src/rules/rng*.ts`) and `ws/render-spike` (35ac822, `spikes/diorama`):
  - The rules files passed the rules tsconfig and boundaries, after the tsconfig split in 13a5723.
  - Vitest passed with 6 files and 38 tests.
  - Build and check-dist passed.
  - The spike was ignored by tsc, Biome, Vite and Vitest.
  - The rules files fail only Biome formatting (two long lines in `rng.test.ts`) until `pnpm fix` is run.
- Dev server on 5401: started, probed, and stopped by PID.

**Assumed (not verified)**
- The GitHub workflows have not run: nothing was pushed.
  - `pages.yml` needs Pages set to "GitHub Actions" in the repo settings.
  - SwiftShader in `e2e.yml` is the Graveward container recipe, untried here.
- A plain `pnpm install` inside `spikes/diorama` will climb to this root workspace once this branch merges. In a scratch copy it installed the game's packages and none of the spike's. `pnpm install --ignore-workspace` installs the spike's own packages correctly. render-spike's current `node_modules` is unaffected until it reinstalls.

**Proposed decisions**
- **Shared lock across games:** rename the shared lock to `thunderclap-e2e.lock` in all three games: Graveward, Hearthwild (which uses `hearthwild-e2e.lock` today) and Squallwright. One browser at a time per machine, whichever game. Until then Squallwright shares Graveward's file (D-008).
- **Tonemap:** the shell uses tonemap `none` so the palette reads as written (ACES crushed deep sea to near black). The board and render lane owns the battle's post settings.

**Open issues**
- `scripts/check-dist.mjs`'s header still cites "CLAUDE.md rule 6" from Graveward. The numbering is unchecked; it is cosmetic.
- The title is deliberately quiet: the field is flat deep sea, with no storm or board behind it yet. That waits for the render, fx and weather lanes.

**Requests**
- PM, at merge:
  - Run `pnpm fix` after merging `ws/rules-spec`, or ask that lane to format: `rng.test.ts` has two lines over 100 columns.
  - Tell render-spike, and any later spike, to install with `pnpm install --ignore-workspace` (or to add its own `pnpm-workspace.yaml`).
- PM: enable GitHub Pages with source "GitHub Actions" before the first push to `main`.
- PM: update `docs/STATUS.md` (PM-owned).
