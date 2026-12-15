# units (wave 1) · Branch: ws/units · Base: main d3adc6a · Port: 5412
Owns: `src/render/units/**` and `src/scenes/dev/units.ts`.
Contracts: export from `src/render/units/index.ts` a documented API the board lane can call to draw any unit at a tile, with a pose (idle, move, act, hit, die, frozen, mired, fed). Write the exact signatures at the top of `index.ts` and in your Log. The board lane will swap its placeholders for your API after both merge.
**Why:** the design gives the model notes for each wright and the model-sheet reads for the Drowned (beetle, spitter, shellback, siphon, tidecaller and the Maelstrom), plus a silhouette test. The units must read at phone size.

**Goal:** procedural 3D models, made only from engine geometry, that look like the model notes and pass the silhouette test at 667×375.

**Items**
1. **Wren:** copper rod, sou'wester, goggles, charge jar, mustard coat.
2. **Osric:** sailcloth fan in a brass ring, barrel chest, rope sash, streaming scarf. He is the widest.
3. **Hesper:** crook and fen lantern (the highest light on the board), curled hood, fur collar, veil, glowing eyes, slate cloak with an icicle hem. She is the tallest.
4. **The six Drowned**, following their sheet reads. Wreck-plate and barnacle. Eye glow is the only light they carry, and it counts as signal (D-010). The Siphon glows more when fed, and the Maelstrom is a toothed eye that fills its ring.
5. **Poses and animation** for idle, move, act, hit, die, frozen (rime shell), mired and fed, all cheap to animate (transforms only, no per-frame allocation).
6. **Instancing-friendly:** a battle has at most about 14 units. Keep the draw calls reasonable and measure them.
7. **Gallery** `?scene=units`: every unit on a slate tile under the board's lighting, turntable and pose buttons, plus a silhouette mode (solid black on deep sea) for the silhouette test.

**Done when:** `pnpm check` and `pnpm build` pass, screenshots taken at 1280×720 and 667×375 into `docs/design/screens/local/units/`, read cold and compared against the design, including silhouette shots, and everything is committed.

**Hand back:** the `## Log` (including the exact API) plus a reply giving branch, hash and screenshot paths.

## Log
