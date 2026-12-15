# board (wave 1) · Branch: ws/board · Base: main d3adc6a · Port: 5411
Owns: `src/render/**` except `src/render/units/**` (the units lane), plus `src/scenes/dev/board.ts`.
Contracts: C11 `RenderLayer` and `CreateRender` (export `createRender` from `src/render/index.ts`), C5 events. Decisions: D-005, D-010.
**Why:** the design says "A diorama, not a map. Isometric stone blocks with thick sides. Water sits lower than land", "Three lights only" and "lit only by house lamps and lightning". The render spike (`docs/research/render-spike.md`, code in `spikes/diorama/`) proved the approach. The PM found its look too bright and minty, and that must change here.

**Goal:** the real diorama, a board that looks like the design's key art at night. Dark wet slate, desaturated moss, a black sea, and houses glowing lamp-gold. Only lamp, charge, signal and rime light are allowed. It renders any `GameState` and plays board events.

**Items**
1. **Look.** Start from the spike's recipe and grade it to the palette in `docs/design.md`, using the supporting renderer colors listed there.
   - Wet tiles read darker and glossier.
   - Water sits lower and moves gently.
   - Ice is pale with crisp edges, and chasms drop away to the sea.
   - Rock and mountain are clear obstacles.
   - Houses have warm windows and are the brightest warm things on the board.
   - Spawn marks and intents use signal orange.
   - Add a thin sea-level fog and a vignette.
   - Check the silhouette and contrast rules in the design.
2. **Camera:** a fixed orthographic iso view that fits the 8×8 board landscape-first (667×375 must stay tappable, per the mobile rules in the design), with a gentle zoom or pan only if the design's phone rules need it.
3. **Picking:** `pick()` returns units over tiles. Hidden tile centres snap to the nearest legal tile (D-010).
4. **See-through:** `setSeeThrough` fades houses, units and hills.
5. **Selection, hover and telegraphs:**
   - `select` draws reach and target tiles.
   - Drowned intents show as signal arrows, target tiles and lob arcs.
   - Spawn marks show.
   - The Almanac card's next footprint shows as a ghost band.
6. **`showPreview`:** chain paths, push arrows with landing tiles, bump marks, damage pips, house-hit warnings and kill marks. Everything is drawn statically.
7. **Board event playback:** `move`, `push`, `slide`, `bump`, `fall`, `death`, `eaten`, `tile` changes, `freeze`/`thaw`, `spawn`/`surface` and `houseHit` (shake), at the default timings in architecture §4.
8. **Placeholder units:** use simple stand-in shapes until the units lane's models merge. Keep the unit drawing behind one internal function so swapping in the real models is a one-line change.
9. **Dev scene** `?scene=board`: a sandbox board with every tile type, sample intents, a sample preview, and buttons to play each event type.
10. **Performance:** measure frame times in a headed window at both viewports with rain on. Keep them in the spike's range, and don't allocate per frame.

**Done when:** `pnpm check` and `pnpm build` pass, screenshots taken at 1280×720 and 667×375 into `docs/design/screens/local/board/`, read cold and compared against the design, the frame numbers are in your Log, and everything is committed.

**Hand back:** the `## Log` plus a reply giving branch, hash, screenshot paths, frame numbers and gaps.

## Log
