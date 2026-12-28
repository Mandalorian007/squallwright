# Testing

| Layer | Where | Proves | Who runs it |
|---|---|---|---|
| Rules unit | `src/rules/**/*.test.ts` | each rule, the seeded rng, determinism per seed | every lane (`pnpm check`) |
| Situations | `src/rules/situations/*.test.ts` | the nine situations in `docs/situations.md` resolve as written (D-004) | every lane (`pnpm check`) |
| Content | `src/content/*.test.ts` | ids unique and referenced; data matches `docs/design.md` | every lane |
| Shell unit | `src/game/*.test.ts` | dev route parsing, palette | every lane |
| Render (fake GPU) | `src/render/**/*.test.ts`, `src/fx/**/*.test.ts` | builds with no validation errors on the engine's fake device (`@thunderclap-engine/engine/testing`); draw-call budgets | every lane |
| UI (happy-dom) | `src/ui/**/*.test.ts` | panels render; keyboard and pointer picks | every lane |
| Scripts | `scripts/*.test.ts` | the boundary, public and lock checks catch what they should | every lane |
| e2e | `tests/e2e/*.spec.ts` | the real game in headless WebGPU: boot, scenes, routes, fit, no console errors, no foreign requests | a lane runs its own specs; the PM runs the full suite on `main` |

