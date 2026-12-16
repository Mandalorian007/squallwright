# Sibling games: how real games consume Thunderclap (research, 2026-12-15)

_A read-only review of the three local games on `@thunderclap-engine/engine`, written to scaffold Squallwright. The engine API itself is covered in `engine.md` (another lane); this file is about **practice**: scaffold, process, tests, deploy, and the scars._

Games reviewed:

| Game | Path | Kind | Started | State |
|---|---|---|---|---|
| **Graveward** | `~/repos/repos/graveward` | 3D isometric survivors ARPG | 2026-12-14 (M0 commit `3e73e46`) | Live on Pages; 297 commits in ~2 days |
| **The Last Rune** | `~/repos/last-rune` | Gem-circuit board puzzle (2D design space, custom WGSL) | Nov 2026 | v1.3.0, live on Pages, also itch + Electron desktop |
| **Hearthwild** | `~/repos/hearth-wild` | 2D picture-book action RPG (canvas-baked sprites) | Dec 2026 | Live on Pages |

Legend: **VERIFIED** = I read it at the cited path (or ran a read-only command). **INFERRED** = my reading or recommendation, not stated in the source.

---

## 1. Project scaffold

### Common to all three (VERIFIED: each `package.json`, `pnpm-workspace.yaml`)
- **pnpm 10.27.0**, pinned as `"packageManager": "pnpm@10.27.0"`; `"engines": {"node": ">=22"}`; `"type": "module"`, `"private": true`, MIT.
- **Engine from npm, semver range**: `"@thunderclap-engine/engine": "^2.2.1"`. Not `file:`, not `link:`, not git. Installed: 2.2.1 in Graveward and Hearthwild, 2.2.0 in Last Rune's `node_modules` (lockfile older). Local engine clone and npm latest are both 2.2.1 (VERIFIED: `thunderclap-engine/package.json`, `npm view`).
  - Why npm and not link: Hearthwild D-00x "npm (not a local link) so CI and Pages build anywhere" (VERIFIED `hearth-wild/docs/DECISIONS.md` line ~26). Last Rune moved from an in-repo engine to npm in D-052.
  - The engine's `pnpm create-game` writes a `link:` dependency; swap it for the npm range (VERIFIED `graveward/docs/research/engine-cliff-notes.md` §1).
- **`pnpm-workspace.yaml` with `packages: ['.']`**: a single-package repo. The file exists only so a git worktree nested inside another checkout does not climb to the outer workspace (VERIFIED comment in all three).
- **Dev deps (identical versions)**: `@biomejs/biome ^2.6.4`, `@playwright/test ^1.64.1`, `@types/node ^26.6.6`, `@webgpu/types ^0.1.74`, `happy-dom ^21.0.4`, `tsx ^4.23.15`, `typescript ^7.0.2`, `vite ^8.3.5`, `vitest ^5.0.5`. Last Rune adds `@axe-core/playwright`, `electron`, `electron-builder`, `@thunderclap-engine/host-electron`.
- **Fonts bundled via `@fontsource/*`** (Graveward: `cinzel`, `alegreya-sans`; Hearthwild: `im-fell-english`, `alegreya-sans`). Never fetched at runtime; `check-dist` fails on `fonts.googleapis.com`.
- **No runtime frameworks** (Last Rune D-008). UI is DOM via the engine's `ui` (`h()`, `button()`, panel stack).

### package.json scripts (Graveward, VERIFIED `graveward/package.json`)
```json
"dev": "vite",
"build": "pnpm typecheck && vite build && node scripts/check-dist.mjs",
"preview": "vite preview",
"typecheck": "tsc --noEmit && tsc --noEmit -p tsconfig.node.json",
"test": "vitest run --passWithNoTests",
"test:watch": "vitest",
"test:e2e": "playwright test",
"lint": "biome check .",
"format": "biome format --write .",
"fix": "biome check --write .",
"check": "pnpm typecheck && pnpm lint && pnpm check:boundaries && pnpm check:public && pnpm test",
"check:boundaries": "node scripts/check-boundaries.mjs",
"check:public": "node scripts/check-public.mjs",
"e2e:lock": "node scripts/e2e-lock.mjs status",
"check:dist": "node scripts/check-dist.mjs",
"gate": "node scripts/gate.mjs",
"social": "node scripts/social/social.mjs"
```
Hearthwild is the same shape plus `test:e2e:fast` / `test:e2e:full` projects and `gate: tsx scripts/gate.ts`. Last Rune has no `check:public`, no `check:dist`, no `gate`, but has `baseline` (screenshot diff), `audio:check`, `puzzle` (tsx tool), and `desktop:*`.

