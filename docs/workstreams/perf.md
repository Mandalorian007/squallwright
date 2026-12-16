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
