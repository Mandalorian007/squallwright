# rules-core (wave 1) · Branch: ws/rules-core · Base: main d3adc6a · Port: none
Owns: `src/rules/**` except `types.ts` and `rng.ts` (PM contracts; propose diffs under Requests), plus `docs/situations.md` (text fixes only, per D-011).
Contracts: C1–C5, C7. Decisions: D-004, D-011.
**Why:** the design says "The rules run on a high-performance, deterministic TypeScript engine, separate from rendering." Every other lane plays its events. If the events lie, the board lies.

**Goal:** implement `createRules(content)` (C2) in `src/rules/index.ts` so that it follows `docs/rules.md` exactly, and prove it with tests.

**Items**
1. Implement everything in C2: `newRun`, `newBattle`, `applyAction`, `previewAction`, `forecastTurn` and `legalActions`. Cover all of R-1 to R-15: tiles, movement, the three wrights' abilities and every upgrade, pushes, bumps and collisions, chains (including Siphon and Grounded), all six Almanac cards, the phase order, Drowned intents and the AI (P-23), surfacing, all six Drowned and the Maelstrom, the storm-glass, win and loss, undo and Stillwater, and the deploy phase. Split it into modules under `src/rules/` as you see fit.
2. **The nine situations become tests.** Turn `src/rules/situations/fixtures.ts` into passing scenario tests, every line of every situation. If one fails and you believe the rule is right, don't change the expectation. Flag it under Requests with the step-by-step trace.
3. **Events tell the truth.** Write a test that replays each fixture's event list onto a copy of the start state with a tiny reference "event applier", and checks that the result equals the returned state on positions, HP, tiles, glass and status. This is what lets the renderer trust events.
4. **Determinism and replay:** the same `(BattleSetup, actions[])` gives byte-identical states and events, and a JSON round-trip of the state in the middle of a battle changes nothing.
5. **Property tests:** using a seeded random walk over `legalActions` for 500 battles, no action ever throws, HP is never negative, units never overlap, the glass never goes above 7, and every battle ends.
6. **Perf bench** (`*.bench.ts` or a test with a time floor): `legalActions` plus a `previewAction` for each legal action on a busy board takes under 8 ms total on this machine. Say what you measured.
7. Apply the D-011 text fixes to `docs/situations.md`.
8. Use content through the `Content` type only. Build a minimal test `Content` in your tests, because the content lane is writing the real JSON in parallel.

**Done when:** `pnpm check` and `pnpm build` pass, the nine situations and the property, replay and truth tests pass, and everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash, test counts, any rule you had to interpret (as proposed decisions) and any situation conflicts.

## Log