### TypeScript (VERIFIED `graveward/tsconfig.json`, `tsconfig.node.json`)
- `tsconfig.json`: ES2022, `module: ESNext`, `moduleResolution: Bundler`, `lib: [ES2022, DOM, DOM.Iterable]`, **`types: ["@webgpu/types", "vite/client"]`** (without `@webgpu/types` you get "Cannot find name GPUDevice"), `strict`, `noUnusedLocals/Parameters`, `noFallthroughCasesInSwitch`, `isolatedModules`, `resolveJsonModule`, `skipLibCheck`, `noEmit`, `paths: {"@game/*": ["./games/<name>/*"]}`; include `globals.d.ts`, `games`, `tests/unit`.
- `tsconfig.node.json`: `types: ["node"]`, `allowJs`, includes `vite.config.ts`, `playwright.config.ts`, `scripts`, `tests/e2e`.
- `globals.d.ts` declares `__APP_VERSION__` and `__APP_COMMIT__`.

### Vite (VERIFIED `graveward/vite.config.ts`)
- `import { defineConfig } from 'vitest/config'`: one file configures Vite and Vitest.
- **`base: './'`**: all asset URLs relative, so the same `dist/` works at `/<repo>/` on Pages, in itch's iframe, and from disk in Electron. All three do this.
- `define: { __APP_VERSION__, __APP_COMMIT__ }` built from `package.json` version + `GITHUB_SHA` (CI) or `git rev-parse --short=7` (local) or `"dev"`.
- `resolve.alias: { '@game': ./games/<name> }`.
- `server.watch.ignored`: the checkout's own `.claude` (by full path, not a `**/.claude/**` glob, because a worktree lives inside `.claude/worktrees/` and a glob would stop its dev server seeing edits), `test-results`, `docs`, `dist`.
- `build`: `target: 'es2022'`, `assetsInlineLimit: 4096`, and **`rolldownOptions.output.codeSplitting.groups`** that split three parallel chunks: `engine` (`/node_modules[\\/]@thunderclap-engine[\\/]/`, stays cached across game releases), `rules` (`games/<name>/(rules|content)/`), and the rest.
- `test.include: ['games/**/*.test.ts', 'tests/unit/**/*.test.ts', 'scripts/**/*.test.ts']`, `testTimeout: 30_000`.

### Biome (VERIFIED `graveward/biome.json`)
VCS-aware (uses `.gitignore`), ignores `dist`, `pnpm-lock.yaml`, `*.md`; formatter 2 spaces, width 100, single quotes, semicolons; linter `recommended` with `style.noNonNullAssertion: off`; organizeImports on. **`.claude/settings.json` has a PostToolUse hook** that runs `pnpm exec biome check --write` on every file an agent Edits/Writes (VERIFIED `graveward/.claude/settings.json`), so formatting never fails the gate.

### Folder layout (VERIFIED: `graveward/docs/architecture.md` §Folders, directory listings)
```
index.html                 <main id="app"> + an HTML-only boot splash; loads games/<name>/main.ts
globals.d.ts
games/<name>/
  main.ts                  boot: createGame, then the shell
  rules/                   PURE TS sim (no DOM/GPU/engine); rules/types.ts + rules/rng.ts are PM-owned
  content/                 data + copy (imports only content/ and rules/types.ts)
  game/                    ctx, flow, save, settings, input bindings, touch, pause-audio, fonts, dev handle
  scenes/                  title, run scene, pause, end; scenes/dev/<lane>.ts galleries
  art/  fx/  ui/  audio/   presentation, one lane each
  stormwatch/              the only folder allowed to talk to the network
scripts/                   check-boundaries, check-public, check-dist, e2e-lock, gate (+ *.test.ts)
tests/e2e/                 ports.ts, fixtures.ts, helpers.ts, *.spec.ts
public/                    apple-touch-icon.png, social.jpg (both generated by `pnpm social`)
docs/                      README, PLAN, STATUS, DECISIONS, architecture, engineering, testing,
                           design/, research/, workstreams/
```
The **rules / presentation split** is identical in all three and is enforced by script, not review (§3). Last Rune adds `shaders/` (WGSL strings) and `boot-host.ts` (the only Electron import).

---

## 2. How they use the engine at runtime

### Boot (VERIFIED `graveward/games/graveward/main.ts`; same pattern in Hearthwild and Last Rune per `hearth-wild/docs/engine-conventions.md`)
1. `import './game/fonts'` first.
2. `const engine = await createGame(engineOptions(root, {...}))` with `crash: true`. **Returns `null` without WebGPU**; the engine has already shown its unsupported screen, so just return.
3. Extend the engine ctx with `Object.assign` into a game ctx (`flow`, `settings`, `panels`, …): "One `createGame` call, one ctx".
4. Dev-only: `?scene=<name>` lazy-loads `scenes/dev/<name>.ts` via `import.meta.glob` (no registry; each lane drops a file).
5. `engine.loop.start()`, remove the HTML boot splash, set `#app[data-ready="true"]`.
6. `main().catch(...)` → `installCrashScreen({root, title, reload}).report(err, {fatal: true})` for throws outside `createGame`.
- `#app` carries `data-version`, `data-ready`, `data-scene`, `data-paused`: the e2e suite waits on these.
- `engineOptions` includes `design: {width: 1920, height: 1080}`, `save: (host) => createGameSave({host})`, `styles`, `theme`, `input: {bindings, buttonKeys}`, `post`, and `particles: withParticles({...})` (particles are **opt-in since engine 2.0**; no option, no `ctx.particles`) (VERIFIED cliff notes §1–2).

