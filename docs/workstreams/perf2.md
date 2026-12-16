# Workstream: perf2

**Worktree:** `.claude/worktrees/perf2`, branch `ws/perf2`, branched from main at 631a9bf. **Dev port:** 5441. Follow `_common.md`.

**Read first:** `perf.md` (the earlier lane's Log, plus how `pnpm perf` and `pnpm soak:run` work), `board2.md`, `title-art.md`, and DECISIONS D-025 (perf gate: p95 ≤ 22 ms at 4× CPU on phone viewports, ≤ 1% of frames over 33 ms; the alloc probe warns at 8 KB per frame).

**Goals**
1. **Coverage.** `pnpm perf` gains rows for:
   - the title (with backdrop);
   - the run scene;
   - each region boss map (mill-dam, blowhole, still-pool) and the-eye.
2. **Per-frame work in the battle scene.** The perf lane found that `cloneCore`/`moveDests` run every frame. Find the callers and cache them per state version. If the fix belongs in src/scenes/battle.ts, which a hud4 lane is also editing, keep the change tiny and isolated, or put the cache in src/game/controller. Write down what you did.
3. **Allocation budget.** Run the alloc probe on battle, title and the boss maps. Fix allocation sites in src/game/** and src/scenes/** outside battle.ts. For src/render, src/fx and src/ui, list exact sites as Requests, since board3, fx2 and hud4 own those.
4. **Measure.** A full table at 4× CPU on phone viewports (844×390, 667×375, 390×844) and at 1280×720:
   - p50, p95 and the share of frames over 33 ms;
   - KB per frame;
   - first-frame time for title and battle.

   Record the machine load with each run, and re-run noisy rows when the machine is quieter, or under the e2e lock.
5. **Soak.** Run `pnpm soak:run 100` on the real route with the new bosses.

**Owns:** scripts/perf*, tests/perf/**, src/game/perf-probe.ts, src/game/controller/** caching, this doc.

**Gate:** `pnpm check` and `pnpm build`. Commit on ws/perf2 only, and never touch main. Merge main before hand-back. Hand back a concise report with tables.

## Log

### Hand-back (2026-12-15)

**Landed** (all on ws/perf2):
- `pnpm perf` has new rows:
  - `title`: the title with its backdrop.
  - `run`: from the title, Start goes to the run screen.
  - `battle-idle`: a battle with no bot. This is the player's floor.
  - `mill-dam`, `blowhole`, `still-pool` and `the-eye`: the boss maps as real battles. `?scene=maps` drives them with the dev bot.
  - `battle` is unchanged. It is `?bot=1`.
- A scene can now carry a `setup` (run once in the page) and a `ready` that is polled every frame. With `firstFrame`, the time from navigation to the first frame where `ready` holds goes in the row's "first frame" column.
- The gate is D-025: on phone viewports at 4×, p95 must be ≤ 22 ms and no more than 1% of frames may be over 33 ms. You can override these with `PERF_P95_MS` and `PERF_LONG33_SHARE`.
- Every row now records the 1-minute load average.
- The report has these columns: load, p50, p95, share over 33 ms, KB/frame and first frame.
- The sampled allocation profile:
  - can run at any throttle (`PERF_PROFILE_CPU`, default 1) and any depth (`PERF_PROFILE_TOP`, default 8);
  - names a native allocation by its caller (for example `hypot (native) from mesh src/render/draw.ts`).
- `scripts/perf/report.test.ts` covers the share gate, the new columns and the naming of native callers.
- `src/scenes/title-art/drawer.ts` (new) is a `TitleDrawer` for the title backdrop.
  - It keeps its turn between meshes.
  - The clouds bring transforms that are turned once at build.
  - Sampled title allocation fell from 16.5 to 12.3 KB/frame at 4× (844×390). The `hypot` from the title's own meshes fell from 2.8 to 0.5 KB/frame.
- How to run:
  - `pnpm perf` runs everything.
  - Narrow a run with `PERF_SCENES=title,battle PERF_VIEWPORTS=844x390 PERF_THROTTLES=4`.
  - For a deep allocation table at 4×, add `PERF_PROFILE_CPU=4 PERF_PROFILE_TOP=30`.

**Goal 2: cloneCore and moveDests.** They are not per-frame work for a player.
- The `battle-idle` profile (no bot) has no rules functions at all.
- `cloneCore`, `moveDests`, `cloneUnit`, `unitAt`, `legalBattleActions` and `intentTiles` come only from the dev bot. `chooseBotAction` runs `legalActions`, `previewAction` and `forecastTurn` once every 0.15 s in `?bot=1` and in `?scene=maps`. The profile averages that over frames.
- The player path already caches legal moves, the preview and the forecast per state object in `src/game/controller/controller.ts`. That cache is dropped on dispatch, and `applySelection` and `showForecast` run on events, not every frame.
- I tried a per-state `WeakMap` memo for the bot's `threatOf`. A Node bench (200 bot steps per map) showed no change in time: 0.3–0.54 ms mean and about 2.4 ms max per decision at 1×. The action hashes were identical with and without the memo, so I reverted it.
- No change to battle.ts was needed.
- Read the bot-driven rows (`battle` and the boss maps) as "game plus bot". `battle-idle` is the player's number.

**Goal 4: full table** at 4× CPU, warm 5 s window, headed Chromium with WebGPU, under the e2e lock. The machine has 10 cores, and several lanes and the PM gate were running at the same time. The load column is the 1-minute load average.

| scene | viewport | load | p50 ms | p95 ms | >33 ms | KB/frame | first frame ms | gate |
|---|---|---|---|---|---|---|---|---|
| fx-heaviest | 844x390 | 10.7 | 16.9 | 19.4 | 0.0% | 26.8 | – | pass |
| fx-heaviest | 667x375 | 9.7 | 16.6 | 19.4 | 0.0% | 28.5 | – | pass |
| fx-heaviest | 390x844 | 8.9 | 16.7 | 21.3 | 0.3% | 25.7 | – | pass |
| fx-heaviest | 1280x720 | 8.0 | 16.8 | 21.4 | 0.7% | 25.9 | – | – |
| fx-s6 | 844x390 | 8.4 | 16.5 | 45.0 | 11.9% | 25.8 | – | **FAIL** |
| fx-s6 | 667x375 | 11.8 | 16.9 | 20.1 | 0.0% | 21.5 | – | pass |
| fx-s6 | 390x844 | 11.8 | 16.6 | 21.4 | 0.7% | 23.9 | – | pass |
| fx-s6 | 1280x720 | 11.1 | 16.7 | 19.7 | 0.0% | 20.8 | – | – |
| units | 844x390 | 10.3 | 16.8 | 19.5 | 0.0% | 16.3 | – | pass |
| units | 667x375 | 9.8 | 16.7 | 19.4 | 0.0% | 16.6 | – | pass |
| units | 390x844 | 9.5 | 16.7 | 19.4 | 0.0% | 16.9 | – | pass |
| units | 1280x720 | 9.7 | 16.9 | 19.3 | 0.0% | 16.5 | – | – |
| hud | 844x390 | 9.1 | 16.7 | 19.5 | 0.3% | 1.4 | – | pass |
| hud | 667x375 | 8.2 | 16.3 | 23.9 | 2.7% | 3.5 | – | **FAIL** |
| hud | 390x844 | 10.3 | 16.7 | 19.6 | 0.0% | 2.8 | – | pass |
| hud | 1280x720 | 10.5 | 16.7 | 23.5 | 3.9% | 3.3 | – | – |
| title | 844x390 | 10.4 | 16.5 | 19.5 | 0.0% | 24.1 | 1411 | pass |
| title | 667x375 | 9.9 | 16.7 | 19.5 | 0.0% | 23.2 | 1010 | pass |
| title | 390x844 | 9.4 | 16.0 | 37.4 | 7.6% | 26.5 | 1307 | **FAIL** |
| title | 1280x720 | 14.0 | 16.6 | 20.6 | 0.3% | 21.1 | 1584 | – |
| battle | 844x390 | 13.1 | 16.7 | 21.9 | 0.0% | 38.2 | 1323 | pass |
| battle | 667x375 | 12.5 | 16.8 | 19.3 | 0.0% | 42.3 | 1134 | pass |
| battle | 390x844 | 11.4 | 16.7 | 20.0 | 0.3% | 33.3 | 1552 | pass |
| battle | 1280x720 | 12.4 | 16.6 | 20.5 | 0.3% | 38.6 | 1184 | – |
| battle-idle | 844x390 | 12.4 | 16.7 | 19.3 | 0.0% | 23.7 | – | pass |
| battle-idle | 667x375 | 11.1 | 16.7 | 19.8 | 0.0% | 30.3 | – | pass |
| battle-idle | 390x844 | 11.1 | 16.9 | 19.2 | 0.0% | 24.1 | – | pass |
| battle-idle | 1280x720 | 10.1 | 16.7 | 20.4 | 1.0% | 21.4 | – | – |
| run | 844x390 | 9.2 | 16.8 | 19.3 | 0.0% | 5.2 | – | pass |
| run | 667x375 | 9.5 | 16.5 | 19.6 | 0.0% | 5.5 | – | pass |
| run | 390x844 | 8.9 | 16.6 | 19.6 | 0.0% | 5.2 | – | pass |
| run | 1280x720 | 9.0 | 16.5 | 19.8 | 0.0% | 3.9 | – | – |
| mill-dam | 844x390 | 8.8 | 16.7 | 20.5 | 1.4% | 37.5 | – | **FAIL** |
| mill-dam | 667x375 | 9.7 | 16.5 | 21.3 | 0.7% | 47.7 | – | pass |
| mill-dam | 390x844 | 8.8 | 16.7 | 19.9 | 0.0% | 47.1 | – | pass |
| mill-dam | 1280x720 | 8.8 | 16.6 | 21.1 | 1.0% | 46.4 | – | – |
| blowhole | 844x390 | 8.5 | 16.7 | 20.9 | 0.3% | 39.0 | – | pass |
| blowhole | 667x375 | 7.7 | 16.6 | 23.1 | 1.4% | 44.5 | – | **FAIL** |
| blowhole | 390x844 | 7.9 | 16.8 | 19.3 | 0.0% | 45.7 | – | pass |
| blowhole | 1280x720 | 7.9 | 16.6 | 19.5 | 0.0% | 46.8 | – | – |
| still-pool | 844x390 | 7.6 | 16.7 | 19.8 | 0.0% | 46.6 | – | pass |
| still-pool | 667x375 | 7.6 | 16.7 | 20.8 | 1.0% | 41.2 | – | pass |
| still-pool | 390x844 | 10.3 | 16.5 | 20.2 | 0.0% | 49.8 | – | pass |
| still-pool | 1280x720 | 9.5 | 16.5 | 20.5 | 0.0% | 46.5 | – | – |
| the-eye | 844x390 | 9.3 | 16.8 | 20.8 | 0.0% | 46.6 | – | pass |
| the-eye | 667x375 | 10.1 | 16.6 | 20.2 | 0.0% | 47.0 | – | pass |
| the-eye | 390x844 | 10.3 | 16.5 | 22.0 | 1.3% | 35.7 | – | **FAIL** |
| the-eye | 1280x720 | 10.7 | 16.7 | 19.8 | 0.0% | 38.3 | – | – |

In that run the title still used the first drawer attempt, which turned meshes through `setQuaternion`. That also calls `Math.hypot`, so it saved nothing. The fix that works is commit 2f3ba72.

**Re-run.** I re-ran the phone rows at 4× for the scenes that failed or were noisy. This was after 2f3ba72, at load 8–15:

| scene | viewport | load | p50 ms | p95 ms | >33 ms | KB/frame | first frame ms | gate |
|---|---|---|---|---|---|---|---|---|
| fx-s6 | 844x390 | 13.2 | 16.7 | 19.2 | 0.0% | 20.7 | – | pass |
| fx-s6 | 667x375 | 12.0 | 16.8 | 19.6 | 0.0% | 25.6 | – | pass |
| fx-s6 | 390x844 | 11.2 | 16.6 | 19.6 | 0.0% | 20.3 | – | pass |
| hud | 844x390 | 10.2 | 16.7 | 25.6 | 1.3% | 3.9 | – | **FAIL** |
| hud | 667x375 | 10.0 | 16.7 | 21.9 | 0.7% | 3.6 | – | pass |
| hud | 390x844 | 15.2 | 16.6 | 19.8 | 0.3% | 4.5 | – | pass |
| title | 844x390 | 14.0 | 16.7 | 19.5 | 0.3% | 18.4 | 1261 | pass |
| title | 667x375 | 13.0 | 16.7 | 19.3 | 0.0% | 21.7 | 877 | pass |
| title | 390x844 | 11.7 | 16.5 | 26.9 | 3.5% | 16.0 | 802 | **FAIL** |
| mill-dam | 844x390 | 12.9 | 16.7 | 19.9 | 0.0% | 39.4 | – | pass |
| mill-dam | 667x375 | 12.0 | 16.8 | 20.4 | 1.4% | 39.5 | – | **FAIL** |
| mill-dam | 390x844 | 10.9 | 16.7 | 19.8 | 1.0% | 38.8 | – | **FAIL** |
| blowhole | 844x390 | 10.5 | 16.8 | 23.7 | 1.4% | 52.5 | – | **FAIL** |
| blowhole | 667x375 | 9.7 | 16.6 | 20.4 | 0.0% | 38.5 | – | pass |
| blowhole | 390x844 | 9.0 | 16.6 | 20.2 | 1.3% | 58.4 | – | **FAIL** |
| still-pool | 844x390 | 8.9 | 16.8 | 19.3 | 0.0% | 45.5 | – | pass |
| still-pool | 667x375 | 8.2 | 16.6 | 19.8 | 0.0% | 44.9 | – | pass |
| still-pool | 390x844 | 8.5 | 16.7 | 21.3 | 1.4% | 40.7 | – | **FAIL** |
| the-eye | 844x390 | 9.1 | 16.8 | 19.2 | 0.0% | 46.6 | – | pass |
| the-eye | 667x375 | 9.1 | 16.8 | 19.3 | 0.0% | 46.4 | – | pass |
| the-eye | 390x844 | 8.6 | 16.8 | 19.2 | 0.0% | 39.2 | – | pass |

**Reading the tables.**
- p50 is 16.5–16.9 ms everywhere, which is vsync. The 60 Hz floor holds.
- The failures move from run to run (a row fails, then passes, and its neighbour fails). They sit at 1.0–1.4% over 33 ms, which is 3–4 frames out of about 300. Load was 8–15 on a 10-core machine shared by other lanes. I read most of them as noise; a quiet-machine gate run (`pnpm gate` on main) is the real test.
- Two patterns do repeat:
  - **title at 390×844 (portrait) failed in all three runs**: p95 of 37.4, 36.1 and 26.9 ms, with 3.5–7.6% of frames over 33 ms. The other title viewports pass in the quieter runs. Its spikes are CPU (update max 32 ms, render max 48 ms), not GPU (2.7 ms). This needs a look by whoever owns the title backdrop.
  - **The bot-driven boss maps sit right at the 1% line.** They allocate 35–58 KB/frame (bot plus render), and the hitches are likely GC. `battle-idle`, which has no bot, passes on every viewport.
- `battle` and `battle-idle` passed every phone row.
- First frame (navigation to the first drawn scene, under load): title 0.8–1.6 s, battle 1.1–1.6 s.

**Goal 3: who allocates.** These are from the sampled CDP heap profile at 4×, 844×390, in bytes per frame. Line numbers are from Vite's served source and can drift by a few lines.
- Every scene that draws the board pays the engine `Math.hypot` through `Drawer.mesh`:
  - 1.4–2.9 KB/frame in battle and the boss maps;
  - 2.8 KB on the title before the fix.
- Rules functions show up only with the bot:
  - the-eye: cloneCore 8.0 KB, moveDests 5.7 KB, cloneUnit 1.9 KB;
  - blowhole: cloneCore 6.8 KB.
- Totals:

  | scene | sampled KB/frame |
  |---|---|
  | run | 3.6 |
  | hud | 3.3 |
  | title (after the fix) | 12.3 |
  | battle-idle | 13.3 |
  | battle | 32.0 |
  | mill-dam | 46–53 |
  | still-pool | 49.3 |
  | the-eye | 57.7 |

## Requests

- **board3 (src/render):**
  - `draw.ts` `Drawer.mesh` and `meshTilt` (1.4–2.9 KB/frame in every board scene).
    - Every engine turn setter calls `Math.hypot`, which allocates per call: `setAxisAngle`, `setQuaternion` and `setMatrix`.
    - Keep the last `rotY` and `tilt` on the Drawer and only re-turn when they change, as `src/scenes/title-art/drawer.ts` does. Most meshes are unturned.
    - If that lands, the title can drop `TitleDrawer` and keep only the per-cloud transforms.
  - `units/index.ts` `step` (about line 550; 1.0–3.1 KB/frame, the biggest game site).
  - `terrain.ts` `house` (about 172; 0.8–1.6 KB) and `draw` (about 121; 0.5–0.75 KB).
  - `units/wrights.ts` `animateOsric`, `animateHesper` and `animateWren` (0.5–0.9 KB each in bot battles).
  - `units/drowned.ts` `animateSpitter`, `animateBeetle`, `animateTidecaller` and `animateMaelstrom` (0.5–1.4 KB).
  - `overlays.ts` `flat` (0.4–1.0 KB), `lobArc` (0.25–0.73 KB) and `cue`.
  - `index.ts` `feetAt` (0.65 KB) and `driveUnits` (0.2–0.46 KB).
  - `stand-ins.ts` `part` (0.66–2.1 KB in the-eye) and `pips`.
  - `units/index.ts` `glowPoint` (0.25–0.44 KB).
  - `camera.ts` `update` and `fit`.
  - These are self-size allocations. The usual causes are numbers boxed across non-inlined calls with many double arguments, closures, or array literals. Each needs reading at its line.
- **fx2 (src/fx):**
  - `overlays.ts` `update` (2.1 KB/frame in still-pool) and `render`.
  - `jitter.ts` `signed` (1.2 KB in fx-heaviest).
  - `arcs.ts` `render` (0.45 KB).
  - `storm.ts` `update` and `render`.
  - `lights.ts` `lampGain` and `begin`.
- **hud4 (src/scenes/battle.ts and src/ui):** `battle.ts` `update` (about line 742; 0.2 KB/frame). It is small but present every frame in battle.
- **The title backdrop's owner:** the 390×844 portrait title misses the gate repeatedly (see above). The cause is CPU spikes, not allocation.
- **PM, proposed decision:** the D-025 rows for the boss maps include the dev bot's thinking every 0.15 s. Either add `battle-idle`-style rows for each boss map (no bot) as the gated rows, or accept the bot rows as a worst case and gate them at 4× with that understanding. I suggest gating player rows, and keeping the bot rows as flags.

## Upstream ask (engine)

- `Transform.setQuaternion`, `setAxisAngle` and `setMatrix` (`dist/render/transform.js` lines 144, 157 and 177–179) normalise with `Math.hypot`.
  - V8 allocates on every `Math.hypot` call.
  - The same applies to `instance-list.js` 226–227, `lights.js` 127 and 201, and `camera.js` 659.
- Please use `Math.sqrt(x*x + y*y + z*z (+ w*w))`. That makes every `frame.mesh` caller allocation-free for the turn.
- Workaround with the public API only: set a turn only when it changes, or keep one `Transform` for each fixed turn. See `src/scenes/title-art/drawer.ts`.

## Soak

`pnpm soak:run 100` on the real route, with the new bosses, at load about 5.4:
- 100 of 100 runs completed, with 0 failures.
- 53% wins.
- Region reached: 17 at region 0, 12 at region 1, 17 at region 2, 1 at region 3 and 53 at region 4.
- Each run averaged 8.0 battles, 262 dispatches, 67 save round-trips and 60 preview checks.
- Run time: mean 0.12 s, max 0.53 s; 25.8 s for all 100.
- There were no throws. Every run was deterministic, every save round-tripped and every preview told the truth.

## Verified vs assumed

- **Verified:**
  - every number in the tables above (headed WebGPU, under the e2e lock);
  - the soak;
  - that the battle-idle profile has no rules allocations;
  - that the bot memo did not change time or actions;
  - the drop in title allocation;
  - `pnpm check` and `pnpm build`.
- **Assumed:**
  - that the moving 1.0–1.4% failures are load noise. No run was on a quiet machine; load never fell below 7.6.
  - The causes I give for the render and fx sites (boxing, literals) are guesses. The sites and sizes are measured.
