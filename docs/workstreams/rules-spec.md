# rules-spec (wave 0) · Branch: ws/rules-spec · Base: main · Port: none
Owns: `docs/rules.md`, `docs/architecture.md`, `src/rules/types.ts`, `src/rules/rng.ts`, `src/rules/rng.test.ts`, `src/rules/situations/fixtures.ts`.
Everything else goes under Requests. The foundation lane is building the toolchain in parallel, so there is no `package.json` yet. Check that your TypeScript compiles with `pnpm dlx typescript@latest tsc --strict --noEmit --target es2022 --module esnext --moduleResolution bundler src/rules/*.ts src/rules/situations/*.ts`. Run the RNG tests with `pnpm dlx vitest run src/rules` if that works without a config, or else with a throwaway script under your scratch dir. Commit no config files.
Decisions: D-004, D-006.

**Why:** the design says "The rules run on a high-performance, deterministic TypeScript engine, separate from rendering: a state plus an action gives a new state and a list of events, driven by a seed." Every wave-1 lane builds against what you write here, so precision matters more than speed.

**Goal:** turn `docs/design.md` and `docs/situations.md` into a rule set exact enough that two engineers would implement identical engines, and freeze it as contracts.

**Items**
1. **`docs/rules.md`**, the exact rules. Cover:
   - the board, with coordinates and isometric orientation;
   - tiles (ground, wet, water, ice, chasm, rock, house, mountain), with every interaction;
   - units, HP, movement, and the move-then-act rules;
   - every wright ability and every upgrade, with exact numbers;
   - push, bump and collision damage, with chains and resolution order;
   - lightning chain conduction (what conducts, how far, whether it hits allies, Grounded, the Siphon);
   - each Almanac card's exact effect and timing, and how the deck is built and drawn (seeded);
   - turn phase order with exact resolution order inside each phase;
   - Drowned intents and AI (how targets are chosen, deterministically), surfacing, and each of the six Drowned, including the Maelstrom;
   - the storm-glass and houses, win and loss, and the turn count per battle;
   - preview semantics and undo (what can be undone);
   - the run structure (regions, battles, rewards, upgrades) and how the Daily Squall seed is derived (D-006).

   Where the design is silent, choose the option that best serves "Every rule has a reason" and readability, and list each choice in a table of proposed decisions. Where the design contradicts itself, list both readings and recommend one.
2. **Check every situation by hand.** Resolve all nine situations in `docs/situations.md` under your rules, step by step, and make each option's rated outcome (best/ok/bad) hold. Where it can't hold, write it up as a flagged conflict with a recommended rule or situation fix. Don't silently bend a rule to fit.
3. **`src/rules/types.ts`**, the contract:
   - `GameState`, `BattleState`, `Unit`, `Tile`, `Action` (discriminated union), `GameEvent` (discriminated union, ordered, and rich enough for the renderer to animate every push, bump, chain segment, freeze, weather card, surface, house hit and death without re-deriving rules), `Intent`, `AlmanacCard` and `RunState`;
   - content definition types (`MapDef`, `UnitDef`, `AbilityDef`, `UpgradeDef`, `RegionDef`), made JSON-serializable;
   - the function signatures `applyAction`, `previewAction`, `legalActions`, `newBattle` and `newRun`, as declared types only, with bodies left to wave 1.

   Everything must be serializable (no classes, no Maps) and cheap to `structuredClone`.
4. **`src/rules/rng.ts`:** a tiny, fast, seedable, forkable RNG with serializable state (for example sfc32 or splitmix plus a string-hash seed), and `rng.test.ts` checking determinism, forking and that it has no `Math.random`.
5. **`src/rules/situations/fixtures.ts`:** the nine situations as typed data (map, units, intents, Almanac, glass), plus each option's action sequence and expected outcome assertions, written against `types.ts`. Wave 1's rules-core lane turns these into passing tests.
6. **`docs/architecture.md`:** module map (`rules`, `content`, `game` (controller: state history, undo, preview cache), `render`, `fx`, `ui`, `audio`, `stormwatch`); the event-to-animation pipeline (the renderer plays the `GameEvent[]` queue with timings, and input is locked while it plays); who imports whom; the content JSON location and loading; save format and versioning. Number the contracts C1, C2, and so on.

**Done when:** everything compiles under strict, the RNG tests pass, all nine situations are walked through in `rules.md` (with an appendix per situation) and every conflict is flagged. Work is in small commits with nothing uncommitted.

