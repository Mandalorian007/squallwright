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
