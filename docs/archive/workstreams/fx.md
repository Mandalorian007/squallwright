# fx (wave 1) · Branch: ws/fx · Base: main d3adc6a · Port: 5413
Owns: `src/fx/**` and `src/scenes/dev/fx.ts`.
Contracts: C11 `FxLayer` and `CreateFx` (export `createFx` from `src/fx/index.ts`). It receives the `RenderLayer`, uses `render.core` and `render.toScreen`, and draws in `render(frame)` right after the board. Decisions: D-010.
**Why:** the weather is the game: "They can't stop the storm. They can only aim it." Each Almanac card has to feel distinct at a glance, and only lamp, charge, signal and rime may glow.

**Goal:** the effects for every weather card and impact, driven only by events.

**Items**
1. **Ambient storm:** the engine `Weather` rain, anchored as in the spike, with intensity set by the current card. Add distant sheet lightning and the faint glow of the Engine from the sea.
2. **Almanac cards:**
   - Rain: tiles darken as they get wet, with splashes and a shimmer.
   - Gust: streaks across the band and a push trail.
   - Frost: rime creeps outward and water locks into ice.
   - Squall: marked tiles crackle, then strike.
   - Fog: a low bank hides the spawn mark.
   - Calm: the rain eases and a brief clear opens.
3. **Lightning:**
   - Bolt strikes from the sky (engine `Lightning`), with a flash that lights the island (frame lights).
   - Chain arcs from tile to tile, built by hand as in the spike, playing depth by depth. The charge colour is `#fff1c2`.
   - A Siphon drinking a chain shows the arc being pulled in.
4. **Impacts:** bump dust, splashes into water, a chasm fall streak, a house hit (a lamp flicker and the shake handled by the board), deaths dissolving to brine, freeze and thaw.
5. **The Engine (phase 2 of the Maelstrom):** a large charge storm effect. Keep it simple, since this is M2.
6. **Dev scene** `?scene=fx`: buttons for every effect, played over a sample board. Draw the board with `createRender` once board has merged; until then, use a minimal stand-in.
7. **Budget:** measure frame times with the heaviest effect at 667×375, and don't allocate per frame.

**Done when:** `pnpm check` and `pnpm build` pass, screenshots taken at 1280×720 and 667×375 into `docs/design/screens/local/fx/`, read cold and compared against the design, including mid-effect frames, frame numbers are in your Log, and everything is committed.

**Hand back:** the `## Log` plus a reply.

## Log

### What landed (ws/fx)
- `src/fx/index.ts`: `createFx` (C11) and `createFxLayer`, plus the debug hooks, `retainedCore` and re-exports.
- `src/fx/storm.ts`: the ambient storm. Rain density and slant come from the current card; it adds sheet lightning and a glow on the sea under the Engine.
- `src/fx/bolts.ts`: a pool of 4 engine `Lightning`s.
- `src/fx/arcs.ts`: chain arcs, drawn depth by depth in charge `#fff1c2`, and the Siphon drinking a chain.
- `src/fx/particles.ts`, `src/fx/draw.ts`, `src/fx/lights.ts`: flash and point lights through a LightMix capped at 16 points.
- `src/fx/overlays.ts`: wet film, rime creep, ice shells and the fog veil.
- `src/fx/budget.ts`: effect scale from DPR (capped at 2) and viewport area.
- `src/fx/durations.ts`: how long each event and each group plays.
- `src/fx/beats.ts`: splits one action's flat events into play beats.
- `src/fx/color.ts`, `jitter.ts`, `space.ts`.
- Tests, colocated: jitter, space, particles, budget, durations, beats, sample.
- Dev only:
  - `src/fx/dev/standin.ts`: a stand-in RenderLayer, lifted from the diorama spike, used until the board lane merges.
  - `src/fx/dev/sample.ts`: a staged sample board.
  - `src/scenes/dev/fx.ts`: the dev scene.

### Route
`?scene=fx` (dev only; check-dist confirms no scene in dist). It has three panel sections:
- **Rules: situations.** One button per line of each of the nine situations. Each loads `rules.newBattle(setupOf(s, line))`, dispatches the line's real actions through `createRules(loadContent())`, and plays the events beat by beat. After each action the board snaps to the rules' own state.
  - **S6 best** (`s6-2`) is the chain line: move, gust, then the bolt arcs at depths 1, 2 and 3, and three deaths land with their arcs.
- **Rules: Millrace.** The bot deploys, then each tap plays one full bot turn of real actions up to End turn.
- **Staged.** Hand-made events on a sample board, for what the situations don't reach: the Engine's phase 2 and strikes, each Almanac card, and the "heaviest" stress beat.

