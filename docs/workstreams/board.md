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

### Wave 1 (board lane, branch `ws/board`)

**What landed**
- `src/render/index.ts`: `createRender(ctx): BoardView`, the layer. Camera fit, picking, see-through, unit models and their glow lights, playback driving, post settings (`boardPost()`).
- `src/render/camera.ts`: `BoardCamera`, an ortho iso camera (30° pitch, 45° yaw).
  - Fits the HUD's free rect intersected with the safe area.
  - Eased zoom and pan. `zoomAt` keeps the point under the finger still.
  - Pan is clamped so the zoomed board always covers the free rect and never shows empty sea beside it.
- `src/render/terrain.ts`: slate columns on a black sea, moss and wet tops, low moving water, ice, chasms, rocks, mountains, and houses with lamp windows. One fog sheet over the sea.
- `src/render/overlays.ts`:
  - Almanac ghost band, spawn marks, intents (arrows, target tiles, lob arcs)
  - Selection (reach, targets), hover
  - Static preview: chains, pushes with landing tiles, bumps, damage pips, house hits, kills
- `src/render/playback.ts`: board event playback at the architecture §4 timings (`TIMING`); `groupEvents()`.
- `src/render/model.ts`, `layout.ts`, `colors.ts`, `assets.ts`, `draw.ts`, `stand-ins.ts`: the view model, heights, palette, meshes and materials, the allocation-free drawer, and stand-in units.
- `src/render/units/kinds.ts`: `UNIT_SCALE` (granted). Wren and Hesper go 1.15 → 1.32. Osric goes to 1.18, which is the most his shield allows inside the footprint test.
- `src/scenes/dev/board.ts`: `?scene=board`.
- `src/scenes/dev/fx.ts` (granted): now draws on `createRender(ctx)`. The fx stand-in import is gone.

**How to see it**
- `?scene=board`: a real millrace battle from `createRules(loadContent())`, seed `&seed=` (default 1).
  - Tap a wright to select it (zooms to 1.5).
  - Tap a tile once to preview, a second time to commit.
  - The "end turn" button plays the Drowned turn.
- Query flags: `&fixture` (hand-built board with every tile kind), `&norain`, `&clean` (no panel), `&noao`, `&nobloom`.
- `?scene=fx`: every fx moment drawn over this board.
- Dev handle `window.__board`: `ready, layer, probe, reset, play, events, select, preview, see, tileClient, unitClient, pickClient, state, busy, fixture, act, legal`.

**Contracts exposed**
- `createRender(ctx: SwCtx): BoardView`, with `BoardView extends RenderLayer` (C11 as amended by D-021). It type-checks as `CreateRender`.
  - `readonly core: RenderCore`, the same object as `renderCore`.
  - `readonly camera: BoardCameraControl`:
    - `zoom`: the target zoom.
    - `focus(tile | null, zoom = 1.5)`: eased; `null` = whole board.
    - `panBy(dx, dy)`: CSS px, at once, clamped.
    - `zoomAt(px, py, factor)`: at once, 1..2.5, keeping that canvas point fixed.
  - `tileTop(x, y): number`: the world height of the tile's top (water -0.3, land 0, rock and mountain tops). Fx uses it.
  - C11 members: `render, update, sync, play, pick, select, hover, showPreview, setSeeThrough, toScreen, dispose`.
  - Dev and measure extras: `renderCore`, `setZoom(z, focus?)`, `panBy`, `resetView()`, `zoom(): {current, target}`, `tileSizePx(): {w, h}`, `readonly busy`.
- `boardPost(): Partial<PostSettings>`: bloom, AO, vignette and ACES grade. Set on create, restored on dispose.
- `groupEvents(events)`, `TIMING` from `src/render`. Battle uses fx's `beats()` (D-021); `groupEvents` stays only for the dev scene.

**Verified (headed Chromium WebGPU, `--use-angle=metal`, e2e lock)**
- `pnpm check`: 39 files, 301 tests pass. `pnpm build` and check-dist: ok.
- Battle e2e (`tests/e2e/battle.spec.ts`) with `battle-deps.ts` temporarily pointed at `createRender`: **11/11 pass**. This covers touch taps, pan, pinch, undo, reload resume, the bot battle won on millrace seed 5, and screens at all four viewports. The swap was reverted, because that file is battle's.
- Tile top on screen at zoom 1, then at the 1.5 select zoom (CSS px, width × height of the diamond):

  | Viewport | Zoom 1 | Zoom 1.5 |
  |---|---|---|
  | 844×390 | 67.5 × 33.8 | 101 × 51 |
  | 667×375 | 64.9 × 32.5 | 97 × 49 |
  | 390×844 | 42.9 × 21.5 | 64 × 32 |
  | 1280×720 | 124.6 × 62.3 | 187 × 93 |