### Scenes and flow (VERIFIED graveward `architecture.md`, hearth-wild `engine-conventions.md`)
- `Scene` = `enter/exit/pause/resume/update(dt=1/60)/render(frame, camera, alpha)`; only the top scene updates; `transparent: true` overlays draw the scene below (pause, choice panels).
- **One `GameFlow` object owns every scene change and every save write** (all three).
- The run scene does: input → rules `step` → `drainEvents(out)` into a caller-owned array → fx/hud/sound `onEvents` → render reads the rules' **view** (struct-of-arrays, preallocated). "A visual that disagrees with the rules is a bug in the visual."
- Contracts are code stubs with final signatures written at M0 (`rules/types.ts`, `createRun`, `createWorldArt`, `createFx`, `createHud`, `createSound`, bot), numbered C1–C17 in `architecture.md`.

### Drawing the world: three different approaches
| | Graveward | Last Rune | Hearthwild |
|---|---|---|---|
| Projection | 3D perspective, high pitch "iso" (`camera.setPerspective(38–40°)`, `lookAt` each frame) | 2D design space 1920×1080, draw order = submission order | 2D, y-sorted sprites on a painted backdrop |
| Geometry | `geom` builders → `renderer.createMesh`, `createStandardMaterial`, **`InstanceList` for crowds** | sprites/quads + **custom WGSL materials** (`shaders/*.ts`: stone, gem refraction, storm, bolts) | Canvas2D painters **baked at boot into sprite atlases** (3 "boil" variants), light-map pass |
| Post | bloom, vignette, grade via `post` | bloom, god rays | light bloom |
| Source | VERIFIED `graveward/docs/DECISIONS.md` D-002 | VERIFIED `last-rune/docs/architecture.md` C5/C7 | VERIFIED `hearth-wild/docs/DECISIONS.md` (~line 31) |

**None of the three draws an isometric tile board.** The closest reference for Squallwright's 8×8 board is the engine's own **`thunderclap-engine/demos/tactics/`** (VERIFIED `README.md`): diamond tiles painted on a canvas atlas at boot, elevation as stacked risers, everything as sprites of one material in painter's order (`tx + ty`), Dijkstra move overlay, `ui.anchors` damage captions, `createFlowField` AI, and an iso-inverse pointer pick that tries each elevation top-down. It notes `createTileLayer` cannot stagger a diamond or lift tiles, so it uses a sorted sprite list. (Engine lane should cover the API; flagged here because it changes the template choice for *rendering*.)

**Last Rune is the closest *gameplay-shape* sibling** (INFERRED): a turn-based board where the rules return a deterministic **render trace** (`simulate()` → ordered bolt segments `{from, to, charge, colour, t0, t1}`) that the view animates as a lightning ribbon (VERIFIED `last-rune/docs/architecture.md` C2). That is almost exactly Squallwright's "chain lightning through wet tiles" problem, and its `scenes/altar/` handles cell picking, drag/tap/long-press on touch, hover previews and a "strike" timeline.

### UI / HUD (VERIFIED cliff notes §2, engine-conventions.md, graveward `ui/`)
- DOM overlay, never engine-drawn text. Panels through **`ctx.ui.stack.push`** (focus trap, Esc / pad B closes, PadNav). Built with `h()`/`button()`.
- Hearthwild rule (D-044): every panel via `openPanel`, 44 px minimum targets, last button row pinned, "More below" cue.
- HUD writes are cached (only touch the DOM when a value changes).
- An overflow probe `window.__<x>Overflows()` **ships in every build** and the e2e fixture fails any test that overflows.
- Graveward hit an engine limit: a panel cannot exceed 90% of the view (overridden with `:has()`).

### Input, touch, camera
- **Actions, not keys**: named actions bound via engine `Binding`s (`{key}`, `{padButton}`, `{padAxis}`, `{gesture:'tap'}`); `buttonKeys` lists keys that still reach the game while a DOM button has focus.
- **Touch is an action source**, never scene logic. Graveward uses the engine's `createTouchZones` (floating left stick) (VERIFIED `graveward/game/touch.ts`). Hearthwild built its own DOM touch layer via `input.addActionSource` because "the canvas is letterboxed, so on a phone a third of the thumb's reach is outside it" (VERIFIED `hearth-wild/games/hearthwild/ui/touch.ts` header). Last Rune does pointer + long-touch on cells (`scenes/altar/altar-edit.ts`).
- Phones: Last Rune uses the engine surface **cover fit** with per-scene crop bands (`FILL_BANDS`, D-040) instead of letterboxing; that was an upstream ask that landed in engine 1.2.0.
- Camera: mutate `ctx.camera` in place (`setPerspective`, `lookAt`), never replace it. Graveward mirrors its camera constants into `rules/view.ts` so the sim knows what is on screen. None of the three uses an orthographic camera (INFERRED from grep: no `ortho` calls).
- Gotchas (VERIFIED): Esc that closes a panel is still held next tick and reopens it; swallow until release, not by timer. Held input must not cross a scene change. While a modal panel is up the engine blocks input, and a key held through the block reads as *held*, never *pressed*, after.

