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

### What landed
- `src/game/controller/controller.ts`: `createController` (C10), with history, cached preview, forecast and legal, and save after every dispatch.
- `src/game/controller/save.ts`: the run save (C8) on `@thunderclap-engine/engine/save`, slot `squallwright`/`run`, payload `{ version: 1, state }`.
- `src/game/controller/replay.ts`: `replay` and `battleState`.
- `src/game/controller/bot.ts`: the seeded bot, plus its scoring helpers.
- `src/game/controller/fake-rules.ts`: a toy RulesApi that keeps the C2 contract (8×8 map, three wrights, bolt, gust, rime, two Drowned kinds, spawns, deck, undo and rewind, and a two-battle run). This is test scaffolding: swap in the real rules once rules-core lands.
- `src/game/controller/testing.ts`: `deepFreeze`, `countingRules` (counts calls and freezes every state in and out) and `soak` (the bot drives the controller and checks preview truth).
- `src/game/controller/index.ts`: the barrel.
- Tests: `controller`, `save`, `replay`, `bot`, `soak` and `fake-rules` (`*.test.ts`), 30 tests in all.
- `scripts/check-boundaries.mjs` (rules 7 and 8) and its test: the controller fence.

### How to see it
There is no UI and no route. Run `pnpm exec vitest run src/game/controller`. `?bot=1` is not wired yet: wiring it belongs to the battle lane or the PM (see Requests).

### Contracts exposed
```ts
createController(rules: RulesApi, opts?: { save?: RunSave | null; initial?: GameState; warn?: (msg: string) => void }): Controller
interface Controller {
  readonly state: GameState;
  dispatch(action: Action): GameEvent[];          // throws (state unchanged) if illegal; listeners still run only on success
  preview(action: Action): Preview;               // cached until next dispatch
  forecast(): Preview;                            // cached until next dispatch
  legal(): Action[];                              // cached until next dispatch
  canUndoMove(unit: UnitId): boolean;
  subscribe(fn: (events: GameEvent[], state: GameState) => void): () => void;
  readonly history: readonly { action: Action; events: GameEvent[] }[];   // extra
  isLegal(action: Action): boolean;               // extra
  reset(state: GameState): void;                  // extra: new run/battle; clears history and caches, saves
}
createRunSave(opts?: { storage?: StorageBackend; debounceMs?: number; autoFlush?: boolean }): RunSave
resume(save: RunSave, opts?: { warn?: (msg: string) => void; onMiss?: (why: 'none' | 'version' | 'invalid') => void }): GameState | null
writeSave(save: RunSave, state: GameState): boolean
discard(save: RunSave): void
replay(rules: RulesApi, setup: BattleSetup | GameState, actions: readonly Action[]): { state: GameState; events: GameEvent[]; steps: number }
chooseBotAction(rules: RulesApi, state: GameState, rng: RngState, opts?: { undoChance?; rewindChance?; moveSamples? }): Action | null
```
With no `initial`, `createController` resumes from `save`, and starts from `{ version: 1, run: null, battle: null }` if there is nothing to resume.

### Verified
- Caching: repeated `preview`, `forecast` and `legal` calls reach the rules once per state, shown by call counts. The cache is cleared on every dispatch. Undo and rewind cannot serve a stale preview: a test reaches an equal `seq` with a different state and gets a fresh answer.
- Save: round trip, including a reloaded controller mid-turn. A version mismatch (three shapes), a payload that isn't a state, corrupt JSON, a foreign envelope, a newer envelope, and storage that throws on access are all discarded without a crash, with a dev warning. A failed write warns.
- Soak: 200 seeded bot battles through the controller, saving to MemoryStorage. None throws, and every battle ends (about 60% won and 40% lost on the fake). Sampled steps check that the cached preview equals a fresh `previewAction`, that the forecast equals a fresh `forecastTurn`, and that the dispatched events and state equal the preview, which is the P0 truth check. Each battle also replays to the same final state and resumes from the save to the same state. Ten whole fake runs (two battles each, with rewards and upgrades) play with every state deep-frozen.
- The boundary script flags a non-save engine entry, any other package, a local import outside controller, rules or content, DOM use, and any of render, fx, ui, audio, rules, content or stormwatch importing the controller.
- `pnpm check` (138 tests) and `pnpm build` pass after merging main (0b97152, which includes the D-015 types change at 3e1eb4f). The fake has no `squall` and builds no `UnitDef`/`MapDef` fields that changed, so it needed no edit.

### Assumed (not verified)
- Everything was tested against the fake rules only, because rules-core had not landed on main. The real `applyAction` is assumed to throw a RangeError on illegal actions and to never mutate its input (C2).
- I assumed `seq` stays the same on `undoMove` and goes back on `rewind`, as in architecture §5. So the cache is keyed by the state object itself, not by `seq`. A `seq` alone would serve stale previews after undo.

### Proposed decisions
- §5 should say that the cache is tied to the state's identity and not only to `seq`, because `seq` repeats after `undoMove` and `rewind`.
- The save schema is a loose type guard (`{ version: number, state: object | null }`). The rules own the state's shape, so a deeper check belongs to the rules (e.g. `isGameState`), if anywhere.

### Open issues
- A real-rules soak: once `src/rules/index.ts` lands, run `soak()` and `replay()` against `createRules(loadContent())`, using `setupForMap()` from `@game/content` for setups (one new test file, about 20 lines). The nine situation lines should also run through the controller with preview equal to apply.
- The bot is slow-ish (about 80 ms per fake battle) because it previews and forecasts each candidate. The soak test takes about 20 s, with a 120 s timeout.
- `fake-rules.ts` is about 900 lines of scaffolding. Delete it, or keep it for unit tests, once the real rules are stable.

### Requests
- Battle lane or PM: wire `?bot=1` (dev only) to `chooseBotAction(rules, ctl.state, createRng(seed))` on a timer in the battle scene, and create the controller with `createRunSave()` there.
- PM: add the §5 note above to `docs/architecture.md`.