- Frame times, idle in rain, plus the Drowned-turn playback. Units are ms; "4× CPU" is the CPU-throttled run.

  | Viewport (DPR) | fps | p95 frame | GPU p50 | CPU p50 | 4× CPU: frame p95, frames over 20 ms | 4× CPU playback: frame p95, worst |
  |---|---|---|---|---|---|---|
  | 1280×720 (DPR 1) | 59.8 | 18.3 | 1.97 | 0.2 | 18.2, 0 | 18.0, 18.6 |
  | 844×390 (DPR 2) | 58.7 | 18.2 | 2.7 | 0.3 | 18.0, 0 | 18.6, 68 (2 frames) |
  | 667×375 (DPR 2) | n/a | n/a | ~2.1 | n/a | 18.5, 5 | 31.4, 116 (13 frames) |
  | 390×844 (DPR 2) | n/a | n/a | 2.9 | n/a | 18.6, 4 | 18.6, 168 (3 frames) |

  - 64 draw calls and 10.6k triangles.
  - The GPU p50 values for 844×390 and 1280×720 come from a separate A/B measured after the fog fix. The other columns come from the full measure run made before it.
  - Before the fog fix, GPU p50 was 2.7 ms at 1280×720, 3.8 at 844×390 and 4.05 at 390×844. The 667×375 and 390×844 GPU values with the fix are estimated from the fog sheets' measured cost (about 0.7–1.1 ms).
  - Three fog sheets drawn as full-screen blended lit layers had cost about 1.1–1.6 ms. One sheet now gives the same picture.
  - AO costs about 0.4 ms and bloom about 0.25 ms.
  - The throttled-playback spikes happen when the Drowned turn starts (rules plus first model poses). They are one to a few frames per turn. Under the same throttle, the 667×375 run also had 5 frames over 20 ms while idle.
- Pick accuracy at tile-top centres, 59 tiles plus 5 units, with the clamped model hit boxes:
  - 50–52/59 tiles and 3–4/5 units.
  - Every miss is real occlusion: tiles straight behind a house, a rock or a standing wright, and a beetle behind a house.
  - With see-through on (hold), all tiles pick except the rock tile's own top.
- Screens (git-ignored): `docs/design/screens/local/board/{844x390,667x375,390x844,1280x720}-{plain,select,preview,see,zoom,endturn,after-turn,fixture,fixture-preview}.png`, `fx-*.png`, and `measure.json`. Battle's run on this board wrote `docs/design/screens/local/battle/*.png`.

**Assumed, not verified**
- Real phone GPUs. The figures above are Apple integrated graphics at phone viewports, with 4× CPU throttle as the stand-in (D-012).

**Proposed decisions**
1. **Supporting renderer colours.** The board uses moss/slate mixes for dry tops, `deepSea` for the sea and fog, and a whitewash/roof pair for houses. These are mixes of palette colours, not new hues. Hesper's lantern light uses rime (cold) rather than charge.
2. **Portrait select zoom.** At 390×844 the board is width-bound, so tiles are 43 px at zoom 1. The 1.5 select zoom (64 px) makes the board 1.5× the screen width. Pan is now clamped so the board always covers the width with no empty sea, but one side is necessarily off-screen until dragged.
   - Proposal: keep 1.5 in portrait, because tap size matters more there.
   - Alternative: the PM could cap the portrait focus zoom at about 1.15, so the whole width shows at 49 px tiles.
3. **Units occlude tiles behind them for picking,** as in Into the Breach. Hold-to-see-through is the way to reach those tiles.

**Open issues and gaps**
- Portrait 390×844 tiles are 43×21 px at zoom 1. That is under 44 px in height, so phone portrait relies on the select zoom, forgiving taps (snap to the nearest legal tile) and pinch.
- House windows do not yet dim in a preview that hits the house. The house-hit warning mark is drawn.
- Units with real models ignore the playback alpha fade (spawn and surface use the model's own animation). Stand-ins still fade.
- Rain in `?scene=board` is the dev scene's own light rain. Battle and fx own the real weather.
- In `?scene=fx` the board fits the canvas, and the fx dev panel on the right overlaps the board's right corner. This is dev only.

**Requests**
- **Battle:** swap `createRender: createStubRender` for `createRender` from `src/render` in `src/scenes/battle-deps.ts`, and delete `src/scenes/stubs/render.ts`. Verified locally: battle e2e passes 11/11 with the swap.
- **Units:** the footprint test (`kinds.test.ts`, half width ≤ 0.55) limits Osric's scale to 1.18, because his shield is wide. A slimmer shield would let all three wrights share 1.32.
