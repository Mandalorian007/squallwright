# Workstream: perf3

**Worktree:** `.claude/worktrees/perf3`, branch `ws/perf3`, branched from ws/perf2 at c26bf93. **Dev port:** 5451. Follow `_common.md`.

**Read first:** `perf2.md` (its tables, Requests and upstream ask) and DECISIONS D-025.

**Goals**
1. **Title at 390×844.** It failed p95 in every perf2 run (26.9–37.4 ms), with CPU spikes in update and render. Find the cause in src/scenes/title-art and fix it. Prove it with the allocation profiler and repeated rows.
2. **Bot-free boss rows** in `pnpm perf`, and a gate classification that matches the PM decision below, with tests in scripts/perf.
3. If time allows, cut allocations at perf2's measured sites in src/render and src/fx, only where the fix is local and safe. Stay out of `src/render/intents.ts`, `overlays.ts` and `board-query.ts` (board4) and out of `src/render/camera.ts` and the new health module (readout).

**PM decision (perf2):** "the D-025 perf gate (p95 ≤ 22 ms, ≤ 1% of frames over 33 ms, 4× CPU) gates player rows only (title, run, battle-idle, and bot-free boss rows). Bot-driven rows are flags. A failure counts only on a quiet machine. The machine is shared with ~10 agents, so check the load average and say what it was."

**Gate:** `pnpm check` and `pnpm build`. The title rows pass at all four viewports, three runs in a row, if load allows. Commit on ws/perf3 only. Merge main before hand-back.

## Log

### Hand-back (2026-12-16)

**Landed** (all on ws/perf3):
- **Gate classification** (`scripts/perf/report.ts`, `config.ts`):
  - every row has a `kind`: `player` (title, run, battle-idle and the four `-idle` boss maps), `bot` (battle and the four bot-driven boss maps) or `dev` (fx-heaviest, fx-s6, units and hud);
  - only player rows can fail the D-025 gate. A bot or dev row over the gate becomes a flag that reads `… (bot row, not gated)`;
  - the table has a `kind` column, and the gate line says "player rows only; bot and dev rows flag".
  - Six new tests are in `scripts/perf/report.test.ts`. They pin the player and bot sets, the boss queries (`&bot=0` on idle rows, no `bot=1` on any player row), and the fail/flag split.
- **Bot-free boss rows:** `mill-dam-idle`, `blowhole-idle`, `still-pool-idle` and `the-eye-idle` run `?scene=maps&map=<id>&seed=1&bot=0`.
  - `src/scenes/dev/maps.ts` reads `&bot=0` and keeps the dev bot off. This is a one-line dev switch in the regions lane's file.
  - `__sw.battle` is null in dev scenes, so readiness waits for `.sw-battle`.
