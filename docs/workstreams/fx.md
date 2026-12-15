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
