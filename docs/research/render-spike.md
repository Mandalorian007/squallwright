# Render spike: how to draw the board

Wave 0, lane `render-spike`. Settles D-005. The spike is `spikes/diorama/` (a standalone package).
Run it with `pnpm install && pnpm dev` inside that folder, then open:

- `http://localhost:5402/?mode=3d`: the 3D orthographic diorama (the default)
- `http://localhost:5402/?mode=2d`: the 2D `createTileLayer` iso painter
- Extra flags: `&still` (no strikes), `&arc` (hold the charge arc), `&see` (force see-through), `&shot` (hide the label)

Both modes draw the same board from `src/board.ts`: an 8×8 island with a raised back hill, a river
channel, wet tiles, a chasm, three houses, three rocks, four units, two Signal intent tiles, a charge
arc along a five-tile path, and squall tiles that are struck in turn.

## Recommendation: confirm D-005 (3D orthographic diorama)

1. **The look is the design.** Extruded blocks read as "a diorama, not a map". They have real thick
   sides, water sits lower than land, and sun shadow and AO ground each block. Lamp point lights spill
   warm light onto nearby tops. Lightning lights the whole island for a moment (the flash drives the
   ambient and sun). The 2D painter can only hint at this: walls are flat bands, light can't fall on
   anything, and the strike flash is a grey wash over the screen.
2. **The engine does the weather for us.** `Weather` rain (streaks plus splashes landing on the block
   tops, through an occlusion map) and `Lightning` only draw under a depth camera. In 2D both had to be
   written by hand (700 CPU sprites and a sprite polyline bolt), and they look flatter.
3. **It is cheap.** On the test machine the whole 3D frame takes about 1.9 ms of GPU time and under
   1 ms of CPU time, at both sizes. That is no more than the 2D painter's cost (1.5 ms GPU, about 1 ms
   CPU). Both hold a locked 60 fps.

What 3D costs us: picking is a ray against boxes instead of a 2D inverse, and a unit behind a house is
partly hidden more often (see "See-through"). Both are solved in the spike, and the code is short.

## Screenshots

All taken in headed Chromium by `scripts/measure.mjs` with rain and lightning running. The 1280×720
shots are downscaled to 640 px wide to stay under 300 KB.

| | |
|---|---|
| ![3D, 1280×720](render-spike/3d-1280x720-plain.png) 3D, 1280×720. Lamps, Signal intents, a wren with a charge tip, the hesper with a rime lantern, two Drowned. | ![3D strike](render-spike/3d-1280x720-strike.png) 3D, a strike. The engine bolt plus the flash lift the whole island. The second bolt on the right is still fading. |
| ![3D see-through](render-spike/3d-1280x720-see-through.png) 3D, a real mouse hold of 500 ms over the house at (5, 4). Houses and units fade, the Drowned's eyes show behind the house, and the hovered tile shows under the ghost house. | ![3D 667×375 arc](render-spike/3d-667x375-arc.png) 3D, 667×375. The charge arc jumps tile to tile with a point light. |
| ![3D 667×375](render-spike/3d-667x375-plain.png) 3D, 667×375. The camera fit keeps the island the same share of the screen at any aspect. | ![2D 667×375](render-spike/2d-667x375-plain.png) 2D painter, 667×375. |
| ![2D strike](render-spike/2d-1280x720-strike.png) 2D, a strike. A sprite polyline bolt and a screen wash. | ![2D see-through](render-spike/2d-1280x720-see-through.png) 2D, a hold. The beetle behind the house at (5, 4) is completely hidden until the hold. |

## Frame numbers

**Setup.** Apple M4 (10-core GPU) with a 60 Hz display, and Playwright 1.66 Chromium, headed, with
`--enable-unsafe-webgpu --use-angle=metal`. Each run is: load, warm up 3 s, record 10 s of rAF gaps
with GPU timing off, then 5 s with `renderer.timingEvery = 1` for GPU and CPU ms.

GPU time is the `timestamp` source, measured on the GPU. CPU ms is the engine's own `renderer.timing.cpuMs`.

Rain and lightning run throughout: a strike every 1.6 s, and the charge arc for 0.7 s of every 2.4 s.
`667×375@3x` is the phone viewport at a phone's pixel ratio. The engine caps DPR at 2 by default, so it
renders 1334×750. Reproduce with `pnpm measure` (it writes `measure.json` beside the local screenshots).