- **Per-row warm-up** (the PM passed on units3's ask): `PerfScene.warmupMs` overrides `PERF_WARMUP_MS` for one row.
  - `units` uses 7.5 s, so it is measured from about 10 s after load.
  - At 4.5–9.5 s, V8 has not yet optimised the animators: about 7.7 KB per update then, against 1.2 KB at steady state.
- **Battle 4× with the x-ray off** (p95 21.5 ms, reported failing): `battle` is bot-driven, so under the decision it is now a flag. `battle-idle` is its gated player row.
- **New harness switches:**
  - `PERF_REPEAT=n` measures each row n times, as `title 390x844 4x #1..#n`;
  - `PERF_PROFILE_VIEWPORT=390x844` runs the allocation profile on that viewport instead of 844x390.
- **Title allocations** (`src/scenes/title-art`):
  - clouds, storm curtains and the rise were 1.9–2.4 KB/frame of boxed numbers, passed through 13-argument `mesh` calls and per-cloud `meshTurned`;
  - they now draw through Transforms built once at mount, using `TitleDrawer.meshAt(transform, mesh, mat, colour, alpha, shadow)`, and set only the moving position each frame.
- **`src/render/draw.ts`** (goal 3): `Drawer.mesh` and `meshTilt` now turn the scratch Transform only when the turn changes.
  - Every engine turn setter normalises with `Math.hypot`, which allocates per call, and most board meshes are unturned. This is perf2's top render request, and it affects every board scene.
  - It is tested in `src/render/draw.test.ts`.

**Cause of the 390×844 title misses**

The cause is machine load, through the browser's native and GPU-process work. It is not title JS.
- **Allocation profile** (390x844, 4×, sampled): the title allocates 11.6–12.5 KB/frame in total, steady across runs.
  - title-art's share was drawClouds 1.4–1.5 KB and drawRise 0.3–0.4 KB. Both are now gone.
  - The rest is board code the title reuses: units `step` 1.1 KB, terrain `house` 1.1 KB and `draw` 0.5 KB. There is also the engine's fullscreen encode at 1.0 KB, and `Math.hypot` behind every turn.
  - Allocation does not differ between a passing run and a failing run.
- **Chrome trace with the V8 CPU profiler** (390x844, 4×, load about 11):
  - 600 frames, p50 16.7, p95 18.6, 2 frames over 33 ms;
  - in the long rAF tasks, the samples are mostly `(program)` (native), `submit`, `createCommandEncoder`, `beginRenderPass` and the post-encode;
  - title-art's `render` appears in one long frame out of twelve.
- An earlier trace at load about 14 had 12 long frames (max 268 ms) and one 62 ms scavenge, with 14 ms spent sweeping ArrayBuffers.
- The same code passes or fails as load moves, as the baseline table below shows. Portrait fills more pixels per frame than landscape at the same DPR (the frame is taller), so it has the least headroom.

**Numbers, title at 4× CPU** (warm p95 ms / share of frames over 33 ms; load is the 1-minute average at start and end)

Baseline (c26bf93, perf2's head), 390x844, `PERF_REPEAT=4`:

| run | load | p95 | >33 ms | result |
|---|---|---|---|---|
| 1 | 15.2 | 19.2 | 0% | pass |
| 2 | 12.9 | 23.7 | 1.7% | fail |
| 3 | 12.4 | 27.1 | 2.7% | fail |
| 4 | 18.3 | 47.8 | 6.8% | fail |

After (ws/perf3), all viewports, `PERF_REPEAT=3`:

This was run 00:26–00:57, with load falling from about 20 to 7 during the run. Rows ran in this order, and the load shown is the harness's per-row reading.

| viewport | #1 p95 / >33 / load | #2 | #3 | result |
|---|---|---|---|---|
| 844x390 | 32.0 / 4.7% / 17.3 | 19.5 / 0% / 19.9 | 22.8 / 1.3% / 17.8 | 1 of 3 pass |
| 667x375 | 19.3 / 0% / 16.4 | 19.3 / 0.3% / 14.2 | 19.3 / 0% / 12.4 | 3 of 3 |
| 390x844 | 19.2 / 0.3% / 11.5 | 19.5 / 0.3% / 10.3 | 19.3 / 0% / 9.3 | 3 of 3 |
| 1280x720 | 19.3 / 0.7% / 8.4 | 19.2 / 0.3% / 7.6 | 19.3 / 0% / 6.8 | 3 of 3 (not gated) |

- Portrait, the row perf2 never passed, passes three in a row at load 9–12.
- The two failures are the first landscape rows, run at the run's peak load of 17–20. In the trace at load 11, landscape had p95 18.5. The goal of three passes on every viewport is not met. My reading is load, not a regression, but a quieter re-run must confirm it.
- Render allocation is still flagged at 9–16 KB/frame. Most of it is board code and the engine (see Requests).

Bot-free boss rows, 4×:

Not measured. The PM stopped further lock use this round, because five lanes were queued behind the browser lock. The rows exist and are covered by tests. Run them with the command under "How to run".

**How to run**
- Title, three times on every viewport: `PERF_SCENES=title PERF_THROTTLES=4 PERF_REPEAT=3 pnpm perf`.
- Title allocation profile in portrait: `PERF_SCENES=title PERF_VIEWPORTS=390x844 PERF_THROTTLES=4 PERF_PROFILE_VIEWPORT=390x844 PERF_PROFILE_CPU=4 PERF_PROFILE_TOP=12 pnpm perf`.
- Boss idle rows: `PERF_SCENES=mill-dam-idle,blowhole-idle,still-pool-idle,the-eye-idle PERF_THROTTLES=4 pnpm perf`.
- Stop any dev server you started in the same checkout first. Vite's command lock stops the harness's own server from starting next to it.

## Requests

- **board3 or board4 (src/render), which allocation sites are left:**
  - These are boxed doubles passed to `Drawer.mesh` and `meshTilt`, which take 13–14 arguments and are not inlined:
    - `terrain.ts` `house` and `draw`;
    - `units/index.ts` `step`;
    - `stand-ins.ts` `part`.
  - The fix is the title's pattern: build one Transform per fixed part at mount, set only what moves, and pass it to `frame.mesh` directly. TitleDrawer's `meshAt` shows this.
  - This is a larger change in files other lanes are editing, so I left it.
- **readout (`src/render/camera.ts`):** `update` and `fit` still allocate (perf2's list). I did not touch them.
- **fx2:** perf2's fx list stands. I measured nothing new there.
- **PM:**
  - The title rows track machine load, not code. On this shared machine, a 390x844 4× title failure with load ≥ 12 should be read as noise, under the decision's "quiet machine" clause.
  - A quiet-machine re-run (load ≤ 6) is the real test.

## Upstream ask (engine)

This is unchanged from perf2:
- `Transform.setQuaternion`, `setAxisAngle` and `setMatrix` allocate through `Math.hypot`. So do `instance-list.js` 226–227, `lights.js` and `camera.js`.
- Please use `Math.sqrt`. `Drawer` and `TitleDrawer` both work around it by turning only on change.

## Verified vs assumed

- **Verified:**
  - the classification tests and `pnpm check`;
  - the allocation profiles and traces above, at the loads given;
  - the Drawer turn cache gives the same quaternions as before (unit test).
- **Assumed:** that the residual portrait misses are load. This rests on the traces (native and GPU-process time, not JS) and on the same code passing and failing as load changes. I have not measured on a quiet machine, because none came during the lane.
