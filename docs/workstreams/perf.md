# Workstream: perf

**Worktree:** `.claude/worktrees/perf`, branch `ws/perf`. **Dev port:** 5422.

**Goal.** A repeatable perf measurement the PM runs before every playtest build, plus a full-run soak.

1. **`pnpm perf`** (scripts/perf/**, plus a dedicated Playwright config or spec, tests/perf/**, kept out of the default e2e run):
   - Launches headed Chromium with WebGPU (the same flags the e2e uses) under the machine-wide e2e lock.
   - Visits a list of scenes (`?scene=fx` heaviest moment, `?scene=units`, `?scene=hud`, and the battle via `?situation=` / `?bot=1` if they exist on main; make the scene list a config so new scenes such as the board are easy to add).
   - Runs at 844×390, 667×375 and 390×844 (DPR 3 for the phone ones) and 1280×720, each at 1× and with 4× CPU throttle via CDP.
   - Records frame time mean/p95/max, long frames over 33 ms, JS heap growth over the run (an allocation smell), and GPU timing if the engine exposes it (see how fx did it).
   - Writes a markdown table to docs/design/screens/local/perf/report.md (git-ignored) and prints a summary.
   - Exits non-zero if p95 exceeds 20 ms at 4× throttle on a phone viewport. Make thresholds configurable.
   - Handles a warm-up period, and reports cold first-use hitches separately (fx saw 35–83 ms on first heaviest beat).
2. **Allocation probe:** a dev-only way to count per-frame allocations in update/render (for example a heap sample delta over N frames while idle) and flag growth. It must be inert in production (`import.meta.env.DEV`).
3. **Full-run soak, `pnpm soak:run`:** a Node script that uses the controller bot (src/game/controller, chooseBotAction) and real rules to play complete runs (newRun through regions to won or lost) for N seeds. It asserts no throw, determinism (same seed gives the same result twice), save round-trip at every stage (createRunSave/resume or equivalent) and no preview mismatches. Report win rate and time per run. If run-level actions are not yet driveable by the bot, implement the run-stage choices in your script (seeded first-choice) and note it.

**Owns:**
- scripts/perf/**
- tests/perf/**
- scripts/soak-run.ts
- package.json script entries `perf` and `soak:run` (only those two lines)
- this doc

Don't touch src/** except one dev-only probe file, src/game/perf-probe.ts. If it needs to be hooked into the engine loop in a file you don't own, write a Request with exact lines.

**Gate:** `pnpm check` and `pnpm build`. Run `pnpm perf` once, and put the table in the Log. Commit on ws/perf only, and never touch main. Hand back a concise report with the numbers, how to run, and Requests.

## Log

### 2026-12-16 — perf lane hand-back

**What landed**
- `pnpm perf`: `tests/perf/{playwright.config,perf.spec,setup,teardown}.ts` and `scripts/perf/{config,measure,report}.ts`, with tests in `scripts/perf/{report,probe}.test.ts` (17 tests). It runs headed Chromium with the e2e WebGPU flags plus `--enable-precise-memory-info`, under the machine-wide e2e lock, with only the dev server, on the worktree's DEV_PORT. It is kept out of `pnpm test:e2e` (separate config, `testMatch: perf.spec.ts`).
  - Matrix: scenes (config) × 844x390, 667x375 and 390x844 at DPR 3 (touch, mobile), plus 1280x720 at 1×, each at 1× and 4× CPU (CDP `Emulation.setCPUThrottlingRate`). Scenes: `fx-heaviest`, `fx-s6`, `units`, `hud`, `title` and `battle` (seed 1, `bot=1`). There are 48 rows, about 9 min plus the lock wait.
  - Windows, all driven: **cold**, 2.5 s from load, reported apart as cold max and frames over 33 ms; **warm-up**, 2 s, from which only GPU time is kept; **warm**, 5 s, which the gate reads. GPU timing is off in the warm window because its readbacks allocate about 4.7 KB a frame (measured with title, `PERF_GPU_EVERY=1` vs 0: render 6292 vs 1586 B/frame).
  - Records: frame interval mean/p95/max, frames over 33 and 50 ms, update and render CPU ms, GPU ms (timestamp queries), bytes allocated per frame in update and in render, JS heap after a forced GC on each side of the warm window, console errors, and load ms. At 1× on 844x390 it also takes a CDP sampling heap profile that names the functions that allocate.
  - Output: `docs/design/screens/local/perf/report.md` (git-ignored), with per-row JSON in `rows/`, plus a terminal summary. It exits 1 if warm p95 exceeds 20 ms at 4× on a phone viewport.
  - Flags, which don't fail a row: frames over 33 ms, alloc over 8 KB/frame (mean), heap growth over 256 KB, cold hitches, and console errors. `PERF_FAIL_ON_ALLOC=1` turns the alloc flag into a failure.
- Allocation probe: `src/game/perf-probe.ts`, dev only. It returns null unless `import.meta.env.DEV`, so it is absent from dist (check-dist ok). It chains onto `ctx.hooks` (update/frame/beforeRender/afterRender), so it needs no hook line in main.ts. `pnpm perf` installs it from the page with `import('/src/game/perf-probe.ts')`.
  - Fixed Float64Array rings; it allocates nothing while not recording.
  - It counts heap bytes per phase from `performance.memory`, with the read cost calibrated out. Frames with a GC drop are skipped and counted. It exposes `window.__swPerf`.
- `pnpm soak:run [seeds=100] [sample=0.25]`: `scripts/soak-run.ts`. Real rules plus the controller bot play whole runs (chooseRegion → battles → reward → upgrade → won/lost). Each seed is played twice: once live, once resuming from the save at every stage, turn and phase.
  - Asserts: no throws, legality, preview equals result (sampled player actions), `save.flush(); resume()` equals live state at every marker, `replay` equals the final state, and the two passes agree.
  - Reports win rate, regions, battles, steps and time per run. It exits 1 on any failure.
- `package.json`: `perf` and `soak:run` only.

**How to run**
- `pnpm perf`. Env overrides (scripts/perf/config.ts header):
  - selection: `PERF_SCENES=battle,units`, `PERF_VIEWPORTS=844x390`, `PERF_THROTTLES=4`;
  - windows: `PERF_COLD_MS`, `PERF_WARMUP_MS`, `PERF_MEASURE_MS`;
  - gate and flags: `PERF_P95_MS=20`, `PERF_ALLOC_BUDGET=8192`, `PERF_FAIL_ON_ALLOC=1`;
  - other: `PERF_GPU_EVERY=1`, `PERF_PROFILE=0`, `PERF_HEADLESS=1`.
  - To add a scene, add an entry to `SCENES` (`query`, `ready`, `drive`).
- `pnpm soak:run -- 200 0.25`.
- In a dev page: `const p = (await import('/src/game/perf-probe.ts')).installPerfProbe(__sw.ctx); p.start(); …; p.stop()`, or `await p.sample(300)`.

**Contracts exposed** (src/game/perf-probe.ts, dev only)
- `installPerfProbe(ctx: Pick<SwCtx, 'hooks' | 'renderer'>, capacity = 8192): PerfProbe | null`
- `interface PerfProbe { readonly recording: boolean; start(opts?: { gpuEvery?: number }): void; stop(): PerfSample; sample(frames: number, timeoutMs?: number): Promise<PerfSample>; uninstall(): void }`
- `PerfSample`:
  - `frames`, `frame`, `updateMs`, `renderMs`, `gpuMs` (Stats or null), `gpuSource`;
  - `allocUpdate` and `allocRender` (AllocStats: Stats plus framesAllocating);
  - `long33`, `long50`, `gcSkipped`, `precise`, `readCost`, `heapStart`, `heapEnd`.
- `stats(xs, n)` and `allocStats(xs, n)`: mean/p50/p95/max/n.

**Numbers** (one full `pnpm perf`; this machine, headed, 60 Hz display)
- 40 rows at 2354af7 (before merging main). The 8 battle rows are from after the merge (fc74371 plus the battle entry). The full report with mean/p95/max for every column is in report.md.
- Alloc is the mean in GC-free frames. Heap growth is retained after a forced GC across the 5 s warm window.

| scene | viewport | cpu | p95 ms | max ms | >33 ms | GPU ms | alloc upd / ren B/frame | heap growth KB | cold max ms | gate |
|---|---|---|---|---|---|---|---|---|---|---|
| fx-heaviest | 844x390@3 | 1x | 23.9 | 62.1 | 3 | 2.26 | 5721 / 33858 | 319 | 19.1 | pass |
| fx-heaviest | 844x390@3 | 4x | 19.4 | 47.2 | 1 | 2.15 | 6544 / 37045 | 368 | 44.5 | pass |
| fx-heaviest | 667x375@3 | 1x | 18.3 | 40.9 | 1 | 1.80 | 6387 / 36699 | 318 | 27.3 | pass |
| fx-heaviest | 667x375@3 | 4x | 23.4 | 54.7 | 8 | 1.92 | 7033 / 34583 | ≤256 | 73.1 | **FAIL** |
| fx-heaviest | 390x844@3 | 1x | 19.7 | 41.5 | 1 | 2.07 | 5902 / 34188 | 316 | 40.5 | pass |
| fx-heaviest | 390x844@3 | 4x | 22.3 | 112.6 | 5 | 1.97 | 8052 / 35187 | 338 | 166.6 | **FAIL** |
| fx-heaviest | 1280x720@1 | 1x | 19.4 | 30.6 | 0 | 1.74 | 5546 / 46083 | 303 | 18.8 | pass |
| fx-heaviest | 1280x720@1 | 4x | 34.2 | 141.3 | 14 | 1.82 | 6343 / 44702 | ≤256 | 138.7 | pass |
| fx-s6 | 844x390@3 | 1x | 18.6 | 27.9 | 0 | 2.19 | 5254 / 15372 | 384 | 29.9 | pass |
| fx-s6 | 844x390@3 | 4x | 19.9 | 24.1 | 0 | 2.12 | 6666 / 17479 | 397 | 141.8 | pass |
| fx-s6 | 667x375@3 | 1x | 18.8 | 81.4 | 5 | 1.78 | 5865 / 15436 | 422 | 93.1 | pass |
| fx-s6 | 667x375@3 | 4x | 19.4 | 51.2 | 3 | 1.71 | 8317 / 23599 | 397 | 91.7 | pass |
| fx-s6 | 390x844@3 | 1x | 18.3 | 64.7 | 1 | 2.13 | 6346 / 18362 | 423 | 32.5 | pass |
| fx-s6 | 390x844@3 | 4x | 19.3 | 44.1 | 1 | 2.16 | 5886 / 20723 | 409 | 44.4 | pass |
| fx-s6 | 1280x720@1 | 1x | 18.4 | 28.6 | 0 | 1.68 | 5239 / 21761 | 383 | 33.2 | pass |
| fx-s6 | 1280x720@1 | 4x | 19.4 | 21.5 | 0 | 1.58 | 6504 / 25269 | 436 | 21.7 | pass |
| units | 844x390@3 | 1x | 18.6 | 20.4 | 0 | 2.15 | 8573 / 15991 | ≤256 | 18.7 | pass |
| units | 844x390@3 | 4x | 19.5 | 21.5 | 0 | 1.94 | 8686 / 10310 | ≤256 | 88.3 | pass |
| units | 667x375@3 | 1x | 18.1 | 20.3 | 0 | 1.75 | 7563 / 13515 | 304 | 20.7 | pass |
| units | 667x375@3 | 4x | 19.3 | 21.2 | 0 | 1.74 | 7509 / 11588 | 258 | 19.6 | pass |
| units | 390x844@3 | 1x | 17.5 | 21.5 | 0 | 2.15 | 8087 / 12878 | 306 | 18.7 | pass |
| units | 390x844@3 | 4x | 19.3 | 20.4 | 0 | 2.12 | 11572 / 10134 | 271 | 21.3 | pass |
| units | 1280x720@1 | 1x | 17.3 | 18.1 | 0 | 1.67 | 9798 / 10784 | 281 | 18.8 | pass |
| units | 1280x720@1 | 4x | 19.2 | 21.1 | 0 | 1.64 | 9880 / 15291 | 281 | 22.6 | pass |
| hud | 844x390@3 | 1x | 17.7 | 18.6 | 0 | 0.25 | 17 / 3531 | ≤256 | 27.7 | pass |
| hud | 844x390@3 | 4x | 19.3 | 21.7 | 0 | 0.25 | 17 / 4925 | ≤256 | 69.6 | pass |
| hud | 667x375@3 | 1x | 20.2 | 38.9 | 1 | 0.20 | 74 / 3868 | ≤256 | 24.0 | pass |
| hud | 667x375@3 | 4x | 19.2 | 19.8 | 0 | 0.20 | 17 / 4032 | ≤256 | 91.3 | pass |
| hud | 390x844@3 | 1x | 18.0 | 18.6 | 0 | 0.25 | 17 / 1958 | ≤256 | 27.5 | pass |
| hud | 390x844@3 | 4x | 19.4 | 24.3 | 0 | 0.26 | 22 / 2096 | ≤256 | 64.7 | pass |
| hud | 1280x720@1 | 1x | 17.9 | 22.8 | 0 | 0.19 | 17 / 2196 | ≤256 | 23.8 | pass |
| hud | 1280x720@1 | 4x | 19.2 | 19.4 | 0 | 0.19 | 617 / 2863 | ≤256 | 66.5 | pass |
| title | 844x390@3 | 1x | 18.3 | 28.9 | 0 | 0.28 | 17 / 5200 | ≤256 | 19.0 | pass |
| title | 844x390@3 | 4x | 19.6 | 33.3 | 0 | 0.24 | 194 / 4067 | ≤256 | 51.6 | pass |
| title | 667x375@3 | 1x | 18.2 | 18.7 | 0 | 0.20 | 26 / 2507 | ≤256 | 21.0 | pass |
| title | 667x375@3 | 4x | 19.3 | 24.2 | 0 | 0.20 | 22 / 3647 | ≤256 | 44.9 | pass |
| title | 390x844@3 | 1x | 18.2 | 21.5 | 0 | 0.25 | 17 / 4483 | ≤256 | 41.4 | pass |
| title | 390x844@3 | 4x | 20.4 | 120.5 | 2 | 0.25 | 80 / 5089 | ≤256 | 20.7 | **FAIL** |
| title | 1280x720@1 | 1x | 18.1 | 18.7 | 0 | 0.21 | 17 / 4912 | ≤256 | 18.8 | pass |
| title | 1280x720@1 | 4x | 19.3 | 20.6 | 0 | 0.20 | 17 / 2524 | ≤256 | 19.8 | pass |
| battle | 844x390@3 | 1x | 18.1 | 19.1 | 0 | 2.74 | 12619 / 27290 | 335 | 73.5 | pass |
| battle | 844x390@3 | 4x | 19.3 | 21.5 | 0 | 2.77 | 11520 / 25801 | 353 | 42.6 | pass |
| battle | 667x375@3 | 1x | 18.3 | 21.4 | 0 | 2.27 | 11388 / 26088 | 341 | 20.8 | pass |
| battle | 667x375@3 | 4x | 19.4 | 31.4 | 0 | 2.22 | 12215 / 23506 | 412 | 23.3 | pass |
| battle | 390x844@3 | 1x | 19.2 | 35.1 | 1 | 2.79 | 12441 / 29441 | 388 | 30.7 | pass |
| battle | 390x844@3 | 4x | 19.6 | 39.0 | 1 | 2.64 | 13616 / 25549 | 359 | 53.9 | pass |
| battle | 1280x720@1 | 1x | 18.4 | 18.6 | 0 | 2.12 | 13198 / 28690 | 337 | 61.4 | pass |
| battle | 1280x720@1 | 4x | 19.4 | 33.0 | 0 | 1.99 | 13824 / 29103 | 414 | 33.9 | pass |

Who allocates: the sampled profile at 1×, 844x390, bytes per frame, all sources.
- battle (37 KB/frame in all): units `render` (src/render/units/index.ts:448) 4.6 KB, units `step` (:542) 4.5 KB, `Math.hypot` 2.8 KB, fx particles `render` (src/fx/particles.ts:168) 2.0 KB, rules `cloneCore` (src/rules/state.ts:35) 1.5 KB, fx `seg` (src/fx/draw.ts:44) 1.3 KB, overlays `render` 1.1 KB, rules `moveDests` 1.0 KB.
- fx-heaviest (40 KB/frame): fx `seg` (draw.ts:44) 8.2 KB, `Math.hypot` 7.5 KB (boxed args or rest arrays from seg), particles `render` 4.0 KB, arcs `render` (arcs.ts:122) 2.5 KB, `put` (draw.ts:26) 2.3 KB, overlays `render` (overlays.ts:215) 2.2 KB.
- units (14 KB/frame): units `render` :448 4.6 KB, `step` :542 2.4 KB.
- title and hud (about 3 KB/frame): the engine alone (loop update, input poll, post uniforms, scene-target read). This is the floor that the 8 KB budget sits above.

Soak (`pnpm soak:run 100`, after merging main): 100 of 100 runs completed with 0 failures. Win rate 66% (66/100); before main's run-flow changes it was 3.5% over 200 seeds. Per run: 3.0 battles, 90 dispatches, 25 save round-trips, 21 preview checks. Mean 0.02 s per run (max 0.04 s), 4.1 s in all. Determinism, saves, previews and replay are all ok.

**Verified vs assumed**
- Verified:
  - the full matrix ran headed under the lock, and the battle rows ran after the merge;
  - the probe is inert in production (unit test, plus check-dist on the build);
  - the probe allocates nothing while stopped (unit test);
  - read cost is calibrated (16 B on this Chromium);
  - GPU timing's allocation was measured (on vs off);
  - the soak passes on merged main;
  - `pnpm check`: 44 files, 396 tests;
  - `pnpm build`: ok.
- Assumed:
  - 4× CPU throttle stands in for a mid-range phone CPU. The GPU is this machine's, not a phone's;
  - `performance.memory` deltas are exact with `--enable-precise-memory-info` (calibration says so);
  - the sampled profile's attribution is statistical (512 B interval).

**Proposed decisions**
- P-perf-1: the p95 gate at 20 ms sits near the noise floor at 4×. Idle scenes (title, hud) already read p95 19.2–19.6 ms at 4×, because vsync jitter under CPU throttle puts one frame in 20 at about 20 ms. Title 390x844 at 4× failed at 20.4 ms with 2 stray frames, a likely flake. Options: gate at 4× on p95 ≤ 22 ms, plus "no more than N frames over 33 ms"; or gate on p99 and long frames. I left the brief's 20 ms in place.
- P-perf-2: an allocation budget of 8 KB/frame in the flags, with failure off by default until fx and units are brought down. The engine's own floor is about 2–5 KB/frame.

**Open issues**
- Gate FAILs on this run: fx-heaviest at 4× on 667x375 (p95 23.4 ms) and 390x844 (22.3 ms, 112 ms max), and title at 390x844 4× (20.4, likely jitter; see P-perf-1). The battle passes everywhere (p95 ≤ 19.6 ms at 4×).
  - fx-heaviest is the worst case (all effects at once). Its long frames line up with its 35–46 KB/frame of garbage: young-gen GC under 4× throttle.
- Cold hitches: up to 167 ms (fx-heaviest 390x844 4×) and 142 ms (fx-s6 844x390 4×) on first use, probably pipeline and shader compiles. A warm-up of pipelines at battle start would hide them.
- Heap growth over the warm window: 140–150 KB even on title (engine or Playwright evaluate baseline), and 300–420 KB on fx, units and battle. None of these grew without bound across runs, but 5 s is too short to call it a leak. A longer soak in the page (`PERF_MEASURE_MS=60000`) would settle it.
- tests/perf is not covered by `tsconfig.node.json` (see Requests). I typechecked it by hand with a scratch tsconfig.
- The phone numbers are a desktop GPU with a phone viewport and CPU throttle, not a real device.

**Requests**
1. PM, `tsconfig.node.json`: change `"include": ["vite.config.ts", "playwright.config.ts", "scripts", "tests/e2e"]` to `"include": ["vite.config.ts", "playwright.config.ts", "scripts", "tests/e2e", "tests/perf"]`, so `pnpm check` typechecks the perf spec.
2. fx lane, allocation hot spots (per frame, fx-heaviest):
   - `src/fx/draw.ts:44` `seg` (8.2 KB, plus about 7.5 KB of `Math.hypot`: replace with `Math.sqrt(dx*dx+dy*dy)`);
   - `src/fx/draw.ts:26` `put` (2.3 KB);
   - `src/fx/particles.ts:168` `render` (4 KB);
   - `src/fx/arcs.ts:122` and `src/fx/overlays.ts:215` `render` (2.5 and 2.2 KB);
   - `src/fx/jitter.ts:24` `signed` (1.2 KB).
   These look like per-call arrays or objects; hoisting scratch arrays should cut most of the 35–46 KB/frame and the 4× long frames.
3. Units lane: `src/render/units/index.ts:448` `render` (4.6 KB) and `:542` `step` (2.4–4.5 KB).
4. Battle or rules: `cloneCore` (src/rules/state.ts:35) and `moveDests` (src/rules/battle.ts:282) run every frame during the battle (about 2.5 KB/frame). Something per-frame (forecast or highlight) is cloning state or recomputing moves. Caching per state version would remove it.
5. Optional, main.ts (dev only), so `window.__swPerf` exists on any dev page without the perf runner: after `exposeDev(...)`, add `if (import.meta.env.DEV) void import('./game/perf-probe').then((m) => m.installPerfProbe(ctx));`. This is not needed by `pnpm perf`.
