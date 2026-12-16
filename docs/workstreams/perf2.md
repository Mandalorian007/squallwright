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