## e2e rules
- Headless Chromium with `--enable-unsafe-webgpu`, plus `--use-angle=metal` on macOS.
- **One browser run at a time on this machine:** every run takes the e2e lock (below). If the lock is held, wait. Never kill another lane's browser.
- Ports are hashed per worktree (below), with `--strictPort`. Never reuse another worktree's server.
- Wait on state (`expect` on `#app[data-scene]` or `data-ready`, or reads of `window.__sw`), never on sleeps or frame counts. Do not add `waitForTimeout`: wait on `busy()`, `cameraStill`, `animationsDone`, `skipPlaybackUntil` or the state. The few left carry a `// sleep-ok: <why>` comment (a negative check with no state to wait on). Hold a game key across two frames.
- **Copy and taps in specs (testkeys).** A copy rewrite or a layout nudge must break no test:
  - Assert words through the copy table, never as English: `copy('hud.end.confirm')`, `copy('run.turns', { n: 2 })`, `copyPattern('run.strip.battle')` (a RegExp; holes you do not fill match anything), `copyStart(key)`, `heroName('osric')`, `ability('bolt').action`. All are in `tests/e2e/helpers.ts`; unit tests import `t`/`tx` from `src/content/copy.ts`. Better still, find the element by `data-testid` and assert its state. A literal that is the point (a dev string, a hub-fixed name, a URL) carries `// literal: <why>`.
  - Tap the board with `tapTile(page, [x, y])` (the tile's screen point once the camera is still) and other surfaces with `locator.tap()` or `tapCentre(page, locator)`. No pixel coordinates.
  - Prove it with `node scripts/scramble-copy.mjs`: it ROT13s every string in `text.json` in place (same lengths, holes and plurals kept). Build and run the suites; anything that fails pins English. Run it again, or `git checkout src/content/data/text.json`, to put the words back.
- The fixture (`tests/e2e/fixtures.ts`) fails any test that:
  - logs a console error or a page error (unless the spec allows it with `allowErrors`);
  - logs a `[layout]` warning, or leaves a layout overflow (`window.__swOverflows()`);
  - asks for anything off the test server's origin. Such a request is aborted, so it never reaches the network.
- Browser e2e runs locally only. CI runs `check` and `build`. `.github/workflows/e2e.yml` runs the suite by hand, for spot checks.
- **The SwiftShader caveat:** without a GPU (GitHub's Linux runners, or a headless Linux box), Chromium falls back to SwiftShader, a software WebGPU.
  - It is slow. Both sibling games saw their suites time out on it, so the frame-paced checks cannot be trusted there.
  - It renders a little differently, so pixel checks may drift by a step.
  - The macOS run on Metal is the real gate. A failure seen only under SwiftShader is a lead to check on Metal, not a verdict.

## The e2e lock
`scripts/e2e-lock.mjs` allows one browser run at a time across every checkout on the machine, and across the sibling games (D-008).
- `playwright.config.ts` takes the lock when it loads, before the build and the servers start, so a second run waits in the queue and says every 30 s who it is waiting for.
- The lock file is `<tmpdir>/graveward-e2e.lock`, the same file and JSON format as Graveward's copy of the script, so a Squallwright run and a Graveward run queue behind each other. A holder is recorded as `squallwright:<checkout>`.
- A dead holder, a lock older than 45 minutes or a half-written file is taken over. The lock is released when the run exits.

Commands and settings:
- `pnpm e2e:lock` (or `node scripts/e2e-lock.mjs status`) shows who holds the lock and for how long.
- `node scripts/e2e-lock.mjs run -- <cmd>` waits for a turn, then runs `<cmd>` inside it.
- `E2E_NO_LOCK=1` skips the lock (CI only). `E2E_LOCK_FILE` moves it. `E2E_LOCK_WAIT_MINUTES` and `E2E_LOCK_STALE_MINUTES` tune it.

## The gate
`pnpm gate` is everything a branch must pass before it merges, in order. It stops at the first failure and prints a summary.
1. `pnpm build`: typecheck, `vite build`, `scripts/check-dist.mjs`.
2. `pnpm check`, with the unit tests at full depth (`pnpm test:deep`, below).
3. The Playwright suite against that build, inside the lock.

Extra arguments go to Playwright, so a lane runs `pnpm gate tests/e2e/<its spec>.ts`.

### `pnpm gate:quick`
The fast gate for a small change (data, copy, one file): about a minute when the e2e lock is free, plus any wait for it. `scripts/gate-quick.mjs` runs `pnpm build` (typecheck included), then side by side: Biome on the files changed since the branch left `main` (committed or not) plus the boundary and public checks; the unit tests at default depth; and the smoke specs (`SMOKE` in the script: smoke, run-flow, onboard1, hud, offline) against that build. Named specs take a shared lock slot, so the wait is usually short. Extra arguments add specs: `pnpm gate:quick tests/e2e/<its spec>.ts`. `GATE_QUICK_NO_E2E=1` skips the browser. It does not replace `pnpm gate`: the PM still runs that on merged `main`.

### Unit depth (`DEEP=1`)
The long random-play and soak tests (property, review.property, review.run, preview-truth, soak, bot, hit-diff.skips) read `depth(quick, full)` from `src/rules/test/depth.ts`. By default they play enough seeds to keep every invariant and every map in play, a few seconds each. `pnpm test:deep` (`DEEP=1`) plays the full counts (500 battles, 200 soak battles, and so on), and `pnpm gate` runs it. Their timeouts are literal and generous (a test at load 30 runs 3–4× slower than it does alone), and the global `testTimeout` is 60 s. Tests that drive the Hint call `steadyClock()` (`src/game/controller/test/steady-clock.ts`), so its wall-clock time box never closes early on a busy machine and changes the plan. A budget a test measures should be CPU time (`process.cpuUsage`), not wall time.

## Servers and ports (D-008)
Each run starts two web servers:
- `vite preview` of the production build, which is what players get. Its env is pinned to `NODE_ENV=production`.
- the dev server, with `NODE_ENV=development`, for the dev routes. It runs with `SW_E2E_DEV=1`, which turns off its file watching (`vite.config.ts`), so a file saved in the checkout mid-run never reloads an open page. Its output is piped into the run's log.

A page that reloads mid-test ("Execution context was destroyed") has two possible sources: the dev server (its `page reload` lines are in the log) or a lost GPU device. A device loss logs `[gpu] device lost` (a console error the guards report) and then `[device-lost] …` (a warning, `src/game/boot/device-lost.ts`), and the fixtures print it with the test's name and add a `device-lost` annotation. `window.__swBoot.loseDevice()` drives that path on the dev server (`fallback.spec.ts`).

Ports come from `tests/e2e/ports.ts`:
- The bases are 5600 (preview) and 5601 (dev). The offset is 0 for the main checkout and a stable hash of the worktree path for a worktree, in steps of 2 up to 398. Every e2e port therefore falls in 5600–5999.
- If a pair is taken, the run moves to the next free pair. `E2E_PORT_OFFSET` forces an offset.
- Dev servers for looking (not e2e) use the brief's port, 5400–5599.
- `E2E_SKIP_BUILD=1` reuses `dist/`.
- A second Vite dev server will not start while one runs for the same checkout, so stop your own dev server before running e2e.

## The kit (`tests/e2e/fixtures.ts`, `tests/e2e/helpers.ts`)
- `test` and `expect` come from `fixtures.ts`, with the guards above.
- `boot(page, url?)` opens the preview build (or `DEV_URL` plus a query) and waits for `#app[data-ready="true"]`.
- `sw(page)` reads `window.__sw.state()` (dev only): `{ scene, ready, version }`.
- `screen(page, name)` is `#app[data-scene="<name>"]` (`title`, `battle`, `dev:<name>`, `unsupported`).
- `button(page, name)` finds a button by its words.
- `frames(page)` waits two animation frames.
- `cameraStill(page, { tile, zoom, samples })` waits until the battle camera stops moving (the same screen point for `samples` reads in a row, real frames apart) and returns the tile's screen point. Use it instead of a sleep after anything that eases the camera.
- `animationsDone(page)` waits until every finite CSS or Web animation has finished (a DOM panel's rise, a toast). Canvas tweens are not covered: wait on `busy()` or the state for those.
- `pixel(page, x, y)` is the on-screen colour from a real screenshot, canvas included.
- `shot(page, name)` writes `docs/design/screens/local/<name>.png` (git-ignored), once fonts and two frames have settled.

## Dev routes (dev server only; inert in production)
- `?scene=<name>` opens `title`, `battle` or `src/scenes/dev/<name>.ts` (owned by the lane that adds it), and marks `#app[data-scene="dev:<name>"]`.
- `?seed=<n>`: the battle's seed. `?situation=<1-9>`: a rules situation. Both are parsed in `src/game/routes.ts`, handed to the battle scene, and wired by the battle lane.
- `?nogpu`: the unsupported-WebGPU screen.
- `?lang=en|es|xx`: the copy locale for this load (`xx` is the long pseudo-locale). See docs/cookbook.md, "Translate".
- `window.__sw`: `{ state(), routes, ctx, start(), toTitle() }` (`src/game/dev.ts`).

## Shell specs
| Spec | Server | Covers |
|---|---|---|
| `smoke.spec.ts` | preview + dev | See the list below. |
| `mobile.spec.ts` | preview + dev | Phone viewports (844×390, 667×375, 390×844, touch, DPR 3): no page scroll or zoom, canvas fills, safe-area insets, manifest served, lifecycle hooks (D-012). |

`smoke.spec.ts` covers:
- The title boots with a version stamp, the boot splash gone, and no `__sw`.
- Start, and Enter, open the battle once.
- Both bundled faces load, from the game's origin only.
- The dev routes are inert in the build.
- The build loads under `/squallwright/`.
- The probe sees title, then battle.
- `?scene`, `?seed` and `?situation` reach the shell.
- `?nogpu` shows the palette's unsupported screen, which names the browsers that work.
- The title fits 1280×720 and 667×375, with Start at 44 px or more and the field showing exactly deep sea (`#0c1819`).