### Audio (VERIFIED `graveward/audio/bank.ts`, `last-rune/audio/bank.ts`)
All procedural: each sound is an engine `SoundSpec` (oscillators, seeded noise, envelopes, filters) rendered once to a buffer with `OfflineAudioContext`. Banks are pure data with Node tests. Buses `music`/`sfx`/`ui`; unlock and hide-pause are the engine's; in-game pause uses `ctx.audio.pause()/unpause()` (`game/pause-audio.ts`). Graveward adds a rate gate and voice pool so a crowd does not machine-gun.

### Assets
- **No image, model or audio files** in any game (CLAUDE.md non-negotiable in all three). Art is code: `geom` meshes, WGSL, or Canvas2D painters baked to atlases at boot.
- The only binaries are `public/social.jpg` (1200×630) and `public/apple-touch-icon.png` (180×180), **generated by `pnpm social`** from the game itself (Graveward `scripts/social/social.mjs`; Hearthwild/Last Rune a Playwright config under `scripts/cover/`). Index.html carries OG/Twitter tags with absolute Pages URLs and an inline-SVG favicon (no `/favicon.ico` request).
- Fonts via `@fontsource` imports; index.html preloads the display face from `./node_modules/@fontsource/...` so Vite hashes it.

### Saves, network, Stormwatch
- One `createSaveStore({game, slot, version, migrations, defaults, schema, host})`; nothing else may touch `localStorage` (boundary check). Show `persistent === false` and `loadResult === 'recovered'` to the player.
- All three report to the **Stormwatch** hub (`https://opulent-cat-636.convex.site`) via the engine's `stormwatch`/`events` entries, from `games/<name>/stormwatch/` only; `config.ts` holds `STORMWATCH_HUB_URL` (null = kill switch) and `STORMWATCH_GAME_ID` (permanent once the hub sees it). e2e routes the hub origin to an in-test stand-in; dev servers only talk to a fake hub via `?sw_hub=`. Hub-side changes are "the user's to do or to approve, never an agent's" (VERIFIED `graveward/docs/stormwatch.md`). Relevant because Squallwright plans a Daily Squall via Stormwatch.

---

## 3. Testing

### Layers (VERIFIED `graveward/docs/testing.md`)
| Layer | Where | Tool |
|---|---|---|
| Rules unit + determinism | `rules/**/*.test.ts` | Vitest (Node) |
| Sim (bot plays whole seeded runs; invariants; step-cost budget) | `rules/sim.test.ts`, `game/budget.test.ts` | Vitest |
| Content (ids unique, copy present) | `content/*.test.ts` | Vitest |
| Render on fake GPU (no validation errors, draw-call budget) | `art/**`, `fx/**` | Vitest + `@thunderclap-engine/engine/testing` (`createFakeDevice`, `fakeRendererGpu`) |
| UI | `ui/**/*.test.ts` with `// @vitest-environment happy-dom` | Vitest |
| e2e | `tests/e2e/*.spec.ts` | Playwright, headless Chromium WebGPU |

Scale: Graveward ~1140 unit tests / 101 test files, 56 e2e specs; Hearthwild ~1035 unit tests in <10 s.

### Playwright (VERIFIED `graveward/playwright.config.ts`)
- Chromium flags: `--enable-unsafe-webgpu`; `+ --use-angle=metal` on macOS; `+ --use-angle=swiftshader --enable-features=Vulkan --use-webgpu-adapter=swiftshader` on Linux. Override with `E2E_CHROMIUM_ARGS`.
- **Two web servers**: production `pnpm build && vite preview` (what players get) and the dev server with **`env: { NODE_ENV: 'development' }`** for dev routes (`?scene=`, `?seed=`, `?bot=1`, `window.__gw`).
- `workers: CI ? 1 : 2`, `retries: 0`, `forbidOnly` on CI, 1280×720 viewport, `reuseExistingServer: false`.
- `fixtures.ts`: fails a test on any console error, page error, `[layout]` warning, or overflow; routes the Stormwatch origin to a stand-in.
- `helpers.ts`: `boot(page, query, {dev})` waits on `#app[data-ready="true"]`; `tap(page, key)` holds a key across **two frames**; `armed(page, kind)` waits for a panel's `data-arming` to clear; `shot()` writes to git-ignored `docs/design/screens/local/`. Wait on state (`expect.poll` on `window.__gw.state()` or `data-*`), never on sleeps or frame counts.