`window.__swFx` (dev only) exposes:
- `moments`, `lines`, `run(id)`, `reset()`, `busy()`, `state()`
- `forceScale(k)`, `scale()`, `stats()`
- `timing()`, `resetTiming()`

### Contracts
- `export const createFx: CreateFx` where `CreateFx = (ctx: SwCtx, render: RenderLayer) => FxLayer` (C11, unchanged).
- `export function createFxLayer(ctx: SwCtx, render: RenderLayer): FxLayer & { debug: FxDebug }`
- `export interface FxDebug { scale: number; forceScale(k: number | null): void; stats(): { particles; arcs; glow; soft; sheen: number } }`
- `export function retainedCore(renderer: Renderer): RenderCore`: creates the renderer's RenderCore if the board has not.
- `export function beats(events: readonly GameEvent[]): GameEvent[][]`
- `export function fxDuration(e: GameEvent): number`
- `export function groupDuration(events: readonly GameEvent[]): number`
- `export function effectScale(v: View): number`, with `DPR_CAP = 2`

### Verified vs assumed
- **Verified:**
  - `pnpm check`: 299 tests in 39 files; boundaries, public and lint ok, after merging main at 8e14efa.
  - `pnpm build`: check-dist ok.
  - Real-event playback for every situation line and for Millrace bot turns. The beats test covers all situation lines: no event lost and no beat empty. In S6, chain depths fall in separate beats and each death shares the beat of the arc that reaches its tile.
  - Screenshots at 844×390, 667×375, 390×844 and 1280×720 (idle, S6 strike and chain frames, the heaviest moment mid-effect, and after). There is also a mid frame for every staged moment, situation line and Millrace turn at 844×390. All were read cold.
  - `__swOverflows` is clean, and every panel button is at least 44 px.
- **Assumed:**
  - The real board's RenderLayer will provide what the stand-in provides: `toScreen`, plus an optional `tileTop(x, y)` for heights.
  - The boss def ids are `maelstrom` (phase 1) and `engine` (phase 2).
  - fx owns drawing the wet film, rime creep and ice shells, and the board draws only the tile kinds.

### Frame numbers
Headed Chromium, WebGPU timestamp queries, warm runs. Idle for 3 s, then the heaviest moment (squall, bossPhase, chains and wide rain) repeated for 6 s.

| viewport | throttle | k | frame mean / p95 / max ms | fx mean / p95 / max ms | GPU mean / p95 ms |
|---|---|---|---|---|---|
| **844×390** | **4× CPU** | **0.42** | **16.67 / 18.1 / 18.7** | **0.05 / 0.1 / 1.9** | **2.2 / 2.64** |
| 844×390 | 1× | 0.42 | 16.66 / 18.2 / – | 0.17 / 0.4 / – | 2.41 / – |
| 667×375 | 4× | 0.39 | 16.67 / 18.4 / – | 0.1 / 0.2 / 3.2 | 1.82 / – |
| 1280×720 | 1× | 1.0 | 16.76 / 18.2 / 48.3 (one hitch) | 0.15 / 0.4 / – | 1.86 / – |

- Peak counts at 844×390: 81 particles, 20 arcs, 203 glow quads, 24 soft and 5 sheen. At 1280×720: 174 particles, 280 glow and 56 soft.
- The CPU throttle was confirmed: a spin loop took 27.5 ms at 1× and 63.5 ms at 4×.

### Proposed decisions
- The battle scene's event queue should use `beats()`, so lightning and its damage land together, chain depth by depth. Today the rules emit all chains before any damage.
- The flash is softer than the spike's: ambient ×(1 + 2.2f) and sun ×(1 + 1.4f). The bolt fades in 0.3 s at width 0.16. At full strength the flash bleached the board.

### Open issues
- The first heaviest beat after a cold load hitches: frame max 35–83 ms at 4×. It looks like first-use pipeline creation or GC. Warm runs stay at or under 18.7 ms. A warm-up pass on scene enter might fix it.
- An engine console warning appears on every load: `[RenderPassEncoder "warm"].Draw with a vertex count of 0`. It comes from the engine's warm-up, not fx. **Upstream ask**; it is harmless.
- The stand-in board is temporary. When the board lane merges, swap `createStandIn` for the real layer in `src/scenes/dev/fx.ts`.

### Requests
- **PM / contracts:** retype `RenderLayer.core` as `RenderCore`. C11 types it as `Scene`, and fx reaches the renderer's RenderCore through `retainedCore`.
- **Board lane:** expose an optional `tileTop(x, y): number` on the RenderLayer, so effects sit on raised tiles.
- **Palette:** add named entries for gale, ice, wet, drownedBody and roof. fx uses local constants for these now.
