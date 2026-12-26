# Workstream: gatespeed

**Worktree:** `.claude/worktrees/gatespeed`, branch `ws/gatespeed`, cut from origin/main.

**Why this lane exists**
- Every merge to main runs `pnpm gate` (build, `pnpm check`, then Playwright e2e under a machine-wide lock).
- The e2e phase takes 250–800 s depending on load. Merges are serialized behind it, so the gate is now our wall-clock bottleneck.
- Goal: cut gate wall time substantially, aiming for under half, without losing coverage or adding flakiness.

**Method**
1. **Measure.** Find the per-spec and per-test durations (Playwright JSON reporter) and the build and check phases of the gate.
   - Find the slow tests and why: fixed sleeps, full bot runs, cold boots per test, repeated builds, the dev server's cold compile, or waiting for timeouts.
   - Note that `pnpm check` runs vitest. Check whether its slow tests (balance-like or property tests) dominate.
2. **Speed it up.** Candidates:
   - Replace fixed waits with event-based waits.
   - Share one booted page across read-only tests where safe.
   - Warm the dev server (optimizeDeps) before the tests.
   - Run build and check in parallel inside gate.mjs, since they are independent.
   - Try 3–4 workers. Measure the flake risk under load before you keep it, and if it doesn't hold, use workers = 2.
   - Shorten bot-driven runs with seeds that resolve faster, while keeping what they assert.
   - Mark long property and vitest tests so they run in `check` but in parallel pools.

   Don't weaken any assertion. Don't add retries. Don't add skips.
3. **Prove it.** Run the full gate three times. Record before/after wall time for each phase and the pass rate, and confirm zero flakes.
   - Hold the e2e lock as designed; never bypass it.
   - Other lanes and the integrator share the machine and the lock. Your runs will queue; that's expected.

**Owns**
- playwright.config.ts
- scripts/gate.mjs
- tests/e2e/helpers.ts and fixtures.ts (and the new tests/e2e/global-setup.ts)
- test timing edits in specs, with no assertion changes
- vitest config

**Rules**
- Gate: `pnpm check` and `pnpm build`, plus your three full gate runs.
- Commit on ws/gatespeed only, and run `git merge main` before hand-back.
- Stop only processes you start.

## Log

### What landed
- `scripts/gate.mjs`: build first, then check and e2e side by side.
  - The check skips the typecheck the build just ran, runs under `nice`, and prints its output whole at the end.
  - The e2e takes the lock itself (`takeTurn`), so queue time is reported apart from suite time.
  - It reuses dist/ (`E2E_SKIP_BUILD=1`) and runs with `E2E_SHOTS=0`.
  - When one fails, the other stops. Ctrl-C is forwarded. `GATE_SERIAL=1` restores the old order.
- `playwright.config.ts`: 3 workers by default (`E2E_WORKERS` overrides, 1 on CI). Adds a `globalSetup` that warms the dev server (one boot, about 1 s) before workers start.
- `tests/e2e/helpers.ts`:
  - `E2E_SHOTS=0` skips the evidence screenshots and their 350 ms settle, but keeps the font and frame waits.
  - `skipPlaybackUntil()` skips battle playback through `__sw.battle.skip()` until a selector is visible, holds its text, and has no running animation.
- `tests/e2e/daily-play.spec.ts`: skips playback before its result-panel checks (65 s to about 15 s per viewport). The assertions are unchanged.
- `tests/e2e/a11y.spec.ts` flash rate (PM-assigned flake, see below).

### Before and after (93 tests; e2e suite time excludes the lock queue)
| run | build | check | e2e suite | gate wall without the queue | result |
|---|---|---|---|---|---|
| before1 (old gate, c20b904) | 3 s | 45 s | 264 s | 312 s | green |
| before2 (old gate, a351401) | 3 s | 33 s | 253 s | 289 s | red: a11y flash rate (4 > 3) |
| after1 | 7 s | 64 s (beside e2e) | 111 s | 118 s | green |
| after2 | 2 s | 46 s (beside e2e) | 108 s | 110 s | green |
| after3 | 3 s | 44 s (beside e2e) | 117 s | 120 s | red: a11y flash rate (4 > 3) |