| mode | viewport | canvas | fps | p50 ms | p95 ms | worst ms | frames > 20 ms | GPU p50 / p95 / worst ms | CPU p50 / p95 ms | draws | triangles |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3D | 1280×720 | 1280×720 | 59.9 | 16.7 | 18.2 | 18.7 | 0 / 600 | 1.75 / 1.78 / 2.09 | 0.5 / 0.9 | 22 | 2812 |
| 3D | 667×375 | 667×375 | 59.8 | 16.7 | 18.2 | 19.4 | 0 / 599 | 1.21 / 1.29 / 1.42 | 0.5 / 0.7 | 22 | 2812 |
| 3D | 667×375@3x | 1334×750 | 59.4 | 16.7 | 18.4 | 85.4 | 2 / 594 | 1.86 / 1.89 / 1.96 | 0.3 / 0.6 | 22 | 2812 |
| 2D | 1280×720 | 1280×720 | 59.9 | 16.7 | 18.2 | 18.7 | 0 / 599 | 1.47 / 1.58 / 1.77 | 1.0 / 1.4 | 25 | 1564 |
| 2D | 667×375 | 667×375 | 59.9 | 16.7 | 18.4 | 21.1 | 1 / 599 | 0.79 / 1.03 / 1.32 | 1.2 / 2.1 | 25 | 1564 |
| 2D | 667×375@3x | 1334×750 | 59.9 | 16.7 | 18.2 | 18.7 | 0 / 599 | 1.17 / 1.24 / 1.33 | 1.4 / 2.1 | 25 | 1564 |

**Reading it.**

- The p50 and p95 figures are the vsync interval, so both modes are locked to the display. The
  real cost is the GPU and CPU columns: about 2 ms GPU and under 1 ms CPU for 3D, against a
  16.7 ms budget.
- The worst frames are single hitches, at most 2 frames in 600. They vary from run to run and show up
  in both modes. Across three runs the worst values were:
  - 3D: 18.7, 21.1, 19.1 in the first run; 18.7, 19.4, 85.4 in the second;
  - 2D: 49.9, 21.7, 18.7 in the first; 34.4, 85.2, 50.0 in the second; the table above is the third.
- These hitches do not come from render cost. GPU time never went above 2.1 ms, and the timed passes'
  worst rAF gap stayed under 34 ms. I did not trace them further. Browser or compositor scheduling,
  or the machine's other load, is the likely cause, but that is an assumption.
- The 2D CPU time is higher because the hand-made rain is 700 CPU-updated sprites a frame.
- **Not measured:** a real phone. The M4 has a lot of headroom. A phone GPU is several times slower,
  and how much slower is unknown here. At the phone canvas the 3D frame uses about 2.4 ms of the 16.7 ms budget, so roughly 7× headroom.

## Picking

`pick(clientX, clientY)` is the function `pointermove` uses. The measurement script runs it at every
tile centre and on every unit, and also moves a real mouse.

| | 3D 1280×720 | 3D 667×375 | 2D (both) |
|---|---|---|---|
| tile centres that pick their own tile | 55 / 64 | 52 / 64 | 61 / 64 |
| the same, while holding (see-through) | 61 / 64 | 61 / 64 | 64 / 64 |
| units picked as units | 4 / 4 | 4 / 4 | 4 / 4 |
| real mouse hover on (5, 4) | (5, 4) | (5, 4) | (5, 4) |

A "miss" is a centre covered by something drawn in front of it:

- **A unit** (by design: units win over their tile).
- **A taller column in front.** The house at (1, 1) covers (0, 0), the hill covers the tiles behind
  it, and the house at (5, 4) covers (4, 4). The result is still the thing under the pointer.
- **What it means for wave 1.** The 3D camera hides more tile centres behind tall things. Taps there
  land on what the player sees, and holding reveals the rest. The three 3D tiles still unpicked while
  holding are hidden by the hill, not by houses.
  - Option 1: raise the camera pitch, at the cost of the thick sides.
  - Option 2 (recommended): keep tile-centre taps forgiving. Snap a tap to the nearest *reachable*
    tile when the hit tile isn't a legal target.

The 3D recipe:

- Units come first, each as an AABB around its silhouette.
- Next, each tile is an AABB column from the sea to its visible top. A house column includes its
  roof, except while see-through is held. A chasm is picked by a thin lid at land height.
- The nearest ray hit wins.
- Off the island, a tap snaps to the nearest tile centre within 44 css px.

