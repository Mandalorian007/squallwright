# controller (wave 1) · Branch: ws/controller · Base: main d3adc6a · Port: none
Owns: `src/game/controller/**` and `scripts/check-boundaries.mjs`.
Contracts: C8, C9 and C10. Decisions: D-004 and D-011.
**Goal:** implement the controller from `docs/architecture.md` §5 exactly. Until rules-core lands, test against a fake `RulesApi`, then against the real one once it is on main.

**Items**
1. `createController(rules: RulesApi, opts: { save?: SaveStore | null; initial?: GameState }): Controller`, with:
   - `dispatch`, plus history of `(action, events)`;
   - `preview` and `forecast`, cached as §5 describes, and `legal`;
   - `canUndoMove` and `subscribe`.
2. **Save and resume (C8):**
   - `{ version: 1, state }` through the engine save store, written after every dispatch;
   - `resume()` reads it back;
   - a version mismatch discards the save with a dev warning and never crashes.

   Find the save-store API in `docs/research/engine.md` and the engine clone.
3. **Replay:** `replay(rules, setup, actions)` returns the final state and all events, for tests and the dev log.
4. **Bot:** `chooseBotAction(rules, state, rng)` is a seeded bot that plays legal actions with simple sense: prefer kills, avoid house hits. It's used for the soak test and `?bot=1`.
5. **Soak test:** 200 seeded bot battles through the controller. No throws, every battle ends, and the cache never serves a stale preview, checked by comparing a sample against a fresh `previewAction`.
6. **Boundaries:** extend `check-boundaries.mjs` so that `src/game/controller/**` may import only rules, content, rules types and the engine `save` entry, with no DOM. Add a failing-case test for the script.

**Done when:** `pnpm check` and `pnpm build` pass, all tests are green against the fake, and against the real rules if they have landed. Everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash and test counts.

## Log