**Hand back** in the `## Log` below, plus a reply: branch, hash, a summary of the proposed decisions (numbered so the PM can accept each one), the flagged situation conflicts, and the open questions for the user.

## Log

### 2026-12-15 · rules-spec wave 0 hand-back

**What landed**
- `docs/rules.md`: the exact rules, R-1 to R-15. It also has the proposed decisions P-01 to P-40 (§16), the design contradictions X-1 to X-8 (§17), the situation conflicts F-1 to F-7 (§18), the open questions Q-1 to Q-7 (§19), and appendices A–I that walk every line of all nine situations.
- `docs/architecture.md`: the module map, the import graph, contracts C1–C10, the event-to-animation pipeline with the input lock, the controller (history, preview cache), content JSON and its loader, and the save format and versioning.
- `src/rules/types.ts` (C1): all state, action, event, content and API types.
- `src/rules/rng.ts` and `rng.test.ts` (C3): sfc32 seeded by FNV-1a, with forks and a frozen golden stream.
- `src/rules/situations/fixtures.ts` (C7): the nine situations as data, each line's actions and the expected kills, glass, wright damage, unit checks and ordered event matches.

**How to see it:** read the docs. There is no route: this lane ships no runtime code beyond the rng.

**Contracts exposed**
- C2 (types only; bodies are wave 1): `createRules(content: Content): RulesApi`, where RulesApi is:
  - `newRun({seed, mode, date}): GameState`
  - `newBattle(setup: BattleSetup): BattleState`
  - `applyAction(state, action): {state, events}`
  - `previewAction(state, action): Preview`
  - `forecastTurn(state): Preview`
  - `legalActions(state): Action[]`
- C3, the rng:
  - `createRng(seed: string | number): RngState`
  - `nextU32(st): number` · `nextFloat(st): number` · `nextInt(st, min, max): number` (inclusive)
  - `pick<T>(st, items: readonly T[]): T` · `pickWeighted<T>(st, {item, weight}[]): T`
  - `shuffle<T>(st, arr: T[]): T[]` (in place)
  - `fork(parent, label: string): RngState` (does not advance the parent)
  - `cloneRng(st): RngState` · `hashString(s): number`
  - `dailySeed('YYYY-MM-DD'): string` = `squallwright-daily:v1:<date>`
- C7: `SITUATIONS: Situation[]`, `setupOf(situation, line): BattleSetup` and `SITUATION_DECK`.
- `BattleSetup` gained optional `deck` and `enemyPool` overrides, because situation boards have no region in content.

**Verified**
- After merging main, `pnpm gate` is green: build, check (typecheck including `tsconfig.rules.json` and `tsconfig.test.json`, lint, boundaries, public, 38 unit tests in 6 files, 7 of them rng) and e2e (10 passed).
- All nine situations hold under these rules by hand (appendices A–I), with every rating as written.

**Assumed**
- The fixture expectations are hand-derived. Nothing executes them until rules-core builds `createRules`.
- The AI scoring (R-11.4) is not exercised by the situations beyond each line's single turn. Positions after the next telegraph are not asserted.

**Proposed decisions:** P-01 to P-40 in rules.md §16. Recommended resolutions of the design contradictions: X-1 to X-8 in §17.

**Open issues**
- F-1: Rime is cast diagonally in situations 2 and 4. The fixtures add an orthogonal move first (marked `// F-1`).
- F-2: in situation 5 the frost is redundant in the best line.
- F-3: wording in situation 7.
- F-4 and F-5: situations 6, 8 and 9 give no Almanac card; the fixtures use Calm.
- Q-1 to Q-7 are for the user (run length, core source, glass restore, wright loss, the Squall name, Rime range, region bosses).

**Requests**
- PM: accept or amend P-01 to P-40, X-1 to X-8 and F-1 to F-7. Put Q-1 to Q-7 to the user.
- Foundation/PM:
  - The boundary script should hold `src/game/controller/` to rules, content and the engine `save` entry, with no DOM (architecture §8).
  - The brief's throwaway command `pnpm dlx typescript@latest tsc` fails (TS6231). `pnpm dlx --package=typescript@latest tsc` works. This is moot now that the toolchain has landed.
- CLAUDE.md shorthand: `applyAction(state, action)` is the function bound by `createRules(content)` (P-34). Worth one line in CLAUDE.md.
- rules-core (wave 1):
  - implement C2 in `src/rules/index.ts`;
  - turn `fixtures.ts` into tests;
  - add a replay test (setup + actions → same events twice).