### Port hashing (VERIFIED `graveward/tests/e2e/ports.ts`)
Bases **5300 (preview) / 5301 (dev)**; offset 0 for the main checkout, else `sha1(worktree root) % 50 * 2`, then moved to the first free pair (probed in a child process: connect on 127.0.0.1 and ::1, then bind). Written back into `process.env.E2E_PORT_OFFSET` so workers and webServer commands agree. `E2E_PORT_OFFSET` forces one. Hearthwild uses the same 5300 base; Last Rune uses bases 4173/5175/6290 with offsets of 10 (VERIFIED `last-rune/tests/e2e/port-offset.ts`). Agents' own dev servers: `--port <5400-5999> --strictPort`.

### The e2e lock (VERIFIED `graveward/scripts/e2e-lock.mjs`, `hearth-wild/tests/e2e/kit/queue.ts`)
- One browser run at a time on the machine. `playwright.config.ts` calls `takeTurnSync()` in the main process only (`TEST_WORKER_INDEX === undefined`) **before** the build and servers start.
- Lock file `<tmpdir>/graveward-e2e.lock` (Hearthwild: `<tmpdir>/hearthwild-e2e.lock`). Holds pid, checkout, start time. Dead holder, lock older than 45 min, or half-written file is taken over. Waiters print who they wait on every 30 s.
- `node scripts/e2e-lock.mjs status`; `node scripts/e2e-lock.mjs run -- <cmd>`; env `E2E_NO_LOCK=1` (CI only), `E2E_LOCK_WAIT_MINUTES` (40), `E2E_LOCK_STALE_MINUTES` (45), `E2E_LOCK_FILE`.
- Hearthwild's gate also **refuses to start when the machine is busy** (`tests/e2e/kit/machine.ts` scans `ps` for other checkouts' Playwright and Vite) and re-runs each failed browser test alone as a labelled "re-check".
- Last Rune has **no lock and no gate** (it predates the lesson).
- **Note (INFERRED):** the lock files are per-game, so a Graveward run and a Squallwright run would not queue against each other, and all three games share the 5300 port band (the probe walks past taken ports, so this is safe but noisy). Squallwright should pick its own band and decide deliberately whether to share a lock name with the siblings.

### Commands (VERIFIED)
```sh
pnpm check                                   # typecheck + biome + check:boundaries + check:public + vitest
pnpm build                                   # typecheck + vite build + check-dist
pnpm test:e2e                                # build, both servers, every spec, inside the lock
E2E_SKIP_BUILD=1 pnpm exec playwright test tests/e2e/<spec>.ts --repeat-each=2   # lane command
pnpm gate [spec…]                            # build → check → e2e (reusing the build) inside the lock; stops at first failure
node scripts/e2e-lock.mjs status
NODE_ENV=development pnpm exec vite --port <5400-5999> --strictPort   # an agent's own dev server
```

### The three guard scripts (VERIFIED headers of each)
- **`scripts/check-boundaries.mjs`** (`pnpm check`): engine reached only via the installed package's `exports` keys (no `dist/`/`src/`/old `@thunderclap/*` names); `rules/` imports nothing from the engine **transitively**, nor from art/scenes/ui/game/audio; `rules/` (outside tests) uses no `Math.random`, `Date.now`, `new Date`, `performance`, `window`, `document`, `navigator`, storage, `requestAnimationFrame`, timers; `content/` imports only content and `rules/types.ts`; no `localStorage` outside the save store; only `stormwatch/` imports network entries and nobody calls `fetch`/`WebSocket`/etc. by hand. Has its own `*.test.ts`.
- **`scripts/check-public.mjs`** (`pnpm check`): every tracked or unignored file; fails on emails (except `noreply@anthropic.com`, `*@users.noreply.github.com`), `/Users/<name>` or `/home/<name>` paths, and token shapes (GitHub, npm, Anthropic/OpenAI `sk-`, AWS, Google, Slack, JWT, private keys). No allow-list "on purpose: fix the file". **VERIFIED: `docs/research/engine.md` (lines 3, 4, 285) already holds absolute home paths; switch them to `~/repos/...` before this check lands, or it fails on day one.**
- **`scripts/check-dist.mjs`** (last step of `pnpm build`): `dist/` must not contain `__gw*` dev handles (except `__gwOverflows`), dev query reads (`.get('scene'|'nogpu'|'bot'|'seed'|'speed')`), `scenes/dev/` paths, unreplaced `__APP_VERSION__`, Google Fonts URLs, or any absolute URL other than the Pages origin (index.html only) and the committed Stormwatch hub.

---

## 4. Deploy