```ts
// Camera screen units are 0..1 over the canvas, so client px map with the canvas rect alone.
camera.screen.x = 0; camera.screen.y = 0; camera.screen.width = 1; camera.screen.height = 1;

const pick = (cx: number, cy: number) => {
  const r = surface.canvas.getBoundingClientRect();
  if (!screenRay(camera, (cx - r.left) / r.width, (cy - r.top) / r.height, ray)) return null;
  let best = Infinity, hit: Tile | null = null;
  for (const u of seeThrough ? [] : units) {                     // units win over their tile
    const t = slab(ray.origin, ray.dir, unitMin(u), unitMax(u));
    if (t < best) { best = t; hit = tileAt(u.x, u.z); }
  }
  if (hit) return { tile: hit, how: 'unit' };
  for (const tile of tiles) {                                      // columns: sea to visible top
    const t = slab(ray.origin, ray.dir,
      [wx(tile.x) - 0.5, colBottom(tile), wz(tile.z) - 0.5],
      [wx(tile.x) + 0.5, colTop(tile),    wz(tile.z) + 0.5]);
    if (t < best) { best = t; hit = tile; }
  }
  if (hit) return { tile: hit, how: 'column' };
  return nearestCentreWithin(cx, cy, 44);                          // forgiving edge taps
};
const colTop = (t: Tile) =>
  t.kind === 'house' && !seeThrough ? t.top + HOUSE_H + ROOF_H
  : t.kind === 'water' ? WATER_Y : t.kind === 'chasm' ? LAND_Y : t.top;
```

In 2D the same order uses `isoInverseProbe(iso, sx, sy, heightAt, maxElev, out)`, with unit sprite
rectangles first. The chasm needs a virtual lid elevation there too. Without it, the probe drops
straight through to the tile behind.

## See-through (hold)

It is needed in both modes. In 3D the beetle at (4, 3), behind the house at (5, 4), shows only its top.
In 2D it is completely hidden.

The spike does what the design says:

- `pointerdown` starts a 300 ms timer. When it fires, houses and units draw with a `blend` material
  (houses at alpha 0.22 with windows off, units at alpha 0.4).
- `pointerup` and `pointercancel` release it.
- While held, picking ignores units and roofs, so a hold-and-release can target the tile behind a
  house.

In 3D this is one material swap per instance, and the hover slab stays visible through the ghost house.
Wave 1 should make the fade a short tween rather than a cut.

## Camera and lighting recipe (3D)

```ts
const ctx = await createGame({
  root, title, design: { width: 1280, height: 720 },
  input: { bindings: {} },                                  // required by the types
  post: {
    bloom: { enabled: true, intensity: 0.7, threshold: 1.0, knee: 0.35, scatter: 0.65 },
    godRays: { enabled: false }, mist: { enabled: false },  // god rays default ON
    ao: { enabled: true, radius: 0.5, intensity: 0.9 },
    vignette: { enabled: true, intensity: 0.35 },
    grade: { enabled: true, tonemap: 'aces', exposure: 1.15 },
  },
});
const { renderer, camera, surface } = ctx;
renderer.core = createRenderCore(renderer, { depthFormat: DEPTH_FORMAT }); // Weather/Lightning need it

// Fixed iso: pitch 30°, yaw 45°, ortho fitted to the island's AABB per aspect.
camera.depthTest = camera.depthWrite = camera.cull = true; // setProjection leaves these off
camera.lookAt(eye /* 40 units out along yaw/pitch */, [0, -0.4, 0]);
surface.onResize(({ backbuffer }) => {
  // project the 8 island corners through camera.view, add 8 % margin, widen to the aspect:
  mat4.ortho(proj, cx - hw, cx + hw, cy - hh, cy + hh, 1, 80);
  camera.setProjection(proj);
});

// Light: a cool moon (sun) with shadows + low ambient; warm lamps are point lights.
lights.ambient.set(lin3('#7d98a6', 0.35));
lights.sun.direction = [-0.38, -0.62, -0.68];
lights.sun.color = lin3('#b9cdd6', 1.1);
lights.sun.shadow = { extent: 9, size: 1024 };
lights.points.push({ position: lampPos, color: lin3(LAMP, 2.2), radius: 2.4 }); // per house
// Lightning flash lights the world for a beat:
const f = lightning.flash; // 0..1
lights.ambient.set(AMBIENT.map((c) => c * (1 + 4 * f)));
lights.sun.color = SUN.map((c) => c * (1 + 2.5 * f));
```

**Holding bloom to the three lights.** Bloom's threshold is 1.0, and only the three lights go over it:

- **Lamp:** windows at emissive 3.2.
- **Charge:** the arc at 7, the bolt colour at 4.5×, and the wren's tip at 5.
- **Signal:** intents at 0.55 to 0.8, which glow through tint but stay under the threshold.

Everything else stays below 1: the water at 0.18, the hesper's rime lantern at 0.35, and the sea at 1×
a near-black tint. One exception is borderline. The Drowned eyes, at 1.6, bloom slightly. Wave 1 should
pick a lower value or count them as part of Signal.

**Rain** has a streak layer (2600 streaks, alpha 0.3) and a splash layer (220). The design rule "streaks,
never a fill" needed the counts lowered: the first try at 5200 streaks with alpha 0.42 read as a grey
fill. Rain needs `weather.anchor = [0, 0, 0]`, plus an 8×8 occlusion texture of tile tops so that
splashes land on the blocks.

