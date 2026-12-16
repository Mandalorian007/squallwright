# fx2 · Flash safety, allocations, pre-warm, weather truth

You are the fx2 lane of Stormwright, a phone-first turn-based weather tactics game built on the Thunderclap WebGPU engine. You continue the fx lane's work in src/fx: particles, bolts, chains, the sky flash, rain, wet film, rime and ice.

- Worktree: .claude/worktrees/fx2
- Branch: ws/fx2, fresh off main at fef6b93
- Follow docs/workstreams/_common.md. Dev port: 5432.

Read:
- docs/workstreams/fx.md (the earlier lane's Log)
- docs/workstreams/a11y.md: Requests R2 and R4, plus the flash measurement and src/game/a11y helpers (`measureFlashes`, `motionScale`)
- docs/workstreams/perf.md: allocation findings and `pnpm perf`
- docs/workstreams/critic.md
- DECISIONS D-025 (perf gate)

Save this brief as the top of a new docs/workstreams/fx2.md, with your Log below it.

Goals:
1. **Flash safety, WCAG 2.3.1 (a11y R2).**
   - Smooth the sky-flash decay to (1−a)², with no cos(40a) flicker.
   - Add a governor: a new flash starts at least 0.34 s after the previous one, and strikes inside that gap extend the current flash rather than restart it.
   - Under reduced motion, scale the flash by `motionScale(0.5)`.
   - Measure again with the a11y spec's flash measurement, then turn its per-window rate into an assertion of 3 or fewer flashes per second in tests/e2e/a11y.spec.ts. Edit only that assertion.
   - If the engine's own `lightningFlash` is the flicker source and the public API offers no way to turn it off, work around it with public API only and log an upstream ask.
2. **Per-frame allocations (perf findings).** Remove the fx allocations:
   - src/fx/draw.ts:44 `seg`: replace Math.hypot with sqrt and use scratch arrays.
   - particles.ts:168, arcs.ts:122, overlays.ts:215.
   - Target: fx-heaviest at or under 8 KB per frame on the perf probe (src/game/perf-probe.ts). Re-run `PERF_SCENES=fx-heaviest pnpm perf` and report p95 at 4× for 667×375 and 390×844. The gate is p95 ≤ 22 ms with ≤ 1% of frames over 33 ms.
3. **Cold first-strike hitch.** Pre-warm the fx pipelines and shaders during battle load, so the first bolt doesn't stall. The perf lane saw 142–167 ms first-use stalls.
4. **Weather truth (critic).** Rain falls even on Calm turns. Make rain follow the current Almanac card: rain, squall and so on bring rain; calm brings none or a faint drizzle. Read docs/design.md's weather section.

Owns:
- src/fx/**
- src/scenes/dev/fx.ts (board2 also touches it, so keep edits small)
- the flash assertion in tests/e2e/a11y.spec.ts
- your doc

A board2 lane owns src/render. A runwire lane owns battle.ts; if you need a pre-warm hook called from battle, add an exported function and write a request for it.

Gate: `pnpm check`, `pnpm build`, and the a11y and battle e2e under the lock. Commit on ws/fx2 only, and never touch main. Hand back a concise report with before and after numbers.

## Log
