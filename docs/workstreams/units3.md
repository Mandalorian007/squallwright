# Workstream: units3 (x-ray, phone legibility, allocations)

## Brief

You are the units3 lane of Squallwright, a phone-first iso weather-tactics game on the Thunderclap WebGPU engine, with procedural art only and no asset files.

- Worktree: `.claude/worktrees/units3`, branch ws/units3, cut from ws/units2.
- Follow docs/workstreams/_common.md. Dev port: 5446.

Read first: CLAUDE.md, docs/workstreams/_common.md, docs/design.md, docs/workstreams/units2.md and the critic2 doc (C8, C10).

**Goals**

1. **C10, x-ray outline.** Units hidden behind houses, wrights or tall terrain need a readable outline or silhouette through the occluder. This covers wrights and Drowned, including beetles in water (they read as debris). It must not glow: a matte, flat, palette-legal outline or dither. Show it only when the unit is actually occluded from the camera. It must cost almost nothing on a phone. Coordinate the API with board3 (src/render overlays and board), which also has occlusion work. Prefer implementing inside src/render/units, and log any request.
2. **Phone-scale legibility.** Choir singers are small and slim at 844×390; make them read as bosses (scale, base ring or pool, stronger silhouette). Check every unit kind at 844×390 and 390×844 against the silhouette test. Beetles in water must read as units.
3. **Allocations.** The units `update` path allocates about 15.8 KB a frame. Find the sources and get under 2 KB with no per-frame allocations (scratch objects, no closures in hot paths). Measure with the perf scenes before and after.

**Owns:** `src/render/units/**` and its tests. Edits elsewhere only through Requests in this doc.

**Gate:** `pnpm check` and `pnpm build`; board and battle e2e under the lock (NODE_ENV=development); `pnpm perf` for the units scene; commit on ws/units3 only; `git merge main` before hand-back.

**Hand back** a concise report with screenshots in `docs/design/screens/local/units3/` (git-ignored).

Added mid-task by the PM:
- Merge ws/units2 at 1317c1d first. A test keeps the Dredger the tallest small Drowned, so a bigger singer must come from a ring, a pool or the silhouette, not from height.
- board3 asks for `setFade(id, alpha)` back in the units runtime, with a ghost blend material and no per-frame allocation.

---

## Log

### What landed

**X-ray (C10), `src/render/units/xray.ts`.** A unit hidden by anything nearer the camera (a house, a rock, a hill, another unit, the bank in front of a water tile) shows through as a flat half-tone silhouette with a 2 px rim in its identity colour: Wren, Osric and Hesper each their coat colour, the Drowned bone. It is matte: emissive is written as 0, so it never blooms.

- It runs wholly on the GPU, per pixel. Each fragment writes as its depth the point where its view ray leaves the unit's own tile-column box toward the camera, and the depth test is `greater`. So it passes only where the depth buffer holds something nearer than the unit's whole box. A unit in the open draws nothing, and a unit never x-rays itself.
- Four small draws per kind on the board (prime, fill, rim, seal). They use the colour target's alpha as a scratch mask so the rim shows only outside the fill, and the last stage sets alpha back to 1.
- No CPU occlusion test, no extra render target, no per-frame allocation. One instance buffer upload a frame.
- Beetles in water: the bank in front of a water tile used to cut the legs off, leaving a white shell. The x-ray now draws the legs through the bank, and with the units2 eyes they read as beetles (`beetles-in-water.png`).

**Singer legibility.** The Choir singer keeps its height (the Dredger stays the tallest small Drowned) and gains mass: a bone kerb round its pool (the base ring), a wide bone mantle over the shoulders, a wider bell robe, a bigger hood and face, thicker and wider arms, taller frost shards. At 844×390 it is now clearly heavier than the Tidecaller it grew from. All twelve kinds were checked at 844×390 and 390×844, lit and as silhouettes (`units-844.png`, `units-844-sil.png`, `units-390.png`, `units-390-sil.png`).

**Allocations.** The cause was boxed numbers, not objects: V8 boxes a double (12 bytes) each time one is passed to a function that is not inlined, or written to a closure variable. `pivotTrs` took twelve number arguments for every joint of every unit every frame.

- `jointLocal(out, pivot, pose, offset)` and `trsFrom(out, args)` read from arrays in place of `pivotTrs` and `trs` in the frame path.
- The shared clock and the step's dt live in a `Float64Array`; `step(r)` takes no number.
- `xray.add` takes its box as a scratch `Float32Array`; the shell and mire transforms use `trsFrom`; the clamps in `step` are inlined; `glowPoint` and `chainPoint` no longer destructure.

**`setFade(id, alpha)`** (asked by board3 through the PM). A unit with alpha under 1 moves to a second instance batch per group, drawn with a blended copy of the units material; it eases to its target at about 0.2 s. Ghosted units are left out of the x-ray. No per-frame allocation: the ghost batches are preallocated beside the solid ones.

### Route

`?scene=units` (add `&sil=1`, `&close=singer`, `&spin=0`). For the x-ray, any board with a unit behind something: `?scene=board&fixture` shows Wren behind Hesper.

### Contracts (all in `src/render/units/`)