**Charge arc** (tile to tile) is an `InstanceList` of thin cubes along a jagged polyline 0.5 above the
path tiles. It is re-jagged every 60 ms with a seeded LCG, has emissive 7, and has one point light at
its middle.

## Engine gotchas hit (Thunderclap 2.2.1)

1. **`Lightning` is vertical only.** `strike(x, groundY, z, seed)` draws sky to ground. A bolt
   *between two tiles* has to be built by hand (the arc above). Its default `height` of 140 is far too
   tall for an 8-unit island; 16 works.
2. **`Weather` follows `camera.eye` unless `anchor` is set.** Under ortho the eye is 40 units away, so
   without the anchor the rain falls somewhere off-screen.
3. **`camera.setProjection` is raw.** Unlike `setPerspective`, it leaves the 2D preset's depth flags
   off. Set `depthTest`, `depthWrite` and `cull` yourself, or the blocks draw in submission order.
4. **`camera.screen` is in design units by default.** `screenRay` and `worldToScreen` use it. Setting
   it to 0..1 lets picking work from the canvas rect alone, at any letterbox or DPR.
5. **`createGame` requires `input`** in its types, even when it is empty.
6. **The canvas is `surface.canvas`.** There is no `renderer.canvas`.
7. **God rays are on by default** in the post settings. They draw a radial glow from a top-right
   source, so turn them off explicitly.
8. **There is no fps or frame-stats API.** `renderer.timingEvery = N` fills `renderer.timing` (GPU ms
   from timestamps, plus CPU ms), and `renderer.onGpuTime(fn)` streams samples. Frame gaps have to be
   timed with rAF.
9. **The engine caps DPR at 2 by default** (`maxDpr`), so a 3× phone renders at 2×.
10. **In 2D:**
    - `Weather` and `Lightning` don't draw under the ortho2d camera.
    - `createTileLayer`'s wall length is fixed by the cell height, so blocks at different heights need
      walls long enough for the tallest drop.
    - `isoInverseProbe` falls through holes (a chasm) unless `heightAt` gives them a lid.
11. **A harmless warning.** WebGPU logs "Draw with a vertex count of 0" for the engine's warm-up pass.

## Proposed module split for wave 1

`render/` owns how the board looks and how input maps to it. `fx/` owns weather and the moments
(strikes, arcs, flashes). Neither one reads rules state directly. Both take plain view data from the
game layer.

```
src/render/
  camera.ts      fixed iso ortho camera: pitch/yaw, fit(aspect) to board AABB, depth flags, screen 0..1
  palette.ts     design hexes -> linear RGB(A); emissive levels per light (lamp/charge/signal)
  materials.ts   solid / glossy / ghost (blend) materials, shared meshes (box, ball, rod, roof)
  board.ts       BoardView: tiles -> instance lists (bodies, tops, water, rocks, sea); rebuild on change
  houses.ts      houses + lamp point lights
  units.ts       unit silhouettes per kind; tween positions; ghost when see-through
  overlays.ts    hover slab, intent tiles (Signal), move/target highlights
  pick.ts        pick(client) -> { tile, unit?, how }: units, columns (sea..top), 44 px fallback
  seeThrough.ts  hold timer + fade tween; tells pick to ignore roofs/units
  lights.ts      ambient/sun/points; exposes flash(f) for fx to drive
src/fx/
  weather.ts     engine Weather layers + occlusion map from the board's tops; wind from the storm
  strike.ts      engine Lightning on a tile + flash -> render/lights
  arc.ts         tile-to-tile charge arc (instanced jagged segments, seeded jitter, point light)
  rng.ts         seeded jitter for visuals (kept out of rules RNG)
```

The contract between them:

- `render` exposes:
  - `createBoardView(ctx, board): BoardView`, with `{ update(dt), draw(frame), pick(x, y), setHover(tile), setSeeThrough(on), lights }`.
- `fx` exposes:
  - `createFx(core, view): Fx`, with `{ strike(tile), arc(path, ms), setWind(v), update(dt), draw(frame) }`.

The spike files map onto this split. `diorama3d.ts` sections are labelled in the same order, so they
can be lifted almost as they are.

## Open issues

- **2D strike glow.** A soft radial glow sits at the top right of some 2D strike frames. It is gone in
  `?still`, so it comes from the hand-made bolt or flash (most likely the bolt's top end blooming near
  the screen edge). It doesn't matter if D-005 is confirmed.
- **No real phone was tested.** See "Frame numbers".
- **The Drowned eye emissive** is borderline for the three-lights rule (see the lighting section).
