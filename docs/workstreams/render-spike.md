# render-spike (wave 0) · Branch: ws/render-spike · Base: main · Port: 5402
Owns: `spikes/diorama/**`, a standalone package with its own `package.json`. Run `pnpm install` inside it, and don't add it to a workspace. Also owns `docs/research/render-spike.md`.
Everything else goes under Requests. This is throwaway proof code, but the findings and the best snippets will seed wave 1.
Decisions: D-005 (provisional; your job is to confirm or overturn it).

**Why:** the design wants "a diorama, not a map: isometric stone blocks with thick sides. Water sits lower than land", "every board is a small island of wet slate blocks sitting on a black sea, lit only by house lamps and lightning", and "three lights only". The engine research found that `Weather` and `Lightning` need a depth/3D camera, while `createTileLayer` iso painter mode is 2D.

**Goal:** answer, with screenshots and numbers, how Squallwright's board should be drawn on Thunderclap, so that it looks like the design and holds 60 fps on a phone-sized viewport.

**Items**
1. Build the 3D orthographic isometric approach, using `demos/arpg/` and Graveward's renderer as references:
   - an 8×8 island of extruded slate blocks with thick sides, water set lower, a chasm and a few houses with lamp point lights;
   - a black sea around it, using the palette hexes in `docs/design.md`;
   - three or four placeholder unit silhouettes (a wright and a Drowned with glowing eyes);
   - the engine's `Weather` rain and a `Lightning` bolt arcing between two tiles;
   - bloom, held to the three-lights rule.
2. Build tile picking for that camera (tap → tile, with elevation), and prove it with hover highlights.
3. Check the hold-to-see-through occlusion need (units behind houses): how would it work here?
4. Briefly try the 2D alternative: `createTileLayer` iso painter, as in `demos/tactics`, with hand-made rain and lightning. Go just far enough to compare the look and the cost honestly.
5. Measure frame times in a headed Chromium window (`--enable-unsafe-webgpu --use-angle=metal`), with rain and lightning running, at 1280×720 and 667×375. Use the engine's frame stats if it has them, otherwise rAF deltas. Report p50, p95 and the worst frame.
6. Write `docs/research/render-spike.md`:
   - a recommendation (confirm or overturn D-005), with reasons;
   - the screenshots, committed under `docs/research/render-spike/` as PNGs. This is the one allowed exception to "no image files", because they're evidence, not game art; keep each under 300 KB;
   - the frame numbers;
   - the camera, picking and lighting recipe as code snippets;
   - engine gotchas hit;
   - a proposed module split for wave 1's `render/` and `fx/` lanes.

**Done when:** the doc and screenshots are committed, the spike runs with `pnpm dev` inside `spikes/diorama`, servers are stopped by PID, and nothing is left uncommitted.

**Hand back** in the `## Log` below, plus a reply: branch, hash, the recommendation in 3 lines, the frame numbers, and the risks.

## Log

### 2026-12-15 · render-spike hand-back

**What landed**

- `spikes/diorama/`: a standalone package, isolated by its own `pnpm-workspace.yaml`.
  - `src/board.ts`: the shared 8×8 board.
  - `src/diorama3d.ts`: the 3D orthographic diorama.
  - `src/painter2d.ts`: the 2D `createTileLayer` painter.
  - `src/perf.ts`: the frame probe on `window.__spike`.
  - `src/palette.ts`, `src/main.ts`.
  - `scripts/measure.mjs` (headed measurement plus screenshots), `scripts/shot.mjs`, `scripts/e2e-lock.mjs`.
- `docs/research/render-spike.md` plus 8 PNGs in `docs/research/render-spike/`, each 84–258 KB.

**How to see it.** Run `pnpm install && pnpm dev` inside `spikes/diorama`, then open
`http://localhost:5402/?mode=3d` or `?mode=2d`. The optional flags are `&still`, `&arc`, `&see` and
`&shot`. Hover a tile to highlight it, and hold for 300 ms to see through.

To re-measure, run `pnpm measure`. It needs the dev server running and takes the machine-wide e2e
lock. Local shots and `measure.json` go to `docs/design/screens/local/render-spike/`, which is git-ignored.

**Contracts (spike only, not game API).** `window.__spike: SpikeProbe` has:

- `ready`, `mode`, `error`;
- `start(gpu?: boolean): void`;
- `stop(): PerfReport`;
- `pick(clientX, clientY): { x, z, how: 'unit' | 'column' | 'probe' | 'nearest' } | null`;
- `tileClient(x, z)` and `unitClient(i)`, which give `{ x, y }`;
- `setHover`, `setSeeThrough(on)`, `setArcHold(on)`, `strike()`, `stats()`.

The proposed wave-1 contracts, `createBoardView(...)` and `createFx(...)`, are in the doc's module split.

**Verified (headed Chromium, Apple M4, 60 Hz)**

- **Frame times.** Both modes hold 60 fps at 1280×720, 667×375, and 667×375 at DPR 3 (rendered at 2×).
  - p50 is 16.7 ms and p95 is 18.2 to 18.4 ms everywhere.
  - 3D GPU time is 1.2 to 2.1 ms and CPU time is under 1 ms.
  - 2D GPU time is 0.8 to 1.8 ms and CPU time is 1 to 2.1 ms.
  - Worst frames are 18.7 to 85 ms, as isolated hitches of at most 2 per 600 frames, in both modes.
- **Picking.** 3D picking returns the drawn tile or unit at every tile centre and unit. Real-mouse
  hover works.
- **See-through.** A real-mouse hold fades houses and units and reveals the hidden beetle.
- **Gate after merging `main` (3d4d226).**
  - Root: `pnpm install`, `pnpm check` (31 tests) and `pnpm build` pass.
  - Spike: `pnpm install` stays inside the spike, and `pnpm check`, `pnpm build` and `pnpm dev`
    (HTTP 200 and a rendered shot) all work.

**Assumed, not verified**

- Phone GPU performance. No real device was tested.
- The cause of the worst-frame hitches. GPU time rules out render cost, but they were not traced.

**Proposed decisions**

- **D-005 confirmed.** The board is a 3D orthographic diorama, with the engine's Weather and
  Lightning plus a custom tile-to-tile arc.
- Picking order: units, then tile columns from the sea to their visible top (roofs included except
  while holding), then the nearest tile centre within 44 px.
- Bloom threshold 1.0, with only Lamp, Charge and Signal emissives above it.

**Open issues**

- A 2D-only glow appears at the top right during strikes. It does not matter if 3D is kept.
- The Drowned eye emissive (1.6) blooms slightly. Either lower it or treat it as Signal.
- In 3D, 3 tile centres stay hidden behind the hill even while holding. Wave 1 should snap taps to
  the nearest legal tile.

**Requests**

- None. `pnpm-workspace.yaml` was added inside the spike, as the PM asked.