```ts
// index.ts, on UnitModels
xray: boolean;                                // default true; false turns the x-ray off
setXray(id: string, on: boolean): void;       // leave one unit out of the x-ray
setFade(id: string, alpha: number): void;     // 1 solid (default), lower ghosts; eased; unknown id is a no-op

// affine.ts
jointLocal(out: Affine, pivot: readonly number[], pose: Float32Array, o: number): Affine;
trsFrom(out: Affine, p: Float64Array): Affine; // x, y, z, pitch, yaw, roll, sx, sy, sz

// xray.ts
createXray(renderer, kinds, capacity): Xray;
interface Xray extends Drawable {
  begin(): void;
  add(kind: ModelKind, joints: Float32Array, box: Float32Array): void; // box: x, z, y0, y1, half
  readonly count: number;
  readonly draws: number;
  destroy(): void;
}
```

`drawCalls` now includes the x-ray's draws (four per kind present) and the ghost batches.

### Numbers

Units scene, 844×390 at 3× DPR, headed Chromium on this machine (`pnpm perf`, measured 4.5 to 9.5 s after load):

| | before (1317c1d) | after |
|---|---|---|
| update alloc, harness mean, 1× | 11759 B | 7721 B (three runs: 6965 to 11851) |
| update alloc, steady (12 s after load, my probe) | 11664 B | 1153 B |
| `step` in the sampled profile | 2763 B/frame | gone from the table |
| GPU, 1× | 2.21 ms | 2.98 ms (2.29 ms with the x-ray off) |
| frame p95, 4× throttle | 20.4 ms (fail) | 20.0 ms (pass; one of three runs failed at 51 ms with 78 ms frames at 1× too, on a loaded machine) |

The harness figure is not under 2 KB. Its window sits inside V8's warm-up: until the animators are optimised (6 to 10 s after load) every number they compute is boxed, about 9.5 KB a call. After that the update path holds at 1153 B a call, all of it in the animators' helper calls. My probe forces a GC, runs 20 `units.update(1/60)` calls and reads `performance.memory` with precise memory info on.

The x-ray's cost: 0.7 ms of GPU in the gallery (fourteen large units, twelve kinds, 48 extra draws) and 0.1 to 0.2 ms on a bot battle (1.81 to 1.99 ms at 1×). That is more than nothing. The shader writes its own depth, so the GPU cannot reject its pixels early and runs four cheap fragment passes over every unit.

### Verified and assumed

Verified:
- X-ray shows hidden parts of beetles behind houses and a rock, of Wren behind Hesper, and of beetles and a spitter behind the bank of a water tile, at 844×390 and 390×844 (headed Chromium, temporary units added to the dev fixture, then reverted).
- A unit in the open shows no x-ray (units gallery, title screen).
- `setFade` ghosts units in the gallery (`fade-gallery.png`).
- `pnpm check`, `pnpm build`, board and battle e2e: see the hand-back.

Assumed:
- The scene colour target's alpha is not read by anything after the opaque pass. The x-ray uses it as a mask and seals it to 1 over its own pixels; the engine clears it to 1.
- The ghost material blends without writing depth (the engine's `alphaMode: 'blend'`), so what a ghost hides shows through it.
- Not run on a real phone.

### Open issues

- The rim shows only where the silhouette's own edge is hidden. A wide unit behind a slim one shows fill dither and no rim.
- A wright hidden behind another wright shows as a dither patch on the nearer wright's body. It is correct but reads a little odd on Hesper's hood; `setXray(id, false)` or `setFade` on the nearer unit avoids it.
- The x-ray issues four draws per kind present even when nothing is hidden, because only the GPU knows, and its fragments run even where they then fail the depth test (see Numbers). A cheaper form would compute the box depth per vertex so early depth rejection works; it needs care along the box's near edges and was not tried.
- The battle scene fails the 4× frame gate at 844×390 with the x-ray off as well (p95 21.5 ms), so that failure is not this lane's.
- Update allocations in the first 6 to 10 s after load are still about 9.5 KB a call: the animators run in unoptimised code and box every number until V8 tiers them up. The perf harness measures 4.5 to 9.5 s after load, which is inside that window.
- `setFade` and the x-ray have no unit test: both need a GPU. The geometry, tones and shader text of the x-ray are tested.
- The engine logs "Draw with a vertex count of 0 is unusual" from its own warm pass on load. It is there on main too.

### Proposed decisions

- The x-ray is the answer to C10 and P2-4: on by default on every board, identity-coloured, matte.
- Units ghost through `setFade`; the board owns when, the units runtime owns how.

### Requests

- **board3 / PM: wire the call site.** ws/board3 was not on main when I merged, so `src/render/index.ts` here has no `occl`. The line that belongs at its marked comment in `update`: `units.setFade(u.id, 1 - occl.unitFade[i]! * (1 - UNIT_FADE_ALPHA));` for each model unit `i`, and `units.setFade(u.id, 1)` when occlusion is off.
- **perf lane:** the units scene's measured window overlaps JIT warm-up. A longer warm-up (10 s) would report the steady figure.
- **board lane:** a standing dev fixture with a beetle behind a house and one in water would let an e2e shot guard the x-ray.
- **title-art:** set `units.xray = false` if the title should never x-ray. It shows nothing there today.