### What actually deploys (VERIFIED `gh api repos/Mandalorian007/<repo>/pages`, `gh run list`)
| Game | URL | build_type | CNAME | Last Pages run |
|---|---|---|---|---|
| Graveward | https://mandalorian007.github.io/graveward/ | `workflow` | none | success 2026-12-15 |
| The Last Rune | https://mandalorian007.github.io/last-rune/ | `workflow` | none | success 2026-12-04 |
| Hearthwild | https://mandalorian007.github.io/hearth-wild/ | `workflow` | none | success 2026-12-15 |

All three deploy with **GitHub Actions Pages (OIDC artifact deploy)**, not a `gh-pages` branch (no such branch on any remote), and no custom domain. Sub-path handled by `base: './'` alone; no router, so no 404.html trick needed.

### Workflows (VERIFIED `.github/workflows/*.yml` in each)
- **`ci.yml`** on push/PR to `main` + manual: `actions/checkout@v7` → `pnpm/action-setup@v6` (reads `packageManager`) → `actions/setup-node@v7` (node 22, `cache: pnpm`) → `pnpm install --frozen-lockfile` → `pnpm check` → `pnpm build` (which includes check-dist). `permissions: contents: read`, concurrency `ci-${{ github.ref }}` cancel-in-progress. Last Rune also uploads `dist` and builds unsigned Electron apps on 3 OSes (non-blocking).
- **`pages.yml`** on push to `main` + `workflow_dispatch`: same install, `pnpm check`, `pnpm build`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5 {path: dist}`; job `deploy` with `environment: github-pages`, `actions/deploy-pages@v5`. `permissions: contents: read, pages: write, id-token: write`; concurrency `pages`, **not** cancel-in-progress. Hearthwild/Last Rune accept an optional `label` input passed as `VITE_RELEASE_LABEL`.
- **`e2e.yml`**: `workflow_dispatch` only, `runs-on: ubuntu-24.04-arm`, container `mcr.microsoft.com/playwright:v1.66.0-noble` (`--ipc=host`), `E2E_NO_LOCK=1`, uploads the report on failure. **Not a merge gate**: SwiftShader WebGPU on GitHub runners was too slow ("many tests fail on their time limits and the job hit its 30 minute limit", `hearth-wild/.github/workflows/e2e.yml`). Browser e2e is a **local macOS/Metal gate**. Keep the container tag in lockstep with `@playwright/test`.
- No secrets anywhere. Repo Pages source must be set to "GitHub Actions" (INFERRED from `build_type: workflow`; a one-time repo setting).

---

## 5. Engine pain points and workarounds (things a new game should avoid)

From workstream logs, DECISIONS and STATUS (VERIFIED, file cited):

**Machine / environment**
1. **This machine exports `NODE_ENV=production`**, which silently makes `import.meta.env.DEV` false in the dev server. Start dev servers and e2e dev servers with `NODE_ENV=development` (graveward CLAUDE.md rule 10). Build e2e from the default env so the build is the player build.
2. **Parallel browser suites starve each other**: "three runs at once, load 20, 62 browser processes… 62 of 290 tests in 4 minutes" (hearth-wild `tests/e2e/kit/queue.ts`). Hence the lock, lanes running only their own specs, and a tester lane for the full suite.
3. Headless frame rate is not a measure; perf is measured headed (graveward `testing.md` "Frame time").

**Render**
4. `createMaterial` defaults to `blend: 'alpha'`, **which writes no depth**: pass `blend: 'opaque'` for solid geometry (graveward `workstreams/art.md` ~l.265).
5. No depth-compare option on materials (no "draw only where hidden") (art.md ~l.524, ~l.699).
6. `engine_pbr_accum` can return >1000/Inf on back-facing faces; game caps it (art.md ~l.937).
7. A 1000 px wide viewport gives a scissor-rect error every frame and nothing draws (art.md ~l.701).
8. Pipeline compile hitches: post passes warm lazily ~120 frames into play (9 pipelines). Workarounds: `game/post.ts warmPostPasses`, drawing zero-size instances to warm pipelines, which itself triggers Chrome's "Draw with a vertex count of 0" console warning (graveward `workstreams/perf.md` ~l.497, `shell.md` ~l.193). The e2e fixture fails on console *errors*, not this warning.
9. `setResolution({scale})` rebuilds every scene target in one frame (perf.md).
10. Loop pacing: `createGame` doesn't expose `loop.frames: 'external'`; Graveward wraps the host in `game/pacing.ts` (perf.md).
11. `aux: {velocity: true}` + particles → a validation error every frame (arpg demo; cliff notes §3). Particles are opt-in since 2.0.
12. Engine limits: **16 point + 8 spot lights**; budgets used: ≤24–40 draws/frame, particles ≤8192–32768 per system.
13. `createTileLayer` can't do diamond/raised iso tiles; use a sorted sprite list (engine `demos/tactics/README.md`).

**UI / input**
14. Panels capped at 90% of the view (graveward `shell.md` ~l.250).
15. `ui.floats` hides finished labels with `display: none`, causing paint stalls; and has no clip rect (graveward `perf.md`, `ui.md`). First paint of any new DOM "look" stalls 80–180 ms; Graveward pre-warms (`game/paintwarm.ts`).
16. Esc/held-key carry-over across panels and scenes (above).
17. Letterboxed canvas leaves thumbs outside it on phones; Hearthwild built DOM touch buttons instead of `createTouchZones` (touch.ts).

**Mobile / WebKit** (Last Rune, all fixed upstream; VERIFIED `last-rune/docs/STATUS.md`, cliff notes §3)
18. Canvas unconfigured after a background tab (2.0.4); `SnapshotRenderer` blank on WebKit (2.0.2); FullscreenPass destroyed same task broke submit (2.0.3); crash card on every iPad Brave load because the crash filter counted extension errors (2.2.1); phones letterboxed until surface cover fit (1.2.0); iOS silent switch mutes WebAudio; iOS Low Power caps 30 fps. **Nobody has tried a real phone or Safari for Graveward** (STATUS "What nobody has tried").

**Process**
19. Usage-limit casualties lost uncommitted work: "commit early and often" (workflow-review §5).
20. Shipping held too long waiting for a clean suite; "versions ship as soon as they are better than what is live."
21. Integration branch drift (`pm/merge-hearth` 183 commits ahead of `main`) and docs falling behind code.
22. Upstream policy: never patch `node_modules` or vendor engine code; log an "upstream ask" in the lane log with a public-API workaround; the PM files it on `Mandalorian007/thunderclap-engine`; a `ws/engine-x-y` branch later bumps the range and deletes the workaround (last-rune D-052, cliff notes §7).

---

## 6. Recommendation: template

**Use Graveward as the scaffold and process template** (INFERRED, reasons VERIFIED above):
- It is the newest and was built *from* the lessons of the other two (`docs/research/workflow-review.md`, `engine-cliff-notes.md`), with the lock, `pnpm gate`, `check-boundaries/public/dist` and the format hook present **from M0**, where Hearthwild only added them after round 7 and Last Rune never did.
- It is the cleanest single-package, Pages-only setup (no Electron/itch baggage like Last Rune).
- It went from M0 to live in ~2 days (first commit 2026-12-14, 297 commits).

**Use other sources for the pieces Graveward does not cover:**
- **Board rendering and iso picking**: `~/repos/thunderclap-engine/demos/tactics/` (`iso.ts`, `atlas.ts`, `map.ts`, `rules.ts`). Graveward's 3D perspective stack is the wrong default for an 8×8 diorama unless the design wants true 3D blocks (open question).
- **Turn-based board UX and lightning-as-trace**: Last Rune `rules/sim.ts` (`simulate` → render trace), `scenes/altar/` (cell pick, long-touch card, two-step place, strike timeline), `game/ctx.ts` (`FILL_BANDS` phone cover fit), `docs/design/mobile.md` (device support table).
- **Phone touch on a letterboxed canvas and panel shape rules**: Hearthwild `ui/touch.ts`, `docs/engine-conventions.md` (best one-page conventions checklist), D-044 panel rules.

### Files to copy from Graveward (and what to change)
| File | Change for Squallwright |
|---|---|
| `package.json` | name/description; keep scripts verbatim; swap fonts to `@fontsource/big-shoulders-display` + `@fontsource/instrument-sans` (INFERRED package names, check npm) |
| `pnpm-workspace.yaml`, `.gitignore`, `globals.d.ts` | as is |
| `tsconfig.json`, `tsconfig.node.json` | `@game/*` → `./games/squallwright/*` |
| `biome.json` | drop the `pitch-demo.html` ignore or point it at the Squallwright design artifact copy |
| `vite.config.ts` | alias + `rules` chunk regex to `games[\\/]squallwright[\\/](?:rules|content)` |
| `index.html` | title, OG tags (`mandalorian007.github.io/squallwright/`), boot splash id/colours (`#0c1819` deep sea), favicon SVG |
| `.claude/settings.json` | as is (Biome format-on-edit hook) |
| `playwright.config.ts` | lock import as is; consider a different port band |
| `tests/e2e/ports.ts` | choose bases outside 5300–5399 (e.g. 5600/5601) so siblings never collide (INFERRED) |
| `tests/e2e/fixtures.ts`, `helpers.ts`, `boot.spec.ts`, `dev-scenes.spec.ts` | rename `__gw` → e.g. `__sw`, `gw()` helper, panels |
| `scripts/check-boundaries.mjs` (+ test) | keep rules; adjust the `content/lines` exception and folder names |
| `scripts/check-public.mjs` (+ test) | as is |
| `scripts/check-dist.mjs` | `__gw` → `__sw`, dev route names, `SITE`, dev scenes dir, hub config path |
| `scripts/e2e-lock.mjs` (+ test), `scripts/gate.mjs` | lock file name (`squallwright-e2e.lock`, or a shared name across games) |
| `.github/workflows/ci.yml`, `pages.yml`, `e2e.yml` | comments/URLs only |
| `CLAUDE.md` | rewrite non-negotiables for Squallwright (three lights only, orange = enemy intent only, rules pure + seeded, procedural art, stay in lane, NODE_ENV) |
| `docs/README.md`, `engineering.md`, `testing.md`, `architecture.md` (structure), `DECISIONS.md`/`PLAN.md`/`STATUS.md` (skeletons) | rewrite content, keep the shape |
| `docs/workstreams/_common.md` | rename paths/handles; keep the 8 steps and the Log format |
| `games/graveward/main.ts`, `game/{ctx,flow,save,settings,input,touch,pause-audio,fonts,dev,panels,styles}.ts`, `scenes/pause.ts` | as patterns for the shell lane, not verbatim |
| `games/graveward/stormwatch/` + `docs/stormwatch.md` | for the Daily Squall; start with `STORMWATCH_HUB_URL = null` |
| `scripts/social/` | for the share card once the title exists |

Start Squallwright's M0 the way Graveward's did: one commit with scaffold, the design record (`docs/design.md` already exists; consider storing the design artifact HTML verbatim as the look reference), `architecture.md` contracts, `rules/types.ts` + `rules/rng.ts` stubs with final signatures, and wave-1 briefs.

---

## Open questions
1. **Render path**: 2D iso sprites as in `demos/tactics` (one draw call, canvas-baked atlas, simplest picking) or true 3D blocks as in Graveward (thick slate sides, real lamp/lightning lights and bloom, perspective camera)? The design's "diorama… thick sides… lit only by house lamps and lightning" could support either. This decision drives which sibling's art code is relevant.
2. **Shared e2e lock across games?** Each game currently locks only itself. Should Squallwright use a cross-game lock name so it queues behind Graveward/Hearthwild runs on this machine?
3. **Port band** for Squallwright's e2e (siblings all start at 5300).
4. **Stormwatch**: does the Daily Squall need new hub event types? That is hub-side work the user must approve.
5. **Repo name / Pages path**: is it `Mandalorian007/squallwright` (→ `/squallwright/`)? And does Pages get enabled with source "GitHub Actions" before the first push?
6. **Integration branch from day one** (`pm/merge`, which the brief template's `Base:` line assumes) or merge lanes straight to `main` as Graveward does now?

---

## Appendix A: worker brief template (verbatim from `~/repos/repos/graveward/docs/research/workflow-review.md` §6)

```
# <lane> (round N)  ·  Branch: ws/<lane>-rN  ·  Base: pm/merge (confirm `git log -1`)
Owns: <globs>. Everything else: Requests in your log.
Contract(s): C#. Decisions: D-###. Starts after: <lanes>.
Why: <player quote verbatim>
Goal: <one paragraph, player-facing outcome>
Items: 1..n (each testable; "measure before changing numbers; never lower a test floor")
Done when: pnpm check; pnpm build once; ONLY <spec files> once (no full suite, no walker);
  screenshots read cold at 1280x720 + 667x375 in docs/design/screens/local/<lane>/;
  servers stopped by pid; small commits, nothing uncommitted.
Hand back (docs/workstreams/<lane>.md ## Log + reply): branch, hash, per-item result,
  exact counts, verified vs assumed, not done and why, proposed decisions, requests.
```

The review's closing line: "build the tester lane, the e2e lock, `pnpm gate` and the integration branch at M0 rather than after round 7, and ship to live whenever the build is better than what is already there."

## Appendix B: Graveward's standing lane brief, structure (VERIFIED `docs/workstreams/_common.md`)
1. Read in order: CLAUDE.md → pitch → architecture (contracts) → engineering → engine cliff notes → DECISIONS → your brief.
2. Setup: own worktree, `git checkout -b ws/<lane>`, `pnpm install`.
3. Own only your files; contract stubs keep their signatures; propose signature diffs under Requests.
4. See it in the real game: own dev server on 5400–5999 with `NODE_ENV=development`; `?scene=<name>` gallery; screenshots to `docs/design/screens/local/<lane>/`, read cold; stop the server by PID.
5. Engine: learn from the local clone (read-only); bugs become "upstream asks".
6. Gate: `pnpm check` + `pnpm build`; only your own e2e specs.
7. Commit early and often.
8. Finish: `## Log` (what landed, how to see it, contracts with exact signatures, verified vs assumed, proposed decisions, open issues, requests), then a short reply: branch, hash, gate counts, what to look at, known gaps.

Wave-1 lane briefs (e.g. `docs/workstreams/shell.md`) open with an **Owns:** list of globs, **Contracts** owned/consumed, a **Goal**, and numbered **Items**.

## Appendix C: doc-hygiene note
`graveward/docs/research/engine-cliff-notes.md` has a raw subagent hand-back (the Hearthwild workflow review) pasted after its last line (from ~line 204). When copying it as a starting point, cut everything after "Files worth opening first".