- The e2e suite drops from about 260 s to about 112 s (2.3×). The gate without the queue drops from about 300 s to about 116 s (2.6×).
- Check time no longer adds to the gate.
- Queue time for the lock dominated every run: 1–21 min, up to 38 min for one stress run. See Requests.
- The only failure in six full gates was the pre-existing a11y flash-rate flake. It failed once before and once after the change, and has now been fixed.
- No other test failed or flaked.
- 4 workers was worse on this shared machine: load average about 33, and per-test times doubled. 3 is the default.

### Flash-rate flake (a11y.spec.ts:340), PM-assigned
- Symptom: a flash-area count of 4 against 3, under load only. It passed 24 of 24 when run alone.
- Cause: the samples were read in a later task than the frame that drew them, and stamped `i/60`.
  - A readback could land between presents (blank or stale) and be filed at the wrong moment of the flash.
  - Each sample was stamped with the loop index, not with the game time of the frame read.
- Fix: one readback is queued as a `requestAnimationFrame` callback after the engine's frame (same fake-clock tick, same task).
  - It reads the texture just drawn and stamps it with that frame's own clock time.
  - Blank frames are still skipped. All assertions and thresholds are unchanged.
- Verified side by side under stress (8 busy-loop processes, 6 workers, 2 rounds of 12 repeats each):
  - old sampling failed 21 of 24 (squall or heaviest, 4 > 3);
  - new sampling passed 24 of 24.
  - Unstressed, both pass.

### Verified vs assumed
- Verified: six full gates as above, `pnpm check`, `pnpm build`, and the stress repeats for the flash test.
- Assumed: the phone-shaped coverage of daily-play playback is still covered by battle.spec's bot battle, which plays out in full and is unchanged.

### Risks
- Shots are off in the gate. Lanes that want the evidence PNGs run `pnpm test:e2e` (shots on by default).
- The check runs beside the browser. It is niced, but on a loaded machine it still competes, and per-test times rose a little in after1.
- `skipPlaybackUntil` also waits for running finite animations. It exposed a latent race in the old daily-play test (the Copy button was measured mid-`tc-rise` at 43.12 px).

### The e2e lock (PM priority, scripts/e2e-lock.mjs)
- **Queue with priority.** Each waiter writes a ticket to `<lock>.queue/<pid>.json` and takes a free lock only when it is first in line: high, then normal, then low, then by time joined.
  - Priority comes from `E2E_LOCK_PRIORITY`. Unset, a run from a main checkout is high and a `tests/perf` run is low. Low counts as normal after 15 min.
  - Waiters with no ticket (Graveward, and lanes that have not merged main yet) keep racing as before and count as normal. The lock file format is unchanged; `shared` is an optional extra field.
  - Polls run every 1 s, down from 2 s.
- **`status`** lists the holder, the second slot, and the ticketed queue in order (priority, shared, wait). It also lists untracked waiters with their checkout, found with `ps` and `lsof`.
- **Two slots (default).** A run that names its spec files, none of them timing specs (perf, music, a11y, fps, frame, timing, soak), is shared. It can run beside one other shared run: the first holds `<lock>`, the second `<lock>.2`.
  - The gate, whole suites, timing specs, Graveward and old-format holders keep the machine alone. An alone run waits for `<lock>.2` to drain after taking `<lock>`.
  - A shared run leaving `<lock>` while another is still in `<lock>.2` moves that run into `<lock>`, so older copies never see a free lock mid-run.
  - Overrides: `E2E_LOCK_SLOTS=1` turns sharing off; `E2E_LOCK_SHARE=1|0` forces it per run.
- **Measured** under the lock, at load 10–16: battle, hud and hud4 (20 tests) from two checkouts at once, three times.
  - All 6 runs were green: 120 of 120 tests passed.
  - Each run took 37–45 s side by side, against 34 s alone. That is about 1.7× the throughput.
- Verified: 17 unit tests, plus process-level checks with a scratch lock file. Those checks covered priority order (high before normal before low), two shared runs at once, an alone run waiting for both, a shared run arriving behind an alone one, and the hand-off from the second slot to the first.
- Takes effect for each checkout once it merges main. The integrator's high priority works as soon as main has it.

### Requests
- Controller lane: `src/game/fake-rules.ts` forecastTurn and applyAction spend about 80% of the soak test in `structuredClone` (CPU profile). Cheaper copies would cut vitest from about 45 s to under 20 s. That time is hidden behind e2e now, so this is low priority.
- audio3: boss-theme readiness (music.spec) was dropped from this lane by the PM; audio3 rewrote it.
