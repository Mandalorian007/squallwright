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

### Landed (branch `ws/units`)
- `src/render/units/index.ts`: the runtime and the public API (below). Header comment carries the same signatures.
- `src/render/units/kinds.ts`: pure (Node-safe) table of every kind: model, animator, draw scale (`UNIT_SCALE`), measured extent, light point.
- `src/render/units/build.ts` (`ModelBuilder`, `measure`), `affine.ts` (3×4 affine math), `pose.ts` (pose buffer and curves), `colors.ts` (unit palette).
- `src/render/units/wrights.ts` (Wren, Osric, Hesper) and `drowned.ts` (beetle, spitter, shellback, siphon, tidecaller, Maelstrom).
- `src/render/units/kinds.test.ts`: 13 silhouette and runtime-math tests.
- `src/scenes/dev/units.ts`: the gallery.

### Route
`?scene=units` (dev only). Bottom bar: Turn (turntable), Shape (silhouette: solid black on deep sea), Close / Next (focus one unit), then Idle, Move, Act, Hit, Die, Frozen, Mired, Fed. Every button is ≥ 44 px, with `data-testid="units-<id>"`. Query flags for screenshots: `&sil=1`, `&close=<kind>`, `&pose=<pose>`, `&spin=0`, `&yaw=<radians>`. Probe: `window.__swUnits { ready, drawCalls, unitDraws, triangles, frameMs, units }`.

### API (`@game/render/units`)
```ts
type UnitKind = 'wren' | 'osric' | 'hesper' | 'beetle' | 'spitter' | 'shellback' | 'siphon'
  | 'tidecaller' | 'maelstrom';
type UnitPose = 'idle' | 'move' | 'act' | 'hit' | 'die' | 'frozen' | 'mired' | 'fed';
type MoveStyle = 'walk' | 'slide' | 'fall';
const UNIT_KINDS: readonly UnitKind[]; const UNIT_POSES: readonly UnitPose[];
const ACT_SECS = 0.75, HIT_SECS = 0.42, DIE_SECS = 0.95;

function unitKindOf(def: string): UnitKind | null;    // rules UnitDefId -> model
function facingOf(dir: 'N' | 'E' | 'S' | 'W'): number; // S = 0, E = π/2, N = π, W = -π/2
function createUnitModels(renderer: Renderer, opts?: { capacity?: number /* per kind, 16 */ }): UnitModels;

interface UnitModels {
  add(id: string, kind: UnitKind): void;          // hidden until placed
  remove(id: string): void;
  has(id: string): boolean;
  place(id: string, x: number, y: number, z: number, yaw?: number): void; // snap, cancels moves
  moveTo(id: string, x: number, y: number, z: number,
         opts?: { secs?: number; style?: MoveStyle; queue?: boolean }): number; // secs to land
  face(id: string, yaw: number, secs?: number): void;  // default 0.18 s
  play(id: string, motion: 'act' | 'hit' | 'die'): number; // secs
  setStatus(id: string, s: { frozen?: boolean; mired?: boolean; charge?: number }): void;
  revive(id: string): void;                       // undo a die
  pose(id: string, pose: UnitPose): number;       // gallery convenience
  setMarching(id: string, on: boolean): void;     // walk in place
  busy(id: string): boolean;
  hitBox(id: string, min: number[], max: number[]): boolean; // world AABB for picking
  glowPoint(id: string, out: number[]): number;   // lantern / rod / fed core; strength, 0 = none
  silhouette: boolean;
  readonly drawCalls: number; readonly triangles: number;
  update(dt: number): void; render(frame: Frame): void; destroy(): void;
}
```
World space follows the board: a tile is 1×1, rules (x, y) is world (x, z), and `y` is the top of the tile. The Maelstrom is placed at the centre of its 2×2. `charge` (0..1) drives the Siphon's fed glow (and is ignored elsewhere). Frozen draws a rime shell, and mired sinks the unit into a silt ring.

### Measured (at draw scale, tile units)
| kind | h | w × d | tris | meshes |
|---|---|---|---|---|
| wren | 1.27 | .51 × .48 | 1856 | 9 |
| osric | 1.08 | 1.01 × .71 | 1924 | 10 |
| hesper | 1.52 | .55 × .50 | 1436 | 8 |
| beetle | .41 | .81 × .88 | 860 | 6 |
| spitter | .66 | .80 × .81 | 872 | 5 |
| shellback | .60 | 1.05 × 1.07 | 1028 | 4 |
| siphon | .81 (floats at .14) | .86 × .87 | 596 | 3 |
| tidecaller | .74 | 1.00 × .95 | 740 | 6 |
| maelstrom | .68 | 1.89 × 1.89 | 1532 | 5 |

Draw calls: one per mesh per kind present, regardless of how many units of that kind there are, plus one for frozen shells and one for mire rings. All 9 kinds: 56 unit draws, about 10.8k triangles. A typical battle (3 wrights + 3-4 Drowned kinds) is about 27 + 20 draws, flat as unit count rises to ~14. Gallery frame: 16.7 ms (vsync) at 1280×720 and 667×375 on the M-series dev machine.

### Verified vs assumed
- Verified: unit tests (silhouette proportions, Hesper tallest, Osric widest, Drowned h/w < 1, footprint ≤ 0.55 from tile centre, tris < 3000/kind, glow rules: Drowned glow eye only and Osric nothing, animators finite); `pnpm check` (191 tests) and `pnpm build` after merging main; screenshots read cold at 1280×720, 667×375 and a 3× DPR phone crop, normal and silhouette; no console errors (one engine warning, below).
- Assumed: `unitKindOf` is an exact match of the rules `UnitDefId` against the kind names (`wren` … `maelstrom`), as the comment in `types.ts` suggests; any other def returns `null`. Note that rules units store the top-left tile of the footprint, so the board must place the Maelstrom at x + 1, z + 1 in tile-centre space. Not measured on a real phone GPU.

### Proposed decisions
- Units draw at a per-kind scale (`UNIT_SCALE`, 1.12-1.4) so the Drowned nearly fill their tile at 45-60 px tiles (D-012). Models may overhang their tile edge by up to 0.05.
- Glow mapping: Wren's rod and jar are charge, Hesper's eyes and lantern are rime (cold blue), and the Drowned eyes and Siphon core are signal. Osric carries no light.

### Open issues
- Spitter and shellback are both round shells; in silhouette they read apart by the spitter's nozzle and taller sac, but it is the closest pair.
- Wren reads as a narrow column at phone scale; her rod is the tell. A larger sou'wester brim would help if the critic flags it.
- The frozen shell is a translucent rime box, not a fitted shell.

### Requests
- **board lane:** replace placeholders with `createUnitModels`; call `update(dt)`/`render(frame)` each frame; add point lights at `glowPoint` for Hesper's lantern (rime), Wren's rod (charge) and a fed Siphon (signal). Use `hitBox` for picking.
- **PM / palette:** the unit colours in `src/render/units/colors.ts` (mustard, copper, brass, cloak, fur, bile, silt …) could move to `src/game/palette.ts` if other lanes need them.
- **Upstream ask (engine):** every scene, including the default title scene, logs `Calling [RenderPassEncoder "warm"].Draw with a vertex count of 0 is unusual.` from the engine's pipeline warm-up pass. It is harmless, but it fails a "no console warnings" check. Workaround: e2e filters that exact message.
